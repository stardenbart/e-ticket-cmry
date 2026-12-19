"use client";

import "./k3-auth.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { registerK3Stage } from "@/components/k3/stage-presence";

/**
 * Bulan K3 sign-in / sign-up: the night painting fills the screen and a drawer slides over it
 * (from the right on desktop, from the bottom on phones). A member card at the top of the
 * drawer fills in with the NIK and name as they are typed; after sign-up the House crest lands
 * on it. The close button is an X that, now and then, comes apart into two wands for a short duel.
 */

export type K3Joined = { name?: string; house: { name: string; crest: string } | null; verified: boolean; go: string };

const CelebrateCtx = createContext<((j: K3Joined) => void) | null>(null);
/** Inside the K3 drawer: show the welcome card instead of navigating straight away. */
export const useK3Celebrate = () => useContext(CelebrateCtx);

// Switching between /login and /daftar remounts the drawer: skip its entrance when that happens.
let lastUnmount = 0;

export function K3Auth({ mode, next, title, children }: { mode: "masuk" | "daftar"; next: string; title: string; children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const [nik, setNik] = useState("");
  const [name, setName] = useState("");
  const [joined, setJoined] = useState<K3Joined | null>(null);
  const drawer = useRef<HTMLElement>(null);
  const xBtn = useRef<HTMLButtonElement>(null);
  const lastType = useRef(-1e9);

  // Hide the site chrome (header, footer, help bubble) while this screen is up.
  useLayoutEffect(() => registerK3Stage(), []);

  useEffect(() => {
    const quick = performance.now() - lastUnmount < 1500;
    setInstant(quick);
    const t = setTimeout(() => setOpen(true), quick ? 0 : 60);
    return () => {
      clearTimeout(t);
      lastUnmount = performance.now();
    };
  }, []);

  useEffect(() => {
    if (!open || instant) return;
    const t = setTimeout(() => drawer.current?.querySelector<HTMLInputElement>("input:not([type=checkbox])")?.focus({ preventScroll: true }), 480);
    return () => clearTimeout(t);
  }, [open, instant]);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => router.push("/"), 260);
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [close]);

  // Live card: read the form fields by id (forms stay unaware of the card).
  const onInput = (e: React.FormEvent<HTMLElement>) => {
    lastType.current = performance.now();
    const t = e.target as HTMLInputElement;
    if (t.id === "nik" || t.id === "identifier") setNik(t.value.includes("@") ? "" : t.value.trim());
    if (t.id === "fullName") setName(t.value.trim().toUpperCase());
  };

  useXDuel(xBtn, open && !joined, lastType);

  const qs = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  const shownName = joined?.name ?? name;
  const crest = joined?.house?.crest;

  return (
    <div className="k3-auth" data-open={open || undefined} data-instant={instant || undefined}>
      <div className="k3a-scene" aria-hidden>
        <img
          className="k3a-bg"
          src="/images/bk3n/nightscape-1672.webp"
          srcSet="/images/bk3n/nightscape-1080.webp 1080w, /images/bk3n/nightscape-1672.webp 1672w"
          sizes="100vw"
          alt=""
          fetchPriority="high"
        />
        <Fireflies />
        <img className="k3a-logo" src="/images/bk3n/bulan-k3-nasional-2027.webp" srcSet="/images/bk3n/bulan-k3-nasional-2027-480.webp 480w, /images/bk3n/bulan-k3-nasional-2027.webp 981w" sizes="(min-width: 900px) 560px, 54vw" width={981} height={608} alt="" />
      </div>
      <div className="k3a-scrim" onClick={close} aria-hidden />

      <section ref={drawer} className="k3a-drawer" aria-labelledby="k3a-title" onInput={onInput}>
        <div className="k3a-grab" aria-hidden />
        <div className="k3a-bar">
          <button ref={xBtn} type="button" className="k3a-x" onClick={close} aria-label="Tutup">
            <span className="s s1"><i /></span>
            <span className="s s2"><i /></span>
            <span className="spark" />
          </button>
        </div>

        <div className="k3a-card" aria-hidden>
          <div className="hd">
            <img src="/images/bk3n/k3-logo-96.webp" width={96} height={96} alt="" />
            <p>KARTU ANGGOTA<span>BULAN K3 NASIONAL 2027</span></p>
          </div>
          <div className="bd">
            <p className={`nm${shownName ? "" : " empty"}`}>{shownName || "NAMA KAMU"}</p>
            <p className={`nk${nik ? "" : " empty"}`}>{nik || "04.•••••"}</p>
          </div>
          <div className="ft">
            <small>THE MAGIC OF SAFETY</small>
            <div className="slot">
              {crest ? (
                <img key={crest} src={crest} alt="" />
              ) : (
                <>
                  <svg viewBox="0 0 82 100">
                    <path d="M41 3 L78 14 V52 C78 76 60 90 41 97 C22 90 4 76 4 52 V14 Z" fill="rgb(10 20 36 / 0.5)" stroke="#d7a84e" strokeWidth="1.6" strokeDasharray="4 3" />
                  </svg>
                  <b>?</b>
                </>
              )}
            </div>
          </div>
        </div>

        {joined ? (
          <div className="k3a-done" role="status">
            <h1 id="k3a-title" className="k3a-h">{joined.house ? `Selamat bergabung, House ${joined.house.name}!` : "Selamat bergabung!"}</h1>
            <p className="k3a-sub">
              {joined.verified ? "Akunmu sudah aktif. Kartu Anggota tersimpan di akunmu." : "Akunmu sudah dibuat. Masukkan kode verifikasi yang dikirim ke email untuk mengaktifkannya."}
            </p>
            <button type="button" className="k3a-go" onClick={() => { router.push(joined.go); router.refresh(); }}>
              {joined.verified ? "LANJUT" : "MASUKKAN KODE"}
            </button>
          </div>
        ) : (
          <>
            <p className="k3a-note">
              {mode === "masuk" ? "Selamat datang kembali. Masuk sebelum hari H supaya tidak antre." : "Kartumu terisi saat kamu mengetik. House-mu muncul setelah akun dibuat."}
            </p>
            <nav className="k3a-seg" data-on={mode} aria-label="Masuk atau daftar">
              <Link href={`/login${qs}`} aria-current={mode === "masuk" ? "page" : undefined} replace>MASUK</Link>
              <Link href={`/daftar${qs}`} aria-current={mode === "daftar" ? "page" : undefined} replace>DAFTAR</Link>
            </nav>
            <h1 id="k3a-title" className="sr-only">{title}</h1>
            <div className="k3a-body">
              <CelebrateCtx.Provider value={setJoined}>{children}</CelebrateCtx.Provider>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Fireflies() {
  return (
    <div className="k3a-flies">
      {Array.from({ length: 14 }, (_, k) => (
        <i key={k} style={{ left: `${(k * 37) % 100}%`, top: `${((k * 53) % 90) + 5}%`, animationDelay: `${((k * 0.9) % 7).toFixed(1)}s` }} />
      ))}
    </div>
  );
}

/**
 * Easter egg: every 25–50 s (first after 12–24 s) the X splits into two wands that duel and
 * snap back. transform/opacity only; skipped while typing, when the drawer is closed, when
 * the tab is hidden, and with reduced motion. The button stays clickable throughout.
 */
function useXDuel(btn: React.RefObject<HTMLButtonElement | null>, active: boolean, lastType: React.RefObject<number>) {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    const D = 1500;
    const ease = "cubic-bezier(0.3, 0, 0.2, 1)";
    const duel = () => {
      const b = btn.current;
      if (!b || running || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (performance.now() - lastType.current < 4000) return;
      const s1 = b.querySelector<HTMLElement>(".s1"), s2 = b.querySelector<HTMLElement>(".s2"), spark = b.querySelector<HTMLElement>(".spark");
      if (!s1 || !s2 || !spark) return;
      running = true;
      s1.animate(
        [
          { transform: "rotate(45deg)" },
          { transform: "translate(-9px, 3px) rotate(-55deg)", offset: 0.14 },
          { transform: "translate(-3px, 0) rotate(-25deg)", offset: 0.3 },
          { transform: "translate(-9px, 3px) rotate(-60deg)", offset: 0.44 },
          { transform: "translate(-7px, 2px) rotate(-40deg)", offset: 0.6 },
          { transform: "translate(-9px, 3px) rotate(-55deg)", offset: 0.78 },
          { transform: "rotate(45deg)" },
        ],
        { duration: D, easing: ease },
      );
      s2.animate(
        [
          { transform: "rotate(135deg)" },
          { transform: "translate(9px, 3px) rotate(235deg)", offset: 0.14 },
          { transform: "translate(7px, 2px) rotate(220deg)", offset: 0.3 },
          { transform: "translate(9px, 3px) rotate(240deg)", offset: 0.44 },
          { transform: "translate(3px, 0) rotate(205deg)", offset: 0.6 },
          { transform: "translate(9px, 3px) rotate(235deg)", offset: 0.78 },
          { transform: "rotate(135deg)" },
        ],
        { duration: D, easing: ease },
      );
      b.querySelectorAll<HTMLElement>(".s i").forEach((t) => t.animate([{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], { duration: D }));
      spark
        .animate(
          [
            { opacity: 0, transform: "scale(0.3)" },
            { opacity: 0, transform: "scale(0.3)", offset: 0.27 },
            { opacity: 1, transform: "scale(1.2)", offset: 0.31 },
            { opacity: 0, transform: "scale(0.6)", offset: 0.4 },
            { opacity: 0, transform: "scale(0.3)", offset: 0.57 },
            { opacity: 1, transform: "scale(1.2)", offset: 0.61 },
            { opacity: 0, transform: "scale(0.6)", offset: 0.7 },
            { opacity: 0 },
          ],
          { duration: D },
        )
        .finished.then(() => (running = false), () => (running = false));
    };
    const schedule = (first: boolean) => {
      timer = setTimeout(() => {
        duel();
        schedule(false);
      }, first ? 12000 + Math.random() * 12000 : 25000 + Math.random() * 25000);
    };
    schedule(true);
    return () => clearTimeout(timer);
  }, [btn, active, lastType]);
}
