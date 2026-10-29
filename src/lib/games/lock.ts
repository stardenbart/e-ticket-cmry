// Periode games: admin menetapkan waktu mulai (start_at) dan akhir (lock_at). Di luar periode semua game
// & kandang tertutup. Setelah akhir: kondisi sapi dibekukan, leaderboard & pemenang hanya untuk admin.
import { sql } from "../db";
import { ApiError } from "../http";
import { fmtDateTime, fmtTime } from "../format";

type Period = { startAt: Date | null; lockAt: Date | null };

export async function gamesPeriod(): Promise<Period> {
  const [r] = await sql<{ start_at: Date | null; lock_at: Date | null }[]>`SELECT start_at, lock_at FROM game_settings WHERE id`;
  return { startAt: r?.start_at ?? null, lockAt: r?.lock_at ?? null };
}

export async function gamesLockAt(): Promise<Date | null> {
  return (await gamesPeriod()).lockAt;
}

export const isLockedAt = (lockAt: Date | null, now = Date.now()) => !!lockAt && lockAt.getTime() <= now;
export const notStartedAt = (startAt: Date | null, now = Date.now()) => !!startAt && startAt.getTime() > now;

export const lockedMessage = (lockAt: Date) => `Periode games sudah berakhir sejak ${fmtDateTime(lockAt)} — permainan tidak lagi dicatat.`;
export const notStartedMessage = (startAt: Date) => `Games baru dibuka ${fmtDateTime(startAt)}. Sampai jumpa!`;

/** Lempar 409 bila di luar periode games (belum mulai / sudah berakhir). */
export async function assertGamesOpen() {
  const p = await gamesPeriod();
  if (p.lockAt && isLockedAt(p.lockAt)) throw new ApiError(409, "GAMES_LOCKED", lockedMessage(p.lockAt));
  if (p.startAt && notStartedAt(p.startAt)) throw new ApiError(409, "GAMES_NOT_STARTED", notStartedMessage(p.startAt));
  return p;
}

// ---------------------------------------------------------------------------
// Jam main harian (WIB): games (arkade, Moordle, TTS) hanya boleh DIMULAI di luar jam kerja —
// istirahat siang 12.00–13.30, lalu sepulang kerja 17.00 sampai 07.00 pagi. Sabtu & Minggu (WIB)
// terkecuali — libur, jadi boleh main bebas sepanjang hari. Ini terpisah dari periode di atas dan
// hanya menahan permulaan sesi baru; sesi yang sudah berjalan (menjawab/menebak lanjutan) tidak
// diputus paksa saat jendelanya tertutup di tengah jalan.
// ---------------------------------------------------------------------------
const WIB_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
/** [mulai, akhir) dalam menit sejak 00:00 WIB. Hanya berlaku Senin–Jumat — lihat isWeekendWib. */
const PLAY_WINDOWS: readonly (readonly [number, number])[] = [
  [12 * 60, 13 * 60 + 30], // 12.00–13.30
  [17 * 60, 24 * 60], // 17.00–24.00
  [0, 7 * 60], // 00.00–07.00
];
export const PLAY_WINDOW_TEXT = "12.00–13.30 dan 17.00–07.00 WIB (Sabtu & Minggu bebas sepanjang hari)";

const minuteOfDayWib = (now: number) => Math.floor(((now + WIB_MS) % DAY_MS) / 60_000);
/** Hari WIB: geser ke zona WIB lalu baca hari-dalam-minggu versi UTC (trik yang sama dipakai minuteOfDayWib). */
const isWeekendWib = (now: number) => [0, 6].includes(new Date(now + WIB_MS).getUTCDay());

export const isPlayWindowOpenAt = (now = Date.now()) => {
  if (isWeekendWib(now)) return true; // Sabtu/Minggu: libur, bebas main sepanjang hari
  const m = minuteOfDayWib(now);
  return PLAY_WINDOWS.some(([a, b]) => m >= a && m < b);
};

/** Waktu absolut untuk menit `m` (0–1439) WIB berikutnya, dimajukan ke besok bila menit itu sudah lewat hari ini. */
function nextWibMinute(now: number, m: number) {
  const midnightWib = now - ((now + WIB_MS) % DAY_MS);
  const t = midnightWib + m * 60_000;
  return new Date(t <= now ? t + DAY_MS : t);
}

/** Kapan jendela main berikutnya terbuka. `null` bila sedang terbuka sekarang. */
export function nextPlayWindowOpensAt(now = Date.now()): Date | null {
  if (isPlayWindowOpenAt(now)) return null;
  const m = minuteOfDayWib(now);
  const todayStart = PLAY_WINDOWS.map(([a]) => a).find((a) => a > m);
  return nextWibMinute(now, todayStart ?? PLAY_WINDOWS[0][0]);
}

export const outsidePlayHoursMessage = (opensAt: Date) => `Games hanya bisa dimulai pukul ${PLAY_WINDOW_TEXT} (di luar jam kerja). Main lagi mulai ${fmtTime(opensAt)}.`;

/** Lempar 409 bila di luar jam main harian. Pasang hanya di jalur MEMULAI sesi baru (start). */
export async function assertPlayWindowOpen() {
  const opensAt = nextPlayWindowOpensAt();
  if (opensAt) throw new ApiError(409, "OUTSIDE_PLAY_HOURS", outsidePlayHoursMessage(opensAt));
}

export type LockStatus = {
  startAt: string | null;
  lockAt: string | null;
  locked: boolean;
  notStarted: boolean;
  /** Jam main harian (lihat PLAY_WINDOW_TEXT) — hanya menahan permulaan sesi baru. */
  playOpen: boolean;
  nextPlayAt: string | null;
};

export async function gamesLockStatus(): Promise<LockStatus> {
  const p = await gamesPeriod();
  const opensAt = nextPlayWindowOpensAt();
  return {
    startAt: p.startAt?.toISOString() ?? null,
    lockAt: p.lockAt?.toISOString() ?? null,
    locked: isLockedAt(p.lockAt),
    notStarted: notStartedAt(p.startAt),
    playOpen: !opensAt,
    nextPlayAt: opensAt?.toISOString() ?? null,
  };
}

export async function setGamesPeriod(p: Period, actorId: string) {
  await sql`UPDATE game_settings SET start_at = ${p.startAt}, lock_at = ${p.lockAt}, updated_at = now(), updated_by = ${actorId} WHERE id`;
}
