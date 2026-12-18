import { notFound } from "next/navigation";
import { K3Stage } from "@/components/k3/k3-stage";

/**
 * Dev-only design harness for the K3 stage (404 in production builds).
 *   /k3-preview?left=3          countdown, release in 3 days (rift step 2)
 *   /k3-preview?phase=released  release (add &in=1 for a logged-in visitor)
 * Device flags live in localStorage (k3_crack_seen, k3_rift_t, k3_unveiled): clear them to replay.
 */
export default async function K3Preview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const released = q.phase === "released";
  const left = Number(q.left ?? 1);
  const releaseAt = released ? new Date(Date.now() - 60_000) : new Date(Date.now() + left * 86_400_000 + 3_723_000);
  return <K3Stage phase={released ? "released" : "countdown"} releaseAt={releaseAt.toISOString()} loggedIn={q.in === "1"} />;
}
