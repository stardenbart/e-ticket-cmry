import type { Metadata } from "next";
import { Dashboard } from "@/components/admin/dashboard";

export const metadata: Metadata = { title: { absolute: "Dashboard · CMD Event 2027" } };

export default function Page() {
  return <Dashboard />;
}
