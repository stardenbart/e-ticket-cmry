-- 1) Kategori tiket bisa dibatasi untuk kategori karyawan tertentu (CMD / OS / VIP). Kosong = semua boleh klaim.
ALTER TABLE ticket_categories ADD COLUMN allowed_employee_categories text[] NOT NULL DEFAULT '{}'
  CONSTRAINT categories_allowed_emp_ck CHECK (allowed_employee_categories <@ ARRAY['CMD', 'OS', 'VIP']::text[]);

-- 2) Tiket yang diterbitkan manual oleh admin (di luar jadwal klaim): siapa yang menerbitkan.
ALTER TABLE tickets ADD COLUMN issued_by uuid REFERENCES users(id) ON DELETE SET NULL;
