import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { UAUC_DAILY_POINT_CAP, UAUC_SUBMIT_POINTS, UAUC_VALID_BONUS } from "@/lib/bk3n/points";
import { STREAK_MILESTONE_DAYS, streakBonusPoints } from "@/lib/bk3n/streak";
import { K3_EVENT_DATES } from "@/components/bk3n/events/catalog";
import "./faq.css";

export const metadata: Metadata = { title: "FAQ" };
export const viewport: Viewport = { themeColor: "#101D32" };

type QA = { q: string; a: React.ReactNode };

const GROUPS: { id: string; title: string; items: QA[] }[] = [
  {
    id: "akun",
    title: "Akun & NIK",
    items: [
      { q: "Siapa yang bisa ikut Bulan K3?", a: "Semua karyawan Cimory yang terdaftar di data karyawan, baik karyawan CMD maupun OS (outsourcing). Bulan K3 Nasional 2027 wajib diikuti, jadi pastikan akunmu aktif." },
      {
        q: "Bagaimana format NIK yang benar?",
        a: (
          <>
            Karyawan CMD: <b>04.xxxx</b> (contoh 04.0018 atau 04.12345). Karyawan OS (outsourcing): <b>A1.xx.xxxx</b> (contoh A1.23.4567). x adalah angka; jumlah digit tiap NIK boleh berbeda. Tulis lengkap dengan titiknya. Kamu juga boleh memakai <b>NIK KTP</b> (16 digit) sebagai gantinya, cukup salah satu.
          </>
        ),
      },
      {
        q: "Bagaimana cara membuat akun?",
        a: (
          <>
            Tekan <b>Masuk</b> lalu pilih <b>Daftar</b>. Isi NIK, nama lengkap <b>HURUF KAPITAL sesuai Kartu Karyawan</b>, email aktif, dan password. Kartu Anggota-mu terisi saat mengetik, dan House-mu muncul setelah akun dibuat. Masukkan kode verifikasi yang dikirim ke email untuk mengaktifkan akun.
          </>
        ),
      },
      { q: "Nama saya ditolak padahal NIK benar?", a: "Nama harus sama dengan data karyawan (HURUF KAPITAL, sesuai Kartu Karyawan). Spasi ganda dan tanda baca seperti titik atau koma diabaikan, tetapi huruf atau kata yang berbeda tetap ditolak. Jika data karyawanmu keliru, hubungi panitia." },
      {
        q: "Lupa password?",
        a: (
          <>
            Buka <Link href="/lupa-password">Lupa password</Link>, masukkan email akunmu, lalu ikuti tautan yang dikirim ke email. Cek folder spam atau promosi bila email belum masuk.
          </>
        ),
      },
      {
        q: "Akun saya belum tertaut ke NIK?",
        a: (
          <>
            Buka <Link href="/profil">Profil</Link> dan isi NIK serta nama sesuai Kartu Karyawan. Tanpa NIK kamu belum punya House, QR Anggota, dan belum bisa mengirim laporan UAUC.
          </>
        ),
      },
    ],
  },
  {
    id: "poin",
    title: "Poin & House",
    items: [
      { q: "Apa itu House?", a: "House adalah tim gabungan beberapa departemen. Ada 8 House, masing-masing dengan lambangnya. House-mu ditentukan otomatis dari departemen di data karyawan dan tampil di Kartu Anggota serta halaman Status." },
      { q: "Bagaimana skor House dihitung?", a: "Skor House = total poin anggota ÷ jumlah karyawan House × 100. Jadi setiap orang menyumbang sama besar: House kecil tidak kalah hanya karena jumlah orangnya sedikit. Semua karyawan dihitung sebagai penyebut, jadi ajak rekan satu House untuk ikut." },
      { q: "Dari mana saya mendapat poin?", a: "Dari event harian (Daily UAUC, The Goodness Challenge, Safety Riddles), senam mingguan, dan bonus streak. Nilai poin tiap event diumumkan panitia; selama itu leaderboard ditandai sebagai klasemen sementara." },
      {
        q: "Apa itu streak?",
        a: `Streak adalah jumlah hari berturut-turut kamu mengerjakan minimal satu tantangan. Streak dihitung Senin sampai Sabtu; hari Minggu libur dan tidak memutus streak. Setiap ${STREAK_MILESTONE_DAYS} hari streak memberi bonus (+${streakBonusPoints(1)}, lalu +${streakBonusPoints(2)}, lalu +${streakBonusPoints(3)} poin).`,
      },
      {
        q: "Di mana saya melihat poin dan peringkat?",
        a: (
          <>
            Di <Link href="/status">Status</Link>: total poin, rincian per event, kalender streak, dan sumbanganmu untuk House. Peringkat semua House dan peringkat pribadi ada di <Link href="/leaderboard">Leaderboard</Link>.
          </>
        ),
      },
    ],
  },
  {
    id: "uauc",
    title: "Daily UAUC",
    items: [
      { q: "Apa itu UAUC?", a: "Unsafe Action (tindakan tidak aman) dan Unsafe Condition (kondisi tidak aman) yang kamu temui di area kerja, misalnya tidak memakai APD atau lantai licin tanpa tanda. Melaporkannya membantu mencegah kecelakaan." },
      { q: "Berapa poin laporan UAUC?", a: `+${UAUC_SUBMIT_POINTS} poin per laporan, maksimal ${UAUC_DAILY_POINT_CAP} laporan berpoin per hari. Laporan yang divalidasi tim HSE mendapat tambahan +${UAUC_VALID_BONUS} poin. Kamu tetap boleh mengirim lebih dari ${UAUC_DAILY_POINT_CAP} laporan; laporan tambahan tetap ditindaklanjuti.` },
      { q: "Apakah wajib melampirkan foto?", a: "Tidak wajib, tapi sangat membantu tim HSE. Kamu bisa melampirkan foto sebelum dan sesudah perbaikan, masing-masing satu foto maksimal 10 MB." },
      {
        q: "Bagaimana saya tahu laporan saya ditindaklanjuti?",
        a: (
          <>
            Buka <Link href="/uauc">Daily UAUC</Link>. Di bagian Laporan saya terlihat status tiap laporan (Open, In-progress, Closed) dan hasil validasinya.
          </>
        ),
      },
    ],
  },
  {
    id: "event",
    title: "Event & QR Anggota",
    items: [
      {
        q: "Kapan Bulan K3 berlangsung dan apa saja eventnya?",
        a: (
          <>
            {K3_EVENT_DATES}. Semua event (harian, mingguan, yang perlu daftar, dan yang segera hadir) ada di halaman <Link href="/event">Event</Link>.
          </>
        ),
      },
      { q: "Apa fungsi QR Anggota?", a: "QR Anggota di halaman Status adalah tanda pengenal pribadimu untuk absen senam pagi mingguan dan acara Bulan K3 seperti Fun Walk. Setiap orang punya satu QR yang tidak berubah, jadi tidak perlu dibuat ulang." },
      { q: "Ponsel saya mati atau layar retak saat absen?", a: "Petugas dapat mencari datamu berdasarkan nama atau NIK. Tetap bawa Kartu Karyawan." },
      { q: "Bisakah QR saya dipakai orang lain?", a: "Tidak. QR terikat pada NIK-mu dan ditandatangani sistem, jadi tidak bisa diubah. Jangan bagikan tangkapan layar QR-mu; kehadiran yang tercatat adalah atas namamu." },
      { q: "Bagaimana cara mendaftar Fun Walk atau First Aid Trials?", a: "Buka halaman Event lalu tekan Daftar di kartu event tersebut. Kamu bisa membatalkan pendaftaran kapan saja sebelum acara dengan Batal daftar." },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="theme-order or-page k3f-page mx-auto max-w-3xl px-4 pb-16 pt-10 sm:pt-14">
      <header className="text-center">
        <h1 className="or-display or-title text-[2.8rem] sm:text-[3.6rem]">Pertanyaan Umum</h1>
        <p className="or-cinzel mt-1 text-sm font-bold text-[var(--or-gold)]">Bulan K3 Nasional 2027 · The Magic of Safety</p>
        <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs">
          <i />
        </div>
      </header>

      <nav className="k3f-jump" aria-label="Topik">
        {GROUPS.map((g) => (
          <a key={g.id} href={`#${g.id}`}>
            {g.title}
          </a>
        ))}
      </nav>

      {GROUPS.map((g, gi) => (
        <section key={g.id} id={g.id} className="k3f-group" aria-labelledby={`h-${g.id}`}>
          <h2 id={`h-${g.id}`}>{g.title}</h2>
          <div className="k3f-list">
            {g.items.map((f, i) => (
              <details key={f.q} className="k3f-item" open={gi === 0 && i === 0}>
                <summary>
                  <span>{f.q}</span>
                  <i aria-hidden />
                </summary>
                <div className="k3f-a">{f.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <p className="k3f-more">
        Pertanyaanmu belum terjawab? Hubungi panitia Bulan K3 atau tim HSE di area kerjamu.
      </p>
    </div>
  );
}
