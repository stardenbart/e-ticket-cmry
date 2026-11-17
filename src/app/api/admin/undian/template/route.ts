import { NextResponse } from "next/server";
import { route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { drawTemplateXlsx } from "@/lib/admin/draw-import";

export const dynamic = "force-dynamic";

/** GET /api/admin/undian/template?eventId= — template impor peserta undian (berisi daftar kategori event). */
export const GET = route(async (req) => {
  await requireAdmin();
  const eventId = req.nextUrl.searchParams.get("eventId") ?? "";
  const [ev] = /^[0-9a-f-]{36}$/i.test(eventId) ? await sql`SELECT 1 FROM events WHERE id = ${eventId}` : [];
  if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  return new NextResponse(new Uint8Array(await drawTemplateXlsx(eventId)), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="template-peserta-undian.xlsx"`,
      "cache-control": "no-store",
    },
  });
});
