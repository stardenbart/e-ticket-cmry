import { useSyncExternalStore } from "react";

/**
 * "Is the K3 stage on screen?" — a tiny client store. K3Stage registers itself while
 * mounted; the site layout's chrome (header, footer, help bubble, backsound, star sky,
 * reveal, PWA banner) reads it and unmounts. This replaces a server read in the layout:
 * the layout stays DB-free (static pages prerender without a DB) and the decision follows
 * client-side navigation, which never re-renders the shared layout.
 *
 * First paint is covered by CSS instead (k3-stage.css: `:has(.k3-stage) [data-site-chrome]`),
 * because the server always renders the chrome.
 *
 * A counter, not a boolean, so StrictMode's mount → unmount → mount stays correct.
 */
let mounted = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/** Call on mount; returns the unmount cleanup. */
export function registerK3Stage(): () => void {
  mounted++;
  emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    mounted--;
    emit();
  };
}

export function isK3StageMounted(): boolean {
  return mounted > 0;
}

export function subscribeK3Stage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** False on the server and during hydration; true once a stage has mounted. */
export function useK3StageMounted(): boolean {
  return useSyncExternalStore(subscribeK3Stage, isK3StageMounted, () => false);
}
