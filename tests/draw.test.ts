import { describe, expect, it } from "vitest";
import { buildLayout, reelTarget } from "../src/lib/draw-shared";

describe("slot NIK undian", () => {
  it("kolom = NIK terpanjang; slot tidak pernah menampilkan titik pemisah (format CMD/OS tidak terlihat)", () => {
    const l = buildLayout(["04.14143", "04.5294", "00.0091"]);
    expect(l.cols).toBe(7);
    expect(l.dots).toEqual([]);
  });

  it("campuran CMD + OS: 8 kolom tanpa titik; kolom 1 bisa huruf A", () => {
    const l = buildLayout(["04.14143", "A1.23.4567"]);
    expect(l.cols).toBe(8);
    expect(l.dots).toEqual([]);
    expect(l.symbols[0]).toContain("A");
    expect(l.symbols[0].at(-1)).toBe("");
  });

  it("NIK lebih pendek dari jumlah kolom → kolom sisa kosong", () => {
    expect(reelTarget("04.14", 7)).toEqual(["0", "4", "1", "4", "", "", ""]);
    expect(reelTarget("A1.23.4567", 8)).toEqual(["A", "1", "2", "3", "4", "5", "6", "7"]);
  });

  it("kategori kosong tetap punya 7 kolom", () => {
    expect(buildLayout([]).cols).toBe(7);
  });
});
