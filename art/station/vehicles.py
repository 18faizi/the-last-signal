"""The two machines that never left: a bonneted 4x4 and a tracked snow carrier.

Built as such things are built: pressed panels round an opening, glass set in
rubber, wings with a real arch over the wheel. Front +X, ground y=0.
VEHICLE_LOOK=prefix renders pictures of the unbaked model instead of baking.
"""
import math, os

import bpy, bmesh
from mathutils import Matrix, Vector
from kit import *

TAU = 2 * math.pi


# ------------------------------------------------------------------ pieces
def bm_prism(outline, half, side=lambda x, y: 1.0, z0=None):
    """Extrudes an (x, y) outline across z. `side` narrows it, by place."""
    bm = bmesh.new()
    lo = -half if z0 is None else z0
    rows = [[bm.verts.new((x, y, z * side(x, y))) for x, y in outline] for z in (lo, half)]
    n = len(outline)
    bm.faces.new(rows[0])
    bm.faces.new(reversed(rows[1]))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rounded(points, r, steps=4):
    """A closed outline with its corners rounded; r one value or one each."""
    out, n = [], len(points)
    P = [Vector(p) for p in points]
    for i, p in enumerate(P):
        k = r[i] if isinstance(r, (list, tuple)) else r
        a, b = P[i - 1] - p, P[(i + 1) % n] - p
        k = min(k, a.length * 0.48, b.length * 0.48)
        if k < 1e-4:
            out.append(tuple(p))
            continue
        s, e = p + a.normalized() * k, p + b.normalized() * k
        for j in range(steps + 1):
            t = j / steps
            out.append(tuple(s.lerp(p, t).lerp(p.lerp(e, t), t)))
    return out


def soften(bm, r, seg=3, angle=0.5):
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
    bmesh.ops.bevel(bm, geom=edges, offset=r, segments=seg, affect="EDGES", profile=0.6, clamp_overlap=True)
    return bm


def carve(bm, cutters):
    """bm minus every cutter."""
    def ob(b, name):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.to_mesh(me)
        b.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        return o
    body = ob(bm, "body-cut")
    tools = [ob(c, "tool") for c in cutters]
    for t in tools:
        m = body.modifiers.new("b", "BOOLEAN")
        m.operation, m.object, m.solver = "DIFFERENCE", t, "EXACT"
    me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = bmesh.new()
    out.from_mesh(me)
    for o in [body, *tools]:
        bpy.data.objects.remove(o)
    bmesh.ops.remove_doubles(out, verts=out.verts, dist=1e-4)
    return out


def ring(a, outline, at, r, m, sides=6):
    """A rubber seal along an outline; `at` turns (x, y) into a place."""
    pts = [Vector(at(x, y)) for x, y in outline]
    bm, n, rows = bmesh.new(), len(pts), []
    mid = sum(pts, Vector()) / n
    flat = (pts[n // 3] - pts[0]).cross(pts[2 * n // 3] - pts[0]).normalized()
    for i, p in enumerate(pts):
        along = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        u = along.cross(flat).normalized()
        rows.append([bm.verts.new(p + (u * math.cos(t) + flat * math.sin(t)) * r) for t in (TAU * k / sides for k in range(sides))])
    for i in range(n):
        for k in range(sides):
            q, w = rows[i], rows[(i + 1) % n]
            bm.faces.new((q[k], w[k], w[(k + 1) % sides], q[(k + 1) % sides]))
    return a.add(bm, m)


def sheet(a, outline, at, m):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(at(x, y)) for x, y in outline])
    return a.add(bm, m, smooth=False)


def loft(a, sections, m, closed_ends=True, bevel=0.0):
    """Skins matching rings of points."""
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in s] for s in sections]
    n = len(rows[0])
    for q, w in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((q[i], q[j], w[j], w[i]))
    if closed_ends:
        bm.faces.new(rows[0])
        bm.faces.new(reversed(rows[-1]))
    return a.add(bm, m, bevel=bevel)


def tyre(a, x, y, z, R, width, side, rim_m, lugs=20):
    """A winter tyre on a pressed wheel; `side` is which way it faces."""
    w, r = width / 2, R * 0.555
    prof = [(r, -w * 0.72), (r + 0.012, -w * 0.86), (r + 0.05, -w * 0.98), (R * 0.80, -w * 1.02), (R * 0.90, -w * 0.97), (R * 0.965, -w * 0.84), (R * 0.985, -w * 0.62), (R * 0.99, 0)]
    prof += [(q, -h) for q, h in reversed(prof[:-1])]
    a.lathe(prof, (x, y, z), "rubber", 48, "z")
    for k in range(lugs):
        for s in (-1, 1):
            t = (k + (0.5 if s > 0 else 0)) * TAU / lugs
            c, d = math.cos(t), math.sin(t)
            # Shoulder block, then the bar that runs in to the middle.
            for off, wide, long, rad, turn in ((0.72, 0.42, 0.058, 0.987, 0.0), (0.27, 0.42, 0.036, 0.999, 0.34 * s)):
                bm = bmesh.new()
                bmesh.ops.create_cube(bm, size=1)
                bmesh.ops.scale(bm, vec=(long, 0.026, w * wide), verts=bm.verts)
                bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=1, affect="EDGES")
                bm.transform(Matrix.Rotation(turn, 4, "Y"))
                bm.transform(Matrix.Translation((x + c * R * rad, y + d * R * rad, z + s * w * off)) @ Matrix.Rotation(t - math.pi / 2, 4, "Z"))
                a.add(bm, "rubber")
    s = side
    a.lathe([(r + 0.016, s * w * 0.84), (r + 0.004, s * w * 0.88), (r - 0.008, s * w * 0.80), (r - 0.016, s * w * 0.40), (r - 0.05, s * w * 0.20)], (x, y, z), rim_m, 40, "z")
    # The disc: dished, with hand holes, nuts and a hub.
    disc = bmesh.new()
    prof, n = [(r - 0.045, w * 0.22), (r * 0.74, w * 0.40), (r * 0.52, w * 0.44), (0.075, w * 0.30), (0.0, w * 0.30)], 40
    rows = [[disc.verts.new((q * math.cos(TAU * i / n), q * math.sin(TAU * i / n), h * s)) for i in range(n)] for q, h in prof[:-1]]
    for q, v in zip(rows, rows[1:]):
        for i in range(n):
            disc.faces.new((q[i], q[(i + 1) % n], v[(i + 1) % n], v[i]))
    a.add(disc, rim_m, (x, y, z))
    for k in range(8):
        t = k * TAU / 8 + 0.2
        a.cyl(0.021, 0.004, (x + r * 0.76 * math.cos(t), y + r * 0.76 * math.sin(t), z + s * (w * 0.40 + 0.003)), "rubber", "z", sides=12, bevel=0)
    for k in range(5):
        t = k * TAU / 5
        a.cyl(0.012, 0.02, (x + 0.095 * math.cos(t), y + 0.095 * math.sin(t), z + s * (w * 0.36)), "bare_steel", "z", sides=6)
    a.lathe([(0.062, s * w * 0.28), (0.058, s * w * 0.75), (0.045, s * w * 0.88), (0, s * w * 0.90)], (x, y, z), "cast_iron", 20, "z")


