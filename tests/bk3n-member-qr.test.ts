import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { b64urlDecode, b64urlEncode, verifyQrToken } from "@/lib/qr-shared";
import { MEMBER_QR_PREFIX, verifyMemberQr } from "@/lib/bk3n/member-qr-shared";

let keys: Record<string, string>;
let signMemberQr: typeof import("@/lib/bk3n/member-qr").signMemberQr;
let signQrToken: typeof import("@/lib/qr").signQrToken;

beforeAll(async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  process.env.QR_ACTIVE_KID = "4";
  process.env.QR_PRIVATE_KEY_4 = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
  process.env.QR_PUBLIC_KEY_4 = publicKey.export({ format: "jwk" }).x!;
  keys = { "4": process.env.QR_PUBLIC_KEY_4 };
  ({ signMemberQr } = await import("@/lib/bk3n/member-qr"));
  ({ signQrToken } = await import("@/lib/qr"));
});

describe("QR anggota (personal)", () => {
  it("round trip, offline", () => {
    const t = signMemberQr("04.00002");
    expect(t.startsWith(MEMBER_QR_PREFIX)).toBe(true);
    expect(verifyMemberQr(t, keys)).toEqual({ ok: true, kid: 4, ident: "04.00002" });
  });

  it("same person always gets the same QR", () => {
    expect(signMemberQr("04.00002")).toBe(signMemberQr("04.00002"));
  });

  it("rejects an edited ident", () => {
    const raw = b64urlDecode(signMemberQr("04.00002").slice(MEMBER_QR_PREFIX.length));
    raw[raw.length - 65] = "3".charCodeAt(0); // last ident byte 2 -> 3
    const forged = MEMBER_QR_PREFIX + b64urlEncode(raw);
    expect(verifyMemberQr(forged, keys)).toEqual({ ok: false, reason: "BAD_SIGNATURE" });
  });

  it("ticket and member tokens are not interchangeable", () => {
    const ticket = signQrToken({ ticketId: "1c06adcc-5cdf-41be-b147-b58a3d615619", eventId: "6a3398f0-5435-4cb3-96fa-1707af44480f", version: 1 });
    expect(verifyMemberQr(ticket, keys).ok).toBe(false);
    expect(verifyQrToken(signMemberQr("04.00002"), keys).ok).toBe(false);
  });

  it("rejects an unknown key and junk", () => {
    expect(verifyMemberQr(signMemberQr("04.00002"), {}).ok).toBe(false);
    expect(verifyMemberQr("K3M1!!!", keys).ok).toBe(false);
  });
});
