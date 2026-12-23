import { body, clientIp, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { deptSettings, deptSettingsSchema, saveDeptSettings } from "@/lib/bk3n/uauc-report";

export const dynamic = "force-dynamic";

/** GET /api/admin/uauc/depts — departemen laporan (STD/bulan, jumlah karyawan) + pemetaan dept Data Karyawan. */
export const GET = route(async () => {
  await requireAdmin();
  return json(await deptSettings());
});

/** PUT /api/admin/uauc/depts — simpan seluruh daftar departemen laporan & pemetaannya. */
export const PUT = route(async (req) => {
  const u = await requireAdmin();
  const d = await body(req, deptSettingsSchema, { maxBytes: 200_000 });
  return json(await saveDeptSettings(d, u.id, clientIp(req)));
});
