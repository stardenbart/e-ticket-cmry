-- BK3N: tampilan beranda (Mooniverse / Bulan K3 Nasional) dan tanggal hari H untuk countdown.
-- Default MOONIVERSE: beranda tidak berubah sampai admin menggantinya.
ALTER TABLE bk3n_settings
  ADD COLUMN home_theme text NOT NULL DEFAULT 'MOONIVERSE' CHECK (home_theme IN ('MOONIVERSE', 'BK3N')),
  ADD COLUMN h_day_at timestamptz;
