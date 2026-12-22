import { getProductionHistory } from "@/features/production/server";
import { requireSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  await requireSession();
  try {
    // Satu respons berisi seluruh reaktor sehingga widget dapat berbagi cache query.
    return Response.json(await getProductionHistory(), { headers });
  } catch (error) {
    console.error("[production] Gagal membaca riwayat", error);
    return Response.json({ error: "Riwayat produksi tidak dapat dibaca." }, { status: 503, headers });
  }
}
