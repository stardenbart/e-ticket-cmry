// Undian doorprize / grandprize: kategori dinamis per event, assign ke pemegang tiket, undi acak di server.
import { randomInt } from "node:crypto";
import { z } from "zod";
import { sql, type Tx } from "../db";
import { audit } from "../audit";
import { ApiError } from "../http";
import { cleanNik, displayNik } from "../employee-shared";
import { buildLayout } from "../draw-shared";

export type DrawCategory = {
  id: string;
  event_id: string;
  name: string;
  is_grand: boolean;
  prize: string;
  sort_order: number;
  /** karyawan yang di-assign */
  assigned: number;
  /** peserta undian (semua yang di-assign — termasuk yang tidak klaim tiket, mis. panitia) */
  eligible: number;
  /** peserta yang tidak memegang tiket aktif (diikutkan atas keputusan admin) */
  no_ticket: number;
  /** eligible yang belum menang di kategori mana pun (event yang sama) → peserta undian saat ini */
  pool: number;
  winners: number;
  /** hadiah kategori ini: jumlah unit & yang sudah dimenangkan */
  prizes: DrawPrize[];
};

export type DrawPrize = { id: string; name: string; quantity: number; won: number };

export type DrawWinner = {
  id: string;
  category_id: string;
  category_name: string;
  ident: string;
  nik: string | null;
  name: string;
  dept: string;
  prize: string;
  prize_id: string | null;
  drawn_at: Date;
};

/** Pemegang tiket aktif / sudah check-in di event. */
const hasTicket = (eventId: string, identCol: ReturnType<typeof sql>) =>
  sql`EXISTS (SELECT 1 FROM tickets t WHERE t.nik = ${identCol} AND t.event_id = ${eventId} AND t.status IN ('ACTIVE','CHECKED_IN'))`;

export async function drawEvents() {
  return sql<{ id: string; name: string; status: string }[]>`SELECT id, name, status FROM events ORDER BY (status = 'DRAFT'), start_at DESC`;
}

/** Hadiah per kategori (urut) + jumlah yang sudah dimenangkan. */
export async function prizesFor(categoryIds: string[], tx: Tx | typeof sql = sql) {
  const map: Record<string, DrawPrize[]> = {};
  if (!categoryIds.length) return map;
  const rows = await tx<(DrawPrize & { category_id: string })[]>`
    SELECT p.id, p.category_id, p.name, p.quantity, (SELECT count(*)::int FROM draw_winners w WHERE w.prize_id = p.id) AS won
    FROM draw_prizes p WHERE p.category_id IN ${tx(categoryIds)}
    ORDER BY p.sort_order, p.created_at`;
  for (const r of rows) (map[r.category_id] ??= []).push({ id: r.id, name: r.name, quantity: r.quantity, won: r.won });
  return map;
}

export async function listDrawCategories(eventId: string): Promise<DrawCategory[]> {
  const cats = await sql<Omit<DrawCategory, "prizes">[]>`
    SELECT c.id, c.event_id, c.name, c.is_grand, c.prize, c.sort_order,
      (SELECT count(*)::int FROM draw_eligibility d WHERE d.category_id = c.id) AS assigned,
      (SELECT count(*)::int FROM draw_eligibility d WHERE d.category_id = c.id) AS eligible,
      (SELECT count(*)::int FROM draw_eligibility d WHERE d.category_id = c.id AND NOT ${hasTicket(eventId, sql`d.ident`)}) AS no_ticket,
      (SELECT count(*)::int FROM draw_eligibility d WHERE d.category_id = c.id
          AND NOT EXISTS (SELECT 1 FROM draw_winners w WHERE w.event_id = c.event_id AND w.ident = d.ident)) AS pool,
      (SELECT count(*)::int FROM draw_winners w WHERE w.category_id = c.id) AS winners
    FROM draw_categories c
    WHERE c.event_id = ${eventId}
    ORDER BY c.sort_order, c.created_at`;
  const prizes = await prizesFor(cats.map((c) => c.id));
  return cats.map((c) => ({ ...c, prizes: prizes[c.id] ?? [] }));
}

