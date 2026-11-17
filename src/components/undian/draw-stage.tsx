"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/client-api";
import { reelTarget, type ReelLayout } from "@/lib/draw-shared";
import s from "./stage.module.css";
import { IconExpand, IconGift, IconTrophy, IconVolume, IconVolumeOff, IconX } from "@/components/icons";

type Winner = { id: string; category_id: string; category_name: string; nik: string | null; name: string; dept: string; prize: string; prize_id?: string | null; drawn_at: string };
type Prize = { id: string; name: string; quantity: number; won: number };
type StageData = {
  category: { id: string; event_id: string; name: string; is_grand: boolean; prize: string; event_name: string };
  categories: { id: string; name: string; is_grand: boolean; pool: number; winners: number }[];
  prizes: Prize[];
  stats: { pool: number; eligible: number; winners: number };
  layout: ReelLayout;
  winners: Winner[];
};
type Reel = { n: number; p: number; mode: "idle" | "spin" | "stop"; v: number; t0: number; dur: number; p0: number; pt: number; onstop?: () => void };
type Result = { kind: "msg"; text: string; err?: boolean } | { kind: "win"; w: Winner };
type P =
  | { k: 0; x: number; y: number; vx: number; vy: number; r: number; a: number; va: number; c: string; b: number; f: number }
  | { k: 1; x: number; y: number; vx: number; vy: number; w: number; h: number; a: number; va: number; c: string; ph: number }
  | { k: 2; x: number; y: number; px: number; py: number; vx: number; vy: number; c: string; l: number; t: number };

const COIN = ["#ffe600", "#ffe600", "#ffe600", "#00f0ff", "#ff2bd6"];
const CC = ["#ffe600", "#00f0ff", "#ff2bd6", "#9d4dff", "#39ff88", "#fff"];
const MAXP = 260;
const rr = (a: number, b: number) => a + Math.random() * (b - a);
const pk = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

/**
 * Layar undian bergaya mesin jackpot. Pemenang dipilih di server (POST /api/admin/undian/draw); layar hanya
 * memutar slot lalu menghentikan tiap kolom NIK satu per satu di karakter pemenang.
 */
