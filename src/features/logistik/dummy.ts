// DUMMY DATA — seed: widgetKey + periode — ganti dengan query sumber data asli bila tersedia.
export function mulberry32(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromText(value: string): number {
  let seed = 0;
  for (let index = 0; index < value.length; index += 1) seed = (Math.imul(seed ^ value.charCodeAt(index), 16777619)) >>> 0;
  return seed;
}

export function generateDummyMonthly(widgetKey: string, period = "2026-09"): { label: string; value: number }[] {
  const random = mulberry32(seedFromText(`${widgetKey}-${period}`));
  return Array.from({ length: 12 }, (_, index) => ({
    label: new Date(2026, index, 1).toLocaleDateString("id-ID", { month: "short" }),
    value: Math.round((800 + random() * 800) * 10) / 10
  }));
}

export const deliveryYears = [2022, 2023, 2024, 2025, 2026];
export const monthLabels = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function deliveryExample(year: number) {
  const random = mulberry32(seedFromText(`delivery-${year}`));
  let outstanding = 0;
  return monthLabels.map((label) => {
    const order = Math.round(850 + random() * 350);
    const available = order + outstanding;
    const delivered = Math.round(available * (0.82 + random() * 0.16));
    outstanding = available - delivered;
    return { label, order, delivered, outstanding, fulfillment: delivered / available * 100 };
  });
}

export function deliverySummary(rows: ReturnType<typeof deliveryExample>) {
  const order = rows.reduce((sum, row) => sum + row.order, 0);
  const delivered = rows.reduce((sum, row) => sum + row.delivered, 0);
  return { order, delivered, variance: delivered - order, fulfillment: order ? delivered / order * 100 : null };
}
