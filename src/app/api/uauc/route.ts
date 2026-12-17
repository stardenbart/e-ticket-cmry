import { clientIp, json, route, ApiError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createUaucReport, isUaucOpen, reporterProfile, uaucInputSchema, uaucSettings } from "@/lib/bk3n/uauc";
import { assertUploadSize, deleteUaucPhoto, processUaucPhoto, saveUaucPhoto } from "@/lib/bk3n/photos";

export const dynamic = "force-dynamic";

/** GET /api/uauc — status periode + data otomatis form (nama, unit bisnis, dept/house, WhatsApp, sudah lapor hari ini). */
export const GET = route(async () => {
  const u = await requireUser();
  const [settings, profile] = await Promise.all([uaucSettings(), reporterProfile(u.id)]);
  return json({ open: isUaucOpen(settings), profile }, { headers: { "cache-control": "no-store" } });
});

const str = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? v : undefined);

/** POST /api/uauc — kirim laporan (multipart: field form + foto `before` / `after`, masing-masing opsional, 1 foto). */
export const POST = route(async (req) => {
  const u = await requireUser();
  if (!isUaucOpen(await uaucSettings())) throw new ApiError(403, "UAUC_CLOSED", "Pelaporan UAUC sedang tidak dibuka.");
  await rateLimit(`uauc:${u.id}`, 10, 3600, "Terlalu banyak laporan dalam satu jam. Coba lagi nanti.");
  assertUploadSize(req.headers.get("content-length"));
  const form = await req.formData().catch(() => null);
  if (!form) throw new ApiError(400, "BAD_FORM", "Data form tidak valid.");
  const improvement = str(form.get("isImprovement"));
  const input = uaucInputSchema.parse({
    kind: str(form.get("kind")),
    // string kosong (bukan undefined) agar pesan "minimal N karakter" yang tampil
    description: String(form.get("description") ?? ""),
    location: String(form.get("location") ?? ""),
    controlSuggestion: str(form.get("controlSuggestion")),
    isImprovement: improvement === undefined ? undefined : improvement === "true",
    phone: str(form.get("phone")),
    businessUnit: str(form.get("businessUnit")),
  });

  // Validasi & kompres semua foto dulu; tulis ke disk hanya bila semuanya lolos.
  const processed: { before?: Buffer; after?: Buffer } = {};
  for (const phase of ["before", "after"] as const) {
    const f = form.get(phase);
    if (f instanceof File && f.size > 0) processed[phase] = await processUaucPhoto(Buffer.from(await f.arrayBuffer()));
  }
  const saved: { before?: string; after?: string } = {};
  try {
    for (const phase of ["before", "after"] as const) if (processed[phase]) saved[phase] = await saveUaucPhoto(processed[phase]!);
    const r = await createUaucReport(u.id, input, saved, clientIp(req));
    return json({ ok: true, ...r }, { status: 201 });
  } catch (e) {
    for (const p of Object.values(saved)) if (p) await deleteUaucPhoto(p);
    throw e;
  }
});
