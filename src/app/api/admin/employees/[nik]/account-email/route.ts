import { z } from "zod";
import { sql } from "@/lib/db";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { emailSchema } from "@/lib/validation";
import { isDisposableEmail } from "@/lib/disposable";
import { provisionAccount, resendAccountWelcome } from "@/lib/admin/account-provision";

const schema = z.object({ email: emailSchema.optional() });

/**
 * POST /api/admin/employees/:ident/account-email — trigger manual dari Data Karyawan:
 *  - karyawan belum punya akun → buat akun (perlu `email`) + kirim info login & tiket sekaligus.
 *  - karyawan sudah punya akun (dibuatkan lewat jalur ini sebelumnya) → generate password baru & kirim ulang.
 */
export const POST = route<{ nik: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const ident = decodeURIComponent((await ctx.params).nik);
  const { email } = await body(req, schema);
  const ip = clientIp(req);

  const [existing] = await sql<{ id: string }[]>`SELECT id FROM users WHERE nik = ${ident}`;
  if (existing) {
    await resendAccountWelcome({ ident, actorId: u.id, ip });
    return json({ ok: true, message: "Password baru digenerate & email terkirim." });
  }
  if (!email) throw new ApiError(400, "VALIDATION", "Isi email tujuan untuk membuat akun baru.", { fields: [{ path: "email", message: "Wajib diisi." }] });
  if (await isDisposableEmail(email)) {
    throw new ApiError(400, "DISPOSABLE_EMAIL", "Email dari layanan sekali pakai tidak diterima.", { fields: [{ path: "email", message: "Gunakan email pribadi atau kantor." }] });
  }
  await provisionAccount({ ident, email, actorId: u.id, ip });
  return json({ ok: true, message: `Akun dibuat & email terkirim ke ${email}.` });
});
