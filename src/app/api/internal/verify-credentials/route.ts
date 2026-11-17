import { z } from "zod";
import { sql } from "@/lib/db";
import { ApiError, body, json, route } from "@/lib/http";
import { accountLookup } from "@/lib/account";
import { verifyPassword } from "@/lib/crypto";
import { assertNotLimited, recordFailure } from "@/lib/rate-limit";
import { internalKeyValid } from "@/lib/internal-auth";

/**
 * Verifikasi NIK karyawan / NIK KTP / email + password untuk aplikasi internal lain
 * (e-Certificate Kalibrasi: "login dengan akun Mooniverse").
 * Berbeda dengan /api/auth/login: TIDAK membuat sesi, TIDAK menerbitkan tiket otomatis, TIDAK mengirim OTP.
 * Hanya server-ke-server di jaringan internal (lihat internalKeyValid); selain itu 404.
 * Batas percobaan gagal per akun memakai kuota terpisah dari login E-Ticket (10 / 15 menit).
 */
const schema = z.object({
  identifier: z.string().trim().min(1, "NIK atau email wajib diisi.").max(254),
  password: z.string().min(1, "Password wajib diisi.").max(128),
});

export const POST = route(async (req) => {
  if (!internalKeyValid(req.headers.get("x-internal-key"), req.headers.get("cf-connecting-ip"))) {
    throw new ApiError(404, "NOT_FOUND", "Tidak ditemukan.");
  }
  const d = await body(req, schema);
  const { key, where } = accountLookup(d.identifier);
  await assertNotLimited(`verify:acct:${key}`, 10);
  const [u] = await sql<{ id: string; nik: string | null; email: string; full_name: string; password_hash: string | null; disabled_at: Date | null }[]>`
    SELECT id, nik, email, full_name, password_hash, disabled_at FROM users WHERE ${where}`;
  const ok = await verifyPassword(d.password, u?.password_hash ?? null);
  if (!u || !ok || u.disabled_at) {
    await recordFailure(`verify:acct:${key}`, 900);
    throw new ApiError(401, "INVALID_CREDENTIALS", "NIK/email atau password salah.");
  }
  return json({ ok: true, user: { id: u.id, nik: u.nik, email: u.email, fullName: u.full_name } });
});
