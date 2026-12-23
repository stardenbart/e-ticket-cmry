import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseUaucImport, photoKey } from "@/lib/bk3n/uauc-import";

const depts = [
  { id: 1, label: "MTC" },
  { id: 7, label: "PRD CMD 1" },
];

async function xlsx(rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data");
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const HEAD = ["Tanggal Lapor", "NIK", "Nama Pelapor", "Unit Bisnis", "Departemen", "No. WhatsApp", "Jenis Temuan", "Deskripsi", "Lokasi", "Usulan Pengendalian", "Improvement", "Status", "Foto Before", "Foto After"];

describe("impor UAUC dari Excel", () => {
  it("membaca baris lengkap: tanggal Excel, jenis, status, dept laporan, nama foto", async () => {
    const buf = await xlsx([HEAD, [new Date(Date.UTC(2026, 11, 13, 8, 30)), "12345", "Budi", "CMD", "MTC", "0812 3456 7890", "UC", "Kabel terkelupas di panel", "Gedung A", "Ganti kabel", "Ya", "On Progress", "IMG_01.JPG", "fotos/img_02.jpg"]]);
    const p = await parseUaucImport(buf, "data.xlsx", depts);
    expect(p.errors).toEqual([]);
    expect(p.rows).toEqual([
      expect.objectContaining({
        row: 2,
        reportedAt: "2026-12-13 08:30",
        ident: "12345",
        name: "Budi",
        businessUnit: "CMD",
        dept: "MTC",
        reportDeptId: 1,
        kind: "UNSAFE_CONDITION",
        description: "Kabel terkelupas di panel",
        location: "Gedung A",
        controlSuggestion: "Ganti kabel",
        isImprovement: true,
        status: "IN_PROGRESS",
        validity: "PENDING",
        before: "img_01.jpg",
        after: "img_02.jpg",
      }),
    ]);
  });

  it("tanggal teks D/M/Y dan ISO, tanpa jam → 12:00 WIB", async () => {
    const buf = await xlsx([
      ["Tanggal", "Nama", "Jenis", "Deskripsi", "Lokasi"],
      ["13/12/2026", "A", "Unsafe Action", "x", "y"],
      ["2026-01-05 07:15", "B", "unsafe condition", "x2", "y"],
      ["31/02/2026", "C", "UA", "x3", "y"],
    ]);
    const p = await parseUaucImport(buf, "d.xlsx", depts);
    expect(p.rows.map((r) => [r.reportedAt, r.kind])).toEqual([
      ["2026-12-13 12:00", "UNSAFE_ACTION"],
      ["2026-01-05 07:15", "UNSAFE_CONDITION"],
    ]);
    expect(p.errors).toEqual([{ row: 4, messages: ["Tanggal lapor tidak valid."] }]);
  });

  it("kolom wajib kosong & jenis tak dikenal jadi error per baris", async () => {
    const buf = await xlsx([HEAD, [new Date(Date.UTC(2026, 0, 2)), "", "", "", "", "", "Bahaya", "", "", "", "", "Selesai", "", ""]]);
    const p = await parseUaucImport(buf, "d.xlsx", depts);
    expect(p.rows).toEqual([]);
    expect(p.errors[0].messages).toEqual(["Nama pelapor wajib diisi.", "Jenis temuan harus UA atau UC.", "Deskripsi wajib diisi.", "Lokasi wajib diisi."]);
  });

  it("baris duplikat di file yang sama ditolak; dept Data Karyawan disimpan apa adanya", async () => {
    const r = ["2026-03-01 09:00", "Ani", "UA", "Tidak pakai APD", "Line 2", "Production 1"];
    const buf = await xlsx([["Tanggal", "Nama", "Jenis", "Deskripsi", "Lokasi", "Dept"], r, r]);
    const p = await parseUaucImport(buf, "d.xlsx", depts);
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ dept: "Production 1", reportDeptId: null, status: "OPEN" });
    expect(p.errors).toEqual([{ row: 3, messages: ["Duplikat baris 2 (tanggal, pelapor, deskripsi sama)."] }]);
  });

  it("jenis temuan format Google Form (teks dalam kurung) dikenali", async () => {
    const buf = await xlsx([
      ["Tanggal", "Nama", "Jenis Temuan", "Deskripsi", "Lokasi"],
      ["2026-01-03 14:38", "A", "Unsafe Condition (Kondisi Tidak Aman)", "x", "y"],
      ["2026-01-04 09:00", "B", "Unsafe Action (Tindakan Tidak Aman)", "z", "y"],
    ]);
    const p = await parseUaucImport(buf, "d.xlsx", depts);
    expect(p.errors).toEqual([]);
    expect(p.rows.map((r) => r.kind)).toEqual(["UNSAFE_CONDITION", "UNSAFE_ACTION"]);
  });

  it("tanggal Excel tepat 00:00 tetap 00:00 (impor ulang ekspor tidak menggandakan)", async () => {
    const buf = await xlsx([["Tanggal", "Nama", "Jenis", "Deskripsi", "Lokasi"], [new Date(Date.UTC(2026, 4, 2, 0, 0)), "A", "UA", "x", "y"]]);
    expect((await parseUaucImport(buf, "d.xlsx", depts)).rows[0].reportedAt).toBe("2026-05-02 00:00");
  });

  it("tanpa header yang dikenali → pesan jelas", async () => {
    await expect(parseUaucImport(await xlsx([["a", "b"]]), "d.xlsx", depts)).rejects.toThrow(/Tanggal/);
  });

  it("nama foto dicocokkan tanpa folder & huruf besar", () => {
    expect(photoKey("ZIP/Sub/IMG_01.JPG")).toBe("img_01.jpg");
    expect(photoKey("  ")).toBeNull();
  });
});
