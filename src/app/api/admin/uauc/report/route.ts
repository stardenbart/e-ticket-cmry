import { z } from "zod";
import { json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { loadReportDepts, loadReportRows } from "@/lib/bk3n/uauc-report";

export const dynamic = "force-dynamic";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.object({ from: date, to: date }).refine((x) => x.from <= x.to, "Tanggal akhir tidak boleh sebelum tanggal awal.");

/** GET /api/admin/uauc/report?from=&to= — laporan mentah (tanggal, jenis, status, dept) untuk lembar visual. */
export const GET = route(async (req) => {
  await requireAdmin();
  const q = schema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const [depts, rows] = await Promise.all([loadReportDepts(), loadReportRows(q.from, q.to)]);
  return json({ ...q, depts, rows });
});
