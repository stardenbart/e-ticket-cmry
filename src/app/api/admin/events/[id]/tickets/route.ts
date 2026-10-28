import { z } from "zod";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { SHIRT_SIZES, validatePhone } from "@/lib/employee-shared";
import { findManualTarget, issueTicketByAdmin } from "@/lib/admin/manual-ticket";

const uuid = z.string().uuid();

/** GET /api/admin/events/:id/tickets?lookup=<email | NIK | NIK KTP> — cek peserta sebelum terbitkan tiket manual. */
export const GET = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  if (!uuid.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const lookup = (req.nextUrl.searchParams.get("lookup") ?? "").trim().slice(0, 120);
  const target = await findManualTarget(id, lookup);
  await audit({ actorId: u.id, action: "ticket.manual_lookup", entity: "event", entityId: id, after: { lookup, found: !!target }, ip: clientIp(req) });
  if (!target) throw new ApiError(404, "NOT_FOUND", "Akun tidak ditemukan. Cari dengan email, NIK karyawan, atau NIK KTP akun peserta.");
  return json(target);
});

const schema = z.object({
  userId: uuid,
  categoryId: uuid,
  shirtSize: z.enum(SHIRT_SIZES, { message: "Pilih ukuran baju." }),
  phone: z.string().trim().max(20).default(""),
  reason: z.string().trim().min(5, "Tulis alasan minimal 5 karakter.").max(300),
});

/** POST /api/admin/events/:id/tickets — terbitkan tiket manual (di luar jadwal klaim). */
export const POST = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  if (!uuid.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const d = await body(req, schema);
  let phone: string | null = null;
  if (d.phone) {
    const ph = validatePhone(d.phone);
    if (!ph.ok) throw new ApiError(400, "INVALID_PHONE", ph.message, { fields: [{ path: "phone", message: ph.message }] });
    phone = ph.phone;
  }
  const r = await issueTicketByAdmin({ eventId: id, categoryId: d.categoryId, userId: d.userId, shirtSize: d.shirtSize, phone, reason: d.reason, actorId: u.id, ip: clientIp(req) });
  return json(
    {
      ok: true,
      ticketId: r.ticketId,
      message: `Tiket untuk ${r.holder} diterbitkan dan dikirim ke email peserta.${r.quotaRaised ? ` Kuota kategori dinaikkan menjadi ${r.quota}.` : ""}`,
    },
    { status: 201 },
  );
});
