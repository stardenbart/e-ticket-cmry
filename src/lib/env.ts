function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

export const env = {
  get DATABASE_URL() { return req("DATABASE_URL"); },
  get REDIS_URL() { return req("REDIS_URL"); },
  get APP_URL() { return process.env.APP_URL ?? "http://localhost:3100"; },
  get IDENTITY_HMAC_SECRET() { return req("IDENTITY_HMAC_SECRET"); },
  get APP_SECRET() { return req("APP_SECRET"); },
  get QR_ACTIVE_KID() { return Number(process.env.QR_ACTIVE_KID ?? "1"); },
  qrPrivateKey(kid: number) { return process.env[`QR_PRIVATE_KEY_${kid}`]; },
  qrPublicKey(kid: number) { return process.env[`QR_PUBLIC_KEY_${kid}`]; },
  get TURNSTILE_SECRET_KEY() { return process.env.TURNSTILE_SECRET_KEY ?? ""; },
  get ADMIN_ALERT_EMAIL() { return process.env.ADMIN_ALERT_EMAIL ?? ""; },
  /** OTP 2FA saat login admin/staf. Default mati; set STAFF_2FA=true untuk mengaktifkan. */
  get STAFF_2FA() { return process.env.STAFF_2FA === "true"; },
  /** Verifikasi email lewat kode OTP saat daftar. Default mati (daftar langsung aktif). */
  get EMAIL_VERIFICATION() { return process.env.EMAIL_VERIFICATION === "true"; },
  /** Login Google aktif bila client ID & secret OAuth diisi. */
  get GOOGLE_CLIENT_ID() { return process.env.GOOGLE_CLIENT_ID ?? ""; },
  get GOOGLE_CLIENT_SECRET() { return process.env.GOOGLE_CLIENT_SECRET ?? ""; },
  get GOOGLE_ENABLED() { return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET); },
  /** Kunci server-ke-server untuk /api/internal/verify-credentials (login Mooniverse e-Certificate). Kosong = mati. */
  get INTERNAL_VERIFY_KEY() { return process.env.INTERNAL_VERIFY_KEY ?? ""; },
  /** Kunci server-ke-server TERPISAH untuk sinkron tulis dari SaTSet (/api/internal/satset/sync). Kosong = mati. */
  get INTERNAL_SYNC_KEY() { return process.env.INTERNAL_SYNC_KEY ?? ""; },
  get isProd() { return process.env.NODE_ENV === "production"; },
  /**
   * Cookie Secure; default aktif di produksi. "false" hanya untuk deployment HTTP internal.
   * "auto" mengikuti X-Forwarded-Proto tiap request (domain HTTPS via tunnel + IP internal HTTP sekaligus).
   */
  get COOKIE_SECURE(): boolean | "auto" {
    const v = process.env.COOKIE_SECURE;
    if (v === "auto") return "auto";
    return v ? v === "true" : process.env.NODE_ENV === "production";
  },
};
