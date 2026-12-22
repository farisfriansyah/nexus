import { isProductionReactor } from "@/features/production/config";
import { getProductionLive } from "@/features/production/server";
import { requireSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ reactor: string }> }) {
  await requireSession();
  const { reactor } = await params;
  // Batasi reaktor yang dapat diakses ke daftar yang didukung oleh halaman produksi.
  if (!isProductionReactor(reactor)) return Response.json({ error: "Reaktor tidak ditemukan." }, { status: 404, headers });
  try {
    return Response.json(await getProductionLive(reactor), { headers });
  } catch (error) {
    console.error(`[production] Gagal membaca konfigurasi ${reactor}`, error);
    return Response.json({ error: "Konfigurasi sensor tidak dapat dibaca." }, { status: 503, headers });
  }
}
