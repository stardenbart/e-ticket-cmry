import { z } from "zod";
import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { k3Settings, setK3Settings, teaserPhase } from "@/lib/k3/teaser";

export const dynamic = "force-dynamic";

async function view() {
  const s = await k3Settings();
  return { teaserEnabled: s.teaserEnabled, releaseAt: s.releaseAt?.toISOString() ?? null, phase: teaserPhase(s) };
}

/** GET /api/admin/k3-teaser — pengaturan teaser Bulan K3 saat ini. */
export const GET = route(async () => {
  await requireAdmin();
  return json(await view());
});

/** PUT /api/admin/k3-teaser — { teaserEnabled: boolean, releaseAt: ISO (dengan offset) | null }. */
export const PUT = route(async (req) => {
  const me = await requireAdmin();
  const d = await body(req, z.object({ teaserEnabled: z.boolean(), releaseAt: z.string().datetime({ offset: true }).nullable() }));
  const releaseAt = d.releaseAt ? new Date(d.releaseAt) : null;
  const before = await k3Settings();
  await setK3Settings({ teaserEnabled: d.teaserEnabled, releaseAt }, me.id);
  await audit({
    actorId: me.id,
    action: "k3.teaser",
    entity: "k3",
    before: { teaserEnabled: before.teaserEnabled, releaseAt: before.releaseAt?.toISOString() ?? null },
    after: { teaserEnabled: d.teaserEnabled, releaseAt: releaseAt?.toISOString() ?? null },
    ip: clientIp(req),
  });
  return json(await view());
});
