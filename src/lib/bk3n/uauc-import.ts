// Impor laporan UAUC lama dari Excel/CSV (kolom sama dengan form + tanggal, status, nama file foto).
// Data impor: tanpa akun & tanpa poin (source = 'IMPORT'); foto diunggah terpisah lalu dikonversi ke webp.
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { sql } from "../db";
import { audit } from "../audit";
import { ApiError } from "../http";
import { validatePhone } from "../employee-shared";
import { normalizeNikCell, textOf } from "../admin/employees";
import { houseOfEmployee } from "./houses";
import { deleteUaucPhoto, processUaucPhoto, saveUaucPhoto } from "./photos";
import { photoKey } from "./uauc-import-shared";

export type UaucImportRow = {
  row: number;
  /** waktu lapor WIB, "YYYY-MM-DD HH:mm" */
  reportedAt: string;
  ident: string | null;
  name: string;
  businessUnit: "CMD" | "OS" | null;
  dept: string;
  /** departemen laporan bila kolom Departemen berisi kode HSE (mis. MTC) */
  reportDeptId: number | null;
  phone: string | null;
  kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION";
  description: string;
  location: string;
  controlSuggestion: string | null;
  isImprovement: boolean | null;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  validity: "PENDING" | "VALID" | "INVALID";
  before: string | null;
  after: string | null;
};
export type UaucImportPreview = { rows: UaucImportRow[]; errors: { row: number; messages: string[] }[] };

type Col = "date" | "nik" | "name" | "bu" | "dept" | "phone" | "kind" | "description" | "location" | "control" | "improvement" | "status" | "validity" | "before" | "after";
const ALIASES: Record<Col, string[]> = {
  date: ["tanggal lapor", "tanggal laporan", "tanggal", "tanggal temuan", "waktu lapor", "timestamp", "waktu", "date"],
  nik: ["nik", "nik karyawan", "nomor induk karyawan", "no induk"],
  name: ["nama pelapor", "nama", "pelapor", "nama karyawan", "name"],
  bu: ["unit bisnis", "business unit", "bu", "perusahaan"],
  dept: ["departemen", "dept", "department", "bagian", "departemen laporan"],
  phone: ["no whatsapp", "nomor whatsapp", "whatsapp", "no wa", "no hp", "nomor hp", "telepon"],
  kind: ["jenis temuan", "jenis", "ua/uc", "kategori temuan", "tipe temuan"],
  description: ["deskripsi", "deskripsi temuan", "temuan", "uraian temuan", "uraian"],
  location: ["lokasi", "lokasi temuan", "area"],
  control: ["usulan pengendalian", "pengendalian", "saran perbaikan", "usulan perbaikan"],
  improvement: ["improvement", "perbaikan langsung"],
  status: ["status", "status follow up", "follow up", "status tindak lanjut"],
  validity: ["validitas", "validasi"],
  before: ["foto before", "before", "foto sebelum"],
  after: ["foto after", "after", "foto sesudah"],
};
const norm = (s: string) => s.toLowerCase().replace(/[.:*]/g, "").replace(/\s+/g, " ").trim();

export { photoKey };