export function DrawStage({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  const [data, setData] = useState<StageData | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "spinning" | "win">("idle");
  const [pulled, setPulled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>({ kind: "msg", text: "Tarik tuas untuk memulai" });
  /** nama hadiah bebas (kategori tanpa daftar hadiah) */
  const [prize, setPrize] = useState("");
  /** hadiah yang akan diundi (kategori dengan daftar hadiah) */
  const [prizeId, setPrizeId] = useState<string>("");
  const [mute, setMute] = useState(false);
  const [jp, setJp] = useState(false);
  const [newId, setNewId] = useState<string | null>(null);
  const [sr, setSr] = useState("");
  /** pemenang yang sedang ditampilkan di pop-up */
  const [popup, setPopup] = useState<Winner | null>(null);
  const popupRef = useRef<Winner | null>(null);
  popupRef.current = popup;

  const rootRef = useRef<HTMLDivElement>(null);
  const reelEls = useRef<(HTMLDivElement | null)[]>([]);
  const stripEls = useRef<(HTMLDivElement | null)[]>([]);
  const reels = useRef<Reel[]>([]);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const nmRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const muteRef = useRef(false);
  const timers = useRef<number[]>([]);
  const tickInt = useRef<number>(0);
  const scrInt = useRef<number>(0);
  const winT = useRef<number>(0);
  const raf = useRef<number>(0);
  const parts = useRef<P[]>([]);
  const rain = useRef(0);
  const acRef = useRef<AudioContext | null>(null);
  const RM = useRef(false);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  // ---------- data ----------
  const load = useCallback(async () => {
    try {
      const d = await api<StageData>(`/api/admin/undian/stage/${categoryId}`);
      setData(d);
      setPrizeId((cur) => (d.prizes.some((p) => p.id === cur && p.won < p.quantity) ? cur : (d.prizes.find((p) => p.won < p.quantity)?.id ?? "")));
      setLoadErr(null);
    } catch (e) {
      setLoadErr(e instanceof ClientApiError ? e.message : "Gagal memuat data undian.");
    }
  }, [categoryId]);
  useEffect(() => {
    load();
  }, [load]);

  // Reel baru tiap layout berubah.
  const layoutKey = data ? JSON.stringify(data.layout) : "";
  useEffect(() => {
    if (!data) return;
    reels.current = data.layout.symbols.map((sym) => ({ n: sym.length, p: 0, mode: "idle", v: 20 + Math.random() * 6, t0: 0, dur: 0, p0: 0, pt: 0 }));
    reels.current.forEach((_, i) => drawReel(i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  useEffect(() => {
    RM.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = timers.current;
    return () => {
      t.forEach(clearTimeout);
      clearInterval(tickInt.current);
      clearInterval(scrInt.current);
      clearTimeout(winT.current);
      cancelAnimationFrame(raf.current);
      acRef.current?.close().catch(() => {});
    };
  }, []);

  // ---------- reel ----------
  function drawReel(i: number) {
    const r = reels.current[i];
    const st = stripEls.current[i];
    if (!r || !st) return;
    st.style.transform = `translateY(calc(var(--h) * ${-(r.n + (r.p % r.n))}))`;
  }
  function stopReel(i: number, sym: string, dur: number, onstop: () => void) {
    const r = reels.current[i];
    const symbols = data!.layout.symbols[i];
    let idx = symbols.indexOf(sym);
    if (idx < 0) idx = symbols.length - 1; // kosong
    const p0 = r.p % r.n;
    Object.assign(r, { p0, pt: p0 + ((((idx - p0) % r.n) + r.n) % r.n) + r.n, t0: performance.now(), dur, mode: "stop", onstop });
    ensureLoop();
  }

  // ---------- canvas efek (hanya jalan saat ada yang bergerak) ----------
  const size = useRef({ W: 0, H: 0, font: "Orbitron" });
  useEffect(() => {
    const fit = () => {
      const c = fxRef.current;
      if (!c) return;
      const d = Math.min(window.devicePixelRatio || 1, 1.5);
      size.current.W = innerWidth;
      size.current.H = innerHeight;
      c.width = innerWidth * d;
      c.height = innerHeight * d;
      c.getContext("2d")!.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    if (rootRef.current) size.current.font = getComputedStyle(rootRef.current).getPropertyValue("--font-orbitron").trim() || "Orbitron";
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  const coin = (x: number, y: number, vx: number, vy: number) => parts.current.push({ k: 0, x, y, vx, vy, r: rr(9, 16), a: rr(0, 6.28), va: rr(5, 12) * (Math.random() < 0.5 ? -1 : 1), c: pk(COIN), b: 0, f: 0 });
  const conf = () => parts.current.push({ k: 1, x: rr(0, size.current.W), y: -20, vx: rr(-40, 40), vy: rr(60, 160), w: rr(5, 9), h: rr(9, 16), a: rr(0, 6.28), va: rr(-9, 9), c: pk(CC), ph: rr(0, 6.28) });
  function burst(x: number, y: number, n: number, cols: string[], sp: number) {
    for (let i = 0; i < n && parts.current.length < MAXP; i++) {
      const a = rr(0, 6.283);
      const v = rr(0.3, 1) * sp;
      parts.current.push({ k: 2, x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: pk(cols), l: rr(0.7, 1.3), t: 0 });
    }
    ensureLoop();
  }

  const last = useRef(0);
  function ensureLoop() {
    if (raf.current) return;
    last.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  }
  function tick(ts: number) {
    const dt = Math.min(0.05, (ts - last.current) / 1000);
    last.current = ts;
    let moving = false;
    reels.current.forEach((r, i) => {
      if (r.mode === "spin") {
        r.p = (r.p + r.v * dt) % r.n;
        drawReel(i);
        moving = true;
      } else if (r.mode === "stop") {
        const k = Math.min(1, (ts - r.t0) / r.dur);
        const e = 1 - (1 - k) * (1 - k) * (1 - k);
        r.p = r.p0 + (r.pt - r.p0) * e;
        drawReel(i);
        moving = true;
        if (k >= 1) {
          r.p = r.pt % r.n;
          r.mode = "idle";
          reelEls.current[i]?.classList.remove(s.spin);
          const f = r.onstop;
          r.onstop = undefined;
          f?.();
        }
      }
    });
    const fxActive = drawFx(dt);
    if (moving || fxActive) raf.current = requestAnimationFrame(tick);
    else raf.current = 0;
  }
  function drawFx(dt: number) {
    const c = fxRef.current;
    if (!c) return false;
    const fc = c.getContext("2d")!;
    const { W, H, font } = size.current;
    const P = parts.current;
    if (!P.length && rain.current <= 0) {
      fc.clearRect(0, 0, W, H);
      return false;
    }
    fc.clearRect(0, 0, W, H);
    if (rain.current > 0) {
      rain.current -= dt;
      const n = Math.round(dt * 30);
      for (let i = 0; i < n && P.length < MAXP; i++) {
        coin(rr(0, W), -20, rr(-60, 60), rr(80, 300));
        if (Math.random() < 0.5) conf();
      }
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.k === 0) {
        p.vy += 1000 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        if (p.y > H - p.r && p.vy > 0) {
          p.y = H - p.r;
          if (p.b < 2) {
            p.vy *= -0.45;
            p.vx *= 0.7;
            p.b++;
          } else {
            p.vy = 0;
            p.vx *= 0.9;
            p.f += dt * 1.5;
          }
        }
        if (p.f > 1 || p.x < -40 || p.x > W + 40) {
          P.splice(i, 1);
          continue;
        }
        const h = p.r;
        const w = Math.max(1.5, Math.abs(Math.cos(p.a)) * h);
        fc.save();
        fc.translate(p.x, p.y);
        fc.globalAlpha = 1 - p.f;
        fc.fillStyle = p.c;
        fc.strokeStyle = "#fff";
        fc.lineWidth = 1.5;
        fc.beginPath();
        fc.ellipse(0, 0, w, h, 0, 0, 6.283);
        fc.fill();
        fc.stroke();
        if (w > h * 0.3) {
          fc.scale(w / h, 1);
          fc.fillStyle = "rgba(60,0,70,.7)";
          fc.font = `900 ${h * 1.05}px ${font}, sans-serif`;
          fc.textAlign = "center";
          fc.textBaseline = "middle";
          fc.fillText("$", 0, 1);
        }
        fc.restore();
      } else if (p.k === 1) {
        p.ph += dt * 3;
        p.x += (p.vx + Math.sin(p.ph) * 50) * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        if (p.y > H + 20) {
          P.splice(i, 1);
          continue;
        }
        fc.save();
        fc.translate(p.x, p.y);
        fc.rotate(p.a);
        fc.fillStyle = p.c;
        fc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.ph) + 0.15));
        fc.restore();
      } else {
        p.t += dt;
        if (p.t > p.l) {
          P.splice(i, 1);
          continue;
        }
        p.px = p.x;
        p.py = p.y;
        p.vy += 220 * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        fc.globalAlpha = 1 - p.t / p.l;
        fc.strokeStyle = p.c;
        fc.lineWidth = 2.5;
        fc.beginPath();
        fc.moveTo(p.px, p.py);
        fc.lineTo(p.x, p.y);
        fc.stroke();
        fc.globalAlpha = 1;
      }
    }
    return true;
  }

  // ---------- suara (WebAudio, tanpa file) ----------
  function ac() {
    if (!acRef.current) {
      try {
        acRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      } catch {}
    }
    if (acRef.current?.state === "suspended") acRef.current.resume();
    return acRef.current;
  }
  function tone(f: number, d: number, type: OscillatorType, v: number, t0 = 0, f2?: number) {
    if (muteRef.current) return;
    const a = ac();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    const t = a.currentTime + t0;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(a.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  function fanfare() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.22, "square", 0.05, i * 0.1));
    [1047, 1319, 1568].forEach((f) => tone(f, 0.9, "sawtooth", 0.03, 0.65));
    for (let i = 0; i < 16; i++) tone(rr(1700, 3000), 0.12, "triangle", 0.035, 0.3 + i * 0.12);
  }

  // ---------- efek ----------
  const retrig = (el: HTMLElement | null, c: string) => {
    if (!el) return;
    el.classList.remove(c);
    void el.offsetWidth;
    el.classList.add(c);
  };
  function land(i: number) {
    retrig(reelEls.current[i], s.land);
    if (!RM.current) {
      const b = reelEls.current[i]?.getBoundingClientRect();
      if (b) burst(b.left + b.width / 2, b.top + b.height / 2, 12, ["#00f0ff", "#ffe600", "#fff"], 220);
    }
    tone(190, 0.16, "sine", 0.14, 0, 45);
    tone(1100, 0.05, "square", 0.025);
  }
  function decode(txt: string) {
    clearInterval(scrInt.current);
    const el = nmRef.current;
    if (!el) return;
    if (RM.current) {
      el.textContent = txt;
      return;
    }
    const ch = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@";
    let n = 0;
    scrInt.current = window.setInterval(() => {
      n += 1.1;
      const k = Math.floor(n);
      el.textContent = txt
        .split("")
        .map((c, i) => (c === " " || i < k ? c : ch[(Math.random() * ch.length) | 0]))
        .join("");
      if (k >= txt.length) {
        clearInterval(scrInt.current);
        el.textContent = txt;
      }
    }, 35);
  }
  function celebrate(grand: boolean) {
    retrig(flashRef.current, s.flashOn);
    fanfare();
    if (RM.current) return;
    const cab = rootRef.current?.querySelector(`.${s.cab}`)?.getBoundingClientRect();
    const { W, H } = size.current;
    const cx = cab ? cab.left + cab.width / 2 : W / 2;
    const cy = cab ? cab.top + cab.height * 0.5 : H / 2;
    for (let i = 0; i < (grand ? 50 : 32); i++) coin(cx + rr(-90, 90), cy, rr(-480, 480), -rr(500, 1000));
    for (let i = 0; i < (grand ? 60 : 36); i++) conf();
    (grand ? [0, 220, 500, 800, 1150, 1500] : [0, 300, 700]).forEach((ms) => later(() => burst(rr(W * 0.12, W * 0.88), rr(H * 0.1, H * 0.45), 40, [pk(CC), pk(CC), "#fff"], rr(220, 360)), ms));
    rain.current = grand ? 3.5 : 2;
    ensureLoop();
  }
  function endWin() {
    clearTimeout(winT.current);
    setPhase((p) => (p === "win" ? "idle" : p));
  }

  // ---------- tarik tuas ----------
  async function pull() {
    if (busyRef.current || !data) return;
    setPopup(null);
    if (!data.stats.pool) {
      setResult({ kind: "msg", text: data.stats.eligible ? "Semua peserta kategori ini sudah mendapat hadiah" : "Belum ada peserta di kategori ini", err: true });
      return;
    }
    if (data.prizes.length) {
      const pz = data.prizes.find((p) => p.id === prizeId);
      if (!pz || pz.won >= pz.quantity) {
        setResult({ kind: "msg", text: data.prizes.every((p) => p.won >= p.quantity) ? "Semua hadiah kategori ini sudah habis" : "Pilih hadiah yang akan diundi", err: true });
        return;
      }
    }
    ac();
    endWin();
    clearInterval(scrInt.current);
    busyRef.current = true;
    setBusy(true);
    setJp(false);
    setPulled(true);
    later(() => setPulled(false), 700);
    setResult({ kind: "msg", text: "Mengundi…" });
    tone(320, 0.3, "sawtooth", 0.05, 0, 80);
    const started = performance.now();
    const req = api<{ winner: Winner; source: string }>("/api/admin/undian/draw", { json: { categoryId, prizeId: data.prizes.length ? prizeId : null, prize: prize.trim() } });
    later(() => {
      reels.current.forEach((r, i) => {
        r.mode = "spin";
        reelEls.current[i]?.classList.add(s.spin);
      });
      setPhase("spinning");
      ensureLoop();
      clearInterval(tickInt.current);
      tickInt.current = window.setInterval(() => {
        if (reels.current.some((r) => r.mode === "spin")) tone(480 + rr(0, 120), 0.03, "square", 0.018);
      }, 80);
    }, 380);

    let res: { winner: Winner; source: string };
    try {
      res = await req;
    } catch (e) {
      const msg = e instanceof ClientApiError ? e.message : "Gagal mengundi.";
      later(() => {
        reels.current.forEach((_, i) => stopReel(i, "", 600, () => {}));
        clearInterval(tickInt.current);
        setPhase("idle");
        setResult({ kind: "msg", text: msg, err: true });
        busyRef.current = false;
        setBusy(false);
        load();
      }, Math.max(0, 900 - (performance.now() - started)));
      return;
    }

    const grand = data.category.is_grand;
    const target = reelTarget(res.source, data.layout.cols);
    const first = Math.max(0, (grand ? 2600 : 1700) - (performance.now() - started));
    const gap = grand ? 1100 : 420;
    const dur = grand ? 1500 : 1100;
    const lastI = target.length - 1;
    target.forEach((sym, i) =>
      later(
        () =>
          stopReel(i, sym, dur, () => {
            land(i);
            if (i === lastI) finish(res.winner, grand);
          }),
        first + i * gap,
      ),
    );
  }

  function finish(w: Winner, grand: boolean) {
    clearInterval(tickInt.current);
    setPhase("win");
    winT.current = window.setTimeout(() => setPhase("idle"), 6000);
    setResult({ kind: "win", w });
    setPopup(w);
    setSr(`Pemenang ${w.category_name}: ${w.name}, ${w.dept}${w.prize ? `, hadiah ${w.prize}` : ""}`);
    setJp(true);
    setNewId(w.id);
    setData((d) =>
      d && {
        ...d,
        winners: [w, ...d.winners],
        stats: { ...d.stats, pool: Math.max(0, d.stats.pool - 1), winners: d.stats.winners + 1 },
        categories: d.categories.map((c) => (c.id === w.category_id ? { ...c, pool: Math.max(0, c.pool - 1), winners: c.winners + 1 } : c)),
        prizes: d.prizes.map((p) => (p.id === w.prize_id ? { ...p, won: p.won + 1 } : p)),
      },
    );
    // Hadiah ini habis → pilih otomatis hadiah berikutnya yang masih tersisa.
    if (data?.prizes.length) {
      const next = data.prizes.map((p) => (p.id === w.prize_id ? { ...p, won: p.won + 1 } : p));
      const cur = next.find((p) => p.id === prizeId);
      if (!cur || cur.won >= cur.quantity) setPrizeId(next.find((p) => p.won < p.quantity)?.id ?? "");
    }
    busyRef.current = false;
    setBusy(false);
    celebrate(grand);
  }
  // Nama di pop-up di-"decode" setelah pop-up tampil.
  useEffect(() => {
    if (popup) decode(popup.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popup]);

  async function reset() {
    if (busyRef.current || !data) return;
    if (!confirm(`Reset ${data.stats.winners} pemenang kategori "${data.category.name}"? Mereka kembali menjadi peserta undian.`)) return;
    try {
      await api("/api/admin/undian/reset", { json: { categoryId } });
      endWin();
      clearInterval(scrInt.current);
      setJp(false);
      setSr("");
      setResult({ kind: "msg", text: "Pemenang direset. Tarik tuas untuk memulai" });
      load();
    } catch (e) {
      setResult({ kind: "msg", text: e instanceof ClientApiError ? e.message : "Gagal reset.", err: true });
    }
  }

  // Spasi / Enter = tarik tuas (kecuali sedang mengetik).
  const pullRef = useRef(pull);
  pullRef.current = pull;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Pop-up pemenang terbuka: Esc / Spasi / Enter menutupnya (tidak langsung mengundi lagi).
      if (popupRef.current) {
        if (e.key === "Escape" || e.code === "Space" || e.key === "Enter") {
          e.preventDefault();
          setPopup(null);
        }
        return;
      }
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, button, a")) return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        pullRef.current();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const toggleMute = () => {
    muteRef.current = !muteRef.current;
    setMute(muteRef.current);
    if (!muteRef.current) ac();
  };
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const cat = data?.category;
  const tickerText = cat
    ? (() => {
        const h = `MOONIVERSE  •  ${cat.name.toUpperCase()}  •  `.repeat(6);
        return h + h;
      })()
    : "";
  const myWinners = data?.winners.filter((w) => w.category_id === categoryId) ?? [];

  return (
    <div ref={rootRef} className={`${s.stage} ${phase === "spinning" ? s.spinning : ""} ${phase === "win" ? s.win : ""}`}>
      <div className={s.stars} />
      <div className={s.stars2} />
      <div className={s.sun} />
      <div className={s.floor} />
      <div className={s.beams} />
      <canvas ref={fxRef} className={s.fx} />
      <div ref={flashRef} className={s.flash} />
      <div className={s.sr} aria-live="polite">
        {sr}
      </div>

      <div className={s.bar}>
        <a className={`${s.b} ${s.small}`} href="/admin/undian">
          ← Panel
        </a>
        <div className={s.barGroup}>
          <button className={`${s.b} ${s.small}`} onClick={fullscreen} aria-label="Layar penuh">
            <IconExpand size={16} />
          </button>
          <button className={`${s.b} ${s.small}`} onClick={toggleMute} aria-label="Nyalakan atau matikan suara">
            {mute ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
          </button>
        </div>
      </div>

      <main className={s.main}>
        <h1 className={s.title}>Mooniverse</h1>
        <p className={s.sub}>{loadErr ?? (data ? `Undian ${cat!.name} · ${data.stats.eligible} peserta` : "Memuat…")}</p>
        {data && data.categories.length > 1 && (
          <select
            className={s.catSelect}
            value={categoryId}
            disabled={busy}
            onChange={(e) => router.push(`/admin/layar-undian/${e.target.value}`)}
            aria-label="Pilih kategori undian"
          >
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — sisa {c.pool}
              </option>
            ))}
          </select>
        )}

        {data && data.prizes.length > 0 && (
          <p className={s.nowPrize}>
            {(() => {
              const pz = data.prizes.find((p) => p.id === prizeId);
              return pz ? (
                <>
                  Hadiah: <b><IconGift className={s.ico} /> {pz.name}</b> <span>· sisa {pz.quantity - pz.won} dari {pz.quantity}</span>
                </>
              ) : (
                <>Semua hadiah kategori ini sudah terundi</>
              );
            })()}
          </p>
        )}
        <div className={s.cab}>
          <div className={s.tk}>
            <span>{tickerText}</span>
          </div>
          <div className={s.bulbs} />
          <div className={s.row}>
            <div className={`${s.reels} ${jp ? s.jp : ""}`} style={{ "--n": data?.layout.cols ?? 7 } as React.CSSProperties}>
              <i className={s.pay} />
              {data?.layout.symbols.map((sym, i) => (
                <ReelCol
                  key={`${layoutKey}-${i}`}
                  symbols={sym}
                  dot={data.layout.dots.includes(i + 1)}
                  reelRef={(el) => {
                    reelEls.current[i] = el;
                  }}
                  stripRef={(el) => {
                    stripEls.current[i] = el;
                  }}
                />
              ))}
            </div>
            <button className={`${s.lever} ${pulled ? s.pull : ""}`} onClick={pull} disabled={busy || !data} aria-label="Tarik tuas untuk mengundi">
              <span className={s.arm}>
                <span className={s.ball} />
              </span>
              <span className={s.base} />
            </button>
          </div>
          <div className={s.hint}>▼ TARIK TUAS ▼</div>
          <div className={`${s.bulbs} ${s.bulbsBottom}`} />
        </div>

        <div className={s.res}>
          {result.kind === "msg" ? (
            <div className={`${s.dp} ${result.err ? s.err : ""}`}>{result.text}</div>
          ) : (
            <button className={s.lastWin} onClick={() => setPopup(result.w)}>
              <IconTrophy className={s.ico} /> {result.w.name} <span>· tampilkan lagi</span>
            </button>
          )}
        </div>

        <div className={s.ctl}>
          {data && data.prizes.length > 0 ? (
            <select className={s.input} value={prizeId} onChange={(e) => setPrizeId(e.target.value)} disabled={busy} aria-label="Hadiah yang diundi">
              <option value="" disabled>
                Pilih hadiah…
              </option>
              {data.prizes.map((p) => (
                <option key={p.id} value={p.id} disabled={p.won >= p.quantity}>
                  {p.name} — {p.won >= p.quantity ? "habis" : `sisa ${p.quantity - p.won}/${p.quantity}`}
                </option>
              ))}
            </select>
          ) : (
            <input className={s.input} value={prize} onChange={(e) => setPrize(e.target.value)} maxLength={120} placeholder="Nama hadiah (opsional)" aria-label="Nama hadiah" />
          )}
          <button className={`${s.b} ${s.bDanger}`} onClick={reset} disabled={busy || !data?.stats.winners}>
            Reset pemenang
          </button>
        </div>
        <div className={s.stat}>
          <span>
            Sisa peserta: <b>{data?.stats.pool ?? 0}</b>
          </span>
          <span>
            Pemenang: <b>{data?.stats.winners ?? 0}</b>
          </span>
          <span>
            Total peserta: <b>{data?.stats.eligible ?? 0}</b>
          </span>
        </div>

        <div className={s.card}>
          <h2 className={s.h2}>Daftar Pemenang · {cat?.name}</h2>
          {myWinners.length ? (
            <ol className={s.list} reversed>
              {myWinners.map((w) => (
                <li key={w.id} className={w.id === newId ? s.new : undefined}>
                  <b>{w.name}</b> <span className={s.n}>{w.nik}</span>
                  <small>
                    {w.dept || "—"}
                    {w.prize ? ` · ${w.prize}` : ""}
                  </small>
                </li>
              ))}
            </ol>
          ) : (
            <div className={s.mut}>Belum ada pemenang.</div>
          )}
          {data && data.winners.length > myWinners.length && (
            <p className={s.mut} style={{ marginTop: 10 }}>
              {data.winners.length - myWinners.length} pemenang di kategori lain otomatis tidak ikut diundi lagi.
            </p>
          )}
        </div>
      </main>

      {popup && (
        <div className={s.modalBack} onClick={() => setPopup(null)}>
          <div className={s.modal} role="dialog" aria-modal="true" aria-labelledby="win-name" onClick={(e) => e.stopPropagation()} key={popup.id}>
            <div className={s.modalHead}>
              <span>Mooniverse · {popup.category_name}</span>
              <button className={s.modalX} onClick={() => setPopup(null)} aria-label="Tutup">
                <IconX size={16} />
              </button>
            </div>
            <div className={s.modalBody}>
              <div className={s.congrats}>
                <IconTrophy className={s.ico} /> Selamat!
              </div>
              <div className={s.nm} id="win-name" ref={nmRef} />
              <div className={s.dp}>{popup.dept || "—"}</div>
              <div className={s.nk}>{popup.nik}</div>
              {popup.prize && (
                <div className={s.prizeBox}>
                  <span>Mendapatkan</span>
                  <b>
                    <IconGift className={s.ico} /> {popup.prize}
                  </b>
                </div>
              )}
              <button className={s.b} style={{ marginTop: 18 }} onClick={() => setPopup(null)} autoFocus>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Satu kolom slot: strip simbol ×3 agar bisa berputar tanpa putus. Digerakkan imperatif (transform) oleh rAF. */
function ReelCol({ symbols, dot, reelRef, stripRef }: { symbols: string[]; dot: boolean; reelRef: (el: HTMLDivElement | null) => void; stripRef: (el: HTMLDivElement | null) => void }) {
  const items = [...symbols, ...symbols, ...symbols];
  return (
    <>
      <div className={s.r} ref={reelRef}>
        <div className={s.strip} ref={stripRef} style={{ transform: `translateY(calc(var(--h) * ${-symbols.length}))` }}>
          {items.map((c, k) => (
            <div key={k} className={s.it}>
              {c || " "}
            </div>
          ))}
        </div>
      </div>
      {dot && <div className={s.dot}>.</div>}
    </>
  );
}
