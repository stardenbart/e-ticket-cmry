// Lembar laporan visual UAUC (1600 x 1131, landscape seperti rekap HSE). SVG murni: dipakai pratinjau,
// cetak PDF, dan ekspor PNG (font & gambar di-embed saat ekspor, lihat uauc-report-view.tsx).
import QRCode from "qrcode";
import type { ReactNode } from "react";
import { followUp, MONTHS_ID, monthMatrix, periodTable, stdState, summary, type FollowUp, type ReportDept, type ReportRow } from "@/lib/bk3n/uauc-report-shared";

export const SHEET_W = 1600;
export const SHEET_H = 1131;
export const REPORT_FONT_URL = "/fonts/report-sans.woff2";
const FONT = "RptSans, 'Plus Jakarta Sans', sans-serif";
const NAVY = "#2E3192";
const LINE = "#1f2160";
const FILL = { met: "#b8f2b4", unmet: "#f59393", sum: "#b5c8f7", std: "#e4b5f2" } as const;
const BAR = { closed: "#13c25b", progress: "#36b6ff", open: "#ff3b3b" } as const;

const monthName = (ym: string) => MONTHS_ID[Number(ym.slice(5, 7)) - 1];

function Frame({ id, title, motto, children }: { id: string; title: [string, string, string]; motto: [string, string]; children: ReactNode }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} width={SHEET_W} height={SHEET_H} fontFamily={FONT} className="rpt-sheet">
      <defs>
        <style>{`@font-face{font-family:RptSans;src:url(${REPORT_FONT_URL}) format("woff2");font-weight:400 800}`}</style>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9eaf8" />
          <stop offset="1" stopColor="#bcd6ee" />
        </linearGradient>
        <pattern id={`${id}-hz`} width="84" height="40" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
          <rect width="42" height="40" fill="#111" />
          <rect x="42" width="42" height="40" fill="#f7c600" />
        </pattern>
      </defs>
      <rect width={SHEET_W} height={SHEET_H} fill={`url(#${id}-bg)`} />
      <rect width={SHEET_W} height="40" fill={`url(#${id}-hz)`} />
      <rect y={SHEET_H - 40} width={SHEET_W} height="40" fill={`url(#${id}-hz)`} />
      {/* Pill logo saja, seperti laporan HSE yang lama. */}
      <rect x="12" y="52" width="232" height="62" rx="31" fill="#fff" />
      <image href="/images/bk3n/k3-owl-192.webp" x="30" y="55" width="56" height="56" />
      <image href="/images/Cimory.png" x="98" y="60" width="128" height="46" preserveAspectRatio="xMidYMid meet" />
      <text x={SHEET_W / 2} textAnchor="middle" fontSize="40" fontWeight="800" fill="#111">
        {title.map((t, i) => (
          <tspan key={i} x={SHEET_W / 2} y={94 + i * 45}>
            {t}
          </tspan>
        ))}
      </text>
      {children}
      <text x={SHEET_W / 2} textAnchor="middle" fontSize="21" fontWeight="800" fontStyle="italic" fill="#111">
        <tspan x={SHEET_W / 2} y="1030">
          {motto[0]}
        </tspan>
        <tspan x={SHEET_W / 2} y="1060">
          {motto[1]}
        </tspan>
      </text>
    </svg>
  );
}

/** Sel tabel: kotak + teks di tengah. */
function Cell({ x, y, w, h, text, fill = "#fff", bold, color = "#111", size, align = "middle" }: { x: number; y: number; w: number; h: number; text: string | number; fill?: string; bold?: boolean; color?: string; size: number; align?: "start" | "middle" }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={LINE} strokeWidth="1" />
      <text x={align === "start" ? x + 6 : x + w / 2} y={y + h / 2} dy="0.36em" textAnchor={align} fontSize={size} fontWeight={bold ? 800 : 500} fill={color}>
        {text}
      </text>
    </g>
  );
}

