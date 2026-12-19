import { k3Settings, teaserPhase } from "@/lib/k3/teaser";
import { homeSettings } from "./home";

/**
 * Halaman masuk/daftar memakai tampilan Bulan K3 selama teaser K3 berjalan (countdown/rilis)
 * atau bila admin memasang beranda BK3N. Selain itu tetap tampilan Mooniverse (AuthShell).
 */
export async function authUsesK3Theme(): Promise<boolean> {
  const k3 = await k3Settings();
  if (teaserPhase(k3, Date.now()) !== "off") return true;
  return (await homeSettings()).theme === "BK3N";
}
