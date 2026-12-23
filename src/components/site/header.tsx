import Link from "next/link";
import { currentUser, isAdminRole } from "@/lib/auth";
import { UserMenu } from "./user-menu";
import { ScrollFlag } from "./site-chrome";
import { PillNav } from "./site-nav";
import { siteMode, siteSettings } from "@/lib/k3/teaser";
import { MvImg } from "./ornaments";

/** Logo situs: ikon kepala sapi + nama acara. */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    <Link href="/" className="group flex items-center gap-2.5">
      <MvImg name={lg ? "cowHead" : "cowHeadSm"} eager={!lg} className={`site-logo-mv ${lg ? "h-16" : "h-10 sm:h-11"} w-auto`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- logo Bulan K3 (gear K3), hanya di halaman .or-page */}
      <img src={lg ? "/images/bk3n/k3-owl-192.webp" : "/images/bk3n/k3-owl-96.webp"} alt="" aria-hidden width={lg ? 249 : 124} height={lg ? 192 : 96} loading="lazy" className={`site-logo-bk3n-icon hidden ${lg ? "h-16" : "h-10 sm:h-11"} w-auto`} />
      <span className="site-logo-mv font-hud flex flex-col text-left leading-none">
        <span className={`${lg ? "text-lg" : "text-[13px] sm:text-[15px]"} font-bold uppercase tracking-[0.14em] text-white`}>CMD Employee</span>
        <span className={`${lg ? "text-sm" : "text-[11px] sm:text-xs"} site-logo-sub mt-1 font-bold uppercase tracking-[0.22em] text-[#9afcff]`}>Gathering 2026</span>
      </span>
      {/* Judul BK3N (teks Grand Design); hanya tampil di halaman bertema Order (.or-page), lihat theme-order.css. */}
      <span className="site-logo-bk3n hidden flex-col whitespace-nowrap text-left leading-none">
        <span className={`${lg ? "text-xl" : "text-[14px] sm:text-[17px]"} font-bold uppercase`}>
          Bulan K3<span className={lg ? "" : "hidden sm:inline"}> Nasional</span>
        </span>
        {/* Layar sempit: "Bulan K3 / Nasional 2027" (seperti logo Grand Design) agar tidak menabrak tombol header. */}
        <span className={`${lg ? "text-sm" : "text-[11px] sm:text-[12px]"} mt-1 font-bold`}>
          {!lg && <span className="sm:hidden">NASIONAL 2027</span>}
          <span className={lg ? "" : "hidden sm:inline"}>2027 · The Magic of Safety</span>
        </span>
      </span>
      <span className="sr-only">, beranda</span>
    </Link>
  );
}

/** Logo Cimory pada latar terang kecil agar tetap terbaca di tema gelap. */
export function CimoryLogo({ size = "md", className = "" }: { size?: "md" | "lg"; className?: string }) {
  // Bila pemanggil menentukan display (mis. "hidden lg:inline-flex"), jangan tambahkan inline-flex bawaan —
  // keduanya class dasar dan urutan CSS-nya membuat "hidden" kalah.
  const display = /(^|\s)(hidden|block|flex|inline-flex)(\s|$)/.test(className) ? "" : "inline-flex";
  return (
    <span className={`site-cimory ${display} items-center rounded-full bg-white/95 px-2.5 py-1 ${className}`}>
      <MvImg name={size === "lg" ? "cimory" : "cimorySm"} alt="Cimory" eager={size !== "lg"} className={`${size === "lg" ? "h-12" : "h-7"} w-auto`} />
    </span>
  );
}

export async function SiteHeader() {
  const u = await currentUser();
  const user = u
    ? { name: u.full_name, email: u.email, isAdmin: isAdminRole(u.role), isStaff: u.role === "GATE_STAFF" }
    : null;
  // Bulan K3 on (teaser or BK3N home theme): the whole site chrome (header, footer, backdrop, tab bar)
  // wears the K3 look on every page, via the .k3-chrome marker (theme-order.css).
  // Before that, .mv-locked marks the Mooniverse entry: only the home is open, so the page links
  // (nav, tab bar, footer) are hidden (site-nav.css) and the Mooniverse song plays (backsound.tsx).
  const mode = await siteSettings().then((s) => siteMode(s, Date.now())).catch(() => null);
  const k3 = mode !== null && mode !== "mooniverse";
  const locked = mode === "mooniverse";
  return (
    // view-transition-name keeps the header still while page content changes (page-transition.tsx).
    <header style={{ viewTransitionName: "site-header" }} className="site-header sticky top-0 z-40 border-b border-transparent transition-colors [.mv-scrolled_&]:border-[#f714f7]/30 [.mv-scrolled_&]:bg-[#020a17]/95">
      <ScrollFlag />
      {k3 && <span hidden className="k3-chrome" />}
      {locked && <span hidden className="mv-locked" />}
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          {!locked && <PillNav />}
          {/* Disembunyikan di HP & tablet agar header tidak sesak. */}
          <CimoryLogo className="hidden lg:inline-flex" />
          <UserMenu user={user} locked={locked} />
        </div>
      </div>
    </header>
  );
}
