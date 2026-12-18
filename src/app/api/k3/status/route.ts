import { json, route } from "@/lib/http";
import { k3Status } from "@/lib/k3/teaser";

export const dynamic = "force-dynamic";

/** GET /api/k3/status — publik: fase teaser Bulan K3 + waktu rilis (jam server). */
export const GET = route(async () => json(await k3Status()));
