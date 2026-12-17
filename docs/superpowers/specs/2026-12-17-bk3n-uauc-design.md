# BK3N 2027 "The Order of Safety" — Daily UAUC (desain)

Tanggal: 17 Desember 2026 · Status: menunggu persetujuan akhir

## Intent

Mooniverse (CMD Employee Gathering 2026) berlanjut menjadi website Bulan K3 Nasional 2027 bertema *The Order of Safety*.
Fitur pertama: **Daily UAUC** — karyawan melaporkan *Unsafe Action / Unsafe Condition* yang mereka temukan.

Tujuan utama (keputusan user): **laporan bahaya nyata yang berkualitas untuk HSE**, bukan sekadar jumlah partisipasi.
Pop-up harian hanya mengingatkan dan memberi kesempatan; tetap bisa ditutup.

## Goals

1. Pop-up harian bagi karyawan yang login, berisi form UAUC; bisa ditutup.
2. Form dengan data otomatis dari akun (nama, business unit, departemen, WhatsApp).
3. Poin individu + poin house (house = grup departemen) dengan **bobot sesuai jumlah karyawan** house.
4. Menu validasi HSE: daftar temuan (20 per halaman), detail, status, validitas, tayang di carousel beranda + periode tayang.
5. Endpoint data carousel untuk dipakai tim lain.

## Non-goals (fase ini)

- Integrasi dengan SaTSet. SaTSet (modul pelaporan CMD Operation) hanya **acuan** bentuk pelaporan; laporan UAUC diinput dan disimpan di Mooniverse saja (keputusan user).

- Fase "cracking" & countdown beranda, carousel beranda (tim lain).
- QR multi-event & event apply (poin 5 brief), Goodness Challenge (poin 6) — brainstorm terpisah nanti.
- Leaderboard/hourglass house di halaman peserta (data & perhitungannya disiapkan, tampilannya nanti).
- Autocorrect buatan sendiri — memakai autocorrect keyboard & spellcheck browser.
- Blur wajah otomatis pada foto.

## Anti-goals

- Tampilan "ala AI" (gradien ungu generik, kartu kaca seragam, emoji, ikon serba-bulat). Wajib mengikuti identitas BK3N.
- Mempermalukan orang: form fokus pada kondisi/perilaku, bukan nama pelaku.
- Mendorong karyawan masuk area berbahaya demi foto/poin.
- Mengganggu karyawan yang sudah melapor hari itu (pop-up tidak muncul lagi).

## Constraints

- Dibangun **di dalam aplikasi Mooniverse yang ada** (Next.js 16 App Router, PostgreSQL, Redis, worker outbox, podman di server bersama, publik via Cloudflare Tunnel). Lihat `AGENTS.md`: baca `node_modules/next/dist/docs/` sebelum menulis kode Next.js.
- Akun & data karyawan sudah ada: `users` (nama, `phone`, `nik`), `employees` (`dept`, `category` CMD/OS/VIP). WhatsApp disimpan ke `users.phone` (format & validasi `validatePhone` yang sudah ada).
- Upload gambar memakai pola admin media (`sharp`: rotate, resize, webp). **Bukan** di `/media` publik — foto temuan internal, dilayani lewat route yang wajib login.
- Pop-up di `(site)/layout.tsx` hanya sebagai komponen klien + `createPortal(document.body)` (layout itu punya stacking context; dan dilarang `redirect()` lintas-halaman dari layout — pelajaran bug `/ganti-password`).
- Mobile-first: mayoritas karyawan plant memakai ponsel. Kebijakan GMP soal kamera di area produksi berlaku.

## Approaches

1. **Di dalam aplikasi Mooniverse** — *dipilih user.* Akun, NIK, dept, no. HP, upload, admin, server sudah ada; data form terisi otomatis; poin langsung tersambung ke house.
2. Aplikasi baru membaca DB yang sama — ditolak: login, upload, admin dibangun ulang; dua sistem dirawat.
3. Google/MS Forms — ditolak: tidak bisa autofill dari akun, tanpa pop-up harian, tidak tersambung ke poin.

