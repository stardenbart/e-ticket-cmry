"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Spinner } from "@/components/ui";
import { api, ClientApiError } from "@/lib/client-api";
import { PasswordInput } from "@/components/site/password-input";

export function GantiPasswordForm({ next }: { next: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setErr("Password minimal 8 karakter.");
    if (password !== confirm) return setErr("Konfirmasi password tidak sama.");
    setBusy(true);
    setErr(null);
    try {
      await api("/api/auth/change-password", { json: { password } });
      router.push(next);
      router.refresh();
    } catch (e) {
      setErr(e instanceof ClientApiError ? e.message : "Gagal mengganti password.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Password baru" htmlFor="new-password" hint="Minimal 8 karakter.">
        <PasswordInput id="new-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Ulangi password baru" htmlFor="confirm-password">
        <PasswordInput id="confirm-password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      {err && <Alert tone="red">{err}</Alert>}
      <Button type="submit" disabled={busy || !password || !confirm} className="w-full">
        {busy && <Spinner />} Simpan & lanjutkan
      </Button>
    </form>
  );
}
