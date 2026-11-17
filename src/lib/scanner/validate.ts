// Validasi QR di perangkat scanner — berjalan penuh offline.
// 1) tanda tangan Ed25519 dengan public key dari manifest, 2) event, 3) ticket_id + version vs manifest.
import { verifyQrToken } from "../qr-shared";
import { fmtTime } from "../format";

export type ManifestTicket = {
  id: string;
  version: number;
  status: "ACTIVE" | "CHECKED_IN" | "CANCELLED" | "REVOKED" | string;
  holder_name: string;
  category_name: string;
  id_type: string;
  id_last4: string | null;
  nik?: string | null;
  dept?: string | null;
  shirt_size?: string | null;
  checked_in_at: string | null;
  checked_in_gate: string | null;
  /** penukaran wristband & merch (sesi scan REDEEM) */
  redeemed_at?: string | null;
  redeemed_gate?: string | null;
};

/** Sesi scan perangkat: REDEEM (wristband & merch) atau CHECKIN (masuk venue). */
export type ScanKind = "REDEEM" | "CHECKIN";

export type ManifestEvent = {
  id: string;
  name: string;
  venue: string;
  gates: string[];
  require_id_match: boolean;
  timezone: string;
  start_at: string;
  end_at: string;
  valid_until: string;
};

export type Manifest = {
  event: ManifestEvent;
  publicKeys: Record<string, string>;
  tickets: Record<string, ManifestTicket>;
  /** Jam server saat manifest terakhir diambil (ms) — dipakai sebagai `since` berikutnya. */
  serverNow: number;
  /** Jam perangkat saat sinkron terakhir (ms) — untuk ditampilkan. */
  syncedAt: number;
};

export type ScanVerdict =
  | { ok: true; ticket: ManifestTicket; version: number; warning?: string }
  | { ok: false; code: string; reason: string; ticket?: ManifestTicket };

const ID_LABEL: Record<string, string> = { KTP: "KTP", SIM: "SIM", PASPOR: "Paspor", NIK: "NIK" };
export const idTypeLabel = (t: string) => ID_LABEL[t] ?? t;

export function verdictForTicket(t: ManifestTicket | undefined, version: number, tz: string, kind: ScanKind = "CHECKIN"): ScanVerdict {
  if (!t) return { ok: false, code: "NOT_IN_MANIFEST", reason: "Tiket tidak ada di manifest. Sinkronkan ulang lalu coba lagi." };
  if (version < t.version) return { ok: false, code: "OLD_VERSION", reason: "QR versi lama — tiket sudah diterbitkan ulang.", ticket: t };
  if (version > t.version) return { ok: false, code: "MANIFEST_STALE", reason: "Manifest belum memuat versi tiket terbaru. Sinkronkan ulang.", ticket: t };
  if (kind === "REDEEM") {
    if (t.status === "CANCELLED") return { ok: false, code: "CANCELLED", reason: "Tiket dibatalkan.", ticket: t };
    if (t.status === "REVOKED") return { ok: false, code: "REVOKED", reason: "Tiket dicabut.", ticket: t };
    if (t.redeemed_at)
      return { ok: false, code: "ALREADY_REDEEMED", reason: `Sudah redeem pukul ${fmtTime(t.redeemed_at, tz)} di ${t.redeemed_gate ?? "booth lain"}.`, ticket: t };
    if (t.status !== "ACTIVE" && t.status !== "CHECKED_IN") return { ok: false, code: "INVALID", reason: "Tiket tidak dapat ditukar.", ticket: t };
    return { ok: true, ticket: t, version };
  }
  if (t.status === "CHECKED_IN")
    return {
      ok: false,
      code: "ALREADY_CHECKED_IN",
      reason: `Sudah check-in pukul ${t.checked_in_at ? fmtTime(t.checked_in_at, tz) : "-"} di ${t.checked_in_gate ?? "gate lain"}.`,
      ticket: t,
    };
  if (t.status === "CANCELLED") return { ok: false, code: "CANCELLED", reason: "Tiket dibatalkan.", ticket: t };
  if (t.status === "REVOKED") return { ok: false, code: "REVOKED", reason: "Tiket dicabut.", ticket: t };
  if (t.status !== "ACTIVE") return { ok: false, code: "INVALID", reason: "Tiket tidak dapat dipakai masuk.", ticket: t };
  // Belum redeem: tetap boleh diizinkan staf (data redeem di perangkat lain bisa belum tersinkron saat offline).
  return { ok: true, ticket: t, version, warning: t.redeemed_at ? undefined : "Belum tercatat redeem wristband & merch. Pastikan peserta sudah memakai wristband." };
}

export function validateScan(token: string, m: Manifest, kind: ScanKind = "CHECKIN"): ScanVerdict {
  const v = verifyQrToken(token, m.publicKeys);
  if (!v.ok) {
    if (v.reason === "FORMAT") return { ok: false, code: "NOT_TICKET", reason: "Bukan QR tiket event ini." };
    return { ok: false, code: "FORGED", reason: "QR palsu — tanda tangan tidak valid." };
  }
  if (v.payload.eventId !== m.event.id) return { ok: false, code: "OTHER_EVENT", reason: "QR untuk event lain." };
  return verdictForTicket(m.tickets[v.payload.ticketId], v.payload.version, m.event.timezone, kind);
}
