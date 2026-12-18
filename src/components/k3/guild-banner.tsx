/**
 * Artwork for the release gate's guild banner, drawn to match the painted banners in the K3
 * world: woven navy cloth with deep folds, an embroidered gold border with stitching, a gold
 * fringe on the pointed foot, gold stars, an ivory gear-and-cross emblem in laurels, and a
 * parchment ribbon. Static SVG (rasterised once); the gate animates it with transform / opacity.
 *
 * Cloth viewBox: 360 × 560. The text and buttons sit over it in HTML (k3-stage.tsx).
 */

const GOLD = "url(#k3b-gold)";

/** Gear outline centred on 0,0: `teeth` square-ish teeth between radius r0 and r1. */
function gearPath(teeth: number, r0: number, r1: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const seq: [number, number][] = [
      [a - step * 0.5, r0],
      [a - step * 0.22, r0],
      [a - step * 0.16, r1],
      [a + step * 0.16, r1],
      [a + step * 0.22, r0],
    ];
    for (const [ang, r] of seq) pts.push(`${(Math.cos(ang) * r).toFixed(2)},${(Math.sin(ang) * r).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}
const GEAR = gearPath(12, 30, 38);

/** One laurel branch (left side; the right one is mirrored). */
function Laurel() {
  const leaves = [0, 1, 2, 3, 4, 5];
  return (
    <g>
      <path d="M-6 44 C -40 30 -52 0 -44 -34" fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round" />
      {leaves.map((i) => {
        const t = i / 5;
        const x = -6 - 40 * t - 6 * Math.sin(t * Math.PI);
        const y = 44 - 76 * t;
        const rot = -30 - 70 * t;
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)})`}>
            <ellipse cx="-7" cy="0" rx="8" ry="3.4" fill={GOLD} />
            <ellipse cx="6" cy="-2" rx="7" ry="3" fill={GOLD} transform="rotate(50)" />
          </g>
        );
      })}
    </g>
  );
}

function Star({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -7 C1 -2 2 -1 7 0 C2 1 1 2 0 7 C-1 2 -2 1 -7 0 C-2 -1 -1 -2 0 -7Z"
      fill="#f3d58b"
    />
  );
}

const SHAPE = "M10 18 H350 V462 L180 544 L10 462 Z";
const BORDER = "M24 30 H336 V454 L180 528 L24 454 Z";
const STITCH = "M33 39 H327 V448 L180 518 L33 448 Z";

