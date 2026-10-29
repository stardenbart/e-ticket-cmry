"use client";

// Panduan "Grow your Cow, Grow your Farm, Grow your Money" (dibuka saat memberi nama sapi & dari tombol Panduan).
import { createPortal } from "react-dom";
import { MooCoin } from "@/components/site/moo-coin";
type Catalog = {
  feeds: Record<string, { name: string; grade: string; price: number; kg: number; emoji: string; desc: string }>;
  medicine: { name: string; price: number; emoji: string; desc: string };
  outfits: Record<string, { name: string; price: number; aff: number; emoji: string }>;
  milk: readonly { ml: number; price: number }[];
  schedule: string[];
  stageDays?: number;
  stages?: readonly { name: string; day: number; idealKg: number }[];
};

export function GuideContent({ catalog }: { catalog: Catalog }) {
  const topMl = Math.max(...catalog.milk.map((m) => m.ml));
  const H = ({ children }: { children: React.ReactNode }) => <h3 className="font-hud mt-4 text-sm font-bold uppercase tracking-[0.14em] text-[#19e6ff]">{children}</h3>;
  return (
    <div className="text-sm leading-relaxed text-[#e6ecff]">
      <p>
        Main games → kumpulkan <b>poin</b> → poin jadi <b>
        <MooCoin /> Moo-coins
      </b> → rawat sapimu sampai jadi sapi paling bahagia, paling berat, dan penghasil susu terbaik se-Mooniverse!
      </p>
      <H>Sumber Moo-coins</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>TTS (sekali): modal awal 150 + 3 × skor, bonus kalau sempurna & cepat.</li>
        <li>Moordle (harian): tertebak di percobaan ke-1 = 120 koin … ke-6 = 30 koin, plus bonus cepat.</li>
        <li>Flappy, Dino, Ular, Balap: setiap poin ditukar koin dengan kurs per game (Flappy paling tinggi, Balap paling rendah). Tidak ada batas harian — main sebanyak apa pun, semua poin jadi koin.</li>
        <li>Perah susu tiap malam (tekan Perah Susu, ketuk ember 5×) — susu dijual otomatis jadi koin.</li>
      </ul>
      <H>Jadwal harian (WIB)</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {catalog.schedule.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <p className="mt-1 text-white/70">Lewat jadwal makan = sapi kelaparan: berat −2 kg dan afeksi turun.</p>
      <H>Pakan & lumbung</H>
      <p className="mt-1">
        Beli pakan kapan saja di <b>Lumbung Pakan</b> — stoknya tersimpan. Saat memberi makan, pilih pakannya lalu <b>Pakai stok</b> atau <b>Beli & beri</b>. Tidak ada batas berat.
      </p>
      <ul className="mt-1 space-y-1">
        {Object.values(catalog.feeds).map((f) => (
          <li key={f.name}>
            {f.emoji} <b>{f.name}</b> ({f.grade}) — <MooCoin /> {f.price}, +{f.kg} kg. {f.desc}
          </li>
        ))}
      </ul>
      <H>Tumbuh & berat ideal</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>
          Tahap sapi mengikuti <b>umur</b>, bukan berat: Pedet → <b>Remaja</b> setelah {catalog.stageDays ?? 3} hari → <b>Dewasa</b> setelah {2 * (catalog.stageDays ?? 3)} hari.
        </li>
        <li>
          Berat ideal: Remaja {catalog.stages?.[1]?.idealKg ?? 120} kg, Dewasa {catalog.stages?.[2]?.idealKg ?? 240} kg. Di bawahnya sapi <b>kurang gizi</b> — afeksi turun tiap jadwal makan dan lebih mudah sakit.
        </li>
        <li>Susu baru bisa diperah saat sapi sudah Dewasa.</li>
      </ul>
      <H>Kebersihan & kesehatan</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>Setiap makan, sapi pup 💩. Makin lama dibiarkan, makin mudah sakit — ketuk pupnya di kandang (atau tombol Bersihkan), gratis kapan saja.</li>
        <li>Sapi sakit 🤒 tidak mau makan, tidak menghasilkan susu, dan beratnya turun lebih cepat (−4 kg per jadwal).</li>
        <li>
          {catalog.medicine.emoji} <b>{catalog.medicine.name}</b> — <MooCoin /> {catalog.medicine.price}. {catalog.medicine.desc}
        </li>
      </ul>
      <H>Afeksi (1–5 ♥)</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>Naik: makan tepat waktu, kandang dibersihkan, dielus (ketuk sapinya) sekali sehari, main game hari itu, aksesori baru.</li>
        <li>Turun: kelaparan, sakit, kandang penuh kotoran, dan rindu (−1 tiap hari).</li>
      </ul>
      <H>Susu</H>
      <p className="mt-1">
        Susu hanya bisa diperah saat sapi sudah <b>Dewasa</b>. Kualitasnya selalu yang terbaik — yang beda cuma <b>kuantitasnya (ml)</b>. Makin banyak hati, makin besar peluang kuantitas yang keluar banyak.
      </p>
      <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-xs">
        {catalog.milk.map((m) => (
          <div key={m.ml} className={`rounded-lg border p-1.5 ${m.ml === topMl ? "border-[#ff2e9f] text-[#ffb3dc]" : "border-white/15"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/images/ternak/susu-${m.ml}.webp`} alt="" className="mx-auto mb-1 h-12 w-auto" />
            <b className="block text-base">{m.ml} ml</b>
            <span className="block text-white/60">
              <MooCoin /> {m.price}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-white/80">
        ✨ <b>{topMl} ml</b> (kuantitas tertinggi) sangat jarang keluar: syaratnya sapi Dewasa, 5 ♥, sehat, dan makan Konsentrat Supernova dua kali hari itu. Tetap adil — setelah 7 hari memenuhi syarat tanpa dapat {topMl} ml, panen berikutnya pasti dapat {topMl} ml.
      </p>
      <H>Butik Aksesori</H>
      <p className="mt-1">
        {Object.values(catalog.outfits).map((o, i) => (
          <span key={o.name}>
            {i > 0 && " · "}
            {o.emoji} {o.name} (<MooCoin /> {o.price.toLocaleString("id-ID")}, +{o.aff} afeksi)
          </span>
        ))}
        . Dipakai satu per satu dan bisa diganti kapan saja. Mahal — jangan sampai tidak bisa beli obat!
      </p>
      <H>Juara</H>
      <p className="mt-1">Peringkat: jumlah hati → berat sapi → total susu → siapa yang lebih dulu mencapainya. Setelah periode games berakhir, kondisi sapi dibekukan dan 3 juara diumumkan di hari H acara.</p>
    </div>
  );
}

export function FarmGuide({ catalog, onClose }: { catalog: Catalog; onClose: () => void }) {
  // Portal ke document.body: dialog ini dipakai di dalam <main class="relative z-10"> milik layout situs, yang
  // membuat stacking context sendiri — z-50 di sini saja tidak akan pernah menang melawan header (z-40) yang jadi
  // SIBLING dari <main>, berapa pun z-index di dalamnya. Portal memindahkan dialog keluar dari context itu.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(5,2,18,.85)] p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label="Panduan beternak" className="relative max-h-[88vh] w-full max-w-lg overflow-auto rounded-2xl border-2 border-[#19e6ff] bg-[#150b35] p-5 shadow-[0_0_24px_rgba(25,230,255,.4)]">
        <button type="button" aria-label="Tutup" onClick={onClose} className="absolute right-3 top-2 text-2xl text-white">
          ×
        </button>
        <h2 className="mv-title text-xl">Panduan Peternak</h2>
        <GuideContent catalog={catalog} />
        <button type="button" onClick={onClose} className="mt-4 block w-full rounded-[10px] bg-[#ff2e9f] p-3 font-extrabold text-white shadow-[0_0_14px_rgba(255,46,159,.6)]">
          Siap beternak!
        </button>
      </div>
    </div>,
    document.body,
  );
}
