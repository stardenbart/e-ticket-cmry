import { describe, expect, it } from "vitest";
import { UAUC_DAILY_POINT_CAP, UAUC_SUBMIT_POINTS, UAUC_VALID_BONUS, submitPointsFor, wibDate } from "@/lib/bk3n/points";
import { isUaucOpen, uaucInputSchema } from "@/lib/bk3n/uauc";

const base = { kind: "UNSAFE_CONDITION", description: "Lantai licin karena tumpahan susu", location: "Warehouse FG" };

describe("form UAUC", () => {
  it("deskripsi minimal 20 karakter", () => {
    expect(uaucInputSchema.safeParse({ ...base, description: "x".repeat(19) }).success).toBe(false);
    expect(uaucInputSchema.safeParse({ ...base, description: "x".repeat(20) }).success).toBe(true);
  });
  it("jenis temuan hanya Unsafe Action / Unsafe Condition", () => {
    expect(uaucInputSchema.safeParse({ ...base, kind: "NEAR_MISS" }).success).toBe(false);
    expect(uaucInputSchema.safeParse({ ...base, kind: "UNSAFE_ACTION" }).success).toBe(true);
  });
  it("lokasi 3–200 karakter", () => {
    expect(uaucInputSchema.safeParse({ ...base, location: "ab" }).success).toBe(false);
    expect(uaucInputSchema.safeParse({ ...base, location: "x".repeat(201) }).success).toBe(false);
  });
});

describe("poin UAUC", () => {
  it("nilai sementara sesuai desain", () => {
    expect([UAUC_SUBMIT_POINTS, UAUC_DAILY_POINT_CAP, UAUC_VALID_BONUS]).toEqual([5, 3, 20]);
  });
  it("hanya 3 laporan pertama per hari dapat poin kirim", () => {
    expect(submitPointsFor(0)).toBe(5);
    expect(submitPointsFor(2)).toBe(5);
    expect(submitPointsFor(3)).toBe(0);
  });
  it("pergantian hari memakai WIB, bukan UTC", () => {
    expect(wibDate(new Date("2027-01-04T16:59:00Z"))).toBe("2027-01-04");
    expect(wibDate(new Date("2027-01-04T17:00:00Z"))).toBe("2027-01-05");
  });
});

describe("periode UAUC", () => {
  const now = Date.parse("2027-01-10T03:00:00Z");
  it("tertutup bila periode belum diatur", () => expect(isUaucOpen({ startAt: null, endAt: null }, now)).toBe(false));
  it("terbuka di dalam periode", () =>
    expect(isUaucOpen({ startAt: new Date("2027-01-01T00:00:00Z"), endAt: new Date("2027-02-01T00:00:00Z") }, now)).toBe(true));
  it("tertutup setelah periode berakhir", () =>
    expect(isUaucOpen({ startAt: new Date("2027-01-01T00:00:00Z"), endAt: new Date("2027-01-05T00:00:00Z") }, now)).toBe(false));
  it("tertutup sebelum periode mulai", () => expect(isUaucOpen({ startAt: new Date("2027-01-11T00:00:00Z"), endAt: null }, now)).toBe(false));
});
