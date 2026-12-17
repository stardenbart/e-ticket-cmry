import { describe, expect, it } from "vitest";
import { bonusDelta, carouselDefaults } from "@/lib/bk3n/uauc-admin";

describe("validasi UAUC oleh HSE", () => {
  it("carousel default: tayang dari hari validasi sampai H+7", () => {
    expect(carouselDefaults("2027-01-04")).toEqual({ from: "2027-01-04", until: "2027-01-11" });
  });
  it("H+7 melewati pergantian bulan", () => {
    expect(carouselDefaults("2027-01-28")).toEqual({ from: "2027-01-28", until: "2027-02-04" });
  });
  it("poin valid diberikan saat menjadi VALID dan dicabut saat keluar dari VALID", () => {
    expect(bonusDelta("PENDING", "VALID")).toBe("award");
    expect(bonusDelta("VALID", "INVALID")).toBe("revoke");
    expect(bonusDelta("INVALID", "VALID")).toBe("award");
    expect(bonusDelta("VALID", "VALID")).toBeNull();
    expect(bonusDelta("PENDING", "INVALID")).toBeNull();
  });
});
