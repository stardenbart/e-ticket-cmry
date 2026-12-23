import { z } from "zod";
import { ApiError, body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { homeSettings } from "@/lib/bk3n/home";
import { startsAfterRelease } from "@/lib/k3/admin";
import { k3Settings, setK3Settings, teaserPhase } from "@/lib/k3/teaser";

export const dynamic = "force-dynamic";

async function view() {
  const [s, home] = await Promise.all([k3Settings(), homeSettings()]);
  return { teaserEnabled: s.teaserEnabled, homeTheme: home.theme, startAt: s.startAt?.toISOString() ?? null, releaseAt: s.releaseAt?.toISOString() ?? null, phase: teaserPhase(s) };
}

/** GET /api/admin/k3-teaser — pengaturan teaser Bulan K3 saat ini. */
export const GET = route(async () => {
  await requireAdmin();
  return json(await view());
});

const at = z.string().datetime({ offset: true }).nullable();

/** PUT /api/admin/k3-teaser — { teaserEnabled: boolean, startAt, releaseAt: ISO (dengan offset) | null }. */
export const PUT = route(async (req) => {
  const me = await requireAdmin();
  const d = await body(req, z.object({ teaserEnabled: z.boolean(), startAt: at, releaseAt: at }));
  if (startsAfterRelease(d.startAt, d.releaseAt)) throw new ApiError(422, "BAD_RANGE", "Mulai teaser harus sebelum waktu rilis.");
  await setK3Settings(
    { teaserEnabled: d.teaserEnabled, startAt: d.startAt ? new Date(d.startAt) : null, releaseAt: d.releaseAt ? new Date(d.releaseAt) : null },
    me.id,
    clientIp(req),
  );
  return json(await view());
});
