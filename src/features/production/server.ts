import { getDb } from "@/lib/db";
import { productionReactors, productionTypes, type ProductionHistory, type ProductionLive, type ProductionType } from "./config";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";

type Sensor = { id: number; reactorId: string; tipe: string; listenerApiPort: string };
type HistoryRow = { reactorId: string; tipe: string; bucket: string; value: number | null };
type TemperatureRow = { value: number | null; timestamp: string };
type ProductRow = { product_name: string | null; product_code: string | null; recorded_at: string };

const payloadSchema = z.object({
  processedWeight: z.union([z.number(), z.string().regex(/^[+-]?\d+(?:\.\d+)?$/)]),
  timestamp: z.string().datetime({ offset: true })
});

/**
 * Mengambil pembacaan satu reaktor: VAM/CATALYST dari listener HTTP, TEMP dari
 * weight_logs. Kegagalan setiap sensor dikembalikan terpisah; kegagalan query
 * konfigurasi dilempar agar route dapat mengembalikan error untuk seluruh widget.
 */
export async function getProductionLive(reactor: string): Promise<ProductionLive> {
  const configs = await getDb().$queryRaw<Sensor[]>`
    SELECT id, reactorId, UPPER(tipe) AS tipe, listenerApiPort
    FROM tcp_configs WHERE UPPER(reactorId) = ${reactor}
      AND UPPER(tipe) IN ('VAM', 'CATALYST', 'TEMP')
  `;
  const readings: ProductionLive["readings"] = { VAM: null, CATALYST: null, TEMP: null };
  const errors: ProductionLive["errors"] = {};
  let product: ProductionLive["product"] = null;
  let productError: string | undefined;
  // Sensor dibaca paralel; konfigurasi yang hilang atau duplikat tidak dipilih secara acak.
  await Promise.all([...productionTypes.map(async (type) => {
    const matches = configs.filter((config) => config.tipe === type);
    if (matches.length !== 1) {
      errors[type] = matches.length ? "Konfigurasi sensor duplikat" : "Sensor belum tersedia";
      if (matches.length > 1) console.error(`[production] Konfigurasi ${reactor} ${type} duplikat`);
      return;
    }
    const config = matches[0]!;
    if (type === "TEMP") {
      try {
        // Timestamp weight_logs diasumsikan waktu Jakarta; suhu memakai sampel database terbaru.
        const rows = await getDb().$queryRaw<TemperatureRow[]>`
          SELECT processedWeight AS value, DATE_FORMAT(weight_logs.timestamp, '%Y-%m-%dT%H:%i:%s+07:00') AS timestamp
          FROM weight_logs WHERE machine_id = ${config.id}
            AND weight_logs.timestamp >= DATE_SUB(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'), INTERVAL 12 HOUR)
            AND weight_logs.timestamp <= CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00')
          ORDER BY weight_logs.timestamp DESC LIMIT 1
        `;
        const row = rows[0];
        if (row && row.value !== null && Number.isFinite(Number(row.value)) && Number.isFinite(Date.parse(row.timestamp))) {
          readings.TEMP = { value: Number(row.value), timestamp: row.timestamp };
        } else errors.TEMP = "Suhu belum tersedia";
      } catch (error) {
        console.error(`[production] Gagal membaca suhu ${reactor}`, error);
        errors.TEMP = "Suhu tidak dapat dibaca";
      }
      return;
    }
    // Port harus numerik dan berada dalam rentang TCP sebelum membentuk URL upstream.
    const port = config.listenerApiPort?.trim();
    if (!port || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
      console.error(`[production] Port ${reactor} ${type} tidak valid`);
      errors[type] = "Port sensor tidak valid";
      return;
    }
    try {
      const response = await fetch(`https://iot.plantvision.mikatasa.com/${port}/weight`, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
        headers: { accept: "application/json" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = payloadSchema.parse(await response.json());
      const value = Number(result.processedWeight);
      if (!Number.isFinite(value)) throw new Error("Nilai sensor tidak valid");
      readings[type] = { value, timestamp: result.timestamp };
    } catch (error) {
      console.error(`[production] Gagal membaca ${reactor} ${type}`, error);
      errors[type] = "Sensor tidak dapat dihubungi atau datanya tidak valid";
    }
  }), (async () => {
    try {
      const rows = await getDb().$queryRaw<ProductRow[]>`
        SELECT product_name, product_code, DATE_FORMAT(created_date, '%d-%m-%Y %H:%i') AS recorded_at
        FROM reactor_data
        WHERE reactor_id = ${reactor}
        ORDER BY created_date DESC, id DESC
        LIMIT 1
      `;
      const row = rows[0];
      if (row) product = { name: row.product_name?.trim() || null, code: row.product_code?.trim() || null, recordedAt: row.recorded_at };
    } catch (error) {
      console.error(`[production] Gagal membaca produk ${reactor}`, error);
      productError = "Data produk tidak dapat dibaca";
    }
  })()]);
  // Jam server dipakai klien untuk membandingkan usia sampel, bukan jam perangkat TV.
  return { readings, errors, product, productError, serverTime: new Date().toISOString() };
}

/**
 * Mengembalikan titik rata-rata lima menit per reaktor dan tipe selama tiga jam.
 * Timestamp bucket menggunakan asumsi Asia/Jakarta yang sama dengan weight_logs.
 */
export async function getProductionHistory(): Promise<ProductionHistory> {
  // Agregasi tiga jam untuk semua reaktor dibagikan antar-widget; sensor duplikat dikecualikan.
  const rows = await getDb().$queryRaw<HistoryRow[]>`
    SELECT STRAIGHT_JOIN c.reactorId, c.tipe,
      CONCAT(DATE_FORMAT(w.timestamp, '%Y-%m-%dT%H:'), LPAD(FLOOR(MINUTE(w.timestamp) / 5) * 5, 2, '0'), ':00+07:00') AS bucket,
      AVG(w.processedWeight) AS value
    FROM weight_logs w FORCE INDEX (\`timestamp\`)
    JOIN (
      SELECT UPPER(reactorId) AS reactorId, UPPER(tipe) AS tipe, MIN(id) AS id
      FROM tcp_configs
      WHERE UPPER(tipe) IN ('VAM', 'CATALYST', 'TEMP')
        AND UPPER(reactorId) IN (${Prisma.join(productionReactors)})
      GROUP BY UPPER(reactorId), UPPER(tipe)
      HAVING COUNT(*) = 1
    ) c ON w.machine_id = c.id
    WHERE w.timestamp >= DATE_SUB(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'), INTERVAL 3 HOUR)
      AND w.timestamp <= CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00')
    GROUP BY c.reactorId, c.tipe, bucket ORDER BY bucket
  `;
  const history: ProductionHistory = {};
  // Jangan mengubah AVG null atau timestamp rusak menjadi titik grafik bernilai nol.
  for (const row of rows) {
    if (!(productionTypes as readonly string[]).includes(row.tipe) || row.value === null || !Number.isFinite(Number(row.value)) || !Number.isFinite(Date.parse(row.bucket))) continue;
    const reactor = history[row.reactorId] ??= {};
    const points = reactor[row.tipe as ProductionType] ??= [];
    points.push({ timestamp: row.bucket, value: Number(row.value) });
  }
  return history;
}
