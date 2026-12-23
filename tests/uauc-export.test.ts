import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import sharp from "sharp";
import { buildUaucWorkbook, type ExportRow } from "@/lib/bk3n/uauc-export";

const row: ExportRow = {
  created_at: new Date("2026-12-13T01:30:00Z"),
  source: "FORM",
  ident: "123",
  reporter_name: "Budi",
  business_unit: "CMD",
  dept: "Maintenance",
  report_dept: "MTC",
  house_name: "EPM",
  phone: "081234567890",
  kind: "UNSAFE_CONDITION",
  description: "Kabel terkelupas",
  location: "Gedung A",
  control_suggestion: null,
  is_improvement: true,
  status: "IN_PROGRESS",
  validity: "VALID",
  carousel_show: false,
  validated_by_name: "Admin",
  before_path: "a.webp",
  after_path: null,
};

describe("ekspor Excel UAUC", () => {
  it("menulis kolom form + foto before tertanam di sel, tanggal WIB", async () => {
    const webp = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c00" } }).webp().toBuffer();
    const buf = await buildUaucWorkbook([row], async (p) => (p === "a.webp" ? webp : null));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Laporan UAUC")!;
    const head = (ws.getRow(1).values as string[]).filter(Boolean);
    expect(head.slice(0, 4)).toEqual(["No", "Tanggal Lapor", "NIK", "Nama Pelapor"]);
    expect(head).toContain("Foto Before");
    const r2 = ws.getRow(2);
    expect(r2.getCell(2).text).toBe("13/12/2026 08:30");
    expect(r2.getCell(head.indexOf("Status") + 1).text).toBe("On Progress");
    expect(r2.getCell(head.indexOf("Jenis Temuan") + 1).text).toBe("UC");
    expect(ws.getImages()).toHaveLength(1);
  });
});
