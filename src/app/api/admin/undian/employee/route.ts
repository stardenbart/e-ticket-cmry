import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { setEmployeeDraws } from "@/lib/admin/lucky-draw";

const schema = z.object({ ident: z.string().min(1), eventId: z.string().uuid(), categoryIds: z.array(z.string().uuid()).max(100) });

/** PUT /api/admin/undian/employee — set kategori undian satu karyawan di satu event. */
export const PUT = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  const categoryIds = await setEmployeeDraws(d.ident, d.eventId, d.categoryIds, u.id, clientIp(req));
  return json({ ok: true, categoryIds });
});
