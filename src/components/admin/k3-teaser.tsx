"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { releasesImmediately, startsAfterRelease } from "@/lib/k3/admin";
import { fmtDateTime, utcToZonedLocal, zonedLocalToUtc } from "@/lib/format";
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Spinner } from "@/components/ui";
import { useToast } from "./kit";

type Teaser = { teaserEnabled: boolean; homeTheme: "MOONIVERSE" | "BK3N"; startAt: string | null; releaseAt: string | null; phase: "off" | "countdown" | "released" };

const TZ = "Asia/Jakarta";
const toLocal = (iso: string | null) => (iso ? utcToZonedLocal(iso, TZ) : "");
// Input datetime-local dibaca sebagai WIB (+07:00), dikirim sebagai ISO dengan offset.
const toIso = (local: string) => (local ? zonedLocalToUtc(local, TZ).toISOString() : null);

export function K3Teaser() {
  const [cur, setCur] = useState<Teaser | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [start, setStart] = useState("");
  const [release, setRelease] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const { toast, toastNode } = useToast();

  const apply = (t: Teaser) => {
    setCur(t);
    setEnabled(t.teaserEnabled);
    setStart(toLocal(t.startAt));
    setRelease(toLocal(t.releaseAt));
  };
  const load = useCallback(() => {
    setLoadFailed(false);
    setErr(null);
    api<Teaser>("/api/admin/k3-teaser")
      .then(apply)
      .catch((e) => {
        setErr(e.message);
        setLoadFailed(true);
      });
  }, []);
  useEffect(load, [load]);

  const startIso = toIso(start);
  const releaseIso = toIso(release);
  const badRange = startsAfterRelease(startIso, releaseIso);
  // Re-evaluated on every render (typing, ticking toggles); good enough for a warning.
  const pastRelease = releasesImmediately(enabled, releaseIso, Date.now());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (
      releasesImmediately(enabled, toIso(release), Date.now()) &&
      !window.confirm("Waktu rilis sudah lewat. Simpan sekarang = gerbang login langsung tampil di \"/\" untuk semua orang dan semua halaman terbuka. Lanjutkan?")
    )
      return;
    setBusy(true);
    setErr(null);
    try {
      apply(await api<Teaser>("/api/admin/k3-teaser", { method: "PUT", json: { teaserEnabled: enabled, startAt: startIso, releaseAt: releaseIso } }));
      toast({ tone: "ok", text: "Pengaturan Bulan K3 disimpan." });
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {toastNode}
      <PageTitle
        title="Bulan K3"
        subtitle="Cukup diatur sekali. Sebelum Mulai teaser hanya beranda Mooniverse yang terbuka; setelah itu situs publik terkunci ke layar hitung mundur, lalu terbuka sendiri pada waktu rilis dan tetap Bulan K3. Admin dan scanner tidak terpengaruh."
      />
      <Card className="p-5">
        {err && (
          <Alert tone="red" className="mb-3">
            {err}
          </Alert>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="font-semibold">Status:</span>
          {!cur ? (
            loadFailed ? (
              <>
                <Badge tone="red">Gagal memuat</Badge>
                <Button type="button" variant="secondary" onClick={load}>
                  Coba lagi
                </Button>
              </>
            ) : (
              <Spinner />
            )
          ) : cur.phase === "off" ? (
            <Badge tone={cur.teaserEnabled ? "green" : "amber"}>
              {cur.teaserEnabled && cur.startAt ? `Terjadwal — hitung mundur mulai ${fmtDateTime(cur.startAt)}` : "Teaser mati"} · beranda {cur.homeTheme === "BK3N" ? "Bulan K3" : "Mooniverse"}
            </Badge>
          ) : cur.phase === "countdown" ? (
            <Badge tone="green">{cur.releaseAt ? `Hitung mundur — rilis ${fmtDateTime(cur.releaseAt)}` : "Hitung mundur — tanpa tanggal (Segera)"}</Badge>
          ) : (
            <Badge tone="red">Sudah rilis sejak {fmtDateTime(cur.releaseAt!)}</Badge>
          )}
        </div>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
            <input type="checkbox" checked={enabled} onChange={(x) => setEnabled(x.target.checked)} className="size-4" />
            Mode teaser K3
          </label>
          <Field label="Mulai teaser (WIB)" htmlFor="k3-start">
            <Input id="k3-start" type="datetime-local" value={start} onChange={(x) => setStart(x.target.value)} className="w-60" />
          </Field>
          <Field label="Waktu rilis (WIB)" htmlFor="k3-release">
            <Input id="k3-release" type="datetime-local" value={release} onChange={(x) => setRelease(x.target.value)} className="w-60" />
          </Field>
          <Button type="submit" disabled={busy || !cur || badRange}>
            {busy && <Spinner />} Simpan
          </Button>
        </form>
        {badRange && (
          <Alert tone="red" className="mt-3">
            Mulai teaser harus sebelum waktu rilis.
          </Alert>
        )}
        {pastRelease && (
          <Alert tone="amber" className="mt-3">
            Waktu rilis sudah lewat. Bila disimpan, gerbang login langsung tampil di &ldquo;/&rdquo; untuk semua orang dan semua halaman yang terkunci terbuka.
          </Alert>
        )}
        <p className="mt-3 text-xs text-muted">Kosongkan Mulai teaser agar hitung mundur langsung tampil saat disimpan. Kosongkan waktu rilis untuk menampilkan &ldquo;Segera&rdquo; tanpa angka hitung mundur.</p>
      </Card>
    </div>
  );
}
