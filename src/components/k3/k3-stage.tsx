"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { TeaserPhase } from "@/lib/k3/teaser";
import { serverOffset } from "@/lib/client-api";
import { splitDuration, useServerNow } from "@/components/site/use-server-now";
import { heroSrc, pickFraming, K3_WORLD, type Framing } from "./media";
import { k3FontClass } from "./fonts";
import { registerK3Stage } from "./stage-presence";
import { buildRift, innerRadius, riftBaseRadius, riftStep, stepSize, type Rift } from "./rift-geometry";
import { RiftScene, type RiftMode } from "./rift-scene";
import { BannerCloth, BannerRod } from "./guild-banner";
import {
  UNVEILED_KEY,
  growFrom,
  initialView,
  introEndMarksSeen,
  introWatchdogMs,
  markSeen,
  readRiftT,
  readSeen,
  stageAfterTick,
  writeRiftT,
  type IntroEnd,
  type StageView,
} from "./stage-state";
import "./k3-stage.css";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { K3AuthMode } from "@/components/bk3n/auth/k3-auth";

// The sign-in panel loads on demand (prefetched shortly after the stage settles) to keep the countdown light.
const loadAuth = () => import("@/components/bk3n/auth/k3-auth");
const K3AuthPanel = dynamic(() => loadAuth().then((m) => m.K3AuthPanel), { ssr: false });

/**
 * Bulan K3 teaser stage. Layers, back to front:
 *   1. K3 world: the night landscape + the BK3N home veil + floating lights (CSS only)
 *   2. RiftScene canvases: dimmed Mooniverse wall with the rift cut out, gold glow, debris
 *   3. UI: intro line + "Sentuh", countdown inside the rift, release gate / unveil prompt
 *
 * The rift is drawn live (rift-scene.tsx), so its size follows the calendar: four steps from
 * 28 to 31 Dec, and a device that saw yesterday's rift watches it grow to today's.
 */

const INTRO_LINE = "Ada yang retak di Mooniverse…";
const WAIT_TEXT = "retakan…";
const RELEASED_TITLE = "Bulan K3 dimulai";
const UNVEIL_LINE = "Retakan sudah tak tertahan";
const LOGIN_HREF = "/login?next=/";
/** Why log in now: spreads logins over the countdown instead of all at release. */
const EARLY_LOGIN_HINT = "Masuk sekarang agar tidak antre saat hari H.";
const SIGNUP_HREF = "/daftar?next=/";
/** Intro opening, seconds. Daily re-growth is shorter. */
const INTRO_GROW_SEC = 3.6;
const DAILY_GROW_SEC = 2.4;

// The BK3N home's floating lights, inside the rift area: [left %, top %, size px, duration s, delay s].
const FLIES: [number, number, number, number, number][] = [
  [30, 70, 6, 17, 0], [38, 46, 5, 21, -6], [44, 80, 6, 19, -11], [50, 34, 5, 23, -3], [56, 66, 7, 18, -9],
  [62, 82, 5, 22, -14], [66, 42, 6, 20, -5], [34, 58, 5, 24, -2], [48, 60, 6, 19, -12], [70, 64, 5, 21, -7],
];

type Boot = { framing: Framing; reduced: boolean; from: number };

let riftCache: Rift | null = null;
const theRift = () => (riftCache ??= buildRift());

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** How long the event logo stays on the K3 world after the shatter before the stage hands off to the home. */
const LOGO_HOLD_MS = 3400;
/** Cookie twin of UNVEILED_KEY: lets the server render the BK3N home straight away on later visits. */
const UNVEILED_COOKIE = "k3_unveiled=1; path=/; max-age=31536000; samesite=lax";

/**
 * During the hand-off the stage logo slides and scales onto the home's logo (already mounted
 * underneath), so the cross-fade shows one logo settling into place instead of two.
 * Transform only (the individual `translate`/`scale` properties; the CSS transition is on .k3-gap-next).
 */
