import type { Metadata } from "next";
import Link from "next/link";
import { currentUser, isAdminRole } from "@/lib/auth";
import { PageHero } from "@/components/site/ornaments";
import { Leaderboard } from "@/components/games/leaderboard";
import { GamesLockNotice } from "@/components/games/lock-notice";
import { gamesLockStatus } from "@/lib/games/lock";
import { earnings } from "@/lib/ternak/service";
import { MooCoin } from "@/components/site/moo-coin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Games" };

export default async function GamesPage() {
  const u = await currentUser();
  const [earn, lock] = await Promise.all([u ? earnings(u.id) : null, gamesLockStatus()]);
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 sm:pt-4">
      <PageHero title="Mooniverse Games" subtitle="Grow your Cow, Grow your Farm, Grow your Money — kumpulkan Moo-coins, rawat sapimu!" />
      <GamesLockNotice lock={lock} />
      {!u && (
        <p className="mb-6 rounded-xl border border-[#19e6ff]/40 bg-[#0f0730]/80 p-4 text-sm text-white">
          <Link href="/login?next=%2Fgames" className="font-bold text-[#19e6ff] underline">
            Masuk
          </Link>{" "}
          dulu untuk beternak.
        </p>
      )}

      <Link
        href="/games/ternak"
        className="group mb-6 flex items-center gap-4 rounded-2xl border border-[#ff2e9f]/60 bg-[radial-gradient(ellipse_at_20%_0%,rgba(255,46,159,.3),transparent_60%),#0f0730] p-5 text-white shadow-[0_0_24px_rgba(255,46,159,0.25)] transition hover:-translate-y-0.5"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/ternak/sapi-remaja-sehat.webp" alt="" className="h-24 w-auto shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" />
        <div className="min-w-0 flex-1">
          <h2 className="mv-title text-xl sm:text-2xl">Ternak Sapi</h2>
          <p className="text-sm text-[#dbe4ff]">
            {earn?.cowName ? `Kandang ${earn.cowName} menunggumu.` : "Beri nama pedetmu, beri makan siang & sore, perah susu tiap malam."}
          </p>
          {earn && (
            <p className="mt-1 font-digits text-lg font-black">
              <MooCoin /> {earn.coins.toLocaleString("id-ID")} Moo-coins
            </p>
          )}
          <p className="font-hud mt-1 text-sm font-bold uppercase tracking-[0.14em] text-[#ff2e9f] group-hover:underline">Ke kandang →</p>
        </div>
      </Link>

      <div className="mt-12">
        <Leaderboard />
        {u && isAdminRole(u.role) && (
          <Link href="/games/pemenang" className="mt-3 inline-block text-sm font-semibold text-[#19e6ff] underline">
            Halaman pemenang (admin) →
          </Link>
        )}
      </div>
    </div>
  );
}
