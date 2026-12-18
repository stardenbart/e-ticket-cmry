/**
 * Bulan K3 rift geometry — pure, deterministic, no DOM (unit-tested in tests/k3-rift.test.ts).
 *
 * Ported from design/k3/rift.py (the approved preview). All lengths are in units of R, the
 * rift's base radius in CSS px (see riftBaseRadius); the canvas scales them at draw time.
 * Same seed → same rift on every device and every visit.
 */

export type Pt = readonly [number, number];

export type Crack = {
  theta: number;
  /** Polyline from the rim outward, relative to its start point (units of R). */
  pts: Pt[];
  width: number;
  start: number;
  branches: { at: number; crack: Crack }[];
};

export type Chip = { theta: number; frac: number; shape: Pt[]; spin: number; drift: number; tilt: number; hanging: boolean };
export type Floater = { theta: number; frac: number; size: number; sides: number; rot: number; spin: number; bob: number; jitter: number[] };

export type Rift = {
  harm: [number, number, number][];
  bites: [number, number, number][];
  lag: [number, number, number][];
  jag: Float32Array;
  cracks: Crack[];
  chips: Chip[];
  floaters: Floater[];
};

export const RIFT_SEED = 1707;

/** Rift size per countdown step (1 = first day … 4 = last day); 1.0 = full size. */
export const STEP_SIZE = [0.55, 0.7, 0.85, 1.0] as const;

