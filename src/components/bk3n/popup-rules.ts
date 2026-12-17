import { wibDate } from "@/lib/bk3n/points";

export const POPUP_DISMISS_KEY = "bk3n:uauc:dismissed";

const EXCLUDED = [/^\/uauc(\/|$)/, /^\/ganti-password(\/|$)/, /^\/login(\/|$)/, /^\/daftar/];

/** Pop-up UAUC muncul sekali per hari WIB: hanya saat periode buka, belum lapor, belum ditutup hari ini. */
export function shouldShowPopup(a: { now: number; open: boolean; reportedToday: boolean; dismissedOn: string | null; path: string }): boolean {
  if (!a.open || a.reportedToday) return false;
  if (EXCLUDED.some((re) => re.test(a.path))) return false;
  return a.dismissedOn !== wibDate(new Date(a.now));
}

export function readDismissed(): string | null {
  try {
    return localStorage.getItem(POPUP_DISMISS_KEY);
  } catch {
    return null;
  }
}

export function markDismissed(now = Date.now()) {
  try {
    localStorage.setItem(POPUP_DISMISS_KEY, wibDate(new Date(now)));
  } catch {
    /* storage diblokir (mode privat): pop-up akan muncul lagi saat reload, tidak fatal */
  }
}

/** Tutup pop-up: tap latar di tahap form diabaikan; form yang sudah diisi minta konfirmasi dulu. */
export function closeAction(stage: "letter" | "form", dirty: boolean, via: "backdrop" | "esc" | "x"): "close" | "ignore" | "confirm" {
  if (stage === "letter") return "close";
  if (via === "backdrop") return "ignore";
  return dirty ? "confirm" : "close";
}
