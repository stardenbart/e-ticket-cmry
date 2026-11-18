import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { clientIp, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { sql } from "@/lib/db";
import { displayNik } from "@/lib/employee-shared";

export const dynamic = "force-dynamic";

type Status = "Belum Redeem" | "Sudah Redeem" | "Sudah Check-In";
const STATUSES: Status[] = ["Belum Redeem", "Sudah Redeem", "Sudah Check-In"];

/**
 * GET /api/admin/events/:id/status-redeem — status penukaran baju & merch (.xlsx) semua pemegang tiket aktif.
 * Status: Sudah Check-In (sudah masuk venue) > Sudah Redeem (sudah tukar baju & merch) > Belum Redeem.
 */
export const GET = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  const [ev] = /^[0-9a-f-]{36}$/i.test(id) ? await sql<{ name: string; timezone: string }[]>`SELECT name, timezone FROM events WHERE id = ${id}` : [];
  if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");

  const rows = await sql<
    {
      holder_name: string;
      nik: string | null;
      dept: string | null;
      emp_category: string | null;
      ticket_category: string;
      shirt_size: string | null;
      status: string;
      redeemed_at: Date | null;
      redeemed_gate: string | null;
      checked_in_at: Date | null;
      checked_in_gate: string | null;
      email: string | null;
    }[]
  >`
    SELECT t.holder_name, t.nik, t.dept, e.category AS emp_category, c.name AS ticket_category, t.shirt_size, t.status,
           t.redeemed_at, t.redeemed_gate, t.checked_in_at, t.checked_in_gate, u.email
    FROM tickets t
    JOIN ticket_categories c ON c.id = t.category_id
    LEFT JOIN employees e ON e.ident = t.nik
    LEFT JOIN users u ON u.id = t.user_id
    WHERE t.event_id = ${id} AND t.status IN ('ACTIVE','CHECKED_IN')
    ORDER BY t.holder_name`;

  const statusOf = (r: (typeof rows)[number]): Status => (r.status === "CHECKED_IN" ? "Sudah Check-In" : r.redeemed_at ? "Sudah Redeem" : "Belum Redeem");
  // Excel tidak punya zona waktu: tulis jam lokal event sebagai teks agar tidak bergeser.
  const fmt = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat("id-ID", { timeZone: ev.timezone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d))
      : "";

  const wb = new ExcelJS.Workbook();
  wb.creator = "CMD Employee Gathering 2026";
  const ws = wb.addWorksheet("Status Redeem");
  ws.columns = [
    { header: "No", key: "no", width: 6 },
    { header: "Nama", key: "name", width: 34 },
    { header: "NIK", key: "nik", width: 18 },
    { header: "Dept", key: "dept", width: 24 },
    { header: "Kategori Karyawan", key: "empCat", width: 12 },
    { header: "Kategori Tiket", key: "ticketCat", width: 18 },
    { header: "Ukuran Baju", key: "size", width: 12 },
    { header: "Status", key: "status", width: 16 },
    { header: "Tanggal Redeem", key: "redeemedAt", width: 20 },
    { header: "Gate Redeem", key: "redeemedGate", width: 12 },
    { header: "Tanggal Check-in", key: "checkedInAt", width: 20 },
    { header: "Gate Check-in", key: "checkedInGate", width: 12 },
    { header: "Email Akun", key: "email", width: 30 },
  ];
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0827B5" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.getColumn("nik").numFmt = "@";
  const fill: Record<Status, string> = { "Belum Redeem": "FFFEE2E2", "Sudah Redeem": "FFFEF3C7", "Sudah Check-In": "FFDCFCE7" };
  const counts: Record<Status, number> = { "Belum Redeem": 0, "Sudah Redeem": 0, "Sudah Check-In": 0 };
  rows.forEach((r, i) => {
    const status = statusOf(r);
    counts[status]++;
    const row = ws.addRow({
      no: i + 1,
      name: r.holder_name,
      nik: displayNik(r.nik),
      dept: r.dept ?? "",
      empCat: r.emp_category ?? "",
      ticketCat: r.ticket_category,
      size: r.shirt_size ?? "",
      status,
      redeemedAt: fmt(r.redeemed_at),
      redeemedGate: r.redeemed_gate ?? "",
      checkedInAt: fmt(r.checked_in_at),
      checkedInGate: r.checked_in_gate ?? "",
      email: r.email ?? "",
    });
    row.getCell("status").fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill[status] } };
  });
  ws.autoFilter = { from: "A1", to: { row: 1, column: 13 } };

  const sum = wb.addWorksheet("Ringkasan");
  sum.columns = [
    { header: "Status", key: "s", width: 20 },
    { header: "Jumlah", key: "n", width: 10 },
    { header: "Persen", key: "p", width: 10 },
  ];
  sum.getRow(1).font = { bold: true };
  for (const s of STATUSES) sum.addRow({ s, n: counts[s], p: rows.length ? `${Math.round((counts[s] / rows.length) * 1000) / 10}%` : "0%" });
  sum.addRow({ s: "Total pemegang tiket", n: rows.length, p: "100%" }).font = { bold: true };
  sum.addRow({});
  sum.addRow({ s: `Event: ${ev.name}` });
  sum.addRow({ s: `Diunduh: ${fmt(new Date())}` });

  await audit({ actorId: u.id, action: "redeem_status.export", entity: "event", entityId: id, after: { rows: rows.length, ...counts }, ip: clientIp(req) });
  return new NextResponse(new Uint8Array(Buffer.from(await wb.xlsx.writeBuffer())), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="status-redeem-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "cache-control": "no-store",
    },
  });
});
