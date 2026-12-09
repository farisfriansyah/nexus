import { afterEach, describe, expect, it, vi } from "vitest";
import { isAllowedGoogleProfile } from "../../src/lib/auth/domain";
import { isDevLoginEnabled, isLocalDevBypass } from "../../src/lib/auth/dev-login";
import { hasManagementAccess, parseUserRole } from "../../src/lib/auth/roles";

describe("user roles", () => {
  it("recognizes the database dev role case-insensitively", () => {
    expect(parseUserRole(" Dev ")).toBe("dev");
  });

  it("grants management access to dev while keeping viewer read-only", () => {
    expect(hasManagementAccess("dev")).toBe(true);
    expect(hasManagementAccess("viewer")).toBe(false);
  });
});

describe("isAllowedGoogleProfile", () => {
  const domain = "mikatasa.com";
  it("accepts a verified address on the allowed domain case-insensitively", () => {
    expect(isAllowedGoogleProfile({ email: "USER@MIKATASA.COM", emailVerified: true, allowedDomain: domain })).toBe(true);
  });

  describe("development login bypass", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("requires explicit opt-in outside production", () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("AUTH_DEV_LOGIN", "1");
      expect(isDevLoginEnabled()).toBe(true);
      vi.stubEnv("AUTH_DEV_LOGIN", "");
      expect(isDevLoginEnabled()).toBe(false);
    });

    it("is disabled in production even when opted in", () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("AUTH_DEV_LOGIN", "1");
      expect(isDevLoginEnabled()).toBe(false);
    });

    it("only bypasses locally for the dedicated development server", () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("AUTH_LOCAL_BYPASS", "1");
      vi.stubEnv("AUTH_E2E_BYPASS", "");
      expect(isLocalDevBypass("localhost:3000")).toBe(true);
      expect(isLocalDevBypass("127.0.0.1:3000")).toBe(true);
      expect(isLocalDevBypass("localhost.example.com:3000")).toBe(false);
      expect(isLocalDevBypass("192.168.1.1:3000")).toBe(false);
      expect(isLocalDevBypass(null)).toBe(false);
      vi.stubEnv("AUTH_E2E_BYPASS", "1");
      expect(isLocalDevBypass("localhost:3000")).toBe(false);
      vi.stubEnv("AUTH_E2E_BYPASS", "");
      vi.stubEnv("AUTH_LOCAL_BYPASS", "");
      expect(isLocalDevBypass("localhost:3000")).toBe(false);
      vi.stubEnv("AUTH_LOCAL_BYPASS", "1");
      vi.stubEnv("NODE_ENV", "production");
      expect(isLocalDevBypass("localhost:3000")).toBe(false);
    });
  });
  it("rejects an unverified address", () => {
    expect(isAllowedGoogleProfile({ email: "user@mikatasa.com", emailVerified: false, allowedDomain: domain })).toBe(false);
  });
  it("rejects domain suffix attacks", () => {
    expect(isAllowedGoogleProfile({ email: "user@mikatasa.com.evil.com", emailVerified: true, allowedDomain: domain })).toBe(false);
  });
  it("checks hosted domain when Google provides it", () => {
    expect(isAllowedGoogleProfile({ email: "user@mikatasa.com", emailVerified: true, hostedDomain: "evil.com", allowedDomain: domain })).toBe(false);
  });
});
