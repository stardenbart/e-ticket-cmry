// Validasi Daily UAUC oleh PIC HSE (admin event): status tindak lanjut, validitas + poin valid, tayang di carousel.
import { z } from "zod";
import { sql } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { awardPoints, revokePoints, UAUC_VALID_BONUS, wibDate } from "./points";

type Validity = "PENDING" | "VALID" | "INVALID";

/** Tayang di carousel: dari hari validasi sampai H+7 (tanggal WIB, YYYY-MM-DD). */
export function carouselDefaults(today: string): { from: string; until: string } {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return { from: today, until: d.toISOString().slice(0, 10) };
}

/** Poin valid diberikan saat laporan menjadi VALID, dicabut saat keluar dari VALID. */
export function bonusDelta(prev: Validity, next: Validity): "award" | "revoke" | null {
  if (prev === next) return null;
  if (next === "VALID") return "award";
  if (prev === "VALID") return "revoke";
  return null;
}

const PAGE_SIZE = 20;

export type UaucAdminRow = {
  id: string;
  kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION";
  description: string;
  location: string;
  control_suggestion: string | null;
  is_improvement: boolean | null;
  reporter_name: string;
  business_unit: string | null;
  dept: string;
  phone: string | null;
  house_id: string | null;
  house_name: string | null;
  house_crest: string | null;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  validity: Validity;
  carousel_show: boolean;
  carousel_from: string | null;
  carousel_until: string | null;
  validated_by_name: string | null;
  validated_at: Date | null;
  created_at: Date;
  source: "FORM" | "IMPORT";
  before_id: string | null;
  after_id: string | null;
};

export const uaucFilterSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  status: z.enum(["OPEN", "IN_PROGRESS", "CLOSED"]).optional(),
  validity: z.enum(["PENDING", "VALID", "INVALID"]).optional(),
  kind: z.enum(["UNSAFE_ACTION", "UNSAFE_CONDITION"]).optional(),
  dept: z.string().trim().max(120).optional(),
  q: z.string().trim().max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  source: z.enum(["FORM", "IMPORT"]).optional(),
});
export type UaucFilter = z.infer<typeof uaucFilterSchema>;

/** Departemen yang pernah melapor, untuk filter admin (umum untuk event apa pun, bukan House). */
export async function listUaucDepts(): Promise<string[]> {
  const rows = await sql<{ dept: string }[]>`SELECT DISTINCT dept FROM uauc_reports WHERE dept <> '' ORDER BY dept`;
  return rows.map((r) => r.dept);
}

const SELECT = sql`
  SELECT r.id, r.kind, r.description, r.location, r.control_suggestion, r.is_improvement, r.reporter_name, r.business_unit, r.dept, r.phone,
    r.house_id, h.name AS house_name, h.crest AS house_crest, r.status, r.validity, r.carousel_show,
    to_char(r.carousel_from, 'YYYY-MM-DD') AS carousel_from, to_char(r.carousel_until, 'YYYY-MM-DD') AS carousel_until,
    v.full_name AS validated_by_name, r.validated_at, r.created_at, r.source,
    (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'before') AS before_id,
    (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'after') AS after_id
  FROM uauc_reports r
  LEFT JOIN houses h ON h.id = r.house_id
  LEFT JOIN users v ON v.id = r.validated_by`;

