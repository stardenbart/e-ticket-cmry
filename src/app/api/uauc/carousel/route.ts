import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { carouselItems } from "@/lib/bk3n/uauc-admin";

export const dynamic = "force-dynamic";

/** GET /api/uauc/carousel — laporan pilihan HSE yang sedang tayang (khusus karyawan yang login). */
export const GET = route(async () => {
  await requireUser();
  return json({ items: await carouselItems() }, { headers: { "cache-control": "private, no-store" } });
});
