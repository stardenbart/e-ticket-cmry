import type { Metadata } from "next";
import { isAdminRole, requirePageUser } from "@/lib/auth";
import { prizeBoard } from "@/lib/prize-board";
import { PrizeBoard } from "@/components/site/prize-board";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Prize", robots: { index: false } };

/** Menu Prize: semua peserta memantau pemenang undian secara real-time; admin sekaligus bisa memulai undian. */
export default async function PrizePage() {
  const u = await requirePageUser();
  const initial = await prizeBoard(u.nik, isAdminRole(u.role));
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-24 sm:pt-28">
      <h1 className="mv-title mb-1 text-center text-3xl sm:text-5xl">Prize</h1>
      <p className="mb-8 text-center text-[#dbe4ff]">Daftar pemenang undian — diperbarui otomatis.</p>
      <PrizeBoard initial={JSON.parse(JSON.stringify(initial))} isAdmin={isAdminRole(u.role)} />
    </div>
  );
}
