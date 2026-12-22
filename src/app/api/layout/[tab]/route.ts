import { getTab } from "@/config/tabs";
import { getEditableLayout, getPublishedLayout, resetLayout, saveDraft, validateLayout } from "@/features/layout/store";
import { requireManagementAccess, requireSession } from "@/lib/auth/session";
import { logError } from "@/lib/error-log";

type Ctx = { params: Promise<{ tab: string }> };
const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: Ctx) {
  await requireSession();
  const { tab } = await params;
  if (!getTab(tab)) return Response.json({ error: "Tab tidak ditemukan" }, { status: 404 });
  // Pembaca biasa memakai layout terbit; editor dapat meminta draft terbaru.
  const wantsDraft = new URL(request.url).searchParams.get("draft") === "1";
  const loaded = wantsDraft ? await getEditableLayout(tab).catch((error: unknown) => {
    logError("Server: gagal memuat draft layout, menggunakan layout terbit", error);
    return getPublishedLayout(tab);
  }) : await getPublishedLayout(tab);
  return Response.json(loaded, { headers: noStore });
}

export async function PUT(request: Request, { params }: Ctx) {
  const session = await requireManagementAccess("layout.save");
  const { tab } = await params;
  if (!getTab(tab)) return Response.json({ error: "Tab tidak ditemukan" }, { status: 404 });
  // Validasi bentuk dan kapasitas slide sebelum membuat versi draft.
  const checked = validateLayout(await request.json().catch(() => null), tab);
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 422 });
  try {
    const version = await saveDraft(tab, checked.layout, session.user.email ?? null);
    return Response.json({ version, status: "draft" }, { headers: noStore });
  } catch (error) {
    logError("Server: gagal menyimpan draft layout", error);
    return Response.json({ error: "Database tidak terjangkau" }, { status: 503 });
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const session = await requireManagementAccess("layout.reset");
  const { tab } = await params;
  if (!getTab(tab)) return Response.json({ error: "Tab tidak ditemukan" }, { status: 404 });
  try {
    await resetLayout(tab, session.user.email ?? null);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    logError("Server: gagal mereset layout", error);
    return Response.json({ error: "Database tidak terjangkau" }, { status: 503 });
  }
}
