// Batas proxy Next = 10 MB per request (dua foto + teks). Foto hasil kompres jauh di bawahnya;
// yang tidak bisa dikompres browser (mis. HEIC di Chrome desktop) dan masih besar ditolak di sini.
export const MAX_CLIENT_PHOTO_BYTES = 9 * 1024 * 1024;
export const photoTooLarge = (b: { size: number }) => b.size > MAX_CLIENT_PHOTO_BYTES;
