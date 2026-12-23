import { route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { uaucFilterSchema } from "@/lib/bk3n/uauc-admin";
import { buildUaucWorkbook, listUaucForExport, MAX_EXPORT_ROWS } from "@/lib/bk3n/uauc-export";

export const dynamic = "force-dynamic";

/** GET /api/admin/uauc/export?<filter daftar validasi> — Excel laporan UAUC dengan foto before/after di sel. */
export const GET = route(async (req) => {
  await requireAdmin();
  const sp = Object.fromEntries([...req.nextUrl.searchParams].filter(([, v]) => v !== ""));
  const rows = await listUaucForExport(uaucFilterSchema.parse(sp));
  if (rows.length > MAX_EXPORT_ROWS)
    throw new ApiError(400, "TOO_MANY", `Lebih dari ${MAX_EXPORT_ROWS} laporan. Persempit filter (mis. rentang tanggal) lalu ekspor per bagian.`);
  const stamp = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  return new Response(new Uint8Array(await buildUaucWorkbook(rows)), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="laporan-uauc-${stamp}.xlsx"`,
    },
  });
});
