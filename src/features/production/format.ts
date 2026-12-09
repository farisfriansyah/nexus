const axisTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit"
});
const tooltipTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "medium"
});
const readingTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit"
});

function validDate(value: unknown): Date | null {
  if ((typeof value !== "string" && typeof value !== "number") || (typeof value === "string" && !value.trim())) return null;
  const numeric = typeof value === "string" ? Number(value) : value;
  const date = new Date(Number.isFinite(numeric) ? numeric : value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatProductionAxisTime(value: number | undefined): string {
  const date = validDate(value);
  return date ? axisTime.format(date) : "–";
}

export function formatProductionTooltipTime(value: string | number): string {
  const date = validDate(value);
  return date ? `${tooltipTime.format(date)} WIB` : "Waktu tidak tersedia";
}

export function formatProductionReadingTime(value: string): string {
  const date = validDate(value);
  return date ? `${readingTime.format(date)} WIB` : "Waktu tidak tersedia";
}
