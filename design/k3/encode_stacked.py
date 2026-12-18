"""Stacked-alpha MP4 encoder that only needs Blender (its bundled FFmpeg).

  blender -b --factory-startup --python design/k3/encode_stacked.py -- \
      --src design/k3/out/wide-intro --out public/media/k3/crack-intro-wide.mp4 \
      [--crf LOW] [--gop 30] [--still public/media/k3/crack-rest-wide.webp]
      [--first-still public/media/k3/crack-start-wide.webp] [--size 576x1024] [--frames 210]
      [--reuse-stacked]

Each RGBA PNG frame becomes one RGB frame twice as wide:
  left  = colour (straight alpha; colour under alpha = 0 is filled from the nearest
          opaque pixels so H.264 / chroma subsampling cannot pull a dark fringe in)
  right = alpha as greyscale, levels crushed so 0..3/255 -> 0 and 252..255 -> 255
The page's WebGL player (src/components/k3/stacked-alpha-video.tsx) recombines them.

--crf takes Blender's constant-quality presets:
  HIGH (crf 20), MEDIUM (23), LOW (26), VERYLOW (29), LOWEST (32).
--still also writes the LAST frame as an RGBA WebP (the resting-pose fallback).
--first-still writes the FIRST frame as an opaque WebP (the intro screen's picture, so the
  hero -> crack crossfade lines up on every screen shape: the page crops both the same way).
--size WxH area-resamples each frame (after the transparent-colour fill, so no dark fringe)
  to a smaller per-half size, e.g. 576x1024 for the phone ("tall-lite") clips. Keep W and H
  multiples of 16.
--frames N encodes only the first N frames. The idle loop is rendered with frame 210 ==
  frame 0, so it is encoded with --frames 210 (else the loop holds one pose twice).
--reuse-stacked skips frames already stacked in <src>/stacked[-WxH]/ (same --size): only
  re-encodes. Delete that folder after re-rendering the PNGs.
Same output as scripts/k3-encode.mjs, which does it with a system ffmpeg instead.
"""

import argparse
import glob
import os
import shutil
import sys
import tempfile

import bpy
import numpy as np


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--crf", default="LOW")
    ap.add_argument("--gop", type=int, default=30)
    ap.add_argument("--still", default=None)
    ap.add_argument("--still-quality", type=int, default=88)
    ap.add_argument("--first-still", default=None)
    ap.add_argument("--size", default=None, help="WxH per half, e.g. 576x1024")
    ap.add_argument("--frames", type=int, default=None)
    ap.add_argument("--reuse-stacked", action="store_true")
    return ap.parse_args(argv)


def read_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4), w, h  # rows bottom-up, as Blender stores them


def crush_alpha(a):
    a8 = np.round(a * 255.0)
    return np.clip((a8 - 3.0) / (252.0 - 3.0), 0.0, 1.0)


def _down(x):
    h, w = x.shape[:2]
    if h % 2:
        x = np.concatenate([x, x[-1:]], 0)
    if w % 2:
        x = np.concatenate([x, x[:, -1:]], 1)
    return x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]


def fill_transparent(rgb, a):
    """Pull-push: colour under alpha == 0 is taken from the nearest opaque pixels."""
    w0 = (a > 0).astype(np.float32)
    if w0.min() > 0:
        return rgb
    if w0.max() == 0:
        return rgb
    levels = [(rgb * w0[..., None], w0)]
    while min(levels[-1][1].shape) > 1:
        p, w = levels[-1]
        levels.append((_down(p), _down(w)))
    # Push back up.
    p, w = levels[-1]
    col = p / np.maximum(w, 1e-8)[..., None]
    for p, w in reversed(levels[:-1]):
        h, wd = w.shape
        up = np.repeat(np.repeat(col, 2, 0), 2, 1)[:h, :wd]
        own = p / np.maximum(w, 1e-8)[..., None]
        col = np.where((w > 0)[..., None], own, up)
    return np.where((a > 0)[..., None], rgb, col)


def area_taps(n_in, n_out):
    """Box-filter taps for an n_in -> n_out downsample: (n_out, K) input indices and weights.
    Each output pixel averages the input span it covers (fractional edges weighted)."""
    scale = n_in / n_out
    k = int(np.ceil(scale)) + 1
    idx = np.zeros((n_out, k), np.int64)
    wts = np.zeros((n_out, k), np.float32)
    for o in range(n_out):
        a, b = o * scale, (o + 1) * scale
        for j, i in enumerate(range(int(np.floor(a)), min(int(np.ceil(b)), n_in))):
            idx[o, j] = i
            wts[o, j] = min(b, i + 1) - max(a, i)
        wts[o] /= wts[o].sum()
    return idx, wts


def resample(x, ry, rx):
    """Area resample an (h, w[, c]) array with precomputed row/column taps (banded, so cheap)."""
    (iy, wy), (ix, wx) = ry, rx
    tail = (1,) * (x.ndim - 1)
    x = (x[iy] * wy.reshape(wy.shape + tail)).sum(1)  # rows: (h_out, w[, c])
    x = np.moveaxis(x, 1, 0)  # (w, h_out[, c])
    x = (x[ix] * wx.reshape(wx.shape + tail)).sum(1)  # cols: (w_out, h_out[, c])
    return np.moveaxis(x, 0, 1)


