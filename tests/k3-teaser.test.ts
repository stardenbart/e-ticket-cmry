import { describe, expect, it } from "vitest";
import { isTeaserAllowedPath, isTeaserLockedPath, keepsK3Home, makeSettingsCache, siteMode, teaserPhase, teaserRedirects } from "@/lib/k3/teaser";
import { releasesImmediately, startsAfterRelease } from "@/lib/k3/admin";

const R = new Date("2027-01-05T01:00:00Z"); // 08:00 WIB

describe("teaserPhase", () => {
  it("off when disabled", () => expect(teaserPhase({ teaserEnabled: false, startAt: null, releaseAt: R }, R.getTime() - 1)).toBe("off"));
  it("countdown before release", () => expect(teaserPhase({ teaserEnabled: true, startAt: null, releaseAt: R }, R.getTime() - 1)).toBe("countdown"));
  it("released at exact release time", () => expect(teaserPhase({ teaserEnabled: true, startAt: null, releaseAt: R }, R.getTime())).toBe("released"));
  it("enabled without date stays countdown", () => expect(teaserPhase({ teaserEnabled: true, startAt: null, releaseAt: null }, R.getTime() + 9e9)).toBe("countdown"));
});

describe("teaserPhase with a start date", () => {
  const S = new Date("2026-12-28T01:00:00Z");
  const set = { teaserEnabled: true, startAt: S, releaseAt: R };
  it("off (normal site) until the start", () => expect(teaserPhase(set, S.getTime() - 1)).toBe("off"));
  it("countdown from the exact start time", () => expect(teaserPhase(set, S.getTime())).toBe("countdown"));
  it("released at the release time and long after", () => {
    expect(teaserPhase(set, R.getTime())).toBe("released");
    expect(teaserPhase(set, R.getTime() + 400 * 86_400_000)).toBe("released");
  });
  it("a start date does nothing while disabled", () => expect(teaserPhase({ ...set, teaserEnabled: false }, S.getTime() + 1)).toBe("off"));
  it("start without a release date waits, then stays countdown", () => {
    expect(teaserPhase({ ...set, releaseAt: null }, S.getTime() - 1)).toBe("off");
    expect(teaserPhase({ ...set, releaseAt: null }, R.getTime())).toBe("countdown");
  });
});

describe("keepsK3Home (settings changed after the release)", () => {
  const set = { teaserEnabled: true, startAt: null, releaseAt: R };
  it("true once released", () => expect(keepsK3Home(set, R.getTime())).toBe(true));
  it("false when cancelled before the release", () => expect(keepsK3Home(set, R.getTime() - 1)).toBe(false));
  it("false when the teaser was never on", () => expect(keepsK3Home({ ...set, teaserEnabled: false }, R.getTime() + 1)).toBe(false));
});

describe("startsAfterRelease (admin validation)", () => {
  const r = R.toISOString();
  it("rejects a start at or after the release", () => {
    expect(startsAfterRelease(r, r)).toBe(true);
    expect(startsAfterRelease(new Date(R.getTime() + 1).toISOString(), r)).toBe(true);
  });
  it("accepts an earlier start or a missing date", () => {
    expect(startsAfterRelease(new Date(R.getTime() - 1).toISOString(), r)).toBe(false);
    expect(startsAfterRelease(null, r)).toBe(false);
    expect(startsAfterRelease(r, null)).toBe(false);
  });
});

describe("isTeaserAllowedPath", () => {
  it.each(["/", "/login", "/login?next=/", "/daftar", "/daftar/google", "/verifikasi", "/lupa-password", "/ganti-password", "/privasi", "/syarat", "/offline"])("allows %s", (p) => expect(isTeaserAllowedPath(p)).toBe(true));
  it.each(["/games", "/games/ternak", "/tiket-saya", "/event/x", "/prize", "/faq", "/profil", "/loginx", "/daftarku"])("blocks %s", (p) => expect(isTeaserAllowedPath(p)).toBe(false));
});

describe("siteMode", () => {
  const S = new Date("2026-12-28T01:00:00Z");
  const set = { teaserEnabled: true, startAt: S, releaseAt: R, homeTheme: "MOONIVERSE" as const };
  it("mooniverse before the start, also when the teaser is not set up yet", () => {
    expect(siteMode(set, S.getTime() - 1)).toBe("mooniverse");
    expect(siteMode({ ...set, teaserEnabled: false }, S.getTime() + 1)).toBe("mooniverse");
  });
  it("countdown, then open for good", () => {
    expect(siteMode(set, S.getTime())).toBe("countdown");
    expect(siteMode(set, R.getTime())).toBe("open");
    expect(siteMode({ ...set, teaserEnabled: false, homeTheme: "BK3N" }, R.getTime())).toBe("open");
  });
  it("the BK3N home without a teaser is open; a running countdown still locks", () => {
    expect(siteMode({ ...set, teaserEnabled: false, homeTheme: "BK3N" }, 0)).toBe("open");
    expect(siteMode({ ...set, homeTheme: "BK3N" }, S.getTime())).toBe("countdown");
  });
});

describe("teaserRedirects", () => {
  it("redirects blocked site pages before Bulan K3 opens", () => {
    for (const mode of ["mooniverse", "countdown"] as const)
      for (const p of ["/event", "/event/x", "/status", "/leaderboard", "/faq", "/uauc", "/tiket-saya"]) expect(teaserRedirects(mode, p)).toBe(true);
    expect(teaserRedirects("open", "/status")).toBe(false);
  });
  it("keeps home, sign-in, admin and scanner reachable on Mooniverse", () => {
    for (const p of ["/", "/login", "/daftar", "/admin/k3", "/scanner", "/api/time"]) expect(teaserRedirects("mooniverse", p)).toBe(false);
  });
  it("never redirects allowed pages", () => expect(teaserRedirects("countdown", "/login")).toBe(false));
  it.each(["/admin", "/admin/login", "/scanner/login", "/api/time", "/_next/static/x.js", "/icon.png", "/apple-icon.png"])("does not lock %s", (p) => expect(isTeaserLockedPath(p)).toBe(false));
  it("does not lock look-alike prefixes wrongly", () => expect(isTeaserLockedPath("/administrasi")).toBe(true));
});

describe("makeSettingsCache", () => {
  const ON = { teaserEnabled: true, startAt: null, releaseAt: R, homeTheme: "MOONIVERSE" as const };
  // Unknown settings must never lock people out.
  const OPEN = { teaserEnabled: false, startAt: null, releaseAt: null, homeTheme: "BK3N" };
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

  it("fails open when the first read fails, and remembers the failure briefly", async () => {
    let calls = 0;
    const read = makeSettingsCache(async () => {
      calls++;
      throw new Error("ECONNREFUSED");
    }, opts);
    expect(await read(0)).toEqual(OPEN);
    expect(await read(2_999)).toEqual(OPEN);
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
    expect(await read(0)).toEqual(OPEN);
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
