import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { isUaucOpen, listMyReports, reporterProfile, uaucSettings, type MyReport } from "@/lib/bk3n/uauc";
import { UaucForm } from "@/components/bk3n/uauc-form";
import { IconCamera, IconHazard, IconMapPin, IconPerson } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Daily UAUC · Bulan K3 Nasional 2027" } };
export const viewport: Viewport = { themeColor: "#101D32" };

const STATUS: Record<MyReport["status"], [string, string]> = {
  OPEN: ["Open", "bg-[#f4e8d3]/15 text-[var(--or-ivory)]"],
  IN_PROGRESS: ["In-progress", "bg-[var(--or-yellow)]/20 text-[var(--or-yellow)]"],
  CLOSED: ["Closed", "bg-[#7fc2b3]/20 text-[#a5e0d2]"],
};
const VALIDITY: Record<MyReport["validity"], [string, string]> = {
  PENDING: ["Menunggu validasi", "text-[var(--or-ivory)]/70"],
  VALID: ["Valid", "text-[#a5e0d2]"],
  INVALID: ["Tidak valid", "text-[#f2a08f]"],
};
const fmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function UaucPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const u = await requirePageUser();
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const [profile, settings, mine] = await Promise.all([reporterProfile(u.id), uaucSettings(), listMyReports(u.id, page)]);
  const open = isUaucOpen(settings);
  const pages = Math.max(1, Math.ceil(mine.total / mine.pageSize));

  return (
    <div className="theme-order or-page mx-auto max-w-3xl px-3 pb-20 pt-24 sm:pt-28">
      <header className="flex items-end justify-between gap-4 px-1">
        <div>
          <h1 className="or-display or-title text-[3.2rem] text-[var(--or-ivory)] sm:text-[4.2rem]">Daily UAUC</h1>
          <p className="or-cinzel mt-1 text-sm font-bold text-[var(--or-gold)]">The Order of Safety · BK3N 2027</p>
          <div aria-hidden className="or-rule mt-4 max-w-xs">
            <i />
          </div>
          <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-[var(--or-ivory)]/80">
            Laporkan <strong className="text-[var(--or-ivory)]">unsafe action</strong> dan <strong className="text-[var(--or-ivory)]">unsafe condition</strong> yang Anda temui. Setiap
            laporan menambah poin Anda dan house Anda; laporan yang divalidasi tim HSE mendapat poin tambahan.
          </p>
        </div>
        {profile.house && (
          <div className="hidden shrink-0 text-center sm:block">
            {/* eslint-disable-next-line @next/next/no-img-element -- aset statis */}
            <img src={profile.house.crest} alt={`Lambang house ${profile.house.name}`} width={120} height={140} className="or-crest h-36 w-auto drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)]" />
          </div>
        )}
      </header>

      <section className="or-parchment mt-7 p-5 sm:p-8" aria-label="Form laporan UAUC">
        {!profile.ident ? (
          <Notice title="Akun belum tertaut ke data karyawan">Hubungi admin agar akun Anda ditautkan ke NIK sebelum mengirim laporan.</Notice>
        ) : !open ? (
          <Notice title="Pelaporan sedang tidak dibuka">Daily UAUC hanya bisa diisi selama periode BK3N. Pantau pengumuman dari tim HSE.</Notice>
        ) : (
          <UaucForm profile={profile} />
        )}
      </section>

      <section className="mt-12" aria-labelledby="laporan-saya">
        <div className="flex items-baseline justify-between px-1">
          <h2 id="laporan-saya" className="or-cinzel text-xl font-bold text-[var(--or-ivory)]">
            Laporan saya
          </h2>
          <span className="text-sm tabular-nums text-[var(--or-ivory)]/60">{mine.total} laporan</span>
        </div>
        {mine.rows.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-[var(--or-gold)]/35 px-5 py-8 text-center text-[var(--or-ivory)]/70">
            Belum ada laporan. Temuan pertama Anda akan muncul di sini beserta status tindak lanjutnya.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--or-gold)]/15 overflow-hidden rounded-2xl border border-[var(--or-gold)]/25 bg-[var(--or-navy)]/80">
            {mine.rows.map((r) => {
              const [st, stCls] = STATUS[r.status];
              const [va, vaCls] = VALIDITY[r.validity];
              const Kind = r.kind === "UNSAFE_ACTION" ? IconPerson : IconHazard;
              return (
                <li key={r.id} className="flex gap-3.5 p-3.5 sm:p-4">
                  <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--or-navy-2)] text-[var(--or-gold)]/60 sm:size-24">
                    {r.before_id ? (
                      // eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API, tanpa optimizer
                      <img src={`/api/uauc/photos/${r.before_id}`} alt="Foto temuan" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <IconCamera size={24} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--or-yellow)]">
                        <Kind size={15} /> {r.kind === "UNSAFE_ACTION" ? "Unsafe Action" : "Unsafe Condition"}
                      </span>
                      <span className={`or-badge ${stCls}`}>{st}</span>
                      <span className={`text-xs font-semibold ${vaCls}`}>{va}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[0.92rem] text-[var(--or-ivory)]/90">{r.description}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-[var(--or-ivory)]/60">
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <IconMapPin size={13} /> <span className="truncate">{r.location}</span>
                      </span>
                      <span className="tabular-nums">{fmt.format(r.created_at)} WIB</span>
                      {r.points > 0 && <span className="font-bold tabular-nums text-[var(--or-gold)]">+{r.points} poin</span>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 && (
          <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="Halaman laporan">
            {page > 1 && (
              <Link href={`/uauc?page=${page - 1}`} className="or-btn or-btn-ghost px-4 py-2">
                Sebelumnya
              </Link>
            )}
            <span className="tabular-nums text-[var(--or-ivory)]/70">
              {page} / {pages}
            </span>
            {page < pages && (
              <Link href={`/uauc?page=${page + 1}`} className="or-btn or-btn-ghost px-4 py-2">
                Berikutnya
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="py-4 text-center">
      <h2 className="or-cinzel text-lg font-bold text-[var(--or-navy)]">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-[var(--or-ink-soft)]">{children}</p>
    </div>
  );
}
