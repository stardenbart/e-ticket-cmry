# UAUC Admin: Pengaturan, Validasi, Impor/Ekspor, Laporan Visual — Implementation Plan

**Goal:** Pecah admin UAUC jadi Pengaturan + Validasi + Laporan, tambah impor data lama (Excel + ZIP foto → webp), ekspor Excel dengan foto before/after tertanam, dan laporan visual (PDF + PNG) meniru referensi HSE.

**Architecture:** Satu migrasi menambah `source` (FORM/IMPORT) dan `report_dept` di `uauc_reports`, melonggarkan `user_id`/panjang teks untuk impor, dan menambah tabel `uauc_report_depts` (kode HSE, STD/bulan, jumlah karyawan) + `uauc_dept_map` (dept Data Karyawan → kode HSE). Agregasi laporan murni (teruji) di `src/lib/bk3n/uauc-report.ts`; halaman laporan merender SVG 1600×1131 yang sama untuk cetak PDF (dialog cetak browser) dan PNG (SVG → canvas di browser, font di-embed). Impor: Excel diparse di server (pratinjau + token Redis, pola impor karyawan), ZIP dibuka di browser (jszip) lalu foto diunggah satu per satu ke server (melewati batas body 10 MB) dan dikonversi ke webp oleh `processUaucPhoto`.

**Tech Stack:** Next 16 App Router, postgres.js, zod, exceljs (baca/tulis + gambar), sharp (webp → jpeg untuk Excel), jszip (sudah terpasang via exceljs; dijadikan dependensi langsung), vitest.

**Spec:** Permintaan user 2026-12-23 + jawaban: foto impor = Excel + ZIP; departemen = daftar HSE diatur admin; impor tanpa poin; laporan visual = PDF dan PNG per halaman. Referensi: `C:\Users\USER\Downloads\UAUC Report Ref` (rekap 6 bulan per departemen UA/UC/Total + STD/Jumlah Kry, grafik follow-up per bulan, rekap periode per departemen + follow-up).

## Global Constraints

- Laporan impor: `source='IMPORT'`, tidak memberi/mencabut poin, tidak muncul di feed publik, tidak dihitung streak/status karyawan (user_id NULL; NIK disimpan di `ident`).
- Foto impor diproses `processUaucPhoto` (webp, maks 1600 px, EXIF dibuang); maks 10 MB per foto.
- Status tindak lanjut: OPEN / IN_PROGRESS / CLOSED ⇔ label laporan "Open / On Progress / Closed".
- Warna rekap bulanan: Total ≥ STD per bulan → hijau, < STD → merah; baris/kolom Jumlah biru (sesuai referensi).
- Semua halaman admin tetap wajib `EVENT_ADMIN`/`SUPER_ADMIN`; tanpa emoji di UI.
- Produksi tidak disentuh; deploy hanya ke staging.

## Review Focus

- File impor berisi kolom tanggal sebagai teks ("13/12/2026", "2026-12-13") maupun tanggal Excel asli → keduanya terbaca, zona WIB.
- Nama file foto di Excel beda huruf besar/kecil atau ada di subfolder ZIP → tetap cocok.
- Departemen yang belum dipetakan → masuk baris "Lainnya", tidak hilang dari total.
- Ekspor besar (ratusan laporan) → foto dikecilkan dulu agar file Excel tidak meledak.
- Impor ulang file yang sama → baris duplikat (tanggal+pelapor+deskripsi sama) dilewati, tidak tergandakan.

---

### Task 1: Migrasi 023 + pemetaan departemen
- Create `db/migrations/023_uauc_import_report.sql`: kolom `source`, `report_dept`, `imported_by`; `user_id` nullable dengan CHECK (FORM ⇒ user_id NOT NULL); CHECK panjang deskripsi/lokasi hanya untuk FORM; tabel `uauc_report_depts`, `uauc_dept_map` + seed 18 departemen referensi dan pemetaan awal.
- Feed & foto publik: hanya `source='FORM'`.
- Test: `tests/uauc-report.test.ts` (Task 2) memakai seed lewat fungsi murni; migrasi diverifikasi dengan `npm run migrate` di DB lokal.

### Task 2: Agregasi laporan (`src/lib/bk3n/uauc-report.ts`)
- `isoWeek(date: string): number`, `monthMatrix(rows, depts, months)`, `followUp(rows)`, `periodTable(rows, depts)`; `loadReportRows(from, to)` (SQL, dept = COALESCE(report_dept, map(dept), 'Lainnya')).
- Test dulu: hitung UA/UC/Total per dept per bulan, status STD (capai/belum), persentase follow-up, departemen tak terpetakan → "Lainnya", minggu ISO.

### Task 3: Impor
- `src/lib/bk3n/uauc-import.ts`: `parseUaucImport(buf, filename)` → baris tervalidasi + error per baris + nama foto; `commitUaucImport(rows, actorId)` → id laporan per baris (lewati duplikat); `attachImportPhoto(reportId, phase, buf)`.
- API: `POST /api/admin/uauc/import` (pratinjau / commit dengan token), `POST /api/admin/uauc/import/photo`, `GET /api/admin/uauc/import/template`.
- UI: dialog Impor di halaman Validasi — pilih Excel + ZIP, pratinjau (baris valid/error, foto cocok/hilang), proses dengan progress.
- Test dulu: alias header, parse tanggal teks & tanggal Excel, jenis UA/UC, status, validasi panjang, duplikat dalam file.

### Task 4: Ekspor Excel dengan foto
- `GET /api/admin/uauc/export?<filter>` → xlsx: semua kolom form + status/validitas/dept laporan + foto before/after (jpeg 240 px) tertanam di sel.
- Test: builder workbook untuk 1 baris berfoto menghasilkan 2 gambar di sheet.

### Task 5: Pecah halaman admin
- `/admin/uauc` = Validasi UAUC (daftar, filter, modal, tombol Impor & Ekspor Excel).
- `/admin/uauc/pengaturan` = Beranda & Hari H, Periode Daily UAUC, Departemen Laporan (STD, jumlah karyawan, pemetaan dept).
- `/admin/uauc/laporan` = Laporan visual.
- Sidebar: Validasi UAUC (exact), Laporan UAUC, Pengaturan UAUC.
- API departemen: `GET/PUT /api/admin/uauc/depts`.

### Task 6: Laporan visual
- `GET /api/admin/uauc/report?from&to` → data agregat.
- Komponen SVG: `RecapSheet` (6 bulan per halaman), `FollowUpSheet` (grafik per bulan), `PeriodSheet` (rekap periode). Pratinjau, "Unduh PDF" (window.print, @page landscape), "Unduh PNG" per halaman (SVG → canvas 2×, font Plus Jakarta Sans di-embed).
- Verifikasi visual dengan Playwright (screenshot tiap halaman) memakai data uji.

### Task 7: Verifikasi + deploy staging
- tsc, vitest, next build; smoke test impor (Excel + ZIP contoh), ekspor (buka xlsx, cek gambar), laporan PNG/PDF.
- Merge ke main, push, deploy staging (bukan produksi).
