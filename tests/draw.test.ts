import { describe, expect, it } from "vitest";
import { buildLayout, reelTarget } from "../src/lib/draw-shared";

describe("slot NIK undian", () => {
  it("kolom = NIK terpanjang, titik hanya bila semua NIK punya titik di posisi itu", () => {
    const l = buildLayout(["04.14143", "04.5294", "00.0091"]);
    expect(l.cols).toBe(7);
    expect(l.dots).toEqual([2]);
  });

  it("campuran CMD + OS: 8 kolom, hanya titik setelah kolom 2; kolom 1 bisa huruf A", () => {
    const l = buildLayout(["04.14143", "A1.23.4567"]);
    expect(l.cols).toBe(8);
    expect(l.dots).toEqual([2]);
    expect(l.symbols[0]).toContain("A");
    expect(l.symbols[0].at(-1)).toBe("");
  });

  it("OS saja: dua titik (A1.23.4567)", () => {
    expect(buildLayout(["A1.23.4567", "A1.02.0001"]).dots).toEqual([2, 4]);
  });

  it("NIK lebih pendek dari jumlah kolom → kolom sisa kosong", () => {
    expect(reelTarget("04.14", 7)).toEqual(["0", "4", "1", "4", "", "", ""]);
    expect(reelTarget("A1.23.4567", 8)).toEqual(["A", "1", "2", "3", "4", "5", "6", "7"]);
  });

  it("kategori kosong tetap punya 7 kolom", () => {
    expect(buildLayout([]).cols).toBe(7);
  });
});
