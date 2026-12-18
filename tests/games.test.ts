import { describe, expect, it } from "vitest";
import { SHIRT_SIZES } from "@/lib/employee-shared";
import { isPlayWindowOpenAt, nextPlayWindowOpensAt, outsidePlayHoursMessage } from "@/lib/games/lock";

const T = (s: string) => Date.parse(s);

describe("Ukuran baju", () => {
  it("dimulai dari S (tanpa 2S/3S/4S/XS)", () => {
    expect(SHIRT_SIZES[0]).toBe("S");
    expect(SHIRT_SIZES).not.toContain("XS");
    expect(SHIRT_SIZES).not.toContain("2S");
  });
});

describe("Jam main harian games (di luar jam kerja: 12.00–13.30 dan 17.00–07.00 WIB)", () => {
  it("terbuka hanya di dua jendela itu", () => {
    const open = ["12:00", "12:30", "13:29", "17:00", "20:00", "23:59", "00:00", "03:00", "06:59"];
    const closed = ["07:00", "08:00", "11:59", "13:30", "14:00", "16:59"];
    for (const t of open) expect(isPlayWindowOpenAt(T(`2026-11-02T${t}+07:00`)), t).toBe(true);
    for (const t of closed) expect(isPlayWindowOpenAt(T(`2026-11-02T${t}+07:00`)), t).toBe(false);
  });
  it("sebelum makan siang → buka jam 12.00 hari yang sama", () => {
    const opens = nextPlayWindowOpensAt(T("2026-11-02T08:00:00+07:00"));
    expect(opens?.toISOString()).toBe(new Date(T("2026-11-02T12:00:00+07:00")).toISOString());
  });
  it("sore sebelum pulang kerja → buka jam 17.00 hari yang sama", () => {
    const opens = nextPlayWindowOpensAt(T("2026-11-02T15:00:00+07:00"));
    expect(opens?.toISOString()).toBe(new Date(T("2026-11-02T17:00:00+07:00")).toISOString());
  });
  it("tepat jam 07.00 (mulai jam kerja) → tertutup, buka lagi jam 12.00", () => {
    expect(isPlayWindowOpenAt(T("2026-11-02T07:00:00+07:00"))).toBe(false);
    const opens = nextPlayWindowOpensAt(T("2026-11-02T07:00:00+07:00"));
    expect(opens?.toISOString()).toBe(new Date(T("2026-11-02T12:00:00+07:00")).toISOString());
  });
  it("sedang terbuka → null (tidak perlu menunggu)", () => {
    expect(nextPlayWindowOpensAt(T("2026-11-02T12:30:00+07:00"))).toBeNull();
  });
  it("pesan menyebutkan jam buka berikutnya", () => {
    const opens = nextPlayWindowOpensAt(T("2026-11-02T15:00:00+07:00"))!;
    expect(outsidePlayHoursMessage(opens)).toContain("17:00");
    expect(outsidePlayHoursMessage(opens)).toContain("12.00–13.30 dan 17.00–07.00 WIB");
  });
  it("Sabtu & Minggu (libur): bebas main sepanjang hari, termasuk jam kerja biasa", () => {
    for (const d of ["2026-11-07", "2026-11-08"]) {
      // 2026-11-07 Sabtu, 2026-11-08 Minggu
      for (const t of ["00:00", "07:00", "08:00", "11:59", "12:00", "13:30", "14:00", "16:59", "17:00", "23:59"]) {
        expect(isPlayWindowOpenAt(T(`${d}T${t}:00+07:00`)), `${d} ${t}`).toBe(true);
      }
      expect(nextPlayWindowOpensAt(T(`${d}T09:00:00+07:00`))).toBeNull();
    }
  });
  it("Minggu malam → Senin pagi: jam kerja biasa berlaku lagi begitu Senin dimulai", () => {
    expect(isPlayWindowOpenAt(T("2026-11-08T23:59:00+07:00"))).toBe(true); // Minggu
    expect(isPlayWindowOpenAt(T("2026-11-09T00:00:00+07:00"))).toBe(true); // Senin 00.00 (masih di jendela 00.00–07.00)
    expect(isPlayWindowOpenAt(T("2026-11-09T08:00:00+07:00"))).toBe(false); // Senin jam kerja
    const opens = nextPlayWindowOpensAt(T("2026-11-09T08:00:00+07:00"));
    expect(opens?.toISOString()).toBe(new Date(T("2026-11-09T12:00:00+07:00")).toISOString());
  });
});
