"""Placeholder K3 world (opaque background behind the crack), procedural.

  blender -b --factory-startup --python design/k3/build_k3_bg.py -- \
      --framing wide --out public/media/k3/k3-bg-wide.webp [--samples 64] [--png preview.png]

Original dark "magic school" hall: gothic stone arcade with rib vaults and a starry
vault, floating hexagonal lanterns, a full moon through the far arch (Bulan = moon),
and a safety-yellow warning sigil glowing on the floor (Bulan K3 = safety month).
No borrowed franchise names, crests, logos or art. The page darkens it with CSS, so
it is rendered fairly bright.
"""

import argparse
import math
import os
import random
import sys

import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--framing", choices=["wide", "tall"], required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--png", default=None)
    ap.add_argument("--quality", type=int, default=84)
    return ap.parse_args(argv)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


# Event grand-design palette (Bulan K3 Nasional 2027 - "The Magic of Safety").
NAVY = srgb("#101D32")  # midnight navy, main background
GOLD = srgb("#D7A84E")  # antique gold accents
IVORY = srgb("#F4E8D3")  # warm ivory
SAFETY = srgb("#F7C541")  # safety yellow (PPE / CTA)
TEAL = srgb("#315C5B")  # industrial teal, secondary accent
MIST_A = srgb("#9A6BFF")  # violet magic mist
MIST_B = srgb("#4F7DFF")  # blue edge of the mist
MOON = IVORY
LANTERN = GOLD
CYAN = TEAL


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mesh_ob(name, verts, faces, mat=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    for p in me.polygons:
        p.use_smooth = False
    if mat:
        me.materials.append(mat)
    return link(bpy.data.objects.new(name, me))


def node_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree


def stone_mat():
    m, nt = node_mat("Stone")
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.0
    noise.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.006, 0.012, 0.035, 1)
    ramp.color_ramp.elements[1].color = (0.025, 0.045, 0.1, 1)
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.75
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def floor_mat():
    m, nt = node_mat("Floor")
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 1.2
    brick.inputs["Mortar Size"].default_value = 0.012
    brick.inputs["Color1"].default_value = (0.012, 0.02, 0.035, 1)
    brick.inputs["Color2"].default_value = (0.022, 0.035, 0.05, 1)
    brick.inputs["Mortar"].default_value = (0.015, 0.015, 0.02, 1)
    brick.offset = 0.5
    nt.links.new(tc.outputs["Object"], brick.inputs["Vector"])
    nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.32
    return m


def emit_mat(name, color, strength):
    m, nt = node_mat(name)
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = color
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], out.inputs["Surface"])
    return m


def sky_mat():
    """Night sky with stars (used for the far opening and the vault)."""
    m, nt = node_mat("Sky")
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE" if False else "F1"
    vor.inputs["Scale"].default_value = 160.0
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    # Stars = tiny neighbourhoods around voronoi points, thinned by a noise mask.
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value = 0.0
    rng.inputs["From Max"].default_value = 0.07
    rng.inputs["To Min"].default_value = 1.0
    rng.inputs["To Max"].default_value = 0.0
    nt.links.new(vor.outputs["Distance"], rng.inputs["Value"])
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 40.0
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    thr = nt.nodes.new("ShaderNodeMath")
    thr.operation = "GREATER_THAN"
    thr.inputs[1].default_value = 0.58
    nt.links.new(noise.outputs["Fac"], thr.inputs[0])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    nt.links.new(rng.outputs[0], mul.inputs[0])
    nt.links.new(thr.outputs[0], mul.inputs[1])
    pw = nt.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = 3.0
    nt.links.new(mul.outputs[0], pw.inputs[0])
    star = nt.nodes.new("ShaderNodeMath")
    star.operation = "MULTIPLY"
    star.inputs[1].default_value = 14.0
    nt.links.new(pw.outputs[0], star.inputs[0])
    # Base gradient: deep indigo with a faint teal haze.
    grad = nt.nodes.new("ShaderNodeTexNoise")
    grad.inputs["Scale"].default_value = 0.6
    nt.links.new(tc.outputs["Object"], grad.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.003, 0.006, 0.014, 1)
    ramp.color_ramp.elements[1].color = (0.012, 0.03, 0.06, 1)
    nt.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
    add = nt.nodes.new("ShaderNodeMix")
    add.data_type = "RGBA"
    add.blend_type = "ADD"
    add.inputs["Factor"].default_value = 1.0
    nt.links.new(ramp.outputs["Color"], add.inputs[6])
    starcol = nt.nodes.new("ShaderNodeCombineColor")
    for k in ("Red", "Green", "Blue"):
        nt.links.new(star.outputs[0], starcol.inputs[k])
    nt.links.new(starcol.outputs["Color"], add.inputs[7])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = 1.0
    nt.links.new(add.outputs[2], e.inputs["Color"])
    nt.links.new(e.outputs[0], out.inputs["Surface"])
    return m


