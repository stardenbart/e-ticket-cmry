"use client";

import "./feed.css";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import type { FeedPage, FeedPost } from "@/lib/bk3n/feed";

const K3AuthPanel = dynamic(() => import("@/components/bk3n/auth/k3-auth").then((m) => m.K3AuthPanel), { ssr: false });

const TABS = [
  { id: "uauc", label: "UAUC" },
  { id: "goodness", label: "Goodness" },
] as const;

/**
 * Feed beranda BK3N (di bawah hero, satu snap): dua tab yang bisa digeser seperti
 * For You / Following. Kiri: temuan Daily UAUC yang VALID. Kanan: Goodness Challenge (segera).
 * Tiap tab bergulir satu postingan per layar.
 */
export function Bk3nFeed({ initial, loggedIn, googleEnabled }: { initial: FeedPage | null; loggedIn: boolean; googleEnabled: boolean }) {
  const panes = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);

  // Garis bawah tab mengikuti geseran (transform saja), tab aktif ditentukan saat geser berhenti di tengah.
  useEffect(() => {
    const el = panes.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const p = el.scrollLeft / Math.max(1, el.clientWidth);
        bar.current?.style.setProperty("--p", String(Math.min(1, Math.max(0, p))));
        setTab(Math.round(p));
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Phone: while the feed fills the screen, the music button moves up into the header (next to the
  // account button) instead of sitting on every card's caption. CSS does the move (feed.css).
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const html = document.documentElement;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) html.dataset.feedView = "";
      else delete html.dataset.feedView;
    }, { threshold: 0.6 });
    io.observe(el);
    return () => {
      io.disconnect();
      delete html.dataset.feedView;
    };
  }, []);

  const go = (i: number) => {
    const el = panes.current;
    if (!el) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <section ref={root} id="bk-feed" className="bk-feed bk-snap" aria-label="Feed">
      <div className="bk-feed-tabs" role="tablist" aria-label="Pilih feed">
        {TABS.map((t, i) => (
          <button key={t.id} type="button" role="tab" id={`bk-tab-${t.id}`} aria-selected={tab === i} aria-controls={`bk-pane-${t.id}`} onClick={() => go(i)}>
            {t.label}
          </button>
        ))}
        <span ref={bar} className="bk-feed-bar" aria-hidden />
      </div>
      <div ref={panes} className="bk-feed-panes">
        <div className="bk-pane" id="bk-pane-uauc" role="tabpanel" aria-labelledby="bk-tab-uauc" inert={tab !== 0}>
          {loggedIn && initial ? <UaucPane initial={initial} /> : <SignInCard googleEnabled={googleEnabled} />}
        </div>
        <div className="bk-pane" id="bk-pane-goodness" role="tabpanel" aria-labelledby="bk-tab-goodness" inert={tab !== 1}>
          <GoodnessSoon />
        </div>
      </div>
    </section>
  );
}

