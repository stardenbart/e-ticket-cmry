"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClientApiError } from "@/lib/client-api";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Select, Spinner, Textarea } from "@/components/ui";
import { Modal, Stat, Td, Th, useToast } from "./kit";
import { IconSlot, IconTrophy } from "@/components/icons";

type Row = {
  ident: string;
  nik: string | null;
  nik_ktp: string | null;
  name: string;
  dept: string;
  category: "CMD" | "OS" | "VIP";
  email?: string | null;
  user_id: string | null;
  user_email: string | null;
  user_phone: string | null;
  user_registered_at: string | null;
  user_google: boolean | null;
  ticket_id: string | null;
  ticket_status: string | null;
  ticket_category: string | null;
  shirt_size: string | null;
  ticket_issued_at: string | null;
  checked_in_at: string | null;
  status: Status;
  house_id: string | null;
  house_override: boolean;
};
type HouseOpt = { id: string; name: string; shortName: string; crest: string; headcountOverride: number | null; computedHeadcount: number };
type Status = "BELUM_DAFTAR" | "BELUM_KLAIM" | "BELUM_CHECKIN" | "SUDAH_CHECKIN";
type Stats = {
  total: number;
  cmd: number;
  os: number;
  vip?: number;
  with_ktp: number;
  registered: number;
  belum_daftar: number;
  belum_klaim: number;
  belum_checkin: number;
  sudah_checkin: number;
  depts: string[];
};
type EventOpt = { id: string; name: string; status: string };
type DrawCat = { id: string; name: string; is_grand: boolean; assigned: number; eligible: number; pool: number; winners: number };
type ListRes = {
  rows: Row[];
  total: number;
  page: number;
  pageSize: number;
  stats: Stats;
  events: EventOpt[];
  eventId: string | null;
  drawCategories: DrawCat[];
  draws: { map: Record<string, string[]>; winners: Record<string, string> };
  houses: HouseOpt[];
  unmapped: { dept: string; employees: number }[];
};
type Preview = {
  token: string;
  filename: string;
  stats: { total: number; valid: number; invalid: number; inserts: number; updates: number; unchanged: number };
  errors: { row: number; nik: string; messages: string[] }[];
  moreErrors: number;
};

const STATUS: Record<Status, { label: string; tone: "slate" | "blue" | "amber" | "green"; stat: keyof Stats }> = {
  BELUM_DAFTAR: { label: "Belum tautkan akun", tone: "slate", stat: "belum_daftar" },
  BELUM_KLAIM: { label: "Belum klaim tiket", tone: "amber", stat: "belum_klaim" },
  BELUM_CHECKIN: { label: "Belum check-in", tone: "blue", stat: "belum_checkin" },
  SUDAH_CHECKIN: { label: "Sudah check-in", tone: "green", stat: "sudah_checkin" },
};

