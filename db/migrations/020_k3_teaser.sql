-- Bulan K3: teaser countdown. Satu baris pengaturan — teaser_enabled mengunci situs ke layar hitung mundur
-- sampai release_at (waktu server). release_at NULL + enabled = "Segera" tanpa angka.
CREATE TABLE k3_settings (
  id             boolean PRIMARY KEY DEFAULT true CHECK (id),
  teaser_enabled boolean NOT NULL DEFAULT false,
  release_at     timestamptz,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  updated_by     uuid REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO k3_settings (id) VALUES (true);
