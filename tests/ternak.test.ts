import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FEEDS, MAX_STOCK, STAGES, underweight, MEDICINE, OUTFITS, OUTFIT_KEYS, act, advance, hearts, moodOf, newFarm, slotWindow, spriteOf, stageOf, wibDayOf, type FarmState } from "@/lib/ternak/engine";
import { ARCADE_RATE, arcadeCoins, moordleCoins, ttsCoins } from "@/lib/ternak/earn";

const T = (s: string) => Date.parse(s);
const noLuck = () => 0.999; // tidak pernah sakit, kuantitas susu terendah yang mungkin
const day = wibDayOf(T("2026-11-02T12:00:00+07:00"));

const DAYMS = 86_400_000;
/** Sapi berumur `days` hari pada 2 Nov 2026 08.00 WIB. */
function aged(f: FarmState, days: number) {
  f.s.since = f.tickAt - days * DAYMS;
  return f;
}

function farm(coins = 1000): FarmState {
  const f = newFarm(T("2026-11-02T08:00:00+07:00"));
  f.coins = coins;
  return f;
}

describe("Moo-coins dari poin games", () => {
  it("TTS: 150 + 3 × skor, bonus kecepatan bila sempurna", () => {
    expect(ttsCoins(0, 100_000, false)).toBe(150);
    expect(ttsCoins(70, 100_000, false)).toBe(360);
    expect(ttsCoins(100, 120_000, true)).toBe(500);
    expect(ttsCoins(100, 240_000, true)).toBe(475);
  });
  it("Moordle: makin cepat tertebak makin banyak", () => {
    expect(moordleCoins(true, 1, 30_000)).toBe(140);
    expect(moordleCoins(true, 3, 120_000)).toBe(90);
    expect(moordleCoins(true, 6, 600_000)).toBe(30);
    expect(moordleCoins(false, 6, 10_000)).toBe(0);
  });
  it("arkade: tanpa batas harian, Flappy kurs tertinggi", () => {
    for (const g of Object.keys(ARCADE_RATE) as (keyof typeof ARCADE_RATE)[]) expect("dailyCap" in ARCADE_RATE[g]).toBe(false);
    expect(arcadeCoins("flappy", 10)).toBe(8);
    expect(arcadeCoins("race", 1000)).toBe(4);
  });
});

