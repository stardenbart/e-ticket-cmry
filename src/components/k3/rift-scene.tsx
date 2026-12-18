"use client";

import { useEffect, useRef } from "react";
import { buildRift, innerRadius, riftBaseRadius, type Chip, type Rift } from "./rift-geometry";
import {
  SHATTER_SEC,
  chipsBetween,
  cutShards,
  drawChips,
  drawFloaters,
  drawGlow,
  drawHanging,
  drawShards,
  drawWall,
  sizeCanvas,
  type ShardSprite,
  type View,
} from "./rift-draw";

/**
 * closed     intact (dimmed) Mooniverse, no hole
 * grow       the rift opens from `from` to `to` over `growSec`, chips fall middle-first
 * open       rift at `to`: floaters drift, hanging chips sway, a chip drops now and then
 * shatter    the whole Mooniverse breaks into shards and falls away (release)
 * gone       nothing left: the K3 world fills the screen
 */
export type RiftMode = "closed" | "grow" | "open" | "shatter" | "gone";

type Props = {
  mode: RiftMode;
  from: number;
  to: number;
  growSec: number;
  heroSrc: string;
  reduced: boolean;
  /** The element that receives `--k3-hole` (current inner hole radius, px, unitless) for the countdown. */
  holeTarget: React.RefObject<HTMLElement | null>;
  onReady: () => void;
  onFailed: () => void;
  onGrown: () => void;
  onShattered: () => void;
  /** CSS class put on the scene while the wall shakes. */
  onQuake?: (on: boolean) => void;
};

const MAX_DPR = 2;

function view(): View {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { w, h, dpr: Math.min(MAX_DPR, window.devicePixelRatio || 1), cx: w / 2, cy: h / 2, R: riftBaseRadius(w, h) };
}

/** Opening curve: a hairline first, then the hole pushes outward and settles. */
function growEase(u: number) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u < 0.12 ? 0.06 * (u / 0.12) ** 2 : 0.06 + 0.94 * (1 - (1 - (u - 0.12) / 0.88) ** 2.4);
}

