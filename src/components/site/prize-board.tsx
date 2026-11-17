"use client";

import { useEffect, useRef, useState } from "react";
import { IconGift, IconPlay, IconSlot, IconSparkles, IconTrophy } from "@/components/icons";

type Prize = { id: string; name: string; quantity: number; won: number };
type Cat = { id: string; name: string; is_grand: boolean; winners: number; pool: number; prizes: Prize[] };
type Winner = { id: string; category_id: string; category_name: string; name: string; dept: string; prize: string; drawn_at: string; me: boolean };
type Board = { event: { id: string; name: string } | null; categories: Cat[]; winners: Winner[] };

const POLL_MS = 5000;
const time = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).replace(".", ":");

/**
 * Papan hadiah real-time (polling 5 detik, berhenti saat tab tidak terlihat).
 * Admin: tombol "Mulai undian" per kategori → layar jackpot.
 */
export function PrizeBoard({ initial, isAdmin }: { initial: Board; isAdmin: boolean }) {
  const [b, setB] = useState<Board>(initial);
  const [filter, setFilter] = useState("");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [live, setLive] = useState(true);
  const known = useRef(new Set(initial.winners.map((w) => w.id)));

  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/prize", { cache: "no-store", credentials: "same-origin" });
          if (res.ok) {
            const d = (await res.json()) as Board;
            const added = d.winners.filter((w) => !known.current.has(w.id)).map((w) => w.id);
            d.winners.forEach((w) => known.current.add(w.id));
            if (added.length) setFresh(new Set(added));
            setB(d);
            setLive(true);
          } else setLive(false);
        } catch {
          setLive(false);
        }
      }
      if (!stop) t = setTimeout(tick, POLL_MS);
    };
    t = setTimeout(tick, POLL_MS);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, []);

  if (!b.event) {
    return <p className="rounded-2xl border border-[#9afcff]/40 bg-[#031726]/80 p-6 text-center text-[#dbe4ff]">Undian belum dimulai. Pantau terus halaman ini ya!</p>;
  }
  const mine = b.winners.filter((w) => w.me);
  const shown = b.winners.filter((w) => !filter || w.category_id === filter);

  return (
    <div className="space-y-8">
      <p className="flex items-center justify-center gap-2 text-sm font-semibold text-[#9afcff]">
        <span className={`size-2.5 rounded-full ${live ? "animate-pulse bg-[#39ff88]" : "bg-amber-400"}`} aria-hidden />
        {live ? "LIVE" : "Menghubungkan ulang…"} · {b.event.name}
      </p>

      {mine.length > 0 && (
        <div className="rounded-2xl border-2 border-[#ffe600] bg-[#ffe600]/10 p-5 text-center shadow-[0_0_24px_rgba(255,230,0,0.35)]" role="status">
          <p className="font-hud text-2xl font-bold uppercase tracking-[0.12em] text-[#ffe600]"><IconSparkles className="mr-2" /> Selamat, kamu menang!</p>
          {mine.map((w) => (
            <p key={w.id} className="mt-1 text-white">
              Hadiah: <b>{w.prize || "Hadiah"}</b>
            </p>
          ))}
          <p className="mt-2 text-sm text-[#dbe4ff]">Hubungi panitia untuk informasi lebih lanjut.</p>
        </div>
      )}

      {isAdmin && (
        <section className="rounded-2xl border border-[#f714f7]/50 bg-[#031726]/80 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-hud text-xl font-bold uppercase tracking-[0.12em] text-white"><IconSlot className="mr-2 text-[#f714f7]" /> Mulai undian</h2>
            <a href="/admin/undian" className="text-sm font-semibold text-[#9afcff] hover:underline">
              Kelola kategori, hadiah & peserta →
            </a>
          </div>
          {b.categories.length === 0 ? (
            <p className="text-[#dbe4ff]">Belum ada kategori undian.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {b.categories.map((c) => (
                <a
                  key={c.id}
                  href={`/admin/layar-undian/${c.id}`}
                  className="group rounded-xl border border-[#9afcff]/40 bg-[#020a17]/70 p-4 transition hover:border-[#f714f7] hover:shadow-[0_0_18px_rgba(247,20,247,0.4)]"
                >
                  <p className="font-hud text-lg font-bold uppercase tracking-wide text-white">{c.name}</p>
                  <p className="text-sm text-[#dbe4ff]">
                    Sisa peserta {c.pool} · {c.winners} pemenang
                  </p>
                  <p className="mt-3 inline-flex rounded-full bg-[linear-gradient(100deg,#f714f7,#9b2cf5_50%,#0827b5)] px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-white">
                    Mulai undian <IconPlay className="ml-1.5" size={12} />
                  </p>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Daftar hadiah per kategori hanya untuk admin; user biasa cukup melihat daftar pemenang. */}
      {isAdmin && (
      <section>
        <h2 className="font-hud mb-3 flex items-center gap-2 text-xl font-bold uppercase tracking-[0.12em] text-white">
          <IconGift className="text-[#ffe600]" /> Hadiah
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {b.categories.map((c) => (
            <div key={c.id} className={`rounded-2xl border bg-[#031726]/80 p-4 ${c.is_grand ? "border-[#ffe600]/70 shadow-[0_0_18px_rgba(255,230,0,0.2)]" : "border-[#9afcff]/40"}`}>
              <p className={`font-hud text-lg font-bold uppercase tracking-wide ${c.is_grand ? "text-[#ffe600]" : "text-[#9afcff]"}`}>{c.name}</p>
              {c.prizes.length === 0 ? (
                <p className="mt-1 text-sm text-[#dbe4ff]">Segera diumumkan</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {c.prizes.map((p) => {
                    const left = Math.max(0, p.quantity - p.won);
                    return (
                      <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className={`inline-flex items-center gap-1.5 text-white ${left === 0 ? "line-through opacity-60" : ""}`}>
                          <IconGift className="text-[#ffe600]" /> {p.name}
                        </span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${left === 0 ? "bg-white/10 text-[#dbe4ff]" : "bg-[#39ff88]/15 text-[#39ff88]"}`}>
                          {left === 0 ? "Habis" : `${left}/${p.quantity} tersisa`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-hud flex items-center gap-2 text-xl font-bold uppercase tracking-[0.12em] text-white">
            <IconTrophy className="text-[#9afcff]" /> Pemenang ({b.winners.length})
          </h2>
          {isAdmin && b.categories.length > 1 && (
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter kategori"
              className="rounded-full border border-[#9afcff]/50 bg-[#031726] px-4 py-2 text-sm font-semibold text-white"
            >
              <option value="">Semua kategori</option>
              {b.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-[#9afcff]/30 bg-[#031726]/80 p-6 text-center text-[#dbe4ff]">Belum ada pemenang.</p>
        ) : (
          <ul className="space-y-2">
            {shown.map((w) => (
              <li
                key={w.id}
                className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border bg-[#031726]/85 px-4 py-3 ${
                  w.me ? "border-[#ffe600]" : fresh.has(w.id) ? "animate-fade-up border-[#f714f7] shadow-[0_0_16px_rgba(247,20,247,0.45)]" : "border-[#9afcff]/25"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">
                    {w.name}
                    {w.me && <span className="ml-2 text-[#ffe600]">(kamu)</span>}
                  </p>
                  <p className="truncate text-sm text-[#dbe4ff]">
                    {w.dept || "—"}
                    {isAdmin && w.category_name ? ` · ${w.category_name}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-[#ffe600]">
                    <IconGift /> {w.prize || "—"}
                  </p>
                  <p className="text-xs text-[#dbe4ff]">{time(w.drawn_at)} WIB</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
