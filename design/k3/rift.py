"""Bulan K3 rift: procedural 2D portal crack over the Mooniverse stage.

One deterministic function, ``render(t, ...)``, draws the rift at time t (0 = no crack,
1 = fully open). The same code makes design previews now and the video frames later.

    python design/k3/rift.py preview      # writes design/k3/out/rift-prev-*.png

Everything that shapes the look is in TWEAK below.
"""
from __future__ import annotations

import math
import random
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design" / "k3" / "out"

TWEAK = dict(
    seed=1707,
    # Rift size at full open, as a fraction of frame width / height (an uneven ellipse).
    rx=0.205, ry=0.37,
    # Edge irregularity: low-frequency wobble and fine jag (fractions of radius).
    wobble=0.24, jag=0.05,
    # A few deep bites / spikes in the edge so it never reads as a regular shape.
    bites=7,
    # Outer cracks: how many start from the rim, and their length range (px at 1920 wide).
    cracks=16, crack_len=(140, 460),
    # Debris chips: how many fall, size range (px), how many stay hanging on the rim.
    chips=46, chip_size=(7, 30), hanging=7,
    # Light leaking from the K3 world along the rim and cracks.
    glow=(215, 168, 78),  # antique gold
    # Darkening of the Mooniverse outside the rift (0 = none, 1 = black).
    dim=1.0,  # 1.0 = exactly the live home veil
    # Crack style: "gold" = K3 light leaking through, "dark" = plain dark splits.
    style="gold",
    # Floating debris inside the rift, near the edge.
    floaters=26,
)


def ease(x: float) -> float:
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


