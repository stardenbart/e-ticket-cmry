// Rasi bintang owl untuk kalender Status. Bintang owl dan bintang pengecoh tampak sama saat redup,
// jadi bentuknya baru terlihat utuh (dengan garis) setelah semua aktivitas harian selesai.

export type SkyLevel = 0 | 1 | 2 | 3;

/** 0 = belum ada, 3 = semua aktivitas harian yang dibuka hari itu selesai. */
export function skyLevel(done: number, of: number): SkyLevel {
  if (done <= 0) return 0;
  if (done >= of) return 3;
  return done * 3 < of * 2 ? 1 : 2;
}

// viewBox 100: telinga, kepala, mata, paruh, bahu, tangan, pinggul, kaki.
const OWL: [number, number][] = [
  [28, 17], [72, 17], [36, 30], [64, 30], [42, 39], [58, 39], [50, 47], [33, 53],
  [67, 53], [26, 67], [74, 67], [38, 72], [62, 72], [43, 86], [57, 86],
];
const EDGES: [number, number][] = [
  [0, 2], [1, 3], [2, 3], [2, 7], [3, 8], [7, 9], [8, 10], [7, 11], [8, 12], [11, 12], [11, 13], [12, 14],
];
const DECOY: [number, number][] = [
  [12, 36], [88, 34], [18, 92], [84, 92], [50, 10], [8, 74], [92, 74], [50, 95],
  [14, 12], [86, 12], [50, 62], [90, 48], [8, 52], [24, 44], [78, 44],
];
const DUST: [number, number][] = Array.from({ length: 22 }, (_, i) => [((i * 37 + 11) % 92) + 4, ((i * 53 + 7) % 92) + 4]);
/** Urutan menyala: mata + paruh dulu, lalu telinga, kepala, tangan; semua = utuh. */
const LIT: Record<SkyLevel, number[]> = { 0: [], 1: [4, 5, 6], 2: [4, 5, 6, 0, 1, 2, 3, 9, 10], 3: OWL.map((_, i) => i) };
const radius = (i: number) => (i === 4 || i === 5 ? 3.4 : [9, 10, 13, 14].includes(i) ? 1.9 : 2.2);

function Spark({ x, y, r }: { x: number; y: number; r: number }) {
  const a = r * 3.2;
  const b = r * 0.45;
  return (
    <g>
      <circle cx={x} cy={y} r={r * 2.8} fill="#ffd76a" opacity={0.2} />
      <path d={`M${x} ${y - a}L${x + b} ${y}L${x} ${y + a}L${x - b} ${y}ZM${x - a} ${y}L${x} ${y + b}L${x + a} ${y}L${x} ${y - b}Z`} fill="#fff3c8" opacity={0.85} />
      <circle cx={x} cy={y} r={r} fill="#fffaf0" />
    </g>
  );
}

export function StarOwl({ level }: { level: SkyLevel }) {
  const lit = new Set(LIT[level]);
  const full = level === 3;
  return (
    <svg className="k3s-sky" viewBox="0 0 100 100" aria-hidden>
      {full && <ellipse className="neb" cx="50" cy="52" rx="38" ry="40" />}
      {DUST.map(([x, y], i) => (
        <circle key={`u${i}`} cx={x} cy={y} r={0.6} fill="#fff" opacity={0.16} />
      ))}
      {DECOY.map(([x, y], i) => (
        <circle key={`d${i}`} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.4} className="dim" />
      ))}
      {full && (
        <g className="lines">
          {EDGES.map(([a, b]) => (
            <line key={`${a}-${b}`} x1={OWL[a][0]} y1={OWL[a][1]} x2={OWL[b][0]} y2={OWL[b][1]} />
          ))}
        </g>
      )}
      {OWL.map(([x, y], i) =>
        lit.has(i) ? <Spark key={`o${i}`} x={x} y={y} r={full ? radius(i) : radius(i) * 0.9} /> : <circle key={`o${i}`} cx={x} cy={y} r={i % 2 ? 1.4 : 1.7} className="dim" />,
      )}
    </svg>
  );
}
