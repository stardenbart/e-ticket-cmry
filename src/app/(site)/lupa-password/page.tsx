import { authMetadata } from "@/lib/bk3n/auth-theme";
import Link from "next/link";
import { AuthShell } from "@/components/site/auth-shell";
import { ForgotForm } from "./forgot-form";

export const generateMetadata = () => authMetadata("Lupa Password");

export default function ForgotPage() {
  return (
    <AuthShell
      title="Atur ulang password"
      subtitle={
        <>
          Ingat passwordmu?{" "}
          <Link href="/login" className="font-semibold text-cimory-blue hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <ForgotForm />
    </AuthShell>
  );
}
