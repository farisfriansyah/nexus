export type Status = "green" | "yellow" | "red" | "grey" | "neutral";

/** OTD — Red <80, Yellow 80–89, Green >=90. Celah 89–<90 ditutup ke yellow. [ASUMSI] */
export const otd = (p: number): Status => p >= 90 ? "green" : p >= 80 ? "yellow" : "red";
export const otdTable = (p: number): Status => p >= 90 ? "green" : "red";

/** Utilisasi Whse A — arah terbalik. Celah 94–95 ditutup ke yellow. [ASUMSI] */
export const whseUtil = (p: number): Status => p > 95 ? "red" : p >= 90 ? "yellow" : "green";
export const planningAccuracy = (p: number): Status => p >= 90 ? "green" : p >= 70 ? "yellow" : "red";
export const forklift = (p: number): Status => p > 85 ? "red" : p >= 80 ? "yellow" : "green";
export const stockRatio = (r: number): Status => r > 1.5 ? "green" : r >= 1 ? "yellow" : "red";

/** OOS — celah SS < S <= Buffer diperlakukan red. [ASUMSI][PERLU VERIFIKASI] */
export function oos(s: number, band: { ss: number; buffer: number; min: number; max: number }): Status {
  if (s <= band.buffer) return "red";
  if (s <= band.min) return "yellow";
  if (s <= band.max) return "green";
  return "grey";
}

export const accident = (n: number): Status => n <= 0 ? "green" : n <= 3 ? "yellow" : "red";

export function describeBands(metricKey: string): string {
  switch (metricKey) {
    case "otd": return "OTD: Merah <80%; Kuning 80–89%; Hijau >=90%.";
    case "whse": return "Utilisasi: Hijau <90%; Kuning 90–95%; Merah >95%.";
    case "planning": return "Planning: Merah <70%; Kuning 70–89%; Hijau >=90%.";
    case "forklift": return "Forklift: Hijau <80%; Kuning 80–85%; Merah >85%.";
    default: return "Metrik tanpa target resmi ditampilkan netral.";
  }
}
