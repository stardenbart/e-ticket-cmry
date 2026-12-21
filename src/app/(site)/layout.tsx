import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@/components/site/site.css";
import "@/components/site/theme.css";
import "@/components/bk3n/theme-order.css";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { StarSky } from "@/components/site/ornaments";
import { HelpBubble, RevealOnScroll } from "@/components/site/site-chrome";
import { TabBar } from "@/components/site/site-nav";
import { PageTransition } from "@/components/site/page-transition";
import "@/components/site/site-nav.css";
import { PwaSetup } from "@/components/site/pwa";
import { Backsound } from "@/components/site/backsound";
import { LogoutNotice, ScrollReset } from "@/components/site/navigation-ux";
import { TeaserChrome } from "@/components/site/teaser-chrome";
import { UaucPopup } from "@/components/bk3n/uauc-popup";
import { orderFontVars } from "@/components/bk3n/fonts";

// Font di-host sendiri (next/font/local): build tidak bergantung pada akses ke Google Fonts.
const jakarta = localFont({ src: "../../fonts/plus-jakarta-sans-400-800.woff2", weight: "400 800", variable: "--font-jakarta", display: "swap" });
// Orbitron (angka countdown) & Permanent Marker (aksen kuas) jarang dipakai: tidak di-preload,
// hanya diunduh browser bila ada teks yang memakainya.
const orbitron = localFont({ src: "../../fonts/orbitron-500-900.woff2", weight: "500 900", variable: "--font-orbitron", display: "swap", preload: false });
// Judul bergaya tabung neon (moodboard) & tagline kuas.
const quicksand = localFont({ src: "../../fonts/quicksand-400-700.woff2", weight: "400 700", variable: "--font-quicksand", display: "swap" });
const marker = localFont({ src: "../../fonts/permanent-marker-400.woff2", weight: "400", variable: "--font-marker", display: "swap", preload: false });
const rajdhani = localFont({
  src: [
    { path: "../../fonts/rajdhani-600.woff2", weight: "600" },
    { path: "../../fonts/rajdhani-700.woff2", weight: "700" },
  ],
  variable: "--font-rajdhani",
  display: "swap",
});

export const metadata: Metadata = {
  // Tab: page name first (stays readable when the tab is cut short), then the short event name.
  title: { default: "Bulan K3 Nasional 2027 — The Magic of Safety", template: "%s · Bulan K3 2027" },
  description: "Bulan K3 Nasional 2027 Cimory — The Magic of Safety. Daily UAUC, poin House, dan event K3 untuk karyawan CMD dan OS.",
  // PWA: bisa dipasang ke layar utama (Android: dialog "Pasang aplikasi"; iPhone: Bagikan → Tambah ke Layar Utama).
  manifest: "/app.webmanifest",
  icons: { icon: [{ url: "/icons/app-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "BK3N2027", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#020A17" };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  // Tanpa akses DB di sini: /offline, /privasi, /syarat diprerender saat build (tanpa DB).
  // Pengalihan halaman terkunci ada di proxy.ts; chrome menyingkir sendiri selama stage K3
  // terpasang (TeaserChrome + aturan CSS :has(.k3-stage) untuk paint pertama).
  return (
    <div className={`theme-mooniverse relative flex min-h-dvh flex-col overflow-x-clip ${jakarta.variable} ${orbitron.variable} ${rajdhani.variable} ${quicksand.variable} ${marker.variable} ${orderFontVars}`}>
      <a href="#konten" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#9afcff] focus:px-4 focus:py-2 focus:text-[#020a17]">
        Lewati ke konten
      </a>
      {/* Latar gradien + bintang statis di belakang seluruh halaman (tanpa animasi) */}
      <TeaserChrome>
        <div aria-hidden className="mv-backdrop pointer-events-none fixed inset-0">
          <StarSky />
        </div>
        <SiteHeader />
      </TeaserChrome>
      <main id="konten" className="relative z-10 flex-1">
        <PageTransition>{children}</PageTransition>
      </main>
      <TeaserChrome>
        <SiteFooter />
        <HelpBubble />
        <RevealOnScroll />
        <UaucPopup />
        <TabBar />
      </TeaserChrome>
      {/* Tetap terpasang selama stage K3: lagu Mooniverse sebelum retakan, lagu K3 sesudahnya. */}
      <Backsound />
      {/* Tetap terpasang (service worker + tangkap beforeinstallprompt); banner-nya sendiri menyingkir saat stage K3. */}
      <PwaSetup />
      <ScrollReset />
      <LogoutNotice />
    </div>
  );
}
