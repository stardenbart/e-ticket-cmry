import { z } from "zod";
import { sql } from "@/lib/db";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({ headcountOverride: z.number().int().positive().max(100000).nullable() });

/** PUT /api/admin/bk3n-houses/:id — jumlah karyawan pembagi skor house (null = hitung dari Data Karyawan). */
export const PUT = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  const { headcountOverride } = await body(req, schema);
  const [before] = await sql<{ headcount_override: number | null }[]>`SELECT headcount_override FROM houses WHERE id = ${id}`;
  if (!before) throw new ApiError(404, "NOT_FOUND", "House tidak ditemukan.");
  await sql`UPDATE houses SET headcount_override = ${headcountOverride} WHERE id = ${id}`;
  await audit({ actorId: u.id, action: "bk3n.house_headcount", entity: "house", entityId: id, before, after: { headcount_override: headcountOverride }, ip: clientIp(req) });
  return json({ ok: true });
});
