"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { fmtNumber, utcToZonedLocal, zonedLocalToUtc } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Select, Spinner } from "@/components/ui";
import { useToast } from "./kit";

type Period = { startAt: string | null; endAt: string | null; open: boolean };

const TZ = "Asia/Jakarta";
const toLocal = (iso: string | null) => (iso ? utcToZonedLocal(iso, TZ) : "");
const toIso = (local: string) => (local ? zonedLocalToUtc(local, TZ).toISOString() : null);

/** Pengaturan UAUC: beranda & hari H, periode Daily UAUC, departemen laporan (rekap HSE). */
export function UaucSettings() {
  const { toast, toastNode } = useToast();
  const ok = (text: string) => toast({ tone: "ok", text });
  return (
    <div>
      {toastNode}
      <PageTitle title="Pengaturan UAUC" subtitle="Tampilan beranda, periode Daily UAUC, dan departemen untuk rekap laporan HSE." />
      <HomePanel onSaved={ok} />
      <PeriodPanel onSaved={ok} />
      <DeptPanel onSaved={ok} />
    </div>
  );
}

type HomeCfg = { theme: "MOONIVERSE" | "BK3N"; hDayAt: string | null };

/** Tampilan beranda (Mooniverse / Bulan K3 Nasional) dan hari H untuk countdown beranda. */
function HomePanel({ onSaved }: { onSaved: (msg: string) => void }) {
  const [cfg, setCfg] = useState<HomeCfg | null>(null);
  const [theme, setTheme] = useState<HomeCfg["theme"]>("MOONIVERSE");
  const [hDay, setHDay] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const apply = (x: HomeCfg) => {
    setCfg(x);
    setTheme(x.theme);
    setHDay(toLocal(x.hDayAt));
  };
  useEffect(() => {
    api<HomeCfg>("/api/admin/bk3n-home").then(apply).catch((e) => setErr(e.message));
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      apply(await api<HomeCfg>("/api/admin/bk3n-home", { method: "PUT", json: { theme, hDayAt: toIso(hDay) } }));
      onSaved("Pengaturan beranda disimpan.");
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mb-4 p-4">
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className="font-semibold">Beranda &amp; Hari H</p>
          <p className="text-sm text-muted">
            {cfg ? (cfg.theme === "BK3N" ? "Beranda menampilkan Bulan K3 Nasional 2027 dengan countdown hari H." : "Beranda menampilkan Mooniverse Employee Gathering.") : "Memuat…"}
          </p>
        </div>
        <Field label="Tampilan beranda" htmlFor="home-theme">
          <Select id="home-theme" value={theme} onChange={(x) => setTheme(x.target.value as HomeCfg["theme"])} className="w-56">
            <option value="MOONIVERSE">Mooniverse</option>
            <option value="BK3N">Bulan K3 Nasional 2027</option>
          </Select>
        </Field>
        <Field label="Hari H (WIB)" htmlFor="home-hday">
          <Input id="home-hday" type="datetime-local" value={hDay} onChange={(x) => setHDay(x.target.value)} className="w-56" />
        </Field>
        <Button type="submit" disabled={busy}>
          Simpan beranda
        </Button>
      </form>
      {cfg && !cfg.hDayAt && <p className="mt-2 text-sm text-muted">Hari H kosong: beranda menulis &ldquo;Tanggal segera diumumkan&rdquo;.</p>}
      {err && (
        <Alert tone="red" className="mt-3">
          {err}
        </Alert>
      )}
    </Card>
  );
}

function PeriodPanel({ onSaved }: { onSaved: (msg: string) => void }) {
  const [p, setP] = useState<Period | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const apply = (x: Period) => {
    setP(x);
    setStart(toLocal(x.startAt));
    setEnd(toLocal(x.endAt));
  };
  useEffect(() => {
    api<Period>("/api/admin/bk3n-settings").then(apply).catch((e) => setErr(e.message));
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      apply(await api<Period>("/api/admin/bk3n-settings", { method: "PUT", json: { startAt: toIso(start), endAt: toIso(end) } }));
      onSaved("Periode Daily UAUC disimpan.");
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mb-4 p-4">
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className="font-semibold">Periode Daily UAUC</p>
          <p className="text-sm text-muted">
            {p ? (p.open ? "Sedang dibuka: form dan pop-up harian tampil untuk karyawan." : "Tertutup: form tidak bisa dikirim dan pop-up tidak tampil.") : "Memuat…"}
          </p>
        </div>
        <Field label="Buka (WIB)" htmlFor="uauc-start">
          <Input id="uauc-start" type="datetime-local" value={start} onChange={(x) => setStart(x.target.value)} className="w-56" />
        </Field>
        <Field label="Tutup (WIB)" htmlFor="uauc-end">
          <Input id="uauc-end" type="datetime-local" value={end} onChange={(x) => setEnd(x.target.value)} className="w-56" />
        </Field>
        <Button type="submit" disabled={busy}>
          Simpan periode
        </Button>
      </form>
      {p?.open !== undefined && <Badge tone={p.open ? "green" : "slate"} className="mt-2">{p.open ? "Dibuka" : "Tertutup"}</Badge>}
      {err && (
        <Alert tone="red" className="mt-3">
          {err}
        </Alert>
      )}
    </Card>
  );
}


type Dept = { id: number; label: string; stdPerMonth: number; headcount: number };
type DeptRes = { depts: Dept[]; map: { dept: string; deptId: number | null; employees: number }[] };
/** Baris yang sedang diedit; `key` stabil walau label diganti (pemetaan menunjuk ke key). */
type EditDept = { key: string; id?: number; label: string; std: string; headcount: string };

/** Departemen laporan (kode HSE) dengan STD per bulan & jumlah karyawan, plus pemetaan dari dept Data Karyawan. */
function DeptPanel({ onSaved }: { onSaved: (msg: string) => void }) {
  const [rows, setRows] = useState<EditDept[] | null>(null);
  const [map, setMap] = useState<{ dept: string; key: string; employees: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const apply = (x: DeptRes) => {
    setRows(x.depts.map((d) => ({ key: `d${d.id}`, id: d.id, label: d.label, std: String(d.stdPerMonth), headcount: String(d.headcount) })));
    setMap(x.map.map((m) => ({ dept: m.dept, key: m.deptId ? `d${m.deptId}` : "", employees: m.employees })));
  };
  useEffect(() => {
    api<DeptRes>("/api/admin/uauc/depts").then(apply).catch((e) => setErr(e.message));
  }, []);

  const edit = (key: string, patch: Partial<EditDept>) => setRows((rs) => rs!.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: string) => {
    setRows((rs) => rs!.filter((r) => r.key !== key));
    setMap((ms) => ms.map((m) => (m.key === key ? { ...m, key: "" } : m)));
  };
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const a = [...rs!];
      [a[i], a[i + d]] = [a[i + d], a[i]];
      return a;
    });

  async function save() {
    if (!rows) return;
    setBusy(true);
    setErr(null);
    try {
      const label = new Map(rows.map((r) => [r.key, r.label.trim()]));
      apply(
        await api<DeptRes>("/api/admin/uauc/depts", {
          method: "PUT",
          json: {
            depts: rows.map((r) => ({ id: r.id, label: r.label.trim(), stdPerMonth: Number(r.std) || 0, headcount: Number(r.headcount) || 0 })),
            map: map.map((m) => ({ dept: m.dept, label: m.key ? (label.get(m.key) ?? null) : null })),
          },
        }),
      );
      onSaved("Departemen laporan disimpan.");
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const unmapped = map.filter((m) => !m.key).length;
  return (
    <Card className="mb-4 p-4">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className="font-semibold">Departemen laporan</p>
          <p className="text-sm text-muted">Baris pada rekap HSE. Total bulanan &ge; STD per bulan tampil hijau, di bawahnya merah.</p>
        </div>
        <Button onClick={save} disabled={busy || !rows}>
          {busy ? "Menyimpan…" : "Simpan departemen"}
        </Button>
      </div>
      {!rows ? (
        err ? null : <Spinner className="text-cimory-blue" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-1 pr-2 font-semibold">Departemen</th>
                  <th className="w-24 py-1 pr-2 font-semibold">STD/bulan</th>
                  <th className="w-24 py-1 pr-2 font-semibold">Jumlah kry</th>
                  <th className="w-28" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key}>
                    <td className="py-1 pr-2">
                      <Input value={r.label} onChange={(e) => edit(r.key, { label: e.target.value })} aria-label="Nama departemen" maxLength={60} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input type="number" min={0} value={r.std} onChange={(e) => edit(r.key, { std: e.target.value })} aria-label={`STD per bulan ${r.label}`} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input type="number" min={0} value={r.headcount} onChange={(e) => edit(r.key, { headcount: e.target.value })} aria-label={`Jumlah karyawan ${r.label}`} />
                    </td>
                    <td className="whitespace-nowrap py-1 text-right">
                      <button type="button" className="rounded px-1.5 py-1 text-muted hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Naikkan ${r.label}`}>
                        ▲
                      </button>
                      <button type="button" className="rounded px-1.5 py-1 text-muted hover:bg-slate-100 disabled:opacity-30" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Turunkan ${r.label}`}>
                        ▼
                      </button>
                      <button type="button" className="rounded px-2 py-1 text-red-600 hover:bg-red-50" onClick={() => remove(r.key)}>
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Button
              variant="secondary"
              className="mt-2 !px-3 !py-1.5 text-sm"
              onClick={() => setRows((rs) => [...rs!, { key: `n${Date.now()}`, label: "", std: "0", headcount: "0" }])}
            >
              + Tambah departemen
            </Button>
          </div>
          <div>
            <p className="mb-1 text-sm font-semibold">
              Pemetaan dept Data Karyawan{" "}
              {unmapped > 0 && (
                <Badge tone="amber" className="ml-1">
                  {unmapped} masuk &ldquo;Lainnya&rdquo;
                </Badge>
              )}
            </p>
            <p className="mb-2 text-xs text-muted">Laporan dari form memakai dept karyawan pelapor; dept yang tidak dipetakan masuk baris &ldquo;Lainnya&rdquo;.</p>
            <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {map.map((m) => (
                <li key={m.dept} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 truncate" title={m.dept}>
                    {m.dept}
                    <span className="ml-1 text-xs text-muted">{fmtNumber(m.employees)} kry</span>
                  </span>
                  <Select
                    value={m.key}
                    onChange={(e) => setMap((ms) => ms.map((x) => (x.dept === m.dept ? { ...x, key: e.target.value } : x)))}
                    aria-label={`Departemen laporan untuk ${m.dept}`}
                    className="!w-40 !py-1.5"
                  >
                    <option value="">Lainnya</option>
                    {rows.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label || "(tanpa nama)"}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {err && (
        <Alert tone="red" className="mt-3">
          {err}
        </Alert>
      )}
    </Card>
  );
}