def lamp(a, pos, r, lens, rim="chrome"):
    a.lathe([(r * 1.12, -0.02), (r * 1.14, 0.012), (r * 1.02, 0.022), (r * 0.96, 0.008)], pos, rim, 28, "x")
    a.lathe([(r * 0.97, 0.006), (r * 0.7, 0.02), (r * 0.35, 0.028), (0, 0.030)], pos, lens, 28, "x")


LENS = lambda: surface("lens", (0.33, 0.34, 0.32), rough=0.12, wear=0, rust=0, grime=0.5, bump=0.1)
AMBER = lambda: surface("amber", (0.55, 0.17, 0.01), rough=0.2, wear=0, rust=0, grime=0.4)
RED = lambda: surface("redlens", (0.35, 0.012, 0.01), rough=0.2, wear=0, rust=0, grime=0.4)
GLASS = lambda: surface("glass", (0.012, 0.016, 0.020), rough=0.10, wear=0, rust=0, grime=0.1, bump=0.03)


def cabin(a, paint, outline, width, side, windows, front, rear, wall=0.035, r=0.045):
    """A pressed cab. windows: (x, y) outlines through both sides; front and
    rear: (z, t) outlines across the panel between two (x, y) points."""
    shell = soften(bm_prism(outline, width, side), r, 4, 0.35)
    cx, cy = (sum(p[k] for p in outline) / len(outline) for k in (0, 1))
    cut = [bm_prism([(cx + (x - cx) * 0.93, cy + (y - cy) * 0.93) for x, y in outline], width - wall, side)]
    for w in windows:
        cut.append(bm_prism(w, width + 0.2))
    across = []
    for (p, q), shape in (front, rear):
        p, q = Vector((*p, 0)), Vector((*q, 0))
        along = (q - p).normalized()
        n = Vector((along.y, -along.x, 0))
        at = lambda z, t, off=0.0, p=p, along=along, n=n: p + along * t + Vector((0, 0, z)) + n * off
        bm = bmesh.new()
        rows = [[bm.verts.new(at(z, t, d)) for z, t in shape] for d in (-0.14, 0.14)]
        bm.faces.new(rows[0]); bm.faces.new(reversed(rows[1]))
        for i in range(len(shape)):
            j = (i + 1) % len(shape)
            bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
        cut.append(bm)
        across.append((at, shape))
    a.add(carve(shell, cut), paint)
    for w in windows:
        for s in (-1, 1):
            at = lambda x, y, s=s, off=0.0: (x, y, s * (width * side(x, y) + off))
            ring(a, w, lambda x, y: at(x, y, off=-0.002), 0.011, "rubber")
            sheet(a, w, lambda x, y: at(x, y, off=-0.014), GLASS())
    for at, shape in across:
        d = 1 if shape is front[1] else -1
        ring(a, shape, lambda z, t: at(z, t, 0.0), 0.012, "rubber")
        sheet(a, shape, lambda z, t: at(z, t, -0.012 * d), GLASS())


def plate(a, outline, s, width, side, m, out=0.008, r=0.004, holes=()):
    """A separate pressed panel lying on the side of a body, such as a door."""
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, s * (width * side(x, y) + d))) for x, y in outline] for d in (-0.006, out)]
    bm.faces.new(rows[0]); bm.faces.new(reversed(rows[1]))
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if holes:
        bm = carve(bm, [bm_prism(h, width + 0.2) for h in holes])
    return a.add(bm, m)


def grow(outline, d):
    """The outline moved outwards by about d."""
    n = len(outline)
    area = sum(outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in range(n))
    out = []
    for i in range(n):
        p, q = Vector(outline[i - 1]), Vector(outline[(i + 1) % n])
        t = (q - p).normalized()
        k = Vector((t.y, -t.x)) * (1 if area > 0 else -1)
        out.append((outline[i][0] + k.x * d, outline[i][1] + k.y * d))
    return out


