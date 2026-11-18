// Penerbitan tiket otomatis massal: karyawan yang belum memegang tiket langsung diberi tiket (tanpa klaim manual),
// mengisi sisa slot kategori tiket yang DIPILIH ADMIN, sesuai urutan pilihan. Kuota tidak dinaikkan.
// Kategori pilihan admin bersifat final — termasuk untuk karyawan VIP (tidak di-upgrade otomatis ke VIP Pass).
import { randomUUID } from "node:crypto";
import { sql } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { enqueue } from "../outbox";
import { setRemaining } from "../quota";
import { nikIdentityHash } from "../employees";
import { EMPLOYEE_CATEGORIES, type EmployeeCategory } from "../employee-shared";

export type AutoIssueOptions = {
  eventId: string;
  /** kategori tiket yang dipakai, berurutan (slot kategori pertama diisi dulu) */
  categoryIds: string[];
  /** kategori karyawan yang ikut diterbitkan (CMD / OS / VIP) */
  employeeCategories: EmployeeCategory[];
  /** ikutkan karyawan yang belum punya akun (tiket tertaut & email terkirim saat mereka mendaftar) */
  includeNoAccount: boolean;
};

type Candidate = { ident: string; name: string; dept: string; category: EmployeeCategory; user_id: string | null };

/** Karyawan tanpa tiket aktif di event (diurutkan: yang sudah punya akun dulu, lalu nama). */
async function candidates(o: AutoIssueOptions): Promise<Candidate[]> {
  const cats = o.employeeCategories.filter((c) => EMPLOYEE_CATEGORIES.includes(c));
  if (!cats.length) return [];
  return sql<Candidate[]>`
    SELECT e.ident, e.name, e.dept, e.category,
           CASE WHEN u.email_verified_at IS NOT NULL AND u.disabled_at IS NULL THEN u.id END AS user_id
    FROM employees e
    LEFT JOIN users u ON u.nik = e.ident
    WHERE e.category IN ${sql(cats)}
      AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.event_id = ${o.eventId} AND t.nik = e.ident AND t.status IN ('ACTIVE','CHECKED_IN'))
      AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.event_id = ${o.eventId} AND u.id IS NOT NULL AND t.user_id = u.id AND t.status IN ('ACTIVE','CHECKED_IN'))
      ${o.includeNoAccount ? sql`` : sql`AND u.id IS NOT NULL AND u.email_verified_at IS NOT NULL AND u.disabled_at IS NULL`}
    ORDER BY (CASE WHEN u.email_verified_at IS NOT NULL AND u.disabled_at IS NULL THEN 0 ELSE 1 END), e.name`;
}

/** Ringkasan untuk modal admin: karyawan belum bertiket per kategori karyawan + sisa slot tiap kategori tiket. */
export async function autoIssueSummary(eventId: string) {
  const people = await sql<{ category: EmployeeCategory; with_account: number; without_account: number }[]>`
    SELECT e.category,
           count(*) FILTER (WHERE u.email_verified_at IS NOT NULL AND u.disabled_at IS NULL)::int AS with_account,
           count(*) FILTER (WHERE NOT (u.email_verified_at IS NOT NULL AND u.disabled_at IS NULL) OR u.id IS NULL)::int AS without_account
    FROM employees e LEFT JOIN users u ON u.nik = e.ident
    WHERE NOT EXISTS (SELECT 1 FROM tickets t WHERE t.event_id = ${eventId} AND t.nik = e.ident AND t.status IN ('ACTIVE','CHECKED_IN'))
      AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.event_id = ${eventId} AND u.id IS NOT NULL AND t.user_id = u.id AND t.status IN ('ACTIVE','CHECKED_IN'))
    GROUP BY e.category ORDER BY e.category`;
  const categories = await sql<{ id: string; name: string; quota: number; claimed: number; remaining: number; auto_issue: boolean; allowed_employee_categories: string[] }[]>`
    SELECT id, name, quota, claimed, quota - claimed AS remaining, auto_issue, allowed_employee_categories
    FROM ticket_categories WHERE event_id = ${eventId} ORDER BY sort_order, name`;
  return { people, categories };
}

