import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { mySignups, signupCounts } from "@/lib/bk3n/event-signups";
import { K3_EVENTS, K3_EVENT_DATES, K3_EVENT_GROUPS } from "@/components/bk3n/events/catalog";
import { EventIcon } from "@/components/bk3n/events/event-icon";
import { SignupButton } from "@/components/bk3n/events/signup-button";
import "./events.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Event" };
export const viewport: Viewport = { themeColor: "#101D32" };

/** Semua event Bulan K3 dalam satu halaman; navbar (PC) dan chip (HP) melompat ke #key tiap event. */
export default async function EventsPage() {
  const u = await currentUser();
  const [mine, counts] = await Promise.all([u ? mySignups(u.id) : Promise.resolve(new Set<string>()), signupCounts()]);

  return (
    <div className="theme-order or-page k3e-page mx-auto max-w-6xl px-4 pb-16 pt-10 sm:pt-14">
      <header className="text-center lg:text-left">
        <h1 className="or-display or-title text-[2.8rem] sm:text-[3.6rem]">Event</h1>
        <p className="or-cinzel mt-1 text-sm font-bold text-[var(--or-gold)]">The Magic of Safety · {K3_EVENT_DATES}</p>
        <div aria-hidden className="or-rule mx-auto mt-4 max-w-xs lg:mx-0">
          <i />
        </div>
      </header>

      <nav className="k3e-chips" aria-label="Lompat ke event">
        {K3_EVENTS.map((e) => (
          <a key={e.key} href={`#${e.key}`}>
            {e.short}
          </a>
        ))}
      </nav>

      {K3_EVENT_GROUPS.map((g) => {
        const items = K3_EVENTS.filter((e) => e.group === g.group);
        return (
          <section key={g.group} className="k3e-group" aria-labelledby={`g-${g.group}`}>
            <div className="k3e-ghead">
              <h2 id={`g-${g.group}`}>{g.label}</h2>
              <p>{g.note}</p>
            </div>
            <div className="k3e-list">
              {items.map((e) => (
                <article key={e.key} id={e.key} className="k3e-card" data-group={e.group} aria-labelledby={`t-${e.key}`}>
                  <div className="k3e-icon">
                    <EventIcon d={e.icon} />
                  </div>
                  <div className="k3e-body">
                    <h3 id={`t-${e.key}`}>{e.title}</h3>
                    <p className="k3e-when">{e.when}</p>
                    <p className="k3e-blurb">{e.blurb}</p>
                    {e.points && <p className="k3e-points">{e.points}</p>}
                    {e.action.type === "link" ? (
                      <div className="k3e-act">
                        <Link className="k3e-btn" href={e.action.href}>
                          {e.action.label}
                        </Link>
                      </div>
                    ) : e.action.type === "signup" ? (
                      <SignupButton eventKey={e.key} initial={mine.has(e.key)} count={counts[e.key] ?? 0} signedIn={!!u} />
                    ) : (
                      <div className="k3e-act">
                        <span className="k3e-soon">{e.action.label}</span>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
