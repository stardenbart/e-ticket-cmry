import crypto from "node:crypto";
import { z } from "zod";
import { redis } from "@/lib/redis";
import { clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { loadReportDepts } from "@/lib/bk3n/uauc-report";
import { commitUaucImport, parseUaucImport, type UaucImportRow } from "@/lib/bk3n/uauc-import";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;
const TOKEN_TTL_SEC = 30 * 60;

/**
 * POST /api/admin/uauc/import
 *   multipart (file .xlsx/.csv) → pratinjau: baris valid (ringkas, untuk mencocokkan foto), error per baris, token
 *   JSON { token }              → simpan; balikan id laporan per baris agar foto bisa diunggah ke /import/photo
 */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw new ApiError(400, "NO_FILE", "Pilih file Excel (.xlsx) atau CSV.");
    if (!/\.(xlsx|csv)$/i.test(file.name)) throw new ApiError(400, "BAD_TYPE", "Format file harus .xlsx atau .csv.");
    if (file.size > MAX_BYTES) throw new ApiError(400, "TOO_LARGE", "Ukuran file Excel maksimal 5 MB. Foto dikirim lewat ZIP terpisah.");
    let p;
    try {
      p = await parseUaucImport(Buffer.from(await file.arrayBuffer()), file.name, await loadReportDepts());
    } catch (e) {
      throw new ApiError(400, "PARSE_ERROR", e instanceof Error ? e.message : "File tidak bisa dibaca.");
    }
    if (p.rows.length > MAX_ROWS) throw new ApiError(400, "TOO_MANY", `Maksimal ${MAX_ROWS} baris per impor. Pecah file menjadi beberapa bagian.`);
    const token = crypto.randomUUID();
    await redis.set(`uaucimport:${token}`, JSON.stringify({ by: u.id, filename: file.name, rows: p.rows }), "EX", TOKEN_TTL_SEC);
    return json({
      token,
      filename: file.name,
      rows: p.rows.map((r) => ({ row: r.row, reportedAt: r.reportedAt, name: r.name, kind: r.kind, before: r.before, after: r.after })),
      errors: p.errors.slice(0, 300),
      errorCount: p.errors.length,
    });
  }

  const d = z.object({ token: z.string().uuid() }).parse(await req.json());
  const raw = await redis.getdel(`uaucimport:${d.token}`);
  if (!raw) throw new ApiError(410, "EXPIRED", "Pratinjau kedaluwarsa. Unggah ulang file.");
  const saved = JSON.parse(raw) as { by: string; filename: string; rows: UaucImportRow[] };
  if (saved.by !== u.id) throw new ApiError(403, "FORBIDDEN", "Pratinjau ini milik admin lain.");
  if (!saved.rows.length) throw new ApiError(400, "EMPTY", "Tidak ada baris valid untuk disimpan.");
  return json(await commitUaucImport(saved.rows, u.id, { filename: saved.filename, ip: clientIp(req) }));
});
