"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ReporterProfile } from "@/lib/bk3n/uauc";
import { photoTooLarge } from "./upload-rules";
import { validatePhone } from "@/lib/employee-shared";
import { IconAlert, IconCamera, IconCheck, IconExternal, IconHazard, IconMapPin, IconPerson, IconX } from "@/components/icons";

type Phase = "before" | "after";
type Done = { points: number; houseName: string | null };

/** Perkecil foto di browser (maks 1600 px, JPEG) agar unggahan ringan & di bawah batas body server. */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // format yang tidak bisa dibaca browser: biarkan server yang menolak dengan pesan jelas
  }
}

type Need = "wajib" | "opsional";

function NeedTag({ need }: { need?: Need }) {
  if (!need) return null;
  return <span className={`or-need ${need === "wajib" ? "or-need-req" : ""}`}>{need}</span>;
}

function Field({ title, need, hint, htmlFor, error, children }: { title: string; need?: Need; hint?: ReactNode; htmlFor?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline gap-2">
        <span className="or-field-title">{title}</span>
        <NeedTag need={need} />
      </label>
      {children}
      {hint && <p className="or-hint">{hint}</p>}
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-[var(--or-red)]">
          <IconAlert size={15} /> {error}
        </p>
      )}
    </div>
  );
}

const textProps = { spellCheck: true, lang: "id", autoCapitalize: "sentences", autoCorrect: "on" } as const;

