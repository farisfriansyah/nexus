"use client";

import { useState } from "react";
import type { ApexOptions } from "apexcharts";
import type { WidgetProps } from "@/features/widgets-registry/types";
import { deliveryExample, deliverySummary, deliveryYears, monthLabels, mulberry32, seedFromText } from "@/features/logistik/dummy";
import { formatNumber } from "@/features/logistik/format";
import { forklift, oos, otd, planningAccuracy, stockRatio, whseUtil } from "@/features/logistik/thresholds";
import { ApexChart } from "@/widgets/_primitives/apex-chart";
import { WidgetCard } from "@/widgets/_primitives/widget-card";
import "./widget.css";

const colors = ["#30a47c", "#6c9cde", "#e7a63b", "#bb86d5", "#e47777"];
const exampleMonthCount = 9;
const rowsFor = (year: number) => deliveryExample(year).slice(0, exampleMonthCount);
const n = (value: number, digits = 0) => formatNumber(value, digits);

const chartBase: ApexOptions = {
  chart: { toolbar: { show: false } },
  colors,
  dataLabels: { enabled: false },
  stroke: { width: 3, curve: "straight" },
  grid: { borderColor: "var(--app-border)", padding: { top: 0, bottom: 0 } },
  legend: { show: true, position: "top", fontSize: "12px" },
  tooltip: { shared: true, intersect: false },
  xaxis: { labels: { style: { colors: "var(--app-muted)" } } }
};

function Chart({ title, type, series, options = {} }: {
  title: string;
  type: "bar" | "line" | "pie";
  series: NonNullable<ApexOptions["series"]>;
  options?: ApexOptions;
}) {
  return <ApexChart className="logistik-chart" label={title} type={type} series={series} options={{ ...chartBase, ...options }} height="100%" />;
}

