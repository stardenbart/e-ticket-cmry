import localFont from "next/font/local";

// BK3N "The Order of Safety": tidak di-preload, hanya diunduh saat teks UAUC tampil.
// Dipakai layout (halaman /uauc) dan pop-up (portal ke <body>, di luar wrapper layout).
const pirata = localFont({ src: "../../fonts/pirata-one-400.woff2", weight: "400", variable: "--font-pirata", display: "swap", preload: false });
const cinzel = localFont({ src: "../../fonts/cinzel-400-700.woff2", weight: "400 700", variable: "--font-cinzel", display: "swap", preload: false });
const jakarta = localFont({ src: "../../fonts/plus-jakarta-sans-400-800.woff2", weight: "400 800", variable: "--font-jakarta", display: "swap", preload: false });

/** Kelas variabel font Order (judul, subjudul) — tanpa Jakarta, yang sudah ada di layout. */
export const orderFontVars = `${pirata.variable} ${cinzel.variable}`;
/** Untuk elemen di luar layout (portal): ikut membawa font body. */
export const orderPortalFontVars = `${orderFontVars} ${jakarta.variable}`;
