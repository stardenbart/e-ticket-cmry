import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { K3Teaser } from "@/components/admin/k3-teaser";

export const metadata: Metadata = { title: "Bulan K3" };

export default async function Page() {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return <K3Teaser />;
}
