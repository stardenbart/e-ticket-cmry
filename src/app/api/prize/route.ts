import { json, route } from "@/lib/http";
import { isAdminRole, requireUser } from "@/lib/auth";
import { prizeBoard } from "@/lib/prize-board";

export const dynamic = "force-dynamic";

/** GET /api/prize — papan hadiah & pemenang (real-time lewat polling). Wajib login. */
export const GET = route(async () => {
  const u = await requireUser();
  return json(await prizeBoard(u.nik, isAdminRole(u.role)), { headers: { "cache-control": "no-store" } });
});
