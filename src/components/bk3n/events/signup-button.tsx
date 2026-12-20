"use client";

import { useState } from "react";
import { api, ClientApiError } from "@/lib/client-api";

/** Daftar / batal event dengan satu ketukan. Tanpa sesi: arahkan ke login lalu kembali ke kartu ini. */
export function SignupButton({ eventKey, initial, count: initialCount, signedIn }: { eventKey: string; initial: boolean; count: number; signedIn: boolean }) {
  const [on, setOn] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <div className="k3e-act">
        <a className="k3e-btn" href={`/login?next=${encodeURIComponent(`/event#${eventKey}`)}`}>
          Masuk untuk daftar
        </a>
        <CountLine n={count} />
      </div>
    );
  }

  async function toggle() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ signedUp: boolean; count: number }>(`/api/k3-events/${eventKey}/signup`, { method: on ? "DELETE" : "POST" });
      setOn(r.signedUp);
      setCount(r.count);
    } catch (x) {
      setErr(x instanceof ClientApiError ? x.message : "Gagal menyimpan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="k3e-act">
      {on ? (
        <>
          <span className="k3e-done" role="status">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Terdaftar
          </span>
          <button type="button" className="k3e-undo" onClick={toggle} disabled={busy}>
            Batal daftar
          </button>
        </>
      ) : (
        <button type="button" className="k3e-btn" onClick={toggle} disabled={busy} aria-busy={busy}>
          Daftar
        </button>
      )}
      <CountLine n={count} />
      {err && (
        <p className="k3e-err" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

const CountLine = ({ n }: { n: number }) => <p className="k3e-count">{n > 0 ? `${n.toLocaleString("id-ID")} orang terdaftar` : "Jadilah pendaftar pertama"}</p>;
