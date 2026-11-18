// Sinkron tulis dari SaTSet (Sadar Area - Temukan - Setor Perbaikannya, modul pelaporan CMD Operation).
//
// Arah Mooniverse -> SaTSet sudah berjalan: SaTSet membaca tabel employees/users (role read-only) berkala.
// Arah SaTSet -> Mooniverse lewat endpoint ini: data karyawan (NIK/nama/dept/kategori), email akun,
// dan password (dikirim sebagai HASH scrypt format yang sama - password polos tidak pernah lewat jaringan).
// Karyawan yang belum punya akun dibuatkan akun bila SaTSet mengirim email + hash password.
import { z } from "zod";
import { sql, pgConstraint } from "./db";
import { ApiError } from "./http";
import { audit } from "./audit";
import { findEmployee, nikIdentityHash } from "./employees";
import { assertIdentityFree, normalizeEmployee, saveEmployee } from "./admin/employees";
import { syncAutoTicketsForEmployee } from "./admin/manual-ticket";
import { emailSchema } from "./validation";

/** Hash scrypt yang dihasilkan SaTSet / Mooniverse: scrypt$N$salt$key (base64). */
export const SCRYPT_HASH = /^scrypt\$(1024|2048|4096|8192|16384|32768|65536)\$[A-Za-z0-9+/]{16,64}={0,2}\$[A-Za-z0-9+/]{40,200}={0,2}$/;

export const syncSchema = z.object({
  /** Kunci karyawan di Mooniverse saat ini (NIK asli / employees.ident). Kosong = karyawan baru dari SaTSet. */
  ident: z.string().trim().min(1).max(40).nullish(),
  employee: z.object({
    nik: z.string().trim().max(40),
    name: z.string().trim().min(1).max(150),
    dept: z.string().trim().max(120).default(""),
    category: z.string().trim().max(10).default(""),
  }).nullish(),
  account: z.object({
    email: emailSchema.nullish(),
    passwordHash: z.string().regex(SCRYPT_HASH, "Format hash password tidak dikenal.").nullish(),
  }).nullish(),
  /** Buat akun Mooniverse bila karyawan belum punya (perlu email + passwordHash). */
  createAccount: z.boolean().default(false),
}).refine((v) => v.employee || v.account, { message: "employee atau account wajib diisi." });

export type SyncInput = z.infer<typeof syncSchema>;
export type SyncResult = { ok: true; ident: string | null; employee: string; account: string };

const IP = "satset";

async function syncEmployee(d: SyncInput, ident: string | null): Promise<{ ident: string; status: string }> {
  const e = d.employee!;
  const lama = ident ? await findEmployee(ident) : null;
  const n = normalizeEmployee({ nik: e.nik, nik_ktp: lama?.nik_ktp ?? "", name: e.name, dept: e.dept, category: e.category || lama?.category || "" });
  if (!n.ok) throw new ApiError(400, "VALIDATION", n.errors.join("; "));
  if (lama && lama.nik === n.value.nik && lama.name === n.value.name && lama.dept === n.value.dept && lama.category === n.value.category) {
    return { ident: lama.ident, status: "unchanged" };
  }
  if (!lama) {
    // Akun manual SaTSet yang NIK-nya ternyata sudah ada di Mooniverse: tautkan saja,
    // data HR di Mooniverse tidak ditimpa.
    const ada = n.value.nik ? await findEmployee(n.value.nik) : null;
    if (ada) return { ident: ada.ident, status: "linked" };
  }
  await assertIdentityFree(n.value, lama?.ident ?? null);
  const r = await sql.begin((tx) => saveEmployee(n.value, { actorId: null, original: lama?.ident, ip: IP }, tx));
  if ("notFound" in r) throw new ApiError(404, "NOT_FOUND", "Karyawan tidak ditemukan.");
  if ("error" in r) throw new ApiError(409, "LINKED", String(r.error));
  // Nama akun mengikuti data karyawan (sama dengan edit admin).
  await sql`UPDATE users SET full_name = ${n.value.name} WHERE nik = ${r.ident}`;
  await syncAutoTicketsForEmployee(r.ident);
  return { ident: r.ident, status: lama ? "updated" : "created" };
}

