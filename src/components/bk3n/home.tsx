import Link from "next/link";
import { OrderCountdown } from "./order-countdown";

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
