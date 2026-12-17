// Aset BK3N dari folder desain (JPEG mentah tidak masuk git):
//   public/images/bk3n/crests/<house-id>.webp  — 8 lambang house dari "Department Icon.jpeg" (grid 4×2)
//   public/images/bk3n/burhan-letter.webp      — Burhan memegang surat (pose kanan bawah "Mascot.jpeg")
// Latar dibuat transparan dengan flood-fill dari tepi potongan (warna mirip latar → alpha 0).
//   node scripts/bk3n-assets.mjs "C:/Users/.../Asset Gambar Desain BK3N"
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) throw new Error("Pakai: node scripts/bk3n-assets.mjs <folder aset desain>");
const OUT = "public/images/bk3n";
const HOUSES = ["prod-cmd-1", "prod-cmd-2", "prod-cmd-3", "qc", "office", "hrga-security", "epm", "ppic-ds-wh"];

/** Potong area lalu hapus latar yang tersambung ke tepi potongan. */
async function cutout(file, box, tolerance, out, width) {
  const { data, info } = await sharp(path.join(SRC, file)).extract(box).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg = [data[0], data[1], data[2]];
  const near = (p) => Math.abs(data[p] - bg[0]) + Math.abs(data[p + 1] - bg[1]) + Math.abs(data[p + 2] - bg[2]) <= tolerance;
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !near(i * 4)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  // Haluskan tepi: piksel opak yang bertetangga dengan latar dibuat semi-transparan.
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w;
    const n = (x > 0 && seen[i - 1]) + (x < w - 1 && seen[i + 1]) + (i >= w && seen[i - w]) + (i < w * (h - 1) && seen[i + w]);
    if (n) data[i * 4 + 3] = 255 - n * 50;
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ threshold: 1 })
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 86, alphaQuality: 90 })
    .toFile(out);
  console.log(out);
}

await fs.mkdir(`${OUT}/crests`, { recursive: true });
const cw = 1536 / 4;
const ch = 1024 / 2;
for (const [i, id] of HOUSES.entries()) {
  const box = { left: Math.round((i % 4) * cw), top: Math.round(Math.floor(i / 4) * ch), width: Math.round(cw), height: Math.round(ch) };
  await cutout("Department Icon.jpeg", box, 40, `${OUT}/crests/${id}.webp`, 320);
}
await cutout("Mascot.jpeg", { left: 1010, top: 520, width: 438, height: 566 }, 34, `${OUT}/burhan-letter.webp`, 360);
