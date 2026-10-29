// Admin membuatkan akun untuk karyawan yang belum pernah daftar (mis. batch VIP Corporate):
// password default digenerate sistem, dikirim lewat satu email berisi info login + tiket (bila sudah
// ada, mis. VIP Pass auto-issue) sekaligus. Akun wajib ganti password saat login pertama.
import { sql, pgConstraint } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { enqueue } from "../outbox";
import { findEmployee, nikIdentityHash } from "../employees";
import { hashPassword, generatePassword, encrypt } from "../crypto";

/** Tautkan tiket yang sudah terbit tapi belum punya akun (mis. VIP Pass) ke akun yang baru dibuat — tanpa mengirim email ticketnya sendiri (dibawa dalam ACCOUNT_WELCOME). */
async function attachLooseTicket(ident: string, userId: string): Promise<string | null> {
  const [t] = await sql<{ id: string }[]>`
    SELECT id FROM tickets WHERE nik = ${ident} AND user_id IS NULL AND status IN ('ACTIVE','CHECKED_IN') ORDER BY issued_at LIMIT 1`;
  if (!t) return null;
  try {
    await sql`UPDATE tickets SET user_id = ${userId} WHERE id = ${t.id} AND user_id IS NULL`;
    return t.id;
  } catch (e) {
    if (pgConstraint(e) === "tickets_event_user_uq") return null; // jarang: akun baru sudah "punya" tiket lain di event yang sama
    throw e;
  }
}

/** Buat akun baru untuk karyawan (belum pernah daftar) + kirim email akun & tiket sekaligus. */
export async function provisionAccount(opts: { ident: string; email: string; actorId: string; ip?: string }) {
  const emp = await findEmployee(opts.ident);
  if (!emp) throw new ApiError(404, "NOT_FOUND", "Karyawan tidak ditemukan.");
  const [existing] = await sql<{ id: string }[]>`SELECT id FROM users WHERE nik = ${emp.ident}`;
  if (existing) throw new ApiError(409, "ALREADY_HAS_ACCOUNT", "Karyawan ini sudah punya akun.");
  const [byEmail] = await sql<{ id: string }[]>`SELECT id FROM users WHERE lower(email) = lower(${opts.email})`;
  if (byEmail) throw new ApiError(409, "EMAIL_TAKEN", "Email ini sudah dipakai akun lain.");

  const password = generatePassword();
  const hash = await hashPassword(password);
  let userId: string;
  try {
    const [u] = await sql<{ id: string }[]>`
      INSERT INTO users (email, password_hash, full_name, nik, id_type, identity_hash, id_last4, terms_accepted_at, email_verified_at, must_change_password)
      VALUES (${opts.email}, ${hash}, ${emp.name}, ${emp.ident}, 'NIK', ${nikIdentityHash(emp.ident)}, ${emp.ident.slice(-4)}, now(), now(), true)
      RETURNING id`;
    userId = u.id;
  } catch (e) {
    const c = pgConstraint(e);
    if (c === "users_nik_uq") throw new ApiError(409, "ALREADY_HAS_ACCOUNT", "Karyawan ini sudah punya akun.");
    if (c === "users_email_uq") throw new ApiError(409, "EMAIL_TAKEN", "Email ini sudah dipakai akun lain.");
    throw e;
  }
  const ticketId = await attachLooseTicket(emp.ident, userId);
  await enqueue("ACCOUNT_WELCOME", { userId, ticketId, password_enc: encrypt(password) });
  await audit({ actorId: opts.actorId, action: "account.provision", entity: "user", entityId: userId, after: { nik: emp.ident, email: opts.email, ticketId }, ip: opts.ip });
  return { userId, ticketId };
}

/** Akun yang sudah ada (dibuatkan lewat provisionAccount sebelumnya) kehilangan/lupa emailnya — generate password baru & kirim ulang. */
export async function resendAccountWelcome(opts: { ident: string; actorId: string; ip?: string }) {
  const [u] = await sql<{ id: string; disabled_at: Date | null }[]>`SELECT id, disabled_at FROM users WHERE nik = ${opts.ident}`;
  if (!u) throw new ApiError(404, "NOT_FOUND", "Akun untuk karyawan ini tidak ditemukan.");
  if (u.disabled_at) throw new ApiError(409, "DISABLED", "Akun ini dinonaktifkan.");
  const password = generatePassword();
  const hash = await hashPassword(password);
  await sql`UPDATE users SET password_hash = ${hash}, must_change_password = true WHERE id = ${u.id}`;
  const [t] = await sql<{ id: string }[]>`
    SELECT id FROM tickets WHERE (user_id = ${u.id} OR nik = ${opts.ident}) AND status IN ('ACTIVE','CHECKED_IN') ORDER BY issued_at DESC LIMIT 1`;
  await enqueue("ACCOUNT_WELCOME", { userId: u.id, ticketId: t?.id ?? null, password_enc: encrypt(password) });
  await audit({ actorId: opts.actorId, action: "account.reset_password_resend", entity: "user", entityId: u.id, ip: opts.ip });
  return { userId: u.id };
}
