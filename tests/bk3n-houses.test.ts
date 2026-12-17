import { describe, expect, it } from "vitest";
import { scoreHouses } from "@/lib/bk3n/houses";

describe("skor house berbobot per jumlah karyawan", () => {
  it("house kecil tapi aktif menang: Office 60 org 120 poin vs CMD 3 359 org 500 poin", () => {
    const r = scoreHouses({
      houses: [
        { id: "office", headcount: 60 },
        { id: "prod-cmd-3", headcount: 359 },
      ],
      points: [
        { houseId: "office", segment: "UAUC", points: 120 },
        { houseId: "prod-cmd-3", segment: "UAUC", points: 500 },
      ],
      weights: { UAUC: 1 },
    });
    expect(r.map((x) => [x.houseId, x.total])).toEqual([
      ["office", 200],
      ["prod-cmd-3", 139.3],
    ]);
  });

  it("skor total = Σ bobot × skor per bagian", () => {
    const r = scoreHouses({
      houses: [{ id: "qc", headcount: 100 }],
      points: [
        { houseId: "qc", segment: "UAUC", points: 50 },
        { houseId: "qc", segment: "GOOD", points: 40 },
      ],
      weights: { UAUC: 1, GOOD: 0.5 },
    });
    expect(r[0].segments).toEqual({ UAUC: 50, GOOD: 40 });
    expect(r[0].total).toBe(70);
  });

  it("headcount 0 tidak membagi nol dan house tanpa poin tetap muncul", () => {
    const r = scoreHouses({
      houses: [
        { id: "epm", headcount: 0 },
        { id: "qc", headcount: 10 },
      ],
      points: [{ houseId: "epm", segment: "UAUC", points: 30 }],
      weights: { UAUC: 1 },
    });
    expect(r.find((x) => x.houseId === "epm")!.total).toBe(0);
    expect(r.find((x) => x.houseId === "qc")!.total).toBe(0);
  });
});
