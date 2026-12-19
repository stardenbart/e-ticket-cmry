import { describe, expect, it } from "vitest";
import {
  INTRO_MAX_MS,
  WAIT_GIVE_UP_MS,
  growFrom,
  initialView,
  introEndMarksSeen,
  introWatchdogMs,
  markSeen,
  readRiftT,
  readSeen,
  stageAfterTick,
} from "@/components/k3/stage-state";

describe("initialView", () => {
  it("first visit plays the intro", () =>
    expect(initialView({ seen: false, reducedMotion: false, released: false, loggedIn: false })).toBe("intro"));
  it("seen device goes straight to idle", () =>
    expect(initialView({ seen: true, reducedMotion: false, released: false, loggedIn: false })).toBe("idle"));
  it("reduced motion skips the intro", () =>
    expect(initialView({ seen: false, reducedMotion: true, released: false, loggedIn: false })).toBe("idle"));
  it("released + logged out → gate", () =>
    expect(initialView({ seen: true, reducedMotion: false, released: true, loggedIn: false })).toBe("gate"));
  it("released + logged in, not shattered yet → unveil (tap to shatter)", () =>
    expect(initialView({ seen: false, reducedMotion: false, released: true, loggedIn: true })).toBe("unveil"));
  it("released + logged in, already shattered on this device → next", () =>
    expect(initialView({ seen: true, reducedMotion: false, released: true, loggedIn: true, unveiled: true })).toBe("home"));
});

describe("growFrom (rift grows day by day)", () => {
  it("yesterday's smaller size grows to today's", () => expect(growFrom(0.55, 0.7)).toBe(0.55));
  it("new device starts at today's size", () => expect(growFrom(0, 0.7)).toBe(0.7));
  it("same or bigger stays", () => expect(growFrom(0.85, 0.7)).toBe(0.7));
});

describe("rift size storage", () => {
  it("reads a stored size", () => expect(readRiftT({ getItem: () => "0.7" })).toBe(0.7));
  it("garbage or blocked storage → 0", () => {
    expect(readRiftT({ getItem: () => "abc" })).toBe(0);
    expect(
      readRiftT({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe(0);
  });
  it("clamps to 0…1", () => expect(readRiftT({ getItem: () => "7" })).toBe(1));
});

describe("stageAfterTick", () => {
  it("reaching zero logged out → gate", () =>
    expect(stageAfterTick("idle", { now: 10, releaseAt: 10, loggedIn: false })).toBe("gate"));
  it("reaching zero logged in → unveil", () =>
    expect(stageAfterTick("idle", { now: 10, releaseAt: 10, loggedIn: true })).toBe("unveil"));
  it("never interrupts the shatter", () =>
    expect(stageAfterTick("shattering", { now: 10, releaseAt: 10, loggedIn: true })).toBe("shattering"));
  it("before zero stays", () => expect(stageAfterTick("idle", { now: 9, releaseAt: 10, loggedIn: false })).toBe("idle"));
  it("no release time stays", () =>
    expect(stageAfterTick("idle", { now: 99, releaseAt: null, loggedIn: false })).toBe("idle"));
  it("never cuts the intro", () =>
    expect(stageAfterTick("cracking", { now: 10, releaseAt: 10, loggedIn: false })).toBe("cracking"));
});

describe("seen flag", () => {
  it("readSeen survives a throwing storage", () =>
    expect(
      readSeen({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe(false));
  it("readSeen reads the flag", () => expect(readSeen({ getItem: () => "1" })).toBe(true));
  it("markSeen survives a throwing storage", () =>
    expect(() =>
      markSeen({
        setItem: () => {
          throw new Error("quota");
        },
      }),
    ).not.toThrow());
});

describe("introWatchdogMs", () => {
  it("waiting gives up after WAIT_GIVE_UP_MS", () => expect(introWatchdogMs("waiting")).toBe(WAIT_GIVE_UP_MS));
  it("cracking is capped at INTRO_MAX_MS", () => expect(introWatchdogMs("cracking")).toBe(INTRO_MAX_MS));
  it("cap leaves room for a ~3 s clip plus a stall", () => expect(INTRO_MAX_MS).toBeGreaterThanOrEqual(9_000));
  it.each(["intro", "idle", "gate", "unveil", "shattering", "next", "home"] as const)("%s has no watchdog", (v) => expect(introWatchdogMs(v)).toBeNull());
});

describe("introEndMarksSeen", () => {
  it.each(["ended", "unsupported"] as const)("%s marks the device seen", (r) => expect(introEndMarksSeen(r)).toBe(true));
  it.each(["network", "timeout", "refused"] as const)("%s (transient) does not", (r) => expect(introEndMarksSeen(r)).toBe(false));
});
