import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { requirePageUser } from "@/lib/auth";
import { DrawStage } from "@/components/undian/draw-stage";

// Font di-host sendiri (build Docker tidak bisa mengambil Google Fonts).
const orbitron = localFont({ src: "../../../../fonts/orbitron-500-900.woff2", weight: "500 900", variable: "--font-orbitron", display: "swap" });
const stm = localFont({ src: "../../../../fonts/share-tech-mono-400.woff2", weight: "400", variable: "--font-stm", display: "swap" });

export const metadata: Metadata = { title: "Layar Undian", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#07040f", viewportFit: "cover" };
export const dynamic = "force-dynamic";

/** Layar undian (proyektor) — tanpa sidebar admin. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  const { id } = await params;
  return (
    <div className={`${orbitron.variable} ${stm.variable}`}>
      <DrawStage key={id} categoryId={id} />
    </div>
  );
}
