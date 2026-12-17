import { json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { listUaucAdmin, uaucFilterSchema } from "@/lib/bk3n/uauc-admin";
import { listHouses } from "@/lib/bk3n/houses";

export const dynamic = "force-dynamic";

/** GET /api/admin/uauc?page=&status=&validity=&kind=&houseId=&q=&from=&to= — laporan UAUC, 20 per halaman. */
export const GET = route(async (req) => {
  await requireAdmin();
  const sp = Object.fromEntries([...req.nextUrl.searchParams].filter(([, v]) => v !== ""));
  const f = uaucFilterSchema.parse(sp);
  const [list, houses] = await Promise.all([listUaucAdmin(f), listHouses()]);
  return json({ ...list, page: f.page, houses });
});
