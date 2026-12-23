// Batas proxy Next = 10 MB per request (dua foto + teks). Foto hasil kompres jauh di bawahnya;
// yang tidak bisa dikompres browser (mis. HEIC di Chrome desktop) dan masih besar ditolak di sini.
export const MAX_CLIENT_PHOTO_BYTES = 9 * 1024 * 1024;
export const photoTooLarge = (b: { size: number }) => b.size > MAX_CLIENT_PHOTO_BYTES;

/** Perkecil foto di browser (maks 1600 px, JPEG) agar unggahan ringan & di bawah batas body server. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // format yang tidak bisa dibaca browser: biarkan server yang menolak dengan pesan jelas
  }
}
