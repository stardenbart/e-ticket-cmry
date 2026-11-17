// Urutan kehadiran: peringkat check-in peserta di event (berdasarkan jam scan check-in, termasuk scan offline
// yang baru tersinkron belakangan — scan offline memakai jam scan di perangkat, bukan jam sinkron).
import { sql } from "./db";

/** Batas urutan yang berhak menukar kupon (tidak ditampilkan ke peserta). */
export const COUPON_RANK_LIMIT = 400;

export type CheckinRank = { rank: number; total: number; checkedIn: number; checkedInAt: Date };

/** Peringkat check-in akun ini di event (null bila belum check-in). Seri diurutkan dengan id tiket. */
export async function checkinRankForUser(eventId: string, userId: string): Promise<CheckinRank | null> {
  const [r] = await sql<{ rank: number; total: number; checked_in: number; checked_in_at: Date }[]>`
    WITH mine AS (
      SELECT id, checked_in_at FROM tickets
      WHERE event_id = ${eventId} AND user_id = ${userId} AND status = 'CHECKED_IN' AND checked_in_at IS NOT NULL
      LIMIT 1
    )
    SELECT
      (SELECT count(*)::int FROM tickets t WHERE t.event_id = ${eventId} AND t.status = 'CHECKED_IN'
         AND (t.checked_in_at, t.id) <= (mine.checked_in_at, mine.id)) AS rank,
      (SELECT count(*)::int FROM tickets WHERE event_id = ${eventId} AND status IN ('ACTIVE','CHECKED_IN')) AS total,
      (SELECT count(*)::int FROM tickets WHERE event_id = ${eventId} AND status = 'CHECKED_IN') AS checked_in,
      mine.checked_in_at
    FROM mine`;
  return r ? { rank: r.rank, total: r.total, checkedIn: r.checked_in, checkedInAt: r.checked_in_at } : null;
}

/** Seluruh urutan check-in event (untuk ekspor admin). */
export async function checkinOrder(eventId: string) {
  return sql<
    { rank: number; holder_name: string; nik: string | null; dept: string | null; category_name: string; checked_in_at: Date; checked_in_gate: string | null; redeemed_at: Date | null; offline: boolean }[]
  >`
    SELECT row_number() OVER (ORDER BY t.checked_in_at, t.id)::int AS rank,
           t.holder_name, t.nik, t.dept, c.name AS category_name, t.checked_in_at, t.checked_in_gate, t.redeemed_at,
           EXISTS (SELECT 1 FROM checkins k WHERE k.ticket_id = t.id AND k.kind = 'CHECKIN' AND k.result = 'ADMITTED' AND k.offline) AS offline
    FROM tickets t JOIN ticket_categories c ON c.id = t.category_id
    WHERE t.event_id = ${eventId} AND t.status = 'CHECKED_IN' AND t.checked_in_at IS NOT NULL
    ORDER BY t.checked_in_at, t.id`;
}
