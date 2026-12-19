"use client";

import "./k3-auth.css";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { registerK3Stage } from "@/components/k3/stage-presence";
import { GoogleButton, OrDivider } from "@/components/site/google-button";
import { LoginForm } from "@/app/(site)/login/login-form";
import { RegisterForm } from "@/app/(site)/daftar/register-form";
import { K3AuthCtx, type K3AuthHooks, type K3Joined } from "./k3-auth-context";

/**
 * Bulan K3 sign-in / sign-up panel: slides over the page (from the right on desktop, from the
 * bottom on phones). Masuk/Daftar switch inside the panel without leaving the page. A member
 * card at the top fills in with the NIK and name as they are typed; after sign-up the House
 * crest lands on it. The close X now and then comes apart into two wands for a short duel.
 *
 * - `K3AuthPanel`: the panel alone, opened over the countdown stage.
 * - `K3Auth`: the /login and /daftar pages (night painting behind the panel).
 */

export type K3AuthMode = "masuk" | "daftar";

const TITLE: Record<K3AuthMode, string> = { masuk: "Masuk ke akun Anda", daftar: "Daftar dengan NIK" };

export function K3AuthPanel({
  open,
  mode: initialMode,
  next,
  googleEnabled,
  loginExtra,
  onClose,
  onModeChange,
  onSignedIn,
}: {
  open: boolean;
  mode: K3AuthMode;
  next: string;
  googleEnabled: boolean;
  /** Server notices above the login form (Google error, password reset). */
  loginExtra?: ReactNode;
  onClose: () => void;
  onModeChange?: (m: K3AuthMode) => void;
  onSignedIn?: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [shown, setShown] = useState(false);
  const [nik, setNik] = useState("");
  const [name, setName] = useState("");
  const [joined, setJoined] = useState<K3Joined | null>(null);
  const drawer = useRef<HTMLElement>(null);
  const xBtn = useRef<HTMLButtonElement>(null);
  const lastType = useRef(-1e9);

  // Reopening starts on the tab that was asked for, with a fresh card.
  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setNik("");
    setName("");
    setJoined(null);
  }, [open, initialMode]);

  // One frame closed first, so the drawer slides in even when it mounts already open.
  useEffect(() => {
    if (!open) return setShown(false);
    const t = setTimeout(() => setShown(true), 30);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => drawer.current?.querySelector<HTMLInputElement>("input:not([type=checkbox])")?.focus({ preventScroll: true }), 480);
    return () => clearTimeout(t);
  }, [shown, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const switchTo = (m: K3AuthMode) => {
    if (m === mode) return;
    setMode(m);
    setNik("");
    setName("");
    onModeChange?.(m);
  };

  // Live card: read the form fields by id (the forms stay unaware of the card).
  const onInput = (e: React.FormEvent<HTMLElement>) => {
    lastType.current = performance.now();
    const t = e.target as HTMLInputElement;
    if (t.id === "nik" || t.id === "identifier") setNik(t.value.includes("@") ? "" : t.value.trim());
    if (t.id === "fullName") setName(t.value.trim().toUpperCase());
  };

  const hooks = useMemo<K3AuthHooks>(() => ({ celebrate: setJoined, signedIn: () => onSignedIn?.() }), [onSignedIn]);

  useXDuel(xBtn, shown && !joined, lastType);

  const shownName = joined?.name ?? name;
  const crest = joined?.house?.crest;

  return (
    <div className="k3a-panel" data-open={shown || undefined}>
      <div className="k3a-scrim" onClick={onClose} aria-hidden />
      <section ref={drawer} className="k3a-drawer" role="dialog" aria-modal={open} aria-labelledby="k3a-title" onInput={onInput} inert={!open}>
        <div className="k3a-grab" aria-hidden />
        <div className="k3a-bar">
          <button ref={xBtn} type="button" className="k3a-x" onClick={onClose} aria-label="Tutup">
            <span className="bolt">
              <svg viewBox="0 0 24 10" preserveAspectRatio="none">
                <path d="M0 5 L5 2 L9 7 L13 2.5 L17 7.5 L20 3.5 L24 5" />
              </svg>
            </span>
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
            <p className={`nm${shownName ? (shownName.length > 40 ? " xlong" : shownName.length > 22 ? " long" : "") : " empty"}`}>{shownName || "NAMA KAMU"}</p>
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
            <button
              type="button"
              className="k3a-go"
              onClick={() => {
                if (joined.verified) onSignedIn?.();
                router.push(joined.go);
                router.refresh();
              }}
            >
              {joined.verified ? "LANJUT" : "MASUKKAN KODE"}
            </button>
          </div>
        ) : (
          <>
            <p className="k3a-note">
              {mode === "masuk" ? "Selamat datang kembali. Masuk sebelum hari H supaya tidak antre." : "Kartumu terisi saat kamu mengetik. House-mu muncul setelah akun dibuat."}
            </p>
            <div className="k3a-seg" data-on={mode} role="group" aria-label="Masuk atau daftar">
              <button type="button" aria-pressed={mode === "masuk"} onClick={() => switchTo("masuk")}>MASUK</button>
              <button type="button" aria-pressed={mode === "daftar"} onClick={() => switchTo("daftar")}>DAFTAR</button>
            </div>
            <h1 id="k3a-title" className="sr-only">{TITLE[mode]}</h1>
            <div className="k3a-body">
              <K3AuthCtx.Provider value={hooks}>
                {mode === "masuk" ? (
                  <>
                    {loginExtra}
                    {googleEnabled && (
                      <>
                        <GoogleButton next={next} />
                        <OrDivider />
                      </>
                    )}
                    <LoginForm key="masuk" next={next} />
                  </>
                ) : (
                  <>
                    {googleEnabled && (
                      <>
                        <GoogleButton next={next} label="Daftar dengan Google" />
                        <OrDivider />
                      </>
                    )}
                    <RegisterForm key="daftar" next={next} />
                  </>
                )}
              </K3AuthCtx.Provider>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** /login and /daftar: the night painting fills the screen and the panel slides over it. */
export function K3Auth({ mode, next, googleEnabled, loginExtra }: { mode: K3AuthMode; next: string; googleEnabled: boolean; loginExtra?: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);

  // Hide the site chrome (header, footer, help bubble) while this screen is up.
  useLayoutEffect(() => registerK3Stage(), []);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => router.push("/"), 260);
  }, [router]);

  // Keep the address in step with the tab, without a navigation.
  const onModeChange = useCallback(
    (m: K3AuthMode) => {
      const qs = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
      window.history.replaceState(null, "", `${m === "masuk" ? "/login" : "/daftar"}${qs}`);
    },
    [next],
  );

  return (
    <div className="k3-auth">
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
      <K3AuthPanel open={open} mode={mode} next={next} googleEnabled={googleEnabled} loginExtra={loginExtra} onClose={close} onModeChange={onModeChange} />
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
 * Easter egg, every 25–50 s (first after 12–24 s): the X comes apart into two wands. The left
 * wand takes aim at the right one, winds up and casts a small bolt of lightning across; the right
 * wand is knocked back, then both fold back into the X. ~3 s, transform/opacity only. Skipped
 * while typing, when the panel is closed, when the tab is hidden, and with reduced motion. The
 * button stays clickable throughout.
 */
function useXDuel(btn: React.RefObject<HTMLButtonElement | null>, active: boolean, lastType: React.RefObject<number>) {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    const D = 3000;
    const ease = "cubic-bezier(0.45, 0, 0.25, 1)";
    const duel = () => {
      const b = btn.current;
      if (!b || running || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (performance.now() - lastType.current < 4000) return;
      const q = (s: string) => b.querySelector<HTMLElement>(s);
      const s1 = q(".s1"), s2 = q(".s2"), spark = q(".spark"), bolt = q(".bolt");
      if (!s1 || !s2 || !spark || !bolt) return;
      running = true;
      // Attacker: steps left, raises the wand (.22), aims (.34), flicks (.42), holds, comes home.
      s1.animate(
        [
          { transform: "rotate(45deg)" },
          { transform: "translate(-17px, 6px) rotate(-40deg)", offset: 0.16 },
          { transform: "translate(-17px, 6px) rotate(-58deg)", offset: 0.3 },
          { transform: "translate(-18px, 6px) rotate(-22deg)", offset: 0.4 },
          { transform: "translate(-18px, 6px) rotate(-20deg)", offset: 0.66 },
          { transform: "translate(-17px, 6px) rotate(-30deg)", offset: 0.8 },
          { transform: "rotate(45deg)" },
        ],
        { duration: D, easing: ease },
      );
      // Defender: steps right facing the attacker, is knocked back by the bolt (.46), recovers.
      s2.animate(
        [
          { transform: "rotate(135deg)" },
          { transform: "translate(18px, 6px) rotate(200deg)", offset: 0.16 },
          { transform: "translate(18px, 6px) rotate(200deg)", offset: 0.43 },
          { transform: "translate(22px, 4px) rotate(232deg)", offset: 0.5 },
          { transform: "translate(19px, 6px) rotate(206deg)", offset: 0.66 },
          { transform: "translate(18px, 6px) rotate(200deg)", offset: 0.8 },
          { transform: "rotate(135deg)" },
        ],
        { duration: D, easing: ease },
      );
      b.querySelectorAll<HTMLElement>(".s i").forEach((t) => t.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: D }));
      // The bolt grows from the attacker's tip to the defender's, flickers, and fades.
      bolt.animate(
        [
          { opacity: 0, transform: "scaleX(0)" },
          { opacity: 0, transform: "scaleX(0)", offset: 0.4 },
          { opacity: 1, transform: "scaleX(1)", offset: 0.45 },
          { opacity: 0.35, transform: "scaleX(1)", offset: 0.49 },
          { opacity: 1, transform: "scaleX(1)", offset: 0.52 },
          { opacity: 0.45, transform: "scaleX(1)", offset: 0.56 },
          { opacity: 1, transform: "scaleX(1)", offset: 0.59 },
          { opacity: 0, transform: "scaleX(1)", offset: 0.65 },
          { opacity: 0, transform: "scaleX(1)" },
        ],
        { duration: D },
      );
      spark
        .animate(
          [
            { opacity: 0, transform: "scale(0.3)" },
            { opacity: 0, transform: "scale(0.3)", offset: 0.44 },
            { opacity: 1, transform: "scale(1.3)", offset: 0.47 },
            { opacity: 0.7, transform: "scale(0.9)", offset: 0.53 },
            { opacity: 0, transform: "scale(0.5)", offset: 0.62 },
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
    // Dev hook for checking the duel: window.__k3Duel?.()
    if (process.env.NODE_ENV !== "production") (window as unknown as { __k3Duel?: () => void }).__k3Duel = () => ((lastType.current = -1e9), duel());
    return () => clearTimeout(timer);
  }, [btn, active, lastType]);
}
