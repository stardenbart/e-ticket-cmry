import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { listMyReports } from "@/lib/bk3n/uauc";

export const dynamic = "force-dynamic";

/** GET /api/uauc/mine?page= — laporan UAUC milik akun ini, 20 per halaman. */
export const GET = route(async (req) => {
  const u = await requireUser();
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1) || 1);
  return json(await listMyReports(u.id, page), { headers: { "cache-control": "no-store" } });
});
