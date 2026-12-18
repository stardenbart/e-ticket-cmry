import { describe, expect, it } from "vitest";
import { isK3StageMounted, registerK3Stage, subscribeK3Stage } from "@/components/k3/stage-presence";

describe("K3 stage presence store", () => {
  it("tracks mounts with a counter (StrictMode mount → unmount → mount)", () => {
    expect(isK3StageMounted()).toBe(false);
    const a = registerK3Stage();
    a();
    const b = registerK3Stage();
    expect(isK3StageMounted()).toBe(true);
    b();
    expect(isK3StageMounted()).toBe(false);
  });

  it("a double cleanup does not go negative", () => {
    const a = registerK3Stage();
    a();
    a();
    const b = registerK3Stage();
    expect(isK3StageMounted()).toBe(true);
    b();
  });

  it("notifies subscribers on change", () => {
    let n = 0;
    const off = subscribeK3Stage(() => n++);
    const a = registerK3Stage();
    a();
    off();
    registerK3Stage()();
    expect(n).toBe(2);
  });
});