export function UaucForm({ profile }: { profile: ReporterProfile }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<"UNSAFE_ACTION" | "UNSAFE_CONDITION" | "">("");
  const [desc, setDesc] = useState("");
  const [improvement, setImprovement] = useState<"" | "true" | "false">("");
  const [photos, setPhotos] = useState<Record<Phase, { blob: Blob; url: string } | null>>({ before: null, after: null });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Setelah error tampil (render berikutnya): gulir ke isian salah pertama dan pindahkan fokus ke sana,
  // supaya jelas di HP bahwa laporan belum terkirim.
  const [errorTick, setErrorTick] = useState(0);
  useEffect(() => {
    if (!errorTick) return;
    const form = formRef.current;
    const target = form?.querySelector<HTMLElement>("[aria-invalid='true']") ?? form?.querySelector<HTMLElement>("[role='alert']");
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    if (target.matches("input, textarea, select")) target.focus({ preventScroll: true });
  }, [errorTick]);

  function showErrors(fields: Record<string, string>) {
    setErrors(fields);
    setErrorTick((t) => t + 1);
  }

  /** Cek di browser dulu (aturan sama dengan server), agar salah isi langsung terlihat tanpa menunggu jaringan. */
  function checkLocal(fd: FormData): Record<string, string> {
    const out: Record<string, string> = {};
    if (!profile.businessUnit && !fd.get("businessUnit")) out.businessUnit = "Pilih unit bisnis: CMD atau OS.";
    const phone = validatePhone(String(fd.get("phone") ?? ""));
    if (!phone.ok) out.phone = phone.message;
    if (!fd.get("kind")) out.kind = "Pilih jenis temuan: Unsafe Action atau Unsafe Condition.";
    if (String(fd.get("description") ?? "").trim().length < 20) out.description = "Deskripsi minimal 20 karakter.";
    if (String(fd.get("location") ?? "").trim().length < 3) out.location = "Lokasi minimal 3 karakter.";
    return out;
  }

  // Panel sukses lebih pendek dari form: bawa ke layar, dan segarkan daftar "Laporan saya".
  useEffect(() => {
    if (done) doneRef.current?.scrollIntoView({ block: "center" });
  }, [done]);

  // URL pratinjau dicabut saat foto diganti/dihapus dan saat form dilepas.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => Object.values(photosRef.current).forEach((p) => p && URL.revokeObjectURL(p.url)), []);

  function setPhoto(phase: Phase, blob: Blob | null) {
    const old = photosRef.current[phase];
    if (old) URL.revokeObjectURL(old.url);
    setPhotos((p) => ({ ...p, [phase]: blob ? { blob, url: URL.createObjectURL(blob) } : null }));
  }

  async function pick(phase: Phase, file: File | undefined) {
    if (!file) return;
    const blob = await shrinkPhoto(file);
    if (photoTooLarge(blob)) {
      setErrors((e) => ({ ...e, photos: "Foto terlalu besar atau formatnya tidak terbaca. Pakai JPG/PNG maksimal 9 MB, atau ambil ulang dengan kamera." }));
      return;
    }
    setErrors(({ photos: _drop, ...rest }) => rest);
    setPhoto(phase, blob);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const local = checkLocal(fd);
    setFormError("");
    if (Object.keys(local).length) {
      showErrors(local);
      return;
    }
    fd.delete("before-file");
    fd.delete("after-file");
    for (const phase of ["before", "after"] as const) {
      const p = photos[phase];
      if (p) fd.set(phase, p.blob, `${phase}.jpg`);
    }
    setBusy(true);
    setErrors({});
    setFormError("");
    try {
      const res = await fetch("/api/uauc", { method: "POST", body: fd });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const err = body?.error;
        const fields: Record<string, string> = {};
        for (const f of err?.fields ?? []) fields[f.path] ??= f.message;
        if (err?.code === "PHONE_REQUIRED" || err?.code === "BAD_PHONE") fields.phone = err.message;
        if (err?.code === "BU_REQUIRED") fields.businessUnit = err.message;
        if (["TOO_LARGE", "BAD_IMAGE", "BAD_FORMAT"].includes(err?.code)) fields.photos = err.message;
        showErrors(fields);
        if (!Object.keys(fields).length) setFormError(err?.message ?? "Gagal mengirim laporan. Periksa koneksi lalu coba lagi.");
        return;
      }
      setDone({ points: body.points, houseName: body.house?.name ?? null });
      router.refresh();
    } catch {
      setFormError("Gagal mengirim laporan. Periksa koneksi lalu coba lagi.");
      setErrorTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setDone(null);
    setKind("");
    setDesc("");
    setImprovement("");
    setPhoto("before", null);
    setPhoto("after", null);
  }

  if (done) {
    return (
      <div ref={doneRef} className="px-2 py-6 text-center" role="status">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--or-teal)] text-[var(--or-ivory)]">
          <IconCheck size={28} />
        </span>
        <h3 className="or-cinzel mt-4 text-xl font-bold text-[var(--or-navy)]">Laporan diterima</h3>
        <p className="mx-auto mt-2 max-w-sm text-[0.95rem] text-[var(--or-ink-soft)]">
          {done.points > 0 ? (
            <>
              <strong className="text-[var(--or-navy)]">+{done.points} poin</strong>
              {done.houseName ? <> untuk kamu dan House {done.houseName}.</> : <> untuk kamu.</>} Tambahan poin menyusul bila tim HSE menyatakan laporan valid.
            </>
          ) : (
            <>Poin kirim harian sudah penuh (3 laporan), tetapi laporan ini tetap diterima dan tetap bisa mendapat poin valid dari tim HSE.</>
          )}
        </p>
        <button type="button" onClick={reset} className="or-btn or-btn-ink mt-6">
          Laporkan temuan lain
        </button>
      </div>
    );
  }

  const descLen = desc.trim().length;
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field title="Nama" hint="Diambil otomatis dari akunmu." htmlFor={`${id}-name`}>
          <input id={`${id}-name`} className="or-input" value={profile.name} readOnly />
        </Field>
        <Field title="Unit Bisnis" need={profile.businessUnit ? undefined : "wajib"} hint="CMD atau OS, sesuai data karyawan." htmlFor={`${id}-bu`} error={errors.businessUnit}>
          {profile.businessUnit ? (
            <input id={`${id}-bu`} className="or-input" value={profile.businessUnit} readOnly />
          ) : (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Unit bisnis">
              {(["CMD", "OS"] as const).map((bu) => (
                <label key={bu} className="or-choice justify-center font-bold">
                  <input type="radio" name="businessUnit" value={bu} required aria-invalid={!!errors.businessUnit} />
                  {bu}
                </label>
              ))}
            </div>
          )}
        </Field>
      </div>

      <Field title="Departemen" hint="Departemen dan House-mu.">
        <div className="flex items-center gap-3 rounded-[10px] border border-dashed border-[#c9ad7f] bg-white/35 px-3 py-2">
          {profile.house && (
            // eslint-disable-next-line @next/next/no-img-element -- aset statis kecil, tidak perlu optimizer
            <img src={profile.house.crest} alt="" width={44} height={52} className="h-[52px] w-11 object-contain drop-shadow" />
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold text-[var(--or-ink)]">{profile.dept || "—"}</p>
            <p className="text-sm text-[var(--or-brown)]">{profile.house ? `House ${profile.house.name}` : "House belum ditentukan panitia"}</p>
          </div>
        </div>
      </Field>

      <Field title="No. WhatsApp" need="wajib" hint="Untuk konfirmasi tindak lanjut dari tim HSE. Cukup diisi sekali." htmlFor={`${id}-phone`} error={errors.phone}>
        <input
          id={`${id}-phone`}
          name="phone"
          className="or-input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="08xxxxxxxxxx"
          defaultValue={profile.phone ?? ""}
          required
          aria-invalid={!!errors.phone}
        />
      </Field>

      <fieldset className="space-y-1.5">
        <legend className="mb-1.5">
          <span className="flex items-baseline gap-2">
            <span className="or-field-title">Jenis Temuan</span>
            <NeedTag need="wajib" />
          </span>
        </legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {(
            [
              ["UNSAFE_ACTION", "Unsafe Action", "Perilaku tidak aman, mis. tidak memakai APD.", IconPerson],
              ["UNSAFE_CONDITION", "Unsafe Condition", "Kondisi tidak aman, mis. lantai licin, kabel terkelupas.", IconHazard],
            ] as const
          ).map(([value, label, hint, Icon]) => (
            <label key={value} className="or-choice">
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} required aria-invalid={!!errors.kind} />
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-[var(--or-navy)] text-[var(--or-yellow)]">
                <Icon size={19} />
              </span>
              <span>
                <span className="block font-bold text-[var(--or-navy)]">{label}</span>
                <span className="or-hint block">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.kind && (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-[var(--or-red)]">
            <IconAlert size={15} /> {errors.kind}
          </p>
        )}
      </fieldset>

      <Field
        title="Deskripsi Temuan"
        need="wajib"
        htmlFor={`${id}-desc`}
        error={errors.description}
        hint={
          <span className="flex justify-between gap-3">
            <span>Ceritakan apa yang kamu lihat: apa, kapan, dan mengapa berbahaya. Fokus pada kondisi atau perilaku, bukan nama orang.</span>
            <span className={`shrink-0 tabular-nums ${descLen > 0 && descLen < 20 ? "font-bold text-[var(--or-red)]" : ""}`}>{descLen}/1000</span>
          </span>
        }
      >
        <textarea
          id={`${id}-desc`}
          name="description"
          className="or-input min-h-28 resize-y"
          maxLength={1000}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          required
          aria-invalid={!!errors.description}
          {...textProps}
        />
      </Field>

      <Field title="Lokasi Temuan" need="wajib" hint="Sebutkan area sejelas mungkin, mis. Warehouse FG lorong 3 dekat dock 2." htmlFor={`${id}-loc`} error={errors.location}>
        <div className="relative">
          <IconMapPin size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--or-brown)]" />
          <input id={`${id}-loc`} name="location" className="or-input or-input-icon" maxLength={200} required aria-invalid={!!errors.location} {...textProps} />
        </div>
      </Field>

      <Field
        title="Usulan Pengendalian"
        need="opsional"
        hint="Menurutmu, pengendalian apa yang bisa dilakukan untuk menangani temuan ini?"
        htmlFor={`${id}-ctrl`}
        error={errors.controlSuggestion}
      >
        <textarea id={`${id}-ctrl`} name="controlSuggestion" className="or-input min-h-20 resize-y" maxLength={1000} {...textProps} />
      </Field>

      <div className="flex gap-3 rounded-xl border border-[var(--or-brown)]/35 bg-[#f0dcb6] px-4 py-3 text-sm text-[var(--or-ink)]">
        <IconHazard size={20} className="mt-0.5 text-[var(--or-brown)]" />
        <p>Jangan memasuki area terlarang atau mendekati mesin berjalan demi foto. Fokus pada kondisi/perilaku, bukan nama orang.</p>
      </div>

      <div className="space-y-1.5">
        <p className="flex items-baseline gap-2">
          <span className="or-field-title">Dokumentasi</span>
          <NeedTag need="opsional" />
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(["before", "after"] as const).map((phase) => {
            const p = photos[phase];
            const label = phase === "before" ? "Before" : "After";
            return (
              <div key={phase} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-dashed border-[#b8976a] bg-[var(--or-paper)]">
                {p ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau blob lokal */}
                    <img src={p.url} alt={`Foto ${label}`} className="size-full object-cover" />
                    <span className="or-badge absolute left-2 top-2 bg-[var(--or-navy)] text-[var(--or-ivory)]">{label}</span>
                    <button
                      type="button"
                      onClick={() => setPhoto(phase, null)}
                      className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-[var(--or-navy)]/85 text-[var(--or-ivory)] hover:bg-[var(--or-navy)]"
                      aria-label={`Hapus foto ${label}`}
                    >
                      <IconX size={16} />
                    </button>
                  </>
                ) : (
                  <label className="flex size-full cursor-pointer flex-col items-center justify-center gap-1.5 text-[var(--or-brown)] transition-colors hover:bg-white/50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-[var(--or-teal)]/40">
                    <IconCamera size={26} />
                    <span className="or-cinzel text-sm font-bold text-[var(--or-navy)]">{label}</span>
                    <span className="text-xs">Ketuk untuk memilih foto</span>
                    <input type="file" name={`${phase}-file`} accept="image/jpeg,image/png,image/webp,image/*" className="sr-only" onChange={(e) => pick(phase, e.target.files?.[0])} />
                  </label>
                )}
              </div>
            );
          })}
        </div>
        <p className="or-hint">Foto Before dan After (jika ada), masing-masing 1 foto.</p>
        {errors.photos && (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-[var(--or-red)]">
            <IconAlert size={15} /> {errors.photos}
          </p>
        )}
      </div>

      <fieldset className="space-y-1.5">
        <legend className="mb-1.5">
          <span className="flex items-baseline gap-2">
            <span className="or-field-title">Apakah usulanmu termasuk improvement?</span>
            <NeedTag need="opsional" />
          </span>
        </legend>
        <div className="grid max-w-xs grid-cols-2 gap-2">
          {(
            [
              ["true", "Ya"],
              ["false", "Tidak"],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className="or-choice justify-center font-bold text-[var(--or-navy)]">
              <input type="radio" name="isImprovement" value={v} checked={improvement === v} onChange={() => setImprovement(v)} />
              {label}
            </label>
          ))}
        </div>
        <p className="or-hint">
          Jika Ya, daftarkan juga di{" "}
          <a
            href="https://sumbangsarancimory.web.id"
            target="_blank"
            rel="noopener"
            className={`inline-flex items-center gap-1 font-bold underline decoration-[var(--or-gold)] decoration-2 underline-offset-3 ${improvement === "true" ? "text-[var(--or-teal)]" : "text-[var(--or-navy)]"}`}
          >
            Sumbang Saran <IconExternal size={13} />
          </a>
          .
        </p>
      </fieldset>

      {formError && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-[var(--or-red)]/10 px-4 py-3 text-sm font-semibold text-[var(--or-red)]">
          <IconAlert size={18} /> {formError}
        </p>
      )}

      {Object.keys(errors).length > 0 && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-[var(--or-red)]/10 px-4 py-3 text-sm font-semibold text-[var(--or-red)]">
          <IconAlert size={18} />
          {Object.keys(errors).length === 1 ? "1 isian perlu diperbaiki" : `${Object.keys(errors).length} isian perlu diperbaiki`}, lihat tanda merah di atas. Laporan belum terkirim.
        </p>
      )}

      <button type="submit" disabled={busy} className="or-btn or-btn-primary w-full text-base sm:w-auto">
        {busy ? "Mengirim…" : "Kirim laporan"}
      </button>
    </form>
  );
}