function DataTable({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return <div className="logistik-table-wrap"><table className="logistik-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function YearFilter({ years, selected, onChange }: { years: number[]; selected: number[]; onChange: (years: number[]) => void }) {
  return <fieldset className="logistik-years"><legend>Tahun</legend>{years.map((year) => <label key={year}><input type="checkbox" checked={selected.includes(year)} onChange={() => onChange(selected.includes(year) ? selected.filter((item) => item !== year) : [...selected, year])} /> {year}</label>)}</fieldset>;
}

function Delivery({ widgetId, title }: WidgetProps) {
  const [selected, setSelected] = useState([2026, 2025]);
  const [period, setPeriod] = useState<"month" | "week">("month");
  const selectedYears = deliveryYears.filter((year) => selected.includes(year));
  const current = rowsFor(2026);
  const summary = deliverySummary(current);
  const [baseYear, setBaseYear] = useState(2026);
  const baseTotal = deliverySummary(rowsFor(baseYear)).delivered;
  const basePrevious = deliverySummary(rowsFor(baseYear - 1)).delivered;
  const baseNames = ["Waterbased", "Acrylic", "Solventbased"];
  const shares = [0.48, 0.22, 0.30];
  const products = Array.from({ length: 10 }, (_, index) => ({ name: `FG-${String(index + 1).padStart(2, "0")}`, category: baseNames[index % 3], volume: (period === "month" ? 280 : 70) - index * (period === "month" ? 20 : 5) }));
  const productTotal = products.reduce((sum, item) => sum + item.volume, 0);

  if (widgetId === "logistik.order-fulfillment") {
    const series: NonNullable<ApexOptions["series"]> = [
      { name: "SO baru (Ton)", type: "column", data: current.map((row) => row.order) },
      { name: "Delivery (Ton)", type: "column", data: current.map((row) => row.delivered) },
      { name: "Fulfillment bulanan (%)", type: "line", data: current.map((row) => Number(row.fulfillment.toFixed(1))) }
    ];
    return <div className="logistik-content">
      <div className="logistik-toolbar"><div className="logistik-kpi"><span>Fulfillment kumulatif 2026</span><strong>{n(summary.fulfillment ?? 0, 1)}%</strong><small>Delivery / SO baru · Jan–Sep</small></div><YearFilter years={deliveryYears} selected={selected} onChange={setSelected} /></div>
      <div className="logistik-plot"><Chart title={title} type="line" series={series} options={{ xaxis: { categories: current.map((row) => row.label) }, stroke: { width: [0, 0, 3] }, yaxis: [{ seriesName: "SO baru (Ton)", title: { text: "Ton" } }, { seriesName: "SO baru (Ton)", show: false }, { opposite: true, min: 0, max: 100, title: { text: "%" } }] }} /></div>
      <DataTable headers={["Tahun", "SO baru (Ton)", "Delivery (Ton)", "Selisih (Ton)", "Fulfillment"]} rows={selectedYears.map((year) => { const total = deliverySummary(rowsFor(year)); return [year, n(total.order), n(total.delivered), n(total.variance), `${n(total.fulfillment ?? 0, 1)}%`]; })} />
      <small className="logistik-note">Fulfillment bulanan = delivery / (SO baru + outstanding bulan sebelumnya). Contoh tanpa outstanding awal tahun.</small>
    </div>;
  }
  if (widgetId === "logistik.cumulative-delivery-yoy") {
    const series = [2026, 2025].map((year) => { let sum = 0; return { name: String(year), data: rowsFor(year).map((row) => sum += row.delivered) }; });
    return <div className="logistik-content"><div className="logistik-kpi"><span>Akumulasi Jan–Sep 2026</span><strong>{n(summary.delivered)} ton</strong></div><div className="logistik-plot"><Chart title={title} type="line" series={series} options={{ xaxis: { categories: current.map((row) => row.label) }, yaxis: { title: { text: "Ton" } }, stroke: { width: [4, 2], curve: "straight" } }} /></div></div>;
  }
  if (widgetId === "logistik.five-year-delivery") {
    const totals = deliveryYears.map((year) => deliverySummary(rowsFor(year)).delivered);
    const previous = deliverySummary(rowsFor(deliveryYears[0] - 1)).delivered;
    return <div className="logistik-content"><div className="logistik-note">Akumulasi Jan–Sep setiap tahun · perbandingan setara</div><div className="logistik-plot"><Chart title={title} type="bar" series={[{ name: "Delivery (Ton)", type: "column", data: totals }, { name: "Growth YoY (%)", type: "line", data: totals.map((value, i) => Number(((value / (totals[i - 1] ?? previous) - 1) * 100).toFixed(1))) }]} options={{ xaxis: { categories: deliveryYears.map(String) }, stroke: { width: [0, 3] }, yaxis: [{ title: { text: "Ton" } }, { opposite: true, title: { text: "YoY %" } }] }} /></div><DataTable headers={["Tahun", "Ton", "YoY"]} rows={totals.map((value, i) => [deliveryYears[i], n(value), `${n((value / (totals[i - 1] ?? previous) - 1) * 100, 1)}%`])} /></div>;
  }
  if (widgetId === "logistik.product-base-delivery") {
    return <div className="logistik-content"><label className="logistik-select">Tahun <select value={baseYear} onChange={(event) => setBaseYear(Number(event.target.value))}>{deliveryYears.map((year) => <option key={year} value={year}>{year}</option>)}</select></label><div className="logistik-plot"><Chart title={title} type="pie" series={shares.map((share) => Math.round(baseTotal * share))} options={{ labels: baseNames, legend: { position: "bottom" } }} /></div><DataTable headers={["Base", "Ton", "Kontribusi", "Rata-rata/bln", "YoY"]} rows={baseNames.map((name, i) => [name, n(baseTotal * shares[i]), `${n(shares[i] * 100)}%`, n(baseTotal * shares[i] / exampleMonthCount, 1), `${n((baseTotal / basePrevious - 1) * 100, 1)}%`])} /></div>;
  }
  return <div className="logistik-content"><label className="logistik-select">Periode <select value={period} onChange={(event) => setPeriod(event.target.value === "week" ? "week" : "month")}><option value="month">Bulanan</option><option value="week">Mingguan</option></select></label><div className="logistik-top"><div className="logistik-plot"><Chart title={title} type="bar" series={[{ name: "Delivery (Ton)", data: products.map((item) => item.volume) }]} options={{ xaxis: { categories: products.map((item) => item.name) }, plotOptions: { bar: { horizontal: true, barHeight: "70%" } }, stroke: { width: 0 } }} /></div><DataTable headers={["Rank", "Produk", "Base", "Ton", "Share*"]} rows={products.map((item, index) => [index + 1, item.name, item.category, n(item.volume), `${n(item.volume / productTotal * 100, 1)}%`])} /></div><small className="logistik-note">*Share terhadap total 10 produk contoh, bukan seluruh delivery.</small></div>;
}

function OtdView() {
  const segments = [{ name: "Cabang", total: 120, onTime: 112 }, { name: "Industri", total: 90, onTime: 78 }, { name: "Retail", total: 75, onTime: 58 }, { name: "Member", total: 60, onTime: 55 }];
  const total = segments.reduce((sum, item) => sum + item.total, 0);
  const onTime = segments.reduce((sum, item) => sum + item.onTime, 0);
  return <div className="logistik-content"><div className="logistik-gauges">{segments.map((item) => {
    const value = item.onTime / item.total * 100;
    const status = otd(value);
    return <div className={`logistik-gauge is-${status}`} key={item.name}><span>{item.name}</span><strong>{n(value, 1)}%</strong><div className="logistik-meter"><span style={{ width: `${value}%` }} /></div><small>{n(item.onTime)} / {n(item.total)} tepat waktu</small></div>;
  })}</div><DataTable headers={["Segmen", "Order", "On time", "Terlambat", "OTD"]} rows={[...segments.map((item) => [item.name, item.total, item.onTime, item.total - item.onTime, `${n(item.onTime / item.total * 100, 1)}%`]), ["Overall", total, onTime, total - onTime, `${n(onTime / total * 100, 1)}%`]]} /><small className="logistik-note">Merah &lt;80% · Kuning 80–&lt;90% · Hijau ≥90%</small></div>;
}

function History({ widgetId, title }: WidgetProps) {
  const unit = widgetId.includes("inv-days") ? "hari" : widgetId.includes("dds") || widgetId.includes("accident") ? "kasus" : widgetId.includes("cost") ? "Rp/kg" : "%";
  const max = unit === "hari" ? 80 : unit === "kasus" ? 5 : unit === "Rp/kg" ? 1800 : widgetId.includes("deadstock") ? 15 : 5;
  const years = [2024, 2025, 2026];
  const series = years.map((year) => {
    const random = mulberry32(seedFromText(`${widgetId}-${year}`));
    return { name: String(year), data: monthLabels.slice(0, exampleMonthCount).map(() => Number((random() * max).toFixed(unit === "kasus" ? 0 : 1))) };
  });
  return <div className="logistik-content"><div className="logistik-note">Perbandingan bulanan · {unit} · Jan–Sep</div><div className="logistik-plot"><Chart title={title} type="bar" series={series} options={{ xaxis: { categories: monthLabels.slice(0, exampleMonthCount) }, yaxis: { title: { text: unit } }, stroke: { width: 0 }, plotOptions: { bar: { columnWidth: "70%" } } }} /></div><small className="logistik-note">{widgetId === "logistik.accident" ? "Target: 0 kasus." : "Target dan rincian sumber belum tersedia."}</small></div>;
}

function Operations({ widgetId, title, mode }: WidgetProps) {
  const areas = [{ name: "MA-1", capacity: 1000, occupied: 900 }, { name: "MA-4", capacity: 800, occupied: 680 }];
  const totalCapacity = areas.reduce((sum, area) => sum + area.capacity, 0);
  const totalOccupied = areas.reduce((sum, area) => sum + area.occupied, 0);
  if (widgetId.startsWith("logistik.whse-a-util")) {
    if (widgetId.endsWith("table")) return <div className="logistik-content"><DataTable headers={["Area", "Kapasitas", "Terisi", "Tersedia", "Utilisasi"]} rows={[...areas, { name: "Total", capacity: totalCapacity, occupied: totalOccupied }].map((area) => [area.name, area.capacity, area.occupied, area.capacity - area.occupied, `${n(area.occupied / area.capacity * 100, 1)}%`])} /><small className="logistik-note">Satuan: slot palet</small></div>;
    const area = widgetId.endsWith("ma1") ? areas[0] : widgetId.endsWith("ma4") ? areas[1] : { name: "Total", capacity: totalCapacity, occupied: totalOccupied };
    const value = area.occupied / area.capacity * 100;
    return <div className="logistik-content"><div className={`logistik-gauge is-${whseUtil(value)}`}><span>{area.name}</span><strong>{n(value, 1)}%</strong><div className="logistik-meter"><span style={{ width: `${value}%` }} /></div><small>{n(area.occupied)} / {n(area.capacity)} slot terisi</small></div><small className="logistik-note">Asumsi: 90–95% kuning; &gt;95% merah.</small></div>;
  }
  if (widgetId === "logistik.oos-alert") {
    const names = ["MM 20", "PVA", "NAGY", "SS 10", "SS 31", "SS 37", "MN 10C", "MP12A"];
    const values = [18, 35, 55, 80, 110, 30, 65, 90];
    const band = { ss: 20, buffer: 25, min: 50, max: 100 };
    return <div className="logistik-content"><div className="logistik-matrix">{names.map((name, index) => { const value = values[index]; return <div className={`logistik-gauge is-${oos(value, band)}`} key={name}><span>{name}</span><strong>{value}</strong><div className="logistik-meter"><span style={{ width: `${Math.min(value / band.max * 100, 100)}%` }} /></div><small>Contoh stok / maks. {band.max}</small></div>; })}</div><small className="logistik-note">Batas contoh; rentang safety stock–buffer masih perlu konfirmasi.</small></div>;
  }
  if (widgetId === "logistik.forklift-utilization") {
    const groups = [{ area: "Whse A MA-1", units: ["023", "027", "028", "BYD", "Nichiyu"] }, { area: "Whse A MA-4", units: ["B1", "B2"] }, { area: "Whse B MA-1", units: ["030", "022"] }, { area: "Autopack", units: ["029", "025", "025B"] }];
    return <div className="logistik-content"><div className="logistik-forklift">{groups.map((group, groupIndex) => <div key={group.area}><strong>{group.area}</strong><div className="logistik-forklift-units">{group.units.map((unit, index) => { const hours = 145 + groupIndex * 5 + index * 6; const value = hours / 200 * 100; return <div className={`logistik-gauge is-${forklift(value)}`} key={unit}><span>FKL {unit}</span><strong>{n(value, 1)}%</strong><small>{hours}/200 jam</small></div>; })}</div></div>)}</div><small className="logistik-note">Running hours / jam standar · data contoh</small></div>;
  }
  if (widgetId === "logistik.stock-vs-order") {
    const items = Array.from({ length: 8 }, (_, index) => { const physical = 120 + index * 20; const allocated = 20 + index * 5; const order = 135 - index * 8; const free = physical - allocated; return { name: `FG-${String(index + 1).padStart(2, "0")}`, physical, allocated, order, free, net: free - order, ratio: free / order }; }).sort((a, b) => a.ratio - b.ratio);
    const visible = mode === "tv" ? items.slice(0, 5) : items;
    return <div className="logistik-content"><div className="logistik-plot"><Chart title={title} type="bar" series={[{ name: "Free stock", data: visible.map((item) => item.free) }, { name: "Order", data: visible.map((item) => item.order) }]} options={{ xaxis: { categories: visible.map((item) => item.name) }, yaxis: { title: { text: "Unit contoh" } }, stroke: { width: 0 } }} /></div><DataTable headers={["Produk", "Physical", "Allocated", "Free", "Order", "Net", "Rasio", "Status"]} rows={visible.map((item) => [item.name, item.physical, item.allocated, item.free, item.order, item.net, `${n(item.ratio, 2)}×`, stockRatio(item.ratio)])} /><small className="logistik-note">Free = physical − allocated · Net = free − order · Rasio = free / order</small></div>;
  }
  if (widgetId.startsWith("logistik.eff-")) {
    const isFuel = widgetId === "logistik.eff-bbm";
    const rows = rowsFor(2026).map((row, index) => { const denominator = isFuel ? 12000 + index * 400 : 35 + index; return { ...row, denominator, ratio: row.delivered / denominator }; });
    const denominatorLabel = isFuel ? "BBM (liter)" : "Manpower";
    const ratioLabel = isFuel ? "Ton/liter" : "Ton/MP";
    return <div className="logistik-content"><div className="logistik-plot"><Chart title={title} type="line" series={[{ name: "Delivery (Ton)", type: "column", data: rows.map((row) => row.delivered) }, { name: denominatorLabel, type: "column", data: rows.map((row) => row.denominator) }, { name: ratioLabel, type: "line", data: rows.map((row) => Number(row.ratio.toFixed(2))) }]} options={{ xaxis: { categories: rows.map((row) => row.label) }, stroke: { width: [0, 0, 3] }, yaxis: [{ title: { text: "Ton" } }, { opposite: true, title: { text: denominatorLabel } }, { show: false }] }} /></div><DataTable headers={["Bulan", "Delivery (Ton)", denominatorLabel, ratioLabel]} rows={rows.map((row) => [row.label, n(row.delivered), n(row.denominator), n(row.ratio, 2)])} /></div>;
  }
  if (["logistik.planning-accuracy", "logistik.schedule-disruption", "logistik.cancellation-issue"].includes(widgetId)) {
    const plan = 100, realized = 85, inserted = 8, canceled = 4;
    const value = widgetId.endsWith("planning-accuracy") ? realized / plan * 100 : widgetId.endsWith("schedule-disruption") ? (inserted + canceled) / plan * 100 : canceled / plan * 100;
    const status = widgetId.endsWith("planning-accuracy") ? planningAccuracy(value) : "neutral";
    return <div className="logistik-content"><div className={`logistik-gauge is-${status}`}><span>{title}</span><strong>{n(value, 1)}%</strong><small>Rencana {plan} WO · realisasi {realized} · susulan {inserted} · batal {canceled}</small></div><small className="logistik-note">{widgetId.endsWith("planning-accuracy") ? "Realisasi / rencana · target minimum 70%" : widgetId.endsWith("schedule-disruption") ? "(Susulan + batal) / rencana awal" : "Batal / rencana"}</small></div>;
  }
  return <div className="logistik-empty">Visualisasi dan data untuk metrik ini belum tersedia.</div>;
}

export function LogistikWidget(props: WidgetProps) {
  const { mode, widgetId, title } = props;
  const isDelivery = ["logistik.order-fulfillment", "logistik.cumulative-delivery-yoy", "logistik.five-year-delivery", "logistik.product-base-delivery", "logistik.top10-fg-delivery"].includes(widgetId);
  const isHistory = ["logistik.inv-days-", "logistik.opname-", "logistik.dds-", "logistik.deadstock-"].some((prefix) => widgetId.startsWith(prefix)) || widgetId === "logistik.logistic-cost" || widgetId === "logistik.accident";
  return <WidgetCard mode={mode} widgetId={widgetId} title={title} subtitle="Contoh ilustrasi" showDummyBadge source="Data simulasi" updatedLabel="Bukan data aktual">
    {isDelivery ? <Delivery {...props} /> : widgetId === "logistik.otd" ? <OtdView /> : isHistory ? <History {...props} /> : <Operations {...props} />}
  </WidgetCard>;
}
