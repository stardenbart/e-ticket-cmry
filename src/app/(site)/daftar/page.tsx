import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthShell, safeNext } from "@/components/site/auth-shell";
import { RegisterForm } from "./register-form";
import { GoogleButton, OrDivider } from "@/components/site/google-button";
import { env } from "@/lib/env";
import { authUsesK3Theme } from "@/lib/bk3n/auth-theme";
import { K3Auth } from "@/components/bk3n/auth/k3-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daftar" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next, "/");
  if (await currentUser()) redirect(next);
  if (await authUsesK3Theme()) {
    return (
      <K3Auth mode="daftar" next={next} title="Daftar dengan NIK">
        {env.GOOGLE_ENABLED && (
          <>
            <GoogleButton next={next} label="Daftar dengan Google" />
            <OrDivider />
          </>
        )}
        <RegisterForm next={next} />
      </K3Auth>
    );
  }
  return (
    <AuthShell
      title="Daftar dengan NIK"
      subtitle={
        <>
          Sudah punya akun?{" "}
          <Link href={`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-cimory-blue hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      {env.GOOGLE_ENABLED && (
        <>
          <GoogleButton next={next} label="Daftar dengan Google" />
          <OrDivider />
        </>
      )}
      <RegisterForm next={next} />
    </AuthShell>
  );
}