/** WHERE untuk filter admin (daftar validasi & ekspor Excel); alias tabel laporan = r. */
export function uaucWhere(f: Omit<UaucFilter, "page">) {
  const q = f.q ? `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return sql`WHERE true
    ${f.status ? sql`AND r.status = ${f.status}` : sql``}
    ${f.validity ? sql`AND r.validity = ${f.validity}` : sql``}
    ${f.kind ? sql`AND r.kind = ${f.kind}` : sql``}
    ${f.dept ? sql`AND r.dept = ${f.dept}` : sql``}
    ${q ? sql`AND (r.description ILIKE ${q} OR r.location ILIKE ${q} OR r.reporter_name ILIKE ${q} OR r.dept ILIKE ${q})` : sql``}
    ${f.from ? sql`AND (r.created_at AT TIME ZONE 'Asia/Jakarta')::date >= ${f.from}::date` : sql``}
    ${f.to ? sql`AND (r.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${f.to}::date` : sql``}
    ${f.source ? sql`AND r.source = ${f.source}` : sql``}`;
}

export async function listUaucAdmin(f: UaucFilter): Promise<{ rows: UaucAdminRow[]; total: number; pageSize: number }> {
  const where = uaucWhere(f);
  const rows = await sql<UaucAdminRow[]>`${SELECT} ${where} ORDER BY r.created_at DESC LIMIT ${PAGE_SIZE} OFFSET ${(f.page - 1) * PAGE_SIZE}`;
  const [{ total }] = await sql<{ total: number }[]>`SELECT count(*)::int AS total FROM uauc_reports r ${where}`;
  return { rows, total, pageSize: PAGE_SIZE };
}

export async function getUaucAdmin(id: string): Promise<UaucAdminRow | null> {
  const [r] = await sql<UaucAdminRow[]>`${SELECT} WHERE r.id = ${id}`;
  return r ?? null;
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid.");
export const uaucPatchSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "CLOSED"]).optional(),
  validity: z.enum(["PENDING", "VALID", "INVALID"]).optional(),
  carouselShow: z.boolean().optional(),
  carouselFrom: date.optional(),
  carouselUntil: date.optional(),
});
export type UaucPatch = z.infer<typeof uaucPatchSchema>;

export async function updateUaucReport(id: string, patch: UaucPatch, actorId: string, ip?: string): Promise<UaucAdminRow> {
  await sql.begin(async (tx) => {
    const [cur] = await tx<
      { user_id: string | null; source: "FORM" | "IMPORT"; ident: string | null; house_id: string | null; status: string; validity: Validity; carousel_show: boolean; carousel_from: string | null; carousel_until: string | null }[]
    >`
      SELECT user_id, source, ident, house_id, status, validity, carousel_show,
        to_char(carousel_from, 'YYYY-MM-DD') AS carousel_from, to_char(carousel_until, 'YYYY-MM-DD') AS carousel_until
      FROM uauc_reports WHERE id = ${id} FOR UPDATE`;
    if (!cur) throw new ApiError(404, "NOT_FOUND", "Laporan tidak ditemukan.");

    const status = patch.status ?? cur.status;
    const validity = patch.validity ?? cur.validity;
    const show = patch.carouselShow ?? cur.carousel_show;
    let from = patch.carouselFrom ?? cur.carousel_from;
    let until = patch.carouselUntil ?? cur.carousel_until;
    if (show && (!from || !until)) {
      const d = carouselDefaults(from ?? wibDate(new Date()));
      from = d.from;
      until = until ?? d.until;
    }
    if (from && until && until < from) throw new ApiError(400, "BAD_RANGE", "Tanggal selesai tayang tidak boleh sebelum tanggal mulai.");

    const validityChanged = validity !== cur.validity;
    await tx`
      UPDATE uauc_reports SET status = ${status}, validity = ${validity}, carousel_show = ${show},
        carousel_from = ${from}::date, carousel_until = ${until}::date
        ${validityChanged ? tx`, validated_by = ${actorId}, validated_at = now()` : tx``}
      WHERE id = ${id}`;
    // Data impor tidak pernah memberi poin.
    const delta = cur.source === "FORM" && cur.user_id ? bonusDelta(cur.validity, validity) : null;
    if (delta === "award" && cur.user_id)
      await awardPoints(tx, { userId: cur.user_id, ident: cur.ident, houseId: cur.house_id, segment: "UAUC", source: "UAUC_VALID", refId: id, points: UAUC_VALID_BONUS });
    if (delta === "revoke") await revokePoints(tx, "UAUC_VALID", id);
    await audit(
      {
        actorId,
        action: "uauc.update",
        entity: "uauc_report",
        entityId: id,
        before: { status: cur.status, validity: cur.validity, carousel_show: cur.carousel_show, carousel_from: cur.carousel_from, carousel_until: cur.carousel_until },
        after: { status, validity, carousel_show: show, carousel_from: from, carousel_until: until, bonus: delta },
        ip,
      },
      tx,
    );
  });
  return (await getUaucAdmin(id))!;
}

export type CarouselItem = {
  id: string;
  kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION";
  description: string;
  location: string;
  houseName: string | null;
  houseCrest: string | null;
  reporterName: string;
  beforeUrl: string | null;
  afterUrl: string | null;
  createdAt: Date;
};

/** Laporan yang sedang tayang (hari ini WIB di antara tanggal mulai & selesai). */
export async function carouselItems(): Promise<CarouselItem[]> {
  const rows = await sql<(Omit<CarouselItem, "beforeUrl" | "afterUrl"> & { before_id: string | null; after_id: string | null })[]>`
    SELECT r.id, r.kind, r.description, r.location, h.name AS "houseName", h.crest AS "houseCrest", r.reporter_name AS "reporterName", r.created_at AS "createdAt",
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'before') AS before_id,
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'after') AS after_id
    FROM uauc_reports r LEFT JOIN houses h ON h.id = r.house_id
    WHERE r.carousel_show AND (now() AT TIME ZONE 'Asia/Jakarta')::date BETWEEN r.carousel_from AND r.carousel_until
    ORDER BY r.carousel_from DESC, r.created_at DESC
    LIMIT 50`;
  return rows.map(({ before_id, after_id, ...r }) => ({
    ...r,
    beforeUrl: before_id ? `/api/uauc/photos/${before_id}` : null,
    afterUrl: after_id ? `/api/uauc/photos/${after_id}` : null,
  }));
}

export async function setUaucPeriod(startAt: Date | null, endAt: Date | null, actorId: string, ip?: string) {
  if (startAt && endAt && endAt <= startAt) throw new ApiError(400, "BAD_RANGE", "Waktu tutup harus setelah waktu buka.");
  await sql.begin(async (tx) => {
    const [before] = await tx`SELECT uauc_start_at, uauc_end_at FROM bk3n_settings WHERE id = 1 FOR UPDATE`;
    await tx`UPDATE bk3n_settings SET uauc_start_at = ${startAt}, uauc_end_at = ${endAt} WHERE id = 1`;
    await audit({ actorId, action: "bk3n.uauc_period", entity: "bk3n_settings", entityId: "1", before, after: { uauc_start_at: startAt, uauc_end_at: endAt }, ip }, tx);
  });
}