# ------------------------------------------------------------------- truck
def truck():
    a = Asset("truck")
    paint = surface("body_paint", srgb("a5481d"), rough=0.42, wear=0.42, rust=0.42, bump=0.08)
    white = surface("body_white", srgb("b9b5a6"), rough=0.45, wear=0.4, rust=0.4, bump=0.08)
    dk, R, wb = "steel_dark", 0.405, (1.52, -1.42)
    # ----- frame, axles, springs
    for s in (-1, 1):
        a.box((4.75, 0.13, 0.07), (-0.10, 0.60, s * 0.40), dk, bevel=0.012)
        for x in wb:
            for k in range(4):
                a.box((0.96 - k * 0.2, 0.011, 0.06), (x, 0.505 - k * 0.013, s * 0.52), "cast_iron", bevel=0.003)
            a.tube([(x + 0.05, 0.50, s * 0.50), (x + 0.16, 0.86, s * 0.45)], 0.026, dk)
    for x in wb:
        a.cyl(0.042, 1.42, (x, R, 0), "cast_iron", "z")
        a.lathe([(0, -0.13), (0.09, -0.11), (0.135, 0), (0.09, 0.11), (0, 0.13)], (x, R, 0.10), "cast_iron", 20, "x")
        for s in (-1, 1):
            tyre(a, x, R, s * 0.735, R, 0.215, s, white)
    a.tube([(0.9, 0.52, 0.2), (0.0, 0.50, 0.24), (-1.0, 0.52, 0.55), (-2.3, 0.50, 0.58)], 0.03, "cast_iron")
    a.box((0.62, 0.26, 0.34), (-0.42, 0.56, -0.62), dk, bevel=0.03, seg=3)

    # ----- cab
    side = lambda x, y: 1.0 if y < 1.36 else 1.0 - (y - 1.36) * 0.135
    W = 0.80
    body = rounded([(-0.62, 0.70), (0.98, 0.70), (0.98, 1.36), (0.90, 1.40), (0.60, 1.98), (0.50, 2.02), (-0.52, 2.02), (-0.60, 1.97), (-0.62, 1.36)], [0.03, 0.02, 0.02, 0.03, 0.10, 0.12, 0.12, 0.10, 0.04])
    door_glass = rounded([(-0.13, 1.43), (0.73, 1.43), (0.50, 1.88), (-0.13, 1.88)], [0.04, 0.05, 0.06, 0.05])
    quarter = rounded([(-0.50, 1.46), (-0.27, 1.46), (-0.27, 1.86), (-0.48, 1.86)], 0.05)
    p, q = (0.90, 1.40), (0.60, 1.98)
    high = math.dist(p, q)
    screen = [(-0.68, 0.07), (0.68, 0.07), (0.615, high - 0.085), (-0.615, high - 0.085)]
    b0, b1 = (-0.62, 1.40), (-0.605, 1.95)
    back = [(-0.52, 0.08), (0.52, 0.08), (0.50, 0.42), (-0.50, 0.42)]
    cabin(a, paint, body, W, side, [door_glass, quarter], ((p, q), rounded(screen, 0.06)), ((b1, b0), rounded([(z, math.dist(b0, b1) - t) for z, t in back], 0.05)))
    # White roof over a rain gutter.
    roof = bm_prism(rounded([(-0.60, 1.955), (0.60, 1.955), (0.50, 2.055), (-0.50, 2.065)], [0.02, 0.02, 0.14, 0.14], 5), W * 0.922, lambda x, y: 1 - max(0, y - 1.96) * 0.9)
    a.add(soften(roof, 0.03, 4, 0.5), white)
    for s in (-1, 1):
        a.tube([(-0.585, 1.952, s * 0.742), (0.60, 1.952, s * 0.742)], 0.011, white, 8)
        door = rounded([(-0.17, 0.79), (0.70, 0.79), (0.84, 0.93), (0.84, 1.37), (0.545, 1.925), (-0.17, 1.925)], [0.05, 0.12, 0.05, 0.03, 0.05, 0.05])
        plate(a, door, s, W, side, paint, 0.011, holes=[grow(door_glass, 0.018)])
        ring(a, door, lambda x, y: (x, y, s * (W * side(x, y) + 0.001)), 0.007, "rubber", 5)
        plate(a, rounded([(-0.06, 0.88), (0.70, 0.88), (0.74, 1.27), (-0.06, 1.27)], 0.06), s, W, side, paint, 0.016)
        a.box((0.13, 0.022, 0.022), (-0.05, 1.335, s * (W + 0.034)), "chrome", bevel=0.008)
        a.cyl(0.016, 0.03, (0.03, 1.335, s * (W + 0.02)), "chrome", "z", sides=14)
        for y in (0.92, 1.30):
            a.box((0.05, 0.07, 0.016), (0.865, y, s * (W + 0.008)), paint, bevel=0.005)
        # Mirror on two arms.
        for y in (1.42, 1.70):
            a.tube([(0.80 - (y - 1.4) * 0.5, y, s * (W * side(0, y) + 0.005)), (0.90, y + 0.01, s * 1.0)], 0.007, dk, 6)
        a.box((0.022, 0.30, 0.17), (0.91, 1.57, s * 1.02), dk, bevel=0.009, seg=3)
        a.box((0.004, 0.27, 0.145), (0.897, 1.57, s * 1.02), GLASS(), bevel=0)
        a.box((1.62, 0.028, 0.19), (0.10, 0.63, s * 0.90), dk, bevel=0.01)
        for k in range(12):
            a.box((0.10, 0.006, 0.012), (-0.6 + k * 0.125, 0.647, s * (0.86 + 0.05 * (k % 2))), "bare_steel", bevel=0.002)
    for z in (-0.34, 0.24):
        a.tube([(0.925, 1.425, z), (0.80, 1.60, z + 0.20)], 0.006, dk, 6)
        a.box((0.012, 0.40, 0.014), (0.792, 1.632, z + 0.15), "rubber", rot=(0.62, 0, 0.42), bevel=0.003)

    # ----- bonnet: rings of points from the cowl to the grille
    def arch(x, top, w, low=0.98):
        half = [(w, low), (w, top - 0.13), (w - 0.012, top - 0.075), (w - 0.05, top - 0.035), (w - 0.13, top - 0.012), (w * 0.5, top + 0.004), (0.10, top + 0.012), (0.09, top + 0.022)]
        return [(x, y, z) for z, y in half] + [(x, y, -z) for z, y in reversed(half)]
    loft(a, [arch(0.97, 1.375, 0.70), arch(1.20, 1.37, 0.685), arch(1.70, 1.345, 0.655), arch(2.12, 1.315, 0.635), arch(2.18, 1.29, 0.625)], paint)
    for s in (-1, 1):
        a.tube([(x, 1.247 - (x - 1.0) * 0.04, s * (0.701 - (x - 0.97) * 0.054)) for x in (1.0, 1.55, 2.12)], 0.0045, "rubber", 5)
        for k in range(7):
            a.box((0.055, 0.012, 0.012), (1.16 + k * 0.075, 1.12, s * (0.695 - (0.19 + k * 0.075) * 0.054)), dk, rot=(0, 0, 0.9), bevel=0.003)
        a.box((0.05, 0.07, 0.014), (1.98, 1.17, s * 0.652), "chrome", bevel=0.004)
    # Wings, cut round the wheels.
    for s in (-1, 1):
        for cx, x0, x1, top, m0 in ((wb[0], 0.97, 2.20, 1.055, 0.60),):
            shape = rounded([(x0, 0.64), (x0, top), (x1 - 0.10, top - 0.012), (x1, top - 0.10), (x1 + 0.005, 0.68)], [0.01, 0.01, 0.10, 0.10, 0.02])
            wing = bm_prism(shape, 0.90, z0=m0)
            wing = soften(wing, 0.032, 4, 0.7)
            hole = [(cx + 0.475 * math.cos(t), R + 0.02 + 0.475 * math.sin(t)) for t in (TAU * k / 40 for k in range(40))]
            wing = carve(wing, [bm_prism(hole, 1.2)])
            if s < 0:
                bmesh.ops.scale(wing, vec=(1, 1, -1), verts=wing.verts)
            a.add(wing, paint)
            arc = [(cx + 0.485 * math.cos(t), R + 0.02 + 0.485 * math.sin(t), s * 0.902) for t in (0.50 + (math.pi - 0.92) * k / 18 for k in range(19))]
            a.tube(arc, 0.013, paint, 8, bend=0.02)
        a.box((0.05, 0.075, 0.09), (2.10, 1.075, s * 0.80), AMBER(), bevel=0.02, seg=3)
        a.box((0.5, 0.40, 0.006), (1.52, 0.86, s * 0.60), dk, bevel=0)
    # Face: a white pressed surround, bars behind it, round lamps.
    face = bm_prism(rounded([(-0.625, 0.86), (0.625, 0.86), (0.625, 1.255), (-0.625, 1.255)], 0.05), 0.03)
    face = carve(face, [bm_prism(rounded([(-0.36, 0.93), (0.36, 0.93), (0.36, 1.19), (-0.36, 1.19)], 0.03), 0.2)])
    face.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    a.add(face, white, (2.195, 0, 0), bevel=0.008, seg=2)
    a.box((0.03, 0.30, 0.76), (2.165, 1.06, 0), "rubber", bevel=0)
    for k in range(6):
        a.box((0.016, 0.016, 0.72), (2.20, 0.955 + k * 0.042, 0), white, bevel=0.005)
    a.box((0.012, 0.055, 0.30), (2.214, 1.06, 0), "chrome", bevel=0.004)
    for s in (-1, 1):
        lamp(a, (2.225, 1.075, s * 0.495), 0.088, LENS())
    # Bumper, winch, bar, number plate, tow hooks.
    a.box((0.075, 0.17, 1.72), (2.44, 0.66, 0), white, bevel=0.018, seg=3)
    for s in (-1, 1):
        a.box((0.36, 0.09, 0.06), (2.26, 0.63, s * 0.40), dk)
        a.torus(0.045, 0.012, (2.49, 0.62, s * 0.52), "paint_red", "z")
        a.cyl(0.012, 0.10, (2.49, 0.66, s * 0.52), "paint_red", "z")
        a.tube([(2.44, 0.74, s * 0.60), (2.44, 1.20, s * 0.56), (2.40, 1.27, s * 0.47)], 0.021, dk)
    a.tube([(2.40, 1.27, -0.47), (2.40, 1.27, 0.47)], 0.021, dk)
    a.cyl(0.07, 0.34, (2.33, 0.80, 0), "bare_steel", "z")
    for s in (-1, 1):
        a.lathe([(0.095, -0.05), (0.10, 0.0), (0.095, 0.05), (0, 0.05)], (2.33, 0.80, s * 0.22), dk, 24, "z")
    a.decal(label(["TK 04"], (512, 160), bg="#cfcabb", fg="#181818"), (0.34, 0.11), (2.482, 0.665, 0), (0, math.pi / 2, 0), wear=0.4)
    for s in (-1, 1):
        a.tube([(2.40, 1.27, s * 0.33), (2.40, 1.33, s * 0.33)], 0.012, dk, 8)
        lamp(a, (2.41, 1.41, s * 0.33), 0.072, LENS(), dk)
        a.lathe([(0.05, -0.08), (0.08, -0.02)], (2.41, 1.41, s * 0.33), dk, 24, "x")

    # ----- bed: ribbed steel sides, wings, tailgate
    x0, x1, floor, top = -2.40, -0.68, 0.80, 1.22
    a.box((x1 - x0, 0.045, 1.56), ((x0 + x1) / 2, floor, 0), dk, bevel=0.005)
    for s in (-1, 1):
        a.box((x1 - x0, top - floor, 0.035), ((x0 + x1) / 2, (top + floor) / 2, s * 0.79), paint, bevel=0.008)
        a.box((x1 - x0 + 0.02, 0.05, 0.08), ((x0 + x1) / 2, top, s * 0.80), paint, bevel=0.014, seg=3)
        for k in range(2):
            a.box((x1 - x0 - 0.12, 0.035, 0.02), ((x0 + x1) / 2, floor + 0.14 + k * 0.13, s * 0.812), paint, bevel=0.009, seg=3)
        for x in (x0 + 0.03, -1.55, x1 - 0.03):
            a.box((0.05, top - floor, 0.03), (x, (top + floor) / 2, s * 0.822), paint, bevel=0.008)
        cx = wb[1]
        shape = rounded([(cx - 0.60, 0.66), (cx - 0.58, 0.90), (cx - 0.44, 0.985), (cx + 0.44, 0.985), (cx + 0.58, 0.90), (cx + 0.60, 0.66)], [0.01, 0.10, 0.12, 0.12, 0.10, 0.01])
        wing = soften(bm_prism(shape, 0.905, z0=0.77), 0.028, 3, 0.7)
        hole = [(cx + 0.475 * math.cos(t), R + 0.015 + 0.475 * math.sin(t)) for t in (TAU * k / 40 for k in range(40))]
        wing = carve(wing, [bm_prism(hole, 1.2)])
        if s < 0:
            bmesh.ops.scale(wing, vec=(1, 1, -1), verts=wing.verts)
        a.add(wing, paint)
        a.box((0.008, 0.26, 0.24), (cx - 0.56, 0.52, s * 0.75), "rubber", rot=(0, 0, 0.08), bevel=0.002)
        a.box((0.05, 0.17, 0.085), (x0 - 0.02, 0.98, s * 0.845), RED(), bevel=0.012, seg=3)
        a.box((0.052, 0.055, 0.087), (x0 - 0.021, 0.925, s * 0.845), AMBER(), bevel=0.012, seg=3)
    a.box((0.04, top - floor, 1.54), (x0, (top + floor) / 2, 0), paint, bevel=0.01)
    a.box((0.02, 0.20, 1.20), (x0 - 0.022, 1.0, 0), paint, bevel=0.01)
    a.box((0.07, 0.12, 1.66), (x0 - 0.10, 0.60, 0), dk, bevel=0.012)
    a.tube([(x0 - 0.10, 0.56, 0), (x0 - 0.22, 0.53, 0)], 0.03, "cast_iron")

    # ----- canvas over three hoops, sagging between them, laced to the side
    canvas = surface("tilt", srgb("565842"), rough=0.94, wear=0.0, rust=0.0, grime=0.4, bump=0.55)
    hoops = [x0 + 0.02, x0 + 0.60, x0 + 1.15, x1 - 0.02]
    def tilt(x):
        near = min(abs(x - h) for h in hoops)
        gap = 0.29
        sag = math.sin(min(1, near / gap) * math.pi / 2)
        end = min(abs(x - x0), abs(x - x1))
        rows, n = [], 34
        for i in range(n + 1):
            t = i / n
            # Along a squared arch, from one side up and over to the other.
            ang = math.pi * t
            c, s_ = math.cos(ang), math.sin(ang)
            e = 0.42
            z = math.copysign(abs(c) ** e, c) * 0.80
            y = 1.17 + (1.93 - 1.17) * abs(s_) ** e
            upper = max(0, (y - 1.17) / 0.76)
            flat = abs(s_) ** 3
            z *= 1 - 0.065 * upper - sag * 0.030 * (1 - flat) * min(1, upper * 2.2)
            y -= sag * 0.050 * flat * (1 - (z / 0.8) ** 2 * 0.4)
            # Folds pulling from the lacing, and slack along the bottom.
            low = max(0, 1 - upper * 2.4)
            z += math.copysign(1, z) * low * (0.018 + 0.013 * math.sin(x * 21 + 1.3 * math.copysign(1, z)) + 0.006 * math.sin(x * 47))
            y -= low * 0.012 * math.sin(x * 13.5)
            rows.append((x, y, z))
        return rows
    bm = bmesh.new()
    xs = [x0 - 0.02 + (x1 - x0 + 0.03) * i / 44 for i in range(45)]
    grid = [[bm.verts.new(p) for p in tilt(x)] for x in xs]
    for q, w in zip(grid, grid[1:]):
        for i in range(len(q) - 1):
            bm.faces.new((q[i], q[i + 1], w[i + 1], w[i]))
    for row, d in ((grid[0], -1), (grid[-1], 1)):  # the ends, drawn in a little
        inner = [bm.verts.new((v.co.x + d * 0.012 - d * 0.02 * k, v.co.y * 0.995, v.co.z * 0.98)) for v, k in zip(row, [math.sin(j * 1.7) for j in range(len(row))])]
        low = [bm.verts.new((v.co.x + d * 0.01 + d * 0.012 * math.sin(v.co.z * 22), 1.16, v.co.z * 0.99)) for v in row]
        n = len(row)
        for i in range(n - 1):
            bm.faces.new((row[i], row[i + 1], inner[i + 1], inner[i]))
            bm.faces.new((inner[i], inner[i + 1], low[i + 1], low[i]))
    a.add(bm, canvas)
    for s in (-1, 1):
        for k in range(12):
            x = x0 + 0.09 + k * 0.14
            a.tube([(x, 1.235, s * 0.842), (x + 0.03, 1.155, s * 0.835)], 0.0045, "linen", 5)
            a.torus(0.011, 0.003, (x, 1.24, s * 0.843), "brass", "z", 12, 6)
    for x in hoops[1:3]:
        for s in (-1, 1):
            a.tube([(x, 1.16, s * 0.838), (x, 1.60, s * 0.822)], 0.012, canvas, 6)
    # Spare wheel and a jerrycan behind the cab.
    done(a, 2048)


