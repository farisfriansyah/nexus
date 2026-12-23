import { describe, expect, it } from "vitest";
import { accident, forklift, otd, planningAccuracy, stockRatio, whseUtil } from "@/features/logistik/thresholds";
import { deliveryExample, deliverySummary, generateDummyMonthly, mulberry32 } from "@/features/logistik/dummy";
import { logistikSlides } from "@/features/logistik/slides.config";
import { legacyToGrid } from "@/config/layouts/legacy";
import { packSlide } from "@/features/layout/resolver";

describe("threshold Logistik", () => {
  it("menerapkan batas OTD", () => {
    expect(otd(79.99)).toBe("red");
    expect(otd(80)).toBe("yellow");
    expect(otd(89.99)).toBe("yellow");
    expect(otd(90)).toBe("green");
  });
  it("menerapkan batas arah terbalik", () => {
    expect(whseUtil(94.99)).toBe("yellow");
    expect(whseUtil(95)).toBe("yellow");
    expect(whseUtil(95.01)).toBe("red");
    expect(forklift(79.99)).toBe("green");
    expect(forklift(80)).toBe("yellow");
    expect(forklift(85)).toBe("yellow");
    expect(forklift(85.01)).toBe("red");
  });
  it("menguji planning, rasio stock, dan kecelakaan", () => {
    expect(planningAccuracy(69.99)).toBe("red");
    expect(planningAccuracy(70)).toBe("yellow");
    expect(planningAccuracy(90)).toBe("green");
    expect(stockRatio(0)).toBe("red");
    expect(stockRatio(1)).toBe("yellow");
    expect(stockRatio(1.5)).toBe("yellow");
    expect(stockRatio(1.51)).toBe("green");
    expect(accident(0)).toBe("green");
    expect(accident(3)).toBe("yellow");
    expect(accident(4)).toBe("red");
  });
});

describe("dummy Logistik", () => {
  it("menghitung fulfillment dengan outstanding bulan sebelumnya tanpa menghitung ulang SO", () => {
    const rows = deliveryExample(2026).slice(0, 9);
    for (let index = 0; index < rows.length; index += 1) {
      const available = rows[index].order + (rows[index - 1]?.outstanding ?? 0);
      expect(rows[index].delivered + rows[index].outstanding).toBe(available);
      expect(rows[index].fulfillment).toBeCloseTo(rows[index].delivered / available * 100);
    }
    const summary = deliverySummary(rows);
    expect(summary.variance).toBe(-rows[rows.length - 1].outstanding);
    expect(summary.fulfillment).toBeCloseTo(summary.delivered / summary.order * 100);
    expect(deliverySummary([]).fulfillment).toBeNull();
  });
  it("deterministik untuk widget dan periode", () => {
    expect(generateDummyMonthly("logistik.otd", "2026-09")).toEqual(generateDummyMonthly("logistik.otd", "2026-09"));
  });
  it("membangkitkan nilai stabil dari PRNG", () => {
    const first = mulberry32(123);
    expect([first(), first(), first()]).toEqual([0.7872516233474016, 0.1785435655619949, 0.49531551403924823]);
  });
});

describe("registry slide Logistik", () => {
  it("menyusun tiga widget Delivery Efficiency dalam grid TV", () => {
    const slide = legacyToGrid(logistikSlides).slides.find((item) => item.id === "logistik-p6");
    expect(slide).toBeDefined();
    const { placed, overflow } = packSlide(slide!.items, slide!.rows);
    expect(overflow).toHaveLength(0);
    expect(placed.map(({ widgetId, x, y, w, h }) => [widgetId, x, y, w, h])).toEqual([
      ["logistik.eff-output-whse-a", 0, 0, 12, 2],
      ["logistik.eff-output-delivery", 0, 2, 12, 2],
      ["logistik.eff-bbm", 0, 4, 12, 2]
    ]);
  });

  it("memiliki 29 slide dengan urutan 1–29", () => {
    expect(logistikSlides.slides).toHaveLength(29);
    expect(logistikSlides.slides.map((slide) => slide.id)).toEqual([
      ...Array.from({ length: 26 }, (_, index) => `logistik-p${index + 1}`),
      "logistik-p27",
      "logistik-p28",
      "logistik-p29"
    ].sort((a, b) => Number(a.split("p")[1]) - Number(b.split("p")[1])));
  });
});
