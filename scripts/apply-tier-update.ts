// Terapkan pembaruan tier tiket / kategori karyawan / ukuran baju / email dari file rencana (JSON).
// Semua dalam SATU transaksi (semua berhasil atau tidak sama sekali). TIDAK mengirim / mengantrekan email apa pun —
// email karyawan tanpa akun hanya disimpan (employees.email) untuk dikirim manual oleh admin di Data Karyawan.
//
//   node --import tsx scripts/apply-tier-update.ts <plan.json> [--dry-run] [--event=mooniverse-2026]
//
// plan.json: [{ name, ident?, create?: { nik, dept, category }, category?, ticket?, size?, email? }]
//   ident   = kunci karyawan yang sudah ada (NIK karyawan / NIK KTP)
//   create  = karyawan baru (ident = create.nik)
//   ticket  = nama kategori tiket tujuan (dicocokkan tanpa emoji/huruf besar), mis. "VIP Pass", "Neon Festival"
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { audit } from "@/lib/audit";
import { setRemaining } from "@/lib/quota";
import { nikIdentityHash } from "@/lib/employees";
import { nameKey, SHIRT_SIZES } from "@/lib/employee-shared";

type Entry = {
  name: string;
  ident?: string;
  create?: { nik: string; dept: string; category: "CMD" | "OS" | "VIP" };
  category?: "CMD" | "OS" | "VIP";
  ticket?: string;
  size?: string;
  email?: string;
};

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
const slug = args.find((a) => a.startsWith("--event="))?.slice(8) ?? "mooniverse-2026";
const SOURCE = "Database Ukuran Baju Employee Gathering 2026.xlsx";
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

class DryRun extends Error {}

