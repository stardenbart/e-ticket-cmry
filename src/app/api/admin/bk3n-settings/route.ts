import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { setUaucPeriod } from "@/lib/bk3n/uauc-admin";
import { isUaucOpen, uaucSettings } from "@/lib/bk3n/uauc";

export const dynamic = "force-dynamic";

/** GET /api/admin/bk3n-settings — periode Daily UAUC. */
export const GET = route(async () => {
  await requireAdmin();
  const s = await uaucSettings();
  return json({ ...s, open: isUaucOpen(s) });
});

const schema = z.object({ startAt: z.string().datetime({ offset: true }).nullable(), endAt: z.string().datetime({ offset: true }).nullable() });

/** PUT /api/admin/bk3n-settings — atur periode (keduanya null = tutup). */
export const PUT = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, schema);
  await setUaucPeriod(d.startAt ? new Date(d.startAt) : null, d.endAt ? new Date(d.endAt) : null, u.id, clientIp(req));
  const s = await uaucSettings();
  return json({ ...s, open: isUaucOpen(s) });
});
