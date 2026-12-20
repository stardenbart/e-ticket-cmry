// Penerbitan QR anggota (server). Memakai kunci QR yang sama dengan tiket (env QR_PRIVATE_KEY_n),
// tanpa mengubah lib/qr.ts. Ed25519 deterministik: orang yang sama selalu mendapat QR yang sama.
import crypto from "node:crypto";
import { env } from "../env";
import { b64urlEncode } from "../qr-shared";
import { MEMBER_QR_PREFIX, encodeMemberPayload, memberSigningBytes } from "./member-qr-shared";

const keys = new Map<number, crypto.KeyObject>();

function privateKey(kid: number): crypto.KeyObject {
  let k = keys.get(kid);
  if (!k) {
    const pem = env.qrPrivateKey(kid);
    if (!pem) throw new Error(`QR private key ${kid} belum dikonfigurasi (jalankan npm run keys)`);
    k = crypto.createPrivateKey({ key: Buffer.from(pem, "base64"), format: "der", type: "pkcs8" });
    keys.set(kid, k);
  }
  return k;
}

export function signMemberQr(ident: string): string {
  const kid = env.QR_ACTIVE_KID;
  const payload = encodeMemberPayload(kid, ident);
  const sig = crypto.sign(null, memberSigningBytes(payload), privateKey(kid));
  const all = new Uint8Array(payload.length + sig.length);
  all.set(payload, 0);
  all.set(sig, payload.length);
  return MEMBER_QR_PREFIX + b64urlEncode(all);
}
