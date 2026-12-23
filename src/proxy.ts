import { NextResponse, type NextRequest } from "next/server";
import { isTeaserLockedPath, siteMode, siteSettingsCached, teaserRedirects } from "@/lib/k3/teaser";

// Pemeriksaan optimistis saja: teruskan pathname ke server component (untuk redirect ?next=)
// dan arahkan cepat ke login bila cookie sesi tidak ada. Otorisasi sebenarnya dicek di server per endpoint.
export async function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  const hasSession = req.cookies.has("sid");
  const p = req.nextUrl.pathname;
  // Sebelum Bulan K3 dibuka (beranda Mooniverse atau countdown), halaman situs lain dialihkan ke "/". Dicek di sini (bukan di layout)
  // karena layout tidak dirender ulang pada navigasi sisi-klien antar halaman.
  if (isTeaserLockedPath(p) && teaserRedirects(siteMode(await siteSettingsCached(), Date.now()), p)) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  // Tiket Saya digantikan halaman Status (QR anggota); tautan lama (mis. di email) diarahkan ke sana.
  if (p === "/tiket-saya" || p.startsWith("/tiket-saya/")) return NextResponse.redirect(new URL("/status", req.url));
  // Halaman event Mooniverse lama (/event/<slug>) digantikan hub Event Bulan K3.
  if (p.startsWith("/event/")) return NextResponse.redirect(new URL("/event", req.url));
  if (!hasSession) {
    if (p.startsWith("/admin") && !p.startsWith("/admin/login")) return NextResponse.redirect(new URL(`/admin/login?next=${encodeURIComponent(p)}`, req.url));
    if (p.startsWith("/status") || p.startsWith("/profil") || p.startsWith("/antrean") || p.startsWith("/konfirmasi")) {
      return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(p + req.nextUrl.search)}`, req.url));
    }
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|media|favicon.ico|sw.js|sw-site.js|manifest.webmanifest|app.webmanifest|icons).*)"],
};