async function main() {
  if (!file) throw new Error("Pakai: apply-tier-update.ts <plan.json> [--dry-run]");
  const plan = JSON.parse(readFileSync(file, "utf8")) as Entry[];
  const [ev] = await sql<{ id: string; name: string }[]>`SELECT id, name FROM events WHERE slug = ${slug}`;
  if (!ev) throw new Error(`Event ${slug} tidak ditemukan`);
  const cats = await sql<{ id: string; name: string }[]>`SELECT id, name FROM ticket_categories WHERE event_id = ${ev.id}`;
  const catByName = (n: string) => cats.find((c) => norm(c.name) === norm(n) || norm(c.name).startsWith(norm(n)));
  const touched = new Set<string>();
  const log: string[] = [];
  const stats = { created: 0, category: 0, ticketNew: 0, ticketMoved: 0, size: 0, email: 0, unchanged: 0 };

  try {
    await sql.begin(async (tx) => {
      for (const p of plan) {
        const ident = p.create?.nik ?? p.ident;
        if (!ident) throw new Error(`Entri tanpa ident: ${p.name}`);
        const changes: string[] = [];
        let [emp] = await tx<{ ident: string; name: string; dept: string; category: string; email: string | null }[]>`
          SELECT ident, name, dept, category, email FROM employees WHERE ident = ${ident}`;
        if (!emp) {
          if (!p.create) throw new Error(`Karyawan ${ident} (${p.name}) tidak ditemukan`);
          [emp] = await tx<{ ident: string; name: string; dept: string; category: string; email: string | null }[]>`
            INSERT INTO employees (nik, name, name_key, dept, category)
            VALUES (${p.create.nik}, ${p.name}, ${nameKey(p.name)}, ${p.create.dept}, ${p.create.category})
            RETURNING ident, name, dept, category, email`;
          changes.push(`karyawan baru (${p.create.category}, ${p.create.dept})`);
          stats.created++;
        }
        if (p.category && p.category !== emp.category) {
          await tx`UPDATE employees SET category = ${p.category} WHERE ident = ${ident}`;
          changes.push(`kategori ${emp.category}→${p.category}`);
          stats.category++;
        }
        const [acct] = await tx<{ id: string; email: string; verified: boolean }[]>`
          SELECT id, email, (email_verified_at IS NOT NULL AND disabled_at IS NULL) AS verified FROM users WHERE nik = ${ident}`;
        if (p.email) {
          if (acct) changes.push(`akun sudah ada (${acct.email}) — email file tidak dipakai`);
          else if ((emp.email ?? "").toLowerCase() !== p.email.toLowerCase()) {
            await tx`UPDATE employees SET email = ${p.email.toLowerCase()} WHERE ident = ${ident}`;
            changes.push(`email disimpan ${p.email.toLowerCase()} (kirim manual)`);
            stats.email++;
          }
        }

        const [held] = await tx<{ id: string; category_id: string; shirt_size: string | null; status: string }[]>`
          SELECT id, category_id, shirt_size, status FROM tickets
          WHERE event_id = ${ev.id} AND status IN ('ACTIVE','CHECKED_IN')
            AND (nik = ${ident} ${acct ? tx`OR user_id = ${acct.id}` : tx``})
          ORDER BY issued_at LIMIT 1 FOR UPDATE`;
        const size = p.size && (SHIRT_SIZES as readonly string[]).includes(p.size) ? p.size : null;
        if (p.size && !size) throw new Error(`Ukuran baju tidak valid untuk ${p.name}: ${p.size}`);
        const target = p.ticket ? catByName(p.ticket) : undefined;
        if (p.ticket && !target) throw new Error(`Kategori tiket "${p.ticket}" tidak ada di ${ev.name}`);

        let ticketId = held?.id ?? null;
        if (target && !held) {
          const [c] = await tx<{ quota: number; claimed: number }[]>`SELECT quota, claimed FROM ticket_categories WHERE id = ${target.id} FOR UPDATE`;
          await tx`UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1 WHERE id = ${target.id}`;
          const [t] = await tx<{ id: string }[]>`
            INSERT INTO tickets (event_id, category_id, user_id, identity_hash, holder_name, id_type, id_last4, nik, dept, shirt_size, status, idempotency_key, category_locked)
            VALUES (${ev.id}, ${target.id}, ${acct?.verified ? acct.id : null}, ${nikIdentityHash(ident)}, ${emp.name}, 'NIK', ${ident.slice(-4)}, ${ident}, ${emp.dept},
                    ${size}, 'ACTIVE', ${randomUUID()}, true)
            RETURNING id`;
          ticketId = t.id;
          touched.add(target.id);
          changes.push(`tiket baru ${target.name}${size ? ` (${size})` : ""}${c.claimed >= c.quota ? " — kuota dinaikkan" : ""}`);
          stats.ticketNew++;
        } else if (target && held && held.category_id !== target.id) {
          await tx`UPDATE ticket_categories SET quota = GREATEST(quota, claimed + 1), claimed = claimed + 1, version = version + 1 WHERE id = ${target.id}`;
          await tx`UPDATE ticket_categories SET claimed = GREATEST(claimed - 1, 0), version = version + 1 WHERE id = ${held.category_id}`;
          await tx`UPDATE tickets SET category_id = ${target.id}, category_locked = true WHERE id = ${held.id}`;
          touched.add(target.id);
          touched.add(held.category_id);
          changes.push(`tiket ${cats.find((c) => c.id === held.category_id)?.name}→${target.name}`);
          stats.ticketMoved++;
        } else if (target && held) {
          await tx`UPDATE tickets SET category_locked = true WHERE id = ${held.id}`;
        }
        if (size && held && held.shirt_size !== size) {
          await tx`UPDATE tickets SET shirt_size = ${size} WHERE id = ${held.id}`;
          changes.push(`baju ${held.shirt_size ?? "-"}→${size}`);
          stats.size++;
        } else if (size && !held && !target) {
          changes.push(`(belum punya tiket — ukuran ${size} tidak disimpan)`);
        }

        if (!changes.length) stats.unchanged++;
        else
          await audit(
            { actorId: null, action: "employee.tier_update_import", entity: "employee", entityId: ident, after: { name: emp.name, ticket_id: ticketId, changes, source: SOURCE } },
            tx,
          );
        log.push(`${changes.length ? "UBAH" : "SAMA"} | ${ident} | ${emp.name} | ${changes.join("; ") || "-"}`);
      }
      if (dryRun) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }
  console.log(log.join("\n"));
  console.log(`\n${dryRun ? "DRY-RUN (tidak ada yang disimpan)" : "DITERAPKAN"} — ${JSON.stringify(stats)}`);
  if (!dryRun) {
    for (const id of touched) {
      const [c] = await sql<{ quota: number; claimed: number }[]>`SELECT quota, claimed FROM ticket_categories WHERE id = ${id}`;
      if (c) await setRemaining(id, c.quota, c.claimed);
    }
  }
  await sql.end();
}

main().catch(async (e) => {
  console.error("GAGAL:", e instanceof Error ? e.message : e);
  await sql.end();
  process.exit(1);
});
