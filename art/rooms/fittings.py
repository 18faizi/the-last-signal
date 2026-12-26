"""Building services and joinery shared by the station's rooms: what makes a
room look built rather than drawn. All positions are the game's, in metres."""
import math

N, E, W = math.pi, math.pi / 2, -math.pi / 2

# Finishes, matching Surfaces.ts: id, texture, tile, tint, roughness, metal.
FINISHES = {
    "plaster": ("paint", 2.6, "#ded6c0"),
    "wallPeel": ("paint_peel", 3.4, "#cfc7ac"),
    "dadoPeel": ("paint_peel", 2.9, "#5d7862", 0.8),
    "dadoGreen": ("paint", 2.2, "#6f8a72", 0.62),
    "dadoBlue": ("paint", 2.2, "#64809a", 0.62),
    "dadoBrown": ("paint", 2.2, "#8f7355", 0.62),
    "stripe": ("paint", 2.2, "#2b2d2b", 0.6),
    "ceiling": ("ceiling", 2.5, "#f2f1ec"),
    "ceilingWhite": ("paint", 3.0, "#ece9df"),
    "steel": ("steel", 1.6, "#c0c9c6", 0.8, 0.35),
    "galvanised": ("corrugated", 6, "#c8d0d6", 0.7, 0.8),
    "corrugated": ("corrugated", 2.2, "#c2ccd2", 0.8, 0.5),
    "concrete": ("concrete", 3, "#cfd0cb"),
    "concreteBlock": ("concrete_block", 2.4, "#c4c9cc"),
    "floorWorn": ("tiles_worn", 1.9, "#c9c6b8", 0.8),
    "floorConcrete": ("concrete_floor", 2.5, "#d8d4cb", 0.75),
    "floorWood": ("wood_floor", 2.4, "#8d8474", 1.0),
    "floorCheck": ("vinyl_check", 2.4, "#b9b7a6", 0.7),
    "floorPaint": ("floor_paint", 3.2, "#b8c2b4", 0.8),
    "floorMosaic": ("tiles_mosaic", 1.6, "#c4bfb2", 0.8),
    "wallTiles": ("tiles_white", 1.5, "#e2dfd2", 0.7),
    "treadPlate": ("tread_plate", 1.2, "#b9bdbd", 1.0, 0.7),
}
PLAIN = (
    ("iron", "#8f9490", 0.55, 0.5), ("darkiron", "#3a3d3c", 0.5, 0.6), ("cable", "#1b1b1c", 0.6, 0),
    ("cablegrey", "#6d6f6c", 0.6, 0), ("cream", "#b9b196", 0.5, 0), ("wood", "#5a4027", 0.65, 0),
    ("pale", "#a88a5c", 0.7, 0), ("black", "#121314", 0.5, 0), ("brass", "#8c7440", 0.4, 0.8),
    ("coat", "#2c3b33", 0.95, 0), ("red", "#7d1c14", 0.45, 0), ("yellow", "#c4921f", 0.5, 0),
    ("rag", "#7a7263", 0.95, 0), ("lagging", "#c9c4b4", 0.95, 0), ("blind", "#b3ac94", 0.6, 0),
    ("glass", "#20262a", 0.15, 0), ("pipegreen", "#4d6b55", 0.5, 0.1), ("oil", "#100e0c", 0.12, 0),
    ("crane", "#8f6f2c", 0.6, 0), ("rubber", "#2d2f30", 0.85, 0), ("mustard", "#7d672c", 0.8, 0),
    ("blanket", "#4a5148", 0.98, 0), ("linen", "#b5ae9c", 0.95, 0), ("curtain", "#6b3f33", 0.95, 0),
)


def palette(r, *finishes):
    for sid in finishes:
        texture, tile, tint, *rest = FINISHES[sid]
        r.surface(sid, texture, tile, tint, *rest)
    for name, colour, rough, metal in PLAIN:
        r.flat(name, colour, rough, metal)