export function BannerCloth() {
  return (
    <svg className="k3-banner-art" viewBox="0 0 360 560" aria-hidden focusable="false">
      <defs>
        <linearGradient id="k3b-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8e2a0" />
          <stop offset="0.45" stopColor="#d7a84e" />
          <stop offset="1" stopColor="#8f6522" />
        </linearGradient>
        <radialGradient id="k3b-cloth" cx="0.5" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#24487f" />
          <stop offset="0.6" stopColor="#173462" />
          <stop offset="1" stopColor="#0c1d3a" />
        </radialGradient>
        {/* vertical folds: alternating light and shade, like cloth hanging from a rod */}
        <linearGradient id="k3b-folds" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.45" />
          <stop offset="0.1" stopColor="#000" stopOpacity="0.05" />
          <stop offset="0.2" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="0.32" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.09" />
          <stop offset="0.58" stopColor="#000" stopOpacity="0.18" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.83" stopColor="#000" stopOpacity="0.2" />
          <stop offset="0.92" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#000" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="k3b-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        {/* woven texture: fine horizontal + vertical grain */}
        <filter id="k3b-weave" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9 0.35" numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 -0.2" />
        </filter>
        <filter id="k3b-shadow" x="-20%" y="-10%" width="140%" height="130%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <clipPath id="k3b-clip">
          <path d={SHAPE} />
        </clipPath>
        <linearGradient id="k3b-parch-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cdb07a" />
          <stop offset="1" stopColor="#9a7744" />
        </linearGradient>
        <linearGradient id="k3b-parch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1e0b8" />
          <stop offset="0.55" stopColor="#dcc08a" />
          <stop offset="1" stopColor="#b8945a" />
        </linearGradient>
      </defs>

      {/* soft cast shadow behind the cloth */}
      <path d={SHAPE} transform="translate(6 12)" fill="#000" opacity="0.55" filter="url(#k3b-shadow)" />

      <g clipPath="url(#k3b-clip)">
        <rect width="360" height="560" fill="url(#k3b-cloth)" />
        <rect width="360" height="560" filter="url(#k3b-weave)" opacity="0.16" />
        <rect width="360" height="560" fill="url(#k3b-folds)" />
        {/* the hem folded over the rod */}
        <rect y="18" width="360" height="26" fill="url(#k3b-top)" />
      </g>

      {/* embroidered border: gold band + stitched line */}
      <path d={BORDER} fill="none" stroke="#3a2a10" strokeWidth="8" strokeLinejoin="round" opacity="0.55" />
      <path d={BORDER} fill="none" stroke={GOLD} strokeWidth="5" strokeLinejoin="round" />
      <path d={STITCH} fill="none" stroke="#e9c87a" strokeWidth="1.4" strokeDasharray="5 4" strokeLinejoin="round" opacity="0.85" />

      {/* gold fringe along the pointed foot */}
      <path d="M10 466 L180 548 L350 466" fill="none" stroke={GOLD} strokeWidth="13" strokeDasharray="1.6 2.4" />
      <path d="M10 462 L180 544 L350 462" fill="none" stroke="#b8862f" strokeWidth="2.5" strokeLinejoin="round" />

      <Star x={54} y={66} />
      <Star x={306} y={66} />
      <Star x={52} y={425} s={0.8} />
      <Star x={308} y={425} s={0.8} />
      <Star x={180} y={492} s={1.15} />

      {/* emblem: ivory gear with a cross, in a gold ring, between laurels */}
      <g transform="translate(180 104)">
        <circle r="50" fill="#0d1f3d" stroke={GOLD} strokeWidth="3" />
        <circle r="44" fill="none" stroke="#e9c87a" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
        <g filter="drop-shadow(0 2px 1.5px rgb(0 0 0 / 0.6))">
          <path d={GEAR} fill="#efe6d2" />
          <circle r="21" fill="#0d1f3d" />
          <path d="M-6 -15 H6 V-6 H15 V6 H6 V15 H-6 V6 H-15 V-6 H-6 Z" fill="#efe6d2" />
        </g>
        <g transform="translate(-58 6)">
          <Laurel />
        </g>
        <g transform="translate(58 6) scale(-1 1)">
          <Laurel />
        </g>
      </g>

      {/* parchment scroll ribbon: a band bowing gently downward, its ends folding back into
          notched tails behind it; the motto follows the bow (textPath). */}
      <g>
        {/* tails (behind), each with a V notch, hanging a little lower than the band ends */}
        <path d="M92 262 L24 268 L42 286 L24 304 L92 300 Z" fill="url(#k3b-parch-dark)" stroke="#5e4420" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M268 262 L336 268 L318 286 L336 304 L268 300 Z" fill="url(#k3b-parch-dark)" stroke="#5e4420" strokeWidth="1.3" strokeLinejoin="round" />
        {/* creases on the tails */}
        <path d="M60 266 L58 302" stroke="#7d5f31" strokeWidth="0.8" opacity="0.5" />
        <path d="M300 266 L302 302" stroke="#7d5f31" strokeWidth="0.8" opacity="0.5" />
        {/* the band turning under: dark fold between band end and tail */}
        <path d="M72 282 L92 300 L92 284 Z" fill="#4a3418" />
        <path d="M288 282 L268 300 L268 284 Z" fill="#4a3418" />
        {/* main band, bowing downward like the crest's ribbon */}
        <path d="M72 244 Q180 286 288 244 L288 282 Q180 324 72 282 Z" fill="url(#k3b-parch)" stroke="#5e4420" strokeWidth="1.4" strokeLinejoin="round" />
        {/* light along the upper edge, ink rules along the band */}
        <path d="M76 247 Q180 288 284 247" fill="none" stroke="#fff6dc" strokeWidth="1.2" opacity="0.55" />
        <path d="M78 251 Q180 292 282 251" fill="none" stroke="#8a6a3a" strokeWidth="0.8" opacity="0.55" />
        <path d="M78 276 Q180 317 282 276" fill="none" stroke="#8a6a3a" strokeWidth="0.8" opacity="0.55" />
        <path id="k3b-motto-line" d="M78 263 Q180 305 282 263" fill="none" />
        <text
          fill="#3b2a12"
          fontSize="15"
          fontWeight="700"
          letterSpacing="0.6"
          style={{ fontFamily: "var(--font-cinzel), 'Cinzel', serif" }}
          stroke="rgb(255 248 225 / 0.35)"
          strokeWidth="0.6"
          paintOrder="stroke"
        >
          {/* dy puts the capitals' middle on the band's centre line (dominant-baseline is unreliable on textPath) */}
          <textPath href="#k3b-motto-line" startOffset="50%" textAnchor="middle">
            <tspan dy="5">The Magic of Safety</tspan>
          </textPath>
        </text>
      </g>
    </svg>
  );
}

/** Bronze rod with brass finials and the cloth loops wrapped around it. */
export function BannerRod() {
  return (
    <svg className="k3-banner-rod" viewBox="-30 0 420 34" aria-hidden focusable="false">
      <defs>
        <linearGradient id="k3b-rod" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9a35a" />
          <stop offset="0.35" stopColor="#7a5a26" />
          <stop offset="1" stopColor="#3b2a10" />
        </linearGradient>
        <radialGradient id="k3b-knob" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.45" stopColor="#d7a84e" />
          <stop offset="1" stopColor="#6b4a16" />
        </radialGradient>
        <linearGradient id="k3b-loop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24487f" />
          <stop offset="1" stopColor="#0c1d3a" />
        </linearGradient>
      </defs>
      <rect x="-18" y="11" width="396" height="10" rx="5" fill="url(#k3b-rod)" />
      {/* spear-tip finials */}
      <path d="M-18 16 L-30 9 L-27 16 L-30 23 Z" fill="url(#k3b-knob)" />
      <circle cx="-16" cy="16" r="7" fill="url(#k3b-knob)" />
      <path d="M378 16 L390 9 L387 16 L390 23 Z" fill="url(#k3b-knob)" />
      <circle cx="376" cy="16" r="7" fill="url(#k3b-knob)" />
      {/* cloth loops over the rod */}
      {[28, 100, 172, 244, 316].map((x) => (
        <g key={x}>
          <rect x={x} y="7" width="16" height="27" rx="4" fill="url(#k3b-loop)" />
          <rect x={x} y="7" width="16" height="27" rx="4" fill="none" stroke="#d7a84e" strokeWidth="1.3" opacity="0.8" />
        </g>
      ))}
    </svg>
  );
}
