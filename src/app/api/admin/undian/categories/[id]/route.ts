import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { categorySchema, deleteDrawCategory, updateDrawCategory } from "@/lib/admin/lucky-draw";

/** PUT /api/admin/undian/categories/:id — ubah nama / gaya / hadiah default. */
export const PUT = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  await updateDrawCategory(id, await body(req, categorySchema), u.id, clientIp(req));
  return json({ ok: true });
});

/** DELETE /api/admin/undian/categories/:id — hapus kategori beserta daftar peserta & pemenangnya. */
export const DELETE = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  await deleteDrawCategory(id, u.id, clientIp(req));
  return json({ ok: true });
});