def wall(r, name, axis, at, sign, a0, a1, y0, y1, finish, dado=None, holes=(), high=1.25, skirt=True):
    """One face of a wall, with painted dado, stripe and skirting."""
    if dado is None:
        r.panel(f"{name}", axis, at, sign, a0, a1, y0, y1, finish, holes)
        return
    r.panel(f"{name}-dado", axis, at, sign, a0, a1, y0, y0 + high, dado, holes)
    r.panel(f"{name}-stripe", axis, at, sign, a0, a1, y0 + high, y0 + high + 0.045, "stripe", holes)
    r.panel(f"{name}-wall", axis, at, sign, a0, a1, y0 + high + 0.045, y1, finish, holes)
    if not skirt:
        return
    spans, start = [], a0
    for h in sorted(h for h in holes if h[2] <= y0 + 0.05):
        spans.append((start, h[0]))
        start = h[1]
    spans.append((start, a1))
    for lo, hi in spans:
        if hi - lo < 0.05:
            continue
        near, far = sorted((at, at + sign * 0.022))
        if axis == "x":
            r.box("skirt", (near, y0, lo), (far, y0 + 0.11, hi), "stripe", 0.004, weight=0.5)
        else:
            r.box("skirt", (lo, y0, near), (hi, y0 + 0.11, far), "stripe", 0.004, weight=0.5)


def along(axis, at, u, y):
    """A point on a wall: `at` across it, `u` along it."""
    return (at, y, u) if axis == "x" else (u, y, at)


def bar(r, axis, at0, at1, u0, u1, y0, y1, mat, bevel=0.004, weight=0.6):
    a, b = sorted((at0, at1))
    lo, hi = along(axis, a, u0, y0), along(axis, b, u1, y1)
    return r.box("bar", lo, hi, mat, bevel, weight)


def doorway(r, axis, centre, thick, u0, u1, y0, y1, mat="steel"):
    """Lines an opening through a wall `thick` metres deep."""
    a, b = centre - thick / 2 - 0.018, centre + thick / 2 + 0.018
    bar(r, axis, a, b, u0 - 0.07, u0, y0, y1, mat, 0.005)
    bar(r, axis, a, b, u1, u1 + 0.07, y0, y1, mat, 0.005)
    bar(r, axis, a, b, u0 - 0.07, u1 + 0.07, y1, y1 + 0.07, mat, 0.005)


def window(r, axis, at, sign, u, y, w=1.3, h=0.95, deep=0.24, blind=0.5, frame="steel"):
    """A recessed window seen from the room; returns the hole to leave in the
    wall. `sign` points into the room. The game hangs the glass itself."""
    u0, u1, y0, y1 = u - w / 2, u + w / 2, y - h / 2, y + h / 2
    back = at - sign * deep
    for a, b, c, d in ((u0 - 0.03, u0, y0, y1), (u1, u1 + 0.03, y0, y1), (u0 - 0.03, u1 + 0.03, y1, y1 + 0.03)):
        bar(r, axis, back, at + sign * 0.004, a, b, c, d, "ceiling", 0)
    bar(r, axis, back, at + sign * 0.055, u0 - 0.07, u1 + 0.07, y0 - 0.035, y0 + 0.007, "pale", 0.006)  # over the wall's edge, not level with it
    near = back + sign * 0.05
    for a, b, c, d in ((u0, u0 + 0.05, y0, y1), (u1 - 0.05, u1, y0, y1), (u0, u1, y0, y0 + 0.05), (u0, u1, y1 - 0.05, y1), (u - 0.022, u + 0.022, y0, y1), (u0, u1, y + h * 0.16, y + h * 0.16 + 0.03)):
        bar(r, axis, back, near, a, b, c, d, frame, 0.004)
    if blind > 0:
        place = at - sign * 0.09
        bar(r, axis, place - 0.02, place + 0.02, u0 + 0.01, u1 - 0.01, y1 - 0.04, y1, "blind", 0.004)
        n = int(blind * h / 0.045)
        for i in range(n):
            v = y1 - 0.06 - i * 0.045
            o = r.box("slat", *(along(axis, place - 0.0205, u0 + 0.015, v), along(axis, place + 0.0205, u1 - 0.015, v + 0.0022)), "blind", 0, weight=0.3)
            tip(o, axis, place, v, 0.62 * sign)
        for q in (u0 + 0.2, u1 - 0.2):
            bar(r, axis, place - 0.002, place + 0.002, q, q + 0.004, y1 - 0.06 - n * 0.045, y1, "blind", 0, 0.2)
        bar(r, axis, place - 0.012, place + 0.012, u0 + 0.012, u1 - 0.012, y1 - 0.075 - n * 0.045, y1 - 0.06 - n * 0.045, "blind", 0.003)
    return (u0, u1, y0, y1)


