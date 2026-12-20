"use client";

import { useEffect, useState } from "react";
import type { StatusDay } from "@/lib/bk3n/status";

const HEAD = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Kalender aktivitas bulan ini (Senin di kiri, Minggu kanan & redup). Ketuk hari untuk rinciannya. */
export function StreakCalendar({ label, days, lead, activeCount }: { label: string; days: StatusDay[]; lead: number; activeCount: number }) {
  const today = days.find((d) => d.today);
  const [sel, setSel] = useState<StatusDay | undefined>(today);
  const [pop, setPop] = useState(false);

  // Bintang hari ini "muncul" sekali per hari, bukan di setiap kunjungan.
  useEffect(() => {
    if (!today?.active) return;
    const key = `k3s-pop-${today.date}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    setPop(true);
  }, [today]);

  const offset = (lead + 6) % 7; // Senin = 0
  const counted = days.filter((d) => !d.future && !d.sunday).length;

  return (
    <div className="k3s-calbox">
      <div className="k3s-calhead">
        <p>{label}</p>
        <p className="count">
          <span className="dot" aria-hidden />
          {activeCount}/{counted} hari
        </p>
      </div>
      <div className="k3s-days" role="grid" aria-label={`Aktivitas ${label}`}>
        {HEAD.map((h, i) => (
          <span key={h} className={`hd${i === 6 ? " sun" : ""}`} role="columnheader">
            {h}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`e${i}`} aria-hidden />
        ))}
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            role="gridcell"
            aria-selected={sel?.date === d.date}
            aria-label={`${longDate(d.date)}${d.active ? ", aktif" : ""}`}
            className="day"
            data-active={d.active || undefined}
            data-today={d.today || undefined}
            data-future={d.future || undefined}
            data-sun={d.sunday || undefined}
            data-pop={(pop && d.today) || undefined}
            onClick={() => setSel(d)}
          >
            {d.active ? (
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M12 3.2l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.1l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z" />
              </svg>
            ) : (
              d.day
            )}
          </button>
        ))}
      </div>
      {sel && (
        <p className="k3s-daynote" aria-live="polite">
          <b>{longDate(sel.date)}</b>
          {" · "}
          {sel.future ? "Belum tiba" : sel.uauc ? `UAUC ✓ (${sel.uauc} laporan)` : sel.sunday ? "Hari libur streak" : "Belum ada tantangan"}
        </p>
      )}
    </div>
  );
}
