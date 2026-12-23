import { authMetadata } from "@/lib/bk3n/auth-theme";
import { requirePageUser } from "@/lib/auth";
import { AuthShell, safeNext } from "@/components/site/auth-shell";
import { GantiPasswordForm } from "./ganti-password-form";

export const dynamic = "force-dynamic";
export const generateMetadata = () => authMetadata("Ganti Password");

export default async function GantiPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageUser(undefined, "/login", { skipPasswordGate: true });
  const sp = await searchParams;
  const next = safeNext(sp.next, "/tiket-saya");
  return (
    <AuthShell title="Ganti passwordmu" subtitle="Demi keamanan, atur password baru sebelum melanjutkan.">
      <GantiPasswordForm next={next} />
    </AuthShell>
  );
}
