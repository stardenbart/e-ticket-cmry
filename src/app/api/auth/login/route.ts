import crypto from "node:crypto";
import { z } from "zod";
import { sql } from "@/lib/db";
import { redis } from "@/lib/redis";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { accountLookup } from "@/lib/account";
import { verifyPassword } from "@/lib/crypto";
import { createSession, isStaffRole, type Role } from "@/lib/auth";
import { issueOtp } from "@/lib/otp";
import { assertNotLimited, recordFailure } from "@/lib/rate-limit";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { ensureAutoTickets } from "@/lib/admin/manual-ticket";

// `identifier` = NIK karyawan, NIK KTP, atau email (admin/staf memakai email). `email` tetap diterima dari form lama.
const schema = z
  .object({
    identifier: z.string().trim().max(254).optional(),
    email: z.string().trim().max(254).optional(),
    password: z.string().min(1, "Password wajib diisi.").max(128),
  })
  .refine((d) => !!(d.identifier || d.email), { message: "NIK atau email wajib diisi.", path: ["identifier"] });

export const POST = route(async (req) => {
  const ip = clientIp(req);
  const d = await body(req, schema, { maxBytes: 16_384 });
  const { key, byEmail, where } = accountLookup(d.identifier || d.email || "");
  // Hanya PERCOBAAN GAGAL yang mengisi kuota (lihat assertNotLimited) — supaya satu IP kantor (NAT
  // bersama) yang dipakai ratusan karyawan login bersamaan (mis. saat war tiket) tidak saling mengunci
  // gara-gara login yang benar. 100 kegagalan/15 menit per IP (menampung typo massal dari NAT kantor
  // yang ramai; serangan brute-force sungguhan tetap kena jauh sebelum itu), 10/15 menit per akun
  // (satu akun tetap dibatasi ketat terlepas dari IP-nya).
  await assertNotLimited(`login:ip:${ip}`, 100);
  await assertNotLimited(`login:acct:${key}`, 10);

  const [u] = await sql<
    { id: string; email: string; full_name: string; password_hash: string | null; role: Role; email_verified_at: Date | null; disabled_at: Date | null; must_change_password: boolean }[]
  >`
    SELECT id, email, full_name, password_hash, role, email_verified_at, disabled_at, must_change_password FROM users
    WHERE ${where}`;
  const ok = await verifyPassword(d.password, u?.password_hash ?? null);
  if (!u || !ok || u.disabled_at) {
    await recordFailure(`login:ip:${ip}`, 900);
    await recordFailure(`login:acct:${key}`, 900);
    throw new ApiError(401, "INVALID_CREDENTIALS", byEmail ? "Email atau password salah." : "NIK atau password salah.");
  }

  if (!u.email_verified_at && !env.EMAIL_VERIFICATION) {
    await sql`UPDATE users SET email_verified_at = now() WHERE id = ${u.id}`;
  } else if (!u.email_verified_at) {
    try {
      await issueOtp({ userId: u.id, email: u.email, name: u.full_name, purpose: "VERIFY_EMAIL", ip });
    } catch {
      // cooldown: kode sebelumnya masih berlaku
    }
    return json({ ok: false, needVerify: true, email: u.email, message: "Email belum terverifikasi. Kami kirim kode verifikasi ke email Anda." });
  }

  // 2FA OTP email untuk admin & staf hanya bila STAFF_2FA=true (dimatikan atas permintaan penyelenggara).
  if (isStaffRole(u.role) && env.STAFF_2FA) {
    const challengeId = crypto.randomUUID();
    await redis.set(`2fa:${challengeId}`, u.id, "EX", 300);
    await issueOtp({ userId: u.id, email: u.email, name: u.full_name, purpose: "LOGIN_2FA", ip, enforceCooldown: false });
    return json({ ok: false, needOtp: true, challengeId, message: "Kode 2FA sudah dikirim ke email Anda." });
  }

  await createSession(u.id, u.role, { ip, userAgent: req.headers.get("user-agent") ?? undefined });
  await ensureAutoTickets(u.id);
  if (isStaffRole(u.role)) await audit({ actorId: u.id, action: "auth.login", entity: "user", entityId: u.id, ip });
  return json({ ok: true, role: u.role, mustChangePassword: u.must_change_password });
});