def mist_mat():
    """Soft emissive ribbon: alpha falls off across the width (attr 'v') and is broken up by noise."""
    m, nt = node_mat("Mist")
    m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    av = nt.nodes.new("ShaderNodeAttribute")
    av.attribute_name = "v"
    au = nt.nodes.new("ShaderNodeAttribute")
    au.attribute_name = "u"
    # edge = (1 - |2v - 1|)^2
    m1 = nt.nodes.new("ShaderNodeMath"); m1.operation = "MULTIPLY_ADD"
    m1.inputs[1].default_value = 2.0; m1.inputs[2].default_value = -1.0
    nt.links.new(av.outputs["Fac"], m1.inputs[0])
    ab = nt.nodes.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"
    nt.links.new(m1.outputs[0], ab.inputs[0])
    inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0
    nt.links.new(ab.outputs[0], inv.inputs[1])
    sq = nt.nodes.new("ShaderNodeMath"); sq.operation = "POWER"; sq.inputs[1].default_value = 2.2
    nt.links.new(inv.outputs[0], sq.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.4
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nr = nt.nodes.new("ShaderNodeMapRange")
    nr.inputs["From Min"].default_value = 0.35
    nr.inputs["From Max"].default_value = 0.7
    nt.links.new(noise.outputs["Fac"], nr.inputs["Value"])
    al = nt.nodes.new("ShaderNodeMath"); al.operation = "MULTIPLY"
    nt.links.new(sq.outputs[0], al.inputs[0])
    nt.links.new(nr.outputs[0], al.inputs[1])
    al2 = nt.nodes.new("ShaderNodeMath"); al2.operation = "MULTIPLY"; al2.inputs[1].default_value = 0.75
    al2.use_clamp = True
    nt.links.new(al.outputs[0], al2.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[6].default_value = MIST_A
    mix.inputs[7].default_value = MIST_B
    nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = 3.5
    nt.links.new(mix.outputs[2], e.inputs["Color"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    ms = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(al2.outputs[0], ms.inputs["Fac"])
    nt.links.new(tr.outputs[0], ms.inputs[1])
    nt.links.new(e.outputs[0], ms.inputs[2])
    nt.links.new(ms.outputs[0], out.inputs["Surface"])
    return m


def mist_ribbon(name, path, width, mat, rows=9):
    verts, faces, vs, us = [], [], [], []
    n = len(path)
    for i, p in enumerate(path):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, n - 1)]
        t = (b - a).normalized()
        side = t.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        tw = i / n * 3.0  # slow twist
        up = t.cross(side).normalized()
        d = side * math.cos(tw) + up * math.sin(tw)
        taper = math.sin(math.pi * i / (n - 1)) ** 0.6
        for r in range(rows):
            v = r / (rows - 1)
            verts.append(tuple(p + d * (v - 0.5) * width * (0.35 + 0.65 * taper)))
            vs.append(v)
            us.append(i / (n - 1))
    for i in range(n - 1):
        for r in range(rows - 1):
            k = i * rows + r
            faces.append((k, k + 1, k + rows + 1, k + rows))
    ob = mesh_ob(name, verts, faces, mat)
    for nm, vals in (("v", vs), ("u", us)):
        at = ob.data.attributes.new(nm, "FLOAT", "POINT")
        for d, val in zip(at.data, vals):
            d.value = val
    return ob


# ------------------------------------------------------------------ geometry
def pointed_arch(span, n=24):
    """Centre line of an equilateral pointed arch from (-span/2,0) to (span/2,0), in 2D."""
    s = span
    pts = []
    for i in range(n + 1):  # left arc: centre (s/2,0), radius s, angle 180 -> 120
        a = math.radians(180 - 60 * i / n)
        pts.append((s / 2 + s * math.cos(a), s * math.sin(a)))
    for i in range(1, n + 1):  # right arc: centre (-s/2,0), radius s, angle 60 -> 0
        a = math.radians(60 - 60 * i / n)
        pts.append((-s / 2 + s * math.cos(a), s * math.sin(a)))
    return pts


def sweep_rib(name, pts3, normals, width, depth_dir, depth, mat):
    """Rectangular section swept along a 3D polyline."""
    verts, faces = [], []
    for p, nrm in zip(pts3, normals):
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(tuple(p + nrm * (a * width / 2) + depth_dir * (b * depth / 2)))
    for i in range(len(pts3) - 1):
        for k in range(4):
            a0 = i * 4 + k
            a1 = i * 4 + (k + 1) % 4
            faces.append((a0, a1, a1 + 4, a0 + 4))
    return mesh_ob(name, verts, faces, mat)


def arch_rib(name, origin, axis, up, span, width, depth, mat, spring=0.0):
    pts2 = pointed_arch(span)
    pts3 = [origin + axis * x + up * (y + spring) for x, y in pts2]
    normals = []
    for i in range(len(pts3)):
        a = pts3[max(i - 1, 0)]
        b = pts3[min(i + 1, len(pts3) - 1)]
        t = (b - a).normalized()
        # in-plane normal
        n = t.cross(axis.cross(up)).normalized()
        normals.append(n)
    return sweep_rib(name, pts3, normals, width, axis.cross(up).normalized(), depth, mat)


def box(name, center, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    ob.data.materials.append(mat)
    return ob


def column(x, y, h, stone):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.3, depth=h, location=(x, y, h / 2))
    c = bpy.context.active_object
    c.data.materials.append(stone)
    box("base", (x, y, 0.15), (0.9, 0.9, 0.3), stone)
    box("cap", (x, y, h - 0.1), (0.85, 0.85, 0.22), stone)


def lantern(loc, rot, s, glass, frame_m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.16 * s, depth=0.34 * s, location=loc, rotation=(0, 0, rot))
    g = bpy.context.active_object
    g.data.materials.append(glass)
    for dz in (0.2, -0.2):
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.2 * s, radius2=0.05 * s if dz > 0 else 0.12 * s,
                                        depth=0.08 * s, location=(loc[0], loc[1], loc[2] + dz * s),
                                        rotation=(0 if dz > 0 else math.pi, 0, rot))
        bpy.context.active_object.data.materials.append(frame_m)


def ring(name, center, r_in, r_out, mat, segs=96):
    verts, faces = [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        verts.append((center[0] + math.cos(a) * r_in, center[1] + math.sin(a) * r_in, center[2]))
        verts.append((center[0] + math.cos(a) * r_out, center[1] + math.sin(a) * r_out, center[2]))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((2 * i, 2 * i + 1, 2 * j + 1, 2 * j))
    return mesh_ob(name, verts, faces, mat)


def strip2d(name, pts, w, z, mat, closed=True):
    """Flat outline on the floor along a 2D polyline."""
    pts = [Vector((p[0], p[1], 0)) for p in pts]
    if closed:
        pts = pts + [pts[0], pts[1]]
    verts, faces = [], []
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        t = (b - a).normalized()
        n = Vector((-t.y, t.x, 0))
        verts += [tuple(p + n * w / 2 + Vector((0, 0, z))), tuple(p - n * w / 2 + Vector((0, 0, z)))]
    for i in range(len(pts) - 1):
        faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    return mesh_ob(name, verts, faces, mat)


def build(framing, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rnd = random.Random(3)
    stone, floor, sky = stone_mat(), floor_mat(), sky_mat()
    glass = emit_mat("Lantern", LANTERN, 4.0)
    glass_y = emit_mat("LanternSafety", SAFETY, 5.0)
    frame_m = emit_mat("LanternFrame", (0.02, 0.015, 0.01, 1), 0.2)
    sigil = emit_mat("Sigil", SAFETY, 14.0)
    moon = emit_mat("Moon", MOON, 5.0)
    cyan = emit_mat("Rune", CYAN, 3.0)

    hall_w, col_h, step, n_bays = 3.2, 4.6, 3.2, 8
    depth = step * n_bays
    # Floor
    mesh_ob("Floor", [(-8, -4, 0), (8, -4, 0), (8, depth + 4, 0), (-8, depth + 4, 0)], [(0, 1, 2, 3)], floor)
    # Columns, side arcades, transverse ribs
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    for k in range(n_bays + 1):
        y = k * step
        for x in (-hall_w, hall_w):
            column(x, y, col_h, stone)
        arch_rib(f"Rib{k}", Vector((0, y, 0)), X, Z, 2 * hall_w, 0.32, 0.4, stone, spring=col_h)
        if k < n_bays:
            for x in (-hall_w, hall_w):
                arch_rib(f"Side{k}{x}", Vector((x, y + step / 2, 0)), Y, Z, step, 0.28, 0.5, stone, spring=col_h - 1.0)
                # Wall panel above the side arch (keeps the outside dark).
                box("spandrel", (x * 1.06, y + step / 2, col_h + 4.0), (0.3, step, 3.2), stone)
    # Outer walls with tall slit windows glowing faintly cyan
    for x in (-hall_w - 2.4, hall_w + 2.4):
        box("wall", (x, depth / 2, 6), (0.4, depth + 6, 12), stone)
        for k in range(n_bays):
            box("slit", (x * 0.985, k * step + step / 2, 3.2), (0.05, 0.22, 2.0), cyan)
    # Vault (starry) above the ribs
    apex = col_h + 2 * hall_w * math.sin(math.radians(60))
    mesh_ob("Vault", [(-8, -4, apex + 0.05), (8, -4, apex + 0.05), (8, depth + 4, apex + 0.05), (-8, depth + 4, apex + 0.05)],
            [(3, 2, 1, 0)], sky)
    # Far wall with a big pointed opening onto the night sky and the moon
    span = 2 * hall_w
    arch = pointed_arch(span, 32)
    far_y = depth + 0.2
    spring = col_h * 0.55
    top = 16.0
    box("PierL", (-(hall_w + 8) / 2, far_y, top / 2), (8 - hall_w, 0.4, top), stone)
    box("PierR", ((hall_w + 8) / 2, far_y, top / 2), (8 - hall_w, 0.4, top), stone)
    verts = [(-hall_w, far_y, 0), (-hall_w, far_y, spring)]  # left jamb
    faces = []
    av = [(x, far_y, z + spring) for x, z in arch]
    base = len(verts)
    verts += av
    tl, tr = len(verts), len(verts) + 1
    verts += [(-hall_w, far_y, top), (hall_w, far_y, top)]
    half = len(arch) // 2
    for i in range(len(arch) - 1):
        faces.append((base + i, base + i + 1, tl if i < half else tr))
    faces.append((base + half, tr, tl))
    mesh_ob("FarWallTop", verts, faces, stone)
    # Arch moulding around the opening
    arch_rib("FarArch", Vector((0, far_y - 0.25, 0)), X, Z, span, 0.35, 0.5, stone, spring=spring)
    mesh_ob("FarSky", [(-12, far_y + 6, -2), (12, far_y + 6, -2), (12, far_y + 6, 20), (-12, far_y + 6, 20)], [(0, 1, 2, 3)], sky)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.25, location=(0.6, far_y + 5.5, 6.4))
    bpy.context.active_object.data.materials.append(moon)
    # Moon light into the hall
    bpy.ops.object.light_add(type="AREA", location=(0, far_y + 1, 6), rotation=(math.radians(-80), 0, 0))
    ml = bpy.context.active_object.data
    ml.energy, ml.size, ml.color = 1100, 7, (0.62, 0.62, 1.0)
    # Safety-yellow warning sigil on the floor (ring + triangle + rune ticks)
    cy = 7.2
    c = (0, cy, 0.012)
    ring("SigilOuter", c, 1.9, 2.0, sigil)
    ring("SigilInner", c, 1.55, 1.6, sigil)
    tri = [(0 + 1.45 * math.cos(math.radians(90 + 120 * i)), cy + 1.45 * math.sin(math.radians(90 + 120 * i))) for i in range(3)]
    strip2d("SigilTri", tri, 0.08, 0.014, sigil)
    strip2d("SigilBang", [(0, cy + 0.55), (0, cy - 0.15)], 0.1, 0.014, sigil, closed=False)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.07, depth=0.01, location=(0, cy - 0.42, 0.014))
    bpy.context.active_object.data.materials.append(sigil)
    for i in range(24):
        a = 2 * math.pi * i / 24
        r0, r1 = (1.66, 1.84) if i % 3 else (1.64, 1.86)
        strip2d(f"Tick{i}", [(math.cos(a) * r0, cy + math.sin(a) * r0), (math.cos(a) * r1, cy + math.sin(a) * r1)],
                0.035, 0.013, sigil, closed=False)
    bpy.ops.object.light_add(type="POINT", location=(0, cy, 0.6))
    sl = bpy.context.active_object.data
    sl.energy, sl.color, sl.shadow_soft_size = 500, SAFETY[:3], 1.5
    # Floating lanterns
    for i in range(22):
        x = rnd.uniform(-hall_w + 0.6, hall_w - 0.6)
        y = rnd.uniform(1.5, depth - 1.0)
        z = rnd.uniform(2.6, 7.4)
        safety = i % 5 == 0
        lantern((x, y, z), rnd.uniform(0, 1), rnd.uniform(0.8, 1.2), glass_y if safety else glass, frame_m)
        if i % 2 == 0:
            bpy.ops.object.light_add(type="POINT", location=(x, y, z))
            pl = bpy.context.active_object.data
            pl.energy, pl.color, pl.shadow_soft_size = 35, (SAFETY if safety else GOLD)[:3], 0.3
            pl.use_shadow = False
    # Magic mist: two soft violet-blue ribbons swirling down the hall, sprinkled with sparkles.
    mist = mist_mat()
    spark_w = emit_mat("Sparkle", IVORY, 12.0)
    spark_g = emit_mat("SparkleGold", GOLD, 10.0)
    for k, (amp, zc, width, ph) in enumerate(((1.9, 4.6, 1.5, 0.0), (1.3, 3.4, 0.8, 2.2))):
        path = []
        for i in range(140):
            t = i / 139
            y = depth - 0.5 - t * (depth - 1.0)
            ang = ph + t * 4.2 * math.pi
            path.append(Vector((amp * math.sin(ang) * (0.55 + 0.45 * t), y, zc + 1.2 * math.cos(ang) * (0.5 + 0.5 * t))))
        mist_ribbon(f"Mist{k}", path, width, mist)
        for i in range(90 if k == 0 else 50):
            p = path[rnd.randrange(len(path))]
            off = Vector((rnd.gauss(0, 0.5), rnd.gauss(0, 0.4), rnd.gauss(0, 0.4))) * width
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rnd.uniform(0.012, 0.035), location=p + off)
            bpy.context.active_object.data.materials.append(spark_g if rnd.random() < 0.2 else spark_w)
    # World: faint indigo ambient
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = NAVY
    bg.inputs["Strength"].default_value = 0.6
    # Thin haze so the lanterns and moon carry depth.
    wnt = world.node_tree
    vol = wnt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density"].default_value = 0.012
    vol.inputs["Color"].default_value = (0.6, 0.58, 1.0, 1)
    vol.inputs["Anisotropy"].default_value = 0.35
    wout = next(n for n in wnt.nodes if n.type == "OUTPUT_WORLD")
    wnt.links.new(vol.outputs[0], wout.inputs["Volume"])
    sc.world = world
    if hasattr(sc.eevee, "volumetric_end"):
        sc.eevee.volumetric_end = 40.0
        sc.eevee.volumetric_tile_size = "4" 
    # Camera
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 22 if framing == "wide" else 18
    cam = bpy.data.objects.new("Cam", cam_d)
    cam.location = (0, -3.2, 1.9)
    cam.rotation_euler = (math.radians(97 if framing == "wide" else 99), 0, 0)
    link(cam)
    sc.camera = cam
    # Render
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.eevee.taa_render_samples = samples
    if hasattr(sc.eevee, "use_raytracing"):
        sc.eevee.use_raytracing = True
    sc.render.resolution_x, sc.render.resolution_y = (1920, 1080) if framing == "wide" else (1080, 1920)
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.45
    # Bloom via compositor glare
    sc.use_nodes = True
    nt = sc.node_tree
    rl = next(n for n in nt.nodes if n.type == "R_LAYERS")
    comp = next(n for n in nt.nodes if n.type == "COMPOSITE")
    glare = nt.nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.mix = -0.55
    glare.threshold = 0.7
    glare.size = 8
    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], comp.inputs["Image"])


def main():
    a = parse_args()
    build(a.framing, a.samples)
    sc = bpy.context.scene
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    if a.png:
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGB"
        sc.render.filepath = os.path.abspath(a.png)
        bpy.ops.render.render(write_still=True)
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.color_mode = "RGB"
    sc.render.image_settings.quality = a.quality
    sc.render.filepath = os.path.abspath(a.out)
    bpy.ops.render.render(write_still=True)
    print("K3 bg ->", a.out, os.path.getsize(os.path.abspath(a.out)), flush=True)


main()
