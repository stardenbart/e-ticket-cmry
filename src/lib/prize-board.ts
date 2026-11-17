// Papan hadiah publik (menu Prize): kategori undian, sisa hadiah, dan pemenang — untuk semua user yang login.
import { sql } from "./db";
import { listDrawCategories, listWinners } from "./admin/lucky-draw";

/** Event yang punya kategori undian (terbaru). */
async function prizeEventId() {
  const [r] = await sql<{ id: string; name: string }[]>`
    SELECT e.id, e.name FROM events e
    WHERE e.status <> 'DRAFT' AND EXISTS (SELECT 1 FROM draw_categories c WHERE c.event_id = e.id)
    ORDER BY e.start_at DESC LIMIT 1`;
  return r ?? null;
}

/**
 * Data papan hadiah. NIK tidak dikirim; `me` = pemenang adalah akun yang sedang login.
 * User biasa hanya menerima daftar pemenang (tanpa kategori undian & stok hadiah); admin menerima semuanya.
 */
export async function prizeBoard(userNik: string | null, isAdmin = false) {
  const ev = await prizeEventId();
  if (!ev) return { event: null, categories: [], winners: [] };
  const [cats, winners] = await Promise.all([listDrawCategories(ev.id), listWinners(ev.id)]);
  if (!isAdmin) {
    return {
      event: ev,
      categories: [],
      winners: winners.map((w) => ({ id: w.id, category_id: "", category_name: "", name: w.name, dept: w.dept, prize: w.prize, drawn_at: w.drawn_at, me: !!userNik && w.ident === userNik })),
    };
  }
  return {
    event: ev,
    categories: cats.map((c) => ({
      id: c.id,
      name: c.name,
      is_grand: c.is_grand,
      winners: c.winners,
      pool: c.pool,
      prizes: c.prizes.map((p) => ({ id: p.id, name: p.name, quantity: p.quantity, won: p.won })),
    })),
    winners: winners.map((w) => ({
      id: w.id,
      category_id: w.category_id,
      category_name: w.category_name,
      name: w.name,
      dept: w.dept,
      prize: w.prize,
      drawn_at: w.drawn_at,
      me: !!userNik && w.ident === userNik,
    })),
  };
}