def save_png(arr_rgb, w, h, path):
    img = bpy.data.images.new("stk", w, h, alpha=False)
    rgba = np.concatenate([arr_rgb, np.ones((h, w, 1), np.float32)], -1)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def save_webp(rgba, w, h, path, quality):
    img = bpy.data.images.new("still", w, h, alpha=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    sc = bpy.context.scene
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.quality = quality
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    img.save_render(path, scene=sc)
    bpy.data.images.remove(img)


def encode(stack_dir, n, w2, h, out, crf, gop):
    sc = bpy.context.scene
    sed = sc.sequence_editor_create()
    files = [f"{i:04d}.png" for i in range(n)]
    coll = getattr(sed, "strips", None) or sed.sequences
    strip = coll.new_image("stk", os.path.join(stack_dir, files[0]), 1, 1)
    for f in files[1:]:
        strip.elements.append(f)
    strip.colorspace_settings.name = "sRGB"
    sc.sequencer_colorspace_settings.name = "sRGB"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.display_settings.display_device = "sRGB"
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w2, h, 100
    r.fps, r.fps_base = 30, 1.0
    sc.frame_start, sc.frame_end = 1, n
    r.use_sequencer = True
    r.use_compositing = False
    r.image_settings.file_format = "FFMPEG"
    r.image_settings.color_mode = "RGB"
    ff = r.ffmpeg
    ff.format = "MPEG4"
    ff.codec = "H264"
    ff.constant_rate_factor = crf
    ff.ffmpeg_preset = "BEST"
    ff.gopsize = gop
    ff.audio_codec = "NONE"
    tmp = tempfile.mkdtemp(prefix="k3enc")
    r.filepath = os.path.join(tmp, "clip")
    r.use_file_extension = True
    bpy.ops.render.render(animation=True)
    made = glob.glob(os.path.join(tmp, "*.mp4"))
    if not made:
        raise SystemExit("encode produced no mp4")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    shutil.move(made[0], out)
    shutil.rmtree(tmp, ignore_errors=True)


def main():
    args = parse_args()
    src = os.path.abspath(args.src)
    frames = sorted(glob.glob(os.path.join(src, "[0-9][0-9][0-9][0-9].png")))
    if not frames:
        raise SystemExit(f"no PNG frames in {src}")
    if args.frames:
        frames = frames[: args.frames]
    size = tuple(int(v) for v in args.size.lower().split("x")) if args.size else None
    stack_dir = os.path.join(src, f"stacked-{size[0]}x{size[1]}" if size else "stacked")
    os.makedirs(stack_dir, exist_ok=True)
    mats = None
    out_wh = None
    for i, f in enumerate(frames):
        is_first, is_last = i == 0, i == len(frames) - 1
        target = os.path.join(stack_dir, f"{i:04d}.png")
        need_still = (is_last and args.still) or (is_first and args.first_still)
        if args.reuse_stacked and os.path.exists(target) and not need_still and out_wh:
            print(f"K3 stacked {i + 1}/{len(frames)} (reused)", flush=True)
            continue
        px, w, h = read_rgba(f)
        a = crush_alpha(px[..., 3])
        rgb = fill_transparent(px[..., :3], a)
        if is_last and args.still:
            os.makedirs(os.path.dirname(os.path.abspath(args.still)), exist_ok=True)
            save_webp(np.concatenate([rgb, a[..., None]], -1), w, h, os.path.abspath(args.still), args.still_quality)
            print(f"K3 still -> {args.still}", flush=True)
        if is_first and args.first_still:
            os.makedirs(os.path.dirname(os.path.abspath(args.first_still)), exist_ok=True)
            # The intro's first frame is the intact stage: store it opaque (a stray
            # anti-aliased seam pixel or two would otherwise show the page through).
            opaque = np.concatenate([rgb, np.ones((h, w, 1), np.float32)], -1)
            save_webp(opaque, w, h, os.path.abspath(args.first_still), args.still_quality)
            print(f"K3 first still -> {args.first_still}", flush=True)
        if size:
            if mats is None:
                # Blender rows are bottom-up; the box filter is symmetric, so that is fine.
                mats = (area_taps(h, size[1]), area_taps(w, size[0]))
            rgb = np.clip(resample(rgb, *mats), 0.0, 1.0)
            a = np.clip(resample(a, *mats), 0.0, 1.0)
            w, h = size
        out_wh = (w, h)
        if args.reuse_stacked and os.path.exists(target):
            print(f"K3 stacked {i + 1}/{len(frames)} (reused)", flush=True)
            continue
        stacked = np.concatenate([rgb, np.repeat(a[..., None], 3, -1)], 1)
        save_png(stacked, w * 2, h, target)
        print(f"K3 stacked {i + 1}/{len(frames)}", flush=True)
    w2, h = out_wh[0] * 2, out_wh[1]
    encode(stack_dir, len(frames), w2, h, os.path.abspath(args.out), args.crf, args.gop)
    print(f"K3 encoded -> {args.out} ({os.path.getsize(args.out)} bytes)", flush=True)


main()
