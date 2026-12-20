import type { Metadata, Viewport } from "next";
import { sql } from "@/lib/db";
import { requirePageUser } from "@/lib/auth";
import { findEmployee } from "@/lib/employees";
import { houseOfEmployee } from "@/lib/bk3n/houses";
import { safeNext } from "@/components/site/auth-shell";
import { K3MemberCard } from "@/components/bk3n/member-card";
import { PhoneCard, ProfileForm } from "./profile-form";
import "@/components/bk3n/auth/k3-auth.css";
import "./profile.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profil Anggota" };
export const viewport: Viewport = { themeColor: "#101D32" };

/**
 * Profil dalam tema Bulan K3: Kartu Anggota (sama dengan kartu saat daftar, kini dengan lambang House)
 * di kiri, data & pengaturan di kanan. Di HP kartu di atas.
 */
export default async function ProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requirePageUser();
  const sp = await searchParams;
  const [locked] = await sql`SELECT 1 FROM tickets WHERE user_id = ${u.id} AND status IN ('ACTIVE','CHECKED_IN') LIMIT 1`;
  const emp = u.nik ? await findEmployee(u.nik) : null;
  const house = emp ? await houseOfEmployee(emp.ident).catch(() => null) : null;
  const next = sp.next ? safeNext(sp.next, "/") : null;
  return (
    <div className="theme-order or-page k3-form k3-profile mx-auto max-w-5xl px-4 pb-16 pt-10 sm:pt-14">
      <header className="text-center lg:text-left">
        <h1 className="or-display or-title text-[2.8rem] sm:text-[3.6rem]">Profil Anggota</h1>
        <p className="mt-1 break-all text-sm text-[var(--a-ivory-2)]">{u.email}</p>
        <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs lg:mx-0">
          <i />
        </div>
      </header>
      <div className="k3p-grid">
        <aside className="k3p-card">
          <K3MemberCard name={u.nik ? u.full_name.toUpperCase() : ""} nik={u.nik ?? ""} crest={house?.crest} />
          <p className="k3p-house">
            {house ? (
              <>
                House <b>{house.name}</b>
              </>
            ) : u.nik ? (
              "House belum ditentukan panitia"
            ) : (
              "Tautkan NIK untuk mengisi Kartu Anggota dan House-mu"
            )}
          </p>
        </aside>
        <div className="min-w-0">
          <ProfileForm
            linked={u.nik ? { nik: u.nik, name: u.full_name, dept: emp?.dept ?? null, category: emp?.category ?? null, eligible: !!emp } : null}
            locked={!!locked}
            next={next}
          />
          <PhoneCard phone={u.phone} />
        </div>
      </div>
    </div>
  );
}
