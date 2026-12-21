import { describe, expect, it } from "vitest";
import { skyLevel } from "@/app/(site)/status/star-owl";

describe("skyLevel (rasi bintang kalender Status)", () => {
  it("is empty when nothing was done", () => {
    expect(skyLevel(0, 1)).toBe(0);
    expect(skyLevel(0, 3)).toBe(0);
  });

  it("is complete once every open daily activity is done", () => {
    expect(skyLevel(1, 1)).toBe(3);
    expect(skyLevel(2, 2)).toBe(3);
    expect(skyLevel(3, 3)).toBe(3);
    expect(skyLevel(4, 3)).toBe(3);
  });

  it("steps up in between", () => {
    expect(skyLevel(1, 3)).toBe(1);
    expect(skyLevel(2, 3)).toBe(2);
    expect(skyLevel(1, 2)).toBe(1);
  });
});
