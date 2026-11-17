// Impor Excel/CSV: assign NIK (dan nama) tertentu ke kategori undian yang sudah dibuat admin.
//   Kolom: NIK (NIK karyawan atau NIK KTP) · Nama (opsional, dicocokkan) · Kategori Undian (boleh lebih dari satu, pisahkan koma)
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { sql } from "../db";
import { audit } from "../audit";
import { nameKey } from "../employee-shared";
import { normalizeNikCell, textOf } from "./employees";

export type DrawImportRow = { row: number; ident: string; name: string; categoryIds: string[]; hasTicket: boolean };
export type DrawImportPreview = {
  rows: DrawImportRow[];
  errors: { row: number; nik: string; messages: string[] }[];
  /** FYI: karyawan valid yang tidak klaim tiket (mis. panitia) — admin memutuskan diikutkan atau tidak */
  noTicketRows: { row: number; nik: string; name: string }[];
  perCategory: { id: string; name: string; count: number }[];
  stats: { total: number; valid: number; invalid: number; noTicket: number };
};

type Col = "nik" | "name" | "category";
const ALIASES: Record<Col, string[]> = {
  nik: ["nik", "nik karyawan", "nomor induk karyawan", "no induk", "nik ktp", "no ktp", "nomor ktp", "ktp", "nik / nik ktp"],
  name: ["nama", "nama pegawai", "nama karyawan", "name"],
  category: ["kategori undian", "kategori doorprize", "undian", "doorprize", "kategori hadiah", "hadiah", "kategori"],
};

async function readSheet(buf: Buffer, filename: string) {
  const wb = new ExcelJS.Workbook();
  if (/\.csv$/i.test(filename)) {
    const text = buf.toString("utf8").replace(/^﻿/, "");
    const first = text.split(/\r?\n/, 1)[0] ?? "";
    const delimiter = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
    await wb.csv.read(Readable.from([text]), { parserOptions: { delimiter }, map: (v: string) => v });
  } else {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  }
  const ws = wb.worksheets.find((w) => !["petunjuk", "kategori"].includes(w.name.toLowerCase())) ?? wb.worksheets[0];
  if (!ws) throw new Error("File tidak berisi sheet.");
  return ws;
}

