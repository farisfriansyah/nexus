export const productionSlides = [
  ["RB", "RC", "RD", "RH"],
  ["RE", "RF", "RG", "RJ"],
  ["RK", "RI", "S9", "S10"],
  ["S1", "S2", "S3", "S4"],
  ["S5", "S6", "S7", "S8"]
] as const;

export const productionReactors: readonly string[] = productionSlides.flat();
export const productionTypes = ["VAM", "CATALYST", "TEMP"] as const;
export type ProductionType = typeof productionTypes[number];

export function isProductionReactor(value: string): boolean {
  return productionReactors.includes(value);
}

export type ProductionReading = { value: number; timestamp: string };
export type ProductionLive = {
  readings: Record<ProductionType, ProductionReading | null>;
  errors: Partial<Record<ProductionType, string>>;
  product: { name: string | null; code: string | null; recordedAt: string } | null;
  productError?: string;
  serverTime: string;
};
export type ProductionPoint = { timestamp: string; value: number };
export type ProductionHistory = Record<string, Partial<Record<ProductionType, ProductionPoint[]>>>;

/** TEMP memberi toleransi 90 detik karena sumber mencatat sekitar sekali per menit. */
export function isProductionReadingStale(type: ProductionType, timestamp: string, now: number): boolean {
  const age = now - Date.parse(timestamp);
  return !Number.isFinite(age) || age < -30_000 || age > (type === "TEMP" ? 90_000 : 30_000);
}

/** Gabungkan riwayat berurutan dan sampel live yang valid tanpa menggambar melewati celah. */
export function productionSeries(points: ProductionPoint[], current: ProductionReading | null, now: number, type: ProductionType): { x: number; y: number | null }[] {
  const data = points.map((point) => ({ x: Date.parse(point.timestamp), y: point.value }));
  const timestamp = current ? Date.parse(current.timestamp) : NaN;
  // Hanya tambahkan sampel segar yang lebih baru dari bucket riwayat terakhir.
  if (current && !isProductionReadingStale(type, current.timestamp, now)
    && (!data.length || timestamp > data[data.length - 1]!.x)) {
    data.push({ x: timestamp, y: current.value });
  }
  const result: { x: number; y: number | null }[] = [];
  for (const point of data) {
    const previous = result[result.length - 1];
    // Sisipkan celah agar grafik tidak menghubungkan sampel yang terpisah lebih dari 10 menit.
    if (previous && point.x - previous.x > 10 * 60_000) result.push({ x: previous.x + 1, y: null });
    result.push(point);
  }
  return result;
}
