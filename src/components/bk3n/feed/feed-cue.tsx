"use client";

import type { MouseEvent } from "react";

const DURATION = 720;
// Strong ease-in-out: a soft start, a quick middle, a long gentle landing (like a swipe settling).
const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

/**
 * "Feed ↓" at the bottom of the BK3N hero. Instead of jumping, the page swipes up to the feed:
 * the hero drifts back and fades while the feed rises into place. Page snap is paused during the
 * glide (it would fight the per-frame scroll) and restored after. Any wheel/touch/key cancels it.
 */
export function FeedCue() {
  function go(e: MouseEvent<HTMLAnchorElement>) {
    const feed = document.getElementById("bk-feed");
    if (!feed) return;
    e.preventDefault();
    const target = feed.getBoundingClientRect().top + window.scrollY;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo({ top: target, behavior: "instant" });
      return;
    }

    const html = document.documentElement;
    const home = feed.closest(".bk-home");
    const from = window.scrollY;
    const dist = target - from;
    let raf = 0;
    let t0 = 0;

    const stop = () => {
      cancelAnimationFrame(raf);
      html.style.scrollSnapType = "";
      home?.classList.remove("bk-swiping");
      ["wheel", "touchstart", "keydown"].forEach((ev) => window.removeEventListener(ev, stop));
    };
    ["wheel", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, stop, { passive: true, once: true }));

    html.style.scrollSnapType = "none";
    home?.classList.add("bk-swiping");
    const step = (now: number) => {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / DURATION);
      window.scrollTo({ top: from + dist * ease(p), behavior: "instant" });
      if (p < 1) raf = requestAnimationFrame(step);
      else stop();
    };
    raf = requestAnimationFrame(step);
  }

  return (
    <a href="#bk-feed" className="bk-cue" onClick={go}>
      Feed
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}
