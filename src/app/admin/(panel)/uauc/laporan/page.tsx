import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { UaucReportView } from "@/components/admin/uauc-report-view";

export const metadata: Metadata = { title: "Laporan UAUC" };

export default async function Page() {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return <UaucReportView />;
}