export function Employees() {
  const [filters, setFilters] = useState({ eventId: "", q: "", category: "", dept: "", status: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [drawEdit, setDrawEdit] = useState<Row | null>(null);
  const [bulkDraw, setBulkDraw] = useState(false);
  const { toast, toastNode } = useToast();

  const qs = useCallback(
    (extra: Record<string, string> = {}) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...filters, ...extra })) if (v) p.set(k, v);
      return p.toString();
    },
    [filters],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api<ListRes>(`/api/admin/employees?${qs({ page: String(page) })}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [qs, page]);

  // Pencarian ditunda sedikit agar tidak memanggil server tiap ketikan.
  useEffect(() => {
    const t = setTimeout(load, filters.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filters.q]);

  const set = (k: keyof typeof filters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };

  async function remove(r: Row) {
    if (!confirm(`Hapus ${r.name} (${r.ident}) dari daftar karyawan eligible?${r.user_id ? "\nAkunnya tetap ada tetapi tidak bisa memesan tiket." : ""}`)) return;
    try {
      await api(`/api/admin/employees/${encodeURIComponent(r.ident)}`, { method: "DELETE" });
      toast({ tone: "ok", text: "Karyawan dihapus." });
      load();
    } catch (e) {
      toast({ tone: "err", text: (e as Error).message });
    }
  }

  const s = data?.stats;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  // Event aktif: pilihan admin, atau default dari server (event terbaru).
  const eventId = filters.eventId || data?.eventId || "";
  const pct = (n: number) => (s?.total ? `${Math.round((n / s.total) * 100)}%` : undefined);

  return (
    <div>
      <PageTitle
        title="Data Karyawan"
        subtitle="Acuan peserta eligible. Akun peserta terhubung otomatis lewat NIK karyawan / NIK KTP yang diisi saat daftar."
        action={
          <div className="flex flex-wrap gap-2">
            <a href="/api/admin/employees/template" className="inline-flex items-center rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-cimory-blue hover:bg-slate-50">
              Unduh template
            </a>
            <a href={`/api/admin/employees/export?${qs({ eventId })}`} className="inline-flex items-center rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-cimory-blue hover:bg-slate-50">
              Ekspor Excel
            </a>
            <Button variant="secondary" className="!py-2.5 text-sm" onClick={() => setImportOpen(true)}>
              Impor Excel/CSV
            </Button>
            <Button
              variant="secondary"
              className="!py-2.5 text-sm"
              onClick={() => setBulkDraw(true)}
              disabled={!data?.drawCategories.length}
              title={data && !data.drawCategories.length ? "Buat kategori undian dulu di menu Undian Doorprize" : undefined}
            >
              <IconSlot size={18} /> Assign Undian
            </Button>
            <Button className="!py-2.5 text-sm" onClick={() => setEdit("new")}>
              + Tambah
            </Button>
          </div>
        }
      />

      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <label htmlFor="emp-event" className="text-sm font-semibold">
          Event
        </label>
        <Select id="emp-event" value={eventId} onChange={(e) => set("eventId", e.target.value)} className="min-w-64 flex-1 sm:flex-none">
          {data?.events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
              {ev.status === "DRAFT" ? " (draft)" : ""}
            </option>
          ))}
        </Select>
        {s && (
          <p className="text-sm text-muted">
            {fmtNumber(s.total)} karyawan · CMD {fmtNumber(s.cmd)} · OS {fmtNumber(s.os)} · VIP {fmtNumber(s.vip ?? 0)} · NIK KTP terisi {fmtNumber(s.with_ktp)}
          </p>
        )}
      </Card>

      {s && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5" role="tablist" aria-label="Filter status">
          <StatusTab active={!filters.status} onClick={() => set("status", "")} label="Semua karyawan" value={s.total} />
          {(Object.keys(STATUS) as Status[]).map((k) => (
            <StatusTab
              key={k}
              active={filters.status === k}
              onClick={() => set("status", k)}
              label={STATUS[k].label}
              value={s[STATUS[k].stat] as number}
              hint={pct(s[STATUS[k].stat] as number)}
              tone={STATUS[k].tone}
            />
          ))}
        </div>
      )}

      <Card className="mb-4 grid gap-3 p-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Input value={filters.q} onChange={(e) => set("q", e.target.value)} placeholder="Cari NIK, NIK KTP, nama, dept, email, atau no HP…" aria-label="Cari" />
        <Select value={filters.category} onChange={(e) => set("category", e.target.value)} aria-label="Kategori">
          <option value="">Semua kategori</option>
          <option value="CMD">CMD</option>
          <option value="OS">OS</option>
          <option value="VIP">VIP</option>
        </Select>
        <Select value={filters.dept} onChange={(e) => set("dept", e.target.value)} aria-label="Departemen">
          <option value="">Semua dept</option>
          {s?.depts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Card>

      {err && <Alert tone="red" className="mb-4">{err}</Alert>}

      {data && data.unmapped.length > 0 && (
        <Alert tone="amber" className="mb-4" title="Departemen belum punya house BK3N">
          {data.unmapped.map((d) => `${d.dept || "(tanpa dept)"} (${fmtNumber(d.employees)})`).join(" · ")}. Atur house per karyawan di kolom House, atau minta pemetaan departemen ke tim.
        </Alert>
      )}
      {data && data.houses.length > 0 && <HousePanel houses={data.houses} onSaved={(msg, ok = true) => { toast({ tone: ok ? "ok" : "err", text: msg }); if (ok) load(); }} />}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[1120px]">
          <thead>
            <tr>
              <Th>NIK / NIK KTP</Th>
              <Th>Nama Pegawai</Th>
              <Th>Dept</Th>
              <Th>Kategori</Th>
              <Th>Status</Th>
              <Th>Akun tertaut</Th>
              <Th>Tiket</Th>
              <Th>Baju</Th>
              <Th>Undian</Th>
              <Th>House</Th>
              <Th>Kirim Akun/Tiket</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {loading && !data && (
              <tr>
                <Td className="text-center" >
                  <Spinner className="text-cimory-blue" />
                </Td>
              </tr>
            )}
            {data?.rows.length === 0 && (
              <tr>
                <Td className="text-muted">Belum ada data. Impor file Excel/CSV atau tambah manual.</Td>
              </tr>
            )}
            {data?.rows.map((r) => (
              <tr key={r.ident} className="hover:bg-slate-50">
                <Td className="whitespace-nowrap font-mono">
                  {r.nik ?? "NIK —"}
                  <p className="text-xs text-muted">{r.nik_ktp ?? "KTP —"}</p>
                </Td>
                <Td className="font-semibold">{r.name}</Td>
                <Td>{r.dept || "—"}</Td>
                <Td>{r.category}</Td>
                <Td>
                  <Badge tone={STATUS[r.status].tone} className="whitespace-nowrap">{STATUS[r.status].label}</Badge>
                </Td>
                <Td>
                  {r.user_email ? (
                    <>
                      <p className="max-w-56 truncate">{r.user_email}</p>
                      <p className="text-xs text-muted">{r.user_phone ?? "No HP —"}</p>
                      <p className="text-xs text-muted">
                        {r.user_registered_at ? fmtDateTime(r.user_registered_at) : ""}
                        {r.user_google ? " · Google" : ""}
                      </p>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td>
                  {r.ticket_status ? (
                    <>
                      <p>{r.ticket_status === "CHECKED_IN" ? "Sudah check-in" : "Aktif"} · {r.ticket_category}</p>
                      <p className="text-xs text-muted">{r.ticket_issued_at ? fmtDateTime(r.ticket_issued_at) : ""}</p>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td className="font-semibold">{r.shirt_size ?? "—"}</Td>
                <Td className="min-w-40">
                  <DrawCell row={r} data={data} onEdit={() => setDrawEdit(r)} />
                </Td>
                <Td className="min-w-48">
                  <HouseCell row={r} houses={data.houses} onSaved={(msg, ok = true) => { toast({ tone: ok ? "ok" : "err", text: msg }); if (ok) load(); }} />
                </Td>
                <Td className="min-w-48">
                  <AccountEmailCell row={r} onSent={(msg) => { toast({ tone: "ok", text: msg }); load(); }} />
                </Td>
                <Td className="whitespace-nowrap text-right text-sm font-semibold">
                  <button className="text-cimory-blue hover:underline" onClick={() => setEdit(r)}>
                    Ubah
                  </button>
                  <span className="mx-2 text-line">|</span>
                  <button className="text-cimory-red-dark hover:underline disabled:opacity-40" disabled={!!r.ticket_id} onClick={() => remove(r)} title={r.ticket_id ? "Sudah punya tiket" : undefined}>
                    Hapus
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {data && data.total > 0 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <p className="text-muted">
            {fmtNumber((page - 1) * data.pageSize + 1)}–{fmtNumber(Math.min(page * data.pageSize, data.total))} dari {fmtNumber(data.total)}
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

      {edit && (
        <EditModal
          row={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={(msg) => {
            setEdit(null);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {importOpen && (
        <ImportModal
          onClose={() => setImportOpen(false)}
          onDone={(msg) => {
            setImportOpen(false);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {drawEdit && data?.eventId && (
        <DrawModal
          row={drawEdit}
          eventId={data.eventId}
          categories={data.drawCategories}
          current={data.draws.map[drawEdit.ident] ?? []}
          onClose={() => setDrawEdit(null)}
          onSaved={() => {
            setDrawEdit(null);
            toast({ tone: "ok", text: "Kategori undian disimpan." });
            load();
          }}
        />
      )}
      {bulkDraw && data && (
        <BulkDrawModal
          categories={data.drawCategories}
          filters={filters}
          total={data.total}
          onClose={() => setBulkDraw(false)}
          onDone={(msg) => {
            setBulkDraw(false);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {toastNode}
    </div>
  );
}

/** Kolom "Undian": kategori undian karyawan di event terpilih (hanya pemegang tiket yang bisa di-assign). */
function DrawCell({ row, data, onEdit }: { row: Row; data: ListRes | null; onEdit: () => void }) {
  if (!data?.drawCategories.length) return <span className="text-xs text-muted">—</span>;
  const ids = data.draws.map[row.ident] ?? [];
  const won = data.draws.winners[row.ident];
  const name = (id: string) => data.drawCategories.find((c) => c.id === id)?.name ?? "?";
  return (
    <div className="flex flex-col items-start gap-1">
      {won && (
        <Badge tone="green" icon={<IconTrophy />} className="whitespace-nowrap">
          Menang: {name(won)}
        </Badge>
      )}
      <div className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <Badge key={id} tone="blue" className="whitespace-nowrap">
            {name(id)}
          </Badge>
        ))}
      </div>
      <button className="text-xs font-semibold text-cimory-blue hover:underline" onClick={onEdit}>
        {ids.length ? "Ubah" : "+ Assign"}
      </button>
      {!row.ticket_id && ids.length > 0 && <span className="text-[11px] text-warn">tanpa tiket (panitia?)</span>}
    </div>
  );
}

function DrawModal({
  row,
  eventId,
  categories,
  current,
  onClose,
  onSaved,
}: {
  row: Row;
  eventId: string;
  categories: DrawCat[];
  current: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [sel, setSel] = useState<string[]>(current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/undian/employee", { method: "PUT", json: { ident: row.ident, eventId, categoryIds: sel } });
      onSaved();
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Kategori undian"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy && <Spinner />} Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {err && <Alert tone="red">{err}</Alert>}
        <p>
          <b>{row.name}</b> <span className="font-mono text-muted">{row.nik ?? row.nik_ktp}</span>
        </p>
        {!row.ticket_id && (
          <Alert tone="amber" title="FYI: belum klaim tiket">
            Karyawan ini tidak memegang tiket di event ini — kemungkinan panitia. Ia tetap bisa ikut undian bila Anda centang kategorinya.
          </Alert>
        )}
        <p className="text-muted">Centang kategori undian yang boleh diikuti. Bila sudah menang di satu kategori, ia otomatis tidak ikut lagi di kategori lain.</p>
        {categories.map((c) => (
          <label key={c.id} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-slate-50">
            <input type="checkbox" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} className="size-4" />
            <span className="font-semibold">{c.name}</span>
            {c.is_grand && <Badge tone="amber">Grandprize</Badge>}
          </label>
        ))}
      </div>
    </Modal>
  );
}

function BulkDrawModal({
  categories,
  filters,
  total,
  onClose,
  onDone,
}: {
  categories: DrawCat[];
  filters: { q: string; category: string; dept: string; status: string };
  total: number;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [source, setSource] = useState<"list" | "filter">("list");
  const [list, setList] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ unknown: string[]; unknownCount: number } | null>(null);
  /** karyawan tanpa tiket menunggu keputusan admin (ikutkan / lewati) */
  const [confirmNt, setConfirmNt] = useState<{ count: number; names: string[] } | null>(null);
  const activeFilters = [
    filters.q && `cari "${filters.q}"`,
    filters.category && `kategori ${filters.category}`,
    filters.dept && `dept ${filters.dept}`,
    filters.status && STATUS[filters.status as Status]?.label,
  ].filter(Boolean);
  const listCount = list.split(/[\s,;]+/).filter(Boolean).length;

  async function run(noTicket?: "include" | "skip") {
    const cat = categories.find((c) => c.id === categoryId);
    if (!noTicket && source === "filter" && !confirm(`${mode === "add" ? "Assign" : "Lepas"} ${fmtNumber(total)} karyawan (sesuai filter) ${mode === "add" ? "ke" : "dari"} kategori ${cat?.name}?`)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ matched: number; changed: number; noTicket: number; unknown: string[]; unknownCount: number; needsConfirm?: boolean; noTicketNames?: string[] }>(
        "/api/admin/undian/assign",
        {
        json: {
          categoryId,
          mode,
          source,
          list,
          noTicket,
          filter: { q: filters.q || undefined, category: filters.category || undefined, dept: filters.dept || undefined, status: filters.status || undefined },
        },
        },
      );
      if (r.needsConfirm) {
        setConfirmNt({ count: r.noTicket, names: r.noTicketNames ?? [] });
        setBusy(false);
        return;
      }
      setConfirmNt(null);
      const msg =
        mode === "add"
          ? `${fmtNumber(r.changed)} karyawan ditambahkan ke ${cat?.name}.${r.noTicket ? ` ${fmtNumber(r.noTicket)} yang belum klaim tiket dilewati.` : ""}`
          : `${fmtNumber(r.changed)} karyawan dilepas dari ${cat?.name}.`;
      if (r.unknownCount) {
        setResult({ unknown: r.unknown, unknownCount: r.unknownCount });
        setErr(`${msg} ${fmtNumber(r.unknownCount)} NIK tidak ditemukan di Data Karyawan (lihat di bawah).`);
        setBusy(false);
        return;
      }
      onDone(msg);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Assign peserta undian"
      footer={
        <>
          <Button variant="secondary" onClick={result ? () => onDone("Assign undian selesai.") : onClose}>
            {result ? "Tutup" : "Batal"}
          </Button>
          <Button onClick={() => run()} disabled={busy || !!confirmNt || !categoryId || (source === "list" && !listCount)}>
            {busy && <Spinner />} {mode === "add" ? "Assign" : "Lepas"} {source === "list" ? `${fmtNumber(listCount)} NIK` : `${fmtNumber(total)} karyawan`}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <Alert tone="blue">
          Karyawan yang <b>belum klaim tiket</b> (mis. panitia) tetap bisa diikutkan — sebelum disimpan Anda akan ditanya apakah mereka diikutkan atau dilewati.
        </Alert>
        {confirmNt && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
            <p className="font-bold text-warn">FYI: {fmtNumber(confirmNt.count)} karyawan belum klaim tiket di event ini</p>
            <p className="mt-1 text-slate-700">Kemungkinan panitia — mereka tetap berhak ikut undian bila Anda ikutkan. Belum ada yang disimpan.</p>
            <p className="mt-2 max-h-28 overflow-y-auto rounded-lg bg-white p-2 text-xs">
              {confirmNt.names.join(", ")}
              {confirmNt.count > confirmNt.names.length && ` …+${fmtNumber(confirmNt.count - confirmNt.names.length)} lainnya`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="!py-2 text-sm" disabled={busy} onClick={() => run("include")}>
                {busy && <Spinner />} Lanjut, ikutkan semua
              </Button>
              <Button variant="secondary" className="!py-2 text-sm" disabled={busy} onClick={() => run("skip")}>
                Lewati yang belum klaim tiket
              </Button>
              <Button variant="ghost" className="!py-2 text-sm" disabled={busy} onClick={() => setConfirmNt(null)}>
                Batal
              </Button>
            </div>
          </div>
        )}
        {err && <Alert tone={result ? "amber" : "red"}>{err}</Alert>}
        {result && result.unknown.length > 0 && (
          <p className="max-h-28 overflow-y-auto rounded-xl border border-line p-2 font-mono text-xs">
            {result.unknown.join(", ")}
            {result.unknownCount > result.unknown.length && ` …+${result.unknownCount - result.unknown.length}`}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategori undian" htmlFor="bd-cat">
            <Select id="bd-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({fmtNumber(c.eligible)} peserta)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Aksi" htmlFor="bd-mode">
            <Select id="bd-mode" value={mode} onChange={(e) => setMode(e.target.value as "add" | "remove")}>
              <option value="add">Tambahkan ke kategori</option>
              <option value="remove">Lepas dari kategori</option>
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2">
            <input type="radio" checked={source === "list"} onChange={() => setSource("list")} /> Tempel daftar NIK
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={source === "filter"} onChange={() => setSource("filter")} /> Semua hasil filter saat ini ({fmtNumber(total)})
          </label>
        </div>
        {source === "list" ? (
          <Field label="Daftar NIK karyawan / NIK KTP" htmlFor="bd-list" hint="Salin kolom NIK dari Excel lalu tempel di sini — satu per baris (boleh dipisah koma/spasi).">
            <Textarea id="bd-list" value={list} onChange={(e) => setList(e.target.value)} className="min-h-40 font-mono text-xs" placeholder={"04.14143\n04.13839\nA1.23.4567"} />
          </Field>
        ) : (
          <p className="rounded-xl border border-line p-3">
            Filter aktif: <b>{activeFilters.length ? activeFilters.join(" · ") : "tidak ada (semua karyawan)"}</b>. Atur filter di halaman Data Karyawan (mis. Kategori CMD + status
            &quot;Belum check-in&quot;) lalu buka menu ini lagi. Karyawan tanpa tiket otomatis dilewati.
          </p>
        )}
      </div>
    </Modal>
  );
}

function StatusTab({ active, onClick, label, value, hint, tone }: { active: boolean; onClick: () => void; label: string; value: number; hint?: string; tone?: "slate" | "blue" | "amber" | "green" }) {
  const color = tone === "green" ? "text-ok" : tone === "amber" ? "text-warn" : tone === "slate" ? "text-slate-600" : "text-cimory-blue";
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-xl border bg-white px-4 py-3 text-left shadow-sm transition hover:border-cimory-blue ${active ? "border-cimory-blue ring-2 ring-cimory-blue/30" : "border-line"}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{fmtNumber(value)}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </button>
  );
}

/**
 * Trigger manual kirim email akun/tiket per karyawan (dipakai mis. untuk batch VIP Corporate):
 *  - belum punya akun: isi email tujuan → akun dibuat (password default digenerate) + email berisi
 *    login & tiket (bila sudah ada, mis. VIP Pass) terkirim sekaligus.
 *  - sudah punya akun: pilih mau generate password baru & kirim ulang, atau kirim ulang tiketnya saja.
 */
function AccountEmailCell({ row, onSent }: { row: Row; onSent: (msg: string) => void }) {
  // Diisi otomatis dari email daftar panitia (bila ada); admin tetap yang menekan "Buat akun & kirim".
  const [email, setEmail] = useState(row.email ?? "");
  const [mode, setMode] = useState<"reset" | "resend_ticket">("reset");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function createAccount() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ message: string }>(`/api/admin/employees/${encodeURIComponent(row.ident)}/account-email`, { json: { email: email.trim() } });
      onSent(r.message);
      setEmail("");
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal membuat akun.");
    } finally {
      setBusy(false);
    }
  }

  async function trigger() {
    if (mode === "resend_ticket") {
      if (!row.ticket_id) return;
      setBusy(true);
      setErr(null);
      try {
        const r = await api<{ message: string }>(`/api/admin/tickets/${row.ticket_id}`, { json: { action: "resend" } });
        onSent(r.message);
      } catch (e) {
        setErr(e instanceof ClientApiError ? e.message : "Gagal mengirim.");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!confirm(`Generate password baru untuk ${row.user_email} dan kirim ulang lewat email?`)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ message: string }>(`/api/admin/employees/${encodeURIComponent(row.ident)}/account-email`, { json: {} });
      onSent(r.message);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal mengirim.");
    } finally {
      setBusy(false);
    }
  }

  if (!row.user_id) {
    return (
      <div className="flex flex-col gap-1.5">
        <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email tujuan" className="!py-1.5 text-xs" aria-label={`Email untuk ${row.name}`} />
        <Button className="!px-2 !py-1.5 text-xs" disabled={busy || !email.trim()} onClick={createAccount}>
          {busy && <Spinner />} Buat akun & kirim
        </Button>
        {err && <p className="text-xs text-cimory-red-dark">{err}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="!py-1.5 text-xs" aria-label={`Pilihan email untuk ${row.name}`}>
        <option value="reset">Reset password & kirim ulang</option>
        {row.ticket_id && <option value="resend_ticket">Kirim ulang tiket saja</option>}
      </Select>
      <Button variant="secondary" className="!px-2 !py-1.5 text-xs" disabled={busy} onClick={trigger}>
        {busy && <Spinner />} Kirim
      </Button>
      {err && <p className="text-xs text-cimory-red-dark">{err}</p>}
    </div>
  );
}

function EditModal({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: (msg: string, ok?: boolean) => void }) {
  const [f, setF] = useState({ nik: row?.nik ?? "", nik_ktp: row?.nik_ktp ?? "", name: row?.name ?? "", dept: row?.dept ?? "", category: row?.category ?? "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (row) await api(`/api/admin/employees/${encodeURIComponent(row.ident)}`, { method: "PUT", json: f });
      else await api("/api/admin/employees", { json: f });
      onSaved(row ? "Data karyawan diperbarui." : "Karyawan ditambahkan.");
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={row ? "Ubah data karyawan" : "Tambah karyawan"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={save} disabled={busy || (!f.nik && !f.nik_ktp) || !f.name}>
            {busy && <Spinner />} Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {err && <Alert tone="red">{err}</Alert>}
        {row?.user_id && <Alert tone="blue">Karyawan ini sudah punya akun ({row.user_email}). Nama akun ikut diperbarui; bila NIK diubah, akun & tiketnya ikut pindah.</Alert>}
        <p className="text-sm text-muted">Isi NIK karyawan atau NIK KTP — cukup salah satu (boleh keduanya).</p>
        <Field label="NIK karyawan" htmlFor="e-nik" hint="00.xxxx–04.xxxx untuk CMD, A1.xx.xxxx untuk OS, VIP bebas. Boleh kosong bila NIK KTP diisi.">
          <Input id="e-nik" value={f.nik ?? ""} onChange={(e) => setF({ ...f, nik: e.target.value.toUpperCase().replace(/\s+/g, "") })} className="font-mono" />
        </Field>
        <Field label="NIK KTP" htmlFor="e-ktp" hint="16 digit. Boleh kosong bila NIK karyawan diisi. Peserta bisa daftar/klaim memakai NIK ini.">
          <Input id="e-ktp" value={f.nik_ktp} inputMode="numeric" maxLength={16} onChange={(e) => setF({ ...f, nik_ktp: e.target.value.replace(/\D/g, "") })} className="font-mono" />
        </Field>
        <Field label="Nama Pegawai (sesuai Kartu Karyawan)" htmlFor="e-name" hint="Disimpan dalam huruf kapital.">
          <Input id="e-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value.toUpperCase() })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dept" htmlFor="e-dept" hint="Bebas diisi.">
            <Input id="e-dept" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} />
          </Field>
          <Field label="Kategori" htmlFor="e-cat" hint="Otomatis hanya untuk NIK CMD/OS.">
            <Select id="e-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="">Otomatis dari NIK</option>
              <option value="CMD">CMD</option>
              <option value="OS">OS</option>
              <option value="VIP">VIP</option>
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setErr(null);
    setPreview(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/admin/employees/import", { method: "POST", body: form, credentials: "same-origin" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Gagal membaca file.");
      setPreview(data as Preview);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function commit() {
    if (!preview) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ upserted: number; removed: number; kept: number; rows: number }>("/api/admin/employees/import", { json: { token: preview.token, replace } });
      onDone(`Impor selesai: ${fmtNumber(r.rows)} baris diproses, ${fmtNumber(r.upserted)} baru/berubah${replace ? `, ${fmtNumber(r.removed)} dihapus` : ""}.`);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Impor data karyawan"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={commit} disabled={busy || !preview || preview.stats.valid === 0}>
            {busy && <Spinner />} Simpan {preview ? `${fmtNumber(preview.stats.valid)} baris` : ""}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p>
          Unggah file <b>.xlsx</b> atau <b>.csv</b> dengan kolom <b>NIK, Nama Pegawai, Dept, Kategori</b> (lihat <a className="font-semibold text-cimory-blue underline" href="/api/admin/employees/template">template</a>). File hasil Ekspor juga bisa diimpor ulang. NIK yang sudah ada akan diperbarui.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          className="block w-full rounded-xl border border-dashed border-line p-4"
        />
        {busy && !preview && (
          <p className="flex items-center gap-2 text-muted">
            <Spinner /> Membaca file…
          </p>
        )}
        {err && <Alert tone="red">{err}</Alert>}
        {preview && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Baris valid" value={fmtNumber(preview.stats.valid)} tone="green" />
              <Stat label="Baru" value={fmtNumber(preview.stats.inserts)} />
              <Stat label="Berubah" value={fmtNumber(preview.stats.updates)} />
              <Stat label="Error" value={fmtNumber(preview.stats.invalid)} tone={preview.stats.invalid ? "red" : undefined} />
            </div>
            {preview.errors.length > 0 && (
              <div>
                <p className="mb-2 font-semibold text-cimory-red-dark">Baris berikut tidak akan disimpan — perbaiki di file lalu unggah ulang bila perlu:</p>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-line">
                  <table className="w-full text-xs">
                    <tbody>
                      {preview.errors.map((e) => (
                        <tr key={e.row} className="border-b border-line last:border-0">
                          <td className="whitespace-nowrap px-3 py-1.5 font-semibold">Baris {e.row}</td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono">{e.nik || "—"}</td>
                          <td className="px-3 py-1.5">{e.messages.join("; ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.moreErrors > 0 && <p className="mt-1 text-xs text-muted">…dan {fmtNumber(preview.moreErrors)} error lainnya.</p>}
              </div>
            )}
            <label className="flex items-start gap-2 rounded-xl border border-line p-3">
              <input type="checkbox" className="mt-1" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              <span>
                <b>Ganti seluruh daftar</b> — karyawan yang tidak ada di file ini dihapus dari daftar eligible (kecuali yang sudah memegang tiket). Tanpa centang, data hanya ditambah/diperbarui.
              </span>
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}

/** House BK3N karyawan: ikut departemen, atau dipindah manual (mis. masuk/keluar Office). */
function HouseCell({ row, houses, onSaved }: { row: Row; houses: HouseOpt[]; onSaved: (msg: string, ok?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const house = houses.find((h) => h.id === row.house_id);
  async function change(value: string) {
    setBusy(true);
    try {
      await api(`/api/admin/employees/${encodeURIComponent(row.ident)}/house`, { method: "PUT", json: { houseId: value || null } });
      onSaved(value ? `${row.name} dipindah ke house ${houses.find((h) => h.id === value)?.name}.` : `${row.name} kembali ikut departemen.`);
    } catch (e) {
      onSaved(e instanceof ClientApiError ? e.message : "Gagal menyimpan house.", false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-2">
      {house ? (
        // eslint-disable-next-line @next/next/no-img-element -- aset statis kecil
        <img src={house.crest} alt="" width={24} height={28} className="h-7 w-6 object-contain" />
      ) : (
        <span className="h-7 w-6 rounded bg-amber-100" title="Belum punya house" />
      )}
      <Select
        aria-label={`House ${row.name}`}
        value={row.house_override ? (row.house_id ?? "") : ""}
        disabled={busy}
        onChange={(e) => change(e.target.value)}
        className="!py-1.5 text-sm"
      >
        <option value="">Ikut departemen{!row.house_override && house ? ` (${house.shortName})` : !row.house_override ? " (belum ada)" : ""}</option>
        {houses.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Jumlah karyawan pembagi skor house (CMD+OS); HSE bisa mengoreksi bila Data Karyawan belum lengkap. */
function HousePanel({ houses, onSaved }: { houses: HouseOpt[]; onSaved: (msg: string, ok?: boolean) => void }) {
  return (
    <details className="mb-4 rounded-xl border border-line bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">House BK3N · jumlah karyawan untuk pembobotan skor</summary>
      <div className="grid gap-2 border-t border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
        {houses.map((h) => (
          <HouseHeadcount key={h.id} house={h} onSaved={onSaved} />
        ))}
      </div>
      <p className="px-4 pb-3 text-xs text-muted">Kosongkan angka untuk memakai hitungan otomatis dari Data Karyawan (CMD + OS, termasuk pindahan manual).</p>
    </details>
  );
}

function HouseHeadcount({ house, onSaved }: { house: HouseOpt; onSaved: (msg: string, ok?: boolean) => void }) {
  const [value, setValue] = useState(house.headcountOverride?.toString() ?? "");
  const [busy, setBusy] = useState(false);
  const dirty = value !== (house.headcountOverride?.toString() ?? "");
  async function save() {
    const n = value.trim() === "" ? null : Number(value);
    if (n !== null && (!Number.isInteger(n) || n <= 0)) return onSaved("Jumlah karyawan harus bilangan bulat positif.", false);
    setBusy(true);
    try {
      await api(`/api/admin/bk3n-houses/${house.id}`, { method: "PUT", json: { headcountOverride: n } });
      onSaved(`Jumlah karyawan house ${house.name} disimpan.`);
    } catch (e) {
      onSaved(e instanceof ClientApiError ? e.message : "Gagal menyimpan.", false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-lg border border-line p-2.5">
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- aset statis kecil */}
        <img src={house.crest} alt="" width={32} height={38} className="h-10 w-8 shrink-0 object-contain" />
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{house.name}</p>
          <p className="text-xs text-muted">Terhitung {fmtNumber(house.computedHeadcount)} orang CMD+OS</p>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Input
          aria-label={`Override jumlah karyawan ${house.name}`}
          inputMode="numeric"
          placeholder="Otomatis"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          className="!py-1.5 text-sm"
        />
        <Button variant="secondary" className="shrink-0 !px-3 !py-1.5 text-xs" disabled={!dirty || busy} onClick={save}>
          Simpan
        </Button>
      </div>
    </div>
  );
}
