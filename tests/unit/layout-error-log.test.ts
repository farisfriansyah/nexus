import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  editable: vi.fn(), published: vi.fn(), save: vi.fn(), reset: vi.fn(), publish: vi.fn(), validate: vi.fn(), session: vi.fn()
}));
vi.mock("@/features/layout/store", () => ({
  getEditableLayout: mocks.editable,
  getPublishedLayout: mocks.published,
  saveDraft: mocks.save,
  resetLayout: mocks.reset,
  publishDraft: mocks.publish,
  validateLayout: mocks.validate
}));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.session, requireManagementAccess: mocks.session }));

import { GET, PUT } from "../../src/app/api/layout/[tab]/route";
import { POST } from "../../src/app/api/layout/[tab]/publish/route";

describe("layout error logging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("logs a draft lookup failure and still returns the published layout", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.session.mockResolvedValue({ user: {} });
    mocks.editable.mockRejectedValue(new Error("secret"));
    mocks.published.mockResolvedValue({ layout: {}, source: "published" });
    const response = await GET(new Request("http://localhost/api/layout/plant-kpi?draft=1"), { params: Promise.resolve({ tab: "plant-kpi" }) });
    expect(response.status).toBe(200);
    expect((await response.json()).source).toBe("published");
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });

  it("logs save and publish failures without changing their error responses", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.session.mockResolvedValue({ user: {} });
    mocks.validate.mockReturnValue({ ok: true, layout: {} });
    mocks.save.mockRejectedValue(new Error("secret"));
    mocks.publish.mockRejectedValue(new Error("secret"));
    const ctx = { params: Promise.resolve({ tab: "plant-kpi" }) };
    const save = await PUT(new Request("http://localhost/api/layout/plant-kpi", { method: "PUT", body: "{}" }), ctx);
    const publish = await POST(new Request("http://localhost/api/layout/plant-kpi/publish", { method: "POST" }), ctx);
    expect([save.status, publish.status]).toEqual([503, 503]);
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });
});