## Desain

### Identitas visual (dari Grand Design Visual + aset)

- Warna: Midnight navy `#101D32` (latar), Antique gold `#D7A84E` (judul/aksen), Warm ivory `#F4E8D3` (ruang baca/form), Feather brown `#98623F`, Safety yellow `#F7C541` (CTA/APD), Industrial teal `#315C5B` (aksen sekunder).
- Font: **Pirata One** (display, dipakai hemat: judul besar), **Cinzel** (subjudul/label seremonial), **Plus Jakarta Sans** (UI & isi; sudah self-hosted). Pirata One & Cinzel di-self-host (`next/font/local`, `src/fonts`) — `next/font/google` merusak build Docker.
- Maskot **Burhan** (burung hantu penyihir) membawa surat di pop-up. Crest 8 house dari `Department Icon.jpeg`.
- Karakter halaman: form di atas kertas ivory (parchment ringan, bukan tekstur tebal) di atas latar navy; label emas berhuruf Cinzel; tombol utama kuning safety. Tema dibatasi pada halaman/komponen BK3N (class `theme-order`), tidak mengubah tampilan Mooniverse lain.
- Aset: crest & maskot perlu versi **PNG transparan** dari tim desain (file sekarang berlatar putih/abu). Sementara: crest dipotong per kotak dan ditampilkan dalam bingkai bulat berlatar navy.

### House (grup departemen)

Tabel `houses` (8 baris) + `dept_houses (dept → house)` sebagai peta **bawaan**, ditambah `employee_houses (ident → house)` sebagai **override per karyawan** yang diatur admin (keputusan user: admin bisa mengeluarkan atau memasukkan karyawan tertentu, mis. ke/dari Office). House karyawan = override bila ada, kalau tidak dari dept. Admin mengatur override di Data Karyawan (kolom House, dropdown) dan melihat daftar dept yang belum terpetakan. Peta bawaan awal (usulan, dikonfirmasi HSE):

| House | Departemen (`employees.dept`) |
|---|---|
| Production CMD 1 | Production 1 |
| Production CMD 2 | Production 2 |
| Production CMD 3 | Production 3 |
| Quality Control | Quality Control, Quality Assurance |
| Office | Finance, Accounting & Tax; HR Development Business Unit; IT & Digital Transformation; Legal; Performance Excellence; Manufacture; Research & Innovation; Business Development; Corporate; International Market; Supply Chain Finance |
| HRGA & Security | HRGA Operation; HR & GA |
| Engineering, Project & Maintenance | Engineering; Engineering-Project; Engineering/Utility Building; Maintenance |
| PPIC, Dairy Service & Warehouse | Production Planning & Inventory Control; Dairy Service; Warehouse |

Belum terpetakan (perlu keputusan HSE): `Blow Moulding` (9 OS), `Production` (2 OS), `Guest`. Departemen tanpa house tetap bisa melapor; poinnya tercatat individu tetapi tidak masuk skor house sampai dipetakan.

### Skor house berbobot (keputusan user)

House dengan karyawan sedikit tidak boleh kalah hanya karena jumlah orang.

- **Skor per bagian event = total poin anggota CMD + OS dari bagian itu ÷ jumlah karyawan CMD + OS house itu × 100** ("poin per 100 karyawan"). UAUC adalah bagian pertama.
- **Skor total house = Σ (bobot bagian × skor per bagian)** (keputusan user: poin akan masuk dari bagian event lain, dan tiap bagian punya bobot). Bobot disimpan di tabel `point_segments (segment, label, weight)`; saat ini hanya `UAUC` dengan bobot 1. Setiap `source` di ledger milik satu `segment`.
- Penyebut = semua karyawan CMD + OS di Data Karyawan yang dept-nya masuk house tersebut — **bukan** hanya yang punya akun atau yang melapor, supaya house tidak diuntungkan oleh karyawan yang pasif.
- *Keputusan saya:* tabel `houses` punya kolom `headcount_override` (opsional). Kosong = hitung dari Data Karyawan; diisi HSE bila Data Karyawan tidak lengkap untuk 2027 (karyawan baru, di luar daftar Gathering). Departemen baru/berganti nama dari import atau sinkron SaTSet otomatis berstatus "belum terpetakan" dan ditandai di admin.
- Karyawan VIP boleh melapor dan mendapat poin individu, tetapi **tidak** dihitung di pembilang maupun penyebut skor house (brief: bobot dari CMD + OS). *Keputusan saya — koreksi bila VIP juga harus menyumbang.*
- Poin memakai **ledger** (`points_ledger`: user, ident, house saat itu, sumber, ref, poin) — satu tempat untuk semua aktivitas BK3N berikutnya (Goodness Challenge, dll.). House disalin saat poin dicatat agar pindah dept tidak menggeser riwayat.

