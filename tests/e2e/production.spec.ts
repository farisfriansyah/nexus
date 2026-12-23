import { expect, test } from "@playwright/test";
import { formatProductionAxisTime } from "../../src/features/production/format";

test("shows live production readings and five reactor groups", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const timestamp = new Date().toISOString();
  const earlier = new Date(Date.now() - 5 * 60_000).toISOString();
  await page.route("**/api/production/*", (route) => route.fulfill({ json: {
    serverTime: timestamp,
    readings: { VAM: { value: 12.5, timestamp }, CATALYST: null, TEMP: { value: 42, timestamp } },
    errors: { CATALYST: "Sensor belum tersedia" },
    product: { name: "Produk A", code: "Batch 123", recordedAt: "23-12-2026 09:43" }
  } }));
  await page.route("**/api/production/history", (route) => route.fulfill({ json: {
    RB: {
      VAM: [{ timestamp: earlier, value: 10 }, { timestamp, value: 12.5 }],
      CATALYST: [{ timestamp: earlier, value: 4 }, { timestamp, value: 5 }],
      TEMP: [{ timestamp: earlier, value: 40 }, { timestamp, value: 42 }]
    }
  } }));
  await page.route("**/api/notifications**", (route) => route.fulfill({ json: { unread: 0, active: [], items: [], nextCursor: null } }));
  await page.route("**/api/travo/**", (route) => route.fulfill({ status: 503, json: { error: "Test" } }));
  await page.route("**/api/indicator-thresholds", (route) => route.fulfill({ json: { indicators: [] } }));
  await page.goto("/analytics/produksi-packing");
  await expect(page.getByRole("heading", { name: "Production & Packaging 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Production & Packaging 5" })).toBeAttached();
  const widget = page.locator('[data-widget="production-rb"]');
  await expect(widget.getByText("12,5 kg")).toBeVisible();
  await expect(widget.getByText("42,0 °C")).toBeVisible();
  await expect(widget.getByText("Sensor belum tersedia")).toBeVisible();
  await expect(widget.getByText("Rate: 0.0", { exact: true })).toHaveCount(2);
  await expect(widget.getByText("Riwayat 3 jam · rata-rata 5 menit")).toBeVisible();
  await expect(widget.getByRole("img", { name: "Grafik RB, rata-rata lima menit selama 3 jam" }).locator("svg.apexcharts-svg")).toBeVisible({ timeout: 15_000 });
  const paths = widget.locator(".apexcharts-line-series .apexcharts-line");
  await expect(paths).toHaveCount(3);
  for (const [index, color] of ["rgba(0,143,251,1)", "rgba(50,213,131,1)", "rgba(247,55,107,1)"].entries()) {
    await expect(paths.nth(index)).toHaveAttribute("stroke", color);
  }
  const markers = widget.locator(".apexcharts-line-series .apexcharts-marker");
  expect(await markers.count()).toBeGreaterThan(0);
  for (const marker of await markers.all()) await expect(marker).toHaveAttribute("default-marker-size", "0");
  const axisLabels = widget.locator(".apexcharts-xaxis-texts-g .apexcharts-xaxis-label");
  await expect(axisLabels).toHaveCount(5);
  await expect(axisLabels.first()).toHaveText(formatProductionAxisTime(Date.parse(timestamp) - 3 * 60 * 60_000));
  await expect(axisLabels.nth(3)).toHaveText(formatProductionAxisTime(Date.parse(timestamp) - 45 * 60_000));
  const grid = widget.locator(".apexcharts-grid");
  const box = await grid.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width * 0.99, box!.y + box!.height / 2);
  await expect(widget.locator(".apexcharts-tooltip-title")).toContainText("WIB");
  expect(errors).toEqual([]);
  const header = widget.locator(".wx-head");
  await expect(header.getByText("Product Name: Produk A")).toBeVisible();
  await expect(header.getByText("Batch Number: Batch 123")).toBeVisible();
  const machineBox = await header.getByRole("heading", { name: "RB" }).boundingBox();
  const productBox = await header.locator(".wx-sub").boundingBox();
  expect(machineBox).not.toBeNull();
  expect(productBox).not.toBeNull();
  expect(productBox!.x).toBeGreaterThanOrEqual(machineBox!.x + machineBox!.width);
  await expect(widget.getByText("Data terakhir: 23-12-2026 09:43 (waktu database)")).toBeVisible();
  await expect(widget.getByText("Production & Packaging")).toHaveCount(0);
});

