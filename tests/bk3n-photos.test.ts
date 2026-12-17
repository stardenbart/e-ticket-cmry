import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { MAX_PHOTO_BYTES, processUaucPhoto } from "@/lib/bk3n/photos";

describe("foto UAUC", () => {
  it("diubah ke webp, lebar maksimal 1600 px", async () => {
    const png = await sharp({ create: { width: 2000, height: 10, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const out = await processUaucPhoto(png);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1600);
  });

  it("metadata (EXIF/GPS) dibuang", async () => {
    const jpg = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#000000" } })
      .jpeg()
      .withExif({ IFD0: { Artist: "rahasia" } })
      .toBuffer();
    const out = await processUaucPhoto(jpg);
    expect((await sharp(out).metadata()).exif).toBeUndefined();
  });

  it("bukan gambar ditolak dengan kode BAD_IMAGE", async () => {
    await expect(processUaucPhoto(Buffer.from("bukan gambar sama sekali"))).rejects.toMatchObject({ code: "BAD_IMAGE" });
  });

  it("lebih dari 10 MB ditolak dengan kode TOO_LARGE", async () => {
    expect(MAX_PHOTO_BYTES).toBe(10 * 1024 * 1024);
    await expect(processUaucPhoto(Buffer.alloc(MAX_PHOTO_BYTES + 1))).rejects.toMatchObject({ code: "TOO_LARGE" });
  });
});
