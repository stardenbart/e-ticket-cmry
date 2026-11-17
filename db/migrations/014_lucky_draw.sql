-- Undian doorprize / grandprize per event.
--   draw_categories  : kategori undian dinamis per event (mis. Grandprize, Doorprize CMD, Doorprize OS, Koperasi MBS).
--   draw_eligibility : karyawan (ident) yang boleh ikut di kategori tsb. Hanya pemegang tiket aktif event itu yang
--                      di-assign (dicek di aplikasi) dan hanya pemegang tiket aktif yang ikut diundi.
--   draw_winners     : satu karyawan maksimal menang SATU kali per event (UNIQUE event_id, ident) → otomatis keluar
--                      dari kategori lain. Reset = hapus baris pemenang.
CREATE TABLE draw_categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  -- true = gaya grandprize: digit NIK berhenti satu per satu dengan jeda lebih panjang + banner JACKPOT.
  is_grand    boolean NOT NULL DEFAULT false,
  -- Nama hadiah default (boleh diubah saat undi).
  prize       text NOT NULL DEFAULT '' CHECK (char_length(prize) <= 120),
  sort_order  int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX draw_categories_event_name_uq ON draw_categories (event_id, lower(name));
CREATE TRIGGER draw_categories_touch BEFORE UPDATE ON draw_categories FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE draw_eligibility (
  category_id uuid NOT NULL REFERENCES draw_categories(id) ON DELETE CASCADE,
  ident       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (category_id, ident)
);
CREATE INDEX draw_eligibility_ident_idx ON draw_eligibility (ident);

CREATE TABLE draw_winners (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES draw_categories(id) ON DELETE CASCADE,
  ident       text NOT NULL,
  -- Salinan saat diundi (data karyawan bisa berubah setelahnya).
  nik         text,
  name        text NOT NULL,
  dept        text NOT NULL DEFAULT '',
  prize       text NOT NULL DEFAULT '',
  drawn_at    timestamptz NOT NULL DEFAULT now(),
  drawn_by    uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX draw_winners_event_ident_uq ON draw_winners (event_id, ident);
CREATE INDEX draw_winners_category_idx ON draw_winners (category_id, drawn_at);
