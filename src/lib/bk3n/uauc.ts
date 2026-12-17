// Daily UAUC: laporan Unsafe Action / Unsafe Condition dari karyawan.
import { z } from "zod";
import { sql } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { validatePhone } from "../employee-shared";
import { houseOfEmployee, type House } from "./houses";
import { awardPoints, submitPointsFor } from "./points";

export const UAUC_KINDS = ["UNSAFE_ACTION", "UNSAFE_CONDITION"] as const;
export type UaucKind = (typeof UAUC_KINDS)[number];

export const uaucInputSchema = z.object({
  kind: z.enum(UAUC_KINDS, { message: "Pilih jenis temuan." }),
  description: z.string().trim().min(20, "Deskripsi minimal 20 karakter.").max(1000, "Deskripsi maksimal 1.000 karakter."),
  location: z.string().trim().min(3, "Lokasi minimal 3 karakter.").max(200, "Lokasi maksimal 200 karakter."),
  controlSuggestion: z.string().trim().max(1000, "Usulan pengendalian maksimal 1.000 karakter.").optional(),
  isImprovement: z.boolean().optional(),
  phone: z.string().trim().max(20).optional(),
  /** hanya dipakai karyawan VIP (kategori karyawannya bukan CMD/OS) */
  businessUnit: z.enum(["CMD", "OS"]).optional(),
});
export type UaucInput = z.infer<typeof uaucInputSchema>;

/** Terbuka hanya di dalam periode yang diatur admin; periode kosong = tertutup. */
export function isUaucOpen(s: { startAt: Date | null; endAt: Date | null }, now = Date.now()): boolean {
  if (!s.startAt && !s.endAt) return false;
  if (s.startAt && now < s.startAt.getTime()) return false;
  if (s.endAt && now >= s.endAt.getTime()) return false;
  return true;
}

export async function uaucSettings(): Promise<{ startAt: Date | null; endAt: Date | null }> {
  const [r] = await sql<{ uauc_start_at: Date | null; uauc_end_at: Date | null }[]>`SELECT uauc_start_at, uauc_end_at FROM bk3n_settings WHERE id = 1`;
  return { startAt: r?.uauc_start_at ?? null, endAt: r?.uauc_end_at ?? null };
}

export type ReporterProfile = {
  name: string;
  businessUnit: "CMD" | "OS" | null;
  isVip: boolean;
  dept: string;
  house: House | null;
  phone: string | null;
  ident: string | null;
  reportedToday: boolean;
};

const todayWib = sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`;

export async function reporterProfile(userId: string): Promise<ReporterProfile> {
  const [r] = await sql<{ full_name: string; phone: string | null; ident: string | null; emp_name: string | null; category: string | null; dept: string | null; reported_today: boolean }[]>`
    SELECT u.full_name, u.phone, e.ident, e.name AS emp_name, e.category, e.dept,
      EXISTS (SELECT 1 FROM uauc_reports r WHERE r.user_id = u.id AND (r.created_at AT TIME ZONE 'Asia/Jakarta')::date = ${todayWib}) AS reported_today
    FROM users u LEFT JOIN employees e ON e.ident = u.nik
    WHERE u.id = ${userId}`;
  if (!r) throw new ApiError(404, "NOT_FOUND", "Akun tidak ditemukan.");
  return {
    name: r.emp_name ?? r.full_name,
    businessUnit: r.category === "CMD" || r.category === "OS" ? r.category : null,
    isVip: r.category === "VIP",
    dept: r.dept ?? "",
    house: r.ident ? await houseOfEmployee(r.ident) : null,
    phone: r.phone,
    ident: r.ident,
    reportedToday: r.reported_today,
  };
}

/** Simpan laporan + foto + poin kirim dalam satu transaksi. `photos` = path hasil saveUaucPhoto. */
export async function createUaucReport(
  userId: string,
  input: UaucInput,
  photos: { before?: string; after?: string },
  ip?: string,
): Promise<{ id: string; points: number; house: House | null }> {
  const p = await reporterProfile(userId);
  if (!p.ident) throw new ApiError(409, "NO_EMPLOYEE", "Akun Anda belum tertaut ke data karyawan. Hubungi admin.");
  let phone = p.phone;
  if (input.phone) {
    const v = validatePhone(input.phone);
    if (!v.ok) throw new ApiError(400, "BAD_PHONE", v.message);
    phone = v.phone;
  }
  if (!phone) throw new ApiError(400, "PHONE_REQUIRED", "Isi nomor WhatsApp terlebih dahulu.");
  const businessUnit = p.businessUnit ?? input.businessUnit ?? null;
  if (!businessUnit) throw new ApiError(400, "BU_REQUIRED", "Pilih unit bisnis (CMD / OS).");

  return sql.begin(async (tx) => {
    // Serialkan per akun agar hitungan "laporan hari ini" untuk batas poin tidak balapan.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${"uauc:" + userId}))`;
    if (phone !== p.phone) await tx`UPDATE users SET phone = ${phone} WHERE id = ${userId}`;
    const [{ n }] = await tx<{ n: number }[]>`
      SELECT count(*)::int AS n FROM uauc_reports
      WHERE user_id = ${userId} AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = ${todayWib}`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO uauc_reports (user_id, ident, reporter_name, business_unit, dept, house_id, phone, kind, description, location, control_suggestion, is_improvement)
      VALUES (${userId}, ${p.ident}, ${p.name}, ${businessUnit}, ${p.dept}, ${p.house?.id ?? null}, ${phone}, ${input.kind}, ${input.description},
              ${input.location}, ${input.controlSuggestion || null}, ${input.isImprovement ?? null})
      RETURNING id`;
    for (const phase of ["before", "after"] as const) {
      const path = photos[phase];
      if (path) await tx`INSERT INTO uauc_photos (report_id, phase, path) VALUES (${row.id}, ${phase}, ${path})`;
    }
    const points = submitPointsFor(n);
    if (points > 0)
      await awardPoints(tx, { userId, ident: p.ident, houseId: p.house?.id ?? null, segment: "UAUC", source: "UAUC_SUBMIT", refId: row.id, points });
    await audit({ actorId: userId, action: "uauc.create", entity: "uauc_report", entityId: row.id, after: { kind: input.kind, house: p.house?.id ?? null, points }, ip }, tx);
    return { id: row.id, points, house: p.house };
  });
}

export type MyReport = {
  id: string;
  kind: UaucKind;
  description: string;
  location: string;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  validity: "PENDING" | "VALID" | "INVALID";
  created_at: Date;
  before_id: string | null;
  after_id: string | null;
  points: number;
};

export async function listMyReports(userId: string, page: number): Promise<{ rows: MyReport[]; total: number; pageSize: number }> {
  const pageSize = 20;
  const rows = await sql<MyReport[]>`
    SELECT r.id, r.kind, r.description, r.location, r.status, r.validity, r.created_at,
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'before') AS before_id,
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'after') AS after_id,
      COALESCE((SELECT sum(points)::int FROM points_ledger l WHERE l.ref_id = r.id), 0) AS points
    FROM uauc_reports r WHERE r.user_id = ${userId}
    ORDER BY r.created_at DESC LIMIT ${pageSize} OFFSET ${(Math.max(1, page) - 1) * pageSize}`;
  const [{ total }] = await sql<{ total: number }[]>`SELECT count(*)::int AS total FROM uauc_reports WHERE user_id = ${userId}`;
  return { rows, total, pageSize };
}
