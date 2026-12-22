import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { cookies, headers } from "next/headers";
import { auth } from "@/auth";
import { DEV_LOGIN_COOKIE, devSession, isDevLoginEnabled, isLocalDevBypass, localDevSession } from "@/lib/auth/dev-login";
import { hasManagementAccess } from "@/lib/auth/roles";
import { recordSecurityAudit } from "@/lib/audit";

export type { UserRole } from "@/lib/auth/roles";
export type AppSession = Session;

function isSession(value: unknown): value is AppSession {
  return typeof value === "object" && value !== null && "user" in value;
}

export async function requireSession(): Promise<AppSession> {
  // Bypass pengujian dan localhost hanya berlaku sesuai guard di helper masing-masing.
  if (process.env.NODE_ENV !== "production" && process.env.AUTH_E2E_BYPASS === "1") {
    return { user: { name: "E2E Viewer", email: "viewer@mikatasa.com", role: "viewer" }, expires: "2099-01-01T00:00:00.000Z" };
  }
  if (isLocalDevBypass((await headers()).get("host"))) return localDevSession;
  if (isDevLoginEnabled() && (await cookies()).has(DEV_LOGIN_COOKIE)) return devSession;
  const result: unknown = await auth();
  if (!isSession(result) || !result.user?.email) redirect("/login");
  const session = result;
  return session;
}

export async function requireManagementAccess(target = "management"): Promise<AppSession> {
  // Otorisasi diperiksa kembali di server; menyembunyikan tombol bukan kontrol akses.
  const session = await requireSession();
  if (!hasManagementAccess(session.user.role)) {
    await recordSecurityAudit({
      action: "access.denied",
      actor: session.user.email ?? null,
      target,
      details: { role: session.user.role }
    });
    redirect("/unauthorized");
  }
  return session;
}
