// Sinkronkan tiket terbit otomatis untuk semua karyawan yang berhak (mis. VIP → VIP Pass):
// terbitkan yang belum punya, upgrade tiket kategori lain (+ email "diupgrade"), tautkan ke akun yang sudah ada.
// Jalankan di container: node --import tsx scripts/sync-auto-tickets.ts
import { sql } from "@/lib/db";
import { redis } from "@/lib/redis";
import { syncAllAutoTickets } from "@/lib/admin/manual-ticket";

async function main() {
  const r = await syncAllAutoTickets();
  console.log(JSON.stringify(r));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 });
    redis.disconnect();
  });
