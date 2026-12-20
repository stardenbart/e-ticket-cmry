// Leaderboard Bulan K3: klasemen House (skor per jumlah karyawan) dan peringkat pribadi.
// Peringkat pribadi hanya karyawan CMD/OS (sama dengan skor House); VIP tidak ikut.
import { sql } from "../db";
import { houseStandings, listHouses, type House } from "./houses";

export type HouseBoardRow = House & { rank: number; score: number };

export async function houseBoard(): Promise<HouseBoardRow[]> {
  const [houses, standings] = await Promise.all([listHouses(), houseStandings()]);
  const score = new Map(standings.map((s) => [s.houseId, s.total]));
  // Urutan tetap (sort_order) agar 8 lambang tidak berpindah tempat; peringkat dihitung dari skor.
  return houses.map((h) => {
    const s = score.get(h.id) ?? 0;
    return { ...h, score: s, rank: houses.filter((o) => (score.get(o.id) ?? 0) > s).length + 1 };
  });
}

export type PersonRow = { rank: number; userId: string; name: string; houseShort: string | null; points: number };

/** Peringkat pribadi (seluruh pabrik, atau satu House). `me` diisi bila pengguna di luar daftar teratas. */
export async function personalBoard(opts: { houseId?: string | null; limit?: number; meId?: string | null }): Promise<{ top: PersonRow[]; me: PersonRow | null }> {
  const limit = opts.limit ?? 10;
  const rows = await sql<{ rank: number; user_id: string; name: string; house_short: string | null; points: number }[]>`
    WITH t AS (
      SELECT l.user_id, sum(l.points)::int AS points
      FROM points_ledger l JOIN employees e ON e.ident = l.ident
      WHERE e.category IN ('CMD','OS') ${opts.houseId ? sql`AND l.house_id = ${opts.houseId}` : sql``}
      GROUP BY l.user_id
    ), r AS (
      SELECT t.*, (rank() OVER (ORDER BY t.points DESC))::int AS rank FROM t WHERE t.points > 0
    )
    SELECT r.rank, r.user_id, u.full_name AS name, h.short_name AS house_short, r.points
    FROM r JOIN users u ON u.id = r.user_id
    LEFT JOIN LATERAL (SELECT house_id FROM points_ledger WHERE user_id = r.user_id AND house_id IS NOT NULL ORDER BY created_at DESC LIMIT 1) lh ON true
    LEFT JOIN houses h ON h.id = lh.house_id
    WHERE r.rank <= ${limit} OR r.user_id = ${opts.meId ?? null}
    ORDER BY r.rank, u.full_name`;
  const all = rows.map((r) => ({ rank: r.rank, userId: r.user_id, name: r.name, houseShort: r.house_short, points: r.points }));
  const top = all.filter((r) => r.rank <= limit).slice(0, limit);
  const me = opts.meId && !top.some((r) => r.userId === opts.meId) ? (all.find((r) => r.userId === opts.meId) ?? null) : null;
  return { top, me };
}
