"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import { isoWeek, MONTHS_ID, monthsBetween, rangeTitle, type ReportDept, type ReportRow } from "@/lib/bk3n/uauc-report-shared";
import { Alert, Button, Card, Field, Input, PageTitle, Spinner } from "@/components/ui";
import { FollowUpSheet, PeriodSheet, QrPoster, RecapSheet, REPORT_FONT_URL } from "./uauc-report-sheets";

type Data = { from: string; to: string; depts: ReportDept[]; rows: ReportRow[] };

const wibToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const monthName = (d: string) => MONTHS_ID[Number(d.slice(5, 7)) - 1];
const weeks = (a: string, b: string) => (isoWeek(a) === isoWeek(b) ? `W${isoWeek(a)}` : `W${isoWeek(a)} - ${isoWeek(b)}`);

// ---- ekspor: SVG mandiri (font & gambar di-embed sebagai data URI) ----
const assetCache = new Map<string, Promise<string>>();
function dataUrl(url: string) {
  if (!assetCache.has(url))
    assetCache.set(
      url,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`Gagal memuat ${url}`);
          return r;
        })
        .then((b) => b.blob())
        .then((b) => new Promise<string>((res) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result as string);
          fr.readAsDataURL(b);
        }))
        .catch((e) => {
          assetCache.delete(url); // jangan simpan kegagalan: klik berikutnya mencoba lagi
          throw e;
        }),
    );
  return assetCache.get(url)!;
}
async function standalone(svg: SVGSVGElement): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute("class");
  for (const img of clone.querySelectorAll("image")) {
    const href = img.getAttribute("href");
    if (href && !href.startsWith("data:")) img.setAttribute("href", await dataUrl(href));
  }
  const style = clone.querySelector("style");
  if (style?.textContent) style.textContent = style.textContent.replace(REPORT_FONT_URL, await dataUrl(REPORT_FONT_URL));
  return new XMLSerializer().serializeToString(clone);
}
async function toPng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([await standalone(svg)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = svg.viewBox.baseVal.width * scale;
    canvas.height = svg.viewBox.baseVal.height * scale;
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("Gagal membuat PNG.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

type Sheet = { key: string; name: string; node: React.ReactNode; portrait?: boolean };

/** Laporan visual UAUC (gaya rekap HSE): pratinjau, unduh PDF (dialog cetak), unduh PNG per lembar. */
export function UaucReportView() {
  const today = wibToday();
  const [rFrom, setRFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [rTo, setRTo] = useState(today);
  const [pFrom, setPFrom] = useState(addDays(today, -13));
  const [pTo, setPTo] = useState(today);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLDivElement>());

  const valid = rFrom && rTo && pFrom && pTo && rFrom <= rTo && pFrom <= pTo;
  useEffect(() => {
    if (!valid) return;
    const from = rFrom < pFrom ? rFrom : pFrom;
    const to = rTo > pTo ? rTo : pTo;
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      api<Data>(`/api/admin/uauc/report?from=${from}&to=${to}`)
        .then((d) => live && (setData(d), setErr(null)))
        .catch((e) => live && setErr(e.message))
        .finally(() => live && setLoading(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [rFrom, rTo, pFrom, pTo, valid]);

  const sheets = useMemo<Sheet[]>(() => {
    if (!data || !valid) return [];
    const inR = data.rows.filter((r) => r.date >= rFrom && r.date <= rTo);
    const inP = data.rows.filter((r) => r.date >= pFrom && r.date <= pTo);
    const months = monthsBetween(rFrom, rTo);
    const title = rangeTitle(rFrom, rTo);
    const span = monthName(rFrom) === monthName(rTo) && rFrom.slice(0, 7) === rTo.slice(0, 7) ? monthName(rTo) : `${monthName(rFrom)} - ${monthName(rTo)}`;
    const totalLabel = `Total ${span} (${weeks(rFrom, rTo)})`;
    const pShort =
      pFrom.slice(0, 7) === pTo.slice(0, 7)
        ? `${monthName(pTo)} (${weeks(pFrom, pTo).replace(" - ", "-")})`
        : `${pFrom.slice(8)}/${pFrom.slice(5, 7)} - ${pTo.slice(8)}/${pTo.slice(5, 7)} (${weeks(pFrom, pTo).replace(" - ", "-")})`;
    const out: Sheet[] = [];
    chunk(months, 6).forEach((ms, i) =>
      out.push({
        key: `rekap-${i}`,
        name: `rekap-${ms[0]}_${ms[ms.length - 1]}`,
        node: <RecapSheet id={`rk${i}`} depts={data.depts} rows={inR} months={ms} rangeLabel={title} allRows={inR} totalLabel={totalLabel} />,
      }),
    );
    chunk(months, 12).forEach((ms, i) =>
      out.push({ key: `follow-${i}`, name: `follow-up-${ms[0]}_${ms[ms.length - 1]}`, node: <FollowUpSheet id={`fu${i}`} rows={inR} months={ms} rangeLabel={title} /> }),
    );
    out.push({ key: "periode", name: `periode-${pFrom}_${pTo}`, node: <PeriodSheet id="pd" depts={data.depts} rows={inP} rangeLabel={rangeTitle(pFrom, pTo)} shortLabel={pShort} /> });
    return out;
  }, [data, valid, rFrom, rTo, pFrom, pTo]);

  // QR poster menuju form UAUC di domain yang sedang dipakai (staging/produksi otomatis benar).
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const all = useMemo<Sheet[]>(
    () => (origin ? [...sheets, { key: "poster", name: "poster-qr-uauc", portrait: true, node: <QrPoster id="qp" url={`${origin}/uauc`} /> }] : sheets),
    [sheets, origin],
  );

  const svgOf = (key: string) => refs.current.get(key)?.querySelector("svg") ?? null;

  async function png(s: Sheet) {
    const svg = svgOf(s.key);
    if (!svg) return;
    setBusy(s.key);
    try {
      download(await toPng(svg), `uauc-${s.name}.png`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function allPng() {
    for (const s of all) await png(s);
  }
  async function pdf() {
    // Buka jendela dulu (masih dalam klik, tidak diblokir), lalu isi setelah aset di-embed.
    const w = window.open("", "_blank");
    if (!w) return setErr("Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini.");
    setBusy("pdf");
    try {
      const svgs = await Promise.all(
        all.map(async (s) => {
          const svg = svgOf(s.key);
          return svg ? `<div class="${s.portrait ? "p" : "l"}">${await standalone(svg)}</div>` : "";
        }),
      );
      // Halaman bernama: lembar laporan A4 mendatar, poster QR A4 tegak.
      w.document.write(
        `<!doctype html><html><head><title>Laporan UAUC ${rFrom} s/d ${rTo}</title><style>@page{size:297mm 210mm;margin:0}@page tegak{size:210mm 297mm;margin:0}html,body{margin:0;background:#fff}.l,.p{break-after:page}.p{page:tegak}.l svg{display:block;width:297mm;height:210mm}.p svg{display:block;width:210mm;height:297mm}</style></head><body>${svgs.join("")}</body></html>`,
      );
      w.document.close();
      setTimeout(() => {
        w.focus();
        w.print();
      }, 400);
    } catch (e) {
      w.close();
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageTitle
        title="Laporan UAUC"
        subtitle="Rekap per departemen per bulan, grafik follow up, rekap periode, dan poster QR form UAUC, siap dibagikan sebagai PDF atau PNG."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={allPng} disabled={!sheets.length || !!busy || loading}>
              Unduh semua PNG
            </Button>
            <Button onClick={pdf} disabled={!sheets.length || !!busy || loading}>
              {busy === "pdf" ? "Menyiapkan…" : "Unduh PDF"}
            </Button>
          </div>
        }
      />
      <Card className="mb-4 grid gap-3 p-4 md:grid-cols-2">
        {(
          [
            ["Rekap bulanan & follow up", "r", rFrom, setRFrom, rTo, setRTo],
            ["Rekap periode", "p", pFrom, setPFrom, pTo, setPTo],
          ] as const
        ).map(([title, k, from, setFrom, to, setTo]) => (
          <fieldset key={k} className="min-w-0 rounded-xl border border-line bg-slate-50/70 px-4 pb-4 pt-3">
            <legend className="sr-only">{title}</legend>
            <p aria-hidden className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
              {title}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dari" htmlFor={`${k}-from`}>
                <Input id={`${k}-from`} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Sampai" htmlFor={`${k}-to`}>
                <Input id={`${k}-to`} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
          </fieldset>
        ))}
        {loading && (
          <p className="flex items-center gap-2 text-sm text-muted md:col-span-2">
            <Spinner className="text-cimory-blue" /> Memuat data…
          </p>
        )}
      </Card>
      {!valid && (
        <Alert tone="amber" className="mb-4">
          Tanggal akhir tidak boleh sebelum tanggal awal.
        </Alert>
      )}
      {err && (
        <Alert tone="red" className="mb-4">
          {err}
        </Alert>
      )}
      {data && data.rows.length === 0 && (
        <Alert tone="blue" className="mb-4">
          Belum ada laporan UAUC di rentang ini. Lembar tetap bisa diunduh dengan angka nol.
        </Alert>
      )}
      <div className="space-y-6">
        {all.map((s) => (
          <Card key={s.key} className={s.portrait ? "mx-auto max-w-xl overflow-hidden" : "overflow-hidden"}>
            <div
              ref={(el) => {
                if (el) refs.current.set(s.key, el);
                else refs.current.delete(s.key);
              }}
              className="[&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
            >
              {s.node}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2 text-sm">
              <span className="text-muted">{s.name}</span>
              <Button variant="secondary" className="!px-3 !py-1.5 text-sm" onClick={() => png(s)} disabled={!!busy || loading}>
                {busy === s.key ? "Membuat…" : "Unduh PNG"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
