// Moves an MP4's `moov` atom in front of `mdat` (same as ffmpeg's -movflags +faststart),
// so a browser can start playing before the whole file has arrived. Blender's FFmpeg
// writer puts `moov` at the end; design/k3/README.md runs this after encoding.
//
//   node scripts/k3-faststart.mjs <file.mp4> [more.mp4 …]   (rewrites in place)
//
// Writes <file>.faststart.tmp first and renames it over the original, so an interrupted run
// never leaves a half-written MP4 behind.
import fs from "node:fs";

function atoms(buf, start, end) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    let size = buf.readUInt32BE(o);
    const type = buf.toString("latin1", o + 4, o + 8);
    let header = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(o + 8));
      header = 16;
    } else if (size === 0) {
      size = end - o;
    }
    out.push({ type, start: o, size, header });
    o += size;
  }
  return out;
}

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf", "udta"]);

function patchOffsets(buf, start, end, delta) {
  for (const a of atoms(buf, start, end)) {
    const body = a.start + a.header;
    if (CONTAINERS.has(a.type)) {
      patchOffsets(buf, body, a.start + a.size, delta);
    } else if (a.type === "stco") {
      const n = buf.readUInt32BE(body + 4);
      for (let i = 0; i < n; i++) {
        const p = body + 8 + i * 4;
        const v = buf.readUInt32BE(p) + delta;
        if (v > 0xffffffff) throw new Error("stco overflow; needs co64");
        buf.writeUInt32BE(v, p);
      }
    } else if (a.type === "co64") {
      const n = buf.readUInt32BE(body + 4);
      for (let i = 0; i < n; i++) {
        const p = body + 8 + i * 8;
        buf.writeBigUInt64BE(buf.readBigUInt64BE(p) + BigInt(delta), p);
      }
    }
  }
}

for (const file of process.argv.slice(2)) {
  const buf = fs.readFileSync(file);
  const top = atoms(buf, 0, buf.length);
  const moovI = top.findIndex((a) => a.type === "moov");
  const mdatI = top.findIndex((a) => a.type === "mdat");
  if (moovI < 0 || mdatI < 0) throw new Error(`${file}: no moov/mdat`);
  if (moovI < mdatI) {
    console.log(`${file}: already faststart`);
    continue;
  }
  const moov = Buffer.from(buf.subarray(top[moovI].start, top[moovI].start + top[moovI].size));
  patchOffsets(moov, 8, moov.length, moov.length);
  const parts = [];
  for (let i = 0; i < top.length; i++) {
    if (i === moovI) continue;
    if (i === mdatI) parts.push(moov);
    parts.push(buf.subarray(top[i].start, top[i].start + top[i].size));
  }
  const tmp = `${file}.faststart.tmp`;
  fs.writeFileSync(tmp, Buffer.concat(parts));
  fs.renameSync(tmp, file);
  console.log(`${file}: moov moved to front (${moov.length} bytes)`);
}
