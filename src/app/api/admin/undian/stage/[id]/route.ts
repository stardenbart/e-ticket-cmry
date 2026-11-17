import { json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { stageData } from "@/lib/admin/lucky-draw";

export const dynamic = "force-dynamic";

/** GET /api/admin/undian/stage/:categoryId — data layar undian (layout slot, jumlah peserta, pemenang). */
export const GET = route<{ id: string }>(async (_req, ctx) => {
  await requireAdmin();
  return json(await stageData((await ctx.params).id));
});
