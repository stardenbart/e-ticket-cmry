-- Bulan K3: bonus streak harian (Senin–Sabtu) masuk ledger poin sebagai segmen sendiri.
INSERT INTO point_segments (segment, label, weight) VALUES ('STREAK', 'Bonus Streak', 1) ON CONFLICT (segment) DO NOTHING;
