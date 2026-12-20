// Streak harian BK3N: hari aktif = hari (WIB) peserta mengerjakan tantangan apa pun.
// Streak dihitung Senin–Sabtu; Minggu tidak memutus dan tidak menambah streak.

// shortcut: angka bonus sementara, ganti di sini setelah tim HSE memutuskan.
export const STREAK_MILESTONE_DAYS = 7;
export const streakBonusPoints = (k: number) => Math.min(10 * k, 30);

const DAY = 86_400_000;
const toMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const toYmd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Senin–Sabtu. */
export const isStreakDay = (ymd: string) => new Date(toMs(ymd)).getUTCDay() !== 0;

/** Hari streak sebelumnya (melompati Minggu). */
export function prevStreakDay(ymd: string): string {
  let ms = toMs(ymd) - DAY;
  if (new Date(ms).getUTCDay() === 0) ms -= DAY;
  return toYmd(ms);
}

const nextStreakDay = (ymd: string) => {
  let ms = toMs(ymd) + DAY;
  if (new Date(ms).getUTCDay() === 0) ms += DAY;
  return toYmd(ms);
};

/** Streak berjalan per hari ini. Hari ini belum dikerjakan tidak memutus streak (dihitung s.d. kemarin). */
export function currentStreak(active: Set<string>, today: string): number {
  let d = isStreakDay(today) && active.has(today) ? today : prevStreakDay(today);
  let n = 0;
  while (active.has(d)) {
    n++;
    d = prevStreakDay(d);
  }
  return n;
}

/** Semua rangkaian hari streak berurutan (hari Minggu diabaikan). */
export function streakRuns(active: Set<string>): { start: string; length: number }[] {
  const sorted = [...active].filter(isStreakDay).sort();
  const runs: { start: string; length: number }[] = [];
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev && nextStreakDay(prev) === d) runs[runs.length - 1].length++;
    else runs.push({ start: d, length: 1 });
    prev = d;
  }
  return runs;
}

/** Bonus per milestone (setiap STREAK_MILESTONE_DAYS hari) di tiap rangkaian. */
export function streakBonuses(runs: { start: string; length: number }[]): { start: string; k: number; points: number }[] {
  return runs.flatMap((r) =>
    Array.from({ length: Math.floor(r.length / STREAK_MILESTONE_DAYS) }, (_, i) => ({ start: r.start, k: i + 1, points: streakBonusPoints(i + 1) })),
  );
}
