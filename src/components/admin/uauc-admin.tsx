"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ClientApiError } from "@/lib/client-api";
import { fmtDateTime, fmtNumber, utcToZonedLocal, zonedLocalToUtc } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Select, Spinner } from "@/components/ui";
import { Modal, useToast } from "./kit";
import { changedFields } from "./uauc-patch";
import { IconCamera, IconHazard, IconMapPin, IconPerson } from "@/components/icons";
import type { UaucAdminRow } from "@/lib/bk3n/uauc-admin";

type Row = Omit<UaucAdminRow, "created_at" | "validated_at"> & { created_at: string; validated_at: string | null };
type ListRes = { rows: Row[]; total: number; page: number; pageSize: number; depts: string[] };
type Period = { startAt: string | null; endAt: string | null; open: boolean };

const TZ = "Asia/Jakarta";
const toLocal = (iso: string | null) => (iso ? utcToZonedLocal(iso, TZ) : "");
const toIso = (local: string) => (local ? zonedLocalToUtc(local, TZ).toISOString() : null);
const plusDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

const STATUS: Record<Row["status"], { label: string; tone: "slate" | "amber" | "green" }> = {
  OPEN: { label: "Open", tone: "slate" },
  IN_PROGRESS: { label: "In-progress", tone: "amber" },
  CLOSED: { label: "Closed", tone: "green" },
};
const VALIDITY: Record<Row["validity"], { label: string; tone: "slate" | "green" | "red" }> = {
  PENDING: { label: "Belum divalidasi", tone: "slate" },
  VALID: { label: "Valid", tone: "green" },
  INVALID: { label: "Tidak valid", tone: "red" },
};
const KIND = { UNSAFE_ACTION: { label: "Unsafe Action", Icon: IconPerson }, UNSAFE_CONDITION: { label: "Unsafe Condition", Icon: IconHazard } } as const;