function Legend() {
  const items: [string, string][] = [
    ["Standar per bulan", FILL.std],
    ["Mencapai standar per bulan", FILL.met],
    ["Belum mencapai standar per bulan", FILL.unmet],
    ["Jumlah", FILL.sum],
  ];
  return (
    <g>
      {items.map(([label, fill], i) => (
        <g key={label}>
          <text x="1538" y={86 + i * 29} textAnchor="end" fontSize="18" fontStyle="italic" fill="#111">
            {label}
          </text>
          <rect x="1548" y={70 + i * 29} width="40" height="22" fill={fill} stroke={LINE} />
        </g>
      ))}
    </g>
  );
}

function SummaryBlock({ label, rows }: { label: string; rows: ReportRow[] }) {
  const s = summary(rows);
  const f = s.follow;
  return (
    <g fontSize="22" fill="#111">
      <text x="14" y="940" fontWeight="800" fontStyle="italic">
        {label} : {s.total} temuan
      </text>
      <text x="14" y="974" fontStyle="italic">
        Unsafe Action : {s.ua} temuan ({s.pctUa}%)
      </text>
      <text x="14" y="1008" fontStyle="italic">
        Unsafe Condition : {s.uc} temuan ({s.pctUc}%)
      </text>
      <text x="1586" y="940" textAnchor="end" fontWeight="800" fontStyle="italic">
        Total Follow Up :
      </text>
      {(
        [
          ["Closed", f.closed, f.pct.closed],
          ["On Progress", f.progress, f.pct.progress],
          ["Open", f.open, f.pct.open],
        ] as const
      ).map(([k, n, p], i) => (
        <text key={k} x="1586" y={974 + i * 34} textAnchor="end" fontStyle="italic">
          {k} : {n} temuan ({p}%)
        </text>
      ))}
    </g>
  );
}

