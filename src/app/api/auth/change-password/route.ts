import { z } from "zod";
import { sql } from "@/lib/db";
import { body, json, route } from "@/lib/http";
import { passwordSchema } from "@/lib/validation";
import { hashPassword } from "@/lib/crypto";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

const schema = z.object({ password: passwordSchema });

/**
 * POST /api/auth/change-password — ganti password SAAT SUDAH LOGIN (tidak perlu kode OTP, sesi
 * saat ini sudah membuktikan kepemilikan akun). Dipakai utamanya oleh akun yang wajib ganti
 * password default (lihat users.must_change_password) setelah dibuatkan admin.
 */
export const POST = route(async (req) => {
  const u = await requireUser();
  const { password } = await body(req, schema);
  const hash = await hashPassword(password);
  await sql`UPDATE users SET password_hash = ${hash}, must_change_password = false WHERE id = ${u.id}`;
  await audit({ actorId: u.id, action: "account.change_password", entity: "user", entityId: u.id });
  return json({ ok: true });
});
