import { getDb } from "@/lib/db";
import { productionReactors, productionTypes, type ProductionHistory, type ProductionLive, type ProductionType } from "./config";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";

type Sensor = { id: number; reactorId: string; tipe: string; listenerApiPort: string };
type HistoryRow = { reactorId: string; tipe: string; bucket: string; value: number | null };
type TemperatureRow = { value: number | null; timestamp: string };

const payloadSchema = z.object({
  processedWeight: z.union([z.number(), z.string().regex(/^[+-]?\d+(?:\.\d+)?$/)]),
  timestamp: z.string().datetime({ offset: true })
});

export async function getProductionLive(reactor: string): Promise<ProductionLive> {
  const configs = await getDb().$queryRaw<Sensor[]>`
    SELECT id, reactorId, UPPER(tipe) AS tipe, listenerApiPort
    FROM tcp_configs WHERE UPPER(reactorId) = ${reactor}
      AND UPPER(tipe) IN ('VAM', 'CATALYST', 'TEMP')
  `;
  const readings: ProductionLive["readings"] = { VAM: null, CATALYST: null, TEMP: null };
  const errors: ProductionLive["errors"] = {};
  await Promise.all(productionTypes.map(async (type) => {
    const matches = configs.filter((config) => config.tipe === type);
    if (matches.length !== 1) {
      errors[type] = matches.length ? "Konfigurasi sensor duplikat" : "Sensor belum tersedia";
      if (matches.length > 1) console.error(`[production] Konfigurasi ${reactor} ${type} duplikat`);
      return;
    }
    const config = matches[0]!;
    if (type === "TEMP") {
      try {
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
  }));
  return { readings, errors, serverTime: new Date().toISOString() };
}

export async function getProductionHistory(): Promise<ProductionHistory> {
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
    WHERE w.timestamp >= DATE_SUB(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'), INTERVAL 12 HOUR)
      AND w.timestamp <= CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00')
    GROUP BY c.reactorId, c.tipe, bucket ORDER BY bucket
  `;
  const history: ProductionHistory = {};
  for (const row of rows) {
    if (!(productionTypes as readonly string[]).includes(row.tipe) || row.value === null || !Number.isFinite(Number(row.value)) || !Number.isFinite(Date.parse(row.bucket))) continue;
    const reactor = history[row.reactorId] ??= {};
    const points = reactor[row.tipe as ProductionType] ??= [];
    points.push({ timestamp: row.bucket, value: Number(row.value) });
  }
  return history;
}
