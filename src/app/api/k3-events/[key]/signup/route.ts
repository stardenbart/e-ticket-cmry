import { json, route, ApiError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { isSignupEvent, setSignup } from "@/lib/bk3n/event-signups";

export const dynamic = "force-dynamic";

async function toggle(key: string, on: boolean) {
  const u = await requireUser();
  if (!isSignupEvent(key)) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  await rateLimit(`k3-signup:${u.id}`, 30, 3600, "Terlalu sering. Coba lagi nanti.");
  return json({ signedUp: on, count: await setSignup(u.id, key, on) });
}

/** POST /api/k3-events/:key/signup — daftar event. */
export const POST = route<{ key: string }>(async (_req, ctx) => toggle((await ctx.params).key, true));

/** DELETE /api/k3-events/:key/signup — batal daftar. */
export const DELETE = route<{ key: string }>(async (_req, ctx) => toggle((await ctx.params).key, false));