export function UaucAdmin() {
  const [filters, setFilters] = useState({ q: "", status: "", validity: "", kind: "", dept: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const { toast, toastNode } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ ...filters, page: String(page) });
      setData(await api<ListRes>(`/api/admin/uauc?${qs}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    const t = setTimeout(load, filters.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filters.q]);

  const set = (k: keyof typeof filters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      {toastNode}
      <PageTitle title="UAUC (BK3N)" subtitle="Validasi laporan Daily UAUC: status tindak lanjut, validitas (poin tambahan), dan tayang di carousel beranda." />
      <HomePanel onSaved={(m) => toast({ tone: "ok", text: m })} />
      <PeriodPanel onSaved={(m) => toast({ tone: "ok", text: m })} />

      <Card className="mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(4,1fr)]">
        <Input value={filters.q} onChange={(e) => set("q", e.target.value)} placeholder="Cari deskripsi, lokasi, pelapor, dept…" aria-label="Cari" />
        <Select value={filters.status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
          <option value="">Semua status</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Select value={filters.validity} onChange={(e) => set("validity", e.target.value)} aria-label="Validitas">
          <option value="">Semua validitas</option>
          {Object.entries(VALIDITY).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Select value={filters.kind} onChange={(e) => set("kind", e.target.value)} aria-label="Jenis temuan">
          <option value="">Semua jenis</option>
          <option value="UNSAFE_ACTION">Unsafe Action</option>
          <option value="UNSAFE_CONDITION">Unsafe Condition</option>
        </Select>
        <Select value={filters.dept} onChange={(e) => set("dept", e.target.value)} aria-label="Departemen">
          <option value="">Semua dept</option>
          {data?.depts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <div className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-5">
          <span className="text-muted">Tanggal lapor</span>
          <Input type="date" value={filters.from} onChange={(e) => set("from", e.target.value)} aria-label="Dari tanggal" className="!w-44" />
          <span className="text-muted">s/d</span>
          <Input type="date" value={filters.to} onChange={(e) => set("to", e.target.value)} aria-label="Sampai tanggal" className="!w-44" />
          {data && <span className="ml-auto text-muted">{fmtNumber(data.total)} laporan</span>}
        </div>
      </Card>

      {err && (
        <Alert tone="red" className="mb-4">
          {err}
        </Alert>
      )}

      {loading && !data ? (
        <div className="py-16 text-center">
          <Spinner className="text-cimory-blue" />
        </div>
      ) : data?.rows.length === 0 ? (
        <Card className="p-10 text-center text-muted">Belum ada laporan yang cocok dengan filter ini.</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data?.rows.map((r) => {
            const K = KIND[r.kind];
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setDetail(r)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-white text-left transition hover:border-cimory-blue hover:shadow-md focus-visible:outline-2 focus-visible:outline-cimory-blue"
                >
                  <div className="relative aspect-[4/3] w-full bg-slate-100">
                    {r.before_id ? (
                      // eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API
                      <img src={`/api/uauc/photos/${r.before_id}`} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center text-slate-400">
                        <IconCamera size={28} />
                      </span>
                    )}
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-xs font-semibold text-white">
                      <K.Icon size={12} /> {K.label}
                    </span>
                    {r.carousel_show && <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900">Carousel</span>}
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                      <Badge tone={VALIDITY[r.validity].tone}>{VALIDITY[r.validity].label}</Badge>
                    </div>
                    <p className="line-clamp-3 text-sm [overflow-wrap:anywhere]">{r.description}</p>
                    <p className="flex items-center gap-1 text-xs text-muted">
                      <IconMapPin size={12} /> <span className="truncate">{r.location}</span>
                    </p>
                    <div className="mt-auto flex items-center gap-2 border-t border-line pt-2">
                      {r.house_crest && (
                        // eslint-disable-next-line @next/next/no-img-element -- aset statis
                        <img src={r.house_crest} alt="" width={22} height={26} className="h-6 w-5 object-contain" />
                      )}
                      <div className="min-w-0 text-xs">
                        <p className="truncate font-semibold">{r.reporter_name}</p>
                        <p className="truncate text-muted">
                          {r.dept || "—"} · {fmtDateTime(r.created_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {data && data.total > data.pageSize && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <p className="text-muted">
            Halaman {page} / {pages}
            {loading && <Spinner className="ml-2 inline size-4" />}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="!px-3 !py-2 text-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              ‹ Sebelumnya
            </Button>
            <Button variant="secondary" className="!px-3 !py-2 text-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Berikutnya ›
            </Button>
          </div>
        </div>
      )}

      {detail && (
        <DetailModal
          row={detail}
          onClose={() => setDetail(null)}
          onSaved={(r, msg) => {
            setDetail(r);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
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

function DetailModal({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: (r: Row, msg: string) => void }) {
  const [status, setStatus] = useState(row.status);
  const [validity, setValidity] = useState(row.validity);
  const [show, setShow] = useState(row.carousel_show);
  const [from, setFrom] = useState(row.carousel_from ?? "");
  const [until, setUntil] = useState(row.carousel_until ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const K = KIND[row.kind];

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<Row>(`/api/admin/uauc/${row.id}`, { method: "PATCH", json: changedFields(row, { status, validity, show, from, until }) });
      setFrom(r.carousel_from ?? "");
      setUntil(r.carousel_until ?? "");
      const bonus = validity !== row.validity ? (validity === "VALID" ? " Poin valid diberikan." : row.validity === "VALID" ? " Poin valid dicabut." : "") : "";
      onSaved(r, `Laporan diperbarui.${bonus}`);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Detail laporan UAUC"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(["before_id", "after_id"] as const).map((k) => (
              <figure key={k} className="overflow-hidden rounded-lg border border-line bg-slate-50">
                {row[k] ? (
                  <a href={`/api/uauc/photos/${row[k]}`} target="_blank" rel="noopener" title="Buka ukuran penuh">
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API */}
                    <img src={`/api/uauc/photos/${row[k]}`} alt={k === "before_id" ? "Foto before" : "Foto after"} className="aspect-[4/3] w-full bg-slate-900 object-contain" />
                  </a>
                ) : (
                  <div className="grid aspect-[4/3] place-items-center text-xs text-muted">Tidak ada foto</div>
                )}
                <figcaption className="px-2 py-1 text-xs font-semibold">{k === "before_id" ? "Before" : "After"}</figcaption>
              </figure>
            ))}
          </div>
          {/* minmax(0,…) + overflow-wrap: a long unbroken word wraps instead of widening the modal. */}
          <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm [&_dd]:min-w-0 [&_dd]:[overflow-wrap:anywhere]">
            <dt className="text-muted">Jenis</dt>
            <dd className="inline-flex items-center gap-1 font-semibold">
              <K.Icon size={14} /> {K.label}
            </dd>
            <dt className="text-muted">Deskripsi</dt>
            <dd className="whitespace-pre-line">{row.description}</dd>
            <dt className="text-muted">Lokasi</dt>
            <dd>{row.location}</dd>
            <dt className="text-muted">Usulan pengendalian</dt>
            <dd className="whitespace-pre-line">{row.control_suggestion || "—"}</dd>
            <dt className="text-muted">Improvement</dt>
            <dd>{row.is_improvement == null ? "—" : row.is_improvement ? "Ya" : "Tidak"}</dd>
            <dt className="text-muted">Pelapor</dt>
            <dd>
              {row.reporter_name} · {row.business_unit ?? "—"}
              <p className="text-xs text-muted">
                {row.dept || "—"}
                {row.house_name ? ` · House ${row.house_name}` : ""}
              </p>
            </dd>
            <dt className="text-muted">WhatsApp</dt>
            <dd>
              {row.phone ? (
                <a className="text-cimory-blue hover:underline" href={`https://wa.me/${row.phone.replace(/^0/, "62").replace(/\D/g, "")}`} target="_blank" rel="noopener">
                  {row.phone}
                </a>
              ) : (
                "—"
              )}
            </dd>
            <dt className="text-muted">Dilaporkan</dt>
            <dd>{fmtDateTime(row.created_at)}</dd>
            {row.validated_at && (
              <>
                <dt className="text-muted">Divalidasi</dt>
                <dd>
                  {fmtDateTime(row.validated_at)} · {row.validated_by_name ?? "—"}
                </dd>
              </>
            )}
          </dl>
        </div>

        <div className="min-w-0 space-y-4">
          <Field label="Status tindak lanjut" htmlFor="u-status">
            <Select id="u-status" value={status} onChange={(e) => setStatus(e.target.value as Row["status"])}>
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Validitas" htmlFor="u-validity" hint="Valid = laporan berkualitas; pelapor dan house-nya mendapat +20 poin. Mengubah dari Valid mencabut poin tersebut.">
            <Select id="u-validity" value={validity} onChange={(e) => setValidity(e.target.value as Row["validity"])}>
              {Object.entries(VALIDITY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="rounded-lg border border-line p-3">
            <legend className="px-1 text-sm font-semibold">Carousel beranda</legend>
            <div className="flex gap-2" role="radiogroup" aria-label="Tampilkan di carousel">
              {[
                [true, "Show"],
                [false, "Do Not Show"],
              ].map(([v, label]) => (
                <label key={String(v)} className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold ${show === v ? "border-cimory-blue bg-blue-50 text-cimory-blue" : "border-line"}`}>
                  <input type="radio" className="sr-only" checked={show === v} onChange={() => setShow(v as boolean)} />
                  {label as string}
                </label>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label="Tayang dari" htmlFor="u-from">
                <Input id="u-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Sampai" htmlFor="u-until">
                <Input id="u-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
              </Field>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-muted">Kosong = mulai hari ini, tayang 7 hari.</p>
              <Button variant="secondary" className="shrink-0 whitespace-nowrap !px-3 !py-1.5 text-xs" disabled={!until} onClick={() => setUntil(plusDays(until, 7))}>
                +7 hari
              </Button>
            </div>
          </fieldset>
          {err && <Alert tone="red">{err}</Alert>}
        </div>
      </div>
    </Modal>
  );
}
