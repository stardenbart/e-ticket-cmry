// Data laporan UAUC (rekap HSE) + pengaturan departemen laporan.
import { z } from "zod";
import { sql } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import type { ReportDept, ReportRow } from "./uauc-report-shared";

export async function loadReportDepts(): Promise<ReportDept[]> {
  return sql<ReportDept[]>`
    SELECT id, label, std_per_month AS "stdPerMonth", headcount FROM uauc_report_depts ORDER BY sort_order, id`;
}

/** Departemen laporan sebuah laporan: pilihan saat impor, kalau tidak dari pemetaan dept Data Karyawan. */
export const REPORT_DEPT = sql`COALESCE(r.report_dept_id, (SELECT report_dept_id FROM uauc_dept_map m WHERE m.dept = r.dept))`;

/** Laporan dengan tanggal lapor (WIB) di antara from..to inklusif. */
export async function loadReportRows(from: string, to: string): Promise<ReportRow[]> {
  return sql<ReportRow[]>`
    SELECT to_char(r.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date, r.kind, r.status, ${REPORT_DEPT} AS "deptId"
    FROM uauc_reports r
    WHERE (r.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN ${from}::date AND ${to}::date`;
}

export type DeptSettings = {
  depts: ReportDept[];
  /** semua departemen Data Karyawan + yang pernah melapor, dengan pemetaannya (null = Lainnya) */
  map: { dept: string; deptId: number | null; employees: number }[];
};

export async function deptSettings(): Promise<DeptSettings> {
  const depts = await loadReportDepts();
  const map = await sql<DeptSettings["map"]>`
    WITH d AS (
      SELECT dept, count(*)::int AS n FROM employees WHERE dept <> '' GROUP BY dept
      UNION ALL SELECT DISTINCT dept, 0 FROM uauc_reports WHERE dept <> ''
    )
    SELECT d.dept, m.report_dept_id AS "deptId", max(d.n)::int AS employees
    FROM d LEFT JOIN uauc_dept_map m ON m.dept = d.dept
    GROUP BY d.dept, m.report_dept_id ORDER BY max(d.n) DESC, d.dept`;
  return { depts, map };
}

const deptInput = z.object({
  id: z.number().int().positive().optional(),
  label: z.string().trim().min(1, "Nama departemen wajib diisi.").max(60),
  stdPerMonth: z.number().int().min(0).max(100000),
  headcount: z.number().int().min(0).max(1000000),
});
export const deptSettingsSchema = z.object({
  depts: z.array(deptInput).max(100),
  /** dept Data Karyawan → label departemen laporan (null = Lainnya) */
  map: z
    .array(z.object({ dept: z.string().trim().min(1).max(120), label: z.string().trim().max(60).nullable() }))
    .max(500)
    .refine((m) => new Set(m.map((x) => x.dept)).size === m.length, "Departemen Data Karyawan tercantum dua kali."),
});
export type DeptSettingsInput = z.infer<typeof deptSettingsSchema>;

export async function saveDeptSettings(input: DeptSettingsInput, actorId: string, ip?: string): Promise<DeptSettings> {
  const labels = input.depts.map((d) => d.label.toLowerCase());
  const dup = labels.find((l, i) => labels.indexOf(l) !== i);
  if (dup) throw new ApiError(400, "DUPLICATE", `Departemen "${dup}" tercantum dua kali.`);
  await sql.begin(async (tx) => {
    const before = await tx`SELECT id, label, std_per_month, headcount FROM uauc_report_depts ORDER BY sort_order FOR UPDATE`;
    const keep = input.depts.flatMap((d) => (d.id ? [d.id] : []));
    await tx`DELETE FROM uauc_report_depts WHERE ${keep.length ? tx`id <> ALL(${keep}::int[])` : tx`true`}`;
    // Label sementara dulu: menukar / memakai ulang label tidak bentrok dengan indeks unik di tengah loop.
    if (keep.length) await tx`UPDATE uauc_report_depts SET label = '#' || id WHERE id = ANY(${keep}::int[])`;
    const ids = new Map<string, number>();
    for (const [i, d] of input.depts.entries()) {
      const [row] = d.id
        ? await tx<{ id: number }[]>`UPDATE uauc_report_depts SET label = ${d.label}, std_per_month = ${d.stdPerMonth}, headcount = ${d.headcount}, sort_order = ${i + 1} WHERE id = ${d.id} RETURNING id`
        : await tx<{ id: number }[]>`INSERT INTO uauc_report_depts (label, std_per_month, headcount, sort_order) VALUES (${d.label}, ${d.stdPerMonth}, ${d.headcount}, ${i + 1}) RETURNING id`;
      if (!row) throw new ApiError(409, "STALE", "Daftar departemen berubah di tempat lain. Muat ulang halaman.");
      ids.set(d.label.toLowerCase(), row.id);
    }
    await tx`DELETE FROM uauc_dept_map`;
    for (const m of input.map) {
      if (!m.label) continue;
      const id = ids.get(m.label.toLowerCase());
      if (!id) throw new ApiError(400, "BAD_MAP", `Departemen laporan "${m.label}" tidak ada di daftar.`);
      await tx`INSERT INTO uauc_dept_map (dept, report_dept_id) VALUES (${m.dept}, ${id})`;
    }
    await audit({ actorId, action: "uauc.report_depts", entity: "uauc_report_depts", entityId: "all", before, after: input, ip }, tx);
  });
  return deptSettings();
}
