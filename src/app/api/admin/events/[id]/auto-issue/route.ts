import { z } from "zod";
import { body, clientIp, json, route, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { autoIssueSummary, planAutoIssue, runAutoIssue } from "@/lib/admin/auto-issue";

export const dynamic = "force-dynamic";
const uuid = z.string().uuid();

/** GET /api/admin/events/:id/auto-issue — karyawan yang belum bertiket + sisa slot tiap kategori tiket. */
export const GET = route<{ id: string }>(async (_req, ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!uuid.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  return json(await autoIssueSummary(id));
});

const schema = z.object({
  categoryIds: z.array(uuid).min(1, "Pilih minimal satu kategori tiket.").max(50),
  employeeCategories: z.array(z.enum(["CMD", "OS", "VIP"])).min(1, "Pilih minimal satu kategori karyawan."),
  includeNoAccount: z.boolean().default(true),
  /** true = hanya pratinjau pembagian, tidak menyimpan apa pun */
  dryRun: z.boolean().default(true),
});

/** POST /api/admin/events/:id/auto-issue — pratinjau (dryRun) atau terbitkan tiket otomatis massal. */
export const POST = route<{ id: string }>(async (req, ctx) => {
  const u = await requireAdmin();
  const { id } = await ctx.params;
  if (!uuid.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Event tidak ditemukan.");
  const d = await body(req, schema);
  const opts = { eventId: id, categoryIds: d.categoryIds, employeeCategories: d.employeeCategories, includeNoAccount: d.includeNoAccount };
  if (d.dryRun) {
    const p = await planAutoIssue(opts);
    return json({
      total: p.total,
      allocation: p.allocation.map((a) => ({
        categoryId: a.categoryId,
        name: a.name,
        remaining: a.remaining,
        count: a.assigned.length,
        withAccount: a.assigned.filter((x) => x.user_id).length,
        byEmployeeCategory: countBy(a.assigned.map((x) => x.category)),
        sample: a.assigned.slice(0, 8).map((x) => `${x.name} (${x.category})`),
      })),
      unassigned: { count: p.unassigned.length, sample: p.unassigned.slice(0, 20).map((x) => `${x.name} (${x.category})`) },
    });
  }
  return json({ ok: true, ...(await runAutoIssue(opts, u.id, clientIp(req))) });
});

function countBy(xs: string[]) {
  const m: Record<string, number> = {};
  for (const x of xs) m[x] = (m[x] ?? 0) + 1;
  return m;
}
