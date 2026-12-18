/**
 * Canvas 2D drawing for the Bulan K3 rift (browser only, no React). Geometry comes from
 * rift-geometry.ts; this file only paints it.
 *
 * Three canvases, so each frame repaints as little as possible:
 *   wall  the dimmed Mooniverse picture with the hole cut out + dark crack lines.
 *         Repainted only while the rift grows; static afterwards.
 *   glow  gold rim light + gold crack cores. Repainted with the wall; it "breathes" with a
 *         CSS opacity animation (compositor only).
 *   fx    falling chips, hanging chips, floating debris; the only per-frame canvas.
 */
import { outline, radiusAt, reachT, shards, type Chip, type Crack, type Pt, type Rift, type Shard } from "./rift-geometry";

export type View = { w: number; h: number; dpr: number; cx: number; cy: number; R: number };

/** Gold rim + crack light strength. 1 = the v2 preview; Dave asked for more. */
export const GLOW = 1.7;

const GOLD = "215 168 78";
const GOLD_HOT = "255 214 140";
const GRAVITY = 2.6; // units of R per s²

/** object-fit: cover crop of an image into w×h (focus = object-position). */
export function cover(iw: number, ih: number, w: number, h: number, fx = 0.5, fy = 0.5) {
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  return { sx: (iw - sw) * fx, sy: (ih - sh) * fy, sw, sh };
}

export function sizeCanvas(c: HTMLCanvasElement, v: View) {
  const W = Math.round(v.w * v.dpr);
  const H = Math.round(v.h * v.dpr);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext("2d")!;
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  return ctx;
}

function holePath(ctx: CanvasRenderingContext2D, rift: Rift, t: number, v: View) {
  const pts = outline(rift, t, 540);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(v.cx + x * v.R, v.cy + y * v.R) : ctx.moveTo(v.cx + x * v.R, v.cy + y * v.R)));
  ctx.closePath();
}

/** Live Mooniverse home dim (hero-carousel.tsx): rgba(2,10,23) .70 / .55 / .75 / .60. */
function homeDim(ctx: CanvasRenderingContext2D, v: View) {
  const g = ctx.createLinearGradient(0, 0, 0, v.h);
  g.addColorStop(0, "rgba(2,10,23,0.7)");
  g.addColorStop(0.35, "rgba(2,10,23,0.55)");
  g.addColorStop(0.7, "rgba(2,10,23,0.75)");
  g.addColorStop(1, "rgba(2,10,23,0.6)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, v.w, v.h);
}

/** How much of a crack is drawn at opening t (cracks run outward after the rim reaches them). */
function crackReveal(c: Crack, t: number) {
  if (t <= c.start) return 0;
  return Math.min(1, (t - c.start) / Math.max(0.15, 1 - c.start) / 0.85);
}

function crackPaths(rift: Rift, t: number, v: View, each: (pts: Pt[], width: number) => void) {
  const walk = (c: Crack, ox: number, oy: number, reveal: number, scale: number) => {
    const n = Math.max(2, Math.floor(c.pts.length * reveal));
    const pts = c.pts.slice(0, n).map(([x, y]) => [ox + x * scale * v.R, oy + y * scale * v.R] as const);
    each(pts, c.width * v.R);
    for (const b of c.branches) {
      if (b.at >= n) continue;
      const [bx, by] = pts[Math.min(b.at, pts.length - 1)];
      const br = Math.min(1, (reveal - b.at / c.pts.length) * 3);
      if (br > 0) walk(b.crack, bx, by, br, scale);
    }
  };
  for (const c of rift.cracks) {
    const reveal = crackReveal(c, t);
    if (reveal <= 0) continue;
    const rr = radiusAt(rift, c.theta, t) * 0.98;
    // Cracks are a little shorter while the rift is small, full length when open.
    walk(c, v.cx + rr * Math.cos(c.theta) * v.R, v.cy + rr * Math.sin(c.theta) * v.R, reveal, 0.55 + 0.45 * Math.min(1, t));
  }
}

function strokePts(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** Wall: dimmed Mooniverse, dark crack lines, hole cut out, dark broken lip. */
export function drawWall(ctx: CanvasRenderingContext2D, hero: CanvasImageSource & { width: number; height: number }, rift: Rift, t: number, v: View) {
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, v.w, v.h);
  const c = cover(hero.width, hero.height, v.w, v.h);
  ctx.drawImage(hero, c.sx, c.sy, c.sw, c.sh, 0, 0, v.w, v.h);
  homeDim(ctx, v);
  if (t <= 0) return;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Crack shadow: a soft dark band, then the split itself.
  crackPaths(rift, t, v, (pts, w) => {
    ctx.strokeStyle = "rgba(2,4,10,0.45)";
    ctx.lineWidth = w * 2.6;
    strokePts(ctx, pts);
    ctx.strokeStyle = "rgba(3,4,8,0.97)";
    ctx.lineWidth = w;
    strokePts(ctx, pts);
  });

  // Broken lip: a dark rim band just outside the hole reads as wall thickness.
  holePath(ctx, rift, t, v);
  ctx.strokeStyle = "rgba(4,6,12,0.85)";
  ctx.lineWidth = Math.max(3, v.R * 0.03);
  ctx.stroke();

  ctx.globalCompositeOperation = "destination-out";
  holePath(ctx, rift, t, v);
  ctx.fillStyle = "#000"; // opaque: removes the wall completely inside the hole
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
}

/** Gold light: wide soft rim glow spilling both ways, hot thin edge, glowing crack cores. */
export function drawGlow(ctx: CanvasRenderingContext2D, rift: Rift, t: number, v: View) {
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, v.w, v.h);
  if (t <= 0) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const k = GLOW;
  const R = v.R;
  // Stacked strokes instead of shadowBlur: much cheaper on phones, same soft falloff.
  const passes: [number, number, string][] = [
    [0.16, 0.05 * k, GOLD],
    [0.1, 0.08 * k, GOLD],
    [0.055, 0.13 * k, GOLD],
    [0.026, 0.22 * k, GOLD_HOT],
    [0.008, Math.min(1, 0.75 * k), GOLD_HOT],
  ];
  for (const [w, a, col] of passes) {
    holePath(ctx, rift, t, v);
    ctx.strokeStyle = `rgb(${col} / ${Math.min(1, a)})`;
    ctx.lineWidth = Math.max(1.2, w * R);
    ctx.stroke();
  }
  // Crack cores: light leaking from the rift into the split, strong at the rim, dying out
  // along the crack. The cracks stay mostly dark; only their inner part glows.
  crackPaths(rift, t, v, (pts, w) => {
    const lit = pts.slice(0, Math.max(2, Math.ceil(pts.length * 0.45)));
    ctx.strokeStyle = `rgb(${GOLD} / ${0.07 * k})`;
    ctx.lineWidth = w * 2.4;
    strokePts(ctx, lit);
    const core = lit.slice(0, Math.max(2, Math.ceil(lit.length * 0.6)));
    ctx.strokeStyle = `rgb(${GOLD_HOT} / ${Math.min(1, 0.42 * k)})`;
    ctx.lineWidth = Math.max(0.7, w * 0.28);
    strokePts(ctx, core);
  });
}