export async function parseDrawFile(buf: Buffer, filename: string, eventId: string): Promise<DrawImportPreview> {
  const ws = await readSheet(buf, filename);
  let headerRow = 0;
  const cols: Partial<Record<Col, number>> = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headerRow; r++) {
    const found: Partial<Record<Col, number>> = {};
    ws.getRow(r).eachCell((cell, c) => {
      const h = String(cell.text ?? "").trim().toLowerCase();
      for (const [k, al] of Object.entries(ALIASES) as [Col, string[]][]) {
        // "Kategori Undian" lebih diutamakan daripada "Kategori" polos.
        const rank = al.indexOf(h);
        if (rank < 0) continue;
        const prev = found[k];
        const prevRank = prev ? al.indexOf(String(ws.getRow(r).getCell(prev).text ?? "").trim().toLowerCase()) : 99;
        if (!prev || rank < prevRank) found[k] = c;
      }
    });
    if (found.nik && found.category) {
      headerRow = r;
      Object.assign(cols, found);
    }
  }
  if (!headerRow) throw new Error('Header tidak ditemukan. Baris judul harus berisi kolom "NIK" dan "Kategori Undian" (lihat template).');

  const cats = await sql<{ id: string; name: string }[]>`SELECT id, name FROM draw_categories WHERE event_id = ${eventId} ORDER BY sort_order, created_at`;
  if (!cats.length) throw new Error("Event ini belum punya kategori undian. Buat kategorinya dulu di menu Undian Doorprize.");
  const catByName = new Map(cats.map((c) => [c.name.trim().toLowerCase(), c]));

  type Raw = { row: number; nik: string; name: string; cats: string[] };
  const raws: Raw[] = [];
  const errors: DrawImportPreview["errors"] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const nikCell = row.getCell(cols.nik!).value;
    const name = cols.name ? textOf(row.getCell(cols.name).value).trim() : "";
    const catText = textOf(row.getCell(cols.category!).value).trim();
    if ((nikCell == null || String(nikCell).trim() === "") && !name && !catText) continue;
    if (typeof nikCell === "number" && nikCell >= 1e15) {
      errors.push({ row: r, nik: String(nikCell), messages: ["NIK KTP tersimpan sebagai angka di Excel (digit terakhir bisa berubah) — format kolom NIK sebagai Teks"] });
      continue;
    }
    const nik = normalizeNikCell(nikCell).replace(/^'/, "");
    const msgs: string[] = [];
    if (!nik) msgs.push("NIK kosong");
    const names = catText.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) msgs.push("Kategori undian kosong");
    for (const n of names) if (!catByName.has(n.toLowerCase())) msgs.push(`Kategori "${n}" belum dibuat di menu Undian`);
    if (msgs.length) errors.push({ row: r, nik, messages: msgs });
    else raws.push({ row: r, nik, name, cats: names });
  }
  const totalRows = raws.length + errors.length;
  if (totalRows > 20000) throw new Error("Maksimal 20.000 baris per impor.");

  // Cocokkan ke data karyawan lewat NIK karyawan atau NIK KTP.
  const keys = [...new Set(raws.flatMap((x) => [x.nik, x.nik.replace(/[.\-\s]/g, "")]))];
  const emps = keys.length
    ? await sql<{ ident: string; nik: string | null; nik_ktp: string | null; name: string; has_ticket: boolean }[]>`
        SELECT e.ident, e.nik, e.nik_ktp, e.name,
               EXISTS (SELECT 1 FROM tickets t WHERE t.nik = e.ident AND t.event_id = ${eventId} AND t.status IN ('ACTIVE','CHECKED_IN')) AS has_ticket
        FROM employees e WHERE e.nik IN ${sql(keys)} OR e.nik_ktp IN ${sql(keys)}`
    : [];
  const byKey = new Map<string, (typeof emps)[number]>();
  for (const e of emps) {
    if (e.nik) byKey.set(e.nik, e);
    if (e.nik_ktp) byKey.set(e.nik_ktp, e);
  }

  const merged = new Map<string, DrawImportRow>();
  const noTicketRows: DrawImportPreview["noTicketRows"] = [];
  for (const x of raws) {
    const e = byKey.get(x.nik) ?? byKey.get(x.nik.replace(/[.\-\s]/g, ""));
    if (!e) {
      errors.push({ row: x.row, nik: x.nik, messages: ["NIK tidak ada di Data Karyawan"] });
      continue;
    }
    if (x.name && nameKey(x.name) !== nameKey(e.name)) {
      errors.push({ row: x.row, nik: x.nik, messages: [`Nama tidak cocok: di file "${x.name}", di Data Karyawan "${e.name}"`] });
      continue;
    }
    if (!e.has_ticket && !merged.has(e.ident)) noTicketRows.push({ row: x.row, nik: x.nik, name: e.name });
    const ids = x.cats.map((n) => catByName.get(n.toLowerCase())!.id);
    const cur = merged.get(e.ident);
    if (cur) cur.categoryIds = [...new Set([...cur.categoryIds, ...ids])];
    else merged.set(e.ident, { row: x.row, ident: e.ident, name: e.name, categoryIds: [...new Set(ids)], hasTicket: e.has_ticket });
  }
  const rows = [...merged.values()];
  errors.sort((a, b) => a.row - b.row);
  const perCategory = cats.map((c) => ({ id: c.id, name: c.name, count: rows.filter((r) => r.categoryIds.includes(c.id)).length })).filter((c) => c.count);
  return { rows, errors, noTicketRows, perCategory, stats: { total: totalRows, valid: rows.length, invalid: errors.length, noTicket: noTicketRows.length } };
}

/**
 * Simpan hasil impor. `replace` = untuk kategori yang ada di file, peserta yang TIDAK ada di file dilepas
 * (kategori yang tidak disebut di file tidak disentuh).
 */