function UaucPane({ initial }: { initial: FeedPage }) {
  const [posts, setPosts] = useState<FeedPost[]>(initial.posts);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const more = useCallback(async () => {
    if (!cursor || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const r = await api<FeedPage>(`/api/uauc/feed?cursor=${encodeURIComponent(cursor)}`);
      setPosts((p) => [...p, ...r.posts.filter((n) => !p.some((o) => o.id === n.id))]);
      setCursor(r.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [cursor, loading]);

  // Muat halaman berikutnya saat postingan ke-2 dari akhir mulai terlihat.
  useEffect(() => {
    const pane = sentinel.current?.closest(".bk-pane");
    const list = pane?.querySelectorAll("article.bk-post");
    const target = list?.[Math.max(0, list.length - 2)];
    if (!pane || !target || !cursor) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && void more(), { root: pane });
    io.observe(target);
    return () => io.disconnect();
  }, [more, cursor, posts.length]);

  if (!posts.length) {
    return (
      <div className="bk-post bk-empty">
        <img src="/images/bk3n/k3-owl-192.webp" width={249} height={192} alt="" />
        <h2>Belum ada temuan yang tayang</h2>
        <p>Temuan Daily UAUC yang sudah dicek tim HSE akan muncul di sini.</p>
        <Link href="/uauc" className="or-btn or-btn-primary px-6">
          Laporkan Daily UAUC
        </Link>
      </div>
    );
  }

  return (
    <>
      {posts.map((p, i) => (
        <UaucPost key={p.id} post={p} eager={i < 2} />
      ))}
      <span ref={sentinel} hidden />
      {(cursor || failed) && (
        <div className="bk-post bk-more">
          {failed ? (
            <button type="button" className="or-btn or-btn-ghost" onClick={() => void more()}>
              Gagal memuat. Coba lagi
            </button>
          ) : (
            <span className="bk-loading">Memuat…</span>
          )}
        </div>
      )}
    </>
  );
}

const KIND: Record<FeedPost["kind"], string> = { UNSAFE_ACTION: "Unsafe Action", UNSAFE_CONDITION: "Unsafe Condition" };

function UaucPost({ post, eager }: { post: FeedPost; eager: boolean }) {
  const photos = [post.beforeUrl && { url: post.beforeUrl, label: "Sebelum" }, post.afterUrl && { url: post.afterUrl, label: "Sesudah" }].filter(Boolean) as { url: string; label: string }[];
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState(false);
  // "selengkapnya" only when the 2-line caption is really cut (measured, so a long unbroken word counts too).
  const [long, setLong] = useState(false);
  const desc = useRef<HTMLParagraphElement>(null);
  const descId = useId();
  useLayoutEffect(() => {
    const el = desc.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, post.description]);
  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next && desc.current) desc.current.scrollTop = 0;
  };

  return (
    <article
      className={`bk-post${photos.length ? "" : " bk-textonly"}`}
      aria-label={`${KIND[post.kind]} di ${post.location}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) toggle(false);
      }}
    >
      <div className="bk-frame" data-open={open || undefined}>
      <div className="bk-media">
        {photos.map((ph, i) => (
          <img
            key={ph.url}
            src={ph.url}
            alt={`Foto ${ph.label.toLowerCase()}: ${post.location}`}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            data-on={i === shown || undefined}
          />
        ))}
        {!photos.length && <p className="bk-quote">“{post.description}”</p>}
      </div>

      {photos.length > 1 && (
        <div className="bk-phase" role="group" aria-label="Foto sebelum atau sesudah">
          {photos.map((ph, i) => (
            <button key={ph.label} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
              {ph.label}
            </button>
          ))}
        </div>
      )}

      {/* Caption open: the photo dims so the text reads like a highlight; tap it to close. */}
      <div className="bk-scrim" aria-hidden onClick={() => toggle(false)} />

      <div className="bk-info">
        <div className="bk-who">
          {post.houseCrest ? <img src={post.houseCrest} width={44} height={44} alt="" /> : <span className="bk-nocrest" aria-hidden />}
          <div>
            <p className="bk-name">{post.reporterName}</p>
            <p className="bk-meta">
              {post.houseName ? `House ${post.houseName} · ` : ""}
              <time dateTime={post.createdAt} suppressHydrationWarning>{ago(post.createdAt)}</time>
            </p>
          </div>
        </div>
        <p className={`bk-kind bk-kind-${post.kind === "UNSAFE_ACTION" ? "act" : "cond"}`}>
          {post.kind === "UNSAFE_ACTION" ? (
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="5" r="2.2" fill="currentColor" />
              <path d="M12 8.5v6m0 0-3 6m3-6 3 6M7.5 11h9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 3.5 2.8 19.5h18.4L12 3.5Z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M12 10v4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="12" cy="16.9" r="1.2" fill="currentColor" />
            </svg>
          )}
          {KIND[post.kind]}
        </p>
        {photos.length > 0 && (
          <>
            <p
              ref={desc}
              id={descId}
              className={`bk-desc${open ? " bk-desc-open" : " bk-clamp"}`}
              tabIndex={open ? 0 : undefined}
              onClick={() => long && !open && toggle(true)}
            >
              {post.description}
            </p>
            {(long || open) && (
              <button type="button" className="bk-toggle" aria-expanded={open} aria-controls={descId} onClick={() => toggle(!open)}>
                {open ? "lebih sedikit" : "selengkapnya"}
              </button>
            )}
          </>
        )}
        <p className="bk-loc">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="12" cy="10" r="2.5" fill="currentColor" />
          </svg>
          {post.location}
        </p>
      </div>
      </div>
    </article>
  );
}

function SignInCard({ googleEnabled }: { googleEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="bk-post bk-empty">
      <img src="/images/bk3n/k3-owl-192.webp" width={249} height={192} alt="" />
      <h2>Masuk untuk melihat feed</h2>
      <p>Temuan UAUC dan Goodness Challenge hanya untuk karyawan Cimory.</p>
      <button
        type="button"
        className="or-btn or-btn-primary px-7"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        Masuk
      </button>
      {mounted && <K3AuthPanel open={open} mode="masuk" next="/" googleEnabled={googleEnabled} onClose={close} onSignedIn={close} />}
    </div>
  );
}

function GoodnessSoon() {
  return (
    <div className="bk-post bk-empty bk-soon">
      <img src="/images/bk3n/k3-owl-192.webp" width={249} height={192} alt="" />
      <h2>Goodness Challenge</h2>
      <p>Foto dirimu saat berolahraga atau menjalani kebiasaan sehat. Postingan publik yang lolos verifikasi akan tampil di sini.</p>
      <p className="bk-soon-tag">Segera dibuka</p>
    </div>
  );
}

const rtf = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("id", { numeric: "auto" }) : null;
function ago(iso: string): string {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, "second"], [3600, "minute"], [86400, "hour"], [604800, "day"], [2629800, "week"], [31557600, "month"]];
  if (!rtf) return new Date(iso).toLocaleDateString("id-ID");
  if (Math.abs(s) < 60) return "baru saja";
  for (let i = 1; i < steps.length; i++) if (Math.abs(s) < steps[i][0]) return rtf.format(Math.round(s / steps[i - 1][0]), steps[i][1]);
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
