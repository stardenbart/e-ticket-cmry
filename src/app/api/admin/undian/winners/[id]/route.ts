import { clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { removeWinner } from "@/lib/admin/lucky-draw";

/** DELETE /api/admin/undian/winners/:id — batalkan satu pemenang (kembali jadi peserta). */
export const DELETE = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  await removeWinner((await ctx.params).id, u.id, clientIp(req));
  return json({ ok: true });
});
