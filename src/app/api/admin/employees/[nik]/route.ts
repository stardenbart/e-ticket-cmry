import { z } from "zod";
import { sql } from "@/lib/db";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertIdentityFree, normalizeEmployee, saveEmployee } from "@/lib/admin/employees";
import { ensureAutoTickets } from "@/lib/admin/manual-ticket";

const schema = z.object({ nik: z.string(), nik_ktp: z.string().default(""), name: z.string(), dept: z.string().default(""), category: z.string().default("") });

/** PUT /api/admin/employees/:ident — ubah data karyawan (ident = NIK karyawan, atau NIK KTP bila NIK kosong). */
export const PUT = route<{ nik: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const original = decodeURIComponent((await ctx.params).nik);
  const d = await body(req, schema);
  const n = normalizeEmployee(d);
  if (!n.ok) throw new ApiError(400, "VALIDATION", n.errors.join("; "));
  await assertIdentityFree(n.value, original);
  const r = await sql.begin((tx) => saveEmployee(n.value, { actorId: u.id, original, ip: clientIp(req) }, tx));
  if ("notFound" in r) throw new ApiError(404, "NOT_FOUND", "Karyawan tidak ditemukan.");
  if ("error" in r) throw new ApiError(409, "LINKED", String(r.error));
  // Nama akun yang tertaut mengikuti data karyawan (nama di tiket yang sudah terbit tidak berubah).
  await sql`UPDATE users SET full_name = ${n.value.name} WHERE nik = ${r.ident}`;
  // Karyawan yang dijadikan VIP (dst.) dan sudah punya akun → tiket otomatis terbit.
  const [linked] = await sql<{ id: string }[]>`SELECT id FROM users WHERE nik = ${r.ident}`;
  if (linked) await ensureAutoTickets(linked.id);
  return json({ ok: true, employee: n.value });
});

/** DELETE /api/admin/employees/:ident — hapus dari daftar eligible (ditolak bila sudah punya tiket aktif). */
export const DELETE = route<{ nik: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const nik = decodeURIComponent((await ctx.params).nik);
  const [ticket] = await sql`SELECT 1 FROM tickets WHERE nik = ${nik} AND status IN ('ACTIVE','CHECKED_IN') LIMIT 1`;
  if (ticket) throw new ApiError(409, "HAS_TICKET", "Karyawan ini sudah memegang tiket. Batalkan tiketnya dulu di menu Peserta.");
  const [before] = await sql`DELETE FROM employees WHERE ident = ${nik} RETURNING nik, nik_ktp, name, dept, category`;
  if (!before) throw new ApiError(404, "NOT_FOUND", "Karyawan tidak ditemukan.");
  await audit({ actorId: u.id, action: "employee.delete", entity: "employee", entityId: nik, before, ip: clientIp(req) });
  return json({ ok: true });
});