const pad = (n: number) => String(n).padStart(2, "0");
function validYmd(y: number, m: number, d: number) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
/** Tanggal Excel (Date, jam dinding WIB) atau teks D/M/Y / Y-M-D [HH:mm] → "YYYY-MM-DD HH:mm". */
function parseWhen(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Jam apa adanya (00:00 tetap 00:00) agar impor ulang file ekspor yang diubah Excel jadi tanggal tetap terdeteksi duplikat.
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`;
  }
  const s = textOf(v).trim();
  let y: number, m: number, d: number;
  let rest: string;
  let x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(.*)$/);
  if (x) [y, m, d, rest] = [+x[1], +x[2], +x[3], x[4]];
  else if ((x = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/))) {
    // Indonesia: D/M/Y; bagian pertama > 12 tidak mungkin bulan, bagian kedua > 12 berarti M/D/Y (Google Form AS).
    const a = +x[1];
    const b = +x[2];
    [d, m] = b > 12 ? [b, a] : [a, b];
    y = +x[3];
    rest = x[4];
  } else return null;
  if (!validYmd(y, m, d)) return null;
  const t = rest.match(/(\d{1,2})[:.](\d{2})/);
  const hh = t ? +t[1] : 12;
  const mm = t ? +t[2] : 0;
  if (hh > 23 || mm > 59) return null;
  return `${y}-${pad(m)}-${pad(d)} ${pad(hh)}:${pad(mm)}`;
}

function parseKind(s: string): UaucImportRow["kind"] | null {
  // "Unsafe Condition (Kondisi Tidak Aman)" dari Google Form: buang keterangan dalam kurung.
  const k = norm(s.replace(/\(.*?\)/g, "")).replace(/[_-]/g, " ").trim();
  if (["ua", "unsafe action", "tindakan tidak aman"].includes(k)) return "UNSAFE_ACTION";
  if (["uc", "unsafe condition", "kondisi tidak aman"].includes(k)) return "UNSAFE_CONDITION";
  return null;
}
function parseStatus(s: string): UaucImportRow["status"] | null {
  const k = norm(s).replace(/[_-]/g, " ");
  if (!k || k === "open" || k === "terbuka") return "OPEN";
  if (["on progress", "in progress", "progress", "proses", "dalam proses"].includes(k)) return "IN_PROGRESS";
  if (["closed", "close", "selesai", "done"].includes(k)) return "CLOSED";
  return null;
}
function parseValidity(s: string): UaucImportRow["validity"] | null {
  const k = norm(s).replace(/[_-]/g, " ");
  if (!k || k === "pending" || k === "belum divalidasi") return "PENDING";
  if (k === "valid") return "VALID";
  if (["invalid", "tidak valid"].includes(k)) return "INVALID";
  return null;
}
function parseBool(s: string): boolean | null | undefined {
  const k = norm(s);
  if (!k) return null;
  if (["ya", "yes", "y", "true", "1"].includes(k)) return true;
  if (["tidak", "no", "n", "false", "0"].includes(k)) return false;
  return undefined;
}

async function readSheet(buf: Buffer, filename: string) {
  const wb = new ExcelJS.Workbook();
  if (/\.csv$/i.test(filename)) {
    const text = buf.toString("utf8").replace(/^\uFEFF/, "");
    const first = text.split(/\r?\n/, 1)[0] ?? "";
    const delimiter = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
    await wb.csv.read(Readable.from([text]), { parserOptions: { delimiter }, map: (v: string) => v });
  } else {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  }
  const ws = wb.worksheets.find((w) => norm(w.name) !== "petunjuk") ?? wb.worksheets[0];
  if (!ws) throw new Error("File tidak berisi sheet.");
  return ws;
}

export async function parseUaucImport(buf: Buffer, filename: string, depts: { id: number; label: string }[]): Promise<UaucImportPreview> {
  const ws = await readSheet(buf, filename);
  let headerRow = 0;
  const cols: Partial<Record<Col, number>> = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headerRow; r++) {
    const found: Partial<Record<Col, { c: number; rank: number }>> = {};
    ws.getRow(r).eachCell((cell, c) => {
      const h = norm(textOf(cell.value));
      for (const [k, al] of Object.entries(ALIASES) as [Col, string[]][]) {
        const rank = al.indexOf(h);
        if (rank >= 0 && (!found[k] || rank < found[k]!.rank)) found[k] = { c, rank };
      }
    });
    if (found.date && found.description) {
      headerRow = r;
      for (const [k, v] of Object.entries(found) as [Col, { c: number }][]) cols[k] = v.c;
    }
  }
  if (!headerRow) throw new Error("Kolom Tanggal dan Deskripsi tidak ditemukan. Pakai template impor UAUC.");

  const deptByLabel = new Map(depts.map((d) => [d.label.toLowerCase(), d.id]));
  const rows: UaucImportRow[] = [];
  const errors: UaucImportPreview["errors"] = [];
  const seen = new Map<string, number>();
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const raw = (k: Col) => (cols[k] ? row.getCell(cols[k]!).value : null);
    const txt = (k: Col) => textOf(raw(k)).trim();
    if ((Object.keys(cols) as Col[]).every((k) => !txt(k))) continue;

    const msgs: string[] = [];
    const reportedAt = parseWhen(raw("date"));
    if (!reportedAt) msgs.push(txt("date") ? "Tanggal lapor tidak valid." : "Tanggal lapor wajib diisi.");
    const name = txt("name");
    if (!name) msgs.push("Nama pelapor wajib diisi.");
    else if (name.length > 120) msgs.push("Nama pelapor maksimal 120 karakter.");
    const kind = parseKind(txt("kind"));
    if (!kind) msgs.push("Jenis temuan harus UA atau UC.");
    const description = txt("description");
    if (!description) msgs.push("Deskripsi wajib diisi.");
    else if (description.length > 2000) msgs.push("Deskripsi maksimal 2.000 karakter.");
    const location = txt("location");
    if (!location) msgs.push("Lokasi wajib diisi.");
    else if (location.length > 300) msgs.push("Lokasi maksimal 300 karakter.");
    const control = txt("control");
    if (control.length > 1000) msgs.push("Usulan pengendalian maksimal 1.000 karakter.");
    const status = parseStatus(txt("status"));
    if (!status) msgs.push("Status harus Open, On Progress, atau Closed.");
    const validity = parseValidity(txt("validity"));
    if (!validity) msgs.push("Validitas harus Valid, Tidak valid, atau kosong.");
    const isImprovement = parseBool(txt("improvement"));
    if (isImprovement === undefined) msgs.push("Improvement harus Ya atau Tidak.");
    let phone: string | null = null;
    if (txt("phone")) {
      const v = validatePhone(txt("phone"));
      if (v.ok) phone = v.phone;
      else msgs.push(`No. WhatsApp: ${v.message}`);
    }
    const buRaw = txt("bu").toUpperCase();
    const businessUnit = buRaw === "CMD" || buRaw === "OS" ? buRaw : null;
    if (buRaw && !businessUnit) msgs.push("Unit bisnis harus CMD atau OS.");

    if (!msgs.length) {
      const key = `${reportedAt}|${name.toLowerCase()}|${description.toLowerCase()}`;
      const dupOf = seen.get(key);
      if (dupOf) msgs.push(`Duplikat baris ${dupOf} (tanggal, pelapor, deskripsi sama).`);
      else seen.set(key, r);
    }
    if (msgs.length) {
      errors.push({ row: r, messages: msgs });
      continue;
    }
    const dept = txt("dept");
    rows.push({
      row: r,
      reportedAt: reportedAt!,
      ident: normalizeNikCell(raw("nik")) || null,
      name,
      businessUnit,
      dept,
      reportDeptId: deptByLabel.get(dept.toLowerCase()) ?? null,
      phone,
      kind: kind!,
      description,
      location,
      controlSuggestion: control || null,
      isImprovement: isImprovement ?? null,
      status: status!,
      validity: validity!,
      before: photoKey(txt("before")),
      after: photoKey(txt("after")),
    });
  }
  return { rows, errors };
}

/**
 * Simpan baris impor. Baris yang sudah ada (waktu menit yang sama, pelapor, deskripsi), dari impor atau form, dilewati.
 * NIK yang cocok dengan Data Karyawan melengkapi dept & house; tidak ada poin dan tidak ditautkan ke akun.
 */
export async function commitUaucImport(rows: UaucImportRow[], actorId: string, meta: { filename: string; ip?: string }) {
  const created: { row: number; id: string }[] = [];
  /** baris yang sudah ada dari impor sebelumnya: fotonya boleh dilampirkan ulang (melanjutkan unggahan yang terputus) */
  const existing: { row: number; id: string; has: string[] }[] = [];
  let skipped = 0;
  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext('uauc:import'))`;
    for (const r of rows) {
      // ::text dulu: tanpa itu postgres.js menebak parameter bertipe timestamp dan mengubahnya lewat new Date()
      // memakai zona waktu mesin (bergeser 7 jam di mesin WIB).
      const at = tx`(${r.reportedAt}::text::timestamp AT TIME ZONE 'Asia/Jakarta')`;
      const [dup] = await tx<{ id: string; source: string; has: string[] }[]>`
        SELECT id, source, ARRAY(SELECT phase FROM uauc_photos WHERE report_id = uauc_reports.id) AS has FROM uauc_reports WHERE date_trunc('minute', created_at) = ${at} AND lower(reporter_name) = lower(${r.name}) AND description = ${r.description}`;
      if (dup) {
        skipped++;
        if (dup.source === "IMPORT") existing.push({ row: r.row, id: dup.id, has: dup.has });
        continue;
      }
      const [emp] = r.ident ? await tx<{ ident: string; dept: string | null }[]>`SELECT ident, dept FROM employees WHERE ident = ${r.ident}` : [];
      const house = emp ? await houseOfEmployee(emp.ident) : null;
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO uauc_reports (source, imported_by, user_id, ident, reporter_name, business_unit, dept, report_dept_id, house_id, phone, kind,
          description, location, control_suggestion, is_improvement, status, validity, created_at)
        VALUES ('IMPORT', ${actorId}, NULL, ${r.ident}, ${r.name}, ${r.businessUnit}, ${r.dept || emp?.dept || ""}, (SELECT id FROM uauc_report_depts WHERE id = ${r.reportDeptId}), ${house?.id ?? null},
          ${r.phone}, ${r.kind}, ${r.description}, ${r.location}, ${r.controlSuggestion}, ${r.isImprovement}, ${r.status}, ${r.validity}, ${at})
        RETURNING id`;
      created.push({ row: r.row, id: row.id });
    }
    await audit({ actorId, action: "uauc.import", entity: "uauc_report", entityId: "bulk", after: { filename: meta.filename, created: created.length, skipped }, ip: meta.ip }, tx);
  });
  return { created, existing, skipped };
}

/** Lampirkan foto (before/after) ke laporan impor; dikonversi ke webp. Foto yang sudah ada tidak ditimpa. */
export async function attachImportPhoto(reportId: string, phase: "before" | "after", buf: Buffer): Promise<{ attached: boolean }> {
  const [r] = await sql<{ source: string }[]>`SELECT source FROM uauc_reports WHERE id = ${reportId}`;
  if (!r) throw new ApiError(404, "NOT_FOUND", "Laporan tidak ditemukan.");
  if (r.source !== "IMPORT") throw new ApiError(409, "NOT_IMPORT", "Foto hanya bisa dilampirkan ke laporan hasil impor.");
  const rel = await saveUaucPhoto(await processUaucPhoto(buf));
  const ins = await sql`INSERT INTO uauc_photos (report_id, phase, path) VALUES (${reportId}, ${phase}, ${rel}) ON CONFLICT (report_id, phase) DO NOTHING RETURNING id`;
  if (!ins.length) await deleteUaucPhoto(rel);
  return { attached: ins.length > 0 };
}
