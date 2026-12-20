import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: { absolute: "Leaderboard · Bulan K3 Nasional 2027" } };
export const viewport: Viewport = { themeColor: "#101D32" };

/**
 * Leaderboard Bulan K3 (placeholder). Planned: the Houses side by side with their total points on top;
 * below, two personal boards: your department (left) and the whole factory (right).
 */
export default function LeaderboardPage() {
  return (
    <div className="theme-order or-page mx-auto max-w-3xl px-4 pb-20 pt-24 text-center sm:pt-28">
      <h1 className="or-display or-title text-[3rem] text-[var(--or-ivory)] sm:text-[4.2rem]">Leaderboard</h1>
      <p className="or-cinzel mt-1 text-sm font-bold text-[var(--or-gold)]">The Magic of Safety · BK3N 2027</p>
      <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs">
        <i />
      </div>
      <p className="mx-auto mt-6 max-w-md text-[0.95rem] leading-relaxed text-[var(--or-ivory)]/80">
        Poin setiap House dan peringkat pribadi (departemen Anda dan seluruh pabrik) akan tampil di sini.
      </p>
      <span className="or-cinzel mt-6 inline-block rounded-full bg-[var(--or-gold)] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#101d32]">
        Segera dibuka
      </span>
    </div>
  );
}
