// Penerbitan tiket manual oleh admin — untuk peserta tertentu yang tetap perlu tiket walau klaim sudah ditutup.
// Tiket yang dihasilkan sama persis dengan hasil klaim (QR, PDF, email lewat outbox); bedanya admin yang
// mengisi ukuran baju & data pendukung, jadwal/antrean dilewati, dan kuota dinaikkan otomatis bila sudah penuh.
import { randomUUID } from "node:crypto";
import { sql, pgConstraint } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { enqueue } from "../outbox";
import { setRemaining } from "../quota";
import { accountLookup } from "../account";
import { findEmployee, nikIdentityHash, type Employee } from "../employees";
import { categoryAllows } from "../events";
import type { ShirtSize } from "../employee-shared";

export type ManualTarget = {
  user: { id: string; email: string; full_name: string; phone: string | null; nik: string | null; email_verified: boolean; disabled: boolean };
  employee: Pick<Employee, "ident" | "nik" | "nik_ktp" | "name" | "dept" | "category"> | null;
  ticket: { id: string; status: string; category: string } | null;
};

/** Cari akun peserta (email / NIK karyawan / NIK KTP) + data karyawan & tiketnya di event ini. */
export async function findManualTarget(eventId: string, identifier: string): Promise<ManualTarget | null> {
  if (!identifier.trim()) return null;
  const { where } = accountLookup(identifier);
  const [u] = await sql<{ id: string; email: string; full_name: string; phone: string | null; nik: string | null; email_verified_at: Date | null; disabled_at: Date | null }[]>`
    SELECT id, email, full_name, phone, nik, email_verified_at, disabled_at FROM users WHERE ${where} LIMIT 1`;
  if (!u) return null;
  const emp = u.nik ? await findEmployee(u.nik) : null;
  const [t] = await sql<{ id: string; status: string; category: string }[]>`
    SELECT t.id, t.status, c.name AS category FROM tickets t JOIN ticket_categories c ON c.id = t.category_id
    WHERE t.event_id = ${eventId} AND t.user_id = ${u.id} AND t.status IN ('ACTIVE','CHECKED_IN') LIMIT 1`;
  return {
    user: { id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, nik: u.nik, email_verified: !!u.email_verified_at, disabled: !!u.disabled_at },
    employee: emp && { ident: emp.ident, nik: emp.nik, nik_ktp: emp.nik_ktp, name: emp.name, dept: emp.dept, category: emp.category },
    ticket: t ?? null,
  };
}

