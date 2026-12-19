/**
 * Pure state rules for the K3 crack stage. No React, no DOM: unit-tested in
 * tests/k3-stage.test.ts.
 *
 *   intro    whole Mooniverse stage + line + "Sentuh" (first visit on this device)
 *   waiting  tapped, intro clip still loading → "retakan…" shimmer
 *   cracking intro clip playing (never cut short by the release)
 *   idle     resting crack loop (or still fallback) + countdown
 *   gate       released, not logged in → non-dismissable login card
 *   unveil     released, logged in, not yet shattered → "Sentuh" to break the Mooniverse
 *   shattering the Mooniverse breaks apart and falls, revealing the K3 world
 *   next       just shattered → K3 world with the event logo, then hands off to the BK3N home
 *   home       the stage is gone; the BK3N home (passed in by the page) is the page
 */

export type StageView = "intro" | "waiting" | "cracking" | "idle" | "gate" | "unveil" | "shattering" | "next" | "home";

/** localStorage key that marks "this device already saw the crack intro". */
export const SEEN_KEY = "k3_crack_seen";
/** localStorage key that marks "this device already watched the release shatter". */
export const UNVEILED_KEY = "k3_unveiled";
/** localStorage key holding the rift size this device last showed (grows day by day). */
export const RIFT_T_KEY = "k3_rift_t";

function releasedView(loggedIn: boolean, unveiled = false): StageView {
  if (!loggedIn) return "gate";
  return unveiled ? "home" : "unveil";
}

export function initialView(o: {
  seen: boolean;
  reducedMotion: boolean;
  released: boolean;
  loggedIn: boolean;
  unveiled?: boolean;
}): StageView {
  if (o.released) return releasedView(o.loggedIn, o.unveiled);
  if (o.seen || o.reducedMotion) return "idle";
  return "intro";
}

/** Runs every countdown tick: once the server clock reaches release, open the gate (except mid-intro). */
export function stageAfterTick(view: StageView, o: { now: number; releaseAt: number | null; loggedIn: boolean }): StageView {
  if (view !== "intro" && view !== "waiting" && view !== "idle") return view;
  if (o.releaseAt === null || o.now < o.releaseAt) return view;
  return releasedView(o.loggedIn);
}

/** Reads the device flag; blocked or throwing storage (private mode) counts as "not seen". */
export function readSeen(storage: Pick<Storage, "getItem"> | null, key = SEEN_KEY): boolean {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** Sets the device flag; a full or blocked storage is ignored (the intro just plays again next time). */
export function markSeen(storage: Pick<Storage, "setItem"> | null, key = SEEN_KEY): void {
  try {
    storage?.setItem(key, "1");
  } catch {
    // ignore
  }
}

/** Last rift size shown on this device (0 = never), clamped to 0…1. */
export function readRiftT(storage: Pick<Storage, "getItem"> | null): number {
  try {
    const v = Number(storage?.getItem(RIFT_T_KEY));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  } catch {
    return 0;
  }
}

export function writeRiftT(storage: Pick<Storage, "setItem"> | null, t: number): void {
  try {
    storage?.setItem(RIFT_T_KEY, String(t));
  } catch {
    // ignore
  }
}

/**
 * Where today's rift animation starts. A device that saw a smaller rift yesterday watches it
 * grow to today's size; a new device (intro) or one already at today's size starts at `target`.
 */
export function growFrom(lastT: number, target: number): number {
  return lastT > 0 && lastT < target ? lastT : target;
}

/** Tapped before the intro clip was buffered: after this long, stop waiting and go to idle (still). */
export const WAIT_GIVE_UP_MS = 10_000;
/** Longest the intro may stay in "cracking" (clip ~3 s + slack for a stall) before idle takes over. */
export const INTRO_MAX_MS = 11_000;

/**
 * Watchdog for the intro: how long the current view may last before the stage
 * forces idle (marking the device seen). A stalled download fires no ended/error
 * event and leaves play() pending, so without this the stage could sit in
 * "waiting" or "cracking" forever — and stageAfterTick never leaves "cracking".
 */
export function introWatchdogMs(view: StageView): number | null {
  if (view === "waiting") return WAIT_GIVE_UP_MS;
  if (view === "cracking") return INTRO_MAX_MS;
  return null;
}

/**
 * Why the intro stopped:
 *   ended        the clip played to the end
 *   unsupported  this device can't play it (no WebGL, shader/decoder failure)
 *   network      the clip failed to download
 *   timeout      the watchdog gave up (stalled download)
 *   refused      play() was refused (autoplay policy, Low Power Mode)
 */
export type IntroEnd = "ended" | "unsupported" | "network" | "timeout" | "refused";

/**
 * Only a finished intro, or one this device can never play, marks the device "seen".
 * Transient failures (slow office Wi-Fi, a refused play()) leave the flag alone so the
 * visitor gets the intro on the next visit instead of losing it for good.
 */
export function introEndMarksSeen(reason: IntroEnd): boolean {
  return reason === "ended" || reason === "unsupported";
}
