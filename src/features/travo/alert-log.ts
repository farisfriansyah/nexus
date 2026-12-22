import { indicators } from "@/config/ops-eng/indicators";
import { listIndicatorThresholds } from "@/features/indicator-thresholds/store";
import { getDb } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { evaluateStatus } from "@/lib/status/engine";
import { isTravoReadingStale } from "./format";
import { TRAVO_ALERT_KEYS, travoMetricValue } from "./metrics";
import type { TravoLivePayload } from "./schema";

// Deadlock dapat muncul sebagai P2034 atau sebagai error raw yang dibungkus adapter.
function isWriteConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034") return true;
  if (error.code !== "P2010") return false;
  const meta = error.meta;
  if (meta?.code === "1213" || meta?.code === 1213) return true;
  const adapterError = meta?.driverAdapterError;
  if (typeof adapterError !== "object" || adapterError === null || !("cause" in adapterError)) return false;
  const cause = adapterError.cause;
  return typeof cause === "object" && cause !== null && "kind" in cause && cause.kind === "TransactionWriteConflict";
}

/**
 * Mencatat perubahan status indikator satu unit secara atomik.
 * Timestamp sumber mengurutkan sampel; status sebelumnya disimpan di database
 * agar beberapa dashboard tidak membuat riwayat transisi yang sama.
 */
export async function recordTravoAlertTransitions(payload: TravoLivePayload, now = Date.now()): Promise<void> {
  // Data usang tidak boleh memicu alert baru atau dianggap sebagai pemulihan.
  if (isTravoReadingStale(payload.timestamp, now)) return;
  const thresholds = new Map((await listIndicatorThresholds()).map((entry) => [entry.key, entry.bands]));
  const observedAt = new Date(payload.timestamp);
  const db = getDb();
  // Status tanpa nilai atau tanpa ambang tidak mengubah status sebelumnya.
  const readings = TRAVO_ALERT_KEYS.flatMap((key) => {
    const def = indicators.find((indicator) => indicator.key === key);
    const bands = thresholds.get(key);
    if (!def || !bands) throw new Error(`Ambang indikator ${key} tidak tersedia`);
    const value = travoMetricValue(payload.processedWeight, key);
    const status = evaluateStatus({ key, bands }, value);
    return value === null || status === "no_data" || status === "neutral" ? [] : [{ key, def, value, status }];
  }).sort((left, right) => left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
  if (!readings.length) return;

  const record = () => db.$transaction(async (tx) => {
    // Buat baris yang belum ada dan kunci dengan urutan tetap agar dashboard berbagi status.
    const initial = readings.map(({ key }) => Prisma.sql`(${payload.unit}, ${key}, false, false, ${new Date(0)})`);
    await tx.$executeRaw`
      INSERT INTO TravoAlertState (unit, \`key\`, critical, awaitingNormal, observedAt)
      VALUES ${Prisma.join(initial)} ON DUPLICATE KEY UPDATE unit = VALUES(unit)
    `;
    const rows = await tx.$queryRaw<{ key: string; critical: number | boolean; awaitingNormal: number | boolean; observedAt: Date }[]>`
      SELECT \`key\`, critical, awaitingNormal, observedAt FROM TravoAlertState
      WHERE unit = ${payload.unit} AND \`key\` IN (${Prisma.join(readings.map(({ key }) => key))})
      ORDER BY \`key\` FOR UPDATE
    `;
    const previousByKey = new Map(rows.map((row) => [row.key, row]));
    const updates: { key: string; critical: boolean; awaitingNormal: boolean }[] = [];
    const auditEntries: Prisma.AuditLogCreateManyInput[] = [];
    for (const { key, def, value, status } of readings) {
      const previous = previousByKey.get(key);
      if (!previous) throw new Error(`Status alert Travo ${payload.unit} tidak tersedia`);
      // Respons lama atau duplikat tidak boleh menimpa transisi yang lebih baru.
      if (observedAt <= previous.observedAt) continue;
      const critical = status === "critical";
      const wasCritical = Boolean(previous.critical);
      // Keluar dari merah belum tentu normal: warning tetap menunggu pemulihan on_target.
      const awaitingNormal = (wasCritical || Boolean(previous.awaitingNormal)) && status !== "on_target";
      const details = { unit: payload.unit, machineId: payload.machineId, key, value, unitLabel: def.unit, status, observedAt: payload.timestamp };
      // Catat masuk/keluar merah secara terpisah dari peristiwa kembali normal.
      if (wasCritical !== critical) {
        auditEntries.push({
          action: critical ? "alert.critical" : "alert.exit",
          target: `travo:${payload.unit}:${key}`,
          details
        });
      }
      if (status === "on_target" && (wasCritical || Boolean(previous.awaitingNormal))) {
        auditEntries.push({ action: "alert.normal", target: `travo:${payload.unit}:${key}`, details });
      }
      updates.push({ key, critical, awaitingNormal });
    }
    if (auditEntries.length) await tx.auditLog.createMany({ data: auditEntries });
    if (updates.length) {
      const values = updates.map(({ key, critical, awaitingNormal }) => Prisma.sql`(${payload.unit}, ${key}, ${critical}, ${awaitingNormal}, ${observedAt})`);
      await tx.$executeRaw`
        INSERT INTO TravoAlertState (unit, \`key\`, critical, awaitingNormal, observedAt)
        VALUES ${Prisma.join(values)}
        ON DUPLICATE KEY UPDATE critical = VALUES(critical), awaitingNormal = VALUES(awaitingNormal), observedAt = VALUES(observedAt)
      `;
    }
  }, { maxWait: 10_000, timeout: 15_000 });

  // Hanya konflik penulisan dicoba ulang; error lain langsung diteruskan ke pemanggil.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await record();
      return;
    } catch (error) {
      if (attempt >= 3 || !isWriteConflict(error)) throw error;
      console.warn(`[audit] Konflik transaksi alert Travo ${payload.unit}; mencoba lagi (${attempt}/2)`);
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 20));
    }
  }
}
