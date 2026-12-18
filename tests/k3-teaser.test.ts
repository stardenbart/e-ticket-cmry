import { describe, expect, it } from "vitest";
import { isTeaserAllowedPath, isTeaserLockedPath, makeSettingsCache, teaserPhase, teaserRedirects } from "@/lib/k3/teaser";
import { releasesImmediately } from "@/lib/k3/admin";

const R = new Date("2027-01-05T01:00:00Z"); // 08:00 WIB

describe("teaserPhase", () => {
  it("off when disabled", () => expect(teaserPhase({ teaserEnabled: false, releaseAt: R }, R.getTime() - 1)).toBe("off"));
  it("countdown before release", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: R }, R.getTime() - 1)).toBe("countdown"));
  it("released at exact release time", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: R }, R.getTime())).toBe("released"));
  it("enabled without date stays countdown", () => expect(teaserPhase({ teaserEnabled: true, releaseAt: null }, R.getTime() + 9e9)).toBe("countdown"));
});

describe("isTeaserAllowedPath", () => {
  it.each(["/", "/login", "/login?next=/", "/daftar", "/daftar/google", "/verifikasi", "/lupa-password", "/ganti-password", "/privasi", "/syarat", "/offline"])("allows %s", (p) => expect(isTeaserAllowedPath(p)).toBe(true));
  it.each(["/games", "/games/ternak", "/tiket-saya", "/event/x", "/prize", "/faq", "/profil", "/loginx", "/daftarku"])("blocks %s", (p) => expect(isTeaserAllowedPath(p)).toBe(false));
});

describe("teaserRedirects", () => {
  it("redirects blocked site pages only during countdown", () => {
    expect(teaserRedirects("countdown", "/games")).toBe(true);
    expect(teaserRedirects("countdown", "/event/x")).toBe(true);
    expect(teaserRedirects("off", "/games")).toBe(false);
    expect(teaserRedirects("released", "/games")).toBe(false);
  });
  it("never redirects allowed pages", () => expect(teaserRedirects("countdown", "/login")).toBe(false));
  it.each(["/admin", "/admin/login", "/scanner/login", "/api/time", "/_next/static/x.js", "/icon.png", "/apple-icon.png"])("does not lock %s", (p) => expect(isTeaserLockedPath(p)).toBe(false));
  it("does not lock look-alike prefixes wrongly", () => expect(isTeaserLockedPath("/administrasi")).toBe(true));
});

describe("makeSettingsCache", () => {
  const ON = { teaserEnabled: true, releaseAt: R };
  const opts = { ttlMs: 10_000, failTtlMs: 3_000, timeoutMs: 50 };

  it("reuses a good read for ttlMs", async () => {
    let calls = 0;
    const read = makeSettingsCache(async () => (calls++, ON), opts);
    expect(await read(0)).toEqual(ON);
    expect(await read(9_999)).toEqual(ON);
    expect(calls).toBe(1);
    await read(10_000);
    expect(calls).toBe(2);
  });

  it("fails open (off) when the first read fails, and remembers the failure briefly", async () => {
    let calls = 0;
    const read = makeSettingsCache(async () => {
      calls++;
      throw new Error("ECONNREFUSED");
    }, opts);
    expect(await read(0)).toEqual({ teaserEnabled: false, releaseAt: null });
    expect(await read(2_999)).toEqual({ teaserEnabled: false, releaseAt: null });
    expect(calls).toBe(1);
    await read(3_000);
    expect(calls).toBe(2);
  });

  it("keeps the last good value through an outage", async () => {
    let fail = false;
    const read = makeSettingsCache(async () => {
      if (fail) throw new Error("down");
      return ON;
    }, opts);
    await read(0);
    fail = true;
    expect(await read(20_000)).toEqual(ON);
  });

  it("treats a hanging read as failed after timeoutMs", async () => {
    const read = makeSettingsCache(() => new Promise<never>(() => {}), opts);
    expect(await read(0)).toEqual({ teaserEnabled: false, releaseAt: null });
  });

  it("shares one in-flight read between concurrent callers", async () => {
    let calls = 0;
    const read = makeSettingsCache(async () => (calls++, ON), opts);
    await Promise.all([read(0), read(0), read(0)]);
    expect(calls).toBe(1);
  });
});

describe("releasesImmediately (admin warning)", () => {
  const now = R.getTime();
  it("warns for an enabled teaser with a past release", () => expect(releasesImmediately(true, new Date(now - 1).toISOString(), now)).toBe(true));
  it("warns at the exact release time", () => expect(releasesImmediately(true, R.toISOString(), now)).toBe(true));
  it("no warning for a future release", () => expect(releasesImmediately(true, new Date(now + 60_000).toISOString(), now)).toBe(false));
  it("no warning when disabled or without a date", () => {
    expect(releasesImmediately(false, new Date(now - 1).toISOString(), now)).toBe(false);
    expect(releasesImmediately(true, null, now)).toBe(false);
  });
});
