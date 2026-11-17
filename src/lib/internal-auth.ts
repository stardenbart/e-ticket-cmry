import { env } from "./env";
import { safeEqual } from "./crypto";

/**
 * Izin pemanggil server-ke-server internal (mis. e-Certificate Kalibrasi memakai login Mooniverse).
 * - wajib header X-Internal-Key yang sama persis dengan INTERNAL_VERIFY_KEY (perbandingan waktu-konstan)
 * - INTERNAL_VERIFY_KEY kosong = fitur mati
 * - permintaan yang lewat Cloudflare Tunnel (ada header cf-connecting-ip) selalu ditolak: endpoint ini
 *   hanya untuk jaringan internal server, tidak untuk internet.
 */
export function internalKeyValid(provided: string | null, cfConnectingIp: string | null, expected = env.INTERNAL_VERIFY_KEY): boolean {
  if (!expected || expected.length < 32) return false;
  if (cfConnectingIp) return false;
  if (!provided) return false;
  return safeEqual(provided, expected);
}
