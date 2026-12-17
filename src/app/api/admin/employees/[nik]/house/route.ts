import { z } from "zod";
import { sql } from "@/lib/db";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({ houseId: z.string().min(1).nullable() });

/** PUT /api/admin/employees/:ident/house — set house BK3N per karyawan; null = kembali ikut departemen. */
export const PUT = route<{ nik: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const ident = decodeURIComponent((await ctx.params).nik);
  const { houseId } = await body(req, schema);
  const [emp] = await sql`SELECT 1 FROM employees WHERE ident = ${ident}`;
  if (!emp) throw new ApiError(404, "NOT_FOUND", "Karyawan tidak ditemukan.");
  if (houseId) {
    const [h] = await sql`SELECT 1 FROM houses WHERE id = ${houseId}`;
    if (!h) throw new ApiError(400, "BAD_HOUSE", "House tidak dikenal.");
  }
  await sql.begin(async (tx) => {
    const [before] = await tx<{ house_id: string }[]>`SELECT house_id FROM employee_houses WHERE ident = ${ident}`;
    if (houseId)
      await tx`
        INSERT INTO employee_houses (ident, house_id, set_by) VALUES (${ident}, ${houseId}, ${u.id})
        ON CONFLICT (ident) DO UPDATE SET house_id = EXCLUDED.house_id, set_by = EXCLUDED.set_by, set_at = now()`;
    else await tx`DELETE FROM employee_houses WHERE ident = ${ident}`;
    await audit(
      { actorId: u.id, action: "employee.house_override", entity: "employee", entityId: ident, before: { houseId: before?.house_id ?? null }, after: { houseId }, ip: clientIp(req) },
      tx,
    );
  });
  return json({ ok: true });
});
