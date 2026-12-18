// Bulan K3 teaser: admin menyalakan teaser + menetapkan release_at. Selama "countdown" situs publik
// dikunci ke satu layar hitung mundur; setelah release_at ("released") layar berganti ke gerbang login.
import { sql } from "../db";

export type K3Settings = { teaserEnabled: boolean; releaseAt: Date | null };
export type TeaserPhase = "off" | "countdown" | "released";

/** `now` selalu diberikan dari jam server oleh pemanggil; default hanya untuk kemudahan. */
export function teaserPhase(s: K3Settings, now = Date.now()): TeaserPhase {
  if (!s.teaserEnabled) return "off";
  if (!s.releaseAt) return "countdown"; // aktif tanpa tanggal: "Segera", tidak pernah released
  return s.releaseAt.getTime() <= now ? "released" : "countdown";
}

const ALLOWED_EXACT = new Set(["/", "/login", "/daftar", "/verifikasi", "/lupa-password", "/ganti-password", "/privasi", "/syarat", "/offline"]);

/** Halaman yang tetap bisa dibuka saat teaser aktif. Query string diabaikan; hanya /daftar boleh punya sub-path. */
export function isTeaserAllowedPath(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] || "/";
  return ALLOWED_EXACT.has(path) || path.startsWith("/daftar/");
}

/** Halaman situs publik yang dikunci saat countdown. Admin, scanner, API, _next dan file statis (ada ekstensi) tidak. */
export function isTeaserLockedPath(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] || "/";
  if (/^\/(admin|scanner|api|_next)(\/|$)/.test(path) || /\.[a-z0-9]+$/i.test(path)) return false;
  return !isTeaserAllowedPath(path);
}

/** Dipakai proxy: true bila request ke `pathname` harus dialihkan ke "/" pada fase ini. */
export function teaserRedirects(phase: TeaserPhase, pathname: string): boolean {
  return phase === "countdown" && isTeaserLockedPath(pathname);
}

export async function k3Settings(): Promise<K3Settings> {
  const [r] = await sql<{ teaser_enabled: boolean; release_at: Date | null }[]>`SELECT teaser_enabled, release_at FROM k3_settings WHERE id`;
  return { teaserEnabled: r?.teaser_enabled ?? false, releaseAt: r?.release_at ?? null };
}

export async function setK3Settings(s: K3Settings, actorId: string) {
  await sql`UPDATE k3_settings SET teaser_enabled = ${s.teaserEnabled}, release_at = ${s.releaseAt}, updated_at = now(), updated_by = ${actorId} WHERE id`;
}

export async function k3Status(): Promise<{ phase: TeaserPhase; releaseAt: string | null }> {
  const s = await k3Settings();
  return { phase: teaserPhase(s), releaseAt: s.releaseAt?.toISOString() ?? null };
}

const OFF: K3Settings = { teaserEnabled: false, releaseAt: null };

export type SettingsCacheOptions = {
  /** How long a good read is reused. */
  ttlMs: number;
  /** How long a failed read is remembered before the DB is tried again (an outage must not hammer it). */
  failTtlMs: number;
  /** A read slower than this counts as failed (the DB's own connect timeout is 10 s). */
  timeoutMs: number;
};

const DEFAULT_CACHE: SettingsCacheOptions = { ttlMs: 10_000, failTtlMs: 3_000, timeoutMs: 1_500 };

/**
 * Cached settings reader. Fail-open: when the read fails or times out it returns the last
 * good value (a DB blip must not flip the lock), or "off" if there never was one, and
 * remembers that for `failTtlMs`. Concurrent callers share one in-flight read.
 */
export function makeSettingsCache(load: () => Promise<K3Settings>, opts: SettingsCacheOptions = DEFAULT_CACHE) {
  let cached: { at: number; ttl: number; value: K3Settings } | null = null;
  let inflight: Promise<K3Settings> | null = null;

  return async function read(now = Date.now()): Promise<K3Settings> {
    if (cached && now - cached.at < cached.ttl) return cached.value;
    if (inflight) return inflight;
    inflight = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const value = await Promise.race([
          load(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("k3 settings read timed out")), opts.timeoutMs);
          }),
        ]);
        cached = { at: now, ttl: opts.ttlMs, value };
        return value;
      } catch {
        const value = cached?.value ?? OFF;
        cached = { at: now, ttl: opts.failTtlMs, value };
        return value;
      } finally {
        clearTimeout(timer);
        inflight = null;
      }
    })();
    return inflight;
  };
}

/**
 * For proxy.ts (runs on every request): settings cached 10 s so there is no DB query per
 * request. The phase itself is computed by the caller from a live clock, so the cache never
 * delays the release moment. Unreachable DB = not locked (see makeSettingsCache).
 */
export const k3SettingsCached = makeSettingsCache(() => k3Settings());