async function syncAccount(d: SyncInput, ident: string | null): Promise<string> {
  const a = d.account!;
  if (!ident) return "skipped-no-employee";
  const [u] = await sql<{ id: string; email: string; password_hash: string | null; disabled_at: Date | null }[]>`
    SELECT id, email, password_hash, disabled_at FROM users WHERE nik = ${ident}`;
  if (u) {
    if (u.disabled_at) return "skipped-disabled";
    const emailBaru = a.email && a.email.toLowerCase() !== u.email.toLowerCase() ? a.email : null;
    const hashBaru = a.passwordHash && a.passwordHash !== u.password_hash ? a.passwordHash : null;
    if (!emailBaru && !hashBaru) return "unchanged";
    if (emailBaru) {
      const [lain] = await sql`SELECT 1 FROM users WHERE lower(email) = lower(${emailBaru}) AND id <> ${u.id}`;
      if (lain) throw new ApiError(409, "EMAIL_TAKEN", "Email ini sudah dipakai akun Mooniverse lain.");
    }
    await sql`
      UPDATE users SET
        email = COALESCE(${emailBaru}, email),
        email_verified_at = CASE WHEN ${emailBaru}::text IS NULL THEN email_verified_at ELSE now() END,
        password_hash = COALESCE(${hashBaru}, password_hash),
        must_change_password = CASE WHEN ${hashBaru}::text IS NULL THEN must_change_password ELSE false END
      WHERE id = ${u.id}`;
    // Password berganti: sesi lama di perangkat lain diakhiri.
    if (hashBaru) await sql`DELETE FROM sessions WHERE user_id = ${u.id}`;
    await audit({
      actorId: null, action: "satset.account_update", entity: "user", entityId: u.id,
      before: emailBaru ? { email: u.email } : undefined,
      after: { ...(emailBaru ? { email: emailBaru } : {}), ...(hashBaru ? { password: "diganti dari SaTSet" } : {}) }, ip: IP,
    });
    return "updated";
  }
  if (!d.createAccount) return "skipped-no-account";
  if (!a.email || !a.passwordHash) return "skipped-incomplete";
  const emp = await findEmployee(ident);
  if (!emp) return "skipped-no-employee";
  let userId: string;
  try {
    const [n] = await sql<{ id: string }[]>`
      INSERT INTO users (email, password_hash, full_name, nik, id_type, identity_hash, id_last4, terms_accepted_at, email_verified_at, must_change_password)
      VALUES (${a.email}, ${a.passwordHash}, ${emp.name}, ${emp.ident}, 'NIK', ${nikIdentityHash(emp.ident)}, ${emp.ident.slice(-4)}, now(), now(), false)
      RETURNING id`;
    userId = n.id;
  } catch (e) {
    const c = pgConstraint(e);
    if (c === "users_email_uq") throw new ApiError(409, "EMAIL_TAKEN", "Email ini sudah dipakai akun Mooniverse lain.");
    if (c === "users_nik_uq") return "unchanged";
    throw e;
  }
  // Tiket otomatis (mis. VIP Pass) yang sudah terbit untuk NIK ini ditautkan ke akun baru.
  await syncAutoTicketsForEmployee(emp.ident);
  await audit({ actorId: null, action: "satset.account_create", entity: "user", entityId: userId, after: { nik: emp.ident, email: a.email }, ip: IP });
  return "created";
}

/** Terapkan satu perubahan dari SaTSet. Idempoten: kiriman ulang yang sama -> "unchanged". */
export async function applySatsetSync(d: SyncInput): Promise<SyncResult> {
  let ident = d.ident ?? null;
  let employee = "skipped";
  if (d.employee) {
    const r = await syncEmployee(d, ident);
    ident = r.ident;
    employee = r.status;
  }
  const account = d.account ? await syncAccount(d, ident) : "skipped";
  return { ok: true, ident, employee, account };
}
