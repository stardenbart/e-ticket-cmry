// Ekspor Excel laporan UAUC: kolom sama dengan template impor (bisa diimpor ulang) + foto before/after tertanam di sel.
import fs from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import sharp from "sharp";
import { sql } from "../db";
import { REPORT_DEPT } from "./uauc-report";
import { UPLOAD_ROOT } from "./photos";
import { uaucWhere, type UaucFilter } from "./uauc-admin";

export type ExportRow = {
  created_at: Date;
  source: "FORM" | "IMPORT";
  ident: string | null;
  reporter_name: string;
  business_unit: string | null;
  dept: string;
  report_dept: string | null;
  house_name: string | null;
  phone: string | null;
  kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION";
  description: string;
  location: string;
  control_suggestion: string | null;
  is_improvement: boolean | null;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  validity: "PENDING" | "VALID" | "INVALID";
  carousel_show: boolean;
  validated_by_name: string | null;
  before_path: string | null;
  after_path: string | null;
};

export const MAX_EXPORT_ROWS = 3000;

export async function listUaucForExport(f: UaucFilter): Promise<ExportRow[]> {
  return sql<ExportRow[]>`
    SELECT r.created_at, r.source, r.ident, r.reporter_name, r.business_unit, r.dept,
      (SELECT label FROM uauc_report_depts WHERE id = ${REPORT_DEPT}) AS report_dept, h.name AS house_name, r.phone, r.kind,
      r.description, r.location, r.control_suggestion, r.is_improvement, r.status, r.validity, r.carousel_show, v.full_name AS validated_by_name,
      (SELECT path FROM uauc_photos WHERE report_id = r.id AND phase = 'before') AS before_path,
      (SELECT path FROM uauc_photos WHERE report_id = r.id AND phase = 'after') AS after_path
    FROM uauc_reports r LEFT JOIN houses h ON h.id = r.house_id LEFT JOIN users v ON v.id = r.validated_by
    ${uaucWhere(f)}
    ORDER BY r.created_at
    LIMIT ${MAX_EXPORT_ROWS + 1}`;
}

/** Baca foto dari storage (path relatif). Null bila hilang / di luar folder unggahan. */
export async function readStoredPhoto(rel: string): Promise<Buffer | null> {
  const file = path.resolve(UPLOAD_ROOT, rel);
  if (!file.startsWith(path.resolve(UPLOAD_ROOT) + path.sep)) return null;
  return fs.readFile(file).catch(() => null);
}

const STATUS = { OPEN: "Open", IN_PROGRESS: "On Progress", CLOSED: "Closed" } as const;
const VALIDITY = { PENDING: "Belum divalidasi", VALID: "Valid", INVALID: "Tidak valid" } as const;
const pad = (n: number) => String(n).padStart(2, "0");
function wib(d: Date) {
  const x = new Date(d.getTime() + 7 * 3600_000);
  return `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()} ${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
}

// Kolom foto: 160 x 120 px, baris setinggi foto.
const PHOTO_W = 160;
const PHOTO_H = 120;
const COLS: { header: string; width: number; value: (r: ExportRow, i: number) => string | number }[] = [
  { header: "No", width: 6, value: (_r, i) => i + 1 },
  { header: "Tanggal Lapor", width: 17, value: (r) => wib(r.created_at) },
  { header: "NIK", width: 12, value: (r) => r.ident ?? "" },
  { header: "Nama Pelapor", width: 22, value: (r) => r.reporter_name },
  { header: "Unit Bisnis", width: 10, value: (r) => r.business_unit ?? "" },
  { header: "Departemen", width: 22, value: (r) => r.dept },
  { header: "Departemen Laporan", width: 16, value: (r) => r.report_dept ?? "Lainnya" },
  { header: "House", width: 18, value: (r) => r.house_name ?? "" },
  { header: "No. WhatsApp", width: 15, value: (r) => r.phone ?? "" },
  { header: "Jenis Temuan", width: 12, value: (r) => (r.kind === "UNSAFE_ACTION" ? "UA" : "UC") },
  { header: "Deskripsi", width: 42, value: (r) => r.description },
  { header: "Lokasi", width: 22, value: (r) => r.location },
  { header: "Usulan Pengendalian", width: 32, value: (r) => r.control_suggestion ?? "" },
  { header: "Improvement", width: 12, value: (r) => (r.is_improvement == null ? "" : r.is_improvement ? "Ya" : "Tidak") },
  { header: "Status", width: 12, value: (r) => STATUS[r.status] },
  { header: "Validitas", width: 15, value: (r) => VALIDITY[r.validity] },
  { header: "Carousel", width: 10, value: (r) => (r.carousel_show ? "Show" : "Do Not Show") },
  { header: "Divalidasi oleh", width: 18, value: (r) => r.validated_by_name ?? "" },
  { header: "Sumber", width: 9, value: (r) => (r.source === "IMPORT" ? "Impor" : "Form") },
  { header: "Foto Before", width: 23, value: () => "" },
  { header: "Foto After", width: 23, value: () => "" },
];

export async function buildUaucWorkbook(rows: ExportRow[], loadPhoto: (rel: string) => Promise<Buffer | null> = readStoredPhoto): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Laporan UAUC", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLS.map((c) => ({ header: c.header, width: c.width }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } };
  head.alignment = { vertical: "middle" };
  const photoCol = COLS.findIndex((c) => c.header === "Foto Before");

  for (const [i, r] of rows.entries()) {
    const row = ws.addRow(COLS.map((c) => c.value(r, i)));
    row.alignment = { vertical: "top", wrapText: true };
    const photos = [r.before_path, r.after_path];
    if (!photos.some(Boolean)) continue;
    row.height = PHOTO_H * 0.75 + 6; // poin
    for (const [k, rel] of photos.entries()) {
      if (!rel) continue;
      const src = await loadPhoto(rel);
      if (!src) continue;
      const jpeg = await sharp(src).resize({ width: PHOTO_W * 2, height: PHOTO_H * 2, fit: "inside" }).jpeg({ quality: 72 }).toBuffer();
      const meta = await sharp(jpeg).metadata();
      const scale = Math.min(PHOTO_W / (meta.width ?? PHOTO_W), PHOTO_H / (meta.height ?? PHOTO_H));
      const id = wb.addImage({ buffer: jpeg as unknown as ExcelJS.Buffer, extension: "jpeg" });
      ws.addImage(id, {
        tl: { col: photoCol + k + 0.05, row: row.number - 1 + 0.05 },
        ext: { width: Math.round((meta.width ?? PHOTO_W) * scale), height: Math.round((meta.height ?? PHOTO_H) * scale) },
        editAs: "oneCell",
      });
    }
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLS.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