describe("Ternak sapi", () => {
  it("aksesori: beli sekali (+afeksi), pakai salah satu, bisa diganti/dilepas", () => {
    expect(OUTFIT_KEYS.length).toBe(8);
    const f = farm(5000);
    const t = T("2026-11-02T09:00:00+07:00");
    act(f, { type: "buyOutfit", outfit: "anting" }, t, noLuck);
    expect(f.affection).toBe(30 + OUTFITS.anting.aff);
    expect(f.s.wear).toBe("anting");
    act(f, { type: "buyOutfit", outfit: "mahkota" }, t, noLuck);
    expect(f.s.wear).toBe("mahkota");
    expect(f.coins).toBe(5000 - OUTFITS.anting.price - OUTFITS.mahkota.price);
    expect(() => act(f, { type: "buyOutfit", outfit: "anting" }, t, noLuck)).toThrow(/sudah dimiliki/);
    act(f, { type: "wear", outfit: "anting" }, t, noLuck);
    expect(f.s.wear).toBe("anting");
    expect(() => act(f, { type: "wear", outfit: "topi" }, t, noLuck)).toThrow(/belum dimiliki/);
    act(f, { type: "wear", outfit: null }, t, noLuck);
    expect(f.s.wear).toBeNull();
  });
  it("aksesori: gambar sapi berkostum tersedia untuk tiap tahap & kondisi", () => {
    for (const k of OUTFIT_KEYS)
      for (const days of [0, 4, 8])
        for (const mood of ["senang", "sedih", "sakit"] as const) {
          const s = spriteOf(aged(farm(), days), mood, k);
          expect(s.src).toBe(`/images/ternak/kostum/${k}-${s.look}.webp`);
          expect(existsSync(join("public", s.src))).toBe(true);
          expect(s.aspect).toBeGreaterThan(0.3);
        }
    expect(spriteOf(farm(), "senang", null)).toMatchObject({ src: "/images/ternak/sapi-pedet-sehat.webp", aspect: null });
    expect(spriteOf(farm(), "senang", "headset" as never).src).toBe("/images/ternak/sapi-pedet-sehat.webp");
  });
  it("lumbung: beli pakan kapan saja, makan memakai stok dulu (tanpa bayar lagi)", () => {
    const f = farm();
    act(f, { type: "buyFeed", feed: "supernova", qty: 3 }, T("2026-11-02T09:00:00+07:00"), noLuck);
    expect(f.coins).toBe(1000 - 3 * FEEDS.supernova.price);
    expect(f.s.inv?.supernova).toBe(3);
    act(f, { type: "feed", feed: "supernova" }, T("2026-11-02T12:00:00+07:00"), noLuck);
    expect(f.s.inv?.supernova).toBe(2);
    expect(f.coins).toBe(1000 - 3 * FEEDS.supernova.price);
    expect(() => act(f, { type: "buyFeed", feed: "supernova", qty: MAX_STOCK }, T("2026-11-02T13:00:00+07:00"), noLuck)).toThrow(/Lumbung penuh/);
    expect(() => act(farm(50), { type: "buyFeed", feed: "nebula", qty: 2 }, T("2026-11-02T13:00:00+07:00"), noLuck)).toThrow(/kurang/);
  });
  it("memberi makan: pemain memilih pakai stok atau beli & beri (stok tetap tersimpan)", () => {
    const f = farm();
    act(f, { type: "buyFeed", feed: "nebula", qty: 2 }, T("2026-11-02T09:00:00+07:00"), noLuck);
    const coins = f.coins;
    act(f, { type: "feed", feed: "nebula", source: "buy" }, T("2026-11-02T12:00:00+07:00"), noLuck);
    expect(f.s.inv?.nebula).toBe(2);
    expect(f.coins).toBe(coins - FEEDS.nebula.price);
    act(f, { type: "feed", feed: "nebula", source: "stock" }, T("2026-11-02T17:00:00+07:00"), noLuck);
    expect(f.s.inv?.nebula).toBe(1);
    expect(f.coins).toBe(coins - FEEDS.nebula.price);
    expect(() => act(farm(), { type: "feed", feed: "supernova", source: "stock" }, T("2026-11-02T12:00:00+07:00"), noLuck)).toThrow(/Stok .* habis/);
  });
  it("tidak ada berat maksimal: berat terus naik melewati 400 kg", () => {
    const f = farm(5000);
    f.kg = 395;
    act(f, { type: "feed", feed: "supernova" }, T("2026-11-02T12:00:00+07:00"), noLuck);
    act(f, { type: "feed", feed: "supernova" }, T("2026-11-02T17:00:00+07:00"), noLuck);
    expect(f.kg).toBe(395 + 2 * FEEDS.supernova.kg);
  });
  it("tahap mengikuti umur (tiap 3 hari), bukan berat", () => {
    const f = farm();
    f.kg = 999;
    expect(stageOf(f).key).toBe("pedet");
    expect(stageOf(aged(f, 2.9)).key).toBe("pedet");
    expect(stageOf(aged(f, 3)).key).toBe("remaja");
    expect(stageOf(aged(f, 6)).key).toBe("dewasa");
    const g = aged(farm(), 6);
    g.kg = 50;
    expect(stageOf(g).key).toBe("dewasa");
    expect(spriteOf(g, "senang").look).toBe("dewasa-sehat");
  });
  it("kurang gizi: Remaja/Dewasa di bawah berat ideal → afeksi turun & lebih mudah sakit, sapi lesu", () => {
    const remaja = STAGES[1].idealKg;
    const thin = aged(farm(), 4);
    thin.kg = remaja - 30;
    const fat = aged(farm(), 4);
    fat.kg = remaja + 30;
    expect(underweight(thin)).toBe(true);
    expect(underweight(fat)).toBe(false);
    expect(moodOf(thin, thin.tickAt)).toBe("sedih");
    for (const f of [thin, fat]) {
      act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T12:00:00+07:00"), noLuck);
      advance(f, T("2026-11-02T14:00:00+07:00"), noLuck);
    }
    expect(thin.affection).toBeLessThan(fat.affection);
    // risiko sakit naik: angka acak 0,09 → sapi gizi cukup sehat, sapi kurang gizi sakit
    const sick = (kg: number) => {
      const f = aged(farm(), 4);
      f.kg = kg;
      act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T12:00:00+07:00"), noLuck);
      advance(f, T("2026-11-02T14:00:00+07:00"), () => 0.09);
      return f.sick;
    };
    expect(sick(remaja + 30)).toBe(false);
    expect(sick(remaja - 30)).toBe(true);
    // Pedet tidak punya berat ideal
    expect(underweight(farm())).toBe(false);
  });
  it("sapi tetap ceria selama jam makan berjalan; lapar baru bila jadwal terlewat", () => {
    const f = farm();
    f.s.since = T("2026-11-02T08:00:00+07:00");
    expect(moodOf(f, T("2026-11-02T12:30:00+07:00"))).toBe("senang");
    expect(moodOf(f, T("2026-11-02T14:00:00+07:00"))).toBe("sedih");
  });
  it("makan hanya saat jadwal, sekali per jadwal; berat & kotoran bertambah", () => {
    const f = farm();
    expect(() => act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T10:00:00+07:00"), noLuck)).toThrow(/Belum jadwal makan/);
    act(f, { type: "feed", feed: "supernova" }, T("2026-11-02T12:00:00+07:00"), noLuck);
    expect(f.kg).toBe(50 + FEEDS.supernova.kg);
    expect(f.dirt).toBe(1);
    expect(f.coins).toBe(1000 - FEEDS.supernova.price);
    expect(() => act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T12:30:00+07:00"), noLuck)).toThrow(/sudah makan/);
  });
  it("jadwal makan terlewat → lapar (berat & afeksi turun), sapi sedih", () => {
    const f = farm();
    advance(f, T("2026-11-02T14:00:00+07:00"), noLuck);
    expect(f.kg).toBe(50); // tidak di bawah berat minimum
    expect(f.affection).toBe(30 - 6);
    expect(moodOf(f, T("2026-11-02T14:00:00+07:00"))).toBe("sedih");
  });
  it("sakit: tidak mau makan, berat turun lebih cepat, sembuh dengan obat", () => {
    const f = farm();
    f.kg = 120;
    f.sick = true;
    expect(() => act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T12:00:00+07:00"), noLuck)).toThrow(/tidak mau makan/);
    advance(f, T("2026-11-02T14:00:00+07:00"), noLuck);
    expect(f.kg).toBe(116);
    act(f, { type: "medicine" }, T("2026-11-02T15:00:00+07:00"), noLuck);
    expect(f.sick).toBe(false);
    expect(f.coins).toBe(1000 - MEDICINE.price);
    expect(moodOf(f, T("2026-11-02T15:00:00+07:00"))).not.toBe("sakit");
  });
  it("kandang kotor menaikkan peluang sakit", () => {
    // Sapi makan Silase Nebula (faktor 1,0), angka acak 0,1: kotoran 1 → risiko 5% (sehat); kotoran 3 → 25% (sakit).
    const sickAt = (dirt: number) => {
      const f = farm();
      f.dirt = dirt;
      act(f, { type: "feed", feed: "nebula" }, T("2026-11-02T12:00:00+07:00"), noLuck);
      advance(f, T("2026-11-02T14:00:00+07:00"), () => 0.1);
      return f.sick;
    };
    expect(sickAt(0)).toBe(false);
    expect(sickAt(3)).toBe(true);
  });
  it("afeksi → hati", () => {
    expect([0, 20, 21, 60, 100].map(hearts)).toEqual([1, 1, 2, 3, 5]);
  });
  it("perah susu hanya saat Dewasa, malam hari, sekali sehari", () => {
    for (const days of [0, 4]) {
      const young = aged(farm(), days);
      young.kg = 500;
      expect(() => act(young, { type: "harvest" }, T("2026-11-02T20:00:00+07:00"), noLuck)).toThrow(/Dewasa/);
    }
    const f = aged(farm(), 7);
    f.kg = 300;
    f.affection = 100;
    expect(() => act(f, { type: "harvest" }, T("2026-11-02T18:00:00+07:00"), noLuck)).toThrow(/Perah susu hanya/);
    const r = act(f, { type: "harvest" }, T("2026-11-02T20:00:00+07:00"), () => 0.99);
    expect([125, 250, 750, 950]).toContain(r.milk!.ml);
    expect(() => act(f, { type: "harvest" }, T("2026-11-02T21:00:00+07:00"), noLuck)).toThrow(/sudah diperah/);
  });
  it("950 ml (kuantitas tertinggi): hanya sapi Dewasa 5♥ dengan 2× Konsentrat Supernova; dijamin setelah 7 hari", () => {
    const f = aged(farm(10_000), 7);
    f.kg = 400;
    f.affection = 100;
    f.s.fed = { [`${day}-1`]: "supernova", [`${day}-2`]: "supernova" };
    f.s.pity = 7;
    const r = act(f, { type: "harvest" }, T("2026-11-02T20:00:00+07:00"), () => 0);
    expect(r.milk!.ml).toBe(950);
    expect(r.note).not.toContain("Grade");
    const g = aged(farm(10_000), 7);
    g.kg = 400;
    g.affection = 100;
    g.s.fed = { [`${day}-1`]: "nebula", [`${day}-2`]: "supernova" };
    g.s.pity = 7;
    expect(act(g, { type: "harvest" }, T("2026-11-02T20:00:00+07:00"), () => 0.9999).milk!.ml).not.toBe(950);
  });
  it("simulasi tidak berjalan sebelum periode dimulai", () => {
    const f = farm();
    const start = slotWindow(day, 2).end + 1;
    advance(f, T("2026-11-02T19:00:00+07:00"), noLuck, start);
    expect(f.affection).toBe(30);
  });
});

describe("Sapi baru", () => {
  it("jadwal makan sebelum sapi dipelihara tidak membuatnya lapar/sedih", () => {
    const f = farm();
    f.s.since = T("2026-11-02T08:00:00+07:00");
    expect(moodOf(f, T("2026-11-02T09:00:00+07:00"))).toBe("senang");
  });
});
