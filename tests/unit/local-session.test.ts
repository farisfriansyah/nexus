import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), headers: vi.fn(), cookies: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/audit", () => ({ recordSecurityAudit: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mocks.headers, cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));

import { requireManagementAccess, requireSession } from "../../src/lib/auth/session";

describe("local development session", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_LOCAL_BYPASS", "1");
    vi.stubEnv("AUTH_DEV_LOGIN", "");
    vi.stubEnv("AUTH_E2E_BYPASS", "");
    mocks.headers.mockResolvedValue(new Headers({ host: "localhost:3000" }));
    mocks.cookies.mockResolvedValue({ has: () => false });
    mocks.auth.mockResolvedValue(null);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("provides the dev role for both private pages and management APIs", async () => {
    expect((await requireSession()).user).toMatchObject({ name: "Dev User (localhost)", role: "dev" });
    expect((await requireManagementAccess()).user.role).toBe("dev");
    expect(mocks.auth).not.toHaveBeenCalled();
  });

  it("requires normal authentication on other hosts and in production", async () => {
    mocks.headers.mockResolvedValue(new Headers({ host: "plant.example.com" }));
    await expect(requireSession()).rejects.toThrow("redirect:/login");
    vi.stubEnv("NODE_ENV", "production");
    mocks.headers.mockResolvedValue(new Headers({ host: "localhost:3000" }));
    await expect(requireSession()).rejects.toThrow("redirect:/login");
  });

  it("preserves the separate viewer session used in end-to-end tests", async () => {
    vi.stubEnv("AUTH_E2E_BYPASS", "1");
    expect((await requireSession()).user.role).toBe("viewer");
  });
});
