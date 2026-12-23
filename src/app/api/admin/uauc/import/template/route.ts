import ExcelJS from "exceljs";
import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { loadReportDepts } from "@/lib/bk3n/uauc-report";

export const dynamic = "force-dynamic";

const IMPORT_HEADERS = [
  "Tanggal Lapor", "NIK", "Nama Pelapor", "Unit Bisnis", "Departemen", "No. WhatsApp", "Jenis Temuan", "Deskripsi", "Lokasi",
  "Usulan Pengendalian", "Improvement", "Status", "Validitas", "Foto Before", "Foto After",
];

/** GET /api/admin/uauc/import/template — template Excel impor UAUC + petunjuk. */
export const GET = route(async () => {
  await requireAdmin();
  const depts = await loadReportDepts();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data UAUC");
  ws.addRow(IMPORT_HEADERS).font = { bold: true };
  ws.addRow(["13/12/2026 08:30", "1234567", "Nama Karyawan", "CMD", depts[0]?.label ?? "MTC", "081234567890", "UC", "Kabel panel terkelupas dekat area basah", "Gedung Produksi 1", "Ganti kabel dan pasang pelindung", "Tidak", "Closed", "Valid", "foto_001_before.jpg", "foto_001_after.jpg"]);
  ws.columns.forEach((c, i) => (c.width = [18, 12, 22, 10, 16, 15, 12, 40, 22, 32, 11, 12, 11, 22, 22][i]));
  const help = wb.addWorksheet("Petunjuk");
  [
    ["Kolom wajib: Tanggal Lapor, Nama Pelapor, Jenis Temuan, Deskripsi, Lokasi."],
    ["Tanggal Lapor: tanggal Excel, atau teks 13/12/2026 atau 2026-12-13, boleh dengan jam (08:30). Tanpa jam dianggap 12:00 WIB."],
    ["Jenis Temuan: UA / Unsafe Action, atau UC / Unsafe Condition."],
    ["Status: Open, On Progress, atau Closed (kosong = Open). Validitas: Valid, Tidak valid, atau kosong."],
    ["Departemen: kode departemen laporan (" + depts.map((d) => d.label).join(", ") + ") atau nama departemen Data Karyawan."],
    ["Foto Before / Foto After: nama file foto di dalam ZIP (mis. foto_001_before.jpg). Unggah ZIP-nya bersama file ini."],
    ["Data impor tidak menambah poin House/karyawan dan tidak tampil di feed beranda."],
  ].forEach((r) => help.addRow(r));
  help.getColumn(1).width = 120;
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="template-impor-uauc.xlsx"',
    },
  });
});
