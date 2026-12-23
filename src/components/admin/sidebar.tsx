"use client";

import "./admin-shell.css";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Item = { href: string; label: string; icon: string; exact?: boolean };
type Group = { group: string; icon: string; items: (Item | Group)[] };
type Node = Item | Group;

const ICONS: Record<string, string> = {
  dash: "M4 13h6V4H4zm0 7h6v-5H4zm10 0h6v-9h-6zm0-16v5h6V4z",
  event: "M7 3v2M17 3v2M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  audit: "M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01",
  users: "M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm10 9v-1a4 4 0 0 0-3-3.9M15 4.1a3 3 0 0 1 0 5.8",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0M19 8h4M21 6v4",
  home: "M10 19l-7-7 7-7M3 12h18",
  panel: "M4 5h16M4 12h16M4 19h16",
  chevron: "M6 9l6 6 6-6",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3zM12 9v4M12 16h.01",
  chart: "M4 20h16M7 20v-7M12 20V6M17 20v-10",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

const isGroup = (n: Node): n is Group => "group" in n;

function Icon({ d, className = "adm-nav__icon" }: { d: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function readPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

/** Kerangka panel admin: topbar + sidebar menu berkelompok (gaya CMD Operation). */
export function AdminShell({ superAdmin, name, email, children }: { superAdmin: boolean; name: string; email: string; children: React.ReactNode }) {
  const path = usePathname();
  const [navShown, setNavShown] = useState(true);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setNavShown(readPref("adm:nav", true));
    setOpen(readPref("adm:grup", {}));
  }, []);
  // Bilah menu mendatar (layar sempit): geser agar menu aktif terlihat.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 1080px)").matches) return;
    document.querySelector(".adm-nav [aria-current='page']")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [path]);
  const save = (key: string, v: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* mode privat: abaikan */
    }
  };

  const nav: Node[] = [
    { href: "/admin", label: "Dashboard", icon: "dash", exact: true },
    {
      group: "Bulan K3",
      icon: "moon",
      items: [
        { href: "/admin/uauc", label: "Validasi UAUC", icon: "shield", exact: true },
        { href: "/admin/uauc/laporan", label: "Laporan UAUC", icon: "chart" },
        {
          group: "Pengaturan",
          icon: "gear",
          items: [
            { href: "/admin/uauc/pengaturan", label: "Pengaturan UAUC", icon: "gear" },
            { href: "/admin/k3", label: "Halaman Bulan K3", icon: "moon" },
          ],
        },
      ],
    },
    {
      group: "Event & Peserta",
      icon: "event",
      items: [
        { href: "/admin/events", label: "Daftar Event", icon: "event" },
        { href: "/admin/karyawan", label: "Data Karyawan", icon: "users" },
        { href: "/admin/akun-peserta", label: "Akun Peserta", icon: "account" },
      ],
    },
    {
      group: "Sistem",
      icon: "audit",
      items: [
        { href: "/admin/audit", label: "Audit Log", icon: "audit" },
        ...(superAdmin
          ? [
              { href: "/admin/akun", label: "Akun Admin", icon: "users" },
              { href: "/admin/blokir-email", label: "Blokir Domain Email", icon: "block" },
            ]
          : []),
      ],
    },
  ];

  const active = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  const hasActive = (g: Group): boolean => g.items.some((n) => (isGroup(n) ? hasActive(n) : active(n)));
  // Grup terbuka bila admin membukanya (default terbuka) atau halaman aktif ada di dalamnya.
  const isOpen = (g: Group) => (open[g.group] ?? true) || hasActive(g);
  const toggle = (g: Group) =>
    setOpen((s) => {
      const next = { ...s, [g.group]: !(s[g.group] ?? true) };
      save("adm:grup", next);
      return next;
    });

  function render(n: Node, depth = 0): React.ReactNode {
    if (!isGroup(n))
      return (
        <Link key={n.href} href={n.href} aria-current={active(n) ? "page" : undefined} className="adm-nav__link">
          <Icon d={ICONS[n.icon]} />
          <span>{n.label}</span>
        </Link>
      );
    const id = `adm-grup-${n.group.replace(/\W+/g, "-").toLowerCase()}`;
    const o = isOpen(n);
    return (
      <div key={n.group} className={depth ? "adm-nav__grup adm-nav__grup--sub" : "adm-nav__grup"}>
        <button type="button" className="adm-nav__grup-tombol" aria-expanded={o} aria-controls={id} onClick={() => toggle(n)}>
          <Icon d={ICONS[n.icon]} />
          <span>{n.group}</span>
          <Icon d={ICONS.chevron} className={o ? "adm-nav__chevron adm-nav__chevron--buka" : "adm-nav__chevron"} />
        </button>
        <div id={id} className={o ? "adm-nav__anak" : "adm-nav__anak adm-nav__anak--tutup"}>
          {n.items.map((c) => render(c, depth + 1))}
        </div>
      </div>
    );
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.replace("/admin/login?keluar=1");
  }

  return (
    <div className={navShown ? "adm" : "adm adm--tanpa-nav"}>
      <header className="adm-top">
        <div className="adm-top__identitas">
          <button
            type="button"
            className="adm-top__toggle"
            aria-label={navShown ? "Sembunyikan menu" : "Tampilkan menu"}
            aria-pressed={!navShown}
            onClick={() => {
              setNavShown(!navShown);
              save("adm:nav", !navShown);
            }}
          >
            <Icon d={ICONS.panel} className="" />
          </button>
          <Image className="adm-top__logo" src="/images/Cimory.png" alt="Cimory" width={82} height={46} priority />
          <div className="adm-top__judul">
            <div className="adm-top__merek">Bulan K3 Nasional 2027</div>
            <div className="adm-top__sub">Panel Admin · CMD Event</div>
          </div>
        </div>
        <div className="adm-top__kanan">
          <span className="adm-top__avatar" aria-hidden>
            {name.trim().charAt(0).toUpperCase() || "A"}
          </span>
          <div className="adm-top__user" title={email}>
            <div className="adm-top__nama">{name}</div>
            <div className="adm-top__peran">{superAdmin ? "Super Admin" : "Event Admin"}</div>
          </div>
          <Link href="/" className="adm-top__btn" aria-label="Kembali ke halaman event">
            <Icon d={ICONS.home} className="adm-top__btn-icon" />
            <span className="adm-hanya-lebar">Halaman Event</span>
          </Link>
          <button type="button" className="adm-top__btn" onClick={logout}>
            Keluar
          </button>
        </div>
      </header>
      <div className="adm__badan">
        <nav className="adm-nav" aria-label="Menu Utama">
          <div className="adm-nav__label">Menu Utama</div>
          {nav.map((n) => render(n))}
        </nav>
        <main className="adm-isi">{children}</main>
      </div>
    </div>
  );
}