/** Rekap per departemen per bulan (maks 6 bulan per lembar), STD per bulan & jumlah karyawan. */
export function RecapSheet({ id, depts, rows, months, rangeLabel, allRows, totalLabel }: { id: string; depts: ReportDept[]; rows: ReportRow[]; months: string[]; rangeLabel: string; allRows: ReportRow[]; totalLabel: string }) {
  const m = monthMatrix(rows, depts, months);
  const x0 = 12;
  const deptW = 118;
  const tableR = 1418;
  const colW = (tableR - x0 - deptW) / (months.length * 3);
  const stdX = 1432;
  const stdW = 79;
  const y0 = 212;
  const hh = 34;
  const bodyY = y0 + hh * 2;
  const rowH = Math.min(32.6, (900 - bodyY) / (m.depts.length + 1));
  const fs = Math.min(17, rowH * 0.55);
  const stdSum = m.depts.reduce((a, d) => a + d.stdPerMonth, 0);
  const kry = m.depts.reduce((a, d) => a + d.headcount, 0);
  return (
    <Frame id={id} title={["Rekapitulasi Jumlah Pelaporan", "Unsafe Action & Unsafe Condition", rangeLabel]} motto={["Safety is everyone's responsibility!", "Keep Healthy - Work Safely - Commit to Zero Accident!"]}>
      <Legend />
      <Cell x={x0} y={y0} w={deptW} h={hh * 2} text="Departemen" fill={NAVY} color="#fff" bold size={17} />
      {months.map((ym, i) => {
        const x = x0 + deptW + i * colW * 3;
        return (
          <g key={ym}>
            <Cell x={x} y={y0} w={colW * 3} h={hh} text={monthName(ym)} fill={NAVY} color="#fff" bold size={17} />
            {["UA", "UC", "Total"].map((t, k) => (
              <Cell key={t} x={x + k * colW} y={y0 + hh} w={colW} h={hh} text={t} fill={NAVY} color="#fff" bold size={17} />
            ))}
          </g>
        );
      })}
      <Cell x={stdX} y={y0} w={stdW} h={hh * 2} text="" fill={NAVY} size={16} />
      <text x={stdX + stdW / 2} y={y0 + 30} textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">
        <tspan x={stdX + stdW / 2}>STD Per</tspan>
        <tspan x={stdX + stdW / 2} dy="21">
          Bulan
        </tspan>
      </text>
      <Cell x={stdX + stdW} y={y0} w={stdW} h={hh * 2} text="" fill={NAVY} size={16} />
      <text x={stdX + stdW * 1.5} y={y0 + 30} textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">
        <tspan x={stdX + stdW * 1.5}>Jumlah</tspan>
        <tspan x={stdX + stdW * 1.5} dy="21">
          Kry
        </tspan>
      </text>
      {m.depts.map((d, r) => {
        const y = bodyY + r * rowH;
        return (
          <g key={d.id}>
            <Cell x={x0} y={y} w={deptW} h={rowH} text={d.label} size={fs} align="start" />
            {d.cells.map((c, i) => {
              const x = x0 + deptW + i * colW * 3;
              const st = stdState(c.total, d.stdPerMonth);
              return (
                <g key={i}>
                  <Cell x={x} y={y} w={colW} h={rowH} text={c.ua} size={fs} />
                  <Cell x={x + colW} y={y} w={colW} h={rowH} text={c.uc} size={fs} />
                  <Cell x={x + 2 * colW} y={y} w={colW} h={rowH} text={c.total} size={fs} fill={st === "none" ? "#fff" : FILL[st]} />
                </g>
              );
            })}
            <Cell x={stdX} y={y} w={stdW} h={rowH} text={d.id ? d.stdPerMonth : "-"} size={fs} fill={FILL.std} />
            <Cell x={stdX + stdW} y={y} w={stdW} h={rowH} text={d.id ? d.headcount : "-"} size={fs} />
          </g>
        );
      })}
      {(() => {
        const y = bodyY + m.depts.length * rowH;
        return (
          <g>
            <Cell x={x0} y={y} w={deptW} h={rowH} text="Jumlah" size={fs} bold align="start" />
            {m.totals.map((c, i) => {
              const x = x0 + deptW + i * colW * 3;
              return (
                <g key={i}>
                  <Cell x={x} y={y} w={colW} h={rowH} text={c.ua} size={fs} bold />
                  <Cell x={x + colW} y={y} w={colW} h={rowH} text={c.uc} size={fs} bold />
                  <Cell x={x + 2 * colW} y={y} w={colW} h={rowH} text={c.total} size={fs} bold fill={FILL.sum} />
                </g>
              );
            })}
            <Cell x={stdX} y={y} w={stdW} h={rowH} text={stdSum} size={fs} bold fill={FILL.std} />
            <Cell x={stdX + stdW} y={y} w={stdW} h={rowH} text={kry} size={fs} bold />
            <rect x={x0} y={y0} width={tableR - x0} height={y + rowH - y0} fill="none" stroke={NAVY} strokeWidth="2.5" />
            <rect x={stdX} y={y0} width={stdW * 2} height={y + rowH - y0} fill="none" stroke={NAVY} strokeWidth="2.5" />
          </g>
        );
      })()}
      <SummaryBlock label={totalLabel} rows={allRows} />
    </Frame>
  );
}