def tip(ob, axis, at, y, angle):
    """Tilts a slat about its own length."""
    from mathutils import Matrix
    from roomkit import P

    c = P(*along(axis, at, 0, y))
    line = "X" if axis == "z" else "Y"
    keep = Matrix.Translation(c) @ Matrix.Rotation(angle, 4, line) @ Matrix.Translation(-c)
    ob.data.transform(keep)


def radiator(r, axis, at, sign, u0, u1, y, tall=0.6):
    """A cast radiator against a wall, with its valve and pipe."""
    n = int((u1 - u0) / 0.075)
    for i in range(n):
        u = u0 + i * 0.075
        bar(r, axis, at + sign * 0.06, at + sign * 0.19, u, u + 0.056, y, y + tall, "cream", 0.018, 0.5)
    for v in (y + 0.05, y + tall - 0.09):
        bar(r, axis, at + sign * 0.1, at + sign * 0.15, u0, u0 + n * 0.075, v, v + 0.045, "cream", 0.012, 0.4)
    end = u0 + n * 0.075
    r.tube("feed", [along(axis, at + sign * 0.125, end, y + 0.07), along(axis, at + sign * 0.125, end + 0.12, y + 0.07), along(axis, at + sign * 0.125, end + 0.12, 0.0 + y - 0.12)], 0.013, "cream", smooth_path=False)
    bar(r, axis, at + sign * 0.105, at + sign * 0.145, end + 0.03, end + 0.075, y + 0.05, y + 0.13, "brass", 0.008, 0.6)


def run(r, points, radius, mat, collars=(), sides=10, weight=0.5):
    """A pipe with square bends, a fitting at each bend and couplings."""
    r.tube("pipe", points, radius, mat, weight, sides, smooth_path=False)
    k = radius * 1.28
    for p in points[1:-1]:
        r.box("elbow", tuple(v - k for v in p), tuple(v + k for v in p), mat, k * 0.55, weight * 0.8)
    for a, b in zip(points, points[1:]):
        length = math.dist(a, b)
        d = [(q - p) / length for p, q in zip(a, b)]
        for i in range(1, int(length / 2.2) + 1):
            c = [p + v * i * 2.2 for p, v in zip(a, d)]
            half = [radius * 1.3 if abs(v) < 0.5 else 0.035 for v in d]
            r.box("coupling", tuple(q - h for q, h in zip(c, half)), tuple(q + h for q, h in zip(c, half)), mat, radius * 0.5, weight * 0.6)


def hangers(r, points, top, mat="iron"):
    """Rods from the ceiling carrying whatever passes through the points."""
    for x, y, z in points:
        r.box("rod", (x - 0.006, y, z - 0.006), (x + 0.006, top, z + 0.006), mat, 0, 0.2)


def tray(r, a, b, y, top, width=0.3, cables=6, seed=1):
    """Ladder tray with a bundle of cables, hung from the ceiling."""
    import random

    rnd = random.Random(seed)
    (x0, z0), (x1, z1) = a, b
    axis = "x" if abs(x1 - x0) > abs(z1 - z0) else "z"
    lo, hi = (min(x0, x1), max(x0, x1)) if axis == "x" else (min(z0, z1), max(z0, z1))
    c = z0 if axis == "x" else x0
    at = lambda u, v, h: (u, h, c + v) if axis == "x" else (c + v, h, u)
    for v in (-width / 2, width / 2):
        r.box("rail", at(lo, v - 0.008, y), at(hi, v + 0.008, y + 0.055), "iron", 0, 0.35)
    for i in range(int((hi - lo) / 0.3)):
        u = lo + 0.15 + i * 0.3
        r.box("rung", at(u - 0.012, -width / 2, y), at(u + 0.012, width / 2, y + 0.012), "iron", 0, 0.25)
    for i in range(cables):
        v0 = (i + 0.5) / cables * (width - 0.06) - width / 2 + 0.03
        n = max(3, int((hi - lo) / 0.9))
        rad = rnd.choice((0.009, 0.012, 0.016))
        pts = [at(lo + (hi - lo) * j / n, v0 + rnd.uniform(-0.025, 0.025), y + 0.014 + rad + rnd.uniform(0, 0.014)) for j in range(n + 1)]
        r.tube("cable", pts, rad, rnd.choice(("cable", "cable", "cablegrey", "pipegreen")), 0.3, 6)
    n = max(2, int((hi - lo) / 1.8))
    hangers(r, [at(lo + (hi - lo) * (j + 0.5) / n, s * (width / 2 + 0.014), y - 0.01) for j in range(n) for s in (-1, 1)], top)