function glideLogoToHome(stage: HTMLElement | null) {
  const gap = stage?.querySelector<HTMLElement>(".k3-gap-next");
  const to = document.querySelector("#bk3n-title img")?.getBoundingClientRect();
  if (!stage || !gap || !to || !gap.offsetWidth || !to.width) return;
  // The logo's centre is .k3-gap's left/top (translate(-50%, -50%) centres it there); the stage
  // and its scene sit at the viewport origin. Layout sizes only, so the glide already applied
  // doesn't feed back into the measurement.
  const k = to.width / gap.offsetWidth;
  // `scale` is applied before .k3-gap's own translate(-50%, -50%) centring, so it shrinks that
  // offset too; add the difference back.
  const dx = to.left + to.width / 2 - gap.offsetLeft - ((1 - k) * gap.offsetWidth) / 2;
  const dy = to.top + to.height / 2 - gap.offsetTop - ((1 - k) * gap.offsetHeight) / 2;
  gap.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
  gap.style.scale = k.toFixed(4);
}

export function K3Stage({
  phase,
  releaseAt,
  loggedIn,
  googleEnabled = false,
  worldFirst = false,
  children,
}: {
  phase: TeaserPhase;
  releaseAt: string | null;
  loggedIn: boolean;
  /** This device already watched the shatter (cookie): paint the K3 world while the script loads. */
  worldFirst?: boolean;
  /** Show "Lanjut dengan Google" in the sign-in panel. */
  googleEnabled?: boolean;
  /** The page after the release (BK3N home). Without it the stage stays on the logo. */
  children?: ReactNode;
}) {
  const releaseMs = releaseAt ? Date.parse(releaseAt) : null;
  const root = useRef<HTMLDivElement>(null);

  // Masuk / Daftar open a panel over the stage instead of leaving the page.
  const [auth, setAuth] = useState<K3AuthMode | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const openAuth = (m: K3AuthMode) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: plain link
    e.preventDefault();
    setAuth(m);
    setAuthOpen(true);
  };
  const closeAuth = useCallback(() => setAuthOpen(false), []);
  useEffect(() => {
    if (loggedIn) return;
    const t = setTimeout(() => void loadAuth(), 2500);
    return () => clearTimeout(t);
  }, [loggedIn]);
  const tapped = useRef(false);

  const [boot, setBoot] = useState<Boot | null>(null);
  const [view, setView] = useState<StageView>("intro");
  // Hand-off: the stage fades out over the BK3N home, which is already mounted underneath.
  const [leaving, setLeaving] = useState(false);
  const handedOff = leaving || view === "home";
  // The site chrome (header, footer…) comes back as soon as the hand-off starts.
  useLayoutEffect(() => (handedOff ? undefined : registerK3Stage()), [handedOff]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [quake, setQuake] = useState(false);
  // Daily growth for returning devices: true while today's re-growth runs.
  const [regrow, setRegrow] = useState(false);
  // This device already watched the Mooniverse shatter: a later login gate sits on the K3 world, not the rift.
  const [unveiled, setUnveiled] = useState(false);
  const [offset, setOffset] = useState<number | null>(null);
  const synced = offset !== null;
  const now = useServerNow(1000);

  useEffect(() => {
    let alive = true;
    serverOffset().then((o) => alive && setOffset(o));
    return () => {
      alive = false;
    };
  }, []);

  // Today's rift size. Until the server clock answers, the phone clock decides (same day almost always).
  const step = riftStep(synced && now !== null ? now : Date.now(), releaseMs);
  const target = stepSize(step);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const s = storage();
    const v = initialView({
      seen: readSeen(s),
      reducedMotion: reduced,
      released: phase === "released",
      loggedIn,
      unveiled: readSeen(s, UNVEILED_KEY),
    });
    setUnveiled(readSeen(s, UNVEILED_KEY));
    const from = growFrom(readRiftT(s), stepSize(riftStep(Date.now(), releaseMs)));
    setBoot({ framing: pickFraming(window.innerWidth, window.innerHeight), reduced, from });
    setView(v);
    if (v === "idle" && !reduced && from < stepSize(riftStep(Date.now(), releaseMs))) setRegrow(true);
    // Mount-only: the server re-renders the page (new props) on a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Release follows the server clock only.
  useEffect(() => {
    if (offset === null || now === null) return;
    const serverNow = Date.now() + offset;
    setView((v) => stageAfterTick(v, { now: serverNow, releaseAt: releaseMs, loggedIn }));
  }, [now, offset, releaseMs, loggedIn]);

  // Music: silent on "Sentuh" and while the crack plays; the backsound starts once the rift is open.
  const riftOpen = view !== "intro" && view !== "waiting" && view !== "cracking";
  useEffect(() => {
    window.dispatchEvent(new Event("k3:track"));
  }, [riftOpen]);

  const finishIntro = useCallback(
    (reason: IntroEnd) => {
      const s = storage();
      if (introEndMarksSeen(reason)) markSeen(s);
      writeRiftT(s, target);
      setView((v) => (v === "intro" || v === "waiting" || v === "cracking" ? "idle" : v));
    },
    [target],
  );

  const onTap = () => {
    tapped.current = true;
    if (failed) finishIntro("unsupported");
    else if (ready) setView("cracking");
    else setView("waiting");
  };

  // Waiting for the picture: start as soon as it's there; skip if it failed.
  useEffect(() => {
    if (view !== "waiting") return;
    if (failed) finishIntro("unsupported");
    else if (ready) setView("cracking");
  }, [view, ready, failed, finishIntro]);

  // Keep keyboard focus on the stage when the button it was on unmounts.
  useEffect(() => {
    if (!tapped.current || view === "intro") return;
    const active = document.activeElement;
    if (!active || active === document.body) root.current?.focus({ preventScroll: true });
  }, [view]);

  // Watchdog: never stuck waiting or cracking.
  useEffect(() => {
    const ms = introWatchdogMs(view);
    if (ms === null) return;
    const t = setTimeout(() => finishIntro("timeout"), ms);
    return () => clearTimeout(t);
  }, [view, finishIntro]);

  const onUnveil = () => {
    tapped.current = true;
    setView((v) => (v === "unveil" ? "shattering" : v));
  };
  const onShattered = useCallback(() => {
    markSeen(storage(), UNVEILED_KEY);
    document.cookie = UNVEILED_COOKIE;
    setView((v) => (v === "shattering" ? "next" : v));
  }, []);
  const hasHome = children != null;
  // The page was rendered before the release (or before signing in), so the server sent no home.
  // Fetch it quietly while the visitor reads "Sentuh"; the stage keeps its state through a refresh.
  const router = useRouter();
  useEffect(() => {
    if (hasHome || !loggedIn) return;
    if (view === "unveil") router.refresh();
  }, [view, hasHome, loggedIn, router]);
  // Signed in from the gate without a reload: the gate has done its job.
  useEffect(() => {
    if (loggedIn && view === "gate") setView(unveiled ? "home" : "unveil");
  }, [loggedIn, view, unveiled]);
  // Never stuck on the logo: if the home still hasn't arrived, ask again, then reload
  // (the shatter already set the cookie, so the server answers with the home itself).
  useEffect(() => {
    if (view !== "next" || hasHome) return;
    const a = setTimeout(() => router.refresh(), LOGO_HOLD_MS);
    const b = setTimeout(() => window.location.reload(), LOGO_HOLD_MS + 5000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [view, hasHome, router]);
  useEffect(() => {
    if (view !== "next" || !hasHome) return;
    const t = setTimeout(
      () => {
        if (boot?.reduced) return setView("home");
        setLeaving(true);
      },
      boot?.reduced ? 1200 : LOGO_HOLD_MS,
    );
    return () => clearTimeout(t);
  }, [view, hasHome, boot?.reduced]);

  // Measure only once the header and scrollbar are back (they move the home's logo).
  useEffect(() => {
    if (!leaving) return;
    // The header, footer and scrollbar come back over a few frames; keep re-aiming until then
    // (the CSS transition just retargets).
    const t0 = performance.now();
    let id = 0;
    const aim = () => {
      glideLogoToHome(root.current);
      if (performance.now() - t0 < 600) id = requestAnimationFrame(aim);
    };
    id = requestAnimationFrame(aim);
    return () => cancelAnimationFrame(id);
  }, [leaving]);

  const onGrown = useCallback(() => {
    if (view === "cracking") finishIntro("ended");
    else {
      writeRiftT(storage(), target);
      setRegrow(false);
    }
  }, [view, finishIntro, target]);

  const home = hasHome && (view === "next" || view === "home") && (
    // Mounted under the stage while the logo shows, so its picture is ready when the stage fades.
    <div inert={!handedOff || undefined}>{children}</div>
  );
  if (view === "home") return home;
  if (!boot)
    return (
      <div ref={root} className={`k3-stage ${k3FontClass}`} tabIndex={-1} data-booting>
        {/* Device already past the shatter: the gate opens on the K3 world, so paint it from the server
            HTML and the wait for the page script is the nightscape, not a black screen. */}
        {worldFirst && (
          <div className="k3-layer k3-world" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- static backdrop with its own srcset */}
            <img className="k3-layer k3-world-img" src={K3_WORLD.src} srcSet={K3_WORLD.srcSet} sizes="100vw" alt="" fetchPriority="high" />
            <div className="k3-layer or-home-veil" />
          </div>
        )}
      </div>
    );

  const mode: RiftMode =
    view === "gate" && unveiled
      ? "gone"
      : view === "intro" || view === "waiting"
      ? "closed"
      : view === "cracking" || regrow
        ? "grow"
        : view === "shattering"
          ? "shatter"
          : view === "next"
            ? "gone"
            : "open";
  const from = view === "cracking" ? 0 : boot.from;
  const showCorner = !loggedIn && (view === "intro" || view === "waiting" || view === "idle");
  const showCount = view === "idle" || view === "cracking";
  // Logged in before the release: nothing to do on the day but tap.
  const showSignedIn = loggedIn && view === "idle";

  return (
    <>
    {home}
    <div
      ref={root}
      className={`k3-stage ${k3FontClass}`}
      tabIndex={-1}
      data-view={view}
      data-leaving={leaving || undefined}
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setView("home");
      }}
      data-rift={riftOpen || undefined}
      style={{ "--k3-hole": 0 } as CSSProperties}
    >
      <div className="k3-scene" data-quake={quake || undefined} inert={view === "gate"}>
        <div className="k3-layer k3-world" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- static backdrop with its own srcset */}
          <img className="k3-layer k3-world-img" src={K3_WORLD.src} srcSet={K3_WORLD.srcSet} sizes="100vw" alt="" decoding="async" />
          <div className="k3-layer or-home-veil" />
          <div className="k3-layer k3-flies">
            {FLIES.map(([x, y, size, dur, delay], i) => (
              <span
                key={i}
                className="or-fly"
                style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}
              >
                <i style={{ animationDuration: `${(dur / 6).toFixed(1)}s`, animationDelay: `${(delay / 4).toFixed(1)}s` }} />
              </span>
            ))}
          </div>
        </div>

        {!failed && (
          <RiftScene
            mode={mode}
            from={from}
            to={target}
            growSec={view === "cracking" ? INTRO_GROW_SEC : DAILY_GROW_SEC}
            heroSrc={heroSrc(boot.framing)}
            reduced={boot.reduced}
            holeTarget={root}
            onReady={() => setReady(true)}
            onFailed={() => setFailed(true)}
            onGrown={onGrown}
            onShattered={onShattered}
            onQuake={setQuake}
          />
        )}

        <h1 className="sr-only">Bulan K3 — Mooniverse</h1>

        {(view === "intro" || view === "waiting") && (
          <div className="k3-intro">
            <p className="k3-glitch" data-text={INTRO_LINE}>
              {INTRO_LINE}
            </p>
            {view === "intro" ? (
              <button type="button" className="k3-touch" onClick={onTap}>
                <span>Sentuh</span>
              </button>
            ) : (
              <p className="k3-shimmer" role="status" aria-label={WAIT_TEXT}>
                {Array.from(WAIT_TEXT).map((ch, i) => (
                  <span key={i} aria-hidden style={{ "--i": i } as CSSProperties}>
                    {ch}
                  </span>
                ))}
              </p>
            )}
          </div>
        )}

        {showCount && <Countdown now={synced ? now : null} releaseAt={releaseMs} entering={view === "cracking"} target={target} />}

        {view === "unveil" && (
          <div className="k3-intro k3-intro-gold">
            <p className="k3-unveil-line">{UNVEIL_LINE}</p>
            <button type="button" className="k3-touch k3-touch-gold" onClick={onUnveil}>
              <span>Sentuh</span>
            </button>
          </div>
        )}

        {view === "next" && (
          <div className="k3-gap k3-gap-next">
            {/* Event logo (from the design team's Canva file, navy keyed out). */}
            <img
              className="k3-next-logo"
              src="/images/bk3n/bulan-k3-nasional-2027.webp"
              srcSet="/images/bk3n/bulan-k3-nasional-2027-480.webp 490w, /images/bk3n/bulan-k3-nasional-2027.webp 981w"
              sizes="(max-width: 640px) 88vw, 40rem"
              width={981}
              height={608}
              alt="Bulan K3 Nasional 2027 — The Magic of Safety"
              decoding="async"
            />
          </div>
        )}

        {showCorner && (
          <nav className="k3-corner" aria-label="Akun">
            <div className="k3-corner-btns">
              <a className="k3-acc k3-acc-in" href={LOGIN_HREF} onClick={openAuth("masuk")}>
                Masuk
              </a>
              <a className="k3-acc" href={SIGNUP_HREF} onClick={openAuth("daftar")}>
                Daftar
              </a>
            </div>
            <p className="k3-corner-hint">{EARLY_LOGIN_HINT}</p>
          </nav>
        )}
        {showSignedIn && (
          <p className="k3-corner k3-corner-done" role="status">
            <span aria-hidden>✓</span> Sudah masuk
          </p>
        )}
      </div>

      {view === "gate" && <Gate onAuth={openAuth} paused={authOpen} />}
      {(view === "gate" || view === "next") && (
        <span className="sr-only" role="status">
          {RELEASED_TITLE}
        </span>
      )}
      {auth && !loggedIn && <K3AuthPanel open={authOpen} mode={auth} next="/" googleEnabled={googleEnabled} onClose={closeAuth} onSignedIn={closeAuth} />}
    </div>
    </>
  );
}