test("refreshes every ten seconds and distinguishes current and stale temperature data", async ({ page }) => {
  let requests = 0;
  let stale = false;
  await page.addInitScript(() => {
    const now = Date.now;
    Date.now = () => now() + 2 * 60 * 60 * 1000;
  });
  await page.route("**/api/production/*", (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/RB")) requests += 1;
    const serverTime = Date.now();
    return route.fulfill({ json: {
      serverTime: new Date(serverTime).toISOString(),
      readings: {
        VAM: { value: 12.5, timestamp: new Date(serverTime - 5_000).toISOString() },
        CATALYST: null,
        TEMP: { value: 42, timestamp: new Date(serverTime - (stale ? 100_000 : 60_000)).toISOString() }
      },
      errors: { CATALYST: "Sensor belum tersedia" },
      product: stale ? { name: "Produk Baru", code: "B-2", recordedAt: "23-12-2026 10:00" } : null
    } });
  });
  await page.route("**/api/production/history", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/notifications**", (route) => route.fulfill({ json: { unread: 0, active: [], items: [], nextCursor: null } }));
  await page.route("**/api/travo/**", (route) => route.fulfill({ status: 503, json: { error: "Test" } }));
  await page.route("**/api/indicator-thresholds", (route) => route.fulfill({ json: { indicators: [] } }));
  await page.goto("/analytics/produksi-packing");
  const widget = page.locator('[data-widget="production-rb"]');
  await expect(widget.getByText("42,0 °C")).toBeVisible();
  await expect(widget.getByText("Product Name: Tidak tersedia")).toBeVisible();
  await expect(widget.getByText("Batch Number: Tidak tersedia")).toBeVisible();
  await expect(widget.getByText(/Data usang/)).toHaveCount(0);
  const initialRequests = requests;
  stale = true;
  await page.waitForTimeout(6_000);
  expect(requests).toBe(initialRequests);
  await expect.poll(() => requests, { timeout: 12_000 }).toBeGreaterThan(initialRequests);
  await expect(widget.getByText(/Data usang/)).toBeVisible();
  await expect(widget.getByText("Product Name: Produk Baru")).toBeVisible();
  await expect(widget.getByText("Batch Number: B-2")).toBeVisible();
});

test("logs browser errors and a failed production query while showing its error", async ({ page }) => {
  const messages: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") messages.push(message.text()); });
  await page.route("**/api/production/*", (route) => route.fulfill({ status: 503, json: { error: "Test" } }));
  await page.route("**/api/production/history", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/notifications**", (route) => route.fulfill({ json: { unread: 0, active: [], items: [], nextCursor: null } }));
  await page.route("**/api/travo/**", (route) => route.fulfill({ status: 503, json: { error: "Test" } }));
  await page.route("**/api/indicator-thresholds", (route) => route.fulfill({ json: { indicators: [] } }));
  await page.goto("/analytics/produksi-packing");
  await expect(page.locator('[data-widget="production-rb"]').getByText("Gagal memuat data (HTTP 503)")).toBeVisible();
  await expect.poll(() => messages.some((message) => message.includes("[error] Browser: query production gagal"))).toBe(true);
  await page.evaluate(() => {
    window.dispatchEvent(new ErrorEvent("error", { error: new TypeError("secret") }));
    window.dispatchEvent(new PromiseRejectionEvent("unhandledrejection", { promise: Promise.resolve(), reason: new Error("secret") }));
  });
  await expect.poll(() => messages.some((message) => message.includes("[error] Browser: error tidak tertangani"))).toBe(true);
  await expect.poll(() => messages.some((message) => message.includes("[error] Browser: promise ditolak tanpa penanganan"))).toBe(true);
  expect(messages.filter((message) => message.includes("[error] Browser:")).every((message) => !message.includes("secret"))).toBe(true);
});
