// Agregasi laporan UAUC (rekap HSE): murni, dipakai server (API laporan) dan browser (lembar visual).

export type UaucStatus = "OPEN" | "IN_PROGRESS" | "CLOSED";
/** Satu laporan: tanggal lapor WIB (YYYY-MM-DD), jenis, status, departemen laporan (null = tidak terpetakan). */
export type ReportRow = { date: string; kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION"; status: UaucStatus; deptId: number | null };
export type ReportDept = { id: number; label: string; stdPerMonth: number; headcount: number };
export type Cell = { ua: number; uc: number; total: number };
export type FollowUp = { total: number; closed: number; progress: number; open: number; pct: { closed: number; progress: number; open: number } };

/** Baris penampung laporan yang departemennya belum dipetakan. */
export const OTHER_DEPT: ReportDept = { id: 0, label: "Lainnya", stdPerMonth: 0, headcount: 0 };

export const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** Departemen yang tampil: semua departemen laporan, plus "Lainnya" bila ada laporan tak terpetakan. */
function withOther(rows: ReportRow[], depts: ReportDept[]): ReportDept[] {
  const known = new Set(depts.map((d) => d.id));
  return rows.some((x) => x.deptId == null || !known.has(x.deptId)) ? [...depts, OTHER_DEPT] : depts;
}
const deptOf = (x: ReportRow, known: Set<number>) => (x.deptId != null && known.has(x.deptId) ? x.deptId : OTHER_DEPT.id);

export function stdState(total: number, std: number): "met" | "unmet" | "none" {
  if (std <= 0) return "none";
  return total >= std ? "met" : "unmet";
}

/** Rekap per departemen per bulan ("YYYY-MM"): UA, UC, total, plus baris Jumlah. */
export function monthMatrix(rows: ReportRow[], depts: ReportDept[], months: string[]) {
  const list = withOther(rows, depts);
  const known = new Set(depts.map((d) => d.id));
  const empty = (): Cell => ({ ua: 0, uc: 0, total: 0 });
  const grid = new Map(list.map((d) => [d.id, months.map(empty)]));
  const totals = months.map(empty);
  for (const x of rows) {
    const mi = months.indexOf(x.date.slice(0, 7));
    if (mi < 0) continue;
    for (const c of [grid.get(deptOf(x, known))![mi], totals[mi]]) {
      if (x.kind === "UNSAFE_ACTION") c.ua++;
      else c.uc++;
      c.total++;
    }
  }
  return { depts: list.map((d) => ({ ...d, cells: grid.get(d.id)! })), totals };
}

export function followUp(rows: ReportRow[]): FollowUp {
  const n = { closed: 0, progress: 0, open: 0 };
  for (const x of rows) n[x.status === "CLOSED" ? "closed" : x.status === "IN_PROGRESS" ? "progress" : "open"]++;
  const total = rows.length;
  return { total, ...n, pct: { closed: pct(n.closed, total), progress: pct(n.progress, total), open: pct(n.open, total) } };
}

export function summary(rows: ReportRow[]) {
  const ua = rows.filter((x) => x.kind === "UNSAFE_ACTION").length;
  const total = rows.length;
  return { total, ua, uc: total - ua, pctUa: pct(ua, total), pctUc: pct(total - ua, total), follow: followUp(rows) };
}

/** Rekap periode per departemen: jenis temuan + follow up. */
export function periodTable(rows: ReportRow[], depts: ReportDept[]) {
  const list = withOther(rows, depts);
  const known = new Set(depts.map((d) => d.id));
  const line = (rs: ReportRow[]) => {
    const f = followUp(rs);
    const ua = rs.filter((x) => x.kind === "UNSAFE_ACTION").length;
    return { ua, uc: rs.length - ua, closed: f.closed, progress: f.progress, open: f.open, total: rs.length };
  };
  return {
    depts: list.map((d) => ({ ...d, ...line(rows.filter((x) => deptOf(x, known) === d.id)) })),
    totals: line(rows),
  };
}

/** Minggu ISO-8601 dari tanggal YYYY-MM-DD. */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
}

/** Bulan ("YYYY-MM") dari bulan tanggal `from` sampai bulan tanggal `to`, inklusif. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  for (let guard = 0; guard < 240; guard++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > end) break;
    out.push(key);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** "Januari - Desember 2026 (Week 1 - 50)" untuk judul lembar. */
export function rangeTitle(from: string, to: string): string {
  const mf = MONTHS_ID[Number(from.slice(5, 7)) - 1];
  const mt = MONTHS_ID[Number(to.slice(5, 7)) - 1];
  const yf = from.slice(0, 4);
  const yt = to.slice(0, 4);
  const months = from.slice(0, 7) === to.slice(0, 7) ? `${mf} ${yt}` : yf === yt ? `${mf} - ${mt} ${yt}` : `${mf} ${yf} - ${mt} ${yt}`;
  const wf = isoWeek(from);
  const wt = isoWeek(to);
  return `${months} (Week ${wf === wt ? wf : `${wf} - ${wt}`})`;
}
