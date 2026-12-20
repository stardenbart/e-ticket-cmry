// Daftar event Bulan K3 (8–29 Januari 2027). Dipakai halaman /event dan dropdown navbar.
// Tanpa import server agar bisa dipakai komponen klien.

export type K3EventGroup = "harian" | "mingguan" | "daftar" | "segera";
export type K3EventAction =
  | { type: "link"; href: string; label: string }
  | { type: "signup" }
  | { type: "soon"; label: string };

export type K3Event = {
  key: string;
  title: string;
  short: string;
  group: K3EventGroup;
  icon: string;
  blurb: string;
  when: string;
  points?: string;
  action: K3EventAction;
};

export const K3_EVENT_DATES = "8–29 Januari 2027";

export const K3_EVENT_GROUPS: { group: K3EventGroup; label: string; note: string }[] = [
  { group: "harian", label: "Harian", note: "Kerjakan setiap hari untuk menjaga streak." },
  { group: "mingguan", label: "Mingguan", note: "Hadir bersama, absen dengan QR Anggota." },
  { group: "daftar", label: "Daftar sekarang", note: "Kuota disiapkan panitia sesuai pendaftar." },
  { group: "segera", label: "Segera hadir", note: "Detail diumumkan menjelang acara." },
];

export const K3_EVENTS: K3Event[] = [
  {
    key: "uauc",
    title: "Daily UAUC",
    short: "UAUC",
    group: "harian",
    icon: "M9 3.5h6v3H9zM7.5 5H5v15.5h14V5h-2.5M8.5 12l2 2 4-4M8.5 17h7",
    blurb: "Laporkan unsafe action dan unsafe condition yang kamu temui di area kerja. Laporan valid menambah poin House-mu.",
    when: "Setiap hari",
    points: "+5 per laporan (maks. 3 per hari), +20 bila valid",
    action: { type: "link", href: "/uauc", label: "Kirim laporan" },
  },
  {
    key: "goodness",
    title: "The Goodness Challenge",
    short: "Goodness",
    group: "harian",
    icon: "M8 4h8v4.5a4 4 0 0 1-8 0zM8 6H5.5a2.8 2.8 0 0 0 2.8 3.6M16 6h2.5a2.8 2.8 0 0 1-2.8 3.6M12 12.5v3.5M8.5 20.5h7M10 16h4v4.5h-4z",
    blurb: "Tantangan kebaikan kecil setiap hari: aksi aman, peduli rekan kerja, dan kebiasaan sehat.",
    when: "Setiap hari",
    action: { type: "soon", label: "Segera dibuka" },
  },
  {
    key: "riddles",
    title: "Safety Riddles",
    short: "Riddles",
    group: "harian",
    icon: "M10 4h4v1.5a1.5 1.5 0 0 0 3 0V4h3v6h-1.5a1.5 1.5 0 0 0 0 3H20v7h-6v-1.5a1.5 1.5 0 0 0-3 0V20H4v-7h1.5a1.5 1.5 0 0 0 0-3H4V4z",
    blurb: "Teka-teki K3 setiap hari. Jawab benar untuk menambah poin dan menjaga streak.",
    when: "Setiap hari",
    action: { type: "soon", label: "Segera dibuka" },
  },
  {
    key: "senam",
    title: "Move for More (Senam)",
    short: "Senam",
    group: "mingguan",
    icon: "M3 16.5c0-3.5 1.2-7.5 3.2-9.5l3 2.2c1.2.9 2.8.8 3.8-.2l.8-.8 4 4c2 .2 3.2 1.4 3.2 3.3v1H3zM3 19.5h18",
    blurb: "Senam pagi bersama setiap minggu. Absen dengan QR Anggota pribadimu di halaman Status.",
    when: "Setiap minggu · jadwal menyusul",
    action: { type: "link", href: "/status", label: "Buka QR Anggota" },
  },
  {
    key: "fun-walk",
    title: "Fun Walk",
    short: "Fun Walk",
    group: "daftar",
    icon: "M13.5 3.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM10.5 21l1.6-6 2.4 2.2V21M9.5 13.5l1.2-5.3 3.2 1.1 1.9 2.9h3M10.7 8.2 7.8 10.3 7 13.5",
    blurb: "Jalan santai bersama keluarga besar Cimory. Daftar dulu supaya panitia bisa menyiapkan perlengkapan.",
    when: "Tanggal menyusul",
    action: { type: "signup" },
  },
  {
    key: "first-aid",
    title: "First Aid Trials",
    short: "First Aid",
    group: "daftar",
    icon: "M4 8h16v11.5H4zM9 8V5h6v3M12 11v5.5M9.2 13.75h5.6",
    blurb: "Uji keterampilan P3K: pertolongan pertama, penanganan cedera, dan evakuasi.",
    when: "Tanggal menyusul",
    action: { type: "signup" },
  },
  {
    key: "lototo",
    title: "LOTOTO Competition",
    short: "LOTOTO",
    group: "segera",
    icon: "M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5",
    blurb: "Kompetisi prosedur isolasi energi (Lock Out, Tag Out). Detail diumumkan segera.",
    when: "Menyusul",
    action: { type: "soon", label: "Info segera" },
  },
  {
    key: "safety-voice",
    title: "Safety Voice",
    short: "Safety Voice",
    group: "segera",
    icon: "M4 10v4h3l7 4.5v-13L7 10zM17 9a4 4 0 0 1 0 6M19.5 6.8a7 7 0 0 1 0 10.4",
    blurb: "Suarakan pesan dan ide K3-mu. Detail diumumkan segera.",
    when: "Menyusul",
    action: { type: "soon", label: "Info segera" },
  },
];

export const SIGNUP_EVENT_KEYS = K3_EVENTS.filter((e) => e.action.type === "signup").map((e) => e.key);
