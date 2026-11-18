-- Email karyawan dari daftar panitia (mis. List Email VIP) untuk karyawan yang belum punya akun.
-- Hanya disimpan & dipakai mengisi otomatis kotak "Buat akun & kirim" di Data Karyawan — pengiriman tetap manual oleh admin.
ALTER TABLE employees ADD COLUMN email text CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
