// Terbitkan satu tiket manual dari command line (mis. karyawan yang belum punya akun) tanpa lewat UI admin.
// Jalankan di container: node --import tsx scripts/issue-ticket.ts --ident=<NIK/KTP> --category=<categoryId>
//   --reason="..." --actor=<email admin> [--shirt=<S|M|L|XL|XXL>] [--event=<eventId>] [--dry-run]
// --shirt opsional: kosong = NULL (sama seperti tiket terbit otomatis), diisi belakangan lewat Koreksi NIK bila perlu.
import { sql } from "@/lib/db";
import { redis } from "@/lib/redis";
import { issueTicketByAdmin } from "@/lib/admin/manual-ticket";

function arg(name: string): string | undefined {
  const p = `--${name}=`;
  return process.argv.find((a) => a.startsWith(p))?.slice(p.length);
}

async function main() {
  const ident = arg("ident");
  const categoryId = arg("category");
  const shirtSize = (arg("shirt") as "S" | "M" | "L" | "XL" | "XXL" | undefined) ?? null;
  const reason = arg("reason");
  const actorEmail = arg("actor");
  const eventIdArg = arg("event");
  const dryRun = process.argv.includes("--dry-run");
  if (!ident || !categoryId || !reason || !actorEmail) {
    console.error('Wajib: --ident= --category= --reason="..." --actor=<email admin SUPER_ADMIN/EVENT_ADMIN> [--shirt=S|M|L|XL|XXL]');
    process.exitCode = 1;
    return;
  }

  const [actor] = await sql<{ id: string; role: string }[]>`SELECT id, role FROM users WHERE email = ${actorEmail}`;
  if (!actor || !["SUPER_ADMIN", "EVENT_ADMIN"].includes(actor.role)) throw new Error(`Akun admin "${actorEmail}" tidak ditemukan / bukan admin.`);
  const [cat] = await sql<{ id: string; event_id: string; name: string }[]>`SELECT id, event_id, name FROM ticket_categories WHERE id = ${categoryId}`;
  if (!cat) throw new Error(`Kategori tiket "${categoryId}" tidak ditemukan.`);
  if (eventIdArg && eventIdArg !== cat.event_id) throw new Error(`--event=${eventIdArg} tidak cocok dengan event kategori ini (${cat.event_id}).`);

  if (dryRun) {
    console.log(`[dry-run] akan menerbitkan tiket "${cat.name}" untuk ident=${ident}, baju=${shirtSize}, alasan="${reason}", oleh=${actorEmail}`);
    return;
  }
  const r = await issueTicketByAdmin({ eventId: cat.event_id, categoryId: cat.id, ident, shirtSize, phone: null, reason, actorId: actor.id, ip: "script:issue-ticket" });
  console.log(JSON.stringify(r));
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 });
    redis.disconnect();
  });
