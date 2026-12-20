"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { K3_EVENTS, K3_EVENT_GROUPS } from "@/components/bk3n/events/catalog";
import { EventIcon } from "@/components/bk3n/events/event-icon";

/**
 * Site navigation, one list for both places it shows:
 * - PillNav: PC (lg and up) pill in the header. One pill slides to the active item.
 * - TabBar: phone & tablet (under lg) tab bar at the bottom. One gold marker slides to the active tab.
 *
 * The marker moves the moment a link is clicked (optimistic), not when the next page has loaded.
 * Nav links carry the "nav-page" transition type, which page-transition.tsx turns into the
 * content fade/rise. Motion is transform-only; prefers-reduced-motion drops it (site-nav.css).
 */

type NavItem = { href: string; label: string; short?: string; match: (p: string) => boolean; icon: ReactNode };

const I = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export const NAV: NavItem[] = [
  { href: "/", label: "Beranda", match: (p) => p === "/", icon: I("M4 11.5 12 5l8 6.5M6 10v9h4.5v-5h3v5H18v-9") },
  { href: "/event", label: "Event", match: (p) => p.startsWith("/event"), icon: I("M12 3.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z") },
  { href: "/status", label: "Status", short: "Status", match: (p) => p.startsWith("/status"), icon: I("M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM12 8.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14.5l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z") },
  { href: "/leaderboard", label: "Leaderboard", match: (p) => p.startsWith("/leaderboard"), icon: I("M3.5 20h17M5 20v-6h4.5v6M9.5 20V8h5v12M14.5 20v-8.5H19V20M12 3.2l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z") },
  { href: "/faq", label: "FAQ", match: (p) => p.startsWith("/faq"), icon: I("M12 20.5a8.5 8.5 0 1 0-8.5-8.5c0 1.5.4 3 1.1 4.2L3.5 20.5l4.3-1.1a8.4 8.4 0 0 0 4.2 1.1zM9.6 9.5a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.4v.4M12 16.3v.1") },
];

/** Active nav index; a clicked link becomes active at once and stays so until the route changes. */
function useActiveNav() {
  const pathname = usePathname();
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  const current = NAV.findIndex((n) => n.match(pathname));
  const optimistic = pending && pending.from === pathname ? NAV.findIndex((n) => n.href === pending.href) : -1;
  const onPick = useCallback(
    (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // new tab/window
      setPending({ href, from: pathname });
    },
    [pathname],
  );
  return { active: optimistic >= 0 ? optimistic : current, onPick };
}

/**
 * Measures the active item inside `box` and writes --nav-x / --nav-w / --nav-h on it.
 * Until the first measure the box has no data-ready, so CSS keeps a static fallback highlight
 * (server render, no JS yet). Transitions are switched on one frame after the first placement,
 * so the marker never flies in from the left on page load.
 */
function useMarker(box: RefObject<HTMLElement | null>, active: number) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const item = el.querySelectorAll<HTMLElement>("[data-nav-item]")[active];
      if (!item) {
        el.dataset.empty = "";
        return;
      }
      delete el.dataset.empty;
      el.style.setProperty("--nav-x", `${item.offsetLeft}px`);
      el.style.setProperty("--nav-w", `${item.offsetWidth}px`);
      el.style.setProperty("--nav-y", `${item.offsetTop}px`);
      el.style.setProperty("--nav-h", `${item.offsetHeight}px`);
      // Unitless: the pill's middle piece scales a 1px strip to this width (scaleX needs a number).
      el.style.setProperty("--nav-mid", `${Math.max(1, item.offsetWidth - item.offsetHeight + 3)}`);
      if (el.dataset.ready === undefined) {
        el.dataset.ready = "";
        requestAnimationFrame(() => requestAnimationFrame(() => (el.dataset.anim = "")));
      }
    };
    place();
    // Fonts finishing loading or the window resizing change item widths.
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box, active]);
}

/** Desktop header nav: glass pill, one sliding pill marks the active page. */
export function PillNav() {
  const { active, onPick } = useActiveNav();
  const box = useRef<HTMLElement>(null);
  useMarker(box, active);
  return (
    <nav ref={box} aria-label="Navigasi utama" className="site-nav relative hidden items-center gap-1 rounded-full p-1 lg:flex">
      {/* Three pieces (cap, stretch, cap) so the pill can change width with transform only, without squashing its round ends. */}
      <span aria-hidden className="site-nav-pill">
        <i />
        <i />
        <i />
      </span>
      {NAV.map((n, i) => {
        const link = (
          <Link
            key={n.href}
            href={n.href}
            data-nav-item=""
            onClick={onPick(n.href)}
            transitionTypes={["nav-page"]}
            aria-current={i === active ? "page" : undefined}
            aria-haspopup={n.href === "/event" ? "true" : undefined}
            className="site-nav-link font-hud relative rounded-full px-4 py-1.5 text-[15px] font-bold uppercase tracking-[0.08em]"
          >
            {n.label}
          </Link>
        );
        return n.href === "/event" ? (
          <div key={n.href} className="site-nav-drop">
            {link}
            <EventMenu onPick={onPick("/event")} />
          </div>
        ) : (
          link
        );
      })}
    </nav>
  );
}

/**
 * Event dropdown (PC): opens on hover or keyboard focus, lists every Bulan K3 event by group and
 * jumps to its section on /event. Phone & tablet get chips on the page instead (no hover there).
 */
function EventMenu({ onPick }: { onPick: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <div className="site-nav-menu">
      <div className="site-nav-menu-in">
        {K3_EVENT_GROUPS.map((g) => (
          <div key={g.group}>
            <p>{g.label}</p>
            <ul>
              {K3_EVENTS.filter((e) => e.group === g.group).map((e) => (
                <li key={e.key}>
                  <Link href={`/event#${e.key}`} onClick={onPick}>
                    <EventIcon d={e.icon} />
                    {e.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Phone & tablet tab bar (under lg, 1024px; PC uses PillNav). A gold line slides above the active tab. */
export function TabBar() {
  const { active, onPick } = useActiveNav();
  const box = useRef<HTMLElement>(null);
  useMarker(box, active);
  return (
    <nav ref={box} aria-label="Navigasi utama" className="site-tabbar">
      <span aria-hidden className="site-tabbar-mark" />
      {NAV.map((n, i) => (
        <Link
          key={n.href}
          href={n.href}
          data-nav-item=""
          onClick={onPick(n.href)}
          transitionTypes={["nav-page"]}
          aria-current={i === active ? "page" : undefined}
          className="site-tab"
        >
          {n.icon}
          <span>{n.short ?? n.label}</span>
        </Link>
      ))}
    </nav>
  );
}
