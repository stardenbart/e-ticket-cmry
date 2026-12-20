import { describe, expect, it } from "vitest";
import { currentStreak, isStreakDay, streakBonuses, streakRuns } from "@/lib/bk3n/streak";

// 2026-12-14 is a Monday.
const days = (...d: string[]) => new Set(d);

describe("streak Mon–Sat", () => {
  it("Sunday is not a streak day", () => {
    expect(isStreakDay("2026-12-20")).toBe(false);
    expect(isStreakDay("2026-12-19")).toBe(true);
  });

  it("Saturday to Monday continues across Sunday", () => {
    expect(currentStreak(days("2026-12-18", "2026-12-19", "2026-12-21"), "2026-12-21")).toBe(3);
  });

  it("a missed working day resets", () => {
    expect(currentStreak(days("2026-12-14", "2026-12-16", "2026-12-17"), "2026-12-17")).toBe(2);
  });

  it("today not done yet keeps yesterday's streak", () => {
    expect(currentStreak(days("2026-12-16", "2026-12-17"), "2026-12-18")).toBe(2);
    expect(currentStreak(days("2026-12-19"), "2026-12-20")).toBe(1); // Sunday today
  });

  it("no activity is zero", () => {
    expect(currentStreak(days(), "2026-12-18")).toBe(0);
  });

  it("Sunday activity neither extends nor breaks", () => {
    expect(currentStreak(days("2026-12-19", "2026-12-20", "2026-12-21"), "2026-12-21")).toBe(2);
  });

  it("runs and milestone bonuses", () => {
    const d: string[] = [];
    for (let i = 0; i < 17; i++) {
      const t = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
      if (isStreakDay(t)) d.push(t);
    }
    const runs = streakRuns(new Set(d));
    expect(runs).toEqual([{ start: "2026-12-01", length: 15 }]);
    expect(streakBonuses(runs)).toEqual([
      { start: "2026-12-01", k: 1, points: 10 },
      { start: "2026-12-01", k: 2, points: 20 },
    ]);
  });

  it("milestone pay caps at 30", () => {
    expect(streakBonuses([{ start: "2026-01-01", length: 35 }]).map((b) => b.points)).toEqual([10, 20, 30, 30, 30]);
  });
});
