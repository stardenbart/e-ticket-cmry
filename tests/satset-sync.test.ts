import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { SCRYPT_HASH, syncSchema } from "@/lib/satset-sync";

const hash = () => {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync("rahasia123", salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$${salt.toString("base64")}$${key.toString("base64")}`;
};

describe("sinkron SaTSet -> Mooniverse (validasi payload)", () => {
  it("menerima hash scrypt format SaTSet/Mooniverse", () => {
    expect(SCRYPT_HASH.test(hash())).toBe(true);
  });
  it("menolak password polos / format lain", () => {
    expect(SCRYPT_HASH.test("rahasia123")).toBe(false);
    expect(SCRYPT_HASH.test("bcrypt$10$abc$def")).toBe(false);
    expect(syncSchema.safeParse({ ident: "04.12345", account: { passwordHash: "rahasia123" } }).success).toBe(false);
  });
  it("wajib membawa employee atau account", () => {
    expect(syncSchema.safeParse({ ident: "04.12345" }).success).toBe(false);
    expect(syncSchema.safeParse({ ident: "04.12345", account: { email: "A@Cimory.com" } }).success).toBe(true);
  });
  it("email dinormalkan huruf kecil", () => {
    const r = syncSchema.parse({ ident: "04.12345", account: { email: "Budi@Cimory.COM" } });
    expect(r.account?.email).toBe("budi@cimory.com");
  });
});