Contoh: Office 60 orang, 120 poin → 200 per 100 karyawan. Production CMD 3 359 orang, 500 poin → 139. Office unggul.

### Poin UAUC (sementara, menunggu konfirmasi HSE)

- **+5** saat laporan dikirim — dihitung untuk **3 laporan pertama per hari (WIB)**; laporan berikutnya tetap masuk tanpa poin.
- **+20** saat HSE menandai **Valid** (bonus sekali per laporan; dicabut bila kemudian diubah ke Tidak valid).
- Angka di satu file konstanta (`shortcut:` diberi komentar) sampai HSE memutuskan.

### Periode event (*keputusan saya*)

Satu baris pengaturan `bk3n_settings (uauc_start_at, uauc_end_at)` yang diubah admin (pola sama dengan `game_settings`). Di luar periode: pop-up tidak muncul, form menolak kiriman, poin tidak dicatat. Mencegah pop-up tampil saat fase "cracking"/countdown tim lain dan poin dari luar periode ikut menentukan juara.

### Pop-up harian

- Muncul untuk user ATTENDEE yang login & tertaut ke data karyawan, **sekali per hari (WIB)**, di halaman situs mana pun (kecuali form UAUC itu sendiri, `/ganti-password`, halaman login).
- Tidak muncul bila hari itu sudah melapor (server memberi flag) atau sudah ditutup hari itu (`localStorage`, kunci per tanggal).
- Isi: Burhan membawa surat, judul "Daily UAUC" + satu kalimat ajakan, dua tombol: **Report now / Lapor sekarang** (membuka form sebagai sheet penuh di ponsel, dialog lebar di desktop) dan **Later / Nanti** (tutup). Tombol × dan Esc juga menutup.

### Form UAUC

Judul field bahasa Inggris, sub-judul Indonesia, petunjuk singkat di bawahnya.

| Field | Isi | Aturan |
|---|---|---|
| Name / Nama | otomatis dari akun | hanya-baca |
| Business Unit / Unit Bisnis | CMD / OS dari `employees.category` | hanya-baca; VIP memilih CMD/OS |
| Department / Departemen | otomatis dari data karyawan (+ crest house) | hanya-baca |
| WhatsApp No. / No. WhatsApp | dari `users.phone` | wajib; bila kosong diisi sekali dan disimpan ke akun; bisa diubah |
| Finding Type / Jenis Temuan | Unsafe Action / Unsafe Condition | wajib; kartu pilihan berikon + contoh singkat |
| Finding Description / Deskripsi Temuan | teks bebas | wajib, 20–1.000 karakter; `spellcheck`, `autocorrect` keyboard aktif |
| Finding Location / Lokasi Temuan | teks bebas | wajib, 3–200 karakter; spellcheck aktif |
| Suggested Control / Usulan Pengendalian ("Apakah ada pengendalian yang dapat dilakukan…?") | teks bebas | opsional, ≤ 1.000 |
| Documentation / Dokumentasi | foto **Before** dan **After** | opsional; **1 foto Before + 1 foto After** (keputusan user), ≤ 10 MB, JPG/PNG/HEIC→webp ≤ 1.600 px, EXIF/GPS dibuang |
| Is it an improvement? / Apakah pengendalian ini improvement? | Ya / Tidak | tampil hanya bila Suggested Control diisi atau ada foto After; Ya → tautan ke **sumbangsarancimory.web.id** (tab baru) |

