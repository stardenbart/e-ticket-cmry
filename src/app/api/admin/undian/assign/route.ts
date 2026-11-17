import { z } from "zod";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { queryEmployees } from "@/lib/admin/employees";
import { assignDraw, getCategory, resolveIdents } from "@/lib/admin/lucky-draw";

const schema = z.object({
  categoryId: z.string().uuid(),
  mode: z.enum(["add", "remove"]),
  /** filter = semua karyawan yang cocok dengan filter Data Karyawan saat ini; list = tempel daftar NIK */
  source: z.enum(["filter", "list"]),
  filter: z.object({ q: z.string().optional(), category: z.string().optional(), dept: z.string().optional(), status: z.string().optional() }).optional(),
  list: z.string().max(500_000).optional(),
  /** karyawan yang tidak klaim tiket (mis. panitia): ikutkan / lewati. Kosong = minta konfirmasi dulu. */
  noTicket: z.enum(["include", "skip"]).optional(),
});

/** POST /api/admin/undian/assign — assign / lepas peserta kategori undian secara massal. */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  const cat = await getCategory(d.categoryId);
  let idents: string[];
  let unknown: string[] = [];
  if (d.source === "filter") {
    const { rows } = await queryEmployees({ ...d.filter, eventId: cat.event_id });
    idents = rows.map((r) => r.ident);
  } else {
    const items = (d.list ?? "").split(/[\s,;]+/).filter(Boolean);
    if (!items.length) throw new ApiError(400, "EMPTY", "Tempel minimal satu NIK.");
    ({ idents, unknown } = await resolveIdents(items));
  }
  const r = await assignDraw(d.categoryId, idents, d.mode, u.id, clientIp(req), d.noTicket);
  return json({ ok: true, matched: idents.length, ...r, unknown: unknown.slice(0, 50), unknownCount: unknown.length });
});
