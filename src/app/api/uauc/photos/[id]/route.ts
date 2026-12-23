import fs from "node:fs/promises";
import path from "node:path";
import { sql } from "@/lib/db";
import { route, ApiError } from "@/lib/http";
import { isAdminRole, requireUser } from "@/lib/auth";
import { UPLOAD_ROOT } from "@/lib/bk3n/photos";

/**
 * GET /api/uauc/photos/:id — foto temuan (wajib login).
 * Boleh untuk: admin, pemilik laporan, atau semua yang login bila laporannya VALID (feed beranda)
 * (laporan dari form, bukan data impor) atau sedang tayang di carousel.
 */
export const GET = route<{ id: string }>(async (_req, ctx) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "NOT_FOUND", "Foto tidak ditemukan.");
  const [p] = await sql<{ path: string; user_id: string; on_carousel: boolean }[]>`
    SELECT ph.path, r.user_id,
      ((r.validity = 'VALID' AND r.source = 'FORM') OR (r.carousel_show AND (now() AT TIME ZONE 'Asia/Jakarta')::date BETWEEN r.carousel_from AND r.carousel_until)) AS on_carousel
    FROM uauc_photos ph JOIN uauc_reports r ON r.id = ph.report_id WHERE ph.id = ${id}`;
  if (!p || !(isAdminRole(u.role) || p.user_id === u.id || p.on_carousel)) throw new ApiError(404, "NOT_FOUND", "Foto tidak ditemukan.");
  const file = path.resolve(UPLOAD_ROOT, p.path);
  if (!file.startsWith(path.resolve(UPLOAD_ROOT) + path.sep)) throw new ApiError(404, "NOT_FOUND", "Foto tidak ditemukan.");
  const buf = await fs.readFile(file).catch(() => null);
  if (!buf) throw new ApiError(404, "NOT_FOUND", "Foto tidak ditemukan.");
  return new Response(new Uint8Array(buf), { headers: { "content-type": "image/webp", "cache-control": "private, max-age=86400" } });
});
