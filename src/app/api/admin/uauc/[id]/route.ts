import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getUaucAdmin, updateUaucReport, uaucPatchSchema } from "@/lib/bk3n/uauc-admin";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** GET /api/admin/uauc/:id — detail laporan. */
export const GET = route<{ id: string }>(async (_req, ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const r = isUuid(id) ? await getUaucAdmin(id) : null;
  if (!r) throw new ApiError(404, "NOT_FOUND", "Laporan tidak ditemukan.");
  return json(r);
});

/** PATCH /api/admin/uauc/:id — status, validitas (poin valid), tayang di carousel. */
export const PATCH = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  if (!isUuid(id)) throw new ApiError(404, "NOT_FOUND", "Laporan tidak ditemukan.");
  const patch = await body(req, uaucPatchSchema);
  return json(await updateUaucReport(id, patch, u.id, clientIp(req)));
});