export async function getCategory(id: string, tx: Tx | typeof sql = sql) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "NOT_FOUND", "Kategori undian tidak ditemukan.");
  const [c] = await tx<{ id: string; event_id: string; name: string; is_grand: boolean; prize: string; event_name: string }[]>`
    SELECT c.id, c.event_id, c.name, c.is_grand, c.prize, e.name AS event_name
    FROM draw_categories c JOIN events e ON e.id = c.event_id WHERE c.id = ${id}`;
  if (!c) throw new ApiError(404, "NOT_FOUND", "Kategori undian tidak ditemukan.");
  return c;
}

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(60, "Nama kategori maks. 60 karakter."),
  is_grand: z.boolean().default(false),
  sort_order: z.number().int().min(0).max(999).optional(),
  /** hadiah: nama + jumlah unit. id = hadiah lama yang diubah; hadiah yang tidak dikirim lagi dihapus. */
  prizes: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1, "Nama hadiah wajib diisi.").max(120, "Nama hadiah maks. 120 karakter."),
        quantity: z.number().int().min(1, "Jumlah hadiah minimal 1.").max(10000),
      }),
    )
    .max(50)
    .default([]),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export async function createDrawCategory(eventId: string, v: CategoryInput, actorId: string, ip?: string) {
  const [ev] = await sql`SELECT 1 FROM events WHERE id = ${eventId}`;
  if (!ev) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const [dup] = await sql`SELECT 1 FROM draw_categories WHERE event_id = ${eventId} AND lower(name) = lower(${v.name})`;
  if (dup) throw new ApiError(409, "DUPLICATE", `Kategori "${v.name}" sudah ada di event ini.`);
  const [{ next }] = await sql<{ next: number }[]>`SELECT COALESCE(max(sort_order), 0) + 1 AS next FROM draw_categories WHERE event_id = ${eventId}`;
  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO draw_categories (event_id, name, is_grand, prize, sort_order)
      VALUES (${eventId}, ${v.name}, ${v.is_grand}, ${v.prizes[0]?.name ?? ""}, ${v.sort_order ?? next}) RETURNING id`;
    await syncPrizes(tx, row.id, v.prizes);
    return row.id;
  });
  const row = { id };
  await audit({ actorId, action: "draw.category.create", entity: "draw_category", entityId: row.id, after: { eventId, ...v }, ip });
  return row.id;
}

export async function updateDrawCategory(id: string, v: CategoryInput, actorId: string, ip?: string) {
  const before = await getCategory(id);
  const [dup] = await sql`SELECT 1 FROM draw_categories WHERE event_id = ${before.event_id} AND lower(name) = lower(${v.name}) AND id <> ${id}`;
  if (dup) throw new ApiError(409, "DUPLICATE", `Kategori "${v.name}" sudah ada di event ini.`);
  await sql.begin(async (tx) => {
    await tx`
      UPDATE draw_categories SET name = ${v.name}, is_grand = ${v.is_grand}, prize = ${v.prizes[0]?.name ?? ""}
        ${v.sort_order !== undefined ? tx`, sort_order = ${v.sort_order}` : tx``}
      WHERE id = ${id}`;
    await syncPrizes(tx, id, v.prizes);
  });
  await audit({ actorId, action: "draw.category.update", entity: "draw_category", entityId: id, before, after: v, ip });
}

/** Simpan daftar hadiah kategori: ubah yang ada (id), tambah yang baru, hapus yang tidak dikirim lagi. */
async function syncPrizes(tx: Tx, categoryId: string, prizes: CategoryInput["prizes"]) {
  const existing = (await tx<{ id: string }[]>`SELECT id FROM draw_prizes WHERE category_id = ${categoryId}`).map((r) => r.id);
  const keep = prizes.filter((p) => p.id && existing.includes(p.id)).map((p) => p.id!);
  const drop = existing.filter((x) => !keep.includes(x));
  const won = (await prizesFor([categoryId], tx))[categoryId] ?? [];
  for (const p of prizes) {
    const w = won.find((x) => x.id === p.id);
    if (w && p.quantity < w.won) throw new ApiError(409, "PRIZE_QTY", `Jumlah "${p.name}" tidak boleh kurang dari ${w.won} (sudah ada pemenangnya).`);
  }
  if (won.some((x) => drop.includes(x.id) && x.won > 0)) throw new ApiError(409, "PRIZE_HAS_WINNER", "Hadiah yang sudah ada pemenangnya tidak bisa dihapus. Batalkan pemenangnya dulu.");
  if (drop.length) await tx`DELETE FROM draw_prizes WHERE id IN ${tx(drop)}`;
  for (const [i, p] of prizes.entries()) {
    if (p.id && existing.includes(p.id)) await tx`UPDATE draw_prizes SET name = ${p.name}, quantity = ${p.quantity}, sort_order = ${i} WHERE id = ${p.id}`;
    else await tx`INSERT INTO draw_prizes (category_id, name, quantity, sort_order) VALUES (${categoryId}, ${p.name}, ${p.quantity}, ${i})`;
  }
}

export async function deleteDrawCategory(id: string, actorId: string, ip?: string) {
  const before = await getCategory(id);
  await sql`DELETE FROM draw_categories WHERE id = ${id}`;
  await audit({ actorId, action: "draw.category.delete", entity: "draw_category", entityId: id, before, ip });
}

// ---------------------------------------------------------------------------
// Assign peserta
// ---------------------------------------------------------------------------

/** Cocokkan daftar NIK karyawan / NIK KTP (hasil tempel dari Excel) ke ident karyawan. */
export async function resolveIdents(list: string[]) {
  const wanted = [...new Set(list.map((s) => cleanNik(s)).filter(Boolean))];
  const ktp = wanted.map((s) => s.replace(/[.\-]/g, "")).filter((s) => /^\d{16}$/.test(s));
  if (!wanted.length) return { idents: [] as string[], unknown: [] as string[] };
  const rows = await sql<{ ident: string; nik: string | null; nik_ktp: string | null }[]>`
    SELECT ident, nik, nik_ktp FROM employees
    WHERE nik IN ${sql(wanted)} ${ktp.length ? sql`OR nik_ktp IN ${sql(ktp)}` : sql``}`;
  const known = new Set<string>();
  for (const r of rows) {
    if (r.nik) known.add(r.nik);
    if (r.nik_ktp) known.add(r.nik_ktp);
  }
  const unknown = wanted.filter((w) => !known.has(w) && !known.has(w.replace(/[.\-]/g, "")));
  return { idents: rows.map((r) => r.ident), unknown };
}

/** Karyawan (dari daftar ident) yang TIDAK memegang tiket aktif di event — mis. panitia yang tidak klaim tiket. */
export async function withoutTicket(eventId: string, idents: string[]) {
  if (!idents.length) return [] as { ident: string; name: string }[];
  const out: { ident: string; name: string }[] = [];
  for (let i = 0; i < idents.length; i += 1000) {
    const chunk = idents.slice(i, i + 1000);
    out.push(
      ...(await sql<{ ident: string; name: string }[]>`
        SELECT e.ident, e.name FROM employees e
        WHERE e.ident IN ${sql(chunk)}
          AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.nik = e.ident AND t.event_id = ${eventId} AND t.status IN ('ACTIVE','CHECKED_IN'))
        ORDER BY e.name`),
    );
  }
  return out;
}

/**
 * Tambah / hapus karyawan di kategori undian.
 * Saat menambah, karyawan yang tidak klaim tiket (mis. panitia) butuh keputusan admin:
 *   noTicket = undefined → tidak ada yang disimpan; dikembalikan daftar mereka untuk dikonfirmasi (needsConfirm)
 *   noTicket = "include" → ikut dimasukkan · "skip" → dilewati
 */
export async function assignDraw(
  categoryId: string,
  idents: string[],
  mode: "add" | "remove",
  actorId: string,
  ip?: string,
  noTicket?: "include" | "skip",
) {
  const cat = await getCategory(categoryId);
  let uniq = [...new Set(idents)];
  if (!uniq.length) return { changed: 0, noTicket: 0 };
  let skipped = 0;
  if (mode === "add") {
    const nt = await withoutTicket(cat.event_id, uniq);
    if (nt.length && !noTicket) return { needsConfirm: true as const, changed: 0, noTicket: nt.length, noTicketNames: nt.slice(0, 30).map((x) => x.name) };
    if (nt.length && noTicket === "skip") {
      const drop = new Set(nt.map((x) => x.ident));
      uniq = uniq.filter((x) => !drop.has(x));
      skipped = nt.length;
    }
  }
  const includedNoTicket = mode === "add" && noTicket === "include";
  return sql.begin(async (tx) => {
    let changed = 0;
    for (let i = 0; i < uniq.length; i += 1000) {
      const chunk = uniq.slice(i, i + 1000);
      if (mode === "add") {
        const res = await tx`
          INSERT INTO draw_eligibility ${tx(chunk.map((ident) => ({ category_id: categoryId, ident, created_by: actorId })), "category_id", "ident", "created_by")}
          ON CONFLICT DO NOTHING`;
        changed += res.count;
      } else {
        const res = await tx`DELETE FROM draw_eligibility WHERE category_id = ${categoryId} AND ident IN ${tx(chunk)}`;
        changed += res.count;
      }
    }
    await audit({ actorId, action: `draw.assign.${mode}`, entity: "draw_category", entityId: categoryId, after: { requested: uniq.length, changed, skippedNoTicket: skipped, includedNoTicket }, ip }, tx);
    return { changed, noTicket: skipped };
  });
}

/** Set kategori undian satu karyawan di satu event (dari tombol "Ubah" per baris Data Karyawan). */
export async function setEmployeeDraws(ident: string, eventId: string, categoryIds: string[], actorId: string, ip?: string) {
  return sql.begin(async (tx) => {
    const valid = (await tx<{ id: string }[]>`SELECT id FROM draw_categories WHERE event_id = ${eventId}`).map((r) => r.id);
    const want = categoryIds.filter((c) => valid.includes(c));
    const before = (await tx<{ category_id: string }[]>`
      SELECT d.category_id FROM draw_eligibility d JOIN draw_categories c ON c.id = d.category_id
      WHERE d.ident = ${ident} AND c.event_id = ${eventId}`).map((r) => r.category_id);
    if (valid.length) await tx`DELETE FROM draw_eligibility WHERE ident = ${ident} AND category_id IN ${tx(valid)}`;
    if (want.length) await tx`INSERT INTO draw_eligibility ${tx(want.map((c) => ({ category_id: c, ident, created_by: actorId })), "category_id", "ident", "created_by")}`;
    await audit({ actorId, action: "draw.assign.employee", entity: "employee", entityId: ident, before, after: want, ip }, tx);
    return want;
  });
}

/** Kategori undian per karyawan (untuk kolom "Undian" di Data Karyawan). */
export async function drawMapFor(eventId: string, idents: string[]) {
  const map: Record<string, string[]> = {};
  const winners: Record<string, string> = {};
  if (!idents.length) return { map, winners };
  const rows = await sql<{ ident: string; category_id: string }[]>`
    SELECT d.ident, d.category_id FROM draw_eligibility d JOIN draw_categories c ON c.id = d.category_id
    WHERE c.event_id = ${eventId} AND d.ident IN ${sql(idents)}
    ORDER BY c.sort_order`;
  for (const r of rows) (map[r.ident] ??= []).push(r.category_id);
  const won = await sql<{ ident: string; category_id: string }[]>`SELECT ident, category_id FROM draw_winners WHERE event_id = ${eventId} AND ident IN ${sql(idents)}`;
  for (const w of won) winners[w.ident] = w.category_id;
  return { map, winners };
}

// ---------------------------------------------------------------------------
// Layar undian
// ---------------------------------------------------------------------------

/** Teks yang diputar di slot: NIK karyawan (tanpa titik); NIK KTP tidak ditampilkan utuh → 6 digit terakhir. */
export function reelSource(nik: string | null, nikKtp: string | null): string {
  if (nik) return nik;
  return nikKtp ? nikKtp.slice(-6) : "";
}


export async function stageData(categoryId: string) {
  const cat = await getCategory(categoryId);
  const sources = await sql<{ nik: string | null; nik_ktp: string | null }[]>`
    SELECT e.nik, e.nik_ktp FROM draw_eligibility d JOIN employees e ON e.ident = d.ident
    WHERE d.category_id = ${categoryId}`;
  const [categories, winners] = await Promise.all([listDrawCategories(cat.event_id), listWinners(cat.event_id)]);
  return {
    category: cat,
    prizes: categories.find((c) => c.id === categoryId)?.prizes ?? [],
    categories: categories.map((c) => ({ id: c.id, name: c.name, is_grand: c.is_grand, pool: c.pool, winners: c.winners })),
    stats: categories.find((c) => c.id === categoryId)!,
    layout: buildLayout(sources.map((s) => reelSource(s.nik, s.nik_ktp))),
    winners: winners.map(publicWinner),
  };
}

export const publicWinner = (w: DrawWinner) => ({ ...w, nik: displayNik(w.nik) });

export async function listWinners(eventId: string) {
  return sql<DrawWinner[]>`
    SELECT w.id, w.category_id, c.name AS category_name, w.ident, w.nik, w.name, w.dept, w.prize, w.prize_id, w.drawn_at
    FROM draw_winners w JOIN draw_categories c ON c.id = w.category_id
    WHERE w.event_id = ${eventId}
    ORDER BY w.drawn_at DESC`;
}

/** Undi satu pemenang. Diserialkan per event (advisory lock) agar dua layar tidak memenangkan orang yang sama. */
export async function drawWinner(categoryId: string, prizeId: string | null, prizeText: string, actorId: string, ip?: string) {
  return sql.begin(async (tx) => {
    const cat = await getCategory(categoryId, tx);
    await tx`SELECT pg_advisory_xact_lock(hashtext(${"draw:" + cat.event_id}))`;
    // Kategori yang punya daftar hadiah: admin wajib memilih hadiah yang masih tersisa.
    const prizes = (await prizesFor([categoryId], tx))[categoryId] ?? [];
    let prize: DrawPrize | null = null;
    if (prizes.length) {
      prize = prizes.find((p) => p.id === prizeId) ?? null;
      if (!prize) throw new ApiError(400, "PRIZE_REQUIRED", "Pilih hadiah yang akan diundi.");
      if (prize.won >= prize.quantity) throw new ApiError(409, "PRIZE_EMPTY", `Hadiah "${prize.name}" sudah habis (${prize.quantity} unit).`);
    }
    const pool = await tx<{ ident: string; nik: string | null; nik_ktp: string | null; name: string; dept: string }[]>`
      SELECT e.ident, e.nik, e.nik_ktp, e.name, e.dept
      FROM draw_eligibility d JOIN employees e ON e.ident = d.ident
      WHERE d.category_id = ${categoryId}
        AND NOT EXISTS (SELECT 1 FROM draw_winners w WHERE w.event_id = ${cat.event_id} AND w.ident = d.ident)`;
    if (!pool.length) throw new ApiError(409, "POOL_EMPTY", "Semua peserta di kategori ini sudah mendapat hadiah (atau belum ada peserta).");
    const w = pool[randomInt(pool.length)];
    const finalPrize = (prize?.name ?? prizeText).slice(0, 120);
    const [row] = await tx<{ id: string; drawn_at: Date }[]>`
      INSERT INTO draw_winners (event_id, category_id, ident, nik, name, dept, prize, prize_id, drawn_by)
      VALUES (${cat.event_id}, ${categoryId}, ${w.ident}, ${w.nik ?? w.nik_ktp}, ${w.name}, ${w.dept}, ${finalPrize}, ${prize?.id ?? null}, ${actorId})
      RETURNING id, drawn_at`;
    await audit({ actorId, action: "draw.winner", entity: "draw_category", entityId: categoryId, after: { ident: w.ident, name: w.name, prize: finalPrize, poolSize: pool.length }, ip }, tx);
    return {
      winner: publicWinner({
        id: row.id,
        category_id: categoryId,
        category_name: cat.name,
        ident: w.ident,
        nik: w.nik ?? w.nik_ktp,
        name: w.name,
        dept: w.dept,
        prize: finalPrize,
        prize_id: prize?.id ?? null,
        drawn_at: row.drawn_at,
      }),
      source: reelSource(w.nik, w.nik_ktp),
    };
  });
}

/** Reset pemenang satu kategori (mis. masih uji coba) — pemenangnya kembali jadi peserta. */
export async function resetWinners(categoryId: string, actorId: string, ip?: string) {
  const cat = await getCategory(categoryId);
  const del = await sql<{ ident: string; name: string }[]>`DELETE FROM draw_winners WHERE category_id = ${categoryId} RETURNING ident, name`;
  await audit({ actorId, action: "draw.reset", entity: "draw_category", entityId: categoryId, before: { category: cat.name, winners: del }, ip });
  return del.length;
}

/** Batalkan satu pemenang (kembali ke pool). */
export async function removeWinner(id: string, actorId: string, ip?: string) {
  const [w] = await sql`DELETE FROM draw_winners WHERE id = ${id} RETURNING category_id, ident, name, prize`;
  if (!w) throw new ApiError(404, "NOT_FOUND", "Pemenang tidak ditemukan.");
  await audit({ actorId, action: "draw.winner.remove", entity: "draw_winner", entityId: id, before: w, ip });
}