def duct(r, a, b, y0, y1, width, mat="galvanised", grilles=()):
    """Sheet metal duct with flanges every metre and a half."""
    (x0, z0), (x1, z1) = a, b
    axis = "x" if abs(x1 - x0) > abs(z1 - z0) else "z"
    lo, hi = (min(x0, x1), max(x0, x1)) if axis == "x" else (min(z0, z1), max(z0, z1))
    c = z0 if axis == "x" else x0
    at = lambda u, v, h: (u, h, c + v) if axis == "x" else (c + v, h, u)
    r.box("duct", at(lo, -width / 2, y0), at(hi, width / 2, y1), mat, 0.006)
    u = lo
    while u <= hi:
        r.box("flange", at(u - 0.014, -width / 2 - 0.028, y0 - 0.028), at(u + 0.014, width / 2 + 0.028, y1 + 0.028), mat, 0.004)
        u += 1.45
    for g in grilles:
        r.box("grille", at(g - 0.24, -width / 2 + 0.05, y0 - 0.014), at(g + 0.24, width / 2 - 0.05, y0 - 0.001), "darkiron", 0.004, 0.6)
        for i in range(7):
            v = -width / 2 + 0.08 + i * (width - 0.16) / 6
            r.box("louvre", at(g - 0.21, v - 0.012, y0 - 0.026), at(g + 0.21, v + 0.012, y0 - 0.012), "iron", 0, 0.4)


def beam(r, axis, at, u0, u1, y0, y1, half=0.14, mat="ceiling"):
    r.box("beam", along(axis, at - half, u0, y0), along(axis, at + half, u1, y1), mat, 0.012)


def column(r, x, z, y0, y1, half=0.18, dado="dadoGreen", finish="plaster", high=1.25):
    r.box("column", (x - half, y0, z - half), (x + half, y0 + high, z + half), dado, 0.012)
    r.box("column", (x - half, y0 + high, z - half), (x + half, y0 + high + 0.045, z + half), "stripe", 0.0)
    r.box("column", (x - half, y0 + high + 0.045, z - half), (x + half, y1, z + half), finish, 0.012)
    r.solid("column", (x - half, y0, z - half), (x + half, y1, z + half))


def switch(r, axis, at, sign, u, y, floor=None):
    """Light switch with its conduit up the wall."""
    bar(r, axis, at, at + sign * 0.035, u - 0.045, u + 0.045, y - 0.06, y + 0.06, "cream", 0.008, 1)
    bar(r, axis, at + sign * 0.035, at + sign * 0.05, u - 0.01, u + 0.01, y - 0.02, y + 0.014, "black", 0.003, 1)
    r.tube("drop", [along(axis, at + sign * 0.014, u, y + 0.06), along(axis, at + sign * 0.014, u, floor or 2.84)], 0.009, "cream", 0.4, smooth_path=False)


def socket(r, axis, at, sign, u, y, up=2.84):
    bar(r, axis, at, at + sign * 0.04, u - 0.09, u + 0.09, y - 0.045, y + 0.045, "cream", 0.008, 1)
    for v in (-0.045, 0.045):
        bar(r, axis, at + sign * 0.04, at + sign * 0.043, u + v - 0.02, u + v + 0.02, y - 0.02, y + 0.02, "black", 0, 1)
    if up:
        r.tube("drop", [along(axis, at + sign * 0.014, u, y + 0.045), along(axis, at + sign * 0.014, u, up)], 0.009, "cream", 0.4, smooth_path=False)


