import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { DrawAdmin } from "@/components/admin/draw-admin";

export const metadata: Metadata = { title: "Undian Doorprize" };

export default async function Page() {
  await requirePageUser(["EVENT_ADMIN", "SUPER_ADMIN"], "/admin/login");
  return <DrawAdmin />;
}
