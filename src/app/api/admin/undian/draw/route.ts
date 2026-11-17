import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { drawWinner } from "@/lib/admin/lucky-draw";

const schema = z.object({ categoryId: z.string().uuid(), prize: z.string().trim().max(120).default("") });

/** POST /api/admin/undian/draw — undi satu pemenang (acak di server, kriptografis). */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  return json(await drawWinner(d.categoryId, d.prize, u.id, clientIp(req)));
});
