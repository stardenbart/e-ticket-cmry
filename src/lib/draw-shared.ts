// Tata letak slot NIK undian — dipakai server (layout + target) dan layar undian di browser.

export type ReelLayout = {
  /** jumlah kolom = NIK terpanjang di kategori; NIK yang lebih pendek menyisakan kolom kosong di kanan */
  cols: number;
  /** titik pemisah antarkolom — selalu kosong: slot tidak menampilkan titik agar format NIK CMD/OS tidak terlihat */
  dots: number[];
  /** simbol yang bisa muncul per kolom ("" = kosong) */
  symbols: string[][];
};

/** "04.14143" → chars [0,4,1,4,1,4,3], pemisah setelah karakter ke-2. */
export function splitCode(src: string) {
  const chars: string[] = [];
  const seps = new Set<number>();
  for (const ch of src.toUpperCase()) {
    if (/[A-Z0-9]/.test(ch)) chars.push(ch);
    else if (chars.length) seps.add(chars.length);
  }
  return { chars, seps };
}

export function buildLayout(sources: string[]): ReelLayout {
  const codes = sources.map(splitCode).filter((c) => c.chars.length);
  const cols = codes.length ? Math.max(...codes.map((c) => c.chars.length)) : 7;
  const dots: number[] = [];
  const symbols = Array.from({ length: cols }, (_, i) => {
    const s = new Set("0123456789".split(""));
    for (const c of codes) if (c.chars[i]) s.add(c.chars[i]);
    return [...[...s].sort(), ""];
  });
  return { cols, dots, symbols };
}

/** Karakter tempat tiap kolom berhenti; kolom sisa (NIK lebih pendek) = "" (kosong, tidak muncul angka). */
export function reelTarget(src: string, cols: number) {
  const { chars } = splitCode(src);
  return Array.from({ length: cols }, (_, i) => chars[i] ?? "");
}