@dataclass
class Rift:
    w: int
    h: int
    rng: random.Random
    harm: list = field(default_factory=list)
    bites: list = field(default_factory=list)
    lag: list = field(default_factory=list)
    jag: np.ndarray | None = None
    cracks: list = field(default_factory=list)
    chips: list = field(default_factory=list)

    @classmethod
    def build(cls, w: int, h: int, tw=TWEAK) -> "Rift":
        r = cls(w, h, random.Random(tw["seed"]))
        g = r.rng
        # Low-frequency shape: harmonics 2..9 with falling amplitude -> abstract, no pattern.
        r.harm = [(k, g.uniform(0, 2 * math.pi), tw["wobble"] / k ** 0.9 * g.uniform(0.4, 1.0)) for k in range(2, 10)]
        # Growth lag per angle: some directions open later -> uneven, organic spread.
        r.lag = [(k, g.uniform(0, 2 * math.pi), 0.22 / k * g.uniform(0.5, 1.0)) for k in range(1, 5)]
        n = 2048
        # Multi-scale value noise around the rim (not sine waves -> no repeating rhythm).
        jag = np.zeros(n)
        for octave, amp in ((9, 1.0), (23, 0.7), (57, 0.45), (131, 0.28), (311, 0.16)):
            knots = np.array([g.uniform(-1, 1) for _ in range(octave)])
            x = np.linspace(0, octave, n, endpoint=False)
            i0 = x.astype(int) % octave
            f = x - x.astype(int)
            f = f * f * (3 - 2 * f)
            jag += amp * (knots[i0] * (1 - f) + knots[(i0 + 1) % octave] * f)
        # Sparse sharp notches.
        for _ in range(40):
            c = g.randrange(n)
            wdt = g.randint(2, 9)
            jag[c:c + wdt] += g.choice([-1, 1]) * g.uniform(0.6, 1.6)
        r.jag = jag / 1.6
        r.bites = [(g.uniform(0, 2 * math.pi), g.uniform(0.04, 0.16), g.choice([-1, 1]) * g.uniform(0.06, 0.16)) for _ in range(tw["bites"])]
        r._make_cracks(tw)
        r._make_chips(tw)
        return r

    # --- shape -------------------------------------------------------------------------
    def radius(self, theta: np.ndarray, t: float, tw=TWEAK) -> np.ndarray:
        shape = 1.0 + sum(a * np.sin(k * theta + p) for k, p, a in self.harm)
        for c, wd, amp in self.bites:
            d = np.angle(np.exp(1j * (theta - c)))
            shape = shape + amp * np.exp(-(d / wd) ** 2)
        lag = sum(a * (1 + np.sin(k * theta + p)) for k, p, a in self.lag)  # 0..~0.5
        # Every direction starts together from the middle; some directions just open slower.
        grow = np.clip(t, 0, 1) ** (1 + 2.5 * lag)
        grow = 1 - (1 - grow) ** 1.6
        idx = ((theta % (2 * math.pi)) / (2 * math.pi) * len(self.jag)).astype(int) % len(self.jag)
        jag = 1.0 + tw["jag"] * self.jag[idx] * (0.6 + 0.4 * grow)
        rx, ry = tw["rx"] * self.w, tw["ry"] * self.h
        base = np.sqrt((rx * np.cos(theta)) ** 2 + (ry * np.sin(theta)) ** 2)
        return base * shape * jag * grow

    def polygon(self, t: float, n=900) -> list[tuple[float, float]]:
        th = np.linspace(0, 2 * math.pi, n, endpoint=False)
        rr = self.radius(th, t)
        cx, cy = self.w / 2, self.h / 2
        return list(zip(cx + rr * np.cos(th), cy + rr * np.sin(th)))

    # --- outer cracks ------------------------------------------------------------------
    def _make_cracks(self, tw):
        g = self.rng
        sc = self.w / 1920
        for i in range(tw["cracks"]):
            th = (i + g.uniform(-0.35, 0.35)) / tw["cracks"] * 2 * math.pi
            length = g.uniform(*tw["crack_len"]) * sc
            self.cracks.append(self._walk(th, length, width=g.uniform(4.0, 6.5) * sc, depth=0, start=g.uniform(0.0, 0.35)))

    def _walk(self, th, length, width, depth, start):
        g = self.rng
        sc = self.w / 1920
        pts = [(0.0, 0.0)]
        ang = th
        steps = max(4, int(length / (9 * sc)))
        branches = []
        for s in range(steps):
            ang += g.gauss(0, 0.28)
            ang = th + max(-0.9, min(0.9, ang - th))  # keep heading outward
            x, y = pts[-1]
            seg = 9 * sc * g.uniform(0.6, 1.4)
            pts.append((x + seg * math.cos(ang), y + seg * math.sin(ang)))
            if depth < 2 and g.random() < 0.07:
                branches.append((s + 1, self._walk(ang + g.choice([-1, 1]) * g.uniform(0.5, 1.1), length * g.uniform(0.2, 0.45), width * 0.55, depth + 1, 0)))
        return dict(theta=th, pts=pts, width=width, branches=branches, start=start)

    # --- debris -------------------------------------------------------------------------
    def _make_chips(self, tw):
        g = self.rng
        sc = self.w / 1920
        for i in range(tw["chips"] + tw["hanging"]):
            hanging = i >= tw["chips"]
            th = g.uniform(0, 2 * math.pi)
            # Where the chip sits, as a fraction of the final radius at that angle.
            frac = g.uniform(0.95, 1.02) if hanging else g.uniform(0.15, 0.96)
            size = g.uniform(*tw["chip_size"]) * sc * (0.7 if hanging else 1.0)
            k = g.randint(5, 7)
            shape = [(math.cos(a) * size * g.uniform(0.55, 1.0), math.sin(a) * size * g.uniform(0.55, 1.0))
                     for a in sorted(g.uniform(0, 2 * math.pi) for _ in range(k))]
            self.chips.append(dict(theta=th, frac=frac, shape=shape, hanging=hanging,
                                   spin=g.uniform(-4, 4), drift=g.uniform(-60, 60) * sc,
                                   tilt=g.uniform(-25, 25)))

    def chip_home(self, c) -> tuple[float, float]:
        rr = float(self.radius(np.array([c["theta"]]), 1.0)[0]) * c["frac"]
        return self.w / 2 + rr * math.cos(c["theta"]), self.h / 2 + rr * math.sin(c["theta"])


