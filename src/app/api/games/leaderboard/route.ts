import { json, route, ApiError } from "@/lib/http";
import { currentUser, isAdminRole } from "@/lib/auth";
import { farmLeaderboard } from "@/lib/ternak/service";
import { gamesLockStatus } from "@/lib/games/lock";

export const dynamic = "force-dynamic";

/**
 * GET /api/games/leaderboard?limit= — peringkat peternak (10 teratas secara default + posisi pemain yang
 * login meski di luar 10 besar; admin bisa minta lebih banyak baris lewat ?limit= untuk pemantauan).
 * Setelah periode games berakhir, leaderboard disembunyikan dari peserta (hanya admin) sampai diumumkan di hari H.
 */
export const GET = route(async (req) => {
  const u = await currentUser();
  const lock = await gamesLockStatus();
  const admin = !!u && isAdminRole(u.role);
  if (lock.locked && !admin) throw new ApiError(403, "LEADERBOARD_HIDDEN", "Periode games sudah berakhir. Pemenang diumumkan di hari H acara!");
  const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || 10));
  const { rows, total } = await farmLeaderboard({ limit, userId: u?.id });
  return json({ rows, total, me: u?.id ?? null, final: lock.locked }, { headers: { "cache-control": "no-store" } });
});
