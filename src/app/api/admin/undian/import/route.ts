import crypto from "node:crypto";
import { z } from "zod";
import { redis } from "@/lib/redis";
import { clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { commitDrawImport, parseDrawFile, type DrawImportRow } from "@/lib/admin/draw-import";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const TOKEN_TTL_SEC = 20 * 60;

/**
 * POST /api/admin/undian/import
 *   multipart (file, eventId) → pratinjau per baris + token
 *   JSON { token, replace }   → simpan (sekali pakai, terikat ke admin yang sama)
 */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    const eventId = String(form.get("eventId") ?? "");
    if (!(file instanceof File)) throw new ApiError(400, "NO_FILE", "Pilih file Excel (.xlsx) atau CSV.");
    if (!/\.(xlsx|csv)$/i.test(file.name)) throw new ApiError(400, "BAD_TYPE", "Format file harus .xlsx atau .csv.");
    if (file.size > MAX_BYTES) throw new ApiError(400, "TOO_LARGE", "Ukuran file maksimal 5 MB.");
    const [ev] = /^[0-9a-f-]{36}$/i.test(eventId) ? await sql`SELECT 1 FROM events WHERE id = ${eventId}` : [];
    if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
    let preview;
    try {
      preview = await parseDrawFile(Buffer.from(await file.arrayBuffer()), file.name, eventId);
    } catch (e) {
      throw new ApiError(400, "PARSE_ERROR", e instanceof Error ? e.message : "File tidak bisa dibaca.");
    }
    const token = crypto.randomUUID();
    await redis.set(`drawimport:${token}`, JSON.stringify({ by: u.id, eventId, filename: file.name, rows: preview.rows }), "EX", TOKEN_TTL_SEC);
    return json({
      token,
      filename: file.name,
      stats: preview.stats,
      perCategory: preview.perCategory,
      errors: preview.errors.slice(0, 300),
      noTicketRows: preview.noTicketRows.slice(0, 300),
      moreErrors: Math.max(0, preview.errors.length - 300),
    });
  }

  const d = z.object({ token: z.string().uuid(), replace: z.boolean().default(false), includeNoTicket: z.boolean().default(false) }).parse(await req.json());
  const raw = await redis.getdel(`drawimport:${d.token}`);
  if (!raw) throw new ApiError(410, "EXPIRED", "Pratinjau kedaluwarsa. Unggah ulang file.");
  const saved = JSON.parse(raw) as { by: string; eventId: string; filename: string; rows: DrawImportRow[] };
  if (saved.by !== u.id) throw new ApiError(403, "FORBIDDEN", "Pratinjau ini milik admin lain.");
  const rows = d.includeNoTicket ? saved.rows : saved.rows.filter((r) => r.hasTicket !== false);
  if (!rows.length) throw new ApiError(400, "EMPTY", "Tidak ada baris valid untuk disimpan.");
  const res = await commitDrawImport(saved.eventId, rows, { actorId: u.id, replace: d.replace, ip: clientIp(req), filename: saved.filename });
  return json({ ok: true, ...res, rows: rows.length, skippedNoTicket: saved.rows.length - rows.length });
});