/** Rencana pembagian (tanpa menyimpan): siapa mendapat kategori apa, dan berapa yang tidak kebagian slot. */
export async function planAutoIssue(o: AutoIssueOptions) {
  if (!o.categoryIds.length) throw new ApiError(400, "NO_CATEGORY", "Pilih minimal satu kategori tiket.");
  const cats = await sql<{ id: string; name: string; quota: number; claimed: number }[]>`
    SELECT id, name, quota, claimed FROM ticket_categories WHERE event_id = ${o.eventId} AND id IN ${sql(o.categoryIds)}`;
  if (cats.length !== new Set(o.categoryIds).size) throw new ApiError(400, "BAD_CATEGORY", "Kategori tiket tidak valid untuk event ini.");
  const ordered = o.categoryIds.map((id) => cats.find((c) => c.id === id)!);
  const people = await candidates(o);
  let i = 0;
  const allocation = ordered.map((c) => {
    const take = Math.max(0, Math.min(c.quota - c.claimed, people.length - i));
    const who = people.slice(i, i + take);
    i += take;
    return { categoryId: c.id, name: c.name, remaining: c.quota - c.claimed, assigned: who };
  });
  return { allocation, unassigned: people.slice(i), total: people.length };
}

/** Terbitkan sesuai rencana. Diserialkan per event; slot dihitung ulang di dalam transaksi (FOR UPDATE). */
export async function runAutoIssue(o: AutoIssueOptions, actorId: string, ip?: string) {
  const result = await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${"auto-issue:" + o.eventId}))`;
    const people = await candidates(o);
    let i = 0;
    const perCategory: { categoryId: string; name: string; issued: number; emailed: number }[] = [];
    for (const categoryId of o.categoryIds) {
      const [c] = await tx<{ id: string; name: string; quota: number; claimed: number }[]>`
        SELECT id, name, quota, claimed FROM ticket_categories WHERE id = ${categoryId} AND event_id = ${o.eventId} FOR UPDATE`;
      if (!c) throw new ApiError(400, "BAD_CATEGORY", "Kategori tiket tidak valid untuk event ini.");
      const who = people.slice(i, i + Math.max(0, c.quota - c.claimed));
      i += who.length;
      let emailed = 0;
      for (const p of who) {
        const [t] = await tx<{ id: string }[]>`
          INSERT INTO tickets (event_id, category_id, user_id, identity_hash, holder_name, id_type, id_last4, nik, dept, shirt_size,
                               status, idempotency_key, issued_by, category_locked)
          VALUES (${o.eventId}, ${c.id}, ${p.user_id}, ${nikIdentityHash(p.ident)}, ${p.name}, 'NIK', ${p.ident.slice(-4)}, ${p.ident}, ${p.dept}, NULL,
                  'ACTIVE', ${randomUUID()}, ${actorId}, true)
          RETURNING id`;
        if (p.user_id) {
          await enqueue("TICKET_ISSUED", { ticketId: t.id, auto: true }, tx);
          emailed++;
        }
      }
      if (who.length) await tx`UPDATE ticket_categories SET claimed = claimed + ${who.length}, version = version + 1 WHERE id = ${c.id}`;
      perCategory.push({ categoryId: c.id, name: c.name, issued: who.length, emailed });
    }
    const out = { perCategory, issued: i, unassigned: people.length - i };
    await audit({ actorId, action: "ticket.auto_issue_bulk", entity: "event", entityId: o.eventId, after: { ...o, ...out }, ip }, tx);
    return out;
  });
  for (const pc of result.perCategory) {
    const [c] = await sql<{ quota: number; claimed: number }[]>`SELECT quota, claimed FROM ticket_categories WHERE id = ${pc.categoryId}`;
    if (c) await setRemaining(pc.categoryId, c.quota, c.claimed);
  }
  return result;
}
