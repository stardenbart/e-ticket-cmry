import { describe, expect, it } from "vitest";
import { parseCursor } from "@/lib/bk3n/feed";

describe("feed cursor", () => {
  it("parses a valid cursor", () => {
    const c = parseCursor("2026-12-20T01:02:03.000Z|4c67c6a2-73ea-453a-ae57-296d74839e9f");
    expect(c?.id).toBe("4c67c6a2-73ea-453a-ae57-296d74839e9f");
    expect(c?.at.toISOString()).toBe("2026-12-20T01:02:03.000Z");
  });
  it("rejects junk, bad dates, bad ids and oversized input", () => {
    expect(parseCursor(null)).toBeNull();
    expect(parseCursor("")).toBeNull();
    expect(parseCursor("nope")).toBeNull();
    expect(parseCursor("not-a-date|4c67c6a2-73ea-453a-ae57-296d74839e9f")).toBeNull();
    expect(parseCursor("2026-12-20T01:02:03.000Z|1 OR 1=1")).toBeNull();
    expect(parseCursor("2026-12-20T01:02:03.000Z|" + "a".repeat(200))).toBeNull();
  });
});
