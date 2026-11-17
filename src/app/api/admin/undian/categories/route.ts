import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { categorySchema, createDrawCategory, drawEvents, listDrawCategories, listWinners } from "@/lib/admin/lucky-draw";

export const dynamic = "force-dynamic";

/** GET /api/admin/undian/categories?eventId= — kategori undian + pemenang di event terpilih (default event terbaru). */
export const GET = route(async (req) => {
  await requireAdmin();
  const events = await drawEvents();
  const asked = req.nextUrl.searchParams.get("eventId");
  const eventId = events.find((e) => e.id === asked)?.id ?? events[0]?.id ?? null;
  const [categories, winners] = eventId ? await Promise.all([listDrawCategories(eventId), listWinners(eventId)]) : [[], []];
  return json({ events, eventId, categories, winners });
});

/** POST /api/admin/undian/categories — tambah kategori undian di event. */
export const POST = route(async (req) => {
  const u = await requireAdmin();
  const { eventId, ...v } = await body(req, categorySchema.extend({ eventId: z.string().uuid() }));
  const id = await createDrawCategory(eventId, v, u.id, clientIp(req));
  return json({ ok: true, id }, { status: 201 });
});