/** Seeded PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    uniform: (lo: number, hi: number) => lo + (hi - lo) * next(),
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    sign: () => (next() < 0.5 ? -1 : 1),
    gauss: (sd: number) => {
      const u = Math.max(1e-9, next());
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next()) * sd;
    },
  };
}
type Rng = ReturnType<typeof rng>;

const TAU = Math.PI * 2;
const wrapAngle = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

export function buildRift(seed = RIFT_SEED): Rift {
  const g = rng(seed);
  const harm: [number, number, number][] = [];
  for (let k = 2; k < 10; k++) harm.push([k, g.uniform(0, TAU), (0.24 / k ** 0.9) * g.uniform(0.4, 1)]);
  const lag: [number, number, number][] = [];
  for (let k = 1; k < 5; k++) lag.push([k, g.uniform(0, TAU), (0.22 / k) * g.uniform(0.5, 1)]);

  // Multi-scale value noise around the rim (no sine rhythm → no visible pattern) + sparse notches.
  const n = 2048;
  const jag = new Float32Array(n);
  for (const [oct, amp] of [
    [9, 1],
    [23, 0.7],
    [57, 0.45],
    [131, 0.28],
    [311, 0.16],
  ] as const) {
    const knots = Array.from({ length: oct }, () => g.uniform(-1, 1));
    for (let i = 0; i < n; i++) {
      const x = (i / n) * oct;
      const i0 = Math.floor(x) % oct;
      let f = x - Math.floor(x);
      f = f * f * (3 - 2 * f);
      jag[i] += amp * (knots[i0] * (1 - f) + knots[(i0 + 1) % oct] * f);
    }
  }
  for (let k = 0; k < 40; k++) {
    const c = g.int(0, n - 1);
    const w = g.int(2, 9);
    const v = g.sign() * g.uniform(0.6, 1.6);
    for (let i = c; i < c + w; i++) jag[i % n] += v;
  }
  for (let i = 0; i < n; i++) jag[i] /= 1.6;

  const bites: [number, number, number][] = [];
  for (let k = 0; k < 7; k++) bites.push([g.uniform(0, TAU), g.uniform(0.04, 0.16), g.sign() * g.uniform(0.06, 0.16)]);

  const rift: Rift = { harm, bites, lag, jag, cracks: [], chips: [], floaters: [] };
  const count = 16;
  for (let i = 0; i < count; i++) {
    const th = ((i + g.uniform(-0.35, 0.35)) / count) * TAU;
    rift.cracks.push(walk(g, th, g.uniform(0.35, 1.15), g.uniform(0.01, 0.016), 0, g.uniform(0, 0.35)));
  }
  for (let i = 0; i < 46 + 7; i++) {
    const hanging = i >= 46;
    const size = g.uniform(0.0175, 0.075) * (hanging ? 0.7 : 1);
    const k = g.int(5, 7);
    const angs = Array.from({ length: k }, () => g.uniform(0, TAU)).sort((a, b) => a - b);
    rift.chips.push({
      theta: g.uniform(0, TAU),
      frac: hanging ? g.uniform(0.95, 1.02) : g.uniform(0.15, 0.96),
      shape: angs.map((a) => [Math.cos(a) * size * g.uniform(0.55, 1), Math.sin(a) * size * g.uniform(0.55, 1)] as const),
      spin: g.uniform(-4, 4),
      drift: g.uniform(-0.15, 0.15),
      tilt: g.uniform(-25, 25),
      hanging,
    });
  }
  for (let i = 0; i < 26; i++) {
    const sides = g.int(4, 6);
    rift.floaters.push({
      theta: g.uniform(0, TAU),
      frac: g.uniform(0.74, 0.95),
      size: g.uniform(0.0075, 0.0275),
      sides,
      rot: g.uniform(0, TAU),
      spin: g.uniform(-0.35, 0.35),
      bob: g.uniform(0, TAU),
      jitter: Array.from({ length: sides }, () => g.uniform(0.6, 1)),
    });
  }
  return rift;
}

function walk(g: Rng, th: number, length: number, width: number, depth: number, start: number): Crack {
  const pts: Pt[] = [[0, 0]];
  let ang = th;
  const stepLen = 0.0225;
  const steps = Math.max(4, Math.floor(length / stepLen));
  const branches: Crack["branches"] = [];
  for (let s = 0; s < steps; s++) {
    ang += g.gauss(0.28);
    ang = th + Math.max(-0.9, Math.min(0.9, ang - th)); // keep heading outward
    const [x, y] = pts[pts.length - 1];
    const seg = stepLen * g.uniform(0.6, 1.4);
    pts.push([x + seg * Math.cos(ang), y + seg * Math.sin(ang)]);
    if (depth < 2 && g.next() < 0.07) {
      branches.push({ at: s + 1, crack: walk(g, ang + g.sign() * g.uniform(0.5, 1.1), length * g.uniform(0.2, 0.45), width * 0.55, depth + 1, 0) });
    }
  }
  return { theta: th, pts, width, start, branches };
}

/** Rift radius (units of R) at angle `theta` when the rift is open to `t` (0 = closed, 1 = full). */
export function radiusAt(r: Rift, theta: number, t: number): number {
  if (t <= 0) return 0;
  let shape = 1;
  for (const [k, p, a] of r.harm) shape += a * Math.sin(k * theta + p);
  for (const [c, w, amp] of r.bites) {
    const d = wrapAngle(theta - c);
    shape += amp * Math.exp(-((d / w) ** 2));
  }
  let lag = 0;
  for (const [k, p, a] of r.lag) lag += a * (1 + Math.sin(k * theta + p));
  // Every direction starts together from the middle; some directions just open slower.
  let grow = Math.min(1, t) ** (1 + 2.5 * lag);
  grow = 1 - (1 - grow) ** 1.6;
  const th = ((theta % TAU) + TAU) % TAU;
  const jag = 1 + 0.05 * r.jag[Math.floor((th / TAU) * r.jag.length) % r.jag.length] * (0.6 + 0.4 * grow);
  return shape * jag * grow;
}

/** Closed outline of the hole (units of R, centred on 0,0). */
export function outline(r: Rift, t: number, n = 720): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const rr = radiusAt(r, th, t);
    out.push([rr * Math.cos(th), rr * Math.sin(th)]);
  }
  return out;
}

/** Smallest hole radius over all angles: the countdown must fit inside this (units of R). */
export function innerRadius(r: Rift, t: number, n = 360): number {
  let m = Infinity;
  for (let i = 0; i < n; i++) m = Math.min(m, radiusAt(r, (i / n) * TAU, t));
  return m;
}

