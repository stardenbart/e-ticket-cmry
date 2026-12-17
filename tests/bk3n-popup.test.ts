import { describe, expect, it } from "vitest";
import { shouldShowPopup } from "@/components/bk3n/popup-rules";

// 2027-01-04 23:50 WIB = 16:50 UTC; 2027-01-05 00:01 WIB = 17:01 UTC
const lateSameDay = Date.parse("2027-01-04T16:50:00Z");
const nextDay = Date.parse("2027-01-04T17:01:00Z");
const base = { now: nextDay, open: true, reportedToday: false, dismissedOn: null, path: "/" };

describe("pop-up harian UAUC", () => {
  it("ditutup hari ini → tidak muncul lagi sampai pergantian hari WIB", () => {
    expect(shouldShowPopup({ ...base, now: lateSameDay, dismissedOn: "2027-01-04" })).toBe(false);
  });
  it("muncul lagi setelah 00:00 WIB keesokan harinya", () => {
    expect(shouldShowPopup({ ...base, now: nextDay, dismissedOn: "2027-01-04" })).toBe(true);
  });
  it("tidak muncul bila sudah lapor hari ini", () => {
    expect(shouldShowPopup({ ...base, reportedToday: true })).toBe(false);
  });
  it("tidak muncul bila periode UAUC tertutup", () => {
    expect(shouldShowPopup({ ...base, open: false })).toBe(false);
  });
  it("tidak muncul di halaman /uauc itu sendiri", () => {
    expect(shouldShowPopup({ ...base, path: "/uauc" })).toBe(false);
  });
});
