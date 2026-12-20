// QR anggota Bulan K3: satu QR tetap per karyawan, untuk absensi senam pagi mingguan dan acara
// (fun walk). Format terpisah dari QR tiket (qr-shared.ts): prefix lain, dan tanda tangan mencakup
// prefix sehingga token tiket dan token anggota tidak bisa saling dipakai. Tanpa import Node
// agar scanner (browser) bisa memverifikasi offline.
//
// Payload: [0] format = 1, [1] kid, [2] panjang ident (1..64), [3..] ident UTF-8.
// Token = "K3M1" + base64url(payload || tanda tangan Ed25519 64 byte); tanda tangan atas utf8("K3M1") || payload.
import { ed25519 } from "@noble/curves/ed25519.js";
import { b64urlDecode } from "@/lib/qr-shared";

export const MEMBER_QR_PREFIX = "K3M1";
const enc = new TextEncoder();

export function encodeMemberPayload(kid: number, ident: string): Uint8Array {
  const id = enc.encode(ident);
  if (id.length < 1 || id.length > 64) throw new Error("bad ident");
  const out = new Uint8Array(3 + id.length);
  out[0] = 1;
  out[1] = kid;
  out[2] = id.length;
  out.set(id, 3);
  return out;
}

/** Bytes yang ditandatangani: prefix + payload (pemisah domain dari QR tiket). */
export function memberSigningBytes(payload: Uint8Array): Uint8Array {
  const pre = enc.encode(MEMBER_QR_PREFIX);
  const out = new Uint8Array(pre.length + payload.length);
  out.set(pre, 0);
  out.set(payload, pre.length);
  return out;
}

export type MemberQrResult = { ok: true; kid: number; ident: string } | { ok: false; reason: "FORMAT" | "UNKNOWN_KEY" | "BAD_SIGNATURE" };

export function verifyMemberQr(token: string, publicKeys: Record<string, string>): MemberQrResult {
  const t = token.trim();
  if (!t.startsWith(MEMBER_QR_PREFIX)) return { ok: false, reason: "FORMAT" };
  let raw: Uint8Array;
  try {
    raw = b64urlDecode(t.slice(MEMBER_QR_PREFIX.length));
  } catch {
    return { ok: false, reason: "FORMAT" };
  }
  if (raw.length < 3 + 1 + 64 || raw[0] !== 1 || raw.length !== 3 + raw[2] + 64) return { ok: false, reason: "FORMAT" };
  const payload = raw.slice(0, 3 + raw[2]);
  const sig = raw.slice(payload.length);
  const kid = payload[1];
  const pk = publicKeys[String(kid)];
  if (!pk) return { ok: false, reason: "UNKNOWN_KEY" };
  let valid = false;
  try {
    valid = ed25519.verify(sig, memberSigningBytes(payload), b64urlDecode(pk), { zip215: false });
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "BAD_SIGNATURE" };
  return { ok: true, kid, ident: new TextDecoder().decode(payload.slice(3)) };
}
