import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { homeSettings, setHomeSettings } from "@/lib/bk3n/home";

export const dynamic = "force-dynamic";

/** GET /api/admin/bk3n-home — tampilan beranda & hari H. */
export const GET = route(async () => {
  await requireAdmin();
  return json(await homeSettings());
});

const schema = z.object({ theme: z.enum(["MOONIVERSE", "BK3N"]), hDayAt: z.string().datetime({ offset: true }).nullable() });

/** PUT /api/admin/bk3n-home — ganti tampilan beranda / tanggal hari H (null = belum diumumkan). */
export const PUT = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  await setHomeSettings({ theme: d.theme, hDayAt: d.hDayAt ? new Date(d.hDayAt) : null }, u.id, clientIp(req));
  return json(await homeSettings());
});
