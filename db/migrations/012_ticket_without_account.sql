-- Tiket terbit otomatis (mis. VIP Pass) boleh belum punya akun: user_id NULL sampai karyawannya mendaftar
-- (ditautkan lewat tickets.nik = employees.ident). Unique index (event_id, user_id) tetap berlaku untuk akun.
ALTER TABLE tickets ALTER COLUMN user_id DROP NOT NULL;

-- Jejak upgrade kategori (mis. Neon Festival → VIP Pass karena karyawan dijadikan VIP).
ALTER TABLE tickets ADD COLUMN upgraded_from uuid REFERENCES ticket_categories(id) ON DELETE SET NULL;
ALTER TABLE tickets ADD COLUMN upgraded_at timestamptz;
