import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { AdminShell } from "@/components/admin/sidebar";

export const metadata: Metadata = { title: { default: "Panel Admin · CMD Event 2027", template: "%s · CMD Event 2027" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return (
    <AdminShell superAdmin={u.role === "SUPER_ADMIN"} name={u.full_name} email={u.email}>
      {children}
    </AdminShell>
  );
}
