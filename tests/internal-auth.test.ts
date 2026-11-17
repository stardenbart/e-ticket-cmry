import { describe, expect, it } from "vitest";
import { internalKeyValid } from "@/lib/internal-auth";

const KEY = "k".repeat(40);

describe("internalKeyValid (endpoint verifikasi untuk e-Certificate)", () => {
  it("menerima kunci yang sama persis dari jaringan internal", () => {
    expect(internalKeyValid(KEY, null, KEY)).toBe(true);
  });
  it("menolak kunci salah / kosong", () => {
    expect(internalKeyValid("x".repeat(40), null, KEY)).toBe(false);
    expect(internalKeyValid(null, null, KEY)).toBe(false);
    expect(internalKeyValid("", null, KEY)).toBe(false);
  });
  it("fitur mati bila INTERNAL_VERIFY_KEY kosong atau terlalu pendek", () => {
    expect(internalKeyValid("", null, "")).toBe(false);
    expect(internalKeyValid("short", null, "short")).toBe(false);
  });
  it("selalu menolak permintaan lewat Cloudflare Tunnel (internet)", () => {
    expect(internalKeyValid(KEY, "203.0.113.5", KEY)).toBe(false);
  });
});
