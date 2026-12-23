// Dipakai server (parser impor) dan browser (pencocokan isi ZIP).

/** Nama file foto tanpa folder, huruf kecil, untuk dicocokkan dengan isi ZIP. */
export function photoKey(v: string): string | null {
  const base = v.trim().split(/[\\/]/).pop()?.trim().toLowerCase() ?? "";
  return base || null;
}

export const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;
