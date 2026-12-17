-- BK3N 2027 "The Order of Safety": house (grup departemen), ledger poin, Daily UAUC.

-- House = grup departemen. Anggota: override per karyawan (employee_houses) > peta dept (dept_houses).
CREATE TABLE houses (
  id                 text PRIMARY KEY,
  name               text NOT NULL,
  short_name         text NOT NULL,
  crest              text NOT NULL,
  color              text NOT NULL,
  sort_order         int NOT NULL DEFAULT 0,
  -- Diisi HSE bila Data Karyawan tidak lengkap; kosong = dihitung dari karyawan CMD+OS.
  headcount_override int CHECK (headcount_override IS NULL OR headcount_override > 0)
);

INSERT INTO houses (id, name, short_name, crest, color, sort_order) VALUES
  ('prod-cmd-1',    'Production CMD 1',                   'CMD 1',   '/images/bk3n/crests/prod-cmd-1.webp',    '#8E2A1E', 1),
  ('prod-cmd-2',    'Production CMD 2',                   'CMD 2',   '/images/bk3n/crests/prod-cmd-2.webp',    '#2F5A2E', 2),
  ('prod-cmd-3',    'Production CMD 3',                   'CMD 3',   '/images/bk3n/crests/prod-cmd-3.webp',    '#243E6B', 3),
  ('qc',            'Quality Control',                    'QC',      '/images/bk3n/crests/qc.webp',            '#B07A1F', 4),
  ('office',        'Office',                             'Office',  '/images/bk3n/crests/office.webp',        '#5B2D6E', 5),
  ('hrga-security', 'HRGA & Security',                    'HRGA',    '/images/bk3n/crests/hrga-security.webp', '#2C5560', 6),
  ('epm',           'Engineering, Project & Maintenance', 'EPM',     '/images/bk3n/crests/epm.webp',           '#3A5F2C', 7),
  ('ppic-ds-wh',    'PPIC, Dairy Service & Warehouse',    'PPIC-DS', '/images/bk3n/crests/ppic-ds-wh.webp',    '#1F3350', 8);

CREATE TABLE dept_houses (
  dept     text PRIMARY KEY,
  house_id text NOT NULL REFERENCES houses(id)
);

INSERT INTO dept_houses (dept, house_id) VALUES
  ('Production 1', 'prod-cmd-1'),
  ('Production 2', 'prod-cmd-2'),
  ('Production 3', 'prod-cmd-3'),
  ('Quality Control', 'qc'),
  ('Quality Assurance', 'qc'),
  ('Finance, Accounting & Tax', 'office'),
  ('HR Development Business Unit', 'office'),
  ('IT & Digital Transformation', 'office'),
  ('Legal', 'office'),
  ('Performance Excellence', 'office'),
  ('Manufacture', 'office'),
  ('Research & Innovation', 'office'),
  ('Business Development', 'office'),
  ('Corporate', 'office'),
  ('International Market', 'office'),
  ('Supply Chain Finance', 'office'),
  ('HRGA Operation', 'hrga-security'),
  ('HR & GA', 'hrga-security'),
  ('Engineering', 'epm'),
  ('Engineering-Project', 'epm'),
  ('Engineering/Utility Building', 'epm'),
  ('Maintenance', 'epm'),
  ('Production Planning & Inventory Control', 'ppic-ds-wh'),
  ('Dairy Service', 'ppic-ds-wh'),
  ('Warehouse', 'ppic-ds-wh');

CREATE TABLE employee_houses (
  ident    text PRIMARY KEY,
  house_id text NOT NULL REFERENCES houses(id),
  set_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  set_at   timestamptz NOT NULL DEFAULT now()
);

-- Bagian event yang menyumbang skor house, masing-masing berbobot (skor total = Σ bobot × skor bagian).
CREATE TABLE point_segments (
  segment text PRIMARY KEY,
  label   text NOT NULL,
  weight  numeric NOT NULL DEFAULT 1 CHECK (weight >= 0)
);
INSERT INTO point_segments (segment, label, weight) VALUES ('UAUC', 'Daily UAUC', 1);

-- Satu ledger untuk semua poin BK3N. house_id disalin saat poin dicatat (pindah dept tidak menggeser riwayat).
CREATE TABLE points_ledger (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ident      text,
  house_id   text REFERENCES houses(id),
  segment    text NOT NULL REFERENCES point_segments(segment),
  source     text NOT NULL,
  ref_id     uuid NOT NULL,
  points     int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT points_ledger_source_ref_uq UNIQUE (source, ref_id)
);
CREATE INDEX points_ledger_house_idx ON points_ledger (house_id, segment);
CREATE INDEX points_ledger_user_idx ON points_ledger (user_id);

-- Periode UAUC (diatur admin). Keduanya kosong = UAUC tertutup.
CREATE TABLE bk3n_settings (
  id            int PRIMARY KEY CHECK (id = 1),
  uauc_start_at timestamptz,
  uauc_end_at   timestamptz,
  CHECK (uauc_end_at IS NULL OR uauc_start_at IS NULL OR uauc_end_at > uauc_start_at)
);
INSERT INTO bk3n_settings (id) VALUES (1);

CREATE TABLE uauc_reports (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ident              text,
  -- Salinan saat lapor (data karyawan bisa berubah setelahnya).
  reporter_name      text NOT NULL,
  business_unit      text CHECK (business_unit IN ('CMD', 'OS')),
  dept               text NOT NULL DEFAULT '',
  house_id           text REFERENCES houses(id),
  phone              text,
  kind               text NOT NULL CHECK (kind IN ('UNSAFE_ACTION', 'UNSAFE_CONDITION')),
  description        text NOT NULL CHECK (char_length(description) BETWEEN 20 AND 1000),
  location           text NOT NULL CHECK (char_length(location) BETWEEN 3 AND 200),
  control_suggestion text CHECK (control_suggestion IS NULL OR char_length(control_suggestion) <= 1000),
  is_improvement     boolean,
  status             text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'CLOSED')),
  validity           text NOT NULL DEFAULT 'PENDING' CHECK (validity IN ('PENDING', 'VALID', 'INVALID')),
  carousel_show      boolean NOT NULL DEFAULT false,
  carousel_from      date,
  carousel_until     date,
  validated_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  validated_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (carousel_until IS NULL OR carousel_from IS NULL OR carousel_until >= carousel_from)
);
CREATE INDEX uauc_reports_created_idx ON uauc_reports (created_at DESC);
CREATE INDEX uauc_reports_user_idx ON uauc_reports (user_id, created_at);
CREATE INDEX uauc_reports_carousel_idx ON uauc_reports (carousel_show, carousel_from, carousel_until);
CREATE TRIGGER uauc_reports_touch BEFORE UPDATE ON uauc_reports FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE uauc_photos (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES uauc_reports(id) ON DELETE CASCADE,
  phase     text NOT NULL CHECK (phase IN ('before', 'after')),
  path      text NOT NULL,
  CONSTRAINT uauc_photos_phase_uq UNIQUE (report_id, phase)
);