export async function issueTicketByAdmin(opts: {
  eventId: string;
  categoryId: string;
  userId: string;
  shirtSize: ShirtSize | null;
  phone: string | null;
  reason: string;
  /** null = sistem (tiket terbit otomatis) */
  actorId: string | null;
  ip?: string;
  auto?: boolean;
}) {
  const [u] = await sql<{ id: string; nik: string | null; phone: string | null; disabled_at: Date | null }[]>`
    SELECT id, nik, phone, disabled_at FROM users WHERE id = ${opts.userId}`;
  if (!u) throw new ApiError(404, "NOT_FOUND", "Akun peserta tidak ditemukan.");
  if (u.disabled_at) throw new ApiError(409, "DISABLED", "Akun peserta ini dinonaktifkan. Aktifkan dulu di Akun Peserta.");
  const emp = u.nik ? await findEmployee(u.nik) : null;
  if (!emp) throw new ApiError(409, "NOT_ELIGIBLE", "Akun ini belum tertaut ke data karyawan. Tautkan NIK-nya dulu (Akun Peserta → Koreksi NIK) atau tambahkan di Data Karyawan.");

  const out = await sql
    .begin(async (tx) => {
      const [cat] = await tx<{ id: string; name: string; quota: number; claimed: number; status: string; allowed_employee_categories: string[] }[]>`
        SELECT c.id, c.name, c.quota, c.claimed, e.status, c.allowed_employee_categories
        FROM ticket_categories c JOIN events e ON e.id = c.event_id
        WHERE c.id = ${opts.categoryId} AND c.event_id = ${opts.eventId} FOR UPDATE OF c`;
      if (!cat) throw new ApiError(404, "NOT_FOUND", "Kategori tiket tidak ditemukan di event ini.");
      if (cat.status === "CANCELLED") throw new ApiError(409, "CANCELLED", "Event ini sudah dibatalkan.");
      const [held] = await tx`
        SELECT 1 FROM tickets WHERE event_id = ${opts.eventId} AND user_id = ${u.id} AND status IN ('ACTIVE','CHECKED_IN') LIMIT 1`;
      if (held) throw new ApiError(409, "ALREADY_HAS_TICKET", "Peserta ini sudah memegang tiket aktif di event ini.");
      // Jadwal/antrean/tutup dilewati. Kuota penuh → dinaikkan 1 agar slot tetap tercatat konsisten.
      const [c] = await tx<{ quota: number; claimed: number }[]>`
        UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1
        WHERE id = ${cat.id} RETURNING quota, claimed`;
      if (opts.phone && opts.phone !== u.phone) await tx`UPDATE users SET phone = ${opts.phone} WHERE id = ${u.id}`;
      const [t] = await tx<{ id: string }[]>`
        INSERT INTO tickets (event_id, category_id, user_id, identity_hash, holder_name, id_type, id_last4, nik, dept, shirt_size,
                             status, idempotency_key, issued_by)
        VALUES (${opts.eventId}, ${cat.id}, ${u.id}, ${nikIdentityHash(emp.ident)}, ${emp.name}, 'NIK', ${emp.ident.slice(-4)},
                ${emp.ident}, ${emp.dept}, ${opts.shirtSize}, 'ACTIVE', ${randomUUID()}, ${opts.actorId})
        RETURNING id`;
      await enqueue("TICKET_ISSUED", { ticketId: t.id }, tx);
      const quotaRaised = c.quota !== cat.quota;
      await audit(
        {
          actorId: opts.actorId,
          action: opts.auto ? "ticket.auto_issue" : "ticket.issue_by_admin",
          entity: "ticket",
          entityId: t.id,
          after: {
            user_id: u.id,
            holder: emp.name,
            nik: emp.ident,
            category: cat.name,
            shirt_size: opts.shirtSize,
            reason: opts.reason,
            quota_raised: quotaRaised ? { from: cat.quota, to: c.quota } : null,
            outside_allowed_categories: !categoryAllows(cat.allowed_employee_categories, emp.category),
          },
          ip: opts.ip,
        },
        tx,
      );
      return { ticketId: t.id, quota: c.quota, claimed: c.claimed, quotaRaised, holder: emp.name };
    })
    .catch((e) => {
      const c = pgConstraint(e);
      if (c === "tickets_event_user_uq") throw new ApiError(409, "ALREADY_HAS_TICKET", "Peserta ini sudah memegang tiket aktif di event ini.");
      if (c === "tickets_event_identity_uq") throw new ApiError(409, "IDENTITY_ALREADY_USED", "NIK peserta ini sudah dipakai untuk tiket lain di event ini.");
      throw e;
    });
  await setRemaining(opts.categoryId, out.quota, out.claimed);
  return out;
}

/**
 * Tiket "terbit otomatis" (mis. VIP Pass): untuk akun yang sudah terverifikasi & tertaut ke karyawan, terbitkan
 * tiket di setiap kategori auto_issue yang mengizinkan kategori karyawannya — kecuali sudah punya tiket di event itu.
 * Aman dipanggil berkali-kali (login, verifikasi email, halaman Tiket Saya). Tidak pernah melempar error.
 */
export async function ensureAutoTickets(userId: string): Promise<string[]> {
  try {
    const [u] = await sql<{ nik: string | null; email_verified_at: Date | null; disabled_at: Date | null }[]>`
      SELECT nik, email_verified_at, disabled_at FROM users WHERE id = ${userId}`;
    if (!u?.nik || !u.email_verified_at || u.disabled_at) return [];
    const emp = await findEmployee(u.nik);
    if (!emp) return [];
    const cats = await sql<{ id: string; event_id: string }[]>`
      SELECT c.id, c.event_id FROM ticket_categories c JOIN events e ON e.id = c.event_id
      WHERE c.auto_issue AND ${emp.category} = ANY (c.allowed_employee_categories)
        AND e.status = 'PUBLISHED' AND e.end_at > now()
        AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.event_id = c.event_id AND t.user_id = ${userId} AND t.status IN ('ACTIVE','CHECKED_IN'))
      ORDER BY c.sort_order`;
    const issued: string[] = [];
    const seen = new Set<string>();
    for (const c of cats) {
      if (seen.has(c.event_id)) continue; // 1 tiket per event
      seen.add(c.event_id);
      try {
        const r = await issueTicketByAdmin({ eventId: c.event_id, categoryId: c.id, userId, shirtSize: null, phone: null, reason: "Terbit otomatis (kategori karyawan)", actorId: null, auto: true });
        issued.push(r.ticketId);
      } catch (e) {
        if (!(e instanceof ApiError)) throw e; // sudah punya tiket / NIK dipakai tiket lain → lewati
      }
    }
    return issued;
  } catch (e) {
    console.error("ensureAutoTickets", userId, e);
    return [];
  }
}
