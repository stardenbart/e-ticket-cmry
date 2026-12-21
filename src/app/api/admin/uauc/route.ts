import { json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { listUaucAdmin, listUaucDepts, uaucFilterSchema } from "@/lib/bk3n/uauc-admin";

export const dynamic = "force-dynamic";

/** GET /api/admin/uauc?page=&status=&validity=&kind=&dept=&q=&from=&to= — laporan UAUC, 20 per halaman. */
export const GET = route(async (req) => {
  await requireAdmin();
  const sp = Object.fromEntries([...req.nextUrl.searchParams].filter(([, v]) => v !== ""));
  const f = uaucFilterSchema.parse(sp);
  const [list, depts] = await Promise.all([listUaucAdmin(f), listUaucDepts()]);
  return json({ ...list, page: f.page, depts });
});
