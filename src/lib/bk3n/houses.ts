// House BK3N = grup departemen. Anggota: override per karyawan (employee_houses) > peta dept (dept_houses).
// Skor house dibobot per jumlah karyawan CMD+OS agar house kecil tidak kalah hanya karena jumlah orang.
import { sql, type Tx } from "../db";

export type House = { id: string; name: string; shortName: string; crest: string; color: string };

type HouseRow = { id: string; name: string; short_name: string; crest: string; color: string };
const toHouse = (r: HouseRow): House => ({ id: r.id, name: r.name, shortName: r.short_name, crest: r.crest, color: r.color });

export async function listHouses(): Promise<(House & { headcountOverride: number | null })[]> {
  const rows = await sql<(HouseRow & { headcount_override: number | null })[]>`
    SELECT id, name, short_name, crest, color, headcount_override FROM houses ORDER BY sort_order`;
  return rows.map((r) => ({ ...toHouse(r), headcountOverride: r.headcount_override }));
}

/** House karyawan: override admin, kalau tidak dari departemen; null bila belum terpetakan. */
export async function houseOfEmployee(ident: string, tx: Tx | typeof sql = sql): Promise<House | null> {
  const [r] = await tx<HouseRow[]>`
    SELECT h.id, h.name, h.short_name, h.crest, h.color
    FROM employees e
    LEFT JOIN employee_houses eh ON eh.ident = e.ident
    JOIN houses h ON h.id = COALESCE(eh.house_id, (SELECT dh.house_id FROM dept_houses dh WHERE dh.dept = e.dept))
    WHERE e.ident = ${ident}`;
  return r ? toHouse(r) : null;
}

export type HouseScore = { houseId: string; segments: Record<string, number>; total: number };

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Skor per bagian = poin ÷ jumlah karyawan × 100 ("poin per 100 karyawan"); total = Σ bobot × skor bagian.
 * Urut total tertinggi dulu.
 */
export function scoreHouses(input: {
  houses: { id: string; headcount: number }[];
  points: { houseId: string; segment: string; points: number }[];
  weights: Record<string, number>;
}): HouseScore[] {
  return input.houses
    .map((h) => {
      const segments: Record<string, number> = {};
      for (const p of input.points) {
        if (p.houseId !== h.id) continue;
        const score = h.headcount > 0 ? (p.points / h.headcount) * 100 : 0;
        segments[p.segment] = round1((segments[p.segment] ?? 0) + score);
      }
      const total = round1(Object.entries(segments).reduce((s, [seg, v]) => s + (input.weights[seg] ?? 0) * v, 0));
      return { houseId: h.id, segments, total };
    })
    .sort((a, b) => b.total - a.total);
}

/** Klasemen house: headcount = override HSE, kalau tidak jumlah karyawan CMD+OS; poin VIP tidak dihitung. */
export async function houseStandings(): Promise<HouseScore[]> {
  const resolved = sql`
    SELECT e.ident, e.category, COALESCE(eh.house_id, dh.house_id) AS house_id
    FROM employees e
    LEFT JOIN employee_houses eh ON eh.ident = e.ident
    LEFT JOIN dept_houses dh ON dh.dept = e.dept`;
  const houses = await sql<{ id: string; headcount: number }[]>`
    SELECT h.id, COALESCE(h.headcount_override,
      (SELECT count(*)::int FROM (${resolved}) r WHERE r.house_id = h.id AND r.category IN ('CMD','OS'))) AS headcount
    FROM houses h`;
  const points = await sql<{ houseId: string; segment: string; points: number }[]>`
    SELECT l.house_id AS "houseId", l.segment, sum(l.points)::int AS points
    FROM points_ledger l JOIN employees e ON e.ident = l.ident
    WHERE l.house_id IS NOT NULL AND e.category IN ('CMD','OS')
    GROUP BY l.house_id, l.segment`;
  const weights = Object.fromEntries(
    (await sql<{ segment: string; weight: string }[]>`SELECT segment, weight FROM point_segments`).map((w) => [w.segment, Number(w.weight)]),
  );
  return scoreHouses({ houses, points, weights });
}

/** Departemen karyawan yang belum punya house (dan tidak di-override per karyawan). */
export async function unmappedDepts(): Promise<{ dept: string; employees: number }[]> {
  return sql<{ dept: string; employees: number }[]>`
    SELECT e.dept, count(*)::int AS employees
    FROM employees e
    WHERE NOT EXISTS (SELECT 1 FROM dept_houses dh WHERE dh.dept = e.dept)
      AND NOT EXISTS (SELECT 1 FROM employee_houses eh WHERE eh.ident = e.ident)
    GROUP BY e.dept ORDER BY e.dept`;
}

export type HouseAdminRow = House & { headcountOverride: number | null; computedHeadcount: number };

/** Panel admin: 8 house + jumlah karyawan CMD+OS terhitung + override HSE. */
export async function housesWithHeadcount(): Promise<HouseAdminRow[]> {
  const rows = await sql<(HouseRow & { headcount_override: number | null; computed: number })[]>`
    SELECT h.id, h.name, h.short_name, h.crest, h.color, h.headcount_override,
      (SELECT count(*)::int FROM employees e
         LEFT JOIN employee_houses eh ON eh.ident = e.ident
         LEFT JOIN dept_houses dh ON dh.dept = e.dept
       WHERE COALESCE(eh.house_id, dh.house_id) = h.id AND e.category IN ('CMD','OS')) AS computed
    FROM houses h ORDER BY h.sort_order`;
  return rows.map((r) => ({ ...toHouse(r), headcountOverride: r.headcount_override, computedHeadcount: r.computed }));
}
