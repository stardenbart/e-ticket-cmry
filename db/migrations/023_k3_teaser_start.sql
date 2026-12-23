-- Bulan K3: waktu mulai teaser. Selama belum lewat, situs tetap normal walau teaser aktif.
-- NULL = mulai langsung saat teaser diaktifkan (perilaku lama).
ALTER TABLE k3_settings ADD COLUMN start_at timestamptz;
