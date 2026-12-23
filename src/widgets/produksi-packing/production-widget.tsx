"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ApexOptions } from "apexcharts";
import type { WidgetProps } from "@/features/widgets-registry/types";
import { isProductionReadingStale, productionSeries, productionTypes, type ProductionHistory, type ProductionLive, type ProductionReading, type ProductionType } from "@/features/production/config";
import { formatProductionAxisTime, formatProductionReadingTime, formatProductionTooltipTime } from "@/features/production/format";
import { ApexChart } from "@/widgets/_primitives/apex-chart";
import { WidgetCard } from "@/widgets/_primitives/widget-card";
import "./production-widget.css";

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Gagal memuat data (HTTP ${response.status})`);
  return response.json() as Promise<T>;
}

const colors = ["#008ffb", "#32d583", "#f7376b"];
const labels: Record<ProductionType, string> = { VAM: "VAM", CATALYST: "Catalyst", TEMP: "Temp" };
const units: Record<ProductionType, string> = { VAM: "kg", CATALYST: "kg", TEMP: "°C" };

function readingLabel(type: ProductionType, reading: ProductionReading | null, now: number, error?: string) {
  if (!reading) return error ?? "Tidak tersedia";
  const time = formatProductionReadingTime(reading.timestamp);
  return `${isProductionReadingStale(type, reading.timestamp, now) ? "Data usang · " : ""}${time}`;
}

export function ProductionWidget({ mode, widgetId, title }: WidgetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  // Hanya widget yang dekat viewport melakukan polling; riwayat dibagi melalui query key yang sama.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const live = useQuery({
    queryKey: ["production", title],
    queryFn: async ({ signal }) => {
      const data = await fetchJson<ProductionLive>(`/api/production/${encodeURIComponent(title)}`, signal);
      if (!Number.isFinite(Date.parse(data.serverTime))) throw new Error("Waktu server produksi tidak valid");
      return data;
    },
    enabled: visible,
    refetchInterval: 10_000,
    retry: 1
  });
  const history = useQuery({
    // Endpoint mengembalikan semua reaktor, sehingga query dapat dipakai bersama.
    queryKey: ["production-history"],
    queryFn: ({ signal }) => fetchJson<ProductionHistory>("/api/production/history", signal),
    enabled: visible,
    staleTime: 300_000,
    refetchInterval: 300_000,
    retry: 1
  });
  const reactorHistory = history.data?.[title];
  const productSubtitle = live.data && !live.data.productError
    ? `Product Name: ${live.data.product?.name ?? "Tidak tersedia"} · Batch Number: ${live.data.product?.code ?? "Tidak tersedia"}`
    : undefined;
  // Waktu server menghindari status usang palsu saat jam browser tidak sinkron.
  const serverTime = live.data ? Date.parse(live.data.serverTime) : NaN;
  const series = productionTypes.map((type) => ({
    name: labels[type],
    data: productionSeries(reactorHistory?.[type] ?? [], live.data?.readings[type] ?? null, serverTime, type)
  }));
  const options: ApexOptions = {
    colors,
    stroke: { curve: "straight", width: 2 },
    fill: { opacity: 1 },
    markers: { size: 0, hover: { size: 0 } },
    dataLabels: { enabled: false },
    xaxis: {
      type: "datetime",
      // Rentang tetap tiga jam walau data riwayat hanya mencakup sebagian jendela.
      min: Number.isFinite(serverTime) ? serverTime - 3 * 60 * 60_000 : undefined,
      max: Number.isFinite(serverTime) ? serverTime : undefined,
      labels: { formatter: (_value, timestamp) => formatProductionAxisTime(timestamp) },
      tickAmount: 4
    },
    yaxis: [
      // VAM dan Catalyst berbagi satuan berat; suhu memiliki sumbu kanan sendiri.
      { seriesName: ["VAM", "Catalyst"], title: { text: "Berat (kg)" }, labels: { formatter: (value) => value.toFixed(0) } },
      { seriesName: "Temp", opposite: true, title: { text: "Suhu (°C)" }, labels: { formatter: (value) => value.toFixed(0) } }
    ],
    legend: { show: true },
    tooltip: { x: { formatter: formatProductionTooltipTime } },
    grid: { borderColor: "var(--app-border)" },
    noData: { text: "Belum ada riwayat" }
  };
  return (
    <div ref={ref} className="production-widget">
      <WidgetCard mode={mode} widgetId={widgetId} title={title} subtitle={productSubtitle} showDummyBadge={false}
        loading={visible && live.isLoading} error={live.isError ? live.error.message : null} onRetry={() => void live.refetch()}>
        <div className="production-content">
          {live.data?.productError && <div className="production-meta" role="alert">{live.data.productError}</div>}
          {live.data?.product && <div className="production-meta">Data terakhir: {live.data.product.recordedAt} (waktu database)</div>}
          <div className="production-history-label">Riwayat 3 jam · rata-rata 5 menit</div>
          <div className="production-chart">
            {history.isError ? <p role="alert">Riwayat tidak dapat dimuat. <button type="button" onClick={(event) => { event.stopPropagation(); void history.refetch(); }}>Coba lagi</button></p>
              : history.isLoading && visible ? <p role="status">Memuat riwayat…</p>
                : visible && <ApexChart type="line" label={`Grafik ${title}, rata-rata lima menit selama 3 jam`} series={series} options={options} />}
          </div>
          <div className="production-readings">
            {productionTypes.map((type) => {
              const reading = live.data?.readings[type] ?? null;
              return <div key={type}>
                <span>{labels[type]}</span>
                <strong>{reading ? `${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(reading.value)} ${units[type]}` : "—"}</strong>
                {type !== "TEMP" && <span title="Nilai default; data rate belum tersedia">Rate: 0.0</span>}
                <small>{readingLabel(type, reading, serverTime, live.data?.errors[type])}</small>
              </div>;
            })}
          </div>
        </div>
      </WidgetCard>
    </div>
  );
}
