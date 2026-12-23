import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn(), session: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ $queryRaw: mocks.query }) }));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.session }));

import { getProductionHistory, getProductionLive } from "../../src/features/production/server";
import { GET } from "../../src/app/api/production/[reactor]/route";
import { analyticLayouts, tvLayouts } from "../../src/config/layouts/seed";
import { packSlide } from "../../src/features/layout/resolver";
import { isProductionReadingStale, productionSeries } from "../../src/features/production/config";
import { formatProductionAxisTime, formatProductionReadingTime, formatProductionTooltipTime } from "../../src/features/production/format";

describe("production sensors", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.query.mockResolvedValue([]);
    mocks.session.mockResolvedValue({});
  });
  afterEach(() => vi.unstubAllGlobals());

  it("uses configured ports for weight and database samples for temperature", async () => {
    mocks.query.mockResolvedValueOnce([
      { id: 1, reactorId: "RH", tipe: "VAM", listenerApiPort: "7013" },
      { id: 2, reactorId: "RH", tipe: "CATALYST", listenerApiPort: "7036" },
      { id: 3, reactorId: "RH", tipe: "TEMP", listenerApiPort: "8071" }
    ]).mockResolvedValueOnce([{ value: 48.1, timestamp: "2026-12-07T10:00:00+07:00" }]);
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      processedWeight: "1.5", timestamp: "2026-12-07T10:00:00+07:00"
    })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await getProductionLive("RH");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://iot.plantvision.mikatasa.com/7013/weight", "https://iot.plantvision.mikatasa.com/7036/weight"
    ]);
    expect(result.readings).toEqual({
      VAM: { value: 1.5, timestamp: "2026-12-07T10:00:00+07:00" },
      CATALYST: { value: 1.5, timestamp: "2026-12-07T10:00:00+07:00" },
      TEMP: { value: 48.1, timestamp: "2026-12-07T10:00:00+07:00" }
    });
  });

  it("reports missing, duplicate and failed sensors rather than inventing readings", async () => {
    mocks.query.mockResolvedValueOnce([
      { id: 1, reactorId: "RI", tipe: "VAM", listenerApiPort: "7013" },
      { id: 2, reactorId: "RI", tipe: "VAM", listenerApiPort: "7014" },
      { id: 3, reactorId: "RI", tipe: "TEMP", listenerApiPort: "8071" }
    ]).mockResolvedValueOnce([{ value: null, timestamp: "2026-12-07T10:00:00+07:00" }]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await getProductionLive("RI");
      expect(result.readings).toEqual({ VAM: null, CATALYST: null, TEMP: null });
      expect(result.errors).toEqual({ VAM: "Konfigurasi sensor duplikat", CATALYST: "Sensor belum tersedia", TEMP: "Suhu belum tersedia" });
    } finally { log.mockRestore(); }
  });

  it("rejects malformed or unavailable upstream readings", async () => {
    mocks.query.mockResolvedValueOnce([{ id: 1, reactorId: "RB", tipe: "VAM", listenerApiPort: "7001" }]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ processedWeight: "bad", timestamp: "bad" }))));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await getProductionLive("RB");
      expect(result.readings.VAM).toBeNull();
      expect(result.errors.VAM).toBeTruthy();
    } finally { log.mockRestore(); }
  });

  it("uses the newest product record for the requested reactor", async () => {
    mocks.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ product_name: " Produk A ", product_code: " Batch 123 ", recorded_at: "23-12-2026 09:43" }]);
    const result = await getProductionLive("RB");
    expect(result.product).toEqual({ name: "Produk A", code: "Batch 123", recordedAt: "23-12-2026 09:43" });
    const [sql, reactor] = mocks.query.mock.calls[1]!;
    expect(sql.join("?")).toMatch(/WHERE reactor_id = \?\s+ORDER BY created_date DESC, id DESC\s+LIMIT 1/);
    expect(reactor).toBe("RB");
  });

  it("distinguishes missing product data from a database error without hiding sensor readings", async () => {
    mocks.query.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    expect((await getProductionLive("S10")).product).toBeNull();
    mocks.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ product_name: null, product_code: "  ", recorded_at: "23-12-2026 09:43" }]);
    expect((await getProductionLive("RB")).product).toEqual({ name: null, code: null, recordedAt: "23-12-2026 09:43" });
    mocks.query.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("database failure"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await getProductionLive("RB");
      expect(result.product).toBeNull();
      expect(result.productError).toBe("Data produk tidak dapat dibaca");
      expect(result.errors.VAM).toBe("Sensor belum tersedia");
      expect(log).toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });

  it("groups valid historical samples without converting null values to zero", async () => {
    mocks.query.mockResolvedValueOnce([
      { reactorId: "RB", tipe: "TEMP", bucket: "2026-12-07T10:00:00+07:00", value: 40 },
      { reactorId: "RB", tipe: "TEMP", bucket: "2026-12-07T10:05:00+07:00", value: null }
    ]);
    expect(await getProductionHistory()).toEqual({ RB: { TEMP: [{ timestamp: "2026-12-07T10:00:00+07:00", value: 40 }] } });
    expect(mocks.query.mock.calls[0]![0].join("?")).toMatch(/w\.timestamp\s*>=.*INTERVAL 3 HOUR/s);
    expect(mocks.query.mock.calls[0]![0].join("?")).toMatch(/w\.timestamp\s*<=/);
  });

  it("rejects arbitrary reactor identifiers before accessing the database", async () => {
    const response = await GET(new Request("http://localhost/api/production/unknown"), { params: Promise.resolve({ reactor: "unknown" }) });
    expect(response.status).toBe(404);
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

it("places the requested reactors on five complete two-by-two slides", () => {
  const expected = [
    ["rb", "rc", "rd", "rh"], ["re", "rf", "rg", "rj"], ["rk", "ri", "s9", "s10"],
    ["s1", "s2", "s3", "s4"], ["s5", "s6", "s7", "s8"]
  ].map((slide) => slide.map((name) => `production-${name}`));
  const tv = tvLayouts["produksi-packing"]!;
  const analytic = analyticLayouts["produksi-packing"]!;
  expect(tv.slides.map((slide) => slide.items.map((item) => item.widgetId))).toEqual(expected);
  expect(analytic.slides.map((slide) => slide.rows.flatMap((row) => row.columns.map((column) => column.widgetId)))).toEqual(expected);
  for (const slide of tv.slides) {
    const packed = packSlide(slide.items, slide.rows);
    expect(packed.overflow).toEqual([]);
    expect(packed.placed.map(({ x, y, w, h }) => [x, y, w, h])).toEqual([
      [0, 0, 6, 1], [6, 0, 6, 1], [0, 1, 6, 1], [6, 1, 6, 1]
    ]);
  }
});

it("adds fresh live readings to the chart without joining large gaps or stale readings", () => {
  const now = Date.parse("2026-12-07T03:20:00Z");
  const points = [{ timestamp: "2026-12-07T10:00:00+07:00", value: 10 }];
  const recent = { timestamp: "2026-12-07T10:19:55+07:00", value: 15 };
  expect(productionSeries(points, recent, now, "VAM")).toEqual([
    { x: Date.parse(points[0]!.timestamp), y: 10 },
    { x: Date.parse(points[0]!.timestamp) + 1, y: null },
    { x: Date.parse(recent.timestamp), y: 15 }
  ]);
  expect(productionSeries(points, { ...recent, timestamp: "2026-12-07T10:10:00+07:00" }, now, "VAM")).toHaveLength(1);
});

it("uses the source sampling cadence to determine freshness and chart inclusion", () => {
  const now = Date.parse("2026-12-07T03:20:00Z");
  const at = (age: number) => new Date(now - age).toISOString();
  expect(isProductionReadingStale("TEMP", at(60_000), now)).toBe(false);
  expect(isProductionReadingStale("TEMP", at(90_000), now)).toBe(false);
  expect(isProductionReadingStale("TEMP", at(90_001), now)).toBe(true);
  expect(isProductionReadingStale("VAM", at(30_000), now)).toBe(false);
  expect(isProductionReadingStale("VAM", at(30_001), now)).toBe(true);
  expect(isProductionReadingStale("CATALYST", at(-30_001), now)).toBe(true);
  expect(isProductionReadingStale("TEMP", "invalid", now)).toBe(true);
  expect(productionSeries([], { value: 42, timestamp: at(60_000) }, now, "TEMP")).toHaveLength(1);
  expect(productionSeries([], { value: 42, timestamp: at(90_001) }, now, "TEMP")).toHaveLength(0);
});

it("formats valid chart timestamps in Jakarta and handles invalid time values", () => {
  const timestamp = Date.parse("2026-12-07T03:20:00Z");
  expect(formatProductionAxisTime(timestamp)).toBe("10.20");
  expect(formatProductionTooltipTime(timestamp)).toContain("10.20.00 WIB");
  expect(formatProductionTooltipTime(String(timestamp))).toContain("10.20.00 WIB");
  expect(formatProductionTooltipTime("2026-12-07T10:20:00+07:00")).toContain("10.20.00 WIB");
  expect(formatProductionReadingTime("2026-12-07T10:20:00+07:00")).toBe("10.20.00 WIB");
  expect(formatProductionAxisTime(NaN)).toBe("–");
  expect(formatProductionAxisTime(undefined)).toBe("–");
  expect(formatProductionTooltipTime("")).toBe("Waktu tidak tersedia");
  expect(formatProductionTooltipTime("invalid")).toBe("Waktu tidak tersedia");
  expect(formatProductionTooltipTime(1e20)).toBe("Waktu tidak tersedia");
  expect(formatProductionReadingTime("invalid")).toBe("Waktu tidak tersedia");
});