/** Grafik batang Closed / On Progress / Open dalam persen. */
function Bars({ x, y, w, h, f, labelSize = 13, ticks = 5 }: { x: number; y: number; w: number; h: number; f: FollowUp; labelSize?: number; ticks?: number }) {
  const axisW = 40;
  const cw = (w - axisW) / 3;
  const bw = cw * 0.72;
  const vals = [
    ["Closed", f.pct.closed, BAR.closed],
    ["On Progress", f.pct.progress, BAR.progress],
    ["Open", f.pct.open, BAR.open],
  ] as const;
  return (
    <g>
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = (100 / ticks) * i;
        const yy = y + h - (h * v) / 100;
        return (
          <g key={i}>
            <line x1={x + axisW} x2={x + w} y1={yy} y2={yy} stroke="#9fb3c8" strokeWidth="0.8" />
            <text x={x + axisW - 6} y={yy} dy="0.35em" textAnchor="end" fontSize="12" fill="#111">
              {Math.round(v)}%
            </text>
          </g>
        );
      })}
      {vals.map(([label, v, color], i) => {
        const bh = Math.max(v ? 2 : 0, (h * v) / 100);
        const bx = x + axisW + i * cw + (cw - bw) / 2;
        return (
          <g key={label}>
            <rect x={bx} y={y + h - bh} width={bw} height={bh} rx="4" fill={color} />
            <text x={bx + bw / 2} y={y + h - bh - 6} textAnchor="middle" fontSize="13" fill="#111">
              {v}%
            </text>
            <text x={bx + bw / 2} y={y + h + 17} textAnchor="middle" fontSize={labelSize} fill="#111">
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function FollowLines({ x, y, title, f, size = 17 }: { x: number; y: number; title: string; f: FollowUp; size?: number }) {
  return (
    <g fontSize={size} fill="#111" fontStyle="italic">
      <text x={x} y={y} fontWeight="800">
        {title} : {f.total} temuan
      </text>
      <text x={x} y={y + size * 1.3}>
        Closed : {f.closed} temuan ({f.pct.closed}%)
      </text>
      <text x={x} y={y + size * 2.6}>
        On Progress : {f.progress} temuan ({f.pct.progress}%)
      </text>
      <text x={x} y={y + size * 3.9}>
        Open : {f.open} temuan ({f.pct.open}%)
      </text>
    </g>
  );
}

/** Grafik follow-up per bulan (maks 12 bulan per lembar, 6 per baris). */
export function FollowUpSheet({ id, rows, months, rangeLabel }: { id: string; rows: ReportRow[]; months: string[]; rangeLabel: string }) {
  const cw = SHEET_W / 6;
  return (
    <Frame id={id} title={["Grafik Follow Up Pelaporan", "Unsafe Action & Unsafe Condition", rangeLabel]} motto={["Jangan abaikan temuan, karena keselamatan lahir dari kepedulian.", "Keep Healthy - Work Safely - Commit to Zero Accident!"]}>
      {months.map((ym, i) => {
        const x = (i % 6) * cw + 18;
        const y = i < 6 ? 225 : 625;
        const f = followUp(rows.filter((r) => r.date.startsWith(ym)));
        return (
          <g key={ym}>
            <Bars x={x} y={y} w={cw - 36} h={215} f={f} />
            <FollowLines x={x + 6} y={y + 268} title={monthName(ym)} f={f} />
          </g>
        );
      })}
    </Frame>
  );
}

/** Rekap satu periode (mis. 2 minggu): per departemen jenis temuan + follow up, grafik & ringkasan. */
export function PeriodSheet({ id, depts, rows, rangeLabel, shortLabel }: { id: string; depts: ReportDept[]; rows: ReportRow[]; rangeLabel: string; shortLabel: string }) {
  const t = periodTable(rows, depts);
  const f = followUp(rows);
  const x0 = 390;
  const deptW = 118;
  const colW = 117;
  const y0 = 216;
  const hh = 36;
  const bodyY = y0 + hh * 2;
  const rowH = Math.min(36.4, (985 - bodyY) / (t.depts.length + 1));
  const fs = Math.min(17, rowH * 0.5);
  const cols = ["ua", "uc", "closed", "progress", "open", "total"] as const;
  const head = ["UA", "UC", "Closed", "On Progress", "Open"];
  const yEnd = bodyY + (t.depts.length + 1) * rowH;
  return (
    <Frame id={id} title={["Rekapitulasi Jumlah Pelaporan", "Unsafe Action & Unsafe Condition", rangeLabel]} motto={["Langkah kecil dari laporanmu merupakan dampak besar untuk keselamatan kita semua.", "Keep Healthy - Work Safely - Commit to Zero Accident!"]}>
      <FollowLines x={22} y={236} title={shortLabel} f={f} size={20} />
      <Bars x={22} y={345} w={335} h={260} f={f} labelSize={15} ticks={10} />
      <Cell x={x0} y={y0} w={deptW} h={hh * 2} text="Departemen" fill={NAVY} color="#fff" bold size={17} />
      <Cell x={x0 + deptW} y={y0} w={colW * 2} h={hh} text="Jenis Temuan" fill={NAVY} color="#fff" bold size={17} />
      <Cell x={x0 + deptW + colW * 2} y={y0} w={colW * 3} h={hh} text="Follow Up" fill={NAVY} color="#fff" bold size={17} />
      <Cell x={x0 + deptW + colW * 5} y={y0} w={colW} h={hh * 2} text="Total" fill={NAVY} color="#fff" bold size={17} />
      {head.map((h, i) => (
        <Cell key={h} x={x0 + deptW + i * colW} y={y0 + hh} w={colW} h={hh} text={h} fill={NAVY} color="#fff" bold size={16} />
      ))}
      {t.depts.map((d, r) => (
        <g key={d.id}>
          <Cell x={x0} y={bodyY + r * rowH} w={deptW} h={rowH} text={d.label} size={fs} align="start" />
          {cols.map((k, i) => (
            <Cell key={k} x={x0 + deptW + i * colW} y={bodyY + r * rowH} w={colW} h={rowH} text={d[k]} size={fs} />
          ))}
        </g>
      ))}
      <Cell x={x0} y={yEnd - rowH} w={deptW} h={rowH} text="Jumlah" size={fs} bold align="start" />
      {cols.map((k, i) => (
        <Cell key={k} x={x0 + deptW + i * colW} y={yEnd - rowH} w={colW} h={rowH} text={t.totals[k]} size={fs} bold fill={FILL.sum} />
      ))}
      <rect x={x0} y={y0} width={deptW + colW * 6} height={yEnd - y0} fill="none" stroke={NAVY} strokeWidth="2.5" />
      <g textAnchor="middle" fontSize="20" fontStyle="italic" fill="#111">
        <text x="1405" y="240">
          Halo Sobat Safety!
        </text>
        <text x="1405" y="268">
          Laporkan unsafe action &amp;
        </text>
        <text x="1405" y="296">
          unsafe condition setiap hari
        </text>
        <text x="1405" y="324">
          lewat menu Daily UAUC.
        </text>
      </g>
      <image href="/images/bk3n/k3-owl-192.webp" x="1305" y="360" width="200" height="200" />
      <text x="1405" y="600" textAnchor="middle" fontSize="20" fontWeight="800" fill={NAVY}>
        Bulan K3 Nasional 2027
      </text>
      <text x="1405" y="628" textAnchor="middle" fontSize="18" fontStyle="italic" fill={NAVY}>
        The Magic of Safety
      </text>
    </Frame>
  );
}

export const POSTER_W = 1131;
export const POSTER_H = 1600;

/** Poster QR ke halaman form UAUC (potret A4), mengikuti poster HSE yang lama. */
export function QrPoster({ id, url }: { id: string; url: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
  const box = 560; // sisi area QR
  const cell = box / qr.size;
  const qx = (POSTER_W - box) / 2;
  const qy = 650; // tengah kotak putih (585..1275)
  let d = "";
  for (let r = 0; r < qr.size; r++)
    for (let c = 0; c < qr.size; c++) if (qr.data[r * qr.size + c]) d += `M${(qx + c * cell).toFixed(2)} ${(qy + r * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
  const cardX = 205;
  const cardW = POSTER_W - cardX * 2;
  const grid = (x: number, y: number, cols: number, rows: number) => (
    <g stroke="#f7c600" strokeWidth="4" fill="none">
      {Array.from({ length: cols + 1 }, (_, i) => <line key={`v${i}`} x1={x + i * 34} y1={y} x2={x + i * 34} y2={y + rows * 34} />)}
      {Array.from({ length: rows + 1 }, (_, i) => <line key={`h${i}`} x1={x} y1={y + i * 34} x2={x + cols * 34} y2={y + i * 34} />)}
    </g>
  );
  const corner = (x: number, y: number, sx: number, sy: number) => (
    <path d={`M${x} ${y + sy * 90}V${y}H${x + sx * 90}`} fill="none" stroke="#3a3f4a" strokeWidth="18" />
  );
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${POSTER_W} ${POSTER_H}`} width={POSTER_W} height={POSTER_H} fontFamily={FONT} className="rpt-sheet">
      <defs>
        <style>{`@font-face{font-family:RptSans;src:url(${REPORT_FONT_URL}) format("woff2");font-weight:400 800}`}</style>
        <radialGradient id={`${id}-bg`} cx="0.5" cy="0.35" r="0.85">
          <stop offset="0" stopColor="#3a3a3a" />
          <stop offset="1" stopColor="#141414" />
        </radialGradient>
      </defs>
      <rect width={POSTER_W} height={POSTER_H} fill={`url(#${id}-bg)`} />
      {grid(1010, 640, 4, 6)}
      {grid(-20, 990, 3, 5)}
      <rect x="16" y="16" width="232" height="62" rx="31" fill="#fff" />
      <image href="/images/bk3n/k3-owl-192.webp" x="34" y="19" width="56" height="56" />
      <image href="/images/Cimory.png" x="102" y="24" width="128" height="46" preserveAspectRatio="xMidYMid meet" />
      <text x={POSTER_W / 2} textAnchor="middle" fontSize="66" fontWeight="800" fill="#fff" letterSpacing="2">
        {["DAILY UAUC", "UNSAFE ACTION", "UNSAFE CONDITION", "REPORT"].map((t, i) => (
          <tspan key={i} x={POSTER_W / 2} y={170 + i * 78}>
            {t}
          </tspan>
        ))}
      </text>
      <path d={`M${cardX} 420H${cardX + 400}l26 26H${cardX + cardW}V1300H${cardX}z`} fill="#f7c600" />
      <text x={cardX + 40} y="545" fontSize="84" fontWeight="800" fill="#2f3440">
        SCAN HERE
      </text>
      <rect x={cardX + cardW - 150} y="465" width="110" height="110" fill="#fff" />
      <path d={`M${cardX + cardW - 70} ${485}L${cardX + cardW - 125} ${540}M${cardX + cardW - 125} ${500}V${540}H${cardX + cardW - 85}`} fill="none" stroke="#2f3440" strokeWidth="9" />
      <rect x={cardX + 30} y="585" width={cardW - 60} height="690" fill="#fff" />
      {corner(qx - 40, qy - 25, 1, 1)}
      {corner(qx + box + 40, qy - 25, -1, 1)}
      {corner(qx - 40, qy + box + 25, 1, -1)}
      {corner(qx + box + 40, qy + box + 25, -1, -1)}
      <path d={d} fill="#111" />
      <text x={POSTER_W / 2} y="1385" textAnchor="middle" fontSize="44" fontWeight="800" fill="#fff">
        {url.replace(/^https?:\/\//, "")}
      </text>
      <text x={POSTER_W / 2} y="1450" textAnchor="middle" fontSize="26" fontWeight="600" fill="#d9d9d9">
        Laporkan temuan setiap hari lewat form Daily UAUC
      </text>
      <rect y="1520" width={POSTER_W} height="80" fill="#fff" />
      <text x={POSTER_W / 2} y="1572" textAnchor="middle" fontSize="34" fontWeight="800" fontStyle="italic" fill="#1d2a6b">
        KEEP HEALTHY - WORK SAFELY - COMMIT TO ZERO ACCIDENT!
      </text>
    </svg>
  );
}
