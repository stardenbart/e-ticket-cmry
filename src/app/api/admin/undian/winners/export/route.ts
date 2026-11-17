import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { listWinners } from "@/lib/admin/lucky-draw";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/admin/undian/winners/export?eventId= — daftar pemenang (.xlsx). */
export const GET = route(async (req) => {
  await requireAdmin();
  const eventId = req.nextUrl.searchParams.get("eventId") ?? "";
  const [ev] = /^[0-9a-f-]{36}$/i.test(eventId) ? await sql<{ name: string }[]>`SELECT name FROM events WHERE id = ${eventId}` : [];
  if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const rows = (await listWinners(eventId)).reverse();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Pemenang");
  ws.columns = [
    { header: "No", key: "no", width: 6 },
    { header: "Kategori", key: "cat", width: 22 },
    { header: "NIK", key: "nik", width: 20 },
    { header: "Nama", key: "name", width: 34 },
    { header: "Dept", key: "dept", width: 24 },
    { header: "Hadiah", key: "prize", width: 28 },
    { header: "Waktu Undi", key: "at", width: 18 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.getColumn("nik").numFmt = "@";
  rows.forEach((w, i) => ws.addRow({ no: i + 1, cat: w.category_name, nik: w.nik ?? "", name: w.name, dept: w.dept, prize: w.prize, at: new Date(w.drawn_at) }));
  ws.getColumn("at").numFmt = "dd/mm/yyyy hh:mm";
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="pemenang-undian-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "cache-control": "no-store",
    },
  });
});