# ------------------------------------------------------------ snow carrier
def carrier():
    a = Asset("carrier")
    paint = surface("hull_paint", srgb("8d2318"), rough=0.42, wear=0.42, rust=0.35, bump=0.08)
    white = surface("hull_white", srgb("c4c0b1"), rough=0.45, wear=0.4, rust=0.35, bump=0.08)
    dk = "steel_dark"
    # ----- running gear: a belt round sprocket, four wheels and idler
    front, rear, low, up = 1.42, -1.42, 0.02, 0.66
    path = rounded([(1.02, low), (1.62, 0.36), (1.62, up - 0.02), (1.38, up + 0.06), (-1.40, up + 0.04), (-1.68, up - 0.06), (-1.62, 0.34), (-1.10, low)], [0.25, 0.20, 0.20, 0.2, 0.2, 0.2, 0.2, 0.25], 8)
    P = [Vector(p) for p in path]
    lengths = [(P[(i + 1) % len(P)] - p).length for i, p in enumerate(P)]
    total = sum(lengths)
    def along(d):
        d %= total
        for i, l in enumerate(lengths):
            if d <= l:
                p, q = P[i], P[(i + 1) % len(P)]
                return p.lerp(q, d / l), (q - p).normalized()
            d -= l
        return P[0], (P[1] - P[0]).normalized()
    for s in (-1, 1):
        z = s * 0.70
        # The top run hangs a little between its rollers.
        n = 90
        bm, rows = bmesh.new(), []
        for i in range(n):
            p, t = along(total * i / n)
            k = Vector((-t.y, t.x))
            if p.y > 0.6:
                p = p + Vector((0, -0.018 * abs(math.sin(p.x * 3.3))))
            rows.append([bm.verts.new((p.x + k.x * d, p.y + k.y * d, z + e)) for d, e in ((0, -0.27), (0, 0.27), (0.022, 0.27), (0.022, -0.27))])
        for q, w in zip(rows, rows[1:] + rows[:1]):
            for i in range(4):
                bm.faces.new((q[i], q[(i + 1) % 4], w[(i + 1) % 4], w[i]))
        a.add(bm, "rubber")
        pitch = round(total / 0.115)
        for i in range(pitch):
            p, t = along(total * i / pitch)
            if p.y > 0.6:
                p = p + Vector((0, -0.018 * abs(math.sin(p.x * 3.3))))
            rot = math.atan2(t.y, t.x)
            out = Vector((t.y, -t.x)) 
            c = p + out * 0.016
            a.box((0.030, 0.034, 0.60), (c.x, c.y, z), "bare_steel" if i % 9 else "cast_iron", rot=(0, 0, rot), bevel=0.006, seg=1)
            g = p - out * 0.045
            a.box((0.035, 0.06, 0.03), (g.x, g.y, z), "cast_iron", rot=(0, 0, rot), bevel=0.008, seg=1)
        for x in (-0.99, -0.33, 0.33, 0.96):
            for e in (-0.13, 0.13):
                a.lathe([(0.11, -0.035), (0.20, -0.045), (0.232, -0.038), (0.240, 0), (0.232, 0.038), (0.20, 0.045), (0.11, 0.035)], (x, low + 0.25, z + e), "rubber", 28, "z")
                d = 1 if e * s > 0 else -1
                a.lathe([(0.195, 0.035 * d * s), (0.18, 0.005 * d * s), (0.09, 0.0), (0.075, 0.04 * d * s), (0, 0.045 * d * s)], (x, low + 0.25, z + e), white, 28, "z")
            a.box((0.10, 0.09, 0.10), (x - 0.12, 0.40, s * 0.44), "cast_iron", rot=(0, 0, 0.6), bevel=0.02)
        for x, y, r in ((1.38, 0.46, 0.20), (-1.42, 0.44, 0.19)):
            for e in (-0.10, 0.10):
                a.lathe([(r * 0.3, -0.015), (r * 0.94, -0.012), (r, 0), (r * 0.94, 0.012), (r * 0.3, 0.015)], (x, y, z + e), "cast_iron", 28, "z")
            a.lathe([(0.075, -0.2), (0.075, 0.2), (0.05, 0.25), (0, 0.255)], (x, y, z), "cast_iron", 20, "z")
            if x > 0:
                for k in range(11):
                    t = k * TAU / 11
                    a.box((0.04, 0.035, 0.24), (x + r * math.cos(t), y + r * math.sin(t), z), "cast_iron", rot=(0, 0, t), bevel=0.006)
        for x in (-0.66, 0.02, 0.68):
            a.cyl(0.055, 0.32, (x, up - 0.045, z), "cast_iron", "z", sides=16)
        # Track guard with a rolled edge.
        a.box((3.30, 0.022, 0.58), (-0.02, 0.82, s * 0.70), paint, bevel=0.006)
        a.tube([(-1.67, 0.82, s * 0.99), (1.63, 0.82, s * 0.99)], 0.014, paint, 8)
        a.box((0.36, 0.022, 0.58), (1.76, 0.755, s * 0.70), paint, rot=(0, 0, -0.42), bevel=0.006)
        a.box((0.010, 0.24, 0.52), (-1.73, 0.70, s * 0.70), "rubber", rot=(0, 0, 0.05), bevel=0.002)
    # ----- hull tub
    tub = bm_prism(rounded([(-1.70, 0.44), (1.42, 0.42), (1.80, 0.62), (1.86, 0.90), (-1.76, 0.90)], [0.08, 0.10, 0.08, 0.02, 0.02]), 0.42)
    a.add(soften(tub, 0.02, 2), dk)
    # ----- cabin
    W = 0.90
    side = lambda x, y: 1.0 if y < 1.34 else 1.0 - (y - 1.34) * 0.105
    body = rounded([(-1.70, 0.84), (1.02, 0.84), (1.04, 1.34), (0.74, 1.99), (0.62, 2.06), (-1.60, 2.06), (-1.70, 1.96)], [0.05, 0.02, 0.04, 0.08, 0.10, 0.12, 0.10])
    wins = [rounded([(0.02, 1.40), (0.85, 1.40), (0.62, 1.88), (0.02, 1.88)], [0.05, 0.05, 0.06, 0.05]),
            rounded([(-0.74, 1.40), (-0.12, 1.40), (-0.12, 1.88), (-0.74, 1.88)], 0.07),
            rounded([(-1.50, 1.40), (-0.88, 1.40), (-0.88, 1.88), (-1.50, 1.88)], 0.07)]
    p, q = (1.04, 1.34), (0.74, 1.99)
    h = math.dist(p, q)
    screens = rounded([(-0.76, 0.08), (0.76, 0.08), (0.70, h - 0.085), (-0.70, h - 0.085)], 0.07)
    r0, r1 = (-1.70, 1.38), (-1.70, 1.94)
    back = rounded([(-0.34, 0.06), (0.34, 0.06), (0.34, 0.46), (-0.34, 0.46)], 0.07)
    cabin(a, paint, body, W, side, wins, ((p, q), screens), ((r1, r0), [(z, 0.56 - t) for z, t in back]), r=0.05)
    mid = [(Vector((*p, 0)).lerp(Vector((*q, 0)), t) + Vector((0.006, 0.003, 0))) for t in (0.09, 0.90)]
    a.tube([tuple(mid[0]), tuple(mid[1])], 0.018, paint, 8)
    # A white band under the windows, and white over the gutter.
    roof = bm_prism(rounded([(-1.70, 1.985), (0.75, 1.985), (0.60, 2.085), (-1.58, 2.095)], [0.02, 0.02, 0.16, 0.14], 5), W * 0.925, lambda x, y: 1 - max(0, y - 1.99) * 0.75)
    a.add(soften(roof, 0.03, 4, 0.5), white)
    for s in (-1, 1):
        a.tube([(-1.69, 1.982, s * 0.840), (0.74, 1.982, s * 0.840)], 0.012, white, 8)
        band = [(-1.66, 1.19), (0.98, 1.19), (0.98, 1.27), (-1.66, 1.27)]
        plate(a, band, s, W, side, white, 0.003)
        door = rounded([(-0.05, 0.92), (0.92, 0.92), (0.98, 1.34), (0.67, 1.93), (-0.05, 1.93)], [0.07, 0.09, 0.03, 0.05, 0.06])
        ring(a, door, lambda x, y: (x, y, s * (W * side(x, y) + 0.001)), 0.008, "rubber", 5)
        plate(a, door, s, W, side, paint, 0.011, holes=[grow(wins[0], 0.018)])
        plate(a, [(x, min(max(y, 1.19), 1.27)) for x, y in ((-0.045, 1.19), (0.955, 1.19), (0.965, 1.27), (-0.045, 1.27))], s, W, side, white, 0.0135)
        for y in (1.05, 1.62):
            a.box((0.055, 0.08, 0.02), (0.955 - max(0, y - 1.34) * 0.5, y, s * (W * side(0, y) + 0.010)), dk, bevel=0.006)
        a.box((0.14, 0.024, 0.024), (0.07, 1.33, s * (W + 0.036)), "chrome", bevel=0.009)
        a.cyl(0.018, 0.03, (0.13, 1.33, s * (W + 0.02)), "chrome", "z", sides=14)
        for x in (-0.80,):
            a.box((0.035, 0.98, 0.012), (x, 1.42, s * (W * side(0, 1.42) + 0.0)), paint, rot=(-s * 0.05, 0, 0), bevel=0.004)
        a.decal(label(["ECHO 2"], (640, 190), bg="#8d2318", fg="#d8d2c0", border=False), (0.50, 0.148), (-1.14, 1.04, s * (W + 0.0035)), (0, 0 if s > 0 else math.pi, 0), wear=0.45)
        # Grab rail, step, mirror.
        a.tube([(-0.20, 1.02, s * (W + 0.005)), (-0.20, 1.02, s * (W + 0.05)), (-0.20, 1.36, s * (W + 0.05)), (-0.20, 1.36, s * (W + 0.005))], 0.010, dk, 8, bend=0.02)
        for y in (1.42, 1.72):
            a.tube([(0.98 - (y - 1.34) * 0.46, y, s * (W * side(0, y) + 0.004)), (1.05, y, s * 1.08)], 0.008, dk, 6)
        a.box((0.022, 0.32, 0.18), (1.06, 1.57, s * 1.10), dk, bevel=0.009, seg=3)
        a.box((0.004, 0.29, 0.155), (1.047, 1.57, s * 1.10), GLASS(), bevel=0)
    # Engine housing in front: loft from cab to grille.
    def nose(x, top, w, low):
        half = [(w, low), (w, top - 0.12), (w - 0.012, top - 0.07), (w - 0.05, top - 0.03), (w - 0.13, top - 0.008), (w * 0.5, top + 0.006), (0.1, top + 0.012)]
        return [(x, y, z) for z, y in half] + [(x, y, -z) for z, y in reversed(half)]
    loft(a, [nose(1.02, 1.325, 0.78, 0.84), nose(1.30, 1.31, 0.77, 0.84), nose(1.80, 1.245, 0.74, 0.84), nose(1.90, 1.20, 0.725, 0.84)], paint)
    for s in (-1, 1):
        for k in range(6):
            a.box((0.32, 0.014, 0.02), (1.42, 0.96 + k * 0.040, s * (0.763)), dk, rot=(s * 0.5, 0.0, 0), bevel=0.003)
        a.box((0.05, 0.08, 0.016), (1.70, 1.12, s * 0.752), "chrome", bevel=0.004)
    face = bm_prism(rounded([(-0.72, 0.84), (0.72, 0.84), (0.72, 1.165), (-0.72, 1.165)], 0.06), 0.03)
    face = carve(face, [bm_prism(rounded([(-0.38, 0.89), (0.38, 0.89), (0.38, 1.115), (-0.38, 1.115)], 0.03), 0.2)])
    face.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    a.add(face, white, (1.905, 0, 0), bevel=0.008)
    a.box((0.03, 0.26, 0.80), (1.875, 1.0, 0), "rubber", bevel=0)
    for k in range(15):
        a.box((0.014, 0.225, 0.014), (1.912, 1.0, -0.35 + k * 0.05), dk, bevel=0.004)
    for s in (-1, 1):
        lamp(a, (1.935, 1.0, s * 0.55), 0.092, LENS())
        a.box((0.03, 0.05, 0.13), (1.93, 0.875, s * 0.55), AMBER(), bevel=0.01)
        a.tube([(1.97, 0.70, s * 0.46), (2.04, 0.76, s * 0.46), (2.04, 1.14, s * 0.46), (1.93, 1.20, s * 0.46)], 0.018, dk, 8)
        a.box((0.05, 0.17, 0.09), (-1.72, 1.0, s * 0.76), RED(), bevel=0.012, seg=3)
        a.torus(0.05, 0.013, (1.93, 0.66, s * 0.30), "paint_yellow", "z")
    a.tube([(2.04, 0.92, -0.46), (2.04, 0.92, 0.46)], 0.018, dk, 8)
    a.box((0.10, 0.13, 1.20), (1.90, 0.70, 0), dk, bevel=0.015)
    # Exhaust stack, wipers, rear door, tow eye.
    for z in (-0.42, 0.34):
        a.tube([(1.045, 1.345, z), (0.965, 1.56, z + 0.17)], 0.007, dk, 6)
        a.box((0.012, 0.36, 0.014), (0.945, 1.58, z + 0.13), "rubber", rot=(0.55, 0, 0.43), bevel=0.003)
    rear_door = rounded([(-0.44, 0.92), (0.44, 0.92), (0.44, 1.92), (-0.44, 1.92)], 0.07)
    ring(a, rear_door, lambda x, y: (-1.703, y, x), 0.008, "rubber", 5)
    a.box((0.03, 0.03, 0.13), (-1.735, 1.27, -0.33), "chrome", bevel=0.009)
    a.box((0.14, 0.05, 0.30), (-1.80, 0.62, 0), "cast_iron", bevel=0.012)
    # Roof rack: two rails, bars, a drum, a crate, skis, a coil of rope.
    for s in (-1, 1):
        a.tube([(-1.50, 2.20, s * 0.66), (0.30, 2.20, s * 0.66)], 0.013, dk, 8)
        for x in (-1.45, -0.86, -0.28, 0.26):
            a.tube([(x, 2.06, s * 0.70), (x, 2.20, s * 0.66)], 0.010, dk, 6)
    for x in (-1.45, -1.10, -0.70, -0.28, 0.0, 0.26):
        a.tube([(x, 2.16, -0.66), (x, 2.16, 0.66)], 0.011, dk, 6)
    a.box((0.72, 0.30, 0.46), (-0.95, 2.33, -0.30), "wood", bevel=0.008)
    for x in (-1.20, -0.70):
        a.box((0.05, 0.32, 0.48), (x, 2.33, -0.30), dk, bevel=0.004)
    for k, z in enumerate((0.16, 0.27, 0.47, 0.58)):
        ski = [(-1.62, 2.185), (0.15, 2.185), (0.40, 2.21), (0.56, 2.30)]
        bm = bmesh.new()
        rows = [[bm.verts.new((x + 0.03 * k, y + d, z + e)) for e, d in ((-0.035, 0), (0.035, 0), (0.035, 0.014), (-0.035, 0.014))] for x, y in ski]
        for u, w in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((u[i], u[(i + 1) % 4], w[(i + 1) % 4], w[i]))
        bm.faces.new(rows[0]); bm.faces.new(reversed(rows[-1]))
        a.add(bm, "wood")
    for k in range(5):
        a.torus(0.15 + 0.012 * (k % 2), 0.014, (0.02, 2.19 + k * 0.022, -0.30), "linen", "y", 28, 7)
    # Search lamp and beacon on the cab roof, aerial at the back.
    a.cyl(0.015, 0.12, (0.52, 2.12, 0.45), dk)
    lamp(a, (0.55, 2.24, 0.45), 0.095, LENS(), dk)
    a.lathe([(0.03, -0.12), (0.08, -0.07), (0.106, 0.0)], (0.55, 2.24, 0.45), dk, 24, "x")
    a.lathe([(0.065, 0), (0.065, 0.09), (0.045, 0.13), (0, 0.135)], (0.42, 2.08, -0.40), AMBER(), 20)
    a.tube([(-1.62, 1.90, 0.80), (-1.66, 2.10, 0.80), (-1.78, 3.05, 0.82)], 0.0065, dk, 6, bend=0.1)
    done(a, 2048)


def done(a, size):
    look = os.environ.get("VEHICLE_LOOK")
    n = sum(len(p.vertices) - 2 for obs in a.nodes.values() for o in obs for p in o.data.polygons)
    print(a.name, n, "triangles before baking", flush=True)
    if not look:
        a.finish(size, 80)
        return
    a._print_sheet()
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = "CYCLES", 14, True
    s.render.threads_mode, s.render.threads = "FIXED", 4
    s.render.resolution_x, s.render.resolution_y = 1000, 640
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.34, 0.40, 0.5, 1)
    sun = bpy.data.objects.new("m", bpy.data.lights.new("m", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.2, 0.06, (0.75, 0.25, 0.7)
    s.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=60)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.lens = 55
    s.collection.objects.link(cam)
    s.camera = cam
    for i, at in enumerate(((6.2, -6.4, 2.3), (-5.8, -6.6, 2.4), (0.2, -8.8, 1.4))):
        cam.location = at
        cam.rotation_euler = (Vector((0, 0, 0.98)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = f"{look}-{a.name}-{i}.png"
        bpy.ops.render.render(write_still=True)


ASSETS = dict(truck=truck, carrier=carrier)
