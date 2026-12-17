import Link from "next/link";
import { OrderCountdown } from "./order-countdown";

// Cahaya kerlip yang melayang: posisi & tempo tetap (tanpa acak) agar render server = klien.
const FLIES: [number, number, number, number, number][] = [
  // [kiri %, atas %, ukuran px, durasi s, jeda s]
  [6, 72, 7, 17, 0], [14, 38, 5, 21, -6], [22, 84, 6, 19, -11], [31, 18, 5, 23, -3], [38, 64, 8, 18, -9],
  [46, 88, 5, 22, -14], [53, 30, 6, 20, -5], [61, 76, 7, 24, -2], [68, 14, 5, 19, -12], [74, 58, 6, 21, -7],
  [81, 82, 8, 18, -16], [88, 34, 5, 22, -4], [94, 66, 6, 20, -10], [10, 52, 5, 25, -18], [27, 46, 6, 19, -13],
  [57, 52, 5, 23, -8], [77, 26, 7, 20, -15], [90, 90, 5, 21, -1],
];

const fmtHDay = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Beranda Bulan K3 Nasional 2027: lanskap malam Cimory + countdown hari H (teks & font Grand Design). */
export function Bk3nHome({ hDay }: { hDay: Date | null }) {
  return (
    <div className="theme-order or-page -mb-24">
      <section className="relative -mt-20 flex min-h-[100svh] items-center overflow-hidden" aria-labelledby="bk3n-title">
        {/* eslint-disable-next-line @next/next/no-img-element -- latar statis dengan srcset sendiri */}
        <img
          src="/images/bk3n/nightscape-1672.webp"
          srcSet="/images/bk3n/nightscape-1080.webp 1080w, /images/bk3n/nightscape-1672.webp 1672w"
          sizes="100vw"
          alt=""
          aria-hidden
          fetchPriority="high"
          className="or-home-bg absolute inset-0 size-full object-cover object-[58%_center]"
        />
        <div aria-hidden className="or-home-veil absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {FLIES.map(([x, y, size, dur, delay], i) => (
            <span key={i} className="or-fly" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>
              <i style={{ animationDuration: `${(dur / 6).toFixed(1)}s`, animationDelay: `${(delay / 4).toFixed(1)}s` }} />
            </span>
          ))}
        </div>
        <div className="relative mx-auto w-full max-w-4xl px-4 pb-20 pt-32 text-center">
          <h1 id="bk3n-title" className="or-display or-title text-[4.2rem] leading-[0.92] sm:text-[6.5rem] lg:text-[7.5rem]">
            Bulan K3
            <br />
            Nasional 2027
          </h1>
          <p className="or-cinzel mt-3 text-lg font-bold text-[var(--or-gold)] sm:text-2xl">The Magic of Safety</p>
          <div aria-hidden className="or-rule mx-auto mt-6 max-w-sm">
            <i />
          </div>
          <p className="or-cinzel mt-6 text-sm font-bold uppercase text-[var(--or-ivory)]/85 sm:text-base">Menuju Hari H</p>
          <div className="mt-4">
            {hDay ? (
              <OrderCountdown target={hDay.toISOString()} />
            ) : (
              <p className="or-cinzel text-2xl font-bold text-[var(--or-ivory)] sm:text-3xl">Tanggal segera diumumkan</p>
            )}
          </div>
          {hDay && <p className="mt-4 text-sm text-[var(--or-ivory)]/80 sm:text-base">{fmtHDay.format(hDay).replace(" pukul ", " · ")} WIB</p>}
          <div className="mt-9 flex justify-center">
            <Link href="/uauc" className="or-btn or-btn-primary px-7">
              Laporkan Daily UAUC
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
