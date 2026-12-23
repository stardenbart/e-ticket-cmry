"use client";

import { useState } from "react";
import type JSZip from "jszip";
import { api, ClientApiError } from "@/lib/client-api";
import { fmtNumber } from "@/lib/format";
import { photoKey, PHOTO_EXT } from "@/lib/bk3n/uauc-import-shared";
import { shrinkPhoto } from "@/components/bk3n/upload-rules";
import { Alert, Button, Field } from "@/components/ui";
import { Modal } from "./kit";

type PreviewRow = { row: number; reportedAt: string; name: string; kind: string; before: string | null; after: string | null };
type Preview = { token: string; filename: string; rows: PreviewRow[]; errors: { row: number; messages: string[] }[]; errorCount: number };
type Done = { created: number; skipped: number; photos: number; photoErrors: string[] };

/**
 * Impor data UAUC lama: Excel/CSV (kolom form + tanggal, status, nama file foto) dan ZIP berisi foto.
 * ZIP dibuka di browser; tiap foto dikecilkan lalu diunggah satu per satu (server mengonversi ke webp),
 * jadi ZIP besar tidak terkena batas ukuran request.
 */
export function UaucImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [excel, setExcel] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [photos, setPhotos] = useState<Map<string, JSZip.JSZipObject> | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [dupNames, setDupNames] = useState<string[]>([]);

  const needed = preview ? preview.rows.flatMap((r) => [r.before, r.after].filter((x): x is string => !!x)) : [];
  const missing = photos ? [...new Set(needed.filter((n) => !photos.has(n)))] : [...new Set(needed)];

  async function check() {
    if (!excel) return;
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", excel);
      const p = await api<Preview>("/api/admin/uauc/import", { method: "POST", body: fd });
      let map: Map<string, JSZip.JSZipObject> | null = null;
      if (zipFile) {
        const { default: Zip } = await import("jszip");
        const zip = await Zip.loadAsync(zipFile).catch(() => {
          throw new Error("File ZIP tidak bisa dibuka.");
        });
        map = new Map();
        const dups = new Set<string>();
        zip.forEach((path, entry) => {
          const key = photoKey(path);
          if (entry.dir || !key || !PHOTO_EXT.test(key) || path.startsWith("__MACOSX/")) return;
          if (map!.has(key)) dups.add(key);
          map!.set(key, entry);
        });
        setDupNames([...dups]);
      }
      setPreview(p);
      setPhotos(map);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal membaca file.");
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (!preview) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ created: { row: number; id: string }[]; existing: { row: number; id: string; has: string[] }[]; skipped: number }>("/api/admin/uauc/import", {
        json: { token: preview.token },
      });
      const byRow = new Map(preview.rows.map((r) => [r.row, r]));
      // Baris yang sudah ada dari impor sebelumnya ikut diunggah fotonya (server tidak menimpa foto yang sudah ada).
      const jobs = [...res.created.map((c) => ({ ...c, has: [] as string[] })), ...res.existing].flatMap(({ row, id, has }) => {
        const r = byRow.get(row)!;
        return (["before", "after"] as const).flatMap((phase) => {
          const entry = r[phase] && !has.includes(phase) ? photos?.get(r[phase]!) : undefined;
          return entry ? [{ id, phase, entry, row }] : [];
        });
      });
      const photoErrors: string[] = [];
      let uploaded = 0;
      setProgress({ done: 0, total: jobs.length });
      for (const [i, j] of jobs.entries()) {
        try {
          const blob = await shrinkPhoto(await j.entry.async("blob"));
          const fd = new FormData();
          fd.append("reportId", j.id);
          fd.append("phase", j.phase);
          fd.append("file", blob, j.entry.name.split("/").pop());
          const { attached } = await api<{ attached: boolean }>("/api/admin/uauc/import/photo", { method: "POST", body: fd });
          if (attached) uploaded++;
        } catch (e) {
          photoErrors.push(`Baris ${j.row} (${j.phase}): ${e instanceof ClientApiError ? e.message : "gagal diunggah"}`);
        }
        setProgress({ done: i + 1, total: jobs.length });
      }
      setDone({ created: res.created.length, skipped: res.skipped, photos: uploaded, photoErrors });
      onDone(`${fmtNumber(res.created.length)} laporan diimpor, ${fmtNumber(uploaded)} foto dilampirkan.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Impor gagal.");
    } finally {
      setBusy(false);
    }
  }

  const reset = () => {
    setPreview(null);
    setPhotos(null);
    setDone(null);
    setProgress(null);
  };

  return (
    <Modal
      open
      wide
      onClose={busy ? () => {} : onClose}
      title="Impor data UAUC"
      footer={
        done ? (
          <Button onClick={onClose}>Selesai</Button>
        ) : preview ? (
          <>
            <Button variant="secondary" onClick={reset} disabled={busy}>
              Ganti file
            </Button>
            <Button onClick={run} disabled={busy || !preview.rows.length}>
              {busy ? "Mengimpor…" : `Impor ${fmtNumber(preview.rows.length)} laporan`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Batal
            </Button>
            <Button onClick={check} disabled={busy || !excel}>
              {busy ? "Memeriksa…" : "Periksa file"}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="space-y-3 text-sm">
          <Alert tone="green" title="Impor selesai">
            {fmtNumber(done.created)} laporan baru, {fmtNumber(done.photos)} foto dilampirkan (webp).
            {done.skipped > 0 && ` ${fmtNumber(done.skipped)} baris dilewati karena laporannya sudah ada.`}
          </Alert>
          {done.photoErrors.length > 0 && (
            <Alert tone="amber" title={`${done.photoErrors.length} foto gagal`}>
              <ul className="max-h-40 list-disc overflow-y-auto pl-5">
                {done.photoErrors.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      ) : preview ? (
        <div className="space-y-3 text-sm">
          <ul className="grid grid-cols-3 gap-2 text-center">
            <li className="rounded-lg bg-green-50 p-3">
              <p className="text-2xl font-bold text-green-700">{fmtNumber(preview.rows.length)}</p>
              <p className="text-xs text-muted">baris siap diimpor</p>
            </li>
            <li className="rounded-lg bg-red-50 p-3">
              <p className="text-2xl font-bold text-red-700">{fmtNumber(preview.errorCount)}</p>
              <p className="text-xs text-muted">baris bermasalah (dilewati)</p>
            </li>
            <li className="rounded-lg bg-blue-50 p-3">
              <p className="text-2xl font-bold text-cimory-blue">
                {fmtNumber(needed.length - needed.filter((n) => !photos?.has(n)).length)}/{fmtNumber(needed.length)}
              </p>
              <p className="text-xs text-muted">foto ditemukan di ZIP</p>
            </li>
          </ul>
          {preview.errors.length > 0 && (
            <Alert tone="red" title="Baris bermasalah">
              <ul className="max-h-40 list-disc overflow-y-auto pl-5">
                {preview.errors.map((e) => (
                  <li key={e.row}>
                    Baris {e.row}: {e.messages.join(" ")}
                  </li>
                ))}
              </ul>
              {preview.errorCount > preview.errors.length && <p className="mt-1">…dan {fmtNumber(preview.errorCount - preview.errors.length)} lainnya.</p>}
            </Alert>
          )}
          {dupNames.length > 0 && (
            <Alert tone="amber" title={`${dupNames.length} nama foto muncul lebih dari sekali di ZIP`}>
              <p className="[overflow-wrap:anywhere]">{dupNames.slice(0, 20).join(", ")}</p>
              <p className="mt-1 text-xs">Hanya satu yang dipakai. Ganti nama file yang sama di folder berbeda agar foto tidak tertukar.</p>
            </Alert>
          )}
          {missing.length > 0 && (
            <Alert tone="amber" title={`${missing.length} nama foto tidak ada di ${photos ? "ZIP" : "unggahan (belum pilih ZIP)"}`}>
              <p className="[overflow-wrap:anywhere]">
                {missing.slice(0, 20).join(", ")}
                {missing.length > 20 && ` …+${missing.length - 20}`}
              </p>
              <p className="mt-1 text-xs">Laporannya tetap diimpor tanpa foto tersebut.</p>
            </Alert>
          )}
          <p className="text-xs text-muted">Data impor tidak menambah poin House/karyawan dan tidak tampil di feed beranda. Baris yang laporannya sudah ada (waktu, pelapor, deskripsi sama) dilewati.</p>
          {progress && (
            <div>
              <p className="mb-1 text-xs text-muted">
                Mengunggah foto {fmtNumber(progress.done)}/{fmtNumber(progress.total)}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-cimory-blue transition-[width]" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 100}%` }} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <p>
            Gunakan{" "}
            <a className="font-semibold text-cimory-blue hover:underline" href="/api/admin/uauc/import/template">
              template impor
            </a>{" "}
            (kolom sama dengan form, plus tanggal, status, dan nama file foto). File hasil Ekspor Excel juga bisa diimpor.
          </p>
          <Field label="File data (.xlsx / .csv)" htmlFor="imp-excel">
            <input id="imp-excel" type="file" accept=".xlsx,.csv" onChange={(e) => setExcel(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          </Field>
          <Field label="ZIP foto (opsional)" htmlFor="imp-zip" hint="Berisi foto yang namanya tertulis di kolom Foto Before / Foto After. Foto dikonversi ke webp.">
            <input id="imp-zip" type="file" accept=".zip" onChange={(e) => setZipFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          </Field>
        </div>
      )}
      {err && (
        <Alert tone="red" className="mt-3">
          {err}
        </Alert>
      )}
    </Modal>
  );
}