Pengingat keselamatan di atas tombol kirim: "Jangan memasuki area terlarang atau mendekati mesin berjalan demi foto. Fokus pada kondisi/perilaku, bukan nama orang."
Setelah kirim: layar terima kasih Burhan + "+5 poin untuk [house]" (atau "laporan tercatat" bila batas poin harian tercapai) + tautan "Laporan saya".

### Halaman peserta

- `/uauc` — form (versi halaman penuh, sama dengan isi pop-up) + **Laporan saya**: daftar laporan sendiri dengan status (Open / In-progress / Closed) dan validitas.

### Menu validasi HSE (dikerjakan dalam rencana yang sama, setelah form & pop-up — keputusan saya; bonus +20 baru berjalan setelah menu ini ada)

- `/admin/uauc` — grid kartu 20 per halaman: foto pertama, jenis temuan, deskripsi (dipotong), lokasi, nama pelapor, dept/house, waktu, badge status. Filter: status, validitas, jenis, house, tanggal; cari teks.
- Klik kartu → detail: semua isi + foto before/after (lightbox).
- Aksi: **Status** Open → In-progress / Closed; **Validitas** Pending / Valid / Tidak valid (memicu/mencabut bonus poin); **Carousel** Show / Do not show, dengan **tanggal mulai** (default hari validasi) dan **tanggal selesai** (default +7 hari), bisa diperpanjang.
- Semua perubahan tercatat di `audit_log`.
- Akses: Event Admin & Super Admin (PIC HSE memakai akun Event Admin untuk sekarang). *Keputusan saya:* role khusus HSE (hanya menu UAUC) belum dibuat; Event Admin bisa melihat seluruh panel admin. Tambahkan role baru bila HSE tidak boleh melihat data lain.

### Data carousel untuk tim lain

`GET /api/uauc/carousel` — **wajib login** (keputusan user: carousel tampil terbuka untuk semua karyawan yang sudah login, tidak untuk pengunjung tanpa login). Isi: temuan yang Show dan tanggal hari ini dalam periode tayang: id, jenis, deskripsi, lokasi, house, foto (URL lewat route berlogin), tanggal. Nama pelapor ikut ditampilkan (hanya untuk yang login); bisa dimatikan bila HSE ingin anonim. Tim carousel menampilkan blok ini hanya bila user login.

### Data (migration baru)

- `houses (id, name, short_name, crest, color, sort_order)`, `dept_houses (dept PK, house_id)`.
- `uauc_reports (id, user_id, ident, reporter_name, business_unit, dept, house_id, phone, kind, description, location, control_suggestion, is_improvement, status, validity, carousel_show, carousel_from, carousel_until, validated_by, validated_at, created_at, updated_at)`.
- `uauc_photos (id, report_id, phase before|after, path)`, unik per `(report_id, phase)`.
- `employee_houses (ident PK, house_id, set_by, set_at)`; `point_segments (segment PK, label, weight)`.
- `points_ledger (id, user_id, ident, house_id, source, ref_id, points, created_at)`, unik per `(source, ref_id)`.
- Foto di `storage/uploads/uauc/…`; dilayani `GET /api/uauc/photos/:id` (wajib login; peserta hanya foto laporannya sendiri, admin semua; foto carousel untuk semua yang login).

## Diserahkan ke builder

- Struktur komponen, animasi pop-up (halus, menghormati `prefers-reduced-motion`), detail layout responsif.
- Batas ukuran upload server-side & rate limit pengiriman (mengikuti pola `rate-limit.ts`).
- Penamaan route/API selain yang disebut di atas.

## Keputusan terbuka (HSE)

1. Angka poin final (sementara +5 kirim, +20 valid).
2. Peta dept → house untuk Blow Moulding, Production, Guest, dan Research & Innovation.
3. VIP menyumbang ke skor house atau tidak.
4. Nama pelapor tampil di carousel atau anonim.
