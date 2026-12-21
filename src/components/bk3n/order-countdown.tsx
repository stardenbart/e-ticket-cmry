"use client";

import { splitDuration, useServerNow } from "@/components/site/use-server-now";

const pad = (n: number) => String(n).padStart(2, "0");

/** Countdown hari H Bulan K3 Nasional (angka Cinzel emas), tersinkron ke jam server. */
export function OrderCountdown({ target }: { target: string }) {
  const now = useServerNow(1000);
  const t = new Date(target).getTime();
  if (now != null && t - now <= 0) return <p className="or-cinzel text-2xl font-bold text-[var(--or-yellow)] sm:text-3xl">Hari H telah tiba</p>;
  const { d, h, m, s } = splitDuration(now == null ? 0 : t - now);
  const units: [string, string][] = [[now == null ? "--" : String(d).padStart(2, "0"), "Hari"], [pad(h), "Jam"], [pad(m), "Menit"], [pad(s), "Detik"]];
  return (
    <div className="flex justify-center gap-2.5 sm:gap-4" role="timer" aria-label={now == null ? "Menghitung" : `${d} hari ${h} jam ${m} menit ${s} detik lagi`}>
      {units.map(([v, label], i) => (
        <div key={label} className="flex items-start gap-2.5 sm:gap-4">
          <div className="flex flex-col items-center gap-2">
            <div className="or-count">
              <span key={v} className={now == null ? "opacity-40" : "flip-digit"}>{now == null ? "--" : v}</span>
            </div>
            <span className="or-cinzel text-[0.75rem] font-bold uppercase text-[var(--or-gold)] sm:text-xs">{label}</span>
          </div>
          {i < 3 && <span aria-hidden className="or-count-sep">:</span>}
        </div>
      ))}
    </div>
  );
}
