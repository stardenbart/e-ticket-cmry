// Bulan K3 teaser: admin menyalakan teaser + menetapkan start_at dan release_at. Sebelum start_at situs normal ("off"). Selama "countdown" situs publik
// dikunci ke satu layar hitung mundur; setelah release_at ("released") layar berganti ke gerbang login.
import { audit } from "../audit";
import { sql } from "../db";

/** `startAt` null = teaser mulai begitu diaktifkan. */
export type K3Settings = { teaserEnabled: boolean; startAt: Date | null; releaseAt: Date | null };
export type TeaserPhase = "off" | "countdown" | "released";

/** `now` selalu diberikan dari jam server oleh pemanggil; default hanya untuk kemudahan. */
export function teaserPhase(s: K3Settings, now = Date.now()): TeaserPhase {
  if (!s.teaserEnabled) return "off";
  if (s.releaseAt && s.releaseAt.getTime() <= now) return "released";
  if (s.startAt && now < s.startAt.getTime()) return "off"; // terjadwal: situs masih normal
  return "countdown"; // tanpa tanggal rilis: "Segera", tidak pernah released
}

/**
 * True bila pengaturan ini sudah rilis: Bulan K3 sudah dibuka, jadi perubahan apa pun setelahnya
 * (mis. teaser dimatikan) tidak boleh mengembalikan beranda ke Mooniverse.
 */
export function keepsK3Home(before: K3Settings, now = Date.now()): boolean {
  return teaserPhase(before, now) === "released";
}

const ALLOWED_EXACT = new Set(["/", "/login", "/daftar", "/verifikasi", "/lupa-password", "/ganti-password", "/privasi", "/syarat", "/offline"]);

/** Halaman yang tetap bisa dibuka sebelum Bulan K3 dibuka. Query string diabaikan; hanya /daftar boleh punya sub-path. */
export function isTeaserAllowedPath(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] || "/";
  return ALLOWED_EXACT.has(path) || path.startsWith("/daftar/");
}

/** Halaman situs publik yang dikunci sebelum Bulan K3 dibuka. Admin, scanner, API, _next dan file statis (ada ekstensi) tidak. */
export function isTeaserLockedPath(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] || "/";
  if (/^\/(admin|scanner|api|_next)(\/|$)/.test(path) || /\.[a-z0-9]+$/i.test(path)) return false;
  return !isTeaserAllowedPath(path);
}

/**
 * Apa yang dilihat pengunjung situs publik:
 *   mooniverse  sebelum Bulan K3: hanya beranda Mooniverse + masuk/daftar (halaman K3 belum boleh terlihat)
 *   countdown   hanya stage hitung mundur + masuk/daftar
 *   open        Bulan K3 dibuka: semua halaman
 */
export type SiteMode = "mooniverse" | "countdown" | "open";
export type SiteSettings = K3Settings & { homeTheme: "MOONIVERSE" | "BK3N" };

export function siteMode(s: SiteSettings, now = Date.now()): SiteMode {
  const phase = teaserPhase(s, now);
  if (phase === "countdown") return "countdown";
  return phase === "released" || s.homeTheme === "BK3N" ? "open" : "mooniverse";
}

/** Dipakai proxy: true bila request ke `pathname` harus dialihkan ke "/" pada mode ini. */
export function teaserRedirects(mode: SiteMode, pathname: string): boolean {
  return mode !== "open" && isTeaserLockedPath(pathname);
}

type Row = { teaser_enabled: boolean; start_at: Date | null; release_at: Date | null };
const fromRow = (r?: Row): K3Settings => ({ teaserEnabled: r?.teaser_enabled ?? false, startAt: r?.start_at ?? null, releaseAt: r?.release_at ?? null });
const auditView = (s: K3Settings) => ({ teaserEnabled: s.teaserEnabled, startAt: s.startAt?.toISOString() ?? null, releaseAt: s.releaseAt?.toISOString() ?? null });

export async function k3Settings(): Promise<K3Settings> {
  const [r] = await sql<Row[]>`SELECT teaser_enabled, start_at, release_at FROM k3_settings WHERE id`;
  return fromRow(r);
}

/**
 * Simpan pengaturan. Bila pengaturan lama sudah rilis, beranda dikunci ke BK3N dalam transaksi yang sama.
 * Admin tetap bisa memilih Mooniverse lagi secara sengaja lewat "Tampilan beranda" di /admin/uauc.
 */
export async function setK3Settings(s: K3Settings, actorId: string, ip?: string) {
  await sql.begin(async (tx) => {
    const [row] = await tx<Row[]>`SELECT teaser_enabled, start_at, release_at FROM k3_settings WHERE id FOR UPDATE`;
    const before = fromRow(row);
    await tx`UPDATE k3_settings SET teaser_enabled = ${s.teaserEnabled}, start_at = ${s.startAt}, release_at = ${s.releaseAt}, updated_at = now(), updated_by = ${actorId} WHERE id`;
    await audit({ actorId, action: "k3.teaser", entity: "k3", before: auditView(before), after: auditView(s), ip }, tx);
    if (keepsK3Home(before)) {
      const kept = await tx`UPDATE bk3n_settings SET home_theme = 'BK3N' WHERE id = 1 AND home_theme <> 'BK3N' RETURNING id`;
      if (kept.length) await audit({ actorId, action: "bk3n.home", entity: "bk3n_settings", entityId: "1", before: { home_theme: "MOONIVERSE" }, after: { home_theme: "BK3N", reason: "k3_released" }, ip }, tx);
    }
  });
}

/** Pengaturan teaser + tema beranda dalam satu query (untuk siteMode). */
export async function siteSettings(): Promise<SiteSettings> {
  const [r] = await sql<(Row & { home_theme: SiteSettings["homeTheme"] | null })[]>`
    SELECT k.teaser_enabled, k.start_at, k.release_at, (SELECT home_theme FROM bk3n_settings WHERE id = 1) AS home_theme
    FROM k3_settings k WHERE k.id`;
  return { ...fromRow(r), homeTheme: r?.home_theme ?? "MOONIVERSE" };
}

export async function k3Status(): Promise<{ phase: TeaserPhase; releaseAt: string | null }> {
  const s = await k3Settings();
  return { phase: teaserPhase(s), releaseAt: s.releaseAt?.toISOString() ?? null };
}

/** Settings unknown (DB down): treat the site as open, so an outage never locks people out. */
const UNKNOWN: SiteSettings = { teaserEnabled: false, startAt: null, releaseAt: null, homeTheme: "BK3N" };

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
 * good value (a DB blip must not flip the lock), or "open" if there never was one, and
 * remembers that for `failTtlMs`. Concurrent callers share one in-flight read.
 */
export function makeSettingsCache(load: () => Promise<SiteSettings>, opts: SettingsCacheOptions = DEFAULT_CACHE) {
  let cached: { at: number; ttl: number; value: SiteSettings } | null = null;
  let inflight: Promise<SiteSettings> | null = null;

  return async function read(now = Date.now()): Promise<SiteSettings> {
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
        const value = cached?.value ?? UNKNOWN;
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
export const siteSettingsCached = makeSettingsCache(() => siteSettings());
