-- Kategori tiket "terbit otomatis": tiket langsung diterbitkan (QR + email) begitu akun peserta terverifikasi
-- dan tertaut ke karyawan dengan kategori yang diizinkan (allowed_employee_categories). Tanpa antrean/klaim,
-- tanpa ukuran baju, tidak terikat jadwal buka/tutup. Kuota dinaikkan otomatis bila penuh.
ALTER TABLE ticket_categories ADD COLUMN auto_issue boolean NOT NULL DEFAULT false;
ALTER TABLE ticket_categories ADD CONSTRAINT categories_auto_issue_ck
  CHECK (NOT auto_issue OR cardinality(allowed_employee_categories) > 0);

-- Event utama: "VIP Pass" otomatis untuk karyawan kategori VIP.
UPDATE ticket_categories c SET auto_issue = true, allowed_employee_categories = ARRAY['VIP']::text[]
FROM events e
WHERE e.id = c.event_id AND e.slug = 'mooniverse-2026' AND c.name = 'VIP Pass';