# --- drawing -----------------------------------------------------------------------------
def cover(img: Image.Image, w: int, h: int) -> Image.Image:
    s = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def dim_veil(img: Image.Image, amount: float = 1.0) -> Image.Image:
    """Same veil as the live Mooniverse home hero (hero-carousel.tsx): a navy-black vertical
    gradient rgba(2,10,23, .70 / .55 / .75 / .60) over the stage image. ``amount`` scales it."""
    w, h = img.size
    y = np.linspace(0, 1, h, dtype=np.float32)
    stops = [(0, .70), (.35, .55), (.70, .75), (1, .60)]
    alpha = np.interp(y, [p for p, _ in stops], [a for _, a in stops]).astype(np.float32) * amount
    a = np.asarray(img.convert("RGB"), dtype=np.float32)
    navy = np.array([2, 10, 23], np.float32)
    a = a * (1 - alpha[:, None, None]) + navy * alpha[:, None, None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def render(rift: Rift, t: float, hero: Image.Image, tw=TWEAK) -> Image.Image:
    """RGBA frame: Mooniverse (dimmed) with the rift cut out (alpha 0 inside)."""
    w, h = rift.w, rift.h
    base = dim_veil(hero, tw["dim"]).convert("RGBA")
    glow = tw["glow"]
    sc = w / 1920

    hole = Image.new("L", (w, h), 0)
    if t > 0.001:
        ImageDraw.Draw(hole).polygon(rift.polygon(t), fill=255)

    # Cracks on the surface (dark split + faint gold light inside).
    crack_dark = Image.new("L", (w, h), 0)
    crack_lit = Image.new("L", (w, h), 0)
    dd, dl = ImageDraw.Draw(crack_dark), ImageDraw.Draw(crack_lit)
    cx, cy = w / 2, h / 2
    for c in rift.cracks:
        p = ease((t - c["start"]) / 0.55)
        if p <= 0:
            continue
        r0 = float(rift.radius(np.array([c["theta"]]), t)[0]) - 3 * sc
        _draw_crack(dd, dl, c, (cx + r0 * math.cos(c["theta"]), cy + r0 * math.sin(c["theta"])), p, sc)

    # Very first moment: a short hairline star in the middle before the hole opens.
    if 0 < t < 0.3:
        fade = 1 - max(0.0, (t - 0.2) / 0.1)
        for c in rift.cracks[::2]:
            _draw_crack(dd, dl, c, (cx, cy), ease(t / 0.2) * 0.42 * fade, sc)

    lit = crack_lit.filter(ImageFilter.GaussianBlur(1.6 * sc))
    shadow = crack_dark.filter(ImageFilter.GaussianBlur(0.6 * sc))

    a = np.asarray(base, dtype=np.float32)
    sh = np.asarray(shadow, dtype=np.float32)[..., None] / 255.0
    a[..., :3] *= 1 - 0.97 * sh
    gl = np.asarray(lit, dtype=np.float32)[..., None] / 255.0
    gold = 0.55 if tw["style"] == "gold" else 0.0
    a[..., :3] = a[..., :3] + np.array(glow, np.float32) * gl * gold

    # Rim: dark lip + gold light just outside the hole edge.
    if t > 0.001:
        rim_out = hole.filter(ImageFilter.MaxFilter(_odd(9 * sc)))
        rim_glow = rim_out.filter(ImageFilter.GaussianBlur(10 * sc))
        lip = (np.asarray(rim_out, np.float32) - np.asarray(hole, np.float32)) / 255.0
        g2 = np.asarray(rim_glow, np.float32)[..., None] / 255.0
        a[..., :3] *= (1 - 0.75 * lip[..., None])
        rimg = 0.55 if tw["style"] == "gold" else 0.12
        a[..., :3] = a[..., :3] + np.array(glow, np.float32) * g2 * rimg * (1 - lip[..., None])
    a[..., 3] = 255 - np.asarray(hole, np.float32)
    frame = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")

    _draw_chips(frame, rift, t, hero, tw)
    _draw_floaters(frame, rift, t, tw)
    return frame


def _draw_floaters(frame: Image.Image, rift: "Rift", t: float, tw, phase: float = 0.0):
    """Small stone flecks hovering just inside the rim, lit gold from the K3 side."""
    if t < 0.6:
        return
    w, h = frame.size
    sc = w / 1920
    g = random.Random(tw["seed"] + 99)
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    halo = Image.new("L", (w, h), 0)
    d, dh = ImageDraw.Draw(layer), ImageDraw.Draw(halo)
    vis = min(1.0, (t - 0.6) / 0.3)
    for i in range(tw["floaters"]):
        th = g.uniform(0, 2 * math.pi)
        frac = g.uniform(0.74, 0.95)
        size = g.uniform(3, 11) * sc
        bob = math.sin(phase * 2 * math.pi + i * 1.7) * 6 * sc
        rr = float(rift.radius(np.array([th]), t)[0]) * frac
        x = w / 2 + rr * math.cos(th)
        y = h / 2 + rr * math.sin(th) + bob
        k = g.randint(4, 6)
        rot = g.uniform(0, 2 * math.pi) + phase * g.uniform(-1, 1)
        poly = [(x + math.cos(rot + j * 2 * math.pi / k) * size * g.uniform(0.6, 1.0),
                 y + math.sin(rot + j * 2 * math.pi / k) * size * g.uniform(0.6, 1.0)) for j in range(k)]
        d.polygon(poly, fill=(40, 34, 52, int(235 * vis)), outline=tw["glow"] + (int(255 * vis),))
        dh.ellipse((x - size * 2.2, y - size * 2.2, x + size * 2.2, y + size * 2.2), fill=int(110 * vis))
    glow = Image.new("RGBA", (w, h), tw["glow"] + (0,))
    glow.putalpha(halo.filter(ImageFilter.GaussianBlur(6 * sc)))
    frame.alpha_composite(glow)
    frame.alpha_composite(layer)


def _odd(x: float) -> int:
    n = max(3, int(round(x)))
    return n if n % 2 else n + 1


def _draw_crack(dd, dl, c, origin, p, sc, inherited=1.0):
    pts = c["pts"]
    n = max(2, int(len(pts) * p))
    ox, oy = origin
    seg = [(ox + x, oy + y) for x, y in pts[:n]]
    for i in range(len(seg) - 1):
        f = 1 - i / len(pts)
        wd = max(1, int(round(c["width"] * inherited * (0.35 + 0.65 * f))))
        dd.line([seg[i], seg[i + 1]], fill=255, width=wd)
        dl.line([seg[i], seg[i + 1]], fill=int(255 * f ** 2), width=max(1, wd // 3))
    for at, b in c["branches"]:
        if at < n:
            bp = min(1.0, (n - at) / max(1, len(b["pts"])))
            _draw_crack(dd, dl, b, seg[at], bp, sc, inherited)


def _draw_chips(frame: Image.Image, rift: Rift, t: float, hero: Image.Image, tw):
    w, h = frame.size
    src = dim_veil(hero, tw["dim"]).convert("RGBA")
    for c in rift.chips:
        hx, hy = rift.chip_home(c)
        # The chip breaks loose when the rim reaches it (middle first, then outward).
        here = float(rift.radius(np.array([c["theta"]]), t)[0])
        full = float(rift.radius(np.array([c["theta"]]), 1.0)[0])
        reach = here / max(full, 1)
        if c["hanging"]:
            if t < 0.75:
                continue
            ang, dx, dy, alpha = c["tilt"], 0, 0, 1.0
        else:
            if reach < c["frac"] * 0.98:
                continue
            # Time since it broke loose, in t units (~3 s clip -> t*3 s).
            t0 = _first_reach(rift, c)
            dt = max(0.0, t - t0) * 3.0
            dy = 0.5 * 2200 * (w / 1920) * dt * dt
            dx = c["drift"] * dt
            ang = c["spin"] * dt * 57
            alpha = max(0.0, 1 - dt / 0.9)
            if alpha <= 0:
                continue
        poly = [(hx + x, hy + y) for x, y in c["shape"]]
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        bx0, by0, bx1, by1 = int(min(xs)) - 2, int(min(ys)) - 2, int(max(xs)) + 3, int(max(ys)) + 3
        if bx1 <= 0 or by1 <= 0 or bx0 >= w or by0 >= h:
            continue
        tile = src.crop((bx0, by0, bx1, by1))
        m = Image.new("L", tile.size, 0)
        ImageDraw.Draw(m).polygon([(x - bx0, y - by0) for x, y in poly], fill=int(255 * alpha))
        edge = ImageDraw.Draw(tile)
        edge.polygon([(x - bx0, y - by0) for x, y in poly], outline=tw["glow"] + (150,))
        tile.putalpha(m)
        tile = tile.rotate(ang, resample=Image.BICUBIC, expand=True)
        px = int((bx0 + bx1) / 2 + dx - tile.width / 2)
        py = int((by0 + by1) / 2 + dy - tile.height / 2)
        frame.alpha_composite(tile, (max(px, 0), max(py, 0)), (max(-px, 0), max(-py, 0)))


def _first_reach(rift: Rift, c, steps=60) -> float:
    full = float(rift.radius(np.array([c["theta"]]), 1.0)[0])
    for i in range(steps + 1):
        t = i / steps
        if float(rift.radius(np.array([c["theta"]]), t)[0]) / max(full, 1) >= c["frac"] * 0.98:
            return t
    return 1.0


# --- previews ------------------------------------------------------------------------------
def k3_inside(w: int, h: int) -> Image.Image:
    """Nightscape with the BK3N home veil (approximation of theme-order.css .or-home-veil)."""
    bg = cover(Image.open(ROOT / "public/images/bk3n/nightscape-1672.webp").convert("RGB"), w, h)
    a = np.asarray(bg, np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    navy = np.array([16, 29, 50], np.float32)
    v = np.clip(1 - np.sqrt(((xx - w * .5) / (w * .58)) ** 2 + ((yy - h * .52) / (h * .52)) ** 2) / 0.88, 0, 1)
    a = a * (1 - 0.62 * v[..., None]) + navy * 0.62 * v[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("RGBA")


def countdown(img: Image.Image, rift: Rift):
    d = ImageDraw.Draw(img)
    w, h = img.size
    rx = TWEAK["rx"] * w
    size = int(rx * 0.30)
    f = ImageFont.truetype(str(ROOT / "src/fonts/pirata-one-400.woff2"), size)
    lab = ImageFont.truetype(str(ROOT / "src/fonts/cinzel-400-700.woff2"), int(size * 0.2))
    text = "12 : 08 : 45 : 37"
    tw_ = d.textlength(text, font=f)
    x, y = (w - tw_) / 2, h / 2 - size * 0.62
    for o in (4, 2):
        d.text((x, y + o), text, font=f, fill=(0, 0, 0, 120))
    d.text((x, y), text, font=f, fill=(215, 168, 78, 255))
    labels = ["HARI", "JAM", "MENIT", "DETIK"]
    step = tw_ / 4
    for i, s in enumerate(labels):
        lw = d.textlength(s, font=lab)
        d.text((x + step * i + step / 2 - lw / 2 - size * 0.12, y + size * 1.12), s, font=lab, fill=(244, 232, 211, 220))


def preview():
    OUT.mkdir(parents=True, exist_ok=True)
    w, h = 1920, 1080
    hero = Image.open(ROOT / "public/media/k3/crack-start-wide.webp").convert("RGB")
    hero = cover(hero, w, h)
    rift = Rift.build(w, h)
    inside = k3_inside(w, h)
    shots = {"a-first-crack": 0.13, "b-half": 0.5, "c-open": 1.0, "c-open-dark": 1.0}
    for name, t in shots.items():
        tw = dict(TWEAK, style="dark" if name.endswith("dark") else "gold")
        fr = render(rift, t, hero, tw)
        comp = inside.copy()
        comp.alpha_composite(fr)
        if name.startswith("c-open"):
            countdown(comp, rift)
        comp.convert("RGB").save(OUT / f"rift-prev-{name}.jpg", quality=88)
        print("wrote", OUT / f"rift-prev-{name}.jpg")
    # Close-up of the outer cracks (right side of the open rift).
    comp = Image.open(OUT / "rift-prev-c-open.jpg")
    comp.crop((1180, 200, 1820, 880)).resize((960, 1020)).save(OUT / "rift-prev-d-closeup.jpg", quality=90)
    print("wrote", OUT / "rift-prev-d-closeup.jpg")


if __name__ == "__main__":
    if sys.argv[1:2] == ["preview"]:
        preview()
    else:
        print(__doc__)


STEPS = {28: 0.55, 29: 0.70, 30: 0.85, 31: 1.0}  # day of December -> rift size (t)


def preview_steps():
    """4-up strip: rift size per day, countdown scaled to fit inside."""
    w, h = 1920, 1080
    hero = cover(Image.open(ROOT / "public/media/k3/crack-start-wide.webp").convert("RGB"), w, h)
    rift = Rift.build(w, h)
    inside = k3_inside(w, h)
    tiles = []
    for day, t in STEPS.items():
        comp = inside.copy()
        comp.alpha_composite(render(rift, t, hero))
        global TWEAK
        saved = TWEAK["rx"]
        TWEAK["rx"] = saved * (t ** 1.6 * 0.85 + 0.15) / 1.0
        countdown(comp, rift)
        TWEAK["rx"] = saved
        d = ImageDraw.Draw(comp)
        f = ImageFont.truetype(str(ROOT / "src/fonts/cinzel-400-700.woff2"), 64)
        d.text((40, 30), f"{day} Des", font=f, fill=(244, 232, 211, 255))
        tiles.append(comp.convert("RGB").resize((960, 540), Image.LANCZOS))
    sheet = Image.new("RGB", (1920, 1080))
    for i, tile in enumerate(tiles):
        sheet.paste(tile, ((i % 2) * 960, (i // 2) * 540))
    sheet.save(OUT / "rift-prev-e-4-days.jpg", quality=88)
    print("wrote", OUT / "rift-prev-e-4-days.jpg")


if __name__ == "__main__" and sys.argv[1:2] == ["steps"]:
    preview_steps()
