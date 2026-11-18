import { body, json, route, ApiError } from "@/lib/http";
import { internalKeyValid } from "@/lib/internal-auth";
import { env } from "@/lib/env";
import { applySatsetSync, syncSchema } from "@/lib/satset-sync";

/**
 * POST /api/internal/satset/sync — perubahan data karyawan/akun dari SaTSet (CMD Operation).
 * Server-ke-server di jaringan internal saja: header X-Internal-Key = INTERNAL_SYNC_KEY (kunci terpisah
 * dari INTERNAL_VERIFY_KEY karena endpoint ini bisa MENGUBAH data); lewat Cloudflare Tunnel selalu 404.
 */
export const POST = route(async (req) => {
  if (!internalKeyValid(req.headers.get("x-internal-key"), req.headers.get("cf-connecting-ip"), env.INTERNAL_SYNC_KEY)) {
    throw new ApiError(404, "NOT_FOUND", "Tidak ditemukan.");
  }
  return json(await applySatsetSync(await body(req, syncSchema)));
});
