"""Bulan K3 crack stage: builds the cracked Mooniverse stage and renders RGBA PNG frames.

Headless:
  blender -b --factory-startup --python design/k3/build_crack.py -- \
      --framing wide --clip intro --out design/k3/out/wide-intro

  --framing wide|tall   wide = 1920x1080, tall = 1080x1920
  --clip intro|idle     intro = 90 frames (3 s), idle = 211 frames (7 s, frame 0 == frame 210)
  --frames 0,45,89      optional subset (also "10-20"); default = whole clip
  --samples 16          EEVEE samples
  --save-blend PATH     optional: save the built scene (rest pose) as .blend

The stage is the flat `stage-hero-1600.webp` image cut into shard planes along a
hand-shaped zig-zag rift, seen by an orthographic camera. Every pose is a pure
function of the frame number (no keyframes), so any frame can be re-rendered alone.
The intro's last frame, idle frame 0 and idle frame 210 are the same resting pose.
"""

import argparse
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
HERO = os.path.join(ROOT, "public", "images", "mooniverse", "stage-hero-1600.webp")
HERO_ASPECT = 1600 / 1067
# The page shows the hero with object-fit: cover; object-position: 50% 30%.
HERO_POS_Y = 0.30

FPS = 30
INTRO_FRAMES = 90  # 0..89
IDLE_PERIOD = 210  # idle frames 0..210; 0 and 210 identical
PX = 0.001  # one pixel in world units (frame width 1920 px = 1.92 units)

CYAN = (0x9A, 0xFC, 0xFF)
MAGENTA = (0xF7, 0x14, 0xF7)
ICE = (0xE8, 0xFF, 0xFF)