/** Earliest t at which the rim has reached `frac` of its full radius at `theta`. */
export function reachT(r: Rift, theta: number, frac: number, steps = 60): number {
  const full = radiusAt(r, theta, 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (radiusAt(r, theta, t) / Math.max(full, 1e-6) >= frac * 0.98) return t;
  }
  return 1;
}

/** Base radius R (CSS px) for a viewport: ~0.37 of the short side, never wider than ~88% of the width. */
export function riftBaseRadius(w: number, h: number): number {
  return Math.max(60, Math.min(0.37 * h, 0.44 * w));
}

const DAY = 86_400_000;
const WIB = 7 * 3_600_000;
const wibDay = (ms: number) => Math.floor((ms + WIB) / DAY);

/**
 * Countdown step 1…4 from the WIB calendar days left until release: 4+ days left → 1,
 * 3 → 2, 2 → 3, the last day → 4. (Release 1 Jan 00:00 WIB → 28, 29, 30, 31 Dec = 1…4.)
 * No release date → 1.
 */
export function riftStep(nowMs: number, releaseMs: number | null): 1 | 2 | 3 | 4 {
  if (releaseMs === null) return 1;
  const left = wibDay(releaseMs) - wibDay(nowMs);
  return Math.min(4, Math.max(1, 5 - left)) as 1 | 2 | 3 | 4;
}

export const stepSize = (step: number) => STEP_SIZE[Math.min(4, Math.max(1, step)) - 1];

/** Release shatter: polar shards from the rim out past the screen corners (units of R). */
export type Shard = { poly: Pt[]; cx: number; cy: number; ring: number; delay: number; spin: number; vx: number };

export function shards(r: Rift, t: number, maxR: number, seed = RIFT_SEED + 7): Shard[] {
  const g = rng(seed);
  const rings: number[] = [];
  const inner = 1.0;
  const nRing = 4;
  for (let i = 0; i <= nRing; i++) rings.push(i / nRing);
  const out: Shard[] = [];
  const rimAt = (th: number, f: number) => {
    const rim = radiusAt(r, th, t) * inner;
    return rim + (maxR * 1.05 - rim) * f;
  };
  for (let ri = 0; ri < nRing; ri++) {
    const sectors = 9 + ri * 3;
    const off = g.uniform(0, TAU);
    const cuts = Array.from({ length: sectors }, (_, i) => off + ((i + g.uniform(-0.3, 0.3)) / sectors) * TAU);
    for (let si = 0; si < sectors; si++) {
      const a0 = cuts[si];
      const a1 = si + 1 < sectors ? cuts[si + 1] : cuts[0] + TAU;
      const f0 = rings[ri] + (ri ? g.uniform(-0.04, 0.04) : 0);
      const f1 = rings[ri + 1] + g.uniform(-0.04, 0.04);
      const poly: Pt[] = [];
      const seg = 6;
      for (let k = 0; k <= seg; k++) {
        const a = a0 + ((a1 - a0) * k) / seg;
        const rr = rimAt(a, f0);
        poly.push([rr * Math.cos(a), rr * Math.sin(a)]);
      }
      for (let k = seg; k >= 0; k--) {
        const a = a0 + ((a1 - a0) * k) / seg;
        const rr = rimAt(a, f1);
        poly.push([rr * Math.cos(a), rr * Math.sin(a)]);
      }
      const am = (a0 + a1) / 2;
      const rm = (rimAt(am, f0) + rimAt(am, f1)) / 2;
      out.push({
        poly,
        cx: rm * Math.cos(am),
        cy: rm * Math.sin(am),
        ring: ri,
        delay: ri * 0.22 + g.uniform(0, 0.25),
        spin: g.uniform(-1.6, 1.6),
        vx: Math.cos(am) * g.uniform(0.15, 0.5),
      });
    }
  }
  return out;
}
