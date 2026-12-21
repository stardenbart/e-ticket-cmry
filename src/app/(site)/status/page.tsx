import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { loadStatus } from "@/lib/bk3n/status";
import { signMemberQr } from "@/lib/bk3n/member-qr";
import { STREAK_MILESTONE_DAYS, streakBonusPoints } from "@/lib/bk3n/streak";
import { qrSvg } from "@/lib/qr";
import { StreakCalendar } from "./streak-calendar";
import "@/components/bk3n/auth/k3-auth.css";
import "./status.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Status" };
export const viewport: Viewport = { themeColor: "#101D32" };

const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

/** Status peserta Bulan K3: maskot, poin, streak, kontribusi House, dan QR pribadi (pengganti Tiket Saya). */
export default async function StatusPage() {
  const u = await requirePageUser();
  const s = await loadStatus(u);
  const qr = u.nik ? await qrSvg(signMemberQr(u.nik)) : null;
  const toNext = STREAK_MILESTONE_DAYS - (s.streak % STREAK_MILESTONE_DAYS);
  const nextBonus = streakBonusPoints(Math.floor(s.streak / STREAK_MILESTONE_DAYS) + 1);

  return (
    <div className="theme-order or-page k3-form k3-status mx-auto max-w-6xl px-4 pb-16 pt-10 sm:pt-14">
      <header className="text-center lg:text-left">
        <h1 className="or-display or-title text-[2.8rem] sm:text-[3.6rem]">Status</h1>
        <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs lg:mx-0">
          <i />
        </div>
      </header>

      <div className="k3s-grid">
        <section className="k3s-panel k3s-hero" aria-label="Poin kamu">
          <div className="k3s-owl" aria-hidden>
            <svg viewBox="0 0 120 150" className="frame">
              <path d="M60 4 C92 4 114 28 114 60 V146 H6 V60 C6 28 28 4 60 4 Z" />
            </svg>
            <span className="q">?</span>
            <small>Maskot segera hadir</small>
          </div>
          <div className="k3s-total">
            <p className="k3s-kicker">Total poin</p>
            <p className="k3s-big">{fmt(s.total)}</p>
            <dl className="k3s-ranks">
              <div>
                <dt>Di House</dt>
                <dd>{s.rankHouse ? `#${s.rankHouse}` : "—"}</dd>
              </div>
              <div>
                <dt>Se-pabrik</dt>
                <dd>{s.rankFactory ? `#${s.rankFactory}` : "—"}</dd>
              </div>
            </dl>
            {s.total === 0 && <p className="k3s-hint">Kirim laporan UAUC pertamamu untuk mulai mengumpulkan poin.</p>}
          </div>
        </section>

        <div className="k3s-side">
        <section className="k3s-panel k3s-qr" aria-labelledby="k3s-qr-h">
          <h2 id="k3s-qr-h" className="k3s-h">QR Anggota</h2>
          {qr ? (
            <>
              <div className="k3s-qr-img" role="img" aria-label={`QR anggota ${u.nik}`} dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="k3s-qr-name">{u.full_name}</p>
              <p className="k3s-qr-nik">{u.nik}</p>
              <p className="k3s-sub">Tunjukkan saat absen senam pagi dan acara Bulan K3. QR ini milikmu dan tidak berubah.</p>
            </>
          ) : (
            <p className="k3s-sub">
              Tautkan NIK di <Link href="/profil?next=/status" className="k3s-link">Profil</Link> untuk mendapatkan QR anggota.
            </p>
          )}
        </section>
        <section className="k3s-panel k3s-house" aria-labelledby="k3s-house-h">
          <h2 id="k3s-house-h" className="k3s-h">House-mu</h2>
          {s.house ? (
            <div className="k3s-house-row">
              {/* eslint-disable-next-line @next/next/no-img-element -- lambang House statis */}
              <img src={s.house.crest} alt="" width={72} height={88} />
              <div>
                <p className="k3s-house-name">{s.house.name}</p>
                <p className="k3s-sub">
                  Peringkat #{s.house.rank} · skor {fmt(s.house.score)}
                </p>
                <p className="k3s-contrib">
                  Kontribusimu <b>+{fmt(s.house.contribution)}</b>
                </p>
              </div>
            </div>
          ) : (
            <p className="k3s-sub">{u.nik ? "House-mu belum ditentukan panitia." : "Tautkan NIK untuk bergabung dengan House."}</p>
          )}
          <p className="k3s-sub k3s-rule">Skor House = poin anggota ÷ jumlah karyawan × 100, jadi setiap orang berarti sama.</p>
        </section>
        </div>

        <section className="k3s-panel k3s-cal" aria-labelledby="k3s-cal-h">
          <div className="k3s-streak">
            <svg viewBox="0 0 24 24" aria-hidden className="flame">
              <path d="M12 2c1 4-3 5.5-3 9.5A3 3 0 0 0 12 15a3 3 0 0 0 3-3.5c2 1.5 3 3.4 3 5.5a6 6 0 0 1-12 0c0-5 5-7.5 6-15Z" />
            </svg>
            <div>
              <p className="k3s-big sm">
                {s.streak} <span>hari</span>
              </p>
              <p className="k3s-sub">{s.todayDone ? "Hari ini sudah tercatat." : s.restDay ? "Minggu libur: streak-mu aman sampai Senin." : "Kerjakan satu tantangan hari ini untuk menjaga streak."}</p>
            </div>
            <div className="k3s-next">
              <p>
                {toNext} hari lagi · <b>+{nextBonus} poin</b>
              </p>
              <span className="bar" aria-hidden>
                <i style={{ transform: `scaleX(${(s.streak % STREAK_MILESTONE_DAYS) / STREAK_MILESTONE_DAYS})` }} />
              </span>
            </div>
          </div>
          <h2 id="k3s-cal-h" className="sr-only">
            Kalender aktivitas
          </h2>
          <StreakCalendar label={s.month.label} days={s.month.days} lead={s.month.lead} activeCount={s.month.activeCount} dailyOf={s.month.dailyOf} />
          <p className="k3s-sub k3s-rule">Streak dihitung Senin–Sabtu. Minggu libur: tidak memutus streak.</p>
        </section>

        <section className="k3s-panel k3s-segs" aria-labelledby="k3s-seg-h">
          <h2 id="k3s-seg-h" className="k3s-h">Rincian poin</h2>
          <ul>
            {s.segments.map((g) => (
              <li key={g.segment}>
                <span>{g.label}</span>
                {g.live ? <b>{fmt(g.points)}</b> : <em>Segera</em>}
              </li>
            ))}
          </ul>
        </section>

      </div>
    </div>
  );
}
