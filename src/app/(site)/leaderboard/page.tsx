import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { currentUser } from "@/lib/auth";
import { houseOfEmployee } from "@/lib/bk3n/houses";
import { houseBoard, personalBoard, type PersonRow } from "@/lib/bk3n/leaderboard";
import "./leaderboard.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Leaderboard · Bulan K3 Nasional 2027" } };
export const viewport: Viewport = { themeColor: "#101D32" };

const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

/**
 * Leaderboard Bulan K3: 8 House berdampingan (skor per jumlah karyawan) di atas; di bawah dua peringkat
 * pribadi: House-mu (kiri) dan seluruh pabrik (kanan). Angka poin masih sementara sampai sistem poin final.
 */
export default async function LeaderboardPage() {
  const u = await currentUser();
  const myHouse = u?.nik ? await houseOfEmployee(u.nik).catch(() => null) : null;
  const [houses, factory, mine] = await Promise.all([
    houseBoard(),
    personalBoard({ meId: u?.id }),
    myHouse ? personalBoard({ houseId: myHouse.id, meId: u?.id }) : Promise.resolve(null),
  ]);
  const max = Math.max(...houses.map((h) => h.score), 0);
  // Tertinggi di kiri (di HP: yang terlihat pertama). Skor sama tetap ikut urutan resmi House.
  const ranked = [...houses].sort((x, y) => y.score - x.score);

  return (
    <div className="theme-order or-page k3l-page mx-auto max-w-6xl px-4 pb-16 pt-10 sm:pt-14">
      <header className="text-center">
        <h1 className="or-display or-title text-[2.8rem] sm:text-[3.6rem]">Leaderboard</h1>
        <p className="or-cinzel mt-1 text-sm font-bold text-[var(--or-gold)]">The Magic of Safety · BK3N 2027</p>
        <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs">
          <i />
        </div>
        <p className="k3l-temp">Klasemen sementara · nilai poin tiap event masih bisa berubah</p>
      </header>

      <section className="k3l-houses" aria-labelledby="k3l-h-houses">
        <h2 id="k3l-h-houses" className="k3l-h">
          Klasemen House
        </h2>
        <ol className="k3l-row">
          {ranked.map((h, i) => (
            <li
              key={h.id}
              className="k3l-col"
              data-lead={(h.rank === 1 && h.score > 0) || undefined}
              data-me={h.id === myHouse?.id || undefined}
              style={{ "--h": h.color, "--fill": max > 0 ? Math.max(0.04, h.score / max) : 0.04, "--i": i } as CSSProperties}
            >
              <span className="rank">{h.score > 0 ? `#${h.rank}` : "—"}</span>
              {/* eslint-disable-next-line @next/next/no-img-element -- lambang House statis */}
              <img src={h.crest} alt="" width={320} height={420} />
              <span className="track" aria-hidden>
                <i />
              </span>
              <b className="score">{fmt(h.score)}</b>
              <span className="name" title={h.name}>
                {h.shortName}
              </span>
              <span className="sr-only">{h.score > 0 ? `${h.name}: peringkat ${h.rank}, skor ${fmt(h.score)}` : `${h.name}: belum ada poin`}</span>
            </li>
          ))}
        </ol>
        <p className="k3l-note">Skor House = poin anggota ÷ jumlah karyawan × 100, jadi House kecil dan besar bersaing adil.</p>
      </section>

      <div className="k3l-boards">
        <Board
          title={myHouse ? `House ${myHouse.name}` : "House-mu"}
          rows={mine?.top ?? []}
          me={mine?.me ?? null}
          meId={u?.id}
          empty={
            !u ? (
              <>
                <Link href="/login?next=/leaderboard" className="k3l-link">
                  Masuk
                </Link>{" "}
                untuk melihat peringkat di House-mu.
              </>
            ) : !myHouse ? (
              <>
                Tautkan NIK di{" "}
                <Link href="/profil?next=/leaderboard" className="k3l-link">
                  Profil
                </Link>{" "}
                untuk bergabung dengan House.
              </>
            ) : undefined
          }
        />
        <Board title="Seluruh pabrik" rows={factory.top} me={factory.me} meId={u?.id} showHouse />
      </div>
    </div>
  );
}

function Board({ title, rows, me, meId, showHouse, empty }: { title: string; rows: PersonRow[]; me: PersonRow | null; meId?: string; showHouse?: boolean; empty?: React.ReactNode }) {
  return (
    <section className="k3l-board" aria-label={`Peringkat pribadi: ${title}`}>
      <h2 className="k3l-h">{title}</h2>
      {empty ? (
        <p className="k3l-empty">{empty}</p>
      ) : rows.length === 0 ? (
        <p className="k3l-empty">
          Belum ada poin. Ikuti{" "}
          <Link href="/event" className="k3l-link">
            event
          </Link>{" "}
          pertama untuk muncul di sini.
        </p>
      ) : (
        <ol className="k3l-list">
          {rows.map((r) => (
            <Row key={r.userId} r={r} mine={r.userId === meId} showHouse={showHouse} />
          ))}
          {me && (
            <>
              <li className="gap" aria-hidden>
                ⋯
              </li>
              <Row r={me} mine showHouse={showHouse} />
            </>
          )}
        </ol>
      )}
    </section>
  );
}

function Row({ r, mine, showHouse }: { r: PersonRow; mine: boolean; showHouse?: boolean }) {
  return (
    <li className="k3l-item" data-medal={r.rank <= 3 ? r.rank : undefined} data-me={mine || undefined}>
      <span className="pos">{r.rank}</span>
      <span className="who">
        <span className="nm">{r.name}</span>
        {mine && <span className="you">Kamu</span>}
        {showHouse && r.houseShort && <span className="hs">{r.houseShort}</span>}
      </span>
      <b className="pts">{fmt(r.points)}</b>
    </li>
  );
}
