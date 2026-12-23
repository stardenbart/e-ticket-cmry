import { describe, expect, it } from "vitest";
import { followUp, isoWeek, monthMatrix, monthsBetween, periodTable, stdState, summary, type ReportDept, type ReportRow } from "@/lib/bk3n/uauc-report-shared";

const depts: ReportDept[] = [
  { id: 1, label: "MTC", stdPerMonth: 2, headcount: 27 },
  { id: 2, label: "QC", stdPerMonth: 1, headcount: 110 },
];
const r = (date: string, kind: "UA" | "UC", status: ReportRow["status"], deptId: number | null): ReportRow => ({
  date,
  kind: kind === "UA" ? "UNSAFE_ACTION" : "UNSAFE_CONDITION",
  status,
  deptId,
});
const rows: ReportRow[] = [
  r("2026-01-05", "UA", "CLOSED", 1),
  r("2026-01-20", "UC", "CLOSED", 1),
  r("2026-01-21", "UC", "OPEN", 2),
  r("2026-02-02", "UC", "IN_PROGRESS", 1),
  r("2026-02-03", "UC", "CLOSED", null),
];

describe("rekap UAUC per departemen per bulan", () => {
  it("menghitung UA, UC, total per bulan dan baris Jumlah", () => {
    const m = monthMatrix(rows, depts, ["2026-01", "2026-02"]);
    expect(m.depts.map((d) => d.label)).toEqual(["MTC", "QC", "Lainnya"]);
    expect(m.depts[0].cells).toEqual([
      { ua: 1, uc: 1, total: 2 },
      { ua: 0, uc: 1, total: 1 },
    ]);
    expect(m.depts[2].cells[1]).toEqual({ ua: 0, uc: 1, total: 1 });
    expect(m.totals).toEqual([
      { ua: 1, uc: 2, total: 3 },
      { ua: 0, uc: 2, total: 2 },
    ]);
  });
  it("tanpa laporan dari dept tak terpetakan, baris Lainnya tidak muncul", () => {
    expect(monthMatrix(rows.filter((x) => x.deptId), depts, ["2026-01"]).depts.map((d) => d.label)).toEqual(["MTC", "QC"]);
  });
  it("warna standar: total >= STD capai, kurang belum, STD 0 netral", () => {
    expect(stdState(2, 2)).toBe("met");
    expect(stdState(1, 2)).toBe("unmet");
    expect(stdState(5, 0)).toBe("none");
  });
});

describe("follow up & ringkasan", () => {
  it("persentase closed / on progress / open dibulatkan", () => {
    expect(followUp(rows)).toEqual({ total: 5, closed: 3, progress: 1, open: 1, pct: { closed: 60, progress: 20, open: 20 } });
    expect(followUp([]).pct).toEqual({ closed: 0, progress: 0, open: 0 });
  });
  it("ringkasan UA/UC dengan persentase", () => {
    const s = summary(rows);
    expect(s).toMatchObject({ total: 5, ua: 1, uc: 4, pctUa: 20, pctUc: 80 });
  });
  it("tabel periode per departemen: jenis + follow up", () => {
    const t = periodTable(rows, depts);
    expect(t.depts[0]).toMatchObject({ label: "MTC", ua: 1, uc: 2, closed: 2, progress: 1, open: 0, total: 3 });
    expect(t.totals).toMatchObject({ ua: 1, uc: 4, closed: 3, progress: 1, open: 1, total: 5 });
  });
});

describe("kalender laporan", () => {
  it("minggu ISO", () => {
    expect(isoWeek("2026-01-01")).toBe(1);
    expect(isoWeek("2026-12-13")).toBe(50);
    expect(isoWeek("2027-01-01")).toBe(53);
  });
  it("daftar bulan antara dua tanggal", () => {
    expect(monthsBetween("2026-11-15", "2027-02-01")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});
