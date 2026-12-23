import type { Metadata } from "next";
import { cookies } from "next/headers";
import { k3Settings, siteMode, siteSettings, teaserPhase } from "@/lib/k3/teaser";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { checkinRankForUser } from "@/lib/checkin-rank";
import { getEventBySlug, listPublicEvents, type EventRow } from "@/lib/events";
import { fmtDate } from "@/lib/format";
import { HeroCarousel, type HeroSlide } from "@/components/site/hero-carousel";
import { About, Highlights } from "@/components/site/landing";
import { FEATURED_SLUG } from "@/components/site/config";
import { StickerNote } from "@/components/site/ornaments";
import { K3Stage } from "@/components/k3/k3-stage";
import { homeSettings } from "@/lib/bk3n/home";
import { Bk3nHome } from "@/components/bk3n/home";

export const dynamic = "force-dynamic";
// "/" sits in the (site) layout's own segment, so it would get the root template; name it in full.
// Before Bulan K3 starts the tab must not give it away.
export async function generateMetadata(): Promise<Metadata> {
  if (siteMode(await siteSettings(), Date.now()) === "mooniverse")
    return { title: { absolute: "CMD Employee Gathering 2026 — Mooniverse" }, description: "CMD Employee Gathering 2026 — Mooniverse, acara karyawan Cimory CMD Plant Sentul." };
  return { title: { absolute: "Bulan K3 Nasional 2027 — The Magic of Safety" } };
}

/** Status acara dari tanggalnya. Tidak menyebut pemesanan: alur klaim tiket (antrean, Tiket Saya) tidak ada lagi di versi ini. */
function eventState(e: EventRow, now = Date.now()): Pick<HeroSlide, "badge" | "countdown"> {
  if (now < e.start_at.getTime()) return { badge: "Segera hadir", countdown: { label: "Acara Dimulai Dalam", target: e.start_at.toISOString() } };
  return { badge: now < e.end_at.getTime() ? "Sedang berlangsung" : "Acara selesai", countdown: null };
}

export default async function HomePage() {
  // Bulan K3: selama teaser, "/" hanya menampilkan stage retakan (countdown → gerbang rilis).
  const k3 = await k3Settings();
  const phase = teaserPhase(k3, Date.now());
  if (phase !== "off") {
    const releaseAt = k3.releaseAt?.toISOString() ?? null;
    const loggedIn = !!(await currentUser());
    // Setelah rilis, peserta yang sudah login diserahkan ke beranda BK3N: lewat ledakan dulu
    // (stage memasang cookie k3_unveiled), kunjungan berikutnya langsung ke beranda.
    if (phase === "released" && loggedIn) {
      if ((await cookies()).get("k3_unveiled")?.value === "1") return <Bk3nHome />;
      return (
        <K3Stage phase={phase} releaseAt={releaseAt} loggedIn>
          <Bk3nHome />
        </K3Stage>
      );
    }
    // Perangkat yang sudah melihat ledakan: gerbang login langsung di atas langit malam (tanpa retakan).
    const unveiled = phase === "released" && (await cookies()).get("k3_unveiled")?.value === "1";
    return <K3Stage phase={phase} releaseAt={releaseAt} loggedIn={loggedIn} worldFirst={unveiled} googleEnabled={env.GOOGLE_ENABLED} />;
  }
  // Admin bisa mengganti beranda ke Bulan K3 Nasional 2027; tampilan Mooniverse di bawah tetap utuh.
  const home = await homeSettings();
  if (home.theme === "BK3N") return <Bk3nHome />;

  const events = await listPublicEvents({});
  const featuredRow = (await getEventBySlug(FEATURED_SLUG)) ?? (events[0] ? await getEventBySlug(events[0].slug) : null);

  let slides: HeroSlide[] = [];
  const me = await currentUser();
  // Urutan kehadiran peserta yang sudah check-in di event utama.
  const rank = featuredRow && me ? await checkinRankForUser(featuredRow.id, me.id) : null;
  if (featuredRow) {
    slides = [
      {
        slug: featuredRow.slug,
        name: featuredRow.name,
        banner: featuredRow.banner_url,
        date: fmtDate(featuredRow.start_at, featuredRow.timezone),
        place: [featuredRow.venue, featuredRow.city].filter(Boolean).join(", "),
        ...eventState(featuredRow),
      },
    ];
  }

  return (
    <div>
      <HeroCarousel slides={slides} checkin={rank ? { rank: rank.rank, total: rank.total } : null} />

      {featuredRow ? (
        <>
          <About e={featuredRow} />
          <Highlights />
        </>
      ) : (
        <div className="mx-auto max-w-xl px-4 pt-16">
          <StickerNote sticker="cowChill" title="Event segera diumumkan">
            Pantau terus halaman ini — pendaftaran CMD Employee Gathering 2026 akan segera dibuka.
          </StickerNote>
        </div>
      )}
    </div>
  );
}
