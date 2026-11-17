import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { drawWinner } from "@/lib/admin/lucky-draw";

const schema = z.object({
  categoryId: z.string().uuid(),
  /** hadiah yang diundi (wajib bila kategori punya daftar hadiah) */
  prizeId: z.string().uuid().nullable().default(null),
  /** nama hadiah bebas — hanya untuk kategori tanpa daftar hadiah */
  prize: z.string().trim().max(120).default(""),
});

/** POST /api/admin/undian/draw — undi satu pemenang (acak di server, kriptografis). */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  return json(await drawWinner(d.categoryId, d.prizeId, d.prize, u.id, clientIp(req)));
});
