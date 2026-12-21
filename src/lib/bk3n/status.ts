// Data halaman Status: poin pribadi, peringkat, kontribusi House, kalender aktivitas + streak.
import crypto from "node:crypto";
import { sql } from "../db";
import { houseOfEmployee, houseStandings, housesWithHeadcount, type House } from "./houses";
import { awardPoints, wibDate } from "./points";
import { currentStreak, isStreakDay, streakBonuses, streakRuns } from "./streak";

/** Segmen yang direncanakan; yang belum ada di point_segments tampil "Segera". */
const PLANNED: { segment: string; label: string }[] = [
  { segment: "UAUC", label: "Daily UAUC" },
  { segment: "QUIZ", label: "Quiz Harian" },
  { segment: "GOODNESS", label: "Goodness Challenge" },
  { segment: "EXERCISE", label: "Senam Mingguan" },
  { segment: "STREAK", label: "Bonus Streak" },
];

/** Aktivitas harian (bukan mingguan/bonus); yang sudah dibuka menentukan rasi bintang "lengkap" di kalender. */
const DAILY = ["UAUC", "QUIZ", "GOODNESS"];

/** `done` = jumlah aktivitas harian yang dikerjakan hari itu. */
export type StatusDay = { date: string; day: number; active: boolean; uauc: number; done: number; future: boolean; today: boolean; sunday: boolean };
export type StatusData = {
  total: number;
  segments: { segment: string; label: string; points: number; live: boolean }[];
  rankFactory: number | null;
  rankHouse: number | null;
  house: (House & { score: number; rank: number; contribution: number }) | null;
  streak: number;
  todayDone: boolean;
  restDay: boolean;
  month: { label: string; days: StatusDay[]; lead: number; activeCount: number; dailyOf: number };
};

/** UUID deterministik untuk ref bonus streak (sekali per orang, rangkaian, milestone). */
function bonusRef(userId: string, start: string, k: number): string {
  const h = crypto.createHash("sha256").update(`streak:${userId}:${start}:${k}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export async function loadStatus(u: { id: string; nik: string | null }, now = new Date()): Promise<StatusData> {
  const today = wibDate(now);
  const house = u.nik ? await houseOfEmployee(u.nik).catch(() => null) : null;

  const dayRows = await sql<{ d: string; n: number }[]>`
    SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS d, count(*)::int AS n
    FROM uauc_reports WHERE user_id = ${u.id} GROUP BY 1`;
  const uaucByDay = new Map(dayRows.map((r) => [r.d, r.n]));
  const active = new Set(uaucByDay.keys());

  // Bonus streak: dicatat saat milestone tercapai; ref deterministik membuat pemanggilan ulang aman.
  const bonuses = streakBonuses(streakRuns(active));
  if (bonuses.length) {
    await sql.begin(async (tx) => {
      for (const b of bonuses) {
        await awardPoints(tx, { userId: u.id, ident: u.nik, houseId: house?.id ?? null, segment: "STREAK", source: "STREAK_BONUS", refId: bonusRef(u.id, b.start, b.k), points: b.points });
      }
    });
  }

  const [segRows, liveRows, totals] = await Promise.all([
    sql<{ segment: string; points: number }[]>`SELECT segment, sum(points)::int AS points FROM points_ledger WHERE user_id = ${u.id} GROUP BY segment`,
    sql<{ segment: string; label: string; weight: string }[]>`SELECT segment, label, weight FROM point_segments`,
    sql<{ user_id: string; house_id: string | null; total: number }[]>`
      SELECT user_id, max(house_id) AS house_id, sum(points)::int AS total FROM points_ledger GROUP BY user_id`,
  ]);
  const mine = new Map(segRows.map((r) => [r.segment, r.points]));
  const live = new Map(liveRows.map((r) => [r.segment, r]));
  const total = segRows.reduce((s, r) => s + r.points, 0);
  const segments = PLANNED.map((p) => ({ segment: p.segment, label: live.get(p.segment)?.label ?? p.label, points: mine.get(p.segment) ?? 0, live: live.has(p.segment) }));

  const rankOf = (rows: { total: number }[]) => (total > 0 ? rows.filter((r) => r.total > total).length + 1 : null);
  const rankFactory = rankOf(totals);
  const rankHouse = house ? rankOf(totals.filter((r) => r.house_id === house.id)) : null;

  let houseOut: StatusData["house"] = null;
  if (house) {
    const [standings, heads] = await Promise.all([houseStandings(), housesWithHeadcount()]);
    const idx = standings.findIndex((s) => s.houseId === house.id);
    const h = heads.find((x) => x.id === house.id);
    const headcount = h ? (h.headcountOverride ?? h.computedHeadcount) : 0;
    const contribution = headcount > 0 ? segRows.reduce((s, r) => s + Number(live.get(r.segment)?.weight ?? 0) * (r.points / headcount) * 100, 0) : 0;
    houseOut = { ...house, score: idx >= 0 ? standings[idx].total : 0, rank: idx + 1, contribution: Math.round(contribution * 10) / 10 };
  }

  const [y, m] = today.split("-").map(Number);
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days: StatusDay[] = Array.from({ length: daysIn }, (_, i) => {
    const date = `${y}-${String(m).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    return { date, day: i + 1, active: active.has(date), uauc: uaucByDay.get(date) ?? 0, done: uaucByDay.has(date) ? 1 : 0, future: date > today, today: date === today, sunday: !isStreakDay(date) };
  });
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Minggu

  return {
    total,
    segments,
    rankFactory,
    rankHouse,
    house: houseOut,
    streak: currentStreak(active, today),
    todayDone: active.has(today),
    restDay: !isStreakDay(today),
    month: { label: `${MONTHS[m - 1]} ${y}`, days, lead, activeCount: days.filter((d) => d.active).length, dailyOf: Math.max(1, DAILY.filter((s) => live.has(s)).length) },
  };
}
