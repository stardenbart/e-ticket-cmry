// Stacked-alpha encoder for the Bulan K3 crack clips, using a system ffmpeg.
//
//   node scripts/k3-encode.mjs <pngDir> <out.mp4> [--crf 26] [--still out.webp]
//
// <pngDir> holds RGBA frames 0000.png, 0001.png, … rendered by design/k3/build_crack.py.
// Each output frame is twice as wide: colour on the left, alpha as greyscale on the right
// (read back by src/components/k3/stacked-alpha-video.tsx). H.264, yuv420p, 30 fps,
// +faststart, no audio. --still writes the last frame as an RGBA WebP (resting pose).
//
// If <pngDir>/stacked/ exists (written by design/k3/encode_stacked.py: colour already
// filled under alpha = 0 and the mask levels crushed), those frames are encoded as-is.
// Otherwise ffmpeg builds the stack itself; the alpha is still crushed (0–3 → 0,
// 252–255 → 255) but colour under alpha = 0 is left as rendered.
//
// Needs ffmpeg on PATH (e.g. `winget install Gyan.FFmpeg`). Without it, use the
// Blender-only path in design/k3/README.md.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/k3-encode.mjs <pngDir> <out.mp4> [--crf 26] [--still out.webp]");
  process.exit(1);
}

const args = process.argv.slice(2);
const pos = [];
const opt = { crf: "26", still: null };
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--crf") opt.crf = args[++i];
  else if (args[i] === "--still") opt.still = args[++i];
  else pos.push(args[i]);
}
if (pos.length !== 2) usage();
const [pngDir, out] = pos;
if (!fs.existsSync(pngDir)) usage(`no such folder: ${pngDir}`);

const frames = fs
  .readdirSync(pngDir)
  .filter((f) => /^\d{4}\.png$/.test(f))
  .sort();
if (frames.length === 0) usage(`no NNNN.png frames in ${pngDir}`);

const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
if (ff.error) usage("ffmpeg not found on PATH");

const stackedDir = path.join(pngDir, "stacked");
const preStacked = fs.existsSync(path.join(stackedDir, "0000.png"));
const common = [
  "-y",
  "-framerate", "30",
  "-start_number", "0",
];
const enc = [
  "-an",
  "-c:v", "libx264",
  "-pix_fmt", "yuv420p",
  "-crf", opt.crf,
  "-preset", "slow",
  "-g", "30",
  "-movflags", "+faststart",
  out,
];
const ffArgs = preStacked
  ? [...common, "-i", path.join(stackedDir, "%04d.png"), ...enc]
  : [
      ...common,
      "-i", path.join(pngDir, "%04d.png"),
      "-filter_complex",
      // rgb half on a black matte is fine here: the shader uses straight alpha and the
      // mask hides it; alpha half gets its levels crushed so no faint haze survives.
      "[0:v]format=rgba,split[a][b];" +
        "[a]format=rgb24[rgb];" +
        "[b]alphaextract,lut=y='clip((val-3)*255/249,0,255)',format=rgb24[al];" +
        "[rgb][al]hstack=inputs=2,format=yuv420p[v]",
      "-map", "[v]",
      ...enc,
    ];

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const run = spawnSync("ffmpeg", ffArgs, { stdio: "inherit" });
if (run.status !== 0) process.exit(run.status ?? 1);
console.log(`${out}: ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);

if (opt.still) {
  const last = path.join(pngDir, frames[frames.length - 1]);
  await sharp(last).webp({ quality: 88, alphaQuality: 100 }).toFile(opt.still);
  console.log(`${opt.still}: ${(fs.statSync(opt.still).size / 1e3).toFixed(0)} kB`);
}
