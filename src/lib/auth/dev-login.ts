export const DEV_LOGIN_COOKIE = "nexus-dev-login";

export function isDevLoginEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1";
}

export function isLocalDevBypass(host: string | null): boolean {
  // Bypass hanya untuk proses dev lokal; tidak berlaku pada production atau sesi E2E.
  return process.env.NODE_ENV === "development"
    && process.env.AUTH_LOCAL_BYPASS === "1"
    && process.env.AUTH_E2E_BYPASS !== "1"
    && /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i.test(host ?? "");
}

export const devSession = {
  user: { name: "Dev User", email: "dev@mikatasa.com", role: "dev" as const },
  expires: "2099-01-01T00:00:00.000Z"
};

export const localDevSession = {
  ...devSession,
  user: { ...devSession.user, name: "Dev User (localhost)" }
};
