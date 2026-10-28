import { sql, type Tx } from "./db";
import { identityHash } from "./crypto";
import { ApiError } from "./http";
import { allowedLabel, categoryAllows } from "./events";
import { nameKey, parseIdentity, validateName, type EmployeeCategory } from "./employee-shared";

/**
 * `ident` = NIK karyawan bila ada, kalau tidak NIK KTP (cukup salah satu terisi). Kunci inilah yang
 * disimpan di users.nik & tickets.nik.
 */
export type Employee = { ident: string; nik: string | null; nik_ktp: string | null; name: string; name_key: string; dept: string; category: EmployeeCategory };

/** Cari karyawan dari kuncinya (users.nik / tickets.nik). */
export async function findEmployee(ident: string, tx: Tx | typeof sql = sql): Promise<Employee | null> {
  const [e] = await tx<Employee[]>`SELECT ident, nik, nik_ktp, name, name_key, dept, category FROM employees WHERE ident = ${ident}`;
  return e ?? null;
}

/** Cari karyawan dari NIK karyawan ATAU NIK KTP (16 digit). */
export async function findEmployeeByIdentity(raw: string, tx: Tx | typeof sql = sql): Promise<Employee | null> {
  const id = parseIdentity(raw);
  if (!id.ok) return null;
  const [e] = await tx<Employee[]>`
    SELECT ident, nik, nik_ktp, name, name_key, dept, category FROM employees
    WHERE ${id.kind === "KTP" ? tx`nik_ktp = ${id.ktp} OR nik = ${id.ktp}` : tx`nik = ${id.nik}`}
    ORDER BY (nik_ktp = ${id.kind === "KTP" ? id.ktp : ""}) DESC NULLS LAST LIMIT 1`;
  return e ?? null;
}

/** Tolak bila kategori tiket dibatasi untuk kategori karyawan lain (mis. "Khusus VIP"). */
export async function assertCategoryAllowed(categoryId: string, employeeCategory: string | null | undefined, tx: Tx | typeof sql = sql) {
  const [c] = await tx<{ allowed_employee_categories: string[]; auto_issue: boolean }[]>`
    SELECT allowed_employee_categories, auto_issue FROM ticket_categories WHERE id = ${categoryId}`;
  if (c?.auto_issue) {
    throw new ApiError(403, "AUTO_ISSUED", `Tiket ini tidak perlu diklaim — terbit otomatis untuk ${allowedLabel(c.allowed_employee_categories)!.replace(/^Khusus /, "")} setelah akun didaftarkan. Cek menu Tiket Saya.`);
  }
  if (c && !categoryAllows(c.allowed_employee_categories, employeeCategory)) {
    throw new ApiError(403, "CATEGORY_NOT_ALLOWED", `Tiket ini ${allowedLabel(c.allowed_employee_categories)!.toLowerCase()}. Pilih kategori tiket lain.`);
  }
}

/** Hash identitas (dipakai unique index "1 identitas = 1 tiket per event") untuk NIK karyawan. */
export const nikIdentityHash = (nik: string) => identityHash("NIK", nik);

export type EligibilityFail =
  | { ok: false; code: "INVALID_NIK" | "INVALID_NAME"; field: "nik" | "name"; message: string }
  | { ok: false; code: "NOT_ELIGIBLE"; field: "nik"; message: string }
  | { ok: false; code: "NAME_MISMATCH"; field: "name"; message: string };

/**
 * Cek NIK (karyawan atau KTP) + nama terhadap daftar karyawan eligible.
 * NIK harus sama persis; nama dicocokkan setelah mengabaikan tanda baca & spasi ganda.
 */
export async function checkEligibility(
  rawNik: string,
  rawName: string,
  tx: Tx | typeof sql = sql,
): Promise<{ ok: true; employee: Employee } | EligibilityFail> {
  const id = parseIdentity(rawNik);
  if (!id.ok) return { ok: false, code: "INVALID_NIK", field: "nik", message: id.message };
  const nm = validateName(rawName);
  if (!nm.ok) return { ok: false, code: "INVALID_NAME", field: "name", message: nm.message };
  const employee = await findEmployeeByIdentity(rawNik, tx);
  if (!employee) {
    const what = id.kind === "KTP" ? "NIK KTP" : "NIK karyawan";
    return { ok: false, code: "NOT_ELIGIBLE", field: "nik", message: `${what} tidak terdaftar di daftar karyawan. Coba isi dengan NIK yang lain (karyawan/KTP), atau hubungi panitia.` };
  }
  if (employee.name_key !== nameKey(nm.name)) {
    return { ok: false, code: "NAME_MISMATCH", field: "name", message: "Nama tidak sesuai dengan data karyawan untuk NIK ini. Tulis nama lengkap sesuai Kartu Karyawan (huruf kapital)." };
  }
  return { ok: true, employee };
}
