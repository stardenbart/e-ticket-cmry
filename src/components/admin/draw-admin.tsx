"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClientApiError } from "@/lib/client-api";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Select, Spinner } from "@/components/ui";
import { Modal, Stat, Td, Th, useToast } from "./kit";
import { IconGift, IconSlot, IconX } from "@/components/icons";

type Prize = { id: string; name: string; quantity: number; won: number };
type Cat = { id: string; name: string; is_grand: boolean; sort_order: number; assigned: number; eligible: number; no_ticket: number; pool: number; winners: number; prizes: Prize[] };
type Winner = { id: string; category_id: string; category_name: string; nik: string | null; name: string; dept: string; prize: string; drawn_at: string };
type Res = { events: { id: string; name: string; status: string }[]; eventId: string | null; categories: Cat[]; winners: Winner[] };

/** Kelola kategori undian per event + daftar pemenang. Layar undian dibuka di /admin/layar-undian/:id. */
export function DrawAdmin() {
  const [eventId, setEventId] = useState("");
  const [data, setData] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<Cat | "new" | null>(null);
  const [filterCat, setFilterCat] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const { toast, toastNode } = useToast();

  const load = useCallback(async () => {
    try {
      setData(await api<Res>(`/api/admin/undian/categories${eventId ? `?eventId=${eventId}` : ""}`));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [eventId]);
  useEffect(() => {
    load();
  }, [load]);

  const evId = eventId || data?.eventId || "";

  async function act(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast({ tone: "ok", text: ok });
      load();
    } catch (e) {
      toast({ tone: "err", text: e instanceof ClientApiError ? e.message : "Gagal." });
    }
  }

  const removeCat = (c: Cat) =>
    confirm(`Hapus kategori "${c.name}"? Daftar peserta & ${c.winners} pemenang di kategori ini ikut terhapus.`) &&
    act(() => api(`/api/admin/undian/categories/${c.id}`, { method: "DELETE" }), "Kategori dihapus.");
  const resetCat = (c: Cat) =>
    confirm(`Reset ${c.winners} pemenang kategori "${c.name}"? Mereka kembali menjadi peserta undian.`) &&
    act(() => api("/api/admin/undian/reset", { json: { categoryId: c.id } }), "Pemenang direset.");
  const removeWinner = (w: Winner) =>
    confirm(`Batalkan ${w.name} sebagai pemenang ${w.category_name}? Ia kembali menjadi peserta undian.`) &&
    act(() => api(`/api/admin/undian/winners/${w.id}`, { method: "DELETE" }), "Pemenang dibatalkan.");

  const winners = data?.winners.filter((w) => !filterCat || w.category_id === filterCat) ?? [];

  return (
    <div>
      <PageTitle
        title="Undian Doorprize"
        subtitle="Buat kategori & hadiah per event, assign peserta lewat Data Karyawan atau impor Excel, lalu buka layar undian. Satu orang hanya bisa menang satu kali per event."
        action={
          <div className="flex flex-wrap gap-2">
            {evId && (
              <a href={`/api/admin/undian/winners/export?eventId=${evId}`} className="inline-flex items-center rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-cimory-blue hover:bg-slate-50">
                Ekspor pemenang
              </a>
            )}
            {evId && (
              <a href={`/api/admin/undian/template?eventId=${evId}`} className="inline-flex items-center rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-cimory-blue hover:bg-slate-50">
                Unduh template
              </a>
            )}
            <Button
              variant="secondary"
              className="!py-2.5 text-sm"
              onClick={() => setImportOpen(true)}
              disabled={!data?.categories.length}
              title={data && !data.categories.length ? "Buat kategori undian dulu" : undefined}
            >
              Impor peserta (Excel)
            </Button>
            <Button className="!py-2.5 text-sm" onClick={() => setEdit("new")} disabled={!evId}>
              + Kategori undian
            </Button>
          </div>
        }
      />

      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <label htmlFor="d-event" className="text-sm font-semibold">
          Event
        </label>
        <Select id="d-event" value={evId} onChange={(e) => setEventId(e.target.value)} className="min-w-64 flex-1 sm:flex-none">
          {data?.events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
              {ev.status === "DRAFT" ? " (draft)" : ""}
            </option>
          ))}
        </Select>
        <Link href="/admin/karyawan" className="text-sm font-semibold text-cimory-blue hover:underline">
          Assign peserta di Data Karyawan →
        </Link>
      </Card>

      {err && <Alert tone="red" className="mb-4">{err}</Alert>}
      {!data && !err && <Spinner className="text-cimory-blue" />}

      {data && data.categories.length === 0 && (
        <Alert tone="blue" className="mb-4" title="Belum ada kategori undian">
          Contoh: Grandprize (gaya grandprize), Doorprize CMD, Doorprize OS, Doorprize Koperasi MBS. Jumlah kategori bebas.
        </Alert>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.categories.map((c) => (
          <Card key={c.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-bold">{c.name}</p>
                {c.prizes.length === 0 && <p className="text-sm text-warn">Belum ada daftar hadiah — klik Ubah untuk menambahkan.</p>}
              </div>
              {c.is_grand ? <Badge tone="amber">Grandprize</Badge> : <Badge tone="blue">Doorprize</Badge>}
            </div>
            {c.prizes.length > 0 && (
              <ul className="space-y-1 text-sm">
                {c.prizes.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <IconGift className="text-cimory-blue" /> {p.name}
                    </span>
                    <span className={`tabular-nums ${p.won >= p.quantity ? "font-semibold text-ok" : "text-muted"}`}>
                      {p.won}/{p.quantity} {p.won >= p.quantity ? "· habis" : "terundi"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label="Peserta" value={c.eligible} hint={c.no_ticket ? `${c.no_ticket} tanpa tiket` : undefined} />
              <Mini label="Sisa diundi" value={c.pool} />
              <Mini label="Pemenang" value={c.winners} />
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <a
                href={`/admin/layar-undian/${c.id}`}
                target="_blank"
                rel="noopener"
                className="inline-flex flex-1 items-center justify-center rounded-xl bg-cimory-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-cimory-blue-dark"
              >
                <IconSlot className="mr-1.5" size={18} /> Buka layar undian
              </a>
              <Button variant="secondary" className="!px-3 !py-2 text-sm" onClick={() => setEdit(c)}>
                Ubah
              </Button>
              <Button variant="secondary" className="!px-3 !py-2 text-sm" disabled={!c.winners} onClick={() => resetCat(c)}>
                Reset
              </Button>
              <Button variant="ghost" className="!px-3 !py-2 text-sm !text-cimory-red-dark" onClick={() => removeCat(c)}>
                Hapus
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {data && data.categories.length > 0 && (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Pemenang ({fmtNumber(data.winners.length)})</h2>
            <Select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} aria-label="Filter kategori" className="w-56">
              <option value="">Semua kategori</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <Th>Waktu</Th>
                  <Th>Kategori</Th>
                  <Th>NIK</Th>
                  <Th>Nama</Th>
                  <Th>Dept</Th>
                  <Th>Hadiah</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {winners.length === 0 && (
                  <tr>
                    <Td className="text-muted">Belum ada pemenang.</Td>
                  </tr>
                )}
                {winners.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50">
                    <Td className="whitespace-nowrap">{fmtDateTime(w.drawn_at)}</Td>
                    <Td>{w.category_name}</Td>
                    <Td className="whitespace-nowrap font-mono">{w.nik ?? "—"}</Td>
                    <Td className="font-semibold">{w.name}</Td>
                    <Td>{w.dept || "—"}</Td>
                    <Td>{w.prize || "—"}</Td>
                    <Td className="text-right">
                      <button className="text-sm font-semibold text-cimory-red-dark hover:underline" onClick={() => removeWinner(w)}>
                        Batalkan
                      </button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      {edit && evId && (
        <CategoryModal
          cat={edit === "new" ? null : edit}
          eventId={evId}
          onClose={() => setEdit(null)}
          onSaved={(msg) => {
            setEdit(null);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {importOpen && evId && (
        <DrawImportModal
          eventId={evId}
          onClose={() => setImportOpen(false)}
          onDone={(msg) => {
            setImportOpen(false);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {toastNode}
    </div>
  );
}

type ImportPreview = {
  token: string;
  filename: string;
  stats: { total: number; valid: number; invalid: number; noTicket: number };
  perCategory: { id: string; name: string; count: number }[];
  errors: { row: number; nik: string; messages: string[] }[];
  noTicketRows: { row: number; nik: string; name: string }[];
  moreErrors: number;
};

/** Impor Excel/CSV: NIK (+ nama) → kategori undian. Pratinjau dulu, lalu simpan. */
function DrawImportModal({ eventId, onClose, onDone }: { eventId: string; onClose: () => void; onDone: (msg: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [replace, setReplace] = useState(false);
  /** ikutkan karyawan yang belum klaim tiket (mis. panitia) */
  const [includeNt, setIncludeNt] = useState(false);
  const saveCount = preview ? preview.stats.valid - (includeNt ? 0 : preview.stats.noTicket) : 0;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setErr(null);
    setPreview(null);
    const form = new FormData();
    form.append("file", file);
    form.append("eventId", eventId);
    try {
      const res = await fetch("/api/admin/undian/import", { method: "POST", body: form, credentials: "same-origin" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.message ?? "Gagal membaca file.");
      setPreview(d as ImportPreview);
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
      const r = await api<{ added: number; removed: number; rows: number }>("/api/admin/undian/import", { json: { token: preview.token, replace, includeNoTicket: includeNt } });
      onDone(`Impor selesai: ${fmtNumber(r.rows)} karyawan, ${fmtNumber(r.added)} penempatan baru${replace ? `, ${fmtNumber(r.removed)} dilepas` : ""}.`);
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
      title="Impor peserta undian"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={commit} disabled={busy || !preview || saveCount === 0}>
            {busy && <Spinner />} Simpan {preview ? `${fmtNumber(saveCount)} karyawan` : ""}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p>
          Unggah <b>.xlsx</b>/<b>.csv</b> dengan kolom <b>NIK</b>, <b>Nama</b> (opsional, dicocokkan dengan Data Karyawan), dan <b>Kategori Undian</b> — nama kategori harus sama
          dengan yang sudah dibuat di halaman ini; lebih dari satu kategori dipisah koma. Lihat{" "}
          <a className="font-semibold text-cimory-blue underline" href={`/api/admin/undian/template?eventId=${eventId}`}>
            template
          </a>
          . Karyawan yang belum klaim tiket (mis. panitia) akan ditampilkan terpisah — Anda yang memutuskan diikutkan atau tidak.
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
              <Stat label="Baris di file" value={fmtNumber(preview.stats.total)} />
              <Stat label="Karyawan valid" value={fmtNumber(preview.stats.valid)} tone="green" />
              <Stat label="Belum klaim tiket" value={fmtNumber(preview.stats.noTicket)} />
              <Stat label="Error" value={fmtNumber(preview.stats.invalid)} tone={preview.stats.invalid ? "red" : undefined} />
            </div>
            {preview.perCategory.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {preview.perCategory.map((c) => (
                  <Badge key={c.id} tone="blue">
                    {c.name}: {fmtNumber(c.count)}
                  </Badge>
                ))}
              </div>
            )}
            {preview.noTicketRows.length > 0 && (
              <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3">
                <p className="font-bold text-warn">FYI: {fmtNumber(preview.stats.noTicket)} karyawan belum klaim tiket di event ini</p>
                <p className="mt-0.5 text-slate-700">Kemungkinan panitia — mereka tetap berhak ikut undian bila Anda ikutkan.</p>
                <div className="mt-2 max-h-32 overflow-y-auto rounded-lg bg-white">
                  <table className="w-full text-xs">
                    <tbody>
                      {preview.noTicketRows.map((r) => (
                        <tr key={r.row} className="border-b border-line last:border-0">
                          <td className="whitespace-nowrap px-3 py-1 font-semibold">Baris {r.row}</td>
                          <td className="whitespace-nowrap px-3 py-1 font-mono">{r.nik}</td>
                          <td className="px-3 py-1">{r.name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <label className="mt-2 flex items-start gap-2">
                  <input type="checkbox" className="mt-1" checked={includeNt} onChange={(e) => setIncludeNt(e.target.checked)} />
                  <span>
                    <b>Lanjut, ikutkan mereka</b> ke undian. Tanpa centang, mereka dilewati.
                  </span>
                </label>
              </div>
            )}
            {preview.errors.length > 0 && (
              <div>
                <p className="mb-2 font-semibold text-cimory-red-dark">Baris berikut dilewati:</p>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-line">
                  <table className="w-full text-xs">
                    <tbody>
                      {preview.errors.map((e, i) => (
                        <tr key={i} className="border-b border-line last:border-0">
                          <td className="whitespace-nowrap px-3 py-1.5 font-semibold">Baris {e.row}</td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono">{e.nik || "—"}</td>
                          <td className="px-3 py-1.5">{e.messages.join("; ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.moreErrors > 0 && <p className="mt-1 text-xs text-muted">…dan {fmtNumber(preview.moreErrors)} lainnya.</p>}
              </div>
            )}
            <label className="flex items-start gap-2 rounded-xl border border-line p-3">
              <input type="checkbox" className="mt-1" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              <span>
                <b>Ganti peserta kategori</b> — untuk kategori yang disebut di file, peserta lama yang tidak ada di file dilepas. Tanpa centang, peserta hanya ditambahkan. Kategori
                yang tidak disebut di file tidak berubah.
              </span>
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}

function Mini({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="text-xl font-bold tabular-nums text-cimory-blue">{fmtNumber(value)}</p>
      {hint && <p className="text-[11px] text-warn">{hint}</p>}
    </div>
  );
}

function CategoryModal({ cat, eventId, onClose, onSaved }: { cat: Cat | null; eventId: string; onClose: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState({ name: cat?.name ?? "", is_grand: cat?.is_grand ?? false, sort_order: cat?.sort_order ?? 0 });
  const [prizes, setPrizes] = useState<{ id?: string; name: string; quantity: number; won?: number }[]>(
    cat?.prizes.length ? cat.prizes.map((p) => ({ id: p.id, name: p.name, quantity: p.quantity, won: p.won })) : [{ name: "", quantity: 1 }],
  );
  const setPrize = (i: number, patch: Partial<{ name: string; quantity: number }>) => setPrizes((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const cleanPrizes = () => prizes.filter((p) => p.name.trim()).map((p) => ({ id: p.id, name: p.name.trim(), quantity: Math.max(1, Math.floor(p.quantity) || 1) }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (cat) await api(`/api/admin/undian/categories/${cat.id}`, { method: "PUT", json: { ...f, prizes: cleanPrizes() } });
      else await api("/api/admin/undian/categories", { json: { ...f, prizes: cleanPrizes(), sort_order: undefined, eventId } });
      onSaved(cat ? "Kategori diperbarui." : "Kategori ditambahkan.");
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
      title={cat ? "Ubah kategori undian" : "Kategori undian baru"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={save} disabled={busy || !f.name.trim()}>
            {busy && <Spinner />} Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {err && <Alert tone="red">{err}</Alert>}
        <Field label="Nama kategori" htmlFor="c-name" hint="Contoh: Grandprize, Doorprize CMD, Doorprize OS, Doorprize Koperasi MBS.">
          <Input id="c-name" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1 text-sm font-semibold">Hadiah di kategori ini</p>
          <p className="mb-2 text-xs text-muted">Isi nama hadiah dan berapa unit tersedia. Saat undian, admin memilih hadiah yang diundi; hadiah yang unitnya habis tidak bisa dipilih lagi.</p>
          <div className="space-y-2">
            {prizes.map((p, i) => (
              <div key={p.id ?? `new-${i}`} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Input value={p.name} maxLength={120} placeholder="Nama hadiah, mis. Motor / TV 43 inch / Voucher 500rb" onChange={(e) => setPrize(i, { name: e.target.value })} aria-label={`Nama hadiah ${i + 1}`} />
                </div>
                <div className="w-24 shrink-0">
                <Input
                  type="number"
                  min={Math.max(1, p.won ?? 0)}
                  max={10000}
                  value={p.quantity}
                  onChange={(e) => setPrize(i, { quantity: Number(e.target.value) })}
                  aria-label={`Jumlah unit hadiah ${i + 1}`}
                />
                </div>
                <span className="w-8 text-xs text-muted">unit</span>
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-cimory-red-dark hover:bg-red-50 disabled:opacity-30"
                  onClick={() => setPrizes((ps) => ps.filter((_, j) => j !== i))}
                  disabled={!!p.won}
                  title={p.won ? "Sudah ada pemenang untuk hadiah ini" : "Hapus hadiah"}
                  aria-label="Hapus hadiah"
                >
                  <IconX />
                </button>
              </div>
            ))}
          </div>
          <Button variant="secondary" className="mt-2 !px-3 !py-1.5 text-sm" onClick={() => setPrizes((ps) => [...ps, { name: "", quantity: 1 }])}>
            + Tambah hadiah
          </Button>
        </div>
        {cat && (
          <Field label="Urutan" htmlFor="c-order">
            <Input id="c-order" type="number" min={0} max={999} value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) || 0 })} />
          </Field>
        )}
        <label className="flex items-start gap-3 rounded-xl border border-line p-3">
          <input type="checkbox" className="mt-1 size-4" checked={f.is_grand} onChange={(e) => setF({ ...f, is_grand: e.target.checked })} />
          <span className="text-sm">
            <b>Gaya grandprize</b> — digit NIK berhenti satu per satu dengan jeda lebih panjang (lebih dramatis). Tanpa centang: doorprize, putaran lebih cepat.
          </span>
        </label>
      </div>
    </Modal>
  );
}
