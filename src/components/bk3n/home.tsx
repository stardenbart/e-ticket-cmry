import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { uaucFeed } from "@/lib/bk3n/feed";
import { Bk3nFeed } from "./feed/feed";

// Cahaya kerlip yang melayang: posisi & tempo tetap (tanpa acak) agar render server = klien.
const FLIES: [number, number, number, number, number][] = [
  // [kiri %, atas %, ukuran px, durasi s, jeda s]
  [6, 72, 7, 17, 0], [14, 38, 5, 21, -6], [22, 84, 6, 19, -11], [31, 18, 5, 23, -3], [38, 64, 8, 18, -9],
  [46, 88, 5, 22, -14], [53, 30, 6, 20, -5], [61, 76, 7, 24, -2], [68, 14, 5, 19, -12], [74, 58, 6, 21, -7],
  [81, 82, 8, 18, -16], [88, 34, 5, 22, -4], [94, 66, 6, 20, -10], [10, 52, 5, 25, -18], [27, 46, 6, 19, -13],
  [57, 52, 5, 23, -8], [77, 26, 7, 20, -15], [90, 90, 5, 21, -1],
];

/**
 * Beranda Bulan K3 Nasional 2027: lanskap malam Cimory + logo event. Countdown hari H dilepas:
 * hitung mundurnya sekarang ada di stage retakan Bulan K3 (components/k3).
 * Gulir ke bawah (snap) ke feed: temuan UAUC yang VALID | Goodness Challenge.
 */
export async function Bk3nHome() {
  const loggedIn = !!(await currentUser());
  const feed = loggedIn ? await uaucFeed() : null;
  return (
    <div className="bk-home theme-order or-page -mb-24">
      <section className="bk-snap relative -mt-20 flex min-h-[100svh] items-center overflow-hidden" aria-labelledby="bk3n-title">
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
          <h1 id="bk3n-title" className="mx-auto w-[min(88vw,40rem,calc((100svh-16rem)*1.61))]">
            {/* Logo event (sama dengan logo setelah ledakan di stage retakan, supaya serah-terimanya menyatu). */}
            {/* eslint-disable-next-line @next/next/no-img-element -- logo statis dengan srcset sendiri */}
            <img
              src="/images/bk3n/bulan-k3-nasional-2027.webp"
              srcSet="/images/bk3n/bulan-k3-nasional-2027-480.webp 490w, /images/bk3n/bulan-k3-nasional-2027.webp 981w"
              sizes="(max-width: 640px) 88vw, 40rem"
              width={981}
              height={608}
              alt="Bulan K3 Nasional 2027 — The Magic of Safety"
              fetchPriority="high"
              className="block h-auto w-full [filter:drop-shadow(0_0.4rem_1.2rem_rgb(0_0_0/0.55))_drop-shadow(0_0_1.6rem_rgb(242_196_109/0.18))]"
            />
          </h1>
          <div className="mt-9 flex justify-center">
            <Link href="/uauc" className="or-btn or-btn-primary px-7">
              Laporkan Daily UAUC
            </Link>
          </div>
        </div>
        <a href="#bk-feed" className="bk-cue">
          Feed
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </section>
      <Bk3nFeed initial={feed} loggedIn={loggedIn} googleEnabled={env.GOOGLE_ENABLED} />
    </div>
  );
}
