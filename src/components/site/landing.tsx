// Bagian landing page event utama (beranda): tentang acara dan sorotan.
import type { EventRow } from "@/lib/events";
import { fmtDate, fmtTime } from "@/lib/format";
import { CalIcon, PinIcon } from "./event-card";
import { FrameTitle, MvImg } from "./ornaments";

/** Ringkasan deskripsi (teks polos) untuk landing page. */
export function excerpt(html: string, max = 260) {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max
    ? `${text.slice(0, max).replace(/\s+\S*$/, "")}…`
    : text;
}

/** Tentang acara. Tanpa panel tiket: alur klaim (antrean, Tiket Saya) tidak ada lagi di versi ini. */
export function About({ e }: { e: EventRow }) {
  return (
    <section
      id="acara"
      aria-labelledby="acara-title"
      className="relative scroll-mt-24 overflow-hidden pt-20 sm:pt-24"
    >
      <div className="relative mx-auto max-w-6xl px-4">
        <FrameTitle sub="Rayakan keseruan-Moo bersama CMD Plant Sentul">
          <span id="acara-title">Tentang Acara</span>
        </FrameTitle>

        <div className="mx-auto mt-12 max-w-3xl">
          <div className="mv-reveal min-w-0 space-y-6">
            <div className="mv-card relative overflow-hidden p-6 sm:p-8">
              <p className="font-hud text-sm font-bold uppercase tracking-[0.2em] text-[#9afcff]">
                ✦ {e.event_type} · by Cimory
              </p>
              <h3 className="mv-neon mt-3 pr-16 text-xl leading-snug sm:text-2xl">
                {e.name}
              </h3>
              <p className="mt-4 text-[15px] leading-relaxed text-[#e3edfa]">
                {excerpt(e.description)}
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <Info icon={<CalIcon />} title="Tanggal & waktu">
                  <p className="font-semibold text-white">
                    {fmtDate(e.start_at, e.timezone)}
                  </p>
                  <p className="text-sm text-[#d3e2f5]">
                    {fmtTime(e.start_at, e.timezone)} –{" "}
                    {fmtTime(e.end_at, e.timezone)}
                  </p>
                </Info>
                <Info icon={<PinIcon />} title="Lokasi">
                  <p className="font-semibold text-white">{e.venue}</p>
                  <p className="text-sm text-[#d3e2f5]">{e.city}</p>
                </Info>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Info({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-lg border border-[#9afcff]/25 bg-[#020a17]/60 p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#9afcff] to-[#f714f7] text-[#062a52]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-hud text-xs font-bold uppercase tracking-[0.16em] text-[#9afcff]">
          {title}
        </p>
        {children}
      </div>
    </div>
  );
}

const HIGHLIGHTS: {
  icon: "boltNeon" | "crownNeon" | "heart" | "m";
  title: string;
  text: string;
}[] = [
  {
    icon: "boltNeon",
    title: "Konser Neon",
    text: "Panggung MOO dengan berbagai keseruan dan performance menarik.",
  },
  {
    icon: "heart",
    title: "Good Food Good Mood",
    text: "Area kuliner dan produk Cimory untuk seluruh karyawan.",
  },
  {
    icon: "crownNeon",
    title: "Photo Spot",
    text: "Menara MOO, blimp neon, dan maskot MOO siap jadi latar foto.",
  },
  {
    icon: "m",
    title: "Merchandise",
    text: "Setiap peserta akan mendapatkan merchandise dari acara.",
  },
];

/** Sorotan acara: kartu neon dengan ikon dari visual stock. */
export function Highlights() {
  return (
    <section
      aria-labelledby="sorotan"
      className="relative mx-auto max-w-6xl px-4 pt-24"
    >
      <FrameTitle icon="boltNeon">
        <span id="sorotan">Sorotan Acara</span>
      </FrameTitle>
      <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {HIGHLIGHTS.map((h, i) => (
          <li
            key={h.title}
            className="mv-card mv-reveal relative overflow-hidden p-6 text-center"
            style={{ transitionDelay: `${i * 70}ms` }}
          >
            <MvImg name={h.icon} className="mx-auto h-14 w-auto" />
            <h3 className="mv-neon mt-4 text-base">{h.title}</h3>
            <p className="mt-2 text-sm text-[#d3e2f5]">{h.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
