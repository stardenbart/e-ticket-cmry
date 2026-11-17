import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { resetWinners } from "@/lib/admin/lucky-draw";

/** POST /api/admin/undian/reset — hapus semua pemenang satu kategori (pemenang kembali jadi peserta). */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, z.object({ categoryId: z.string().uuid() }));
  const removed = await resetWinners(d.categoryId, u.id, clientIp(req));
  return json({ ok: true, removed });
});
