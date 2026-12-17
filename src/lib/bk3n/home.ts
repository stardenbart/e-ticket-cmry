import { sql } from "../db";
import { audit } from "../audit";

export type HomeTheme = "MOONIVERSE" | "BK3N";
export type HomeSettings = { theme: HomeTheme; hDayAt: Date | null };

/** Tampilan beranda & hari H Bulan K3 Nasional (diatur admin). */
export async function homeSettings(): Promise<HomeSettings> {
  const [r] = await sql<{ home_theme: HomeTheme; h_day_at: Date | null }[]>`SELECT home_theme, h_day_at FROM bk3n_settings WHERE id = 1`;
  return { theme: r?.home_theme ?? "MOONIVERSE", hDayAt: r?.h_day_at ?? null };
}

export async function setHomeSettings(s: HomeSettings, actorId: string, ip?: string) {
  await sql.begin(async (tx) => {
    const [before] = await tx`SELECT home_theme, h_day_at FROM bk3n_settings WHERE id = 1 FOR UPDATE`;
    await tx`UPDATE bk3n_settings SET home_theme = ${s.theme}, h_day_at = ${s.hDayAt} WHERE id = 1`;
    await audit({ actorId, action: "bk3n.home", entity: "bk3n_settings", entityId: "1", before, after: { home_theme: s.theme, h_day_at: s.hDayAt }, ip }, tx);
  });
}
