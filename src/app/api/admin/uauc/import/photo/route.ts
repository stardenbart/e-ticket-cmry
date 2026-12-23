import { z } from "zod";
import { json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { assertUploadSize } from "@/lib/bk3n/photos";
import { attachImportPhoto } from "@/lib/bk3n/uauc-import";

export const dynamic = "force-dynamic";

const meta = z.object({ reportId: z.string().uuid(), phase: z.enum(["before", "after"]) });

/** POST /api/admin/uauc/import/photo — multipart { reportId, phase, file }: satu foto laporan impor, dikonversi ke webp. */
export const POST = route(async (req) => {
  await requireAdmin();
  assertUploadSize(req.headers.get("content-length"));
  const form = await req.formData();
  const m = meta.parse({ reportId: form.get("reportId"), phase: form.get("phase") });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "NO_FILE", "Foto tidak terkirim.");
  return json(await attachImportPhoto(m.reportId, m.phase, Buffer.from(await file.arrayBuffer())));
});