/** Inverse of growEase by bisection (for timing chips to the rim). */
function growEaseInv(p: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (growEase(mid) < p) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function RiftScene(p: Props) {
  const wallRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const hero = useRef<HTMLImageElement | null>(null);
  const rift = useRef<Rift | null>(null);
  const props = useRef(p);
  props.current = p;
  // Current opening, kept across mode changes (grow starts where the last frame was).
  const tNow = useRef(p.mode === "closed" ? 0 : p.from);

  // Load the Mooniverse picture once.
  useEffect(() => {
    rift.current = buildRift();
    const img = new Image();
    img.decoding = "async";
    img.src = p.heroSrc;
    let alive = true;
    img.decode().then(
      () => {
        if (!alive) return;
        hero.current = img;
        props.current.onReady();
      },
      () => alive && props.current.onFailed(),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.heroSrc]);

  // One effect per mode: paint, and run the frame loop only when something moves.
  const { mode, from, to, growSec, reduced } = p;
  useEffect(() => {
    let raf = 0;
    let stopped = false;
    let start = 0;
    let v = view();
    let sprites: ShardSprite[] | null = null;
    const wall = wallRef.current;
    const glow = glowRef.current;
    const fx = fxRef.current;
    if (!wall || !glow || !fx) return;

    const setHole = (t: number) => {
      const r = rift.current;
      const el = props.current.holeTarget.current;
      if (r && el) el.style.setProperty("--k3-hole", (innerRadius(r, t, 180) * v.R).toFixed(1));
    };

    const paintWall = (t: number) => {
      const r = rift.current;
      const img = hero.current;
      if (!r || !img) return;
      drawWall(sizeCanvas(wall, v), img, r, t, v);
      drawGlow(sizeCanvas(glow, v), r, t, v);
      setHole(t);
    };

    const fxCtx = () => sizeCanvas(fx, v);

    const ready = () => !!(rift.current && hero.current);

    // Idle chip drops: one small chip from near the rim every few seconds.
    const rimChips = () => (rift.current ? rift.current.chips.filter((c) => !c.hanging && c.frac > 0.8) : []);
    let drops: { chip: Chip; born: number }[] = [];
    let nextDrop = 2.5;
    let dropIdx = 0;

    const loop = (ts: number) => {
      if (stopped) return;
      if (!ready()) {
        raf = requestAnimationFrame(loop);
        return;
      }
      if (!start) start = ts;
      const sec = (ts - start) / 1000;
      const r = rift.current!;
      const ctx = fxCtx();
      ctx.clearRect(0, 0, v.w, v.h);

      if (mode === "grow") {
        const u = growSec > 0 ? sec / growSec : 1;
        const t = from + (to - from) * growEase(u);
        tNow.current = t;
        paintWall(t);
        drawChips(ctx, r, drops, sec, t, v);
        drawFloaters(ctx, r, sec, t, v, Math.min(1, Math.max(0, (t / Math.max(to, 0.01) - 0.6) / 0.3)));
        if (t > from + 0.02) drawHanging(ctx, r, sec, t, v);
        if (u >= 1 && sec > growSec + 1.7) {
          props.current.onQuake?.(false);
          props.current.onGrown();
          return;
        }
        if (u >= 0.45) props.current.onQuake?.(false);
      } else if (mode === "open") {
        const t = tNow.current;
        if (sec > nextDrop) {
          const pool = rimChips();
          if (pool.length) drops = [...drops.filter((d) => sec - d.born < 2), { chip: pool[dropIdx++ % pool.length], born: sec }];
          nextDrop = sec + 3.5 + ((dropIdx * 7) % 5);
        }
        drawChips(ctx, r, drops, sec, t, v);
        drawHanging(ctx, r, sec, t, v);
        drawFloaters(ctx, r, sec, t, v);
      } else if (mode === "shatter") {
        if (!sprites) {
          sprites = cutShards(wall, glow, r, tNow.current, v);
          wall.style.visibility = "hidden";
          glow.style.visibility = "hidden";
        }
        drawShards(ctx, sprites, sec, v);
        if (sec > SHATTER_SEC) {
          ctx.clearRect(0, 0, v.w, v.h);
          props.current.onQuake?.(false);
          props.current.onShattered();
          return;
        }
        if (sec > 0.6) props.current.onQuake?.(false);
      }
      raf = requestAnimationFrame(loop);
    };

    if (mode === "closed") {
      tNow.current = 0;
      const paint = () => (ready() ? (paintWall(0), fxCtx().clearRect(0, 0, v.w, v.h)) : (raf = requestAnimationFrame(paint)));
      paint();
    } else if (mode === "gone") {
      wall.style.visibility = "hidden";
      glow.style.visibility = "hidden";
      fxCtx().clearRect(0, 0, v.w, v.h);
    } else if (reduced && mode !== "shatter") {
      // Calm version: final pose, no movement.
      tNow.current = to;
      const paint = () => {
        if (!ready()) return (raf = requestAnimationFrame(paint));
        paintWall(to);
        const ctx = fxCtx();
        ctx.clearRect(0, 0, v.w, v.h);
        drawHanging(ctx, rift.current!, 0, to, v);
        drawFloaters(ctx, rift.current!, 0, to, v);
        if (mode === "grow") props.current.onGrown();
      };
      paint();
    } else if (reduced && mode === "shatter") {
      props.current.onShattered();
    } else {
      if (mode === "grow") {
        tNow.current = from;
        // Chips break loose as the rim passes them; timing follows the opening curve.
        const list = chipsBetween(rift.current ?? buildRift(), from, to);
        drops = list.map(({ chip, at }) => ({ chip, born: growSec * growEaseInv((at - from) / Math.max(0.001, to - from)) }));
        props.current.onQuake?.(true);
      } else if (mode === "open") {
        tNow.current = to;
        const ready0 = () => (ready() ? paintWall(to) : requestAnimationFrame(ready0));
        ready0();
      } else if (mode === "shatter") {
        props.current.onQuake?.(true);
      }
      raf = requestAnimationFrame(loop);
    }

    // Resize: repaint at the new size (the grow loop repaints by itself).
    const onResize = () => {
      v = view();
      if (mode === "open" || mode === "closed" || (reduced && mode !== "shatter")) {
        paintWall(mode === "closed" ? 0 : tNow.current);
        if (reduced && rift.current) {
          const ctx = fxCtx();
          ctx.clearRect(0, 0, v.w, v.h);
          drawHanging(ctx, rift.current, 0, tNow.current, v);
          drawFloaters(ctx, rift.current, 0, tNow.current, v);
        }
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [mode, from, to, growSec, reduced]);

  return (
    <>
      <canvas ref={wallRef} className="k3-layer k3-wall" aria-hidden />
      <canvas ref={glowRef} className="k3-layer k3-glow" aria-hidden />
      <canvas ref={fxRef} className="k3-layer k3-fx" aria-hidden />
    </>
  );
}