# ----------------------------------------------------------------- helpers
def srgb(c):
    def ch(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(ch(v) for v in c)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def clamp01(x):
    return 0.0 if x < 0 else 1.0 if x > 1 else x


def smooth(e0, e1, x):
    t = clamp01((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def ease_out(e0, e1, x):
    t = clamp01((x - e0) / (e1 - e0))
    return 1 - (1 - t) ** 3


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--framing", choices=["wide", "tall"], required=True)
    ap.add_argument("--clip", choices=["intro", "idle"], required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--frames", default=None)
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--save-blend", default=None)
    return ap.parse_args(argv)


def frame_list(spec, clip):
    last = INTRO_FRAMES - 1 if clip == "intro" else IDLE_PERIOD
    if not spec:
        return list(range(0, last + 1))
    out = []
    for part in spec.split(","):
        if "-" in part:
            a, b = part.split("-")
            out += list(range(int(a), int(b) + 1))
        else:
            out.append(int(part))
    return [f for f in out if 0 <= f <= last]


# ----------------------------------------------------------------- framing
class Frame:
    def __init__(self, framing):
        self.framing = framing
        if framing == "wide":
            self.wpx, self.hpx = 1920, 1080
            self.gap_mid, self.gap_edge = 0.125, 0.055  # band half-width (x W) at centre / ends
            self.jit, self.zig = 0.012, 0.016
            self.sep = 0.020  # each half moves out by this x W
        else:
            self.wpx, self.hpx = 1080, 1920
            self.gap_mid, self.gap_edge = 0.215, 0.11
            self.jit, self.zig = 0.016, 0.022
            self.sep = 0.032
        self.W = self.wpx * PX
        self.H = self.hpx * PX
        # Image placement (object-fit: cover, position 50% 30%).
        if self.W / self.H > HERO_ASPECT:
            self.imgW = self.W
            self.imgH = self.W / HERO_ASPECT
            excess = self.imgH - self.H
            self.img_top = self.H / 2 + HERO_POS_Y * excess
            self.img_left = -self.W / 2
        else:
            self.imgH = self.H
            self.imgW = self.H * HERO_ASPECT
            self.img_top = self.H / 2
            self.img_left = -self.imgW / 2

    def uv(self, x, y):
        return ((x - self.img_left) / self.imgW, (y - (self.img_top - self.imgH)) / self.imgH)


# ----------------------------------------------------------------- fracture
class Fracture:
    """Hand-shaped rift: centre crack C, band edges L / R, row cuts -> chunks."""

    def __init__(self, fr: Frame, seed=7):
        rnd = random.Random(seed)
        W, H = fr.W, fr.H
        mg = 0.07 * H
        n = 34
        top, bot = H / 2 + mg, -H / 2 - mg
        # Irregular knot spacing: short nicks between longer runs.
        gaps = [rnd.choice((0.45, 0.7, 1.0, 1.0, 1.35, 1.7)) for _ in range(n - 1)]
        tot = sum(gaps)
        ys = [top]
        for gp in gaps:
            ys.append(ys[-1] - gp / tot * (top - bot))
        self.ys = ys
        C, L, R = [], [], []
        c = 0.0
        el = er = 0.0
        for j, y in enumerate(ys):
            yn = max(-1.0, min(1.0, y / (H / 2)))
            # Centre crack: mean-reverting random walk (no regular sawtooth).
            c = 0.45 * c + rnd.uniform(-1, 1) * fr.zig * W
            hw = W * (fr.gap_edge + (fr.gap_mid - fr.gap_edge) * (1 - yn * yn) ** 0.8)
            # Edges: jagged, each knot pulled in or out; sometimes a deep tooth.
            el = -0.35 * el + rnd.uniform(-1, 1) * fr.jit * W
            er = -0.35 * er + rnd.uniform(-1, 1) * fr.jit * W
            l = c - hw + el
            r = c + hw + er
            if rnd.random() < 0.15:
                l -= fr.jit * W * rnd.uniform(1.2, 2.0)
            if rnd.random() < 0.15:
                r += fr.jit * W * rnd.uniform(1.2, 2.0)
            C.append(Vector((c, y)))
            L.append(Vector((l, y)))
            R.append(Vector((r, y)))
        self.C, self.L, self.R = C, L, R
        self.cuts = [0, 4, 8, 12, 16, 20, 24, 28, n - 1]
        # Jagged interior points on each cut line (shared by the cells above and below).
        self.A, self.B = {}, {}
        dy = (top - bot) / (n - 1) * 0.45

        def jag(p, q):
            k = 3
            pts = []
            for i in range(1, k + 1):
                t = i / (k + 1) + rnd.uniform(-0.06, 0.06)
                pts.append(p.lerp(q, t) + Vector((0, rnd.uniform(-dy, dy))))
            return pts

        for j in self.cuts:
            self.A[j] = jag(L[j], C[j])
            self.B[j] = jag(C[j], R[j])
        self.mx = 0.12 * W
        self.top, self.bot = top, bot
        self.W, self.H = W, H

    def left_half(self):
        x = -self.W / 2 - self.mx
        return [Vector((x, self.top))] + list(self.L) + [Vector((x, self.bot))]

    def right_half(self):
        x = self.W / 2 + self.mx
        return list(self.R) + [Vector((x, self.bot)), Vector((x, self.top))]

    def cells(self):
        """(row, side, polygon) for every chunk of the band."""
        out = []
        L, C, R, A, B = self.L, self.C, self.R, self.A, self.B
        for r in range(len(self.cuts) - 1):
            j0, j1 = self.cuts[r], self.cuts[r + 1]
            left = ([L[j0]] + A[j0] + [C[j0]] + C[j0 + 1 : j1 + 1]
                    + A[j1][::-1] + [L[j1]] + L[j1 - 1 : j0 : -1])
            right = ([C[j0]] + B[j0] + [R[j0]] + R[j0 + 1 : j1 + 1]
                     + B[j1][::-1] + [C[j1]] + C[j1 - 1 : j0 : -1])
            out.append((r, "L", left))
            out.append((r, "R", right))
        return out

    def cut_line(self, j):
        return [self.L[j]] + self.A[j] + [self.C[j]] + self.B[j] + [self.R[j]]


# ----------------------------------------------------------------- scene
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def shard_material():
    mat = bpy.data.materials.new("Shard")
    mat.use_nodes = True
    mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = False
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(HERO)
    tex.extension = "MIRROR"
    tex.interpolation = "Cubic"
    uv = nt.nodes.new("ShaderNodeUVMap")
    nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    info = nt.nodes.new("ShaderNodeObjectInfo")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(info.outputs["Color"], sep.inputs["Color"])
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs["Factor"].default_value = 1.0
    nt.links.new(tex.outputs["Color"], mul.inputs[6])
    comb = nt.nodes.new("ShaderNodeCombineColor")
    for k in ("Red", "Green", "Blue"):
        nt.links.new(sep.outputs["Red"], comb.inputs[k])
    nt.links.new(comb.outputs["Color"], mul.inputs[7])
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    nt.links.new(mul.outputs[2], emit.inputs["Color"])
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mixs = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(info.outputs["Alpha"], mixs.inputs["Fac"])
    nt.links.new(transp.outputs[0], mixs.inputs[1])
    nt.links.new(emit.outputs[0], mixs.inputs[2])
    nt.links.new(mixs.outputs[0], out.inputs["Surface"])
    return mat


def glow_material():
    """Vertex-colour emission. obj.color = (reveal, intensity, -, alpha); attr 's' gates reveal."""
    mat = bpy.data.materials.new("Glow")
    mat.use_nodes = True
    mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = False
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    col = nt.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "glow"
    s = nt.nodes.new("ShaderNodeAttribute")
    s.attribute_name = "s"
    info = nt.nodes.new("ShaderNodeObjectInfo")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(info.outputs["Color"], sep.inputs["Color"])
    # reveal gate = clamp((reveal - s) / 0.04)
    sub = nt.nodes.new("ShaderNodeMath")
    sub.operation = "SUBTRACT"
    nt.links.new(sep.outputs["Red"], sub.inputs[0])
    nt.links.new(s.outputs["Fac"], sub.inputs[1])
    gate = nt.nodes.new("ShaderNodeMath")
    gate.operation = "DIVIDE"
    gate.use_clamp = True
    gate.inputs[1].default_value = 0.04
    nt.links.new(sub.outputs[0], gate.inputs[0])
    a1 = nt.nodes.new("ShaderNodeMath")
    a1.operation = "MULTIPLY"
    nt.links.new(col.outputs["Alpha"], a1.inputs[0])
    nt.links.new(gate.outputs[0], a1.inputs[1])
    a2 = nt.nodes.new("ShaderNodeMath")
    a2.operation = "MULTIPLY"
    a2.use_clamp = True
    nt.links.new(a1.outputs[0], a2.inputs[0])
    nt.links.new(info.outputs["Alpha"], a2.inputs[1])
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(col.outputs["Color"], emit.inputs["Color"])
    nt.links.new(sep.outputs["Green"], emit.inputs["Strength"])
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mixs = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(a2.outputs[0], mixs.inputs["Fac"])
    nt.links.new(transp.outputs[0], mixs.inputs[1])
    nt.links.new(emit.outputs[0], mixs.inputs[2])
    nt.links.new(mixs.outputs[0], out.inputs["Surface"])
    return mat


def poly_object(name, poly, pivot, z, fr: Frame, mat):
    """Flat textured shard from a 2D polygon (world rest coords); origin at pivot."""
    bm = bmesh.new()
    verts = [bm.verts.new((p.x - pivot.x, p.y - pivot.y, 0.0)) for p in poly]
    # tessellate_polygon handles concave outlines robustly (bmesh ear-clip did not).
    for tri in tessellate_polygon([[Vector((p.x, p.y, 0.0)) for p in poly]]):
        try:
            bm.faces.new([verts[i] for i in tri])
        except ValueError:
            pass
    uvl = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uvl].uv = fr.uv(co.x + pivot.x, co.y + pivot.y)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob["rest"] = (pivot.x, pivot.y, z)
    return ob


def ribbon_object(name, pts, rows, colours, svals, z, mat):
    """Strip along a polyline. rows = [(offset_units, alpha)], colours per point (linear rgb)."""
    n = len(pts)
    verts, faces, cols, ss = [], [], [], []
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, n - 1)]
        t = (b - a).normalized()
        nrm = Vector((-t.y, t.x))
        for off, al in rows:
            q = p + nrm * off
            verts.append((q.x, q.y, 0.0))
            cols.append((*colours[i], al))
            ss.append(svals[i])
    k = len(rows)
    for i in range(n - 1):
        for r in range(k - 1):
            v0 = i * k + r
            faces.append((v0, v0 + 1, v0 + k + 1, v0 + k))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new("glow", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(cols):
        ca.data[i].color = c
    sa = me.attributes.new("s", "FLOAT", "POINT")
    for i, v in enumerate(ss):
        sa.data[i].value = v
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob["rest"] = (0.0, 0.0, z)
    return ob


def disc_object(name, radius, colour, z, mat, segs=14):
    verts = [(0.0, 0.0, 0.0)] + [
        (math.cos(2 * math.pi * i / segs) * radius, math.sin(2 * math.pi * i / segs) * radius, 0.0) for i in range(segs)
    ]
    faces = [(0, 1 + i, 1 + (i + 1) % segs) for i in range(segs)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new("glow", "FLOAT_COLOR", "POINT")
    ca.data[0].color = (*colour, 1.0)
    for i in range(1, segs + 1):
        ca.data[i].color = (*colour, 0.0)
    sa = me.attributes.new("s", "FLOAT", "POINT")
    for d in sa.data:
        d.value = 0.0
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob["rest"] = (0.0, 0.0, z)
    return ob


def rot2(angle_deg, pivot, tilt_y_deg=0.0, tilt_x_deg=0.0):
    """Rotation about a 2D pivot (z axis), plus optional 3D tilts, as a 4x4."""
    P = Matrix.Translation((pivot.x, pivot.y, 0))
    Rz = Matrix.Rotation(math.radians(angle_deg), 4, "Z")
    Ry = Matrix.Rotation(math.radians(tilt_y_deg), 4, "Y")
    Rx = Matrix.Rotation(math.radians(tilt_x_deg), 4, "X")
    return P @ Rz @ Ry @ Rx @ P.inverted()


# ----------------------------------------------------------------- build
class Stage:
    def __init__(self, framing):
        self.fr = fr = Frame(framing)
        self.fx = fx = Fracture(fr)
        rnd = random.Random(11 if framing == "wide" else 12)
        shard = shard_material()
        glow = glow_material()
        W, H = fr.W, fr.H

        # Halves: pivot at the outer bottom corner, so they lean away from the rift.
        self.pivL = Vector((-W / 2 - fx.mx, -H / 2))
        self.pivR = Vector((W / 2 + fx.mx, -H / 2))
        self.halfL = poly_object("HalfL", fx.left_half(), self.pivL, 0.0, fr, shard)
        self.halfR = poly_object("HalfR", fx.right_half(), self.pivR, 0.0, fr, shard)

        # Glow palette and ribbon profiles (offsets in world units, alpha).
        cyan, mag, ice = srgb(CYAN), srgb(MAGENTA), srgb(ICE)
        core_rows = [(-2.6 * PX, 0.0), (-0.9 * PX, 1.0), (0.9 * PX, 1.0), (2.6 * PX, 0.0)]
        glow_rows = [(-18 * PX, 0.0), (-8 * PX, 0.22), (0, 0.55), (8 * PX, 0.22), (18 * PX, 0.0)]
        thin_rows = [(-1.8 * PX, 0.0), (-0.5 * PX, 1.0), (0.5 * PX, 1.0), (1.8 * PX, 0.0)]
        thin_glow = [(-9 * PX, 0.0), (-4 * PX, 0.2), (0, 0.45), (4 * PX, 0.2), (9 * PX, 0.0)]

        def rim_colours(pts, ph):
            out = []
            for p in pts:
                u = (p.y - fx.bot) / (fx.top - fx.bot)
                t = 0.5 + 0.5 * math.sin(2 * math.pi * (u * 1.6 + ph))
                out.append(mix(cyan, mag, t * 0.85))
            return out

        def outline(name, poly, z, glow_too):
            pts = list(poly) + [poly[0], poly[1]]
            obs = [ribbon_object(name + "C", pts, thin_rows, [mix(cyan, ice, 0.5)] * len(pts), [0] * len(pts), z + 0.002, glow)]
            if glow_too:
                obs.append(ribbon_object(name + "G", pts, thin_glow, [cyan] * len(pts), [0] * len(pts), z + 0.001, glow))
            return obs

        # Chunks of the band. 3 stay hanging, the rest fall into the rift.
        cells = fx.cells()
        nrows = len(fx.cuts) - 1
        hanging_keys = {(1, "L"): -16.0, (2, "R"): 14.0, (nrows - 2, "L"): -10.0}
        self.chunks = []
        self.hanging = []
        for row, side, poly in cells:
            cen = sum(poly, Vector((0, 0))) / len(poly)
            if (row, side) in hanging_keys:
                j1 = fx.cuts[row + 1]
                pivot = fx.L[j1] if side == "L" else fx.R[j1]
                ob = poly_object(f"Hang_{row}{side}", poly, pivot, 0.05, fr, shard)
                self.hanging.append(
                    dict(ob=ob, side=side, pivot=pivot, angle=hanging_keys[(row, side)],
                         tilt=rnd.uniform(8, 14) * (1 if side == "L" else -1),
                         rims=outline(f"HangRim_{row}{side}", poly, 0.05, True))
                )
                continue
            ob = poly_object(f"Chunk_{row}{side}", poly, cen, -0.3, fr, shard)
            dist = abs(row - (nrows - 1) / 2) / (nrows / 2)  # 0 centre .. 1 ends
            self.chunks.append(
                dict(ob=ob, c=cen, start=0.95 + 0.28 * dist + rnd.uniform(0, 0.16),
                     vx=(-1 if side == "L" else 1) * rnd.uniform(0.02, 0.07) * W,
                     vy=rnd.uniform(0.0, 0.10) * H,
                     wz=rnd.uniform(70, 200) * rnd.choice((-1, 1)),
                     wx=rnd.uniform(40, 110) * rnd.choice((-1, 1)),
                     wy=rnd.uniform(40, 110) * rnd.choice((-1, 1)),
                     rims=outline(f"ChunkRim_{row}{side}", poly, -0.3, False))
            )

        # Small chips that break off the rift edges (intro: 9, idle: 5).
        self.chips = []

        def make_chip(name, side, j, size):
            edge = fx.L if side == "L" else fx.R
            p0 = edge[j]
            inward = Vector((-1 if side == "L" else 1, 0))
            pts = []
            k = rnd.randint(4, 6)
            for i in range(k):
                a = 2 * math.pi * i / k + rnd.uniform(-0.3, 0.3)
                rr = size * rnd.uniform(0.55, 1.0)
                pts.append(p0 + inward * size * 0.9 + Vector((math.cos(a) * rr, math.sin(a) * rr)))
            cen = sum(pts, Vector((0, 0))) / len(pts)
            ob = poly_object(name, pts, cen, 0.04, fr, shard)
            return dict(ob=ob, side=side, c=cen)

        intro_js = rnd.sample(range(5, 29), 9)
        for i, j in enumerate(intro_js):
            ch = make_chip(f"ChipIntro{i}", "L" if i % 2 else "R", j, rnd.uniform(9, 22) * PX)
            ch.update(start=1.0 + rnd.uniform(0, 0.7), wz=rnd.uniform(150, 420) * rnd.choice((-1, 1)),
                      vx=(1 if ch["side"] == "L" else -1) * rnd.uniform(0.03, 0.09) * W, clip="intro")
            self.chips.append(ch)
        idle_starts = [58, 63, 101, 143, 172]  # frames; each falls for 36 frames
        for i, g in enumerate(idle_starts):
            j = rnd.randint(9, 25)
            ch = make_chip(f"ChipIdle{i}", "L" if i % 2 == 0 else "R", j, rnd.uniform(8, 16) * PX)
            ch.update(start=g / FPS, wz=rnd.uniform(150, 380) * rnd.choice((-1, 1)),
                      vx=(1 if ch["side"] == "L" else -1) * rnd.uniform(0.03, 0.07) * W, clip="idle")
            self.chips.append(ch)

        # Glow: centre crack (intro only), branch cracks on the row cuts, rims on the halves.
        ymax = max(abs(y) for y in fx.ys)
        s_c = [abs(p.y) / ymax for p in fx.C]
        self.crack = [
            ribbon_object("CrackGlow", fx.C, glow_rows, rim_colours(fx.C, 0.1), s_c, 0.12, glow),
            ribbon_object("CrackCore", fx.C, core_rows, [ice] * len(fx.C), s_c, 0.13, glow),
        ]
        self.branches = []
        for j in fx.cuts[1:-1]:
            pts = fx.cut_line(j)
            dmax = max((p - fx.C[j]).length for p in pts)
            sv = [(p - fx.C[j]).length / dmax for p in pts]
            self.branches.append(ribbon_object(f"Branch{j}G", pts, thin_glow, [cyan] * len(pts), sv, 0.10, glow))
            self.branches.append(ribbon_object(f"Branch{j}C", pts, thin_rows, [ice] * len(pts), sv, 0.11, glow))

        # Rims sit on the broken edges (half on the stage, half spilling into the rift).
        # They first appear as crack lines growing out from the middle (s = |y| / ymax).
        s_l = [abs(p.y) / ymax for p in fx.L]
        s_r = [abs(p.y) / ymax for p in fx.R]
        self.rimL = [
            ribbon_object("RimLG", fx.L, glow_rows, rim_colours(fx.L, 0.0), s_l, 0.14, glow),
            ribbon_object("RimLC", fx.L, core_rows, [mix(c, ice, 0.55) for c in rim_colours(fx.L, 0.0)], s_l, 0.15, glow),
        ]
        self.rimR = [
            ribbon_object("RimRG", fx.R, glow_rows, rim_colours(fx.R, 0.45), s_r, 0.14, glow),
            ribbon_object("RimRC", fx.R, core_rows, [mix(c, ice, 0.55) for c in rim_colours(fx.R, 0.45)], s_r, 0.15, glow),
        ]

        # Motes rising out of the rift (seamless over the idle period).
        self.motes = []
        for i in range(26):
            colour = mix(cyan, ice, rnd.uniform(0.2, 0.8)) if rnd.random() < 0.75 else mix(mag, ice, 0.35)
            ob = disc_object(f"Mote{i}", rnd.uniform(3.0, 7.5) * PX, colour, -0.1, glow)
            self.motes.append(dict(ob=ob, x=rnd.uniform(-0.75, 0.75) * fr.gap_mid * W, n=rnd.choice((1, 1, 2)),
                                   ph=rnd.random(), a=rnd.uniform(0.45, 1.0), wob=rnd.uniform(0.006, 0.016) * W))

    # ------------------------------------------------------------- poses
    def half_matrix(self, side, sep_p, tilt_p):
        fr = self.fr
        sgn = -1 if side == "L" else 1
        piv = self.pivL if side == "L" else self.pivR
        d = Matrix.Translation((sgn * fr.sep * fr.W * sep_p, -0.004 * fr.H * sep_p, 0))
        ang = 0.75 * tilt_p * (1 if side == "L" else -1)
        return d @ rot2(ang, piv)

    def apply(self, ob, M, color=(1, 1, 1, 1)):
        rx, ry, rz = ob["rest"]
        ob.matrix_world = M @ Matrix.Translation((rx, ry, rz))
        ob.color = color
        ob.hide_render = color[3] <= 0.0005

    def pose(self, clip, f):
        fr = self.fr
        W, H = fr.W, fr.H
        if clip == "intro":
            t = f / FPS
            last = f >= INTRO_FRAMES - 1
            g = f - (INTRO_FRAMES - 1)  # idle-time of this frame (<= 0)
        else:
            t = (INTRO_FRAMES - 1) / FPS + f / FPS
            last = False
            g = f

        # --- shake (global translation of the stage)
        sx = sy = 0.0
        if clip == "intro":
            if 0.25 <= t < 0.9:
                a = 0.0016 * W * smooth(0.25, 0.4, t) * (1 - smooth(0.75, 0.9, t))
                sx += a * math.sin(t * 2 * math.pi * 17)
                sy += a * 0.6 * math.sin(t * 2 * math.pi * 23 + 1)
            if t >= 0.9:
                tau = t - 0.9
                env = math.exp(-5.0 * tau) * (1 - smooth(1.6, 2.3, t))
                sx += 0.007 * W * env * math.sin(2 * math.pi * 9 * tau)
                sy += 0.005 * W * env * math.sin(2 * math.pi * 11 * tau + 0.8)
        else:
            for g0 in (52, 137):
                tau = (g - g0) / FPS
                if 0 <= tau < 0.8:
                    env = math.exp(-6.0 * tau) * (1 - smooth(0.55, 0.8, tau)) * smooth(0, 0.03, tau)
                    sx += 0.0042 * W * env * math.sin(2 * math.pi * 12 * tau)
                    sy += 0.0030 * W * env * math.sin(2 * math.pi * 15 * tau + 0.5)
        if last:
            sx = sy = 0.0
        S = Matrix.Translation((sx, sy, 0))

        # --- halves
        if clip == "intro":
            tau = max(0.0, t - 0.9)
            sep_p = 0.0 if t < 0.9 else 1 - math.exp(-5.5 * tau) * math.cos(9.0 * tau)
            sep_p *= 1.0
            tilt_p = ease_out(0.9, 1.8, t)
            if t > 2.5 or last:
                sep_p, tilt_p = 1.0, 1.0
        else:
            sep_p = tilt_p = 1.0
        ML = self.half_matrix("L", sep_p, tilt_p)
        MR = self.half_matrix("R", sep_p, tilt_p)
        self.apply(self.halfL, S @ ML)
        self.apply(self.halfR, S @ MR)

        # --- falling chunks (intro only)
        for c in self.chunks:
            if clip == "idle":
                self.apply(c["ob"], S, (1, 1, 1, 0))
                for ob in c["rims"]:
                    self.apply(ob, S, (1, 1, 0, 0))
                continue
            tau = t - c["start"]
            if tau <= 0:
                self.apply(c["ob"], S, (1, 1, 1, 1))
                for ob in c["rims"]:
                    self.apply(ob, S, (1, 1, 0, 0))
                continue
            dx = c["vx"] * tau
            dy = c["vy"] * tau - 0.5 * 1.15 * H * tau * tau
            k = smooth(0.0, 1.3, tau)
            sc = 1 - 0.5 * k
            bright = 1 - 0.55 * k
            alpha = 1 - smooth(0.55, 1.25, tau)
            cen = c["c"]
            M = (Matrix.Translation((cen.x + dx, cen.y + dy, 0))
                 @ Matrix.Rotation(math.radians(c["wz"] * tau), 4, "Z")
                 @ Matrix.Rotation(math.radians(c["wy"] * tau), 4, "Y")
                 @ Matrix.Rotation(math.radians(c["wx"] * tau), 4, "X")
                 @ Matrix.Diagonal((sc, sc, sc, 1))
                 @ Matrix.Translation((-cen.x, -cen.y, 0)))
            if last:
                alpha = 0.0
            self.apply(c["ob"], S @ M, (bright, 1, 1, alpha))
            for ob in c["rims"]:
                self.apply(ob, S @ M, (1, 0.9, 0, alpha * smooth(0.0, 0.08, tau) * 0.8))

        # --- hanging chunks: hinge on the half, swing to rest, sway in idle
        hang_m = []
        for h in self.hanging:
            Mh = ML if h["side"] == "L" else MR
            if clip == "intro":
                tau = max(0.0, t - 1.0)
                p = 0.0 if t < 1.0 else 1 - math.exp(-3.6 * tau) * math.cos(7.5 * tau)
                if t > 2.6 or last:
                    p = 1.0
                ang = h["angle"] * p
                tilt = h["tilt"] * min(1.0, p)
            else:
                ang = h["angle"] + 1.3 * math.sin(2 * math.pi * g / IDLE_PERIOD + 0.0) * (1 if h["side"] == "L" else -1)
                for g0 in (52, 137):
                    tau = (g - g0) / FPS
                    if 0 <= tau < 2.0:
                        w = 1 - smooth(1.2, 2.0, tau)
                        ang += 3.2 * math.exp(-2.2 * tau) * math.sin(2 * math.pi * 1.7 * tau) * w
                tilt = h["tilt"]
            bright = 1 - 0.16 * clamp01(abs(ang) / 15)
            Mhang = S @ Mh @ rot2(ang, h["pivot"], tilt_y_deg=tilt)
            self.apply(h["ob"], Mhang, (bright, 1, 1, 1))
            hang_m.append((h, Mhang))

        # --- chips
        for c in self.chips:
            if c["clip"] != clip:
                self.apply(c["ob"], S, (1, 1, 1, 0))
                continue
            Mh = ML if c["side"] == "L" else MR
            tt = t if clip == "intro" else g / FPS
            tau = tt - c["start"]
            if tau < 0 or tau > 1.2 or last:
                self.apply(c["ob"], S, (1, 1, 1, 0))
                continue
            cen = c["c"]
            dx = c["vx"] * tau
            dy = -0.5 * 1.4 * H * tau * tau
            sc = 1 - 0.45 * smooth(0, 1.2, tau)
            alpha = 1 - smooth(0.6, 1.15, tau)
            M = (Matrix.Translation((cen.x + dx, cen.y + dy, 0))
                 @ Matrix.Rotation(math.radians(c["wz"] * tau), 4, "Z")
                 @ Matrix.Diagonal((sc, sc, sc, 1))
                 @ Matrix.Translation((-cen.x, -cen.y, 0)))
            self.apply(c["ob"], S @ Mh @ M, (1 - 0.4 * smooth(0, 1.2, tau), 1, 1, alpha))

        # --- glow
        if clip == "intro":
            reveal = ease_out(0.25, 0.7, t) * 1.05
            crack_a = smooth(0.2, 0.3, t) * (1 - smooth(0.95, 1.25, t))
            crack_i = 1.0 + 1.4 * math.exp(-max(0.0, t - 0.25) * 6) * (t >= 0.25)
            br_rev = ease_out(0.55, 0.9, t) * 1.05
            br_a = smooth(0.5, 0.6, t) * (1 - smooth(1.0, 1.4, t))
            # Rims: first thin crack lines growing out of the middle, then the glowing broken edges.
            rim_rev = ease_out(0.45, 0.9, t) * 1.05
            rim_a = smooth(0.42, 0.5, t)
            rim_i = 0.7 + 0.3 * smooth(0.85, 1.0, t)
            rim_i += 1.3 * math.exp(-max(0.0, t - 0.9) * 3.0) * (1 - smooth(2.0, 2.9, t)) * (t >= 0.9)
            hang_a = smooth(0.95, 1.2, t)
            if last:
                crack_a = br_a = 0.0
                rim_a, rim_i, rim_rev, hang_a = 1.0, 1.0, 1.05, 1.0
        else:
            reveal = br_rev = 1.0
            crack_a = br_a = 0.0
            crack_i = 1.0
            rim_a = hang_a = 1.0
            rim_rev = 1.05
            rim_i = 1.0 + 0.22 * math.sin(2 * math.pi * 2 * g / IDLE_PERIOD)
            for g0 in (52, 137):
                tau = (g - g0) / FPS
                if 0 <= tau < 1.2:
                    rim_i += 0.6 * math.exp(-4 * tau) * smooth(0, 0.05, tau) * (1 - smooth(0.8, 1.2, tau))
        for ob in self.crack:
            self.apply(ob, S, (reveal, crack_i, 0, crack_a))
        for ob in self.branches:
            self.apply(ob, S, (br_rev, 1.2, 0, br_a))
        for ob in self.rimL:
            self.apply(ob, S @ ML, (rim_rev, rim_i, 0, rim_a))
        for ob in self.rimR:
            self.apply(ob, S @ MR, (rim_rev, rim_i, 0, rim_a))
        for h, Mhang in hang_m:
            for ob in h["rims"]:
                self.apply(ob, Mhang, (1.0, rim_i, 0, hang_a))

        # --- motes (not shaken: they belong to the world behind the rift)
        fade = 1.0 if clip == "idle" else smooth(1.1, 2.3, t)
        if last:
            fade = 1.0
        for m in self.motes:
            u = (g / IDLE_PERIOD * m["n"] + m["ph"]) % 1.0
            y = -0.42 * H + u * 0.84 * H
            x = m["x"] + m["wob"] * math.sin(2 * math.pi * (u * 2 + m["ph"]))
            a = (math.sin(math.pi * u) ** 1.5) * m["a"] * fade
            ob = m["ob"]
            ob.matrix_world = Matrix.Translation((x, y, -0.1))
            ob.color = (1.0, 1.6, 0, a)
            ob.hide_render = a <= 0.0005


# ----------------------------------------------------------------- render setup
def setup_render(fr: Frame, samples):
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.render.resolution_x = fr.wpx
    sc.render.resolution_y = fr.hpx
    sc.render.resolution_percentage = 100
    sc.render.fps = FPS
    sc.render.film_transparent = True
    sc.render.filter_size = 0.9
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "8"
    sc.render.image_settings.compression = 15
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = 0
    sc.view_settings.gamma = 1
    sc.display_settings.display_device = "sRGB"
    sc.eevee.taa_render_samples = samples
    for attr in ("use_raytracing", "use_shadows", "use_gtao", "use_volumetric_shadows"):
        if hasattr(sc.eevee, attr):
            try:
                setattr(sc.eevee, attr, False)
            except Exception:
                pass
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(fr.W, fr.H)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 20
    cam = bpy.data.objects.new("Cam", cam_data)
    cam.location = (0, 0, 5)
    sc.collection.objects.link(cam)
    sc.camera = cam
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Strength"].default_value = 0.0
    sc.world = world


def main():
    args = parse_args()
    reset_scene()
    stage = Stage(args.framing)
    setup_render(stage.fr, args.samples)
    os.makedirs(args.out, exist_ok=True)
    if args.save_blend:
        stage.pose(args.clip, 0)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.save_blend), compress=True)
    sc = bpy.context.scene
    frames = frame_list(args.frames, args.clip)
    for f in frames:
        stage.pose(args.clip, f)
        sc.frame_set(f)
        sc.render.filepath = os.path.join(os.path.abspath(args.out), f"{f:04d}.png")
        bpy.ops.render.render(write_still=True)
        print(f"K3 rendered {args.framing} {args.clip} {f}", flush=True)


main()
