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
import { findEmployee, findEmployeeByIdentity, nikIdentityHash, type Employee } from "../employees";
import { categoryAllows } from "../events";
import type { ShirtSize } from "../employee-shared";

export type ManualTarget = {
  /** null = karyawan belum mendaftar akun (lihat `employee`) — tiket tetap bisa diterbitkan, tertaut otomatis saat ia daftar. */
  user: { id: string; email: string; full_name: string; phone: string | null; nik: string | null; email_verified: boolean; disabled: boolean } | null;
  employee: Pick<Employee, "ident" | "nik" | "nik_ktp" | "name" | "dept" | "category"> | null;
  ticket: { id: string; status: string; category: string } | null;
};

/**
 * Cari peserta untuk diterbitkan tiket: akun (email / NIK karyawan / NIK KTP) bila sudah ada, atau
 * langsung data karyawannya (dicari dari NIK karyawan / NIK KTP yang sama) bila belum pernah mendaftar.
 */
export async function findManualTarget(eventId: string, identifier: string): Promise<ManualTarget | null> {
  if (!identifier.trim()) return null;
  const { where } = accountLookup(identifier);
  const [u] = await sql<{ id: string; email: string; full_name: string; phone: string | null; nik: string | null; email_verified_at: Date | null; disabled_at: Date | null }[]>`
    SELECT id, email, full_name, phone, nik, email_verified_at, disabled_at FROM users WHERE ${where} LIMIT 1`;
  if (u) {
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
  // Belum ada akun — coba cari langsung di data karyawan (NIK karyawan / NIK KTP).
  const emp = await findEmployeeByIdentity(identifier);
  if (!emp) return null;
  const [t] = await sql<{ id: string; status: string; category: string }[]>`
    SELECT t.id, t.status, c.name AS category FROM tickets t JOIN ticket_categories c ON c.id = t.category_id
    WHERE t.event_id = ${eventId} AND t.nik = ${emp.ident} AND t.status IN ('ACTIVE','CHECKED_IN') LIMIT 1`;
  return {
    user: null,
    employee: { ident: emp.ident, nik: emp.nik, nik_ktp: emp.nik_ktp, name: emp.name, dept: emp.dept, category: emp.category },
    ticket: t ?? null,
  };
}

export async function issueTicketByAdmin(opts: {
  eventId: string;
  categoryId: string;
  /** Peserta yang SUDAH punya akun. Isi salah satu: `userId` atau `ident`. */
  userId?: string;
  /** Karyawan yang BELUM punya akun (NIK karyawan / NIK KTP) — tiket tertaut & email terkirim otomatis saat ia daftar. */
  ident?: string;
  shirtSize: ShirtSize | null;
  phone: string | null;
  reason: string;
  /** null = sistem (tiket terbit otomatis) */
  actorId: string | null;
  ip?: string;
  auto?: boolean;
}) {
  const u = opts.userId
    ? (await sql<{ id: string; nik: string | null; phone: string | null; disabled_at: Date | null }[]>`
        SELECT id, nik, phone, disabled_at FROM users WHERE id = ${opts.userId}`)[0]
    : null;
  if (opts.userId) {
    if (!u) throw new ApiError(404, "NOT_FOUND", "Akun peserta tidak ditemukan.");
    if (u.disabled_at) throw new ApiError(409, "DISABLED", "Akun peserta ini dinonaktifkan. Aktifkan dulu di Akun Peserta.");
  }
  const emp = u ? (u.nik ? await findEmployee(u.nik) : null) : opts.ident ? await findEmployee(opts.ident) : null;
  if (!emp) {
    throw new ApiError(
      409,
      "NOT_ELIGIBLE",
      u ? "Akun ini belum tertaut ke data karyawan. Tautkan NIK-nya dulu (Akun Peserta → Koreksi NIK) atau tambahkan di Data Karyawan." : "Karyawan tidak ditemukan.",
    );
  }

  const out = await sql
    .begin(async (tx) => {
      const [cat] = await tx<{ id: string; name: string; quota: number; claimed: number; status: string; allowed_employee_categories: string[] }[]>`
        SELECT c.id, c.name, c.quota, c.claimed, e.status, c.allowed_employee_categories
        FROM ticket_categories c JOIN events e ON e.id = c.event_id
        WHERE c.id = ${opts.categoryId} AND c.event_id = ${opts.eventId} FOR UPDATE OF c`;
      if (!cat) throw new ApiError(404, "NOT_FOUND", "Kategori tiket tidak ditemukan di event ini.");
      if (cat.status === "CANCELLED") throw new ApiError(409, "CANCELLED", "Event ini sudah dibatalkan.");
      const [held] = await tx`
        SELECT 1 FROM tickets WHERE event_id = ${opts.eventId} AND status IN ('ACTIVE','CHECKED_IN')
          AND ${u ? tx`user_id = ${u.id}` : tx`nik = ${emp.ident}`} LIMIT 1`;
      if (held) throw new ApiError(409, "ALREADY_HAS_TICKET", "Peserta ini sudah memegang tiket aktif di event ini.");
      // Jadwal/antrean/tutup dilewati. Kuota penuh → dinaikkan 1 agar slot tetap tercatat konsisten.
      const [c] = await tx<{ quota: number; claimed: number }[]>`
        UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1
        WHERE id = ${cat.id} RETURNING quota, claimed`;
      if (u && opts.phone && opts.phone !== u.phone) await tx`UPDATE users SET phone = ${opts.phone} WHERE id = ${u.id}`;
      const [t] = await tx<{ id: string }[]>`
        INSERT INTO tickets (event_id, category_id, user_id, identity_hash, holder_name, id_type, id_last4, nik, dept, shirt_size,
                             status, idempotency_key, issued_by)
        VALUES (${opts.eventId}, ${cat.id}, ${u?.id ?? null}, ${nikIdentityHash(emp.ident)}, ${emp.name}, 'NIK', ${emp.ident.slice(-4)},
                ${emp.ident}, ${emp.dept}, ${opts.shirtSize}, 'ACTIVE', ${randomUUID()}, ${opts.actorId})
        RETURNING id`;
      // Belum punya akun → belum ada email untuk dikirimi; QR terkirim otomatis saat ia daftar (lihat syncAutoTicketsForEmployee).
      if (u) await enqueue("TICKET_ISSUED", { ticketId: t.id }, tx);
      const quotaRaised = c.quota !== cat.quota;
      await audit(
        {
          actorId: opts.actorId,
          action: opts.auto ? "ticket.auto_issue" : "ticket.issue_by_admin",
          entity: "ticket",
          entityId: t.id,
          after: {
            user_id: u?.id ?? null,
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
      return { ticketId: t.id, quota: c.quota, claimed: c.claimed, quotaRaised, holder: emp.name, hasAccount: !!u };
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
 * Sinkronkan tiket "terbit otomatis" (mis. VIP Pass) untuk satu karyawan (ident = NIK karyawan / NIK KTP):
 *  1. Tiket tanpa akun milik karyawan ini ditautkan ke akunnya begitu akun terverifikasi (+ email QR).
 *  2. Belum punya tiket di event itu → tiket terbit langsung, walau belum punya akun (bisa dicari di gate).
 *  3. Sudah memegang tiket kategori lain (mis. Neon Festival) → di-upgrade ke kategori otomatis;
 *     kuota kedua kategori ikut menyesuaikan, pemegang dapat email "Selamat ... diupgrade" + QR.
 * Aman dipanggil berkali-kali. Tidak pernah melempar error (dicatat ke log).
 */
export async function syncAutoTicketsForEmployee(ident: string): Promise<{ attached: number; issued: number; upgraded: number }> {
  const out = { attached: 0, issued: 0, upgraded: 0 };
  try {
    const emp = await findEmployee(ident);
    if (!emp) return out;
    const [u] = await sql<{ id: string; email_verified_at: Date | null; disabled_at: Date | null }[]>`
      SELECT id, email_verified_at, disabled_at FROM users WHERE nik = ${ident}`;
    const account = u && u.email_verified_at && !u.disabled_at ? u.id : null;

    // 1. Tautkan tiket tanpa akun ke akun yang sudah terverifikasi.
    if (account) {
      const loose = await sql<{ id: string; status: string }[]>`
        SELECT id, status FROM tickets WHERE nik = ${ident} AND user_id IS NULL AND status IN ('ACTIVE','CHECKED_IN')`;
      for (const t of loose) {
        try {
          await sql.begin(async (tx) => {
            await tx`UPDATE tickets SET user_id = ${account} WHERE id = ${t.id} AND user_id IS NULL`;
            if (t.status === "ACTIVE") await enqueue("TICKET_ISSUED", { ticketId: t.id }, tx);
          });
          out.attached++;
        } catch (e) {
          if (pgConstraint(e) !== "tickets_event_user_uq") throw e; // akun sudah punya tiket lain di event itu
        }
      }
    }

    const cats = await sql<{ id: string; name: string; event_id: string }[]>`
      SELECT c.id, c.name, c.event_id FROM ticket_categories c JOIN events e ON e.id = c.event_id
      WHERE c.auto_issue AND ${emp.category} = ANY (c.allowed_employee_categories) AND e.status = 'PUBLISHED' AND e.end_at > now()
      ORDER BY c.sort_order`;
    const seen = new Set<string>();
    for (const cat of cats) {
      if (seen.has(cat.event_id)) continue; // 1 tiket per orang per event
      seen.add(cat.event_id);
      const touched: string[] = [];
      await sql.begin(async (tx) => {
        const [held] = await tx<{ id: string; category_id: string; status: string; user_id: string | null; category_locked: boolean }[]>`
          SELECT id, category_id, status, user_id, category_locked FROM tickets
          WHERE event_id = ${cat.event_id} AND status IN ('ACTIVE','CHECKED_IN')
            AND (nik = ${ident} ${account ? tx`OR user_id = ${account}` : tx``})
          ORDER BY issued_at LIMIT 1 FOR UPDATE`;
        if (held?.category_id === cat.id) return;
        if (held && held.status !== "ACTIVE") return; // sudah check-in → biarkan
        if (held?.category_locked) return; // kategori dipilih admin (penerbitan otomatis massal) → jangan di-upgrade
        // Slot kategori otomatis (kuota naik bila penuh).
        await tx`UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1 WHERE id = ${cat.id}`;
        touched.push(cat.id);
        if (held) {
          // 3. Upgrade: pindah kategori, slot kategori lama dikembalikan. QR tetap sama (versi tidak berubah).
          await tx`UPDATE ticket_categories SET claimed = claimed - 1, version = version + 1 WHERE id = ${held.category_id}`;
          touched.push(held.category_id);
          await tx`
            UPDATE tickets SET category_id = ${cat.id}, upgraded_from = ${held.category_id}, upgraded_at = now(),
              holder_name = ${emp.name}, dept = ${emp.dept}
            WHERE id = ${held.id}`;
          if (held.user_id) await enqueue("TICKET_UPGRADED", { ticketId: held.id }, tx);
          await audit(
            { actorId: null, action: "ticket.auto_upgrade", entity: "ticket", entityId: held.id, before: { category_id: held.category_id }, after: { category_id: cat.id, category: cat.name, employee_category: emp.category } },
            tx,
          );
          out.upgraded++;
          return;
        }
        // 2. Terbitkan tiket (tanpa akun pun boleh — ditautkan saat karyawan mendaftar).
        const [t] = await tx<{ id: string }[]>`
          INSERT INTO tickets (event_id, category_id, user_id, identity_hash, holder_name, id_type, id_last4, nik, dept, shirt_size, status, idempotency_key)
          VALUES (${cat.event_id}, ${cat.id}, ${account}, ${nikIdentityHash(ident)}, ${emp.name}, 'NIK', ${ident.slice(-4)}, ${ident}, ${emp.dept}, NULL, 'ACTIVE', ${randomUUID()})
          RETURNING id`;
        if (account) await enqueue("TICKET_ISSUED", { ticketId: t.id }, tx);
        await audit({ actorId: null, action: "ticket.auto_issue", entity: "ticket", entityId: t.id, after: { holder: emp.name, nik: ident, category: cat.name, account: !!account } }, tx);
        out.issued++;
      });
      for (const id of touched) {
        const [c] = await sql<{ quota: number; claimed: number }[]>`SELECT quota, claimed FROM ticket_categories WHERE id = ${id}`;
        if (c) await setRemaining(id, c.quota, c.claimed);
      }
    }
  } catch (e) {
    console.error("syncAutoTicketsForEmployee", ident, e);
  }
  return out;
}

/** Sinkronkan tiket otomatis untuk akun (lewat NIK yang tertaut). Dipanggil saat daftar/verifikasi/login/dll. */
export async function ensureAutoTickets(userId: string) {
  const [u] = await sql<{ nik: string | null }[]>`SELECT nik FROM users WHERE id = ${userId}`;
  return u?.nik ? syncAutoTicketsForEmployee(u.nik) : { attached: 0, issued: 0, upgraded: 0 };
}

/** Sinkronkan semua karyawan yang kategorinya punya tiket otomatis (mis. semua VIP). */
export async function syncAllAutoTickets() {
  const rows = await sql<{ ident: string }[]>`
    SELECT e.ident FROM employees e
    WHERE EXISTS (SELECT 1 FROM ticket_categories c JOIN events ev ON ev.id = c.event_id
                  WHERE c.auto_issue AND e.category = ANY (c.allowed_employee_categories) AND ev.status = 'PUBLISHED' AND ev.end_at > now())
    ORDER BY e.name`;
  const total = { employees: rows.length, attached: 0, issued: 0, upgraded: 0 };
  for (const r of rows) {
    const x = await syncAutoTicketsForEmployee(r.ident);
    total.attached += x.attached;
    total.issued += x.issued;
    total.upgraded += x.upgraded;
  }
  return total;
}
