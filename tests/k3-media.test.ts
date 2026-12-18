import { describe, expect, it } from "vitest";
import { K3_WORLD, heroSrc, pickFraming } from "@/components/k3/media";

describe("pickFraming", () => {
  it("landscape is wide", () => expect(pickFraming(1920, 1080)).toBe("wide"));
  it("portrait phone is tall", () => expect(pickFraming(390, 844)).toBe("tall"));
  it("square is wide", () => expect(pickFraming(800, 800)).toBe("wide"));
});

describe("media paths", () => {
  it("hero per framing", () => {
    expect(heroSrc("wide")).toBe("/media/k3/crack-start-wide.webp");
    expect(heroSrc("tall")).toBe("/media/k3/crack-start-tall.webp");
  });
  it("K3 world is the BK3N nightscape", () => {
    expect(K3_WORLD.src).toBe("/images/bk3n/nightscape-1672.webp");
    expect(K3_WORLD.srcSet).toContain("nightscape-1080.webp 1080w");
  });
});
