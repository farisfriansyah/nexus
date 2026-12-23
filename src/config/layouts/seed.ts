import type { TabLayout } from "@/features/layout/schema";
import { tabs } from "@/config/tabs";
import { legacyToGrid, type LegacyLayout } from "@/config/layouts/legacy";
import { opsEngLayout } from "@/widgets/ops-eng/layout";
import { logistikSlides } from "@/features/logistik/slides.config";
import { productionSlides } from "@/features/production/config";

const baseLayouts: Record<string, LegacyLayout> = {
  "plant-kpi": {
    tab: "plant-kpi",
    slides: [
      { id: "overview", title: "Ringkasan", rows: [
        { id: "kpis", height: 1, columns: ["availability", "performance", "quality", "oee"].map((widgetId) => ({ id: widgetId, widgetId })) },
        { id: "trends", height: 1, columns: [{ id: "production-trend", widgetId: "production-trend", span: 2 }, { id: "downtime", widgetId: "downtime" }, { id: "quality-trend", widgetId: "quality-trend" }] }
      ] },
      { id: "plant-health", title: "Kondisi Plant", rows: [
        { id: "status", height: 1, columns: [{ id: "line-status", widgetId: "line-status" }, { id: "energy", widgetId: "energy" }] },
        { id: "summary", height: 1, columns: [{ id: "shift-summary", widgetId: "shift-summary" }] }
      ] }
    ]
  },
  "produksi-packing": {
    tab: "produksi-packing",
    slides: productionSlides.map((reactors, index) => ({
      id: `production-${index + 1}`,
      title: `Production & Packaging ${index + 1}`,
      rows: [0, 1].map((row) => ({
        id: `row-${row + 1}`,
        height: 1,
        columns: reactors.slice(row * 2, row * 2 + 2).map((reactor) => ({
          id: `production-${reactor.toLowerCase()}`,
          widgetId: `production-${reactor.toLowerCase()}`
        }))
      }))
    }))
  },
  "ops-eng": opsEngLayout,
  "logistik": logistikSlides,
  reserved: {
    tab: "reserved",
    slides: [
      { id: "reserved-one", title: "Reserved", rows: [
        { id: "reserved-grid", height: 1, columns: ["reserved-a", "reserved-b", "reserved-c", "reserved-d"].map((widgetId) => ({ id: widgetId, widgetId })) }
      ] },
      { id: "reserved-two", title: "Reserved", rows: [
        { id: "reserved-focus", height: 1, columns: [{ id: "reserved-focus", widgetId: "reserved-focus" }] }
      ] }
    ]
  }
};

export const tvLayouts = Object.fromEntries(
  tabs.map(({ slug }) => [slug, legacyToGrid(baseLayouts[slug]!)])
) as Record<string, TabLayout>;

const logistikTvLayout = legacyToGrid({
  ...logistikSlides,
  slides: logistikSlides.slides.filter((slide) => slide.id !== "logistik-p27" && slide.id !== "logistik-p29")
});
tvLayouts.logistik = logistikTvLayout;

/** Analitik tetap memakai susunan baris/kolom bawaan (tidak ikut layout editor TV). */
export const analyticLayouts = Object.fromEntries(tabs.map(({ slug }) => [slug, baseLayouts[slug]!])) as Record<string, LegacyLayout>;