def shelf(r, axis, at, sign, u0, u1, y, deep=0.28, mat="pale"):
    bar(r, axis, at, at + sign * deep, u0, u1, y - 0.025, y, mat, 0.004, 0.8)
    for u in (u0 + 0.12, u1 - 0.14):
        bar(r, axis, at, at + sign * 0.02, u, u + 0.02, y - 0.22, y - 0.025, "darkiron", 0, 0.4)
        bar(r, axis, at, at + sign * (deep - 0.05), u, u + 0.02, y - 0.045, y - 0.025, "darkiron", 0, 0.4)


def papers(r, floor, spots, kinds, seed=3, weight=1.1):
    """Loose sheets on the floor. Some lie alone; others slid off a pile
    together and fan out one way."""
    import random

    rnd = random.Random(seed)
    n = 0
    for i, (x, z) in enumerate(spots):
        yaw, way = rnd.uniform(0, 6.2), rnd.uniform(0, 6.2)
        for k in range(rnd.choice((1, 1, 2, 3, 5))):
            slid = k * rnd.uniform(0.05, 0.13)
            at = (x + slid * math.sin(way), floor + 0.004 + (n % 14) * 0.0006, z + slid * math.cos(way))
            r.sheet(f"loose-{i}", at, (0.21, 0.297), kinds[(i + (k > 2)) % len(kinds)], yaw=yaw + k * rnd.uniform(-0.25, 0.4), curl=rnd.choice((0, 0.008, 0.02)), weight=weight)
            n += 1


def strip_lights(r, spots, power=30, colour=(0.86, 1, 0.92), drop=0.13):
    """Light from the fluorescent fittings that the game hangs."""
    for x, y, z, yaw in spots:
        r.strips.append([x, y, z, round(yaw, 4), 1])
        o = r.light("mains", "AREA", (x, y - drop, z), power, colour, 1.2, 0.1, aim=(x, y - 2, z))
        o.rotation_euler = (0, 0, -yaw)
        # Bare tubes also throw light sideways and up onto the ceiling.
        up = r.light("mains", "AREA", (x, y - drop - 0.5, z), power * 0.2, colour, 1.7, 1.3, aim=(x, y + 2, z))
        up.rotation_euler = (math.pi, 0, -yaw)


def bulkhead(r, x, y, z, yaw, power=5, colour=(1, 0.66, 0.34), layer="battery"):
    """Light from a battery lamp on a wall, facing `yaw`."""
    r.bulkheads.append([round(v, 3) for v in (x, y, z, yaw)] + [1 if colour[1] < 0.3 else 0])
    d = 0.16
    r.light(layer, "POINT", (x + math.sin(yaw) * d, y, z + math.cos(yaw) * d), power, colour, 0.06)


def moon(r, layer, x, y, z, yaw, w=1.2, h=0.9, power=6, colour=(0.45, 0.62, 1)):
    """Night glow through a window; `yaw` points into the room."""
    r.light(layer, "AREA", (x, y, z), power, colour, w, h, aim=(x + math.sin(yaw), y - 0.35, z + math.cos(yaw)))


def files(r, variant, at, yaw=0.0, width=0.5, high=0.31, deep=0.26, weight=1.1):
    """A run of box files; there are a dozen different ones to repeat."""
    v = variant % 12
    row, col = v % 4, v // 4
    u0, u1 = col / 3 + 0.01, col / 3 + 0.01 + width / 1.65
    t0, t1 = 1 - (row + 1) / 4 + 0.003, 1 - row / 4 - 0.02
    w, x0 = width / 2, at
    c, s = math.cos(yaw), math.sin(yaw)
    q = lambda a, b, d: (x0[0] + a * c + d * s, x0[1] + b, x0[2] - a * s + d * c)
    dark = (0.004, 1 - 0.004)
    front = [(q(-w, 0, 0), (u1, t0)), (q(w, 0, 0), (u0, t0)), (q(w, high, 0), (u0, t1)), (q(-w, high, 0), (u1, t1))]
    top = [(q(-w, high - 0.02, 0), dark), (q(w, high - 0.02, 0), dark), (q(w, high - 0.02, -deep), dark), (q(-w, high - 0.02, -deep), dark)]
    # Sides are bare cover: a scrap from the foot of the end file's spine.
    foot, low = t0 + 0.006, t0 + 0.016
    left = [(q(-w, 0, -deep), (u1 - 0.004, foot)), (q(-w, 0, 0), (u1 - 0.007, foot)), (q(-w, high, 0), (u1 - 0.007, low)), (q(-w, high, -deep), (u1 - 0.004, low))]
    right = [(q(w, 0, 0), (u0 + 0.004, foot)), (q(w, 0, -deep), (u0 + 0.007, foot)), (q(w, high, -deep), (u0 + 0.007, low)), (q(w, high, 0), (u0 + 0.004, low))]
    ob = r.mesh("files", [front, top, left, right], "spines", weight, kind=f"files{v}-{width}-{weight}")
    facing(ob, q(0, high / 2, -deep / 2))
    return ob


