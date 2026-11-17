import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { clientIp, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { sql } from "@/lib/db";
import { checkinOrder, COUPON_RANK_LIMIT } from "@/lib/checkin-rank";
import { displayNik } from "@/lib/employee-shared";

export const dynamic = "force-dynamic";

/** GET /api/admin/events/:id/urutan-checkin — urutan kehadiran (.xlsx) + penanda berhak kupon (urutan ≤ 400). */
export const GET = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  const [ev] = /^[0-9a-f-]{36}$/i.test(id) ? await sql<{ name: string; timezone: string }[]>`SELECT name, timezone FROM events WHERE id = ${id}` : [];
  if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const rows = await checkinOrder(id);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Urutan Check-in");
  ws.columns = [
    { header: "Urutan", key: "rank", width: 8 },
    { header: `Berhak kupon (≤ ${COUPON_RANK_LIMIT})`, key: "coupon", width: 20 },
    { header: "Nama", key: "name", width: 34 },
    { header: "NIK", key: "nik", width: 20 },
    { header: "Dept", key: "dept", width: 24 },
    { header: "Kategori Tiket", key: "cat", width: 18 },
    { header: "Waktu Check-in", key: "at", width: 20 },
    { header: "Gate", key: "gate", width: 12 },
    { header: "Scan offline", key: "offline", width: 12 },
    { header: "Waktu Redeem", key: "redeem", width: 20 },
  ];
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0827B5" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.getColumn("nik").numFmt = "@";
  // Excel tidak punya zona waktu: tulis jam lokal event sebagai teks agar tidak bergeser.
  const fmt = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat("id-ID", { timeZone: ev.timezone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(d))
      : "";
  for (const r of rows) {
    ws.addRow({
      rank: r.rank,
      coupon: r.rank <= COUPON_RANK_LIMIT ? "Ya" : "Tidak",
      name: r.holder_name,
      nik: displayNik(r.nik),
      dept: r.dept ?? "",
      cat: r.category_name,
      at: fmt(r.checked_in_at),
      gate: r.checked_in_gate ?? "",
      offline: r.offline ? "Ya" : "",
      redeem: fmt(r.redeemed_at),
    });
  }
  ws.autoFilter = { from: "A1", to: { row: 1, column: 10 } };
  await audit({ actorId: u.id, action: "checkin_order.export", entity: "event", entityId: id, after: { rows: rows.length }, ip: clientIp(req) });
  return new NextResponse(new Uint8Array(Buffer.from(await wb.xlsx.writeBuffer())), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="urutan-checkin-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "cache-control": "no-store",
    },
  });
});
