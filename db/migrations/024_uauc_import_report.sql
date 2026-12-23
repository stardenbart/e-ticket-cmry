-- Daily UAUC: impor data lama (tanpa akun, tanpa poin) + departemen laporan versi HSE untuk rekap/laporan visual.

-- Departemen laporan (kode HSE seperti di rekap HSE), diatur admin di Pengaturan UAUC.
CREATE TABLE uauc_report_depts (
  id            int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label         text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  std_per_month int NOT NULL DEFAULT 0 CHECK (std_per_month >= 0),
  headcount     int NOT NULL DEFAULT 0 CHECK (headcount >= 0),
  sort_order    int NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uauc_report_depts_label_uq ON uauc_report_depts (lower(label));

INSERT INTO uauc_report_depts (label, std_per_month, headcount, sort_order) VALUES
  ('MTC', 5, 27, 1), ('UTY & BLD', 5, 30, 2), ('WWTP', 4, 24, 3), ('Project', 4, 23, 4), ('TWH', 2, 8, 5),
  ('HRGA', 4, 21, 6), ('PRD CMD 1', 25, 145, 7), ('PRD CMD 2', 14, 84, 8), ('PRD CMD 3', 21, 121, 9),
  ('RnI', 4, 20, 10), ('QA', 2, 9, 11), ('QC', 19, 110, 12), ('DS', 1, 3, 13), ('PPIC', 2, 7, 14),
  ('Warehouse', 8, 44, 15), ('Manufacture', 2, 7, 16), ('PE', 1, 6, 17), ('FA & Tax', 3, 16, 18);

-- Departemen Data Karyawan → departemen laporan. Dept yang tidak dipetakan masuk "Lainnya" di laporan.
CREATE TABLE uauc_dept_map (
  dept           text PRIMARY KEY,
  report_dept_id int NOT NULL REFERENCES uauc_report_depts(id) ON DELETE CASCADE
);
INSERT INTO uauc_dept_map (dept, report_dept_id)
SELECT m.dept, d.id FROM (VALUES
  ('Production 1', 'PRD CMD 1'), ('Production 2', 'PRD CMD 2'), ('Production 3', 'PRD CMD 3'),
  ('Quality Control', 'QC'), ('Quality Assurance', 'QA'), ('HR & GA', 'HRGA'), ('HRGA Operation', 'HRGA'),
  ('Maintenance', 'MTC'), ('Warehouse', 'Warehouse'), ('Research & Innovation', 'RnI'),
  ('Finance, Accounting & Tax', 'FA & Tax'), ('Engineering-Project', 'Project'), ('Engineering/Utility Building', 'UTY & BLD'),
  ('Manufacture', 'Manufacture'), ('Production Planning & Inventory Control', 'PPIC'), ('Dairy Service', 'DS'),
  ('Performance Excellence', 'PE')
) AS m(dept, label) JOIN uauc_report_depts d ON d.label = m.label;

-- Laporan impor: tanpa akun (NIK di ident bila ada), tidak memberi poin, tidak tampil di feed.
ALTER TABLE uauc_reports
  ADD COLUMN source text NOT NULL DEFAULT 'FORM' CHECK (source IN ('FORM', 'IMPORT')),
  ADD COLUMN report_dept_id int REFERENCES uauc_report_depts(id) ON DELETE SET NULL,
  ADD COLUMN imported_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ALTER COLUMN user_id DROP NOT NULL,
  ADD CONSTRAINT uauc_reports_form_user_ck CHECK (source = 'IMPORT' OR user_id IS NOT NULL);

-- Batas panjang form tetap berlaku untuk laporan dari form; data lama bisa lebih pendek.
ALTER TABLE uauc_reports DROP CONSTRAINT uauc_reports_description_check;
ALTER TABLE uauc_reports DROP CONSTRAINT uauc_reports_location_check;
ALTER TABLE uauc_reports
  ADD CONSTRAINT uauc_reports_description_check CHECK (char_length(description) BETWEEN 1 AND 2000 AND (source = 'IMPORT' OR char_length(description) BETWEEN 20 AND 1000)),
  ADD CONSTRAINT uauc_reports_location_check CHECK (char_length(location) BETWEEN 1 AND 300 AND (source = 'IMPORT' OR char_length(location) BETWEEN 3 AND 200));

CREATE INDEX uauc_reports_source_created_idx ON uauc_reports (source, created_at);