/* ---------- fx: chips and floaters ---------- */

function chipPoly(ctx: CanvasRenderingContext2D, shape: Pt[], R: number) {
  ctx.beginPath();
  shape.forEach(([x, y], i) => (i ? ctx.lineTo(x * R, y * R) : ctx.moveTo(x * R, y * R)));
  ctx.closePath();
}

function stone(ctx: CanvasRenderingContext2D, alpha: number, R: number) {
  ctx.fillStyle = `rgba(22,24,38,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = `rgb(${GOLD_HOT} / ${alpha * 0.8})`;
  ctx.lineWidth = Math.max(0.7, R * 0.0028);
  ctx.stroke();
}

/** Seconds a falling chip stays visible. */
const CHIP_LIFE = 1.6;

/**
 * Chips break loose middle-first while the rift grows (time = opening progress `t`,
 * mapped to seconds by `growSec`), then fall with gravity, spin and fade.
 * Hanging chips sit on the rim and sway.
 */
export function drawChips(ctx: CanvasRenderingContext2D, rift: Rift, chips: { chip: Chip; born: number }[], now: number, t: number, v: View) {
  for (const { chip, born } of chips) {
    const age = now - born;
    if (age < 0 || age > CHIP_LIFE) continue;
    const rr = chip.frac * radiusAt(rift, chip.theta, t);
    const x0 = v.cx + rr * Math.cos(chip.theta) * v.R;
    const y0 = v.cy + rr * Math.sin(chip.theta) * v.R;
    const x = x0 + chip.drift * age * v.R;
    const y = y0 + 0.5 * GRAVITY * age * age * v.R;
    const a = 1 - age / CHIP_LIFE;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(chip.spin * age);
    chipPoly(ctx, chip.shape, v.R);
    stone(ctx, a, v.R);
    ctx.restore();
  }
}

export function drawHanging(ctx: CanvasRenderingContext2D, rift: Rift, now: number, t: number, v: View) {
  for (const chip of rift.chips) {
    if (!chip.hanging) continue;
    const rr = chip.frac * radiusAt(rift, chip.theta, t);
    ctx.save();
    ctx.translate(v.cx + rr * Math.cos(chip.theta) * v.R, v.cy + rr * Math.sin(chip.theta) * v.R);
    ctx.rotate(((chip.tilt + 6 * Math.sin(now * 1.3 + chip.spin)) * Math.PI) / 180);
    chipPoly(ctx, chip.shape, v.R);
    stone(ctx, 0.95, v.R);
    ctx.restore();
  }
}

/** Floating debris inside the rift, near the rim: slow bob + turn, warm halo. */
export function drawFloaters(ctx: CanvasRenderingContext2D, rift: Rift, now: number, t: number, v: View, alpha = 1) {
  if (alpha <= 0) return;
  for (const f of rift.floaters) {
    const bob = Math.sin(now * 0.7 + f.bob);
    const rr = (f.frac - 0.025 * (1 + bob)) * radiusAt(rift, f.theta, t);
    const x = v.cx + rr * Math.cos(f.theta) * v.R;
    const y = v.cy + rr * Math.sin(f.theta) * v.R + bob * 0.012 * v.R;
    const s = f.size * v.R;
    // halo
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3.2);
    g.addColorStop(0, `rgb(${GOLD_HOT} / ${0.32 * alpha})`);
    g.addColorStop(1, `rgb(${GOLD} / 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - s * 3.2, y - s * 3.2, s * 6.4, s * 6.4);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.rot + f.spin * now);
    ctx.beginPath();
    for (let i = 0; i < f.sides; i++) {
      const a = (i / f.sides) * Math.PI * 2;
      const r = s * f.jitter[i];
      i ? ctx.lineTo(r * Math.cos(a), r * Math.sin(a)) : ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(30,28,40,${alpha})`;
    ctx.fill();
    ctx.strokeStyle = `rgb(${GOLD_HOT} / ${0.9 * alpha})`;
    ctx.lineWidth = Math.max(0.8, s * 0.14);
    ctx.stroke();
    ctx.restore();
  }
}

/** Chips that break loose between opening t0 and t1, in the order the rim reaches them. */
export function chipsBetween(rift: Rift, t0: number, t1: number): { chip: Chip; at: number }[] {
  const out: { chip: Chip; at: number }[] = [];
  for (const chip of rift.chips) {
    if (chip.hanging) continue;
    // A chip at frac f of the final radius breaks when the rim gets there.
    const at = reachT(rift, chip.theta, chip.frac);
    if (at > t0 && at <= t1) out.push({ chip, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

/* ---------- release shatter ---------- */

export type ShardSprite = { s: Shard; img: HTMLCanvasElement; x: number; y: number; w: number; h: number };

/** Cuts the current wall + glow into shard sprites (one small canvas each), done once at release. */
export function cutShards(wall: HTMLCanvasElement, glow: HTMLCanvasElement, rift: Rift, t: number, v: View): ShardSprite[] {
  const maxR = Math.hypot(v.w / 2, v.h / 2) / v.R;
  return shards(rift, t, maxR).map((s) => {
    const xs = s.poly.map((p) => v.cx + p[0] * v.R);
    const ys = s.poly.map((p) => v.cy + p[1] * v.R);
    const x = Math.max(0, Math.floor(Math.min(...xs)));
    const y = Math.max(0, Math.floor(Math.min(...ys)));
    const w = Math.max(1, Math.min(v.w, Math.ceil(Math.max(...xs))) - x);
    const h = Math.max(1, Math.min(v.h, Math.ceil(Math.max(...ys))) - y);
    const img = document.createElement("canvas");
    img.width = Math.max(1, Math.round(w * v.dpr));
    img.height = Math.max(1, Math.round(h * v.dpr));
    const c = img.getContext("2d")!;
    c.setTransform(v.dpr, 0, 0, v.dpr, -x * v.dpr, -y * v.dpr);
    c.beginPath();
    s.poly.forEach(([px, py], i) => (i ? c.lineTo(v.cx + px * v.R, v.cy + py * v.R) : c.moveTo(v.cx + px * v.R, v.cy + py * v.R)));
    c.closePath();
    c.save();
    c.clip();
    c.setTransform(1, 0, 0, 1, -x * v.dpr, -y * v.dpr);
    c.drawImage(wall, 0, 0);
    c.drawImage(glow, 0, 0);
    c.restore();
    // gold seam on every shard edge
    c.strokeStyle = `rgb(${GOLD_HOT} / 0.7)`;
    c.lineWidth = 1.2;
    c.stroke();
    return { s, img, x, y, w, h };
  });
}

/** Seconds from the tap until the last shard has fallen away. */
export const SHATTER_SEC = 3.2;

export function drawShards(ctx: CanvasRenderingContext2D, sprites: ShardSprite[], sec: number, v: View) {
  ctx.clearRect(0, 0, v.w, v.h);
  for (const sp of sprites) {
    const age = sec - 0.35 - sp.s.delay; // 0.35 s of trembling first
    const cx = sp.x + sp.w / 2;
    const cy = sp.y + sp.h / 2;
    let dx = 0;
    let dy = 0;
    let rot = 0;
    let a = 1;
    if (age < 0) {
      // tremble in place, harder just before it lets go
      const amp = Math.min(1, (sec + 0.2) / 0.6) * 1.6;
      dx = Math.sin(sec * 61 + sp.s.spin * 9) * amp;
      dy = Math.cos(sec * 53 + sp.s.spin * 7) * amp;
    } else {
      dx = sp.s.vx * age * v.R;
      dy = (-0.18 * age + 0.5 * GRAVITY * 1.3 * age * age) * v.R;
      rot = sp.s.spin * age;
      a = Math.max(0, 1 - age / 1.6);
    }
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(cx + dx, cy + dy);
    ctx.rotate(rot);
    ctx.drawImage(sp.img, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
