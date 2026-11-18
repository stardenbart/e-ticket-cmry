"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ClientApiError } from "@/lib/client-api";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { Alert, Button, Card, Field, Input, PageTitle, Select, Spinner, Textarea } from "@/components/ui";
import { Modal, Td, Th, TicketStatusChip, useToast } from "./kit";
import type { EventPayload } from "./event-types";
import { SHIRT_SIZES } from "@/lib/employee-shared";

type Row = {
  id: string;
  holder_name: string;
  email: string;
  phone: string | null;
  user_id: string | null;
  upgraded_at?: string | null;
  category_id: string;
  category_name: string;
  status: string;
  version: number;
  id_type: string;
  id_last4: string | null;
  nik: string | null;
  dept: string | null;
  shirt_size: string | null;
  email_status: string;
  issued_at: string;
  checked_in_at: string | null;
  checked_in_gate: string | null;
};

type Action = { kind: "reissue" | "cancel" | "identity"; row: Row } | null;

export function Participants({ id }: { id: string }) {
  const [ev, setEv] = useState<EventPayload | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [action, setAction] = useState<Action>(null);
  const [manual, setManual] = useState(false);
  const [autoIssue, setAutoIssue] = useState(false);
  const [editRow, setEditRow] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { toast, toastNode } = useToast();
  const pageSize = 50;

  useEffect(() => {
    api<EventPayload>(`/api/admin/events/${id}`).then(setEv).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams({ q: qDebounced, status, category, page: String(page) });
  const qs = params.toString();
  const load = useCallback(async () => {
    try {
      const r = await api<{ rows: Row[]; total: number }>(`/api/admin/events/${id}/peserta?${qs}`);
      setRows(r.rows);
      setTotal(r.total);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id, qs]);
  useEffect(() => {
    load();
  }, [load]);

  async function resend(r: Row) {
    try {
      await api(`/api/admin/tickets/${r.id}`, { json: { action: "resend" } });
      toast({ tone: "ok", text: `Email tiket ${r.holder_name} diantrekan ulang.` });
    } catch (e) {
      toast({ tone: "err", text: (e as Error).message });
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const csvParams = new URLSearchParams({ q: qDebounced, status, category }).toString();

  return (
    <div>
      <Link href={`/admin/events/${id}`} className="text-sm font-semibold text-cimory-blue hover:underline">
        ← Kembali ke event
      </Link>
      <PageTitle
        title="Peserta"
        subtitle={ev ? ev.event.name : "…"}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setManual(true)} disabled={!ev}>
              + Terbitkan tiket manual
            </Button>
            <Button variant="secondary" onClick={() => setAutoIssue(true)} disabled={!ev}>
              Terbitkan tiket otomatis
            </Button>
            <a href={`/api/admin/events/${id}/peserta.csv?${csvParams}`} className="rounded-xl bg-cimory-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-cimory-blue-dark">
              Export CSV
            </a>
          </div>
        }
      />
      <p className="-mt-3 mb-4 text-xs text-muted">Akses dan export data peserta dicatat di audit log.</p>
      {err && <Alert tone="red" className="mb-4">{err}</Alert>}
      <div className="mb-4 flex flex-wrap gap-3">
        <Input
          placeholder="Cari nama, email, atau ID tiket…"
          className="max-w-sm"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label="Cari peserta"
        />
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="max-w-48" aria-label="Status">
          <option value="">Semua status</option>
          <option value="aktif">Aktif</option>
          <option value="checkin">Sudah check-in</option>
          <option value="batal">Batal / dicabut</option>
        </Select>
        <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="max-w-56" aria-label="Kategori">
          <option value="">Semua kategori</option>
          {ev?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <span className="self-center text-sm text-muted">{fmtNumber(total)} tiket</span>
      </div>

      {rows === null ? (
        <div className="skeleton h-72" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr>
                <Th>Pemegang</Th>
                <Th>Kategori</Th>
                <Th>Status</Th>
                <Th>NIK · Dept · Baju</Th>
                <Th>Diterbitkan</Th>
                <Th>Check-in</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <Td className="text-muted">Tidak ada peserta yang cocok.</Td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <Td>
                    <p className="font-semibold">{r.holder_name}</p>
                    <p className="text-xs text-muted">{r.email ?? <span className="font-semibold text-warn">Belum daftar akun — tiket tertaut otomatis saat mendaftar</span>}</p>
                    {r.phone && <p className="text-xs text-muted">{r.phone}</p>}
                    <p className="font-mono text-[11px] text-muted">{r.id}</p>
                  </Td>
                  <Td>{r.category_name}</Td>
                  <Td>
                    <TicketStatusChip status={r.status} />
                    {r.email_status === "FAILED" && <p className="mt-1 text-xs font-semibold text-cimory-red-dark">Email gagal</p>}
                    {r.version > 1 && <p className="mt-1 text-xs text-muted">QR v{r.version}</p>}
                    {r.upgraded_at && <p className="mt-1 text-xs font-semibold text-ok">⬆ Diupgrade</p>}
                  </Td>
                  <Td>
                    <p className="font-mono">{r.nik ?? "—"}</p>
                    <p className="text-xs text-muted">
                      {r.dept || "—"} · Baju {r.shirt_size ?? "—"}
                    </p>
                  </Td>
                  <Td className="whitespace-nowrap">{fmtDateTime(r.issued_at)}</Td>
                  <Td className="whitespace-nowrap">{r.checked_in_at ? `${fmtDateTime(r.checked_in_at)} · ${r.checked_in_gate ?? ""}` : "—"}</Td>
                  <Td className="text-right">
                    <div className="flex flex-col items-end gap-1 text-sm font-semibold">
                      {r.status === "ACTIVE" && (
                        <>
                          {r.user_id && (
                            <button className="text-cimory-blue hover:underline" onClick={() => resend(r)}>
                              Kirim ulang email
                            </button>
                          )}
                          <button className="text-cimory-blue hover:underline" onClick={() => setAction({ kind: "reissue", row: r })}>
                            Reissue QR
                          </button>
                          <button className="text-cimory-red-dark hover:underline" onClick={() => setAction({ kind: "cancel", row: r })}>
                            Batalkan
                          </button>
                        </>
                      )}
                      {(r.status === "ACTIVE" || r.status === "CHECKED_IN") && ev && (
                        <button className="text-cimory-blue hover:underline" onClick={() => setEditRow(r)}>
                          Ubah kategori / baju
                        </button>
                      )}
                      {r.user_id && (
                        <button className="text-cimory-blue hover:underline" onClick={() => setAction({ kind: "identity", row: r })}>
                          Koreksi NIK
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <Button variant="secondary" className="py-2" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Sebelumnya
          </Button>
          <span>
            Halaman {page} / {pages}
          </span>
          <Button variant="secondary" className="py-2" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Berikutnya →
          </Button>
        </div>
      )}
      {action && (
        <ActionModal
          action={action}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {editRow && ev && (
        <EditTicketModal
          row={editRow}
          categories={ev.categories}
          onClose={() => setEditRow(null)}
          onDone={(msg) => {
            setEditRow(null);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {autoIssue && (
        <AutoIssueModal
          eventId={id}
          onClose={() => setAutoIssue(false)}
          onDone={(msg) => {
            setAutoIssue(false);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {manual && ev && (
        <ManualTicketModal
          eventId={id}
          categories={ev.categories}
          onClose={() => setManual(false)}
          onDone={(msg) => {
            setManual(false);
            toast({ tone: "ok", text: msg });
            load();
          }}
        />
      )}
      {toastNode}
    </div>
  );
}

type ManualTarget = {
  /** null = karyawan belum mendaftar akun — tiket tetap bisa diterbitkan, tertaut & email QR terkirim otomatis saat ia daftar. */
  user: { id: string; email: string; full_name: string; phone: string | null; nik: string | null; email_verified: boolean; disabled: boolean } | null;
  employee: { ident: string; nik: string | null; nik_ktp: string | null; name: string; dept: string; category: string } | null;
  ticket: { id: string; status: string; category: string } | null;
};

/** Terbitkan tiket untuk peserta tertentu walau klaim sudah ditutup: admin mengisi ukuran baju & data pendukung. */
function ManualTicketModal({
  eventId,
  categories,
  onClose,
  onDone,
}: {
  eventId: string;
  categories: EventPayload["categories"];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [lookup, setLookup] = useState("");
  const [target, setTarget] = useState<ManualTarget | null>(null);
  const [f, setF] = useState({ categoryId: categories[0]?.id ?? "", shirtSize: "", phone: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function find() {
    setBusy(true);
    setErr(null);
    setTarget(null);
    try {
      const t = await api<ManualTarget>(`/api/admin/events/${eventId}/tickets?lookup=${encodeURIComponent(lookup.trim())}`);
      setTarget(t);
      setF((p) => ({ ...p, phone: t.user?.phone ?? "" }));
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal mencari akun.");
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    if (!target) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ message: string }>(`/api/admin/events/${eventId}/tickets`, {
        json: target.user ? { userId: target.user.id, ...f } : { ident: target.employee!.ident, ...f },
      });
      onDone(r.message);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menerbitkan tiket.");
      setBusy(false);
    }
  }

  const cat = categories.find((c) => c.id === f.categoryId);
  const allowed = cat?.allowed_employee_categories ?? [];
  const restricted = !!target?.employee && allowed.length > 0 && !allowed.includes(target.employee.category);
  const blocked = !target || !target.employee || !!target.ticket || !!target.user?.disabled;
  const ready = !blocked && !!f.categoryId && !!f.shirtSize && f.reason.trim().length >= 5;

  return (
    <Modal
      open
      onClose={onClose}
      title="Terbitkan tiket manual"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button disabled={busy || !ready} onClick={issue}>
            {busy && <Spinner />} Terbitkan tiket
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <Alert tone="blue">
          Untuk peserta yang tetap perlu tiket walau klaim sudah ditutup. Jadwal &amp; antrean dilewati; bila kuota penuh, kuota kategori dinaikkan otomatis. Tiket, QR &amp; email
          dibuat sama seperti klaim biasa dan tercatat di audit log.
        </Alert>
        {err && <Alert tone="red">{err}</Alert>}
        <Field label="Cari peserta" htmlFor="m-lookup" hint="Email / NIK karyawan / NIK KTP akun peserta — atau NIK karyawan / NIK KTP bila belum punya akun.">
          <div className="flex gap-2">
            <Input
              id="m-lookup"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && lookup.trim()) find();
              }}
              autoComplete="off"
              className="font-mono"
            />
            <Button variant="secondary" onClick={find} disabled={busy || !lookup.trim()}>
              Cari
            </Button>
          </div>
        </Field>
        {target && (
          <div className="rounded-xl border border-line bg-slate-50 p-3">
            <p className="font-bold">{target.employee?.name ?? target.user?.full_name}</p>
            {target.user ? (
              <p className="text-muted">
                {target.user.email}
                {!target.user.email_verified && " (email belum diverifikasi)"}
              </p>
            ) : (
              <p className="text-muted">Belum punya akun — QR dikirim otomatis saat karyawan ini mendaftar.</p>
            )}
            {target.employee ? (
              <p className="mt-1">
                <span className="font-mono">{target.employee.nik ?? target.employee.nik_ktp}</span> · {target.employee.dept || "—"} · <b>{target.employee.category}</b>
              </p>
            ) : (
              <p className="mt-1 font-semibold text-cimory-red-dark">Akun belum tertaut ke data karyawan — tautkan NIK-nya dulu di Akun Peserta.</p>
            )}
            {target.ticket && <p className="mt-1 font-semibold text-cimory-red-dark">Sudah memegang tiket di event ini ({target.ticket.category}).</p>}
            {target.user?.disabled && <p className="mt-1 font-semibold text-cimory-red-dark">Akun ini dinonaktifkan.</p>}
          </div>
        )}
        {target && !blocked && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kategori tiket" htmlFor="m-cat">
                <Select id="m-cat" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({fmtNumber(c.claimed)}/{fmtNumber(c.quota)})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Ukuran baju" htmlFor="m-size">
                <Select id="m-size" value={f.shirtSize} onChange={(e) => setF({ ...f, shirtSize: e.target.value })}>
                  <option value="">Pilih ukuran</option>
                  {SHIRT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {restricted && (
              <Alert tone="amber">
                Kategori ini hanya untuk {allowed.join(", ")}, sedangkan peserta ini {target.employee!.category}. Admin tetap bisa menerbitkan tiketnya.
              </Alert>
            )}
            {cat && cat.claimed >= cat.quota && <Alert tone="amber">Kuota kategori ini sudah penuh — kuota akan dinaikkan 1 otomatis.</Alert>}
            <Field label="Nomor HP" htmlFor="m-phone" hint="Opsional. Diperbarui di akun peserta bila diubah.">
              <Input id="m-phone" value={f.phone} inputMode="tel" onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
            <Field label="Alasan / dasar permintaan" htmlFor="m-reason">
              <Textarea id="m-reason" className="min-h-20" maxLength={300} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}

function ActionModal({ action, onClose, onDone }: { action: NonNullable<Action>; onClose: () => void; onDone: (msg: string) => void }) {
  const r = action.row;
  const [reason, setReason] = useState("");
  const [nik, setNik] = useState(r.nik ?? "");
  const [apply, setApply] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      if (action.kind === "identity") {
        const res = await api<{ ticketsUpdated: number; name: string }>(`/api/admin/users/${r.user_id}/identity`, {
          json: { nik, reason, applyToTickets: apply },
        });
        onDone(`NIK dikoreksi (${res.name})${apply ? `, ${res.ticketsUpdated} tiket aktif diperbarui` : ""}.`);
      } else {
        const res = await api<{ message: string }>(`/api/admin/tickets/${r.id}`, { json: { action: action.kind, reason } });
        onDone(res.message);
      }
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal.");
    } finally {
      setBusy(false);
    }
  }

  const title = action.kind === "reissue" ? "Reissue QR tiket" : action.kind === "cancel" ? "Batalkan tiket" : "Koreksi NIK pemegang";
  const valid = reason.trim().length >= (action.kind === "reissue" ? 0 : action.kind === "identity" ? 5 : 3);

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button variant={action.kind === "cancel" ? "danger" : "primary"} className={action.kind === "cancel" ? "!py-2.5" : ""} disabled={busy || !valid} onClick={run}>
            {busy && <Spinner />} {action.kind === "reissue" ? "Terbitkan QR baru" : action.kind === "cancel" ? "Batalkan tiket" : "Simpan koreksi"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {err && <Alert tone="red">{err}</Alert>}
        <p>
          <b>{r.holder_name}</b> · {r.category_name} · <span className="font-mono text-xs">{r.id}</span>
        </p>
        {action.kind === "reissue" && (
          <Alert tone="amber">Versi QR naik. QR lama otomatis ditolak di gate setelah manifest scanner tersinkron, dan QR baru dikirim ke email pemegang.</Alert>
        )}
        {action.kind === "cancel" && <Alert tone="red">Tiket dibatalkan, slot kembali ke kuota, dan pemegang diberi tahu lewat email.</Alert>}
        {action.kind === "identity" && (
          <>
            <Alert tone="blue">
              Tautkan akun pemegang ke NIK lain dari Data Karyawan. Nama akun mengikuti data karyawan. Perubahan tercatat di audit log.
            </Alert>
            <Field label="NIK karyawan atau NIK KTP" htmlFor="i-nik" hint="04.xxxx (CMD), A1.xx.xxxx (OS), atau NIK KTP 16 digit.">
              <Input id="i-nik" value={nik} onChange={(e) => setNik(e.target.value.toUpperCase().replace(/\s+/g, ""))} autoComplete="off" className="font-mono" />
            </Field>
            <label className="flex items-start gap-2 rounded-xl border border-line p-3">
              <input type="checkbox" className="mt-1" checked={apply} onChange={(e) => setApply(e.target.checked)} />
              <span>
                <b>Terapkan ke tiket aktif</b> — nama, NIK & dept di tiket yang sudah terbit ikut diperbarui. Tanpa ini, tiket lama tetap memakai data saat klaim.
              </span>
            </label>
          </>
        )}
        <Field label={action.kind === "reissue" ? "Alasan (opsional)" : "Alasan / dasar permintaan"} htmlFor="a-reason">
          <Textarea id="a-reason" className="min-h-20" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

type AutoSummary = {
  people: { category: "CMD" | "OS" | "VIP"; with_account: number; without_account: number }[];
  categories: { id: string; name: string; quota: number; claimed: number; remaining: number; auto_issue: boolean }[];
};
type AutoPlan = {
  total: number;
  allocation: { categoryId: string; name: string; remaining: number; count: number; withAccount: number; byEmployeeCategory: Record<string, number>; sample: string[] }[];
  unassigned: { count: number; sample: string[] };
};

/**
 * Terbitkan tiket otomatis untuk karyawan yang belum memegang tiket — tanpa klaim manual.
 * Admin memilih kategori karyawan & kategori tiket (berurutan); sistem mengisi sisa slot sesuai urutan.
 */
function AutoIssueModal({ eventId, onClose, onDone }: { eventId: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [sum, setSum] = useState<AutoSummary | null>(null);
  const [empCats, setEmpCats] = useState<("CMD" | "OS" | "VIP")[]>(["CMD", "OS", "VIP"]);
  const [order, setOrder] = useState<string[]>([]);
  const [includeNoAccount, setIncludeNoAccount] = useState(true);
  const [plan, setPlan] = useState<AutoPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<AutoSummary>(`/api/admin/events/${eventId}/auto-issue`)
      .then(setSum)
      .catch((e) => setErr((e as Error).message));
  }, [eventId]);
  // Pilihan berubah → pratinjau lama tidak berlaku lagi.
  useEffect(() => setPlan(null), [empCats, order, includeNoAccount]);

  const toggleCat = (id: string) => setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const move = (id: string, d: -1 | 1) =>
    setOrder((o) => {
      const i = o.indexOf(id);
      const j = i + d;
      if (i < 0 || j < 0 || j >= o.length) return o;
      const n = [...o];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const toggleEmp = (c: "CMD" | "OS" | "VIP") => setEmpCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const people = sum?.people.filter((p) => empCats.includes(p.category)) ?? [];
  const target = people.reduce((n, p) => n + p.with_account + (includeNoAccount ? p.without_account : 0), 0);
  const payload = { categoryIds: order, employeeCategories: empCats, includeNoAccount };

  async function preview() {
    setBusy(true);
    setErr(null);
    try {
      setPlan(await api<AutoPlan>(`/api/admin/events/${eventId}/auto-issue`, { json: { ...payload, dryRun: true } }));
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal membuat pratinjau.");
    } finally {
      setBusy(false);
    }
  }
  async function run() {
    if (!plan) return;
    const n = plan.allocation.reduce((s, a) => s + a.count, 0);
    if (!confirm(`Terbitkan ${fmtNumber(n)} tiket sekarang? Tiket langsung aktif dan email QR dikirim ke yang sudah punya akun.`)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ issued: number; unassigned: number; perCategory: { name: string; issued: number; emailed: number }[] }>(`/api/admin/events/${eventId}/auto-issue`, {
        json: { ...payload, dryRun: false },
      });
      const emailed = r.perCategory.reduce((s, c) => s + c.emailed, 0);
      onDone(`${fmtNumber(r.issued)} tiket diterbitkan otomatis (${fmtNumber(emailed)} email dikirim).${r.unassigned ? ` ${fmtNumber(r.unassigned)} karyawan tidak kebagian slot.` : ""}`);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menerbitkan.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Terbitkan tiket otomatis"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          {!plan ? (
            <Button onClick={preview} disabled={busy || !order.length || !empCats.length}>
              {busy && <Spinner />} Lihat pratinjau
            </Button>
          ) : (
            <Button onClick={run} disabled={busy || plan.allocation.every((a) => a.count === 0)}>
              {busy && <Spinner />} Terbitkan {fmtNumber(plan.allocation.reduce((s, a) => s + a.count, 0))} tiket
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <p>
          Karyawan yang <b>belum memegang tiket</b> langsung diberi tiket tanpa perlu klaim. Slot diisi dari kategori tiket yang Anda pilih, sesuai urutan, sampai
          sisa kuotanya habis (kuota tidak dinaikkan). Kategori pilihan Anda bersifat final — termasuk untuk karyawan VIP.
        </p>
        {err && <Alert tone="red">{err}</Alert>}
        {!sum ? (
          <Spinner className="text-cimory-blue" />
        ) : (
          <>
            <div>
              <p className="mb-2 font-semibold">1. Karyawan yang diterbitkan</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(["CMD", "OS", "VIP"] as const).map((c) => {
                  const p = sum.people.find((x) => x.category === c);
                  return (
                    <label key={c} className={`flex items-start gap-2 rounded-xl border p-3 ${empCats.includes(c) ? "border-cimory-blue bg-blue-50" : "border-line"}`}>
                      <input type="checkbox" className="mt-1" checked={empCats.includes(c)} onChange={() => toggleEmp(c)} />
                      <span>
                        <b>{c}</b>
                        <span className="block text-xs text-muted">
                          {fmtNumber((p?.with_account ?? 0) + (p?.without_account ?? 0))} belum bertiket · {fmtNumber(p?.without_account ?? 0)} tanpa akun
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <label className="mt-2 flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={includeNoAccount} onChange={(e) => setIncludeNoAccount(e.target.checked)} />
                <span>
                  Ikutkan karyawan yang <b>belum punya akun</b> — tiketnya tetap aktif (bisa dicari di gate) dan email QR terkirim otomatis saat mereka mendaftar.
                </span>
              </label>
              <p className="mt-1 text-xs text-muted">Sasaran: {fmtNumber(target)} karyawan. Yang sudah punya akun didahulukan, lalu urut nama.</p>
            </div>

            <div>
              <p className="mb-2 font-semibold">2. Kategori tiket (centang &amp; atur urutan pengisian)</p>
              <div className="space-y-2">
                {sum.categories.map((c) => {
                  const idx = order.indexOf(c.id);
                  return (
                    <div key={c.id} className={`flex items-center gap-3 rounded-xl border p-3 ${idx >= 0 ? "border-cimory-blue bg-blue-50" : "border-line"}`}>
                      <input type="checkbox" checked={idx >= 0} onChange={() => toggleCat(c.id)} aria-label={`Pakai kategori ${c.name}`} />
                      <span className="w-6 text-center font-bold text-cimory-blue">{idx >= 0 ? idx + 1 : ""}</span>
                      <span className="flex-1">
                        <b>{c.name}</b>
                        <span className="block text-xs text-muted">
                          Sisa slot {fmtNumber(Math.max(0, c.remaining))} dari {fmtNumber(c.quota)}
                          {c.auto_issue ? " · kategori otomatis VIP" : ""}
                        </span>
                      </span>
                      {idx >= 0 && (
                        <span className="flex gap-1">
                          <Button variant="ghost" className="!px-2 !py-1" disabled={idx === 0} onClick={() => move(c.id, -1)} aria-label="Naikkan urutan">
                            ↑
                          </Button>
                          <Button variant="ghost" className="!px-2 !py-1" disabled={idx === order.length - 1} onClick={() => move(c.id, 1)} aria-label="Turunkan urutan">
                            ↓
                          </Button>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {plan && (
              <div className="rounded-xl border-2 border-cimory-blue/40 bg-slate-50 p-4">
                <p className="mb-2 font-semibold">Pratinjau pembagian ({fmtNumber(plan.total)} karyawan belum bertiket)</p>
                <table className="w-full text-sm">
                  <tbody>
                    {plan.allocation.map((a) => (
                      <tr key={a.categoryId} className="border-b border-line align-top last:border-0">
                        <td className="py-2 pr-3 font-semibold">{a.name}</td>
                        <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                          <b>{fmtNumber(a.count)}</b> tiket
                          <span className="block text-xs text-muted">
                            {Object.entries(a.byEmployeeCategory)
                              .map(([k, v]) => `${k} ${v}`)
                              .join(" · ") || "—"}{" "}
                            · {fmtNumber(a.withAccount)} dapat email
                          </span>
                        </td>
                        <td className="py-2 text-xs text-muted">{a.sample.join(", ")}{a.count > a.sample.length ? " …" : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {plan.unassigned.count > 0 && (
                  <Alert tone="amber" className="mt-3" title={`${fmtNumber(plan.unassigned.count)} karyawan tidak kebagian slot`}>
                    Sisa slot kategori yang dipilih tidak cukup. Contoh: {plan.unassigned.sample.join(", ")}
                    {plan.unassigned.count > plan.unassigned.sample.length ? " …" : ""}. Tambahkan kategori lain atau naikkan kuotanya, lalu buat pratinjau ulang.
                  </Alert>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/** Ubah kategori tiket (mis. VIP Pass → Neon Festival) dan/atau ukuran baju pemegang. QR tidak berubah. */
function EditTicketModal({
  row,
  categories,
  onClose,
  onDone,
}: {
  row: Row;
  categories: { id: string; name: string; quota: number; claimed: number }[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [categoryId, setCategoryId] = useState(row.category_id);
  const [size, setSize] = useState<string>(row.shirt_size ?? "");
  const [notify, setNotify] = useState(!!row.user_id && row.status === "ACTIVE");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const target = categories.find((c) => c.id === categoryId);
  const moving = categoryId !== row.category_id;
  const changed = moving || size !== (row.shirt_size ?? "");

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ message: string }>(`/api/admin/tickets/${row.id}`, {
        json: { action: "update", categoryId: moving ? categoryId : undefined, shirtSize: size === (row.shirt_size ?? "") ? undefined : size || null, notify, reason: reason.trim() },
      });
      onDone(r.message);
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Ubah kategori / ukuran baju"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={save} disabled={busy || !changed || reason.trim().length < 3}>
            {busy && <Spinner />} Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {err && <Alert tone="red">{err}</Alert>}
        <p>
          <b>{row.holder_name}</b> · sekarang <b>{row.category_name}</b> · baju {row.shirt_size ?? "—"}
        </p>
        <Field label="Kategori tiket" htmlFor="et-cat">
          <Select id="et-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — sisa {Math.max(0, c.quota - c.claimed)}/{c.quota}
              </option>
            ))}
          </Select>
        </Field>
        {moving && target && target.claimed >= target.quota && (
          <Alert tone="amber">Kategori {target.name} sudah penuh — kuotanya akan dinaikkan 1 untuk tiket ini.</Alert>
        )}
        {moving && (
          <p className="text-xs text-muted">
            QR tetap sama (tidak perlu kirim QR baru). Slot {row.category_name} dikembalikan ke kuota. Kategori ini dikunci, jadi tidak akan di-upgrade otomatis ke VIP Pass lagi.
          </p>
        )}
        <Field label="Ukuran baju" htmlFor="et-size">
          <Select id="et-size" value={size} onChange={(e) => setSize(e.target.value)}>
            <option value="">— (tanpa baju)</option>
            {SHIRT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Alasan perubahan" htmlFor="et-reason" hint="Dicatat di audit log.">
          <Input id="et-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="mis. Permintaan HR, karyawan tidak lagi VIP" />
        </Field>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={notify} disabled={!row.user_id || row.status !== "ACTIVE"} onChange={(e) => setNotify(e.target.checked)} />
          <span>
            Kirim ulang email tiket dengan kategori/ukuran terbaru
            {!row.user_id && <span className="block text-xs text-muted">Pemegang belum punya akun — email terkirim saat ia mendaftar.</span>}
          </span>
        </label>
      </div>
    </Modal>
  );
}
