-- Tiket yang kategorinya dipilih admin (penerbitan otomatis massal) tidak boleh dipindah oleh upgrade otomatis
-- (mis. karyawan VIP yang sengaja diberi kategori selain VIP Pass).
ALTER TABLE tickets ADD COLUMN category_locked boolean NOT NULL DEFAULT false;
