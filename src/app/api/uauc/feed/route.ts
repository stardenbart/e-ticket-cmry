import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { uaucFeed } from "@/lib/bk3n/feed";

export const dynamic = "force-dynamic";

/** GET /api/uauc/feed?cursor= — temuan UAUC yang VALID untuk feed beranda (khusus karyawan yang login). */
export const GET = route(async (req) => {
  await requireUser();
  const cursor = new URL(req.url).searchParams.get("cursor");
  return json(await uaucFeed(cursor), { headers: { "cache-control": "private, no-store" } });
});
