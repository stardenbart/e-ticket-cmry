-- Bulan K3: pendaftaran event yang perlu daftar (Fun Walk, First Aid Trials). Satu baris per orang per event.
CREATE TABLE k3_event_signups (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_key  text NOT NULL CHECK (event_key IN ('fun-walk', 'first-aid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_key)
);
CREATE INDEX k3_event_signups_event_idx ON k3_event_signups (event_key, created_at);
