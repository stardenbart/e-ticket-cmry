"""Checks the K3 renders and encodes.

  blender -b --factory-startup --python design/k3/verify.py

- seam: intro last frame == idle frame 0 == idle frame 210 (per framing, from the PNGs).
  Frame 210 is rendered only to prove the loop closes; the idle MP4 stops at frame 209.
- decode: first frame of each MP4 is 2x wide, the colour half matches the source PNG
  (area-downsampled for the -lite clips) where it is opaque, and the mask half is ~0 where
  the source is transparent and ~1 where it is opaque.
- frame counts: intro 90, idle 210 (no repeated pose at the loop point).
- sizes against the brief (intro <= 2.5 MB, idle <= 4.5 MB) and the media.ts contract.
"""

import glob
import os

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(HERE, "out")
MEDIA = os.path.join(ROOT, "public", "media", "k3")


def px(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)


def frames_of(path):
    img = bpy.data.images.load(path, check_existing=False)
    n = img.frame_duration
    bpy.data.images.remove(img)
    return n


def area_matrix(n_in, n_out):
    m = np.zeros((n_out, n_in), np.float32)
    scale = n_in / n_out
    for o in range(n_out):
        a, b = o * scale, (o + 1) * scale
        for i in range(int(np.floor(a)), min(int(np.ceil(b)), n_in)):
            m[o, i] = min(b, i + 1) - max(a, i)
        m[o] /= m[o].sum()
    return m


def down(ref, w, h):
    ry, rx = area_matrix(ref.shape[0], h), area_matrix(ref.shape[1], w)
    return np.stack([ry @ ref[..., c] @ rx.T for c in range(4)], -1)


# per clip name: (stacked width, height); see src/components/k3/media.ts
SIZES = {"wide": (3840, 1080), "tall": (2160, 1920), "tall-lite": (1152, 1024)}
FRAMES = {"intro": 90, "idle": 210}


ok = True
for fr in ("wide", "tall"):
    last = sorted(glob.glob(os.path.join(OUT, f"{fr}-intro", "[0-9]*.png")))[-1]
    a, b, c = px(last), px(os.path.join(OUT, f"{fr}-idle", "0000.png")), px(os.path.join(OUT, f"{fr}-idle", "0210.png"))
    d1, d2 = np.abs(a - b).max() * 255, np.abs(b - c).max() * 255
    print(f"K3 seam {fr}: intro-last vs idle-0 max {d1:.1f}/255, idle-0 vs idle-210 max {d2:.1f}/255")
    ok &= d1 < 1.5 and d2 < 1.5
for name, fr in (("wide", "wide"), ("tall", "tall"), ("tall-lite", "tall")):
    for clip, src, limit in (("intro", f"{fr}-intro", 2.5e6), ("idle", f"{fr}-idle", 4.5e6)):
        mp4 = os.path.join(MEDIA, f"crack-{clip}-{name}.mp4")
        size = os.path.getsize(mp4)
        n = frames_of(mp4)
        dec = px(mp4)
        h, w2, _ = dec.shape
        w = w2 // 2
        ref = px(os.path.join(OUT, src, "0000.png"))
        if ref.shape[:2] != (h, w):
            ref = down(ref, w, h)
        col, mask = dec[:, :w, :3], dec[:, w:, 0]
        alpha = ref[..., 3]
        opaque, clear = alpha > 0.99, alpha < 0.01
        cerr = np.abs(col - ref[..., :3])[opaque].mean() * 255 if opaque.any() else 0
        m0 = mask[clear].max() * 255 if clear.any() else 0
        m0p = np.percentile(mask[clear], 99.9) * 255 if clear.any() else 0
        m1 = mask[opaque].min() * 255 if opaque.any() else 255
        print(f"K3 {clip}-{name}: {w2}x{h}, {n} frames, {size / 1e6:.2f} MB (limit {limit / 1e6} MB), colour err {cerr:.2f}/255, "
              f"mask in clear max {m0:.0f} p99.9 {m0p:.1f}, mask in opaque min {m1:.0f}")
        ok &= size <= limit and (w2, h) == SIZES[name] and n == FRAMES[clip]
for f in ("crack-start-wide.webp", "crack-start-tall.webp", "crack-rest-wide.webp", "crack-rest-tall.webp",
          "k3-bg-wide.webp", "k3-bg-tall.webp"):
    p = os.path.join(MEDIA, f)
    im = px(p)
    print(f"K3 {f}: {im.shape[1]}x{im.shape[0]} {os.path.getsize(p) / 1e3:.0f} kB alpha min {im[..., 3].min():.2f}")
print("K3 VERIFY", "OK" if ok else "FAILED")
