import { describe, expect, it } from "vitest";
import { buildRift, innerRadius, radiusAt, reachT, riftBaseRadius, riftStep, shards, stepSize } from "@/components/k3/rift-geometry";

const WIB_MIDNIGHT_JAN1 = Date.parse("2027-01-01T00:00:00+07:00");
const at = (iso: string) => Date.parse(iso);

describe("rift geometry", () => {
  const r = buildRift();

  it("is deterministic for the same seed", () => {
    const b = buildRift();
    expect(radiusAt(b, 1.234, 0.8)).toBe(radiusAt(r, 1.234, 0.8));
    expect(b.cracks[3].pts.length).toBe(r.cracks[3].pts.length);
  });

  it("is closed at t=0 and grows with t at every angle", () => {
    for (let i = 0; i < 64; i++) {
      const th = (i / 64) * Math.PI * 2;
      expect(radiusAt(r, th, 0)).toBe(0);
      expect(radiusAt(r, th, 0.3)).toBeLessThan(radiusAt(r, th, 0.6));
      expect(radiusAt(r, th, 0.6)).toBeLessThan(radiusAt(r, th, 1));
    }
  });

  it("keeps an irregular but bounded rim at full size", () => {
    const vals = Array.from({ length: 360 }, (_, i) => radiusAt(r, (i / 360) * Math.PI * 2, 1));
    expect(Math.min(...vals)).toBeGreaterThan(0.5);
    expect(Math.max(...vals)).toBeLessThan(1.6);
    expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.15); // not a plain circle
  });

  it("inner radius grows with the daily step (countdown room)", () => {
    const sizes = [1, 2, 3, 4].map((s) => innerRadius(r, stepSize(s)));
    expect(sizes[0]).toBeGreaterThan(0.25);
    for (let i = 1; i < 4; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
  });

  it("chips break loose middle-first", () => {
    const near = reachT(r, 0.5, 0.2);
    const far = reachT(r, 0.5, 0.9);
    expect(near).toBeLessThan(far);
  });

  it("shatter covers rings from the rim outward", () => {
    const s = shards(r, 1, 3);
    expect(s.length).toBeGreaterThan(30);
    expect(Math.min(...s.map((x) => x.ring))).toBe(0);
    expect(Math.max(...s.map((x) => Math.hypot(x.cx, x.cy)))).toBeGreaterThan(2);
  });

  it("base radius fits wide and tall screens", () => {
    expect(riftBaseRadius(1920, 1080)).toBeCloseTo(399.6, 0);
    expect(riftBaseRadius(390, 844)).toBeCloseTo(171.6, 0);
  });
});

describe("riftStep (WIB days left to release)", () => {
  it("28 → 31 Dec map to steps 1 → 4 for a 1 Jan 00:00 WIB release", () => {
    expect(riftStep(at("2026-12-28T09:00:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(1);
    expect(riftStep(at("2026-12-29T00:00:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(2);
    expect(riftStep(at("2026-12-30T23:59:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(3);
    expect(riftStep(at("2026-12-31T08:00:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(4);
  });
  it("before the 28th stays at step 1; no date → 1", () => {
    expect(riftStep(at("2026-12-20T09:00:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(1);
    expect(riftStep(Date.now(), null)).toBe(1);
  });
  it("uses WIB days, not UTC (00:30 WIB is already the next day)", () => {
    expect(riftStep(at("2026-12-29T00:30:00+07:00"), WIB_MIDNIGHT_JAN1)).toBe(2);
  });
});