/**
 * Countdown inside the rift. It is laid out once at a fixed size, then scaled (transform only)
 * so its bounding circle fits the rift's inner radius (`--k3-hole`, set by RiftScene each frame
 * while the rift grows). Narrow holes switch to a 2×2 layout so the digits stay big.
 */
function Countdown({
  now,
  releaseAt,
  entering,
  target,
}: {
  now: number | null;
  releaseAt: number | null;
  entering: boolean;
  target: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // Radius the content needs, with a margin to the rim.
      const need = Math.hypot(w / 2, h / 2) / 0.94;
      el.style.setProperty("--k3-need", need.toFixed(1));
      // Decide the layout on today's final hole (not the growing one): row digits under ~40 px → 2×2.
      const hole = innerRadius(theRift(), target, 180) * riftBaseRadius(window.innerWidth, window.innerHeight);
      if (!compact && (hole / need) * 96 < 40) setCompact(true);
    };
    measure();
    const fonts = document.fonts;
    fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [compact, releaseAt, target]);

  if (releaseAt === null) {
    return (
      <div className="k3-gap">
        <div ref={box} className="k3-fit" data-entering={entering || undefined}>
          <p className="k3-soon">Segera</p>
        </div>
      </div>
    );
  }
  const t = now === null ? null : splitDuration(releaseAt - now);
  const parts: [string, string][] = [
    [t ? pad(t.d) : "--", "Hari"],
    [t ? pad(t.h) : "--", "Jam"],
    [t ? pad(t.m) : "--", "Menit"],
    [t ? pad(t.s) : "--", "Detik"],
  ];
  const label = t ? `${t.d} hari ${t.h} jam ${t.m} menit ${t.s} detik lagi` : "Menghitung waktu…";
  return (
    <div className="k3-gap">
      <div ref={box} className="k3-fit" data-entering={entering || undefined}>
        <div className="k3-count" data-compact={compact || undefined} role="timer" aria-label={label}>
          {parts.map(([v, unit], i) => (
            <div key={unit} className="k3-count-cell" aria-hidden>
              {i > 0 && <span className="k3-colon">:</span>}
              <span className="k3-digits">
                {Array.from(v).map((ch, j) => (
                  <span key={j} className="k3-digit">
                    {ch}
                  </span>
                ))}
              </span>
              <span className="k3-unit">{unit}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Release gate for logged-out visitors: cannot be closed, Esc does nothing, focus stays inside. */
function Gate({ onAuth, paused }: { onAuth: (m: K3AuthMode) => (e: React.MouseEvent) => void; paused: boolean }) {
  const card = useRef<HTMLDivElement>(null);
  // While the sign-in panel is open over the gate, the panel owns the keyboard.
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const el = card.current;
    if (!el) return;
    el.querySelector<HTMLElement>("a[href]")?.focus({ focusVisible: true } as FocusOptions);
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(el.querySelectorAll<HTMLElement>("a[href]"));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = el.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // A guild banner (like the ones hanging in the K3 world): the rod drops in, the rolled cloth
  // unfurls downward, then the text and buttons appear. Transform / opacity only.
  return (
    <div className="k3-gate">
      <div
        ref={card}
        className="k3-banner"
        role="dialog"
        aria-modal="true"
        aria-labelledby="k3-gate-title"
        aria-describedby="k3-gate-desc"
      >
        <BannerRod />
        {/* the cloth stays still and is revealed from the top down, as if unrolled */}
        <div className="k3-banner-cloth">
          <div className="k3-banner-sheet">
            <BannerCloth />
            <p className="k3-banner-kicker" aria-hidden>
              Retakan terbuka
            </p>
            <h2 id="k3-gate-title" className="k3-banner-title">
              {RELEASED_TITLE}
            </h2>
            <p id="k3-gate-desc" className="k3-banner-desc">
              Masuk atau daftar dulu untuk melanjutkan langkahmu.
            </p>
            <div className="k3-banner-actions">
              <a href={LOGIN_HREF} className="k3-plaque k3-plaque-gold" onClick={onAuth("masuk")}>
                Masuk
              </a>
              <a href={SIGNUP_HREF} className="k3-plaque k3-plaque-parch" onClick={onAuth("daftar")}>
                Daftar
              </a>
            </div>
          </div>
        </div>
        {/* the rolled-up cloth riding the reveal edge, getting thinner as it unwinds */}
        <div className="k3-banner-unroll" aria-hidden>
          <div className="k3-banner-roll">
            <i />
            <i />
          </div>
        </div>
      </div>
    </div>
  );
}
