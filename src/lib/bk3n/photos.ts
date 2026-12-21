// Foto temuan UAUC: divalidasi, dikompresi ke webp, metadata (EXIF/GPS) dibuang, disimpan di luar /media publik.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "../http";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const UPLOAD_ROOT = path.join(process.cwd(), "storage", "uploads");

// Proxy Next memotong body > 10 MB sehingga formData() gagal tanpa pesan jelas: tolak lebih dulu.
export const MAX_REQUEST_BYTES = 10 * 1024 * 1024;
export function assertUploadSize(contentLength: string | null) {
  if (contentLength && Number(contentLength) > MAX_REQUEST_BYTES)
    throw new ApiError(413, "TOO_LARGE", "Ukuran foto terlalu besar. Pakai foto maksimal 10 MB, atau ambil ulang dengan kamera ponsel.");
}

export async function processUaucPhoto(buf: Buffer): Promise<Buffer> {
  if (buf.length > MAX_PHOTO_BYTES) throw new ApiError(400, "TOO_LARGE", "Ukuran foto maksimal 10 MB.");
  let format: string | undefined;
  try {
    format = (await sharp(buf).metadata()).format;
  } catch {
    throw new ApiError(400, "BAD_IMAGE", "File bukan gambar yang valid.");
  }
  if (!format || !["jpeg", "png", "webp"].includes(format)) throw new ApiError(400, "BAD_FORMAT", "Format foto harus JPG, PNG, atau WebP.");
  // Sisi terpanjang maks 1600 px (foto panorama/screenshot sangat tinggi ikut mengecil).
  // sharp tidak menyalin metadata ke output kecuali diminta (withMetadata) → EXIF/GPS hilang.
  return sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
}

/** Simpan foto yang sudah diproses; kembalikan path relatif terhadap storage/uploads. */
export async function saveUaucPhoto(webp: Buffer): Promise<string> {
  const rel = path.posix.join("uauc", new Date().toISOString().slice(0, 7), `${crypto.randomBytes(12).toString("hex")}.webp`);
  await fs.mkdir(path.join(UPLOAD_ROOT, path.dirname(rel)), { recursive: true });
  await fs.writeFile(path.join(UPLOAD_ROOT, rel), webp);
  return rel;
}

export async function deleteUaucPhoto(rel: string) {
  await fs.rm(path.join(UPLOAD_ROOT, rel), { force: true });
}
