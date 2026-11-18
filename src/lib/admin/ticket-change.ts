// Admin mengubah kategori tiket (mis. VIP Pass → Neon Festival) dan/atau ukuran baju pemegangnya.
// QR tidak berubah (versi tetap) — kategori tidak tertanam di QR; manifest scanner ikut terbarui saat sinkron.
// Kategori pilihan admin dikunci (category_locked) agar upgrade otomatis VIP Pass tidak membatalkannya.
import { sql } from "../db";
import { ApiError } from "../http";
import { audit } from "../audit";
import { enqueue } from "../outbox";
import { setRemaining } from "../quota";
import type { ShirtSize } from "../employee-shared";

export async function updateTicketByAdmin(opts: {
  ticketId: string;
  /** kategori baru (undefined = tidak diubah) */
  categoryId?: string;
  /** ukuran baju baru (undefined = tidak diubah, null = dikosongkan) */
  shirtSize?: ShirtSize | null;
  /** kirim ulang email tiket ke pemegang setelah diubah */
  notify: boolean;
  reason: string;
  actorId: string;
  ip?: string;
}) {
  const touched: string[] = [];
  const out = await sql.begin(async (tx) => {
    const [t] = await tx<{ id: string; event_id: string; category_id: string; status: string; shirt_size: string | null; user_id: string | null; category_name: string }[]>`
      SELECT t.id, t.event_id, t.category_id, t.status, t.shirt_size, t.user_id, c.name AS category_name
      FROM tickets t JOIN ticket_categories c ON c.id = t.category_id WHERE t.id = ${opts.ticketId} FOR UPDATE OF t`;
    if (!t) throw new ApiError(404, "NOT_FOUND", "Tiket tidak ditemukan.");
    if (t.status !== "ACTIVE" && t.status !== "CHECKED_IN") throw new ApiError(409, "NOT_ACTIVE", "Hanya tiket aktif / sudah check-in yang bisa diubah.");

    const before = { category: t.category_name, shirt_size: t.shirt_size };
    let category = t.category_name;
    let quotaRaised: { from: number; to: number } | null = null;
    const moving = !!opts.categoryId && opts.categoryId !== t.category_id;
    if (moving) {
      // Kunci kedua kategori berurutan id agar tidak deadlock dengan transaksi lain.
      const ids = [t.category_id, opts.categoryId!].sort();
      const cats = await tx<{ id: string; event_id: string; name: string; quota: number; claimed: number }[]>`
        SELECT id, event_id, name, quota, claimed FROM ticket_categories WHERE id IN ${tx(ids)} ORDER BY id FOR UPDATE`;
      const to = cats.find((c) => c.id === opts.categoryId);
      if (!to || to.event_id !== t.event_id) throw new ApiError(400, "BAD_CATEGORY", "Kategori tujuan tidak ada di event yang sama.");
      // Kategori tujuan penuh → kuota dinaikkan 1 (keputusan admin), sama seperti terbitkan tiket manual.
      const [c] = await tx<{ quota: number }[]>`
        UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1
        WHERE id = ${to.id} RETURNING quota`;
      if (c.quota !== to.quota) quotaRaised = { from: to.quota, to: c.quota };
      await tx`UPDATE ticket_categories SET claimed = GREATEST(claimed - 1, 0), version = version + 1 WHERE id = ${t.category_id}`;
      await tx`UPDATE tickets SET category_id = ${to.id}, category_locked = true WHERE id = ${t.id}`;
      touched.push(to.id, t.category_id);
      category = to.name;
    }
    const sizeChanged = opts.shirtSize !== undefined && opts.shirtSize !== t.shirt_size;
    if (sizeChanged) await tx`UPDATE tickets SET shirt_size = ${opts.shirtSize ?? null} WHERE id = ${t.id}`;
    if (!moving && !sizeChanged) return { changed: false, category, emailed: false };

    const emailed = opts.notify && t.status === "ACTIVE" && !!t.user_id;
    if (emailed) {
      await tx`UPDATE tickets SET email_status = 'PENDING' WHERE id = ${t.id}`;
      await enqueue("TICKET_RESEND", { ticketId: t.id }, tx);
    }
    await audit(
      {
        actorId: opts.actorId,
        action: "ticket.update_by_admin",
        entity: "ticket",
        entityId: t.id,
        before,
        after: { category, shirt_size: sizeChanged ? opts.shirtSize ?? null : t.shirt_size, reason: opts.reason, quota_raised: quotaRaised, emailed },
        ip: opts.ip,
      },
      tx,
    );
    return { changed: true, category, emailed, quotaRaised };
  });
  for (const id of touched) {
    const [c] = await sql<{ quota: number; claimed: number }[]>`SELECT quota, claimed FROM ticket_categories WHERE id = ${id}`;
    if (c) await setRemaining(id, c.quota, c.claimed);
  }
  return out;
}