def facing(ob, inside):
    """Turns every face away from a point within the shape."""
    from roomkit import P

    c = P(*inside)
    me = ob.data
    for p in me.polygons:
        if p.normal.dot(p.center - c) < 0:
            p.flip()
    me.update()


def rack_shelves(r, x, z, yaw, seed, fill=0.8, levels=(0, 1, 2, 3, 4), floor=0.15, stores=False):
    """Steel shelving loaded with files, boxes and a few odd things."""
    import random

    rnd = random.Random(seed)
    r.model("prop_shelves", (x, floor, z), yaw, 0.1, weight=0.8)
    c, s = math.cos(yaw), math.sin(yaw)
    for level in levels:
        y = floor + 0.127 + level * 0.4825
        if level == 4 and rnd.random() < 0.5:
            continue
        for a in (-0.265, 0.265):
            px, pz = x + a * c + 0.12 * s, z - a * s + 0.12 * c
            k = rnd.random()
            if stores:
                name, scale, turn = rnd.choice((("prop_food_cans", 1.1, 0), ("prop_food_cans", 1.1, 0.2), ("prop_cardboard_box", 0.9, E), ("prop_jerrycan", 0.8, 0.5), ("prop_ammo_crate", 0.55, 0), ("prop_basket", 0.6, 0.3), ("prop_bean_can", 1.2, 0), ("blankets", 1, 0)))
                if name == "blankets":
                    for i in range(rnd.randrange(2, 5)):
                        r.box("blanket", (px - 0.2, y + i * 0.062, pz - 0.15), (px + 0.2, y + 0.06 + i * 0.062, pz + 0.15), rnd.choice(("blanket", "rag", "linen")), 0.024, 0.7, turn=yaw + rnd.uniform(-0.06, 0.06))
                elif k < 0.9:
                    r.model(name, (px, y, pz), yaw + turn + rnd.uniform(-0.1, 0.1), scale, weight=0.8)
            elif k < fill * 0.72:
                files(r, rnd.randrange(12), (px, y, pz), yaw)
            elif k < fill:
                r.model("prop_cardboard_box", (px - 0.08 * s, y, pz - 0.08 * c), yaw + E + rnd.uniform(-0.12, 0.12), 0.9, weight=0.7)
            elif k < fill + 0.08:
                r.model("prop_binder_closed", (px, y, pz), yaw + rnd.uniform(-0.5, 0.5), 1.2, weight=0.9)


