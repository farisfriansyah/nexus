import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    testStream: { count: () => number; open: () => void; fail: () => void; reconnect: () => void };
  }
}

test("analytics widgets and global alerts share each Travo request", async ({ page }) => {
  const counts = new Map<number, number>();
  const phase = { v: 234, i: 100, kw: 0, pf: 1, vl: 0, vbar: 0, ibar: 0 };
  const weight = {
    energy: 0, pt: 0, pft: 0.95, freq: 50, dem: 0,
    l1: phase, l2: phase, l3: phase, Zpt: 0, Zqt: 0, Zst: 0, imbalance: 0
  };
  await page.route("**/api/travo/*", async (route) => {
    const unit = Number(new URL(route.request().url()).pathname.split("/").pop());
    counts.set(unit, (counts.get(unit) ?? 0) + 1);
    await route.fulfill({ json: {
      unit, machineId: `T${unit}-TRAVO`, port: "8221", rawWeight: weight,
      processedWeight: weight, timestamp: new Date().toISOString()
    } });
  });
  await page.route("**/api/notifications**", (route) => route.fulfill({ json: { unread: 0, active: [], items: [], nextCursor: null } }));
  await page.route("**/api/indicator-thresholds", (route) => route.fulfill({ json: { indicators: [] } }));
  await page.goto("/analytics/ops-eng");
  await expect(page.locator('[data-widget="ops-phase-r"]').first()).toBeVisible();
  await expect.poll(() => counts.size).toBe(4);
  for (const unit of [1, 2, 3, 4]) {
    expect(counts.get(unit)).toBeGreaterThanOrEqual(1);
    expect(counts.get(unit)).toBeLessThanOrEqual(2);
  }
});

test("reconnects scheduled streams without an error and restarts heartbeat fallback after recovery", async ({ page }) => {
  const errors: string[] = [];
  let heartbeats = 0;
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.clock.install();
  await page.addInitScript(() => {
    const streams: TestEventSource[] = [];
    class TestEventSource extends EventTarget {
      onopen: ((event: Event) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      onmessage: ((event: MessageEvent) => void) | null = null;
      constructor(readonly url: string) {
        super();
        if (url === "/api/mock/stream") streams.push(this);
      }
      close() {}
    }
    Object.defineProperty(window, "EventSource", { value: TestEventSource });
    window.testStream = {
      count: () => streams.length,
      open: () => streams.at(-1)?.onopen?.(new Event("open")),
      fail: () => streams.at(-1)?.onerror?.(new Event("error")),
      reconnect: () => streams.at(-1)?.dispatchEvent(new MessageEvent("reconnect", { data: "{}" }))
    };
  });
  await page.route("**/api/mock/heartbeat", (route) => {
    heartbeats += 1;
    return route.fulfill({ status: heartbeats === 1 ? 503 : 200, json: {} });
  });
  await page.route("**/api/notifications**", (route) => route.fulfill({ json: { unread: 0, active: [], items: [], nextCursor: null } }));
  await page.route("**/api/travo/**", (route) => route.fulfill({ status: 503, json: { error: "Test" } }));
  await page.route("**/api/indicator-thresholds", (route) => route.fulfill({ json: { indicators: [] } }));
  await page.goto("/analytics/plant-kpi");
  await expect.poll(() => page.evaluate(() => window.testStream.count())).toBeGreaterThan(0);
  const initial = await page.evaluate(() => {
    window.testStream.open();
    const count = window.testStream.count();
    window.testStream.reconnect();
    return count;
  });
  expect(await page.evaluate(() => window.testStream.count())).toBe(initial + 1);
  expect(errors.filter((message) => message.includes("stream terputus"))).toHaveLength(0);

  for (let cycle = 1; cycle <= 2; cycle += 1) {
    await page.evaluate(() => { window.testStream.open(); window.testStream.fail(); });
    await page.clock.runFor(2_000);
    await page.evaluate(() => window.testStream.fail());
    await page.clock.runFor(4_000);
    await page.evaluate(() => window.testStream.fail());
    await page.clock.runFor(16_000);
    await expect.poll(() => heartbeats).toBeGreaterThanOrEqual(cycle);
  }
  await expect.poll(() => errors.some((message) => message.includes("heartbeat gagal (HTTP 503)"))).toBe(true);
  expect(errors.filter((message) => message.includes("stream terputus"))).toHaveLength(2);
});
