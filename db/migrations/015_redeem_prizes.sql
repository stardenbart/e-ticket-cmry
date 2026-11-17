-- 1) Dua sesi scan di venue:
--    REDEEM  : penukaran wristband & merch (tiket tetap ACTIVE, redeemed_at terisi)
--    CHECKIN : masuk venue (status CHECKED_IN, checked_in_at = urutan kehadiran)
ALTER TABLE tickets
  ADD COLUMN redeemed_at   timestamptz,
  ADD COLUMN redeemed_gate text,
  ADD COLUMN redeemed_by   uuid REFERENCES users(id);
ALTER TABLE checkins ADD COLUMN kind text NOT NULL DEFAULT 'CHECKIN' CHECK (kind IN ('REDEEM', 'CHECKIN'));
CREATE INDEX checkins_ticket_kind_idx ON checkins (ticket_id, kind);
-- Urutan kehadiran (peringkat check-in) per event.
CREATE INDEX tickets_checkin_order_idx ON tickets (event_id, checked_in_at, id) WHERE status = 'CHECKED_IN';

-- 2) Hadiah per kategori undian: nama + jumlah unit tersedia. Pemenang mencatat hadiah yang didapat.
CREATE TABLE draw_prizes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES draw_categories(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  quantity    int NOT NULL CHECK (quantity BETWEEN 1 AND 10000),
  sort_order  int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX draw_prizes_category_idx ON draw_prizes (category_id, sort_order);
ALTER TABLE draw_winners ADD COLUMN prize_id uuid REFERENCES draw_prizes(id) ON DELETE SET NULL;
CREATE INDEX draw_winners_prize_idx ON draw_winners (prize_id);

-- Hadiah default lama (draw_categories.prize) → satu baris hadiah; jumlah = pemenang yang sudah ada (min. 1).
INSERT INTO draw_prizes (category_id, name, quantity)
SELECT c.id, c.prize, GREATEST(1, (SELECT count(*) FROM draw_winners w WHERE w.category_id = c.id))
FROM draw_categories c WHERE c.prize <> '';
UPDATE draw_winners w SET prize_id = p.id
FROM draw_prizes p WHERE p.category_id = w.category_id AND p.name = w.prize;
