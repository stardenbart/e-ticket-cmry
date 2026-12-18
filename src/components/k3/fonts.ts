/**
 * K3 stage fonts. Loaded here (not in the site layout) so normal pages never preload them.
 *
 * ── CINZEL HOOK (waiting for Dave's OK to add the OFL font files) ──────────────────────────
 * The countdown, "Segera", "Bulan K3 dimulai" and the gate title use `--k3-font-ceremonial`
 * (k3-stage.css), which already lists `var(--font-cinzel, "Cinzel")` first. To self-host:
 *
 *   1. Put the OFL files in src/fonts/: cinzel-700.woff2 (and cinzel-400.woff2 if wanted).
 *   2. Uncomment the block below.
 *   3. Nothing else: K3Stage already puts `k3FontClass` on `.k3-stage`.
 *
 * import localFont from "next/font/local";
 *
 * const cinzel = localFont({
 *   src: [{ path: "../../fonts/cinzel-700.woff2", weight: "700" }],
 *   variable: "--font-cinzel",
 *   // "block": no visible serif → Cinzel swap mid-countdown (the stage boots on the client anyway).
 *   display: "block",
 *   preload: true,
 * });
 *
 * export const k3FontClass = cinzel.variable;
 * ───────────────────────────────────────────────────────────────────────────────────────────
 */
export const k3FontClass = "";
