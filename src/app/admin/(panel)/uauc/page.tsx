import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { UaucAdmin } from "@/components/admin/uauc-admin";

export const metadata: Metadata = { title: "Validasi UAUC" };

export default async function Page() {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return <UaucAdmin />;
}
