// Ledger poin BK3N: setiap poin masuk ke poin individu + house (house disalin saat poin dicatat).
import type { Tx } from "../db";

// shortcut: angka poin sementara dari Grand Design v2, ganti di sini setelah tim HSE memutuskan.
export const UAUC_SUBMIT_POINTS = 5;
export const UAUC_DAILY_POINT_CAP = 3;
export const UAUC_VALID_BONUS = 20;

/** Poin kirim laporan: hanya untuk 3 laporan pertama per hari (WIB). */
export const submitPointsFor = (reportsEarlierTodayWib: number) => (reportsEarlierTodayWib < UAUC_DAILY_POINT_CAP ? UAUC_SUBMIT_POINTS : 0);

/** Tanggal kalender WIB (UTC+7, tanpa DST) dalam format YYYY-MM-DD. */
export const wibDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

export type PointSource = "UAUC_SUBMIT" | "UAUC_VALID" | "STREAK_BONUS";
export type PointSegment = "UAUC" | "STREAK";

/** Catat poin sekali per (source, refId); pemanggilan ulang diabaikan. */
export async function awardPoints(
  tx: Tx,
  e: { userId: string; ident: string | null; houseId: string | null; segment: PointSegment; source: PointSource; refId: string; points: number },
) {
  await tx`
    INSERT INTO points_ledger (user_id, ident, house_id, segment, source, ref_id, points)
    VALUES (${e.userId}, ${e.ident}, ${e.houseId}, ${e.segment}, ${e.source}, ${e.refId}, ${e.points})
    ON CONFLICT (source, ref_id) DO NOTHING`;
}

export async function revokePoints(tx: Tx, source: PointSource, refId: string) {
  await tx`DELETE FROM points_ledger WHERE source = ${source} AND ref_id = ${refId}`;
}