export async function commitDrawImport(eventId: string, rows: DrawImportRow[], opts: { actorId: string; replace: boolean; ip?: string; filename?: string }) {
  return sql.begin(async (tx) => {
    const valid = new Set((await tx<{ id: string }[]>`SELECT id FROM draw_categories WHERE event_id = ${eventId}`).map((r) => r.id));
    const pairs = rows.flatMap((r) => r.categoryIds.filter((c) => valid.has(c)).map((c) => ({ category_id: c, ident: r.ident, created_by: opts.actorId })));
    let removed = 0;
    if (opts.replace) {
      const touched = [...new Set(pairs.map((p) => p.category_id))];
      for (const c of touched) {
        const keep = pairs.filter((p) => p.category_id === c).map((p) => p.ident);
        const del = await tx`DELETE FROM draw_eligibility WHERE category_id = ${c} AND ident NOT IN ${tx(keep)}`;
        removed += del.count;
      }
    }
    let added = 0;
    for (let i = 0; i < pairs.length; i += 1000) {
      const res = await tx`INSERT INTO draw_eligibility ${tx(pairs.slice(i, i + 1000), "category_id", "ident", "created_by")} ON CONFLICT DO NOTHING`;
      added += res.count;
    }
    await audit({ actorId: opts.actorId, action: "draw.import", entity: "event", entityId: eventId, after: { filename: opts.filename, rows: rows.length, added, removed, replace: opts.replace }, ip: opts.ip }, tx);
    return { added, removed };
  });
}

/** Template impor: kolom NIK, Nama, Kategori Undian + sheet "Kategori" berisi kategori event (dropdown). */
export async function drawTemplateXlsx(eventId: string) {
  const cats = await sql<{ name: string }[]>`SELECT name FROM draw_categories WHERE event_id = ${eventId} ORDER BY sort_order, created_at`;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Peserta Undian");
  ws.columns = [
    { header: "NIK", key: "nik", width: 18 },
    { header: "Nama", key: "name", width: 34 },
    { header: "Kategori Undian", key: "cat", width: 30 },
  ];
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0827B5" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.getColumn(1).numFmt = "@";
  const c1 = cats[0]?.name ?? "Doorprize CMD";
  ws.addRow({ nik: "04.12345", name: "MUHAMMAD RIZKI PRATAMA", cat: c1 });
  ws.addRow({ nik: "A1.23.4567", name: "SITI NURHALIZA", cat: cats.length > 1 ? `${c1}, ${cats[1].name}` : c1 });
  const ks = wb.addWorksheet("Kategori");
  ks.getColumn(1).width = 34;
  ks.addRow(["Kategori undian di event ini (salin persis namanya)"]).font = { bold: true };
  for (const c of cats) ks.addRow([c.name]);
  if (cats.length) {
    // Dropdown pilihan kategori (tetap boleh diketik manual, mis. dua kategori dipisah koma).
    for (let r = 2; r <= 1500; r++) {
      ws.getCell(`C${r}`).dataValidation = { type: "list", allowBlank: true, showErrorMessage: false, formulae: [`Kategori!$A$2:$A$${cats.length + 1}`] };
    }
  }
  const help = wb.addWorksheet("Petunjuk");
  help.getColumn(1).width = 110;
  [
    'Isi sheet "Peserta Undian" mulai baris 2 (hapus 2 baris contoh).',
    "NIK: NIK karyawan (04.xxxx / A1.xx.xxxx) atau NIK KTP 16 digit. Kolom NIK sudah berformat Teks — jangan diubah ke angka.",
    "Nama: opsional. Bila diisi, harus sama dengan nama di Data Karyawan (tanda baca diabaikan) — baris yang namanya beda ditolak agar tidak salah orang.",
    "Kategori Undian: harus sama persis dengan nama kategori yang dibuat di menu Undian Doorprize (lihat sheet Kategori). Lebih dari satu kategori: pisahkan dengan koma.",
    "Karyawan yang belum klaim tiket (mis. panitia) tetap bisa diikutkan — saat impor, admin akan ditanya apakah mereka diikutkan atau dilewati.",
    "Satu orang boleh terdaftar di beberapa kategori, tetapi begitu menang di satu kategori ia otomatis tidak ikut kategori lain.",
  ].forEach((t) => help.addRow([t]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
