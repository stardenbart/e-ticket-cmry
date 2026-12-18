export type Framing = "wide" | "tall";

/** Portrait screens get the tall picture; square and landscape get the wide one. */
export function pickFraming(w: number, h: number): Framing {
  return h > w ? "tall" : "wide";
}

/**
 * The intact Mooniverse stage the rift breaks through (opaque WebP, rendered by design/k3).
 * The rift itself is drawn live in the browser (rift-scene.tsx), so no clips are needed.
 */
export function heroSrc(framing: Framing): string {
  return `/media/k3/crack-start-${framing}.webp`;
}

/** The K3 world behind the rift: the BK3N home's night landscape (same files, already cached there). */
export const K3_WORLD = {
  src: "/images/bk3n/nightscape-1672.webp",
  srcSet: "/images/bk3n/nightscape-1080.webp 1080w, /images/bk3n/nightscape-1672.webp 1672w",
} as const;
