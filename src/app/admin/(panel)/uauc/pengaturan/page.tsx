import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { UaucSettings } from "@/components/admin/uauc-settings";

export const metadata: Metadata = { title: "Pengaturan UAUC" };

export default async function Page() {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return <UaucSettings />;
}
