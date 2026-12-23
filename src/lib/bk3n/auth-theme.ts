import type { Metadata } from "next";
import { siteMode, siteSettings } from "@/lib/k3/teaser";

/**
 * Halaman masuk/daftar memakai tampilan Bulan K3 selama teaser K3 berjalan (countdown/rilis)
 * atau bila admin memasang beranda BK3N. Selain itu tetap tampilan Mooniverse (AuthShell).
 */
export async function authUsesK3Theme(): Promise<boolean> {
  return siteMode(await siteSettings(), Date.now()) !== "mooniverse";
}

/** Judul tab halaman masuk/daftar: sebelum Bulan K3 dimulai, nama acaranya belum boleh terlihat. */
export async function authMetadata(title: string): Promise<Metadata> {
  const k3 = await authUsesK3Theme().catch(() => true);
  return k3 ? { title } : { title: { absolute: `${title} · CMD Employee Gathering 2026` }, description: "Akun peserta CMD Employee Gathering 2026." };
}