def coat(r, x, y, z, yaw, colour="coat", seed=1, long=0.95):
    """A heavy parka on a hook: gathered at the collar, folds down the front."""
    import random

    rnd = random.Random(seed)
    c, s = math.cos(yaw), math.sin(yaw)
    folds = [(rnd.uniform(0, 6.3), rnd.randrange(3, 8), rnd.uniform(0.006, 0.02)) for _ in range(4)]
    n, rings = 28, 14
    def ring(t):
        w = 0.07 + 0.17 * min(1, t * 5) + 0.04 * t
        d = 0.05 + 0.05 * min(1, t * 4) + 0.03 * t
        out = []
        for i in range(n):
            a = 2 * math.pi * i / n
            k = 1 + sum(m * f(a, p, q, t) for p, q, m in folds for f in (lambda a, p, q, t: 6 * math.sin(q * a + p + 2 * t) * min(1, t * 2),))
            lx, lz = w * k * math.cos(a), 0.09 + d * k * math.sin(a)
            out.append((x + lx * c + lz * s, y - t * long - 0.02 * math.sin(3 * a + seed) * t, z - lx * s + lz * c))
        return out
    rows = [ring(i / rings) for i in range(rings + 1)]
    faces = []
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append([(a[i], None), (b[i], None), (b[j], None), (a[j], None)])
    ob = r.mesh("coat", faces, colour, 0.8, smooth=True)
    r._tidy(ob.data)
    r._unwrap(ob)
    facing(ob, (x + 0.09 * s, y - long / 2, z + 0.09 * c))
    for side in (-1, 1):
        q = lambda a, b, d: (x + a * side * c + d * s, y + b, z - a * side * s + d * c)
        r.tube("sleeve", [q(0.17, -0.1, 0.1), q(0.27, -0.3, 0.12), q(0.285, -0.55, 0.15), q(0.26, -0.74, 0.17)], 0.062, colour, 0.6, 12)
        r.tube("cuff", [q(0.262, -0.73, 0.168), q(0.258, -0.78, 0.172)], 0.057, "black", 0.4, 10)
    r.tube("hood", [(x - 0.1 * c + 0.1 * s, y - 0.07, z + 0.1 * s + 0.1 * c), (x + 0.13 * s, y - 0.14, z + 0.13 * c), (x + 0.1 * c + 0.1 * s, y - 0.07, z - 0.1 * s + 0.1 * c)], 0.05, "rag", 0.6, 10)


def flight(r, x0, y0, z, width, count=10, rise=0.3, going=0.4, rail=0):
    """Steel stairs climbing towards +X, matching stairsAlongX."""
    lo, hi = z - width / 2, z + width / 2
    for i in range(count):
        x, y = x0 + i * going, y0 + (i + 1) * rise
        r.box("tread", (x - 0.03, y - 0.035, lo + 0.03), (x + going, y, hi - 0.03), "treadPlate", 0.004)
        r.box("nose", (x - 0.034, y - 0.04, lo + 0.03), (x + 0.01, y + 0.002, hi - 0.03), "yellow", 0.003, 0.4)
        r.box("riser", (x + going - 0.012, y, lo + 0.03), (x + going - 0.004, y + rise - 0.035, hi - 0.03), "darkiron", 0, 0.4)
    top, run_ = y0 + count * rise, count * going
    for e in (lo, hi - 0.03):
        ends = [(x0 - 0.05, y0 - 0.02), (x0 + 0.22, y0 - 0.02), (x0 + run_, top - 0.32), (x0 + run_, top), (x0 - 0.05, y0 + rise * 0.8)]
        a = [((x, y, e), None) for x, y in ends]
        b = [((x, y, e + 0.03), None) for x, y in ends]
        faces = [a, b[::-1]] + [[a[i], b[i], b[(i + 1) % 5], a[(i + 1) % 5]] for i in range(5)]
        ob = r.mesh("stringer", faces, "darkiron", 0.6)
        facing(ob, (x0 + run_ / 2, y0 + (top - y0) / 2, e + 0.015))
        r._unwrap(ob)
    for e in ({0: (), 1: (hi - 0.02,), -1: (lo + 0.02,), 2: (lo + 0.02, hi - 0.02)}[rail]):
        for h, rad in ((0.95, 0.021), (0.5, 0.012)):
            r.tube("rail", [(x0 - 0.02, y0 + rise + h, e), (x0 + run_ - going, top + h, e)], rad, "yellow" if h > 0.9 else "iron", 0.6, 10, smooth_path=False)
        for i in range(0, count, 3):
            x, y = x0 + i * going + 0.05, y0 + (i + 1) * rise
            r.tube("post", [(x, y - 0.1, e), (x, y + 0.95 + 0.04, e)], 0.016, "iron", 0.5, 8, smooth_path=False)


def guard(r, points, floor):
    """Rail round a stairhead."""
    for h, rad, m in ((1.0, 0.021, "yellow"), (0.55, 0.012, "iron")):
        r.tube("rail", [(x, floor + h, z) for x, z in points], rad, m, 0.6, 10, smooth_path=False)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        n = max(1, round(math.hypot(x1 - x0, z1 - z0) / 1.1))
        for i in range(n + 1):
            x, z = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n
            r.tube("post", [(x, floor, z), (x, floor + 1.0, z)], 0.017, "iron", 0.5, 8, smooth_path=False)
