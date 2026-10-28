-- Data karyawan:
--   1) Kategori baru VIP (selain CMD & OS). NIK karyawan VIP bebas formatnya.
--   2) NIK karyawan dan NIK KTP sama-sama boleh kosong — cukup salah satu terisi.
--   3) NIK karyawan CMD boleh berawalan 00–04 (contoh 01.0018, 04.12345).
--
-- `ident` = NIK karyawan bila ada, kalau tidak NIK KTP. Inilah kunci karyawan yang disimpan di
-- users.nik dan tickets.nik (karyawan lama selalu punya NIK, jadi nilainya tidak berubah).
ALTER TABLE employees DROP CONSTRAINT employees_pkey;
ALTER TABLE employees ALTER COLUMN nik DROP NOT NULL;
CREATE UNIQUE INDEX employees_nik_uq ON employees (nik) WHERE nik IS NOT NULL;
ALTER TABLE employees ADD COLUMN ident text GENERATED ALWAYS AS (COALESCE(nik, nik_ktp)) STORED;
ALTER TABLE employees ADD CONSTRAINT employees_pkey PRIMARY KEY (ident);

ALTER TABLE employees DROP CONSTRAINT employees_category_check;
ALTER TABLE employees ADD CONSTRAINT employees_category_check CHECK (category IN ('CMD', 'OS', 'VIP'));

ALTER TABLE employees DROP CONSTRAINT employees_nik_format_ck;
ALTER TABLE employees ADD CONSTRAINT employees_nik_format_ck CHECK (
  nik IS NULL OR
  (category = 'CMD' AND nik ~ '^0[0-4]\.[0-9]{1,8}$') OR
  (category = 'OS'  AND nik ~ '^A1\.[0-9]{1,4}\.[0-9]{1,8}$') OR
  (category = 'VIP' AND nik ~ '^[A-Z0-9][A-Z0-9./\-]{0,29}$')
);
