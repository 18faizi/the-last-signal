"""Furniture, storage, lighting, yard equipment, vehicle and figure."""
from kit import *
from power import plate, dial, enclosure, conduits, LAMP


def locker(name, w, h, d, doors, paint, title, open_front=False):
    a = Asset(name)
    if open_front:
        t = 0.03
        a.box((w, h, t), (0, 0, -d / 2 + t / 2), paint)
        for s in (-1, 1):
            a.box((t, h, d), (s * (w / 2 - t / 2), 0, 0), paint)
            a.box((0.02, h - 0.06, w * 0.46), (s * (w / 2 + 0.02), 0, d / 2 + w * 0.22), paint, rot=(0, s * 0.18, 0), bevel=0.006)
        a.box((w, t, d), (0, h / 2 - t / 2, 0), paint)
        a.box((w, 0.08, d), (0, -h / 2 + 0.04, 0), "steel_dark")
        a.cyl(0.013, w - 0.05, (0, h / 2 - 0.22, 0), "chrome", "x")
        for k, x in enumerate((-0.32, 0.30)):  # hanging coveralls
            x *= w
            a.torus(0.02, 0.003, (x, h / 2 - 0.20, 0), "bare_steel", axis="x", seg=16)
            bm = bmesh.new()
            rows = []
            for r in range(14):
                f = r / 13
                ww, dd = 0.10 + 0.13 * min(1, f * 4) + 0.03 * math.sin(f * 9 + k), 0.05 + 0.03 * f
                rows.append([bm.verts.new((x + dd * math.cos(q) * (1 + 0.15 * math.sin(5 * q + f * 4)), h / 2 - 0.26 - f * 1.35, ww * math.sin(q) * (1 + 0.08 * math.sin(9 * q)))) for q in (2 * math.pi * j / 24 for j in range(24))])
            for u, v in zip(rows, rows[1:]):
                for j in range(24):
                    bm.faces.new((u[j], u[(j + 1) % 24], v[(j + 1) % 24], v[j]))
            a.add(bm, "canvas")
        a.finish(1024)
        return
    a.box((w, h - 0.08, d - 0.03), (0, 0.04, -0.015), paint, bevel=0.005)
    a.box((w - 0.02, 0.08, d - 0.06), (0, -h / 2 + 0.04, -0.015), "steel_dark")
    dw = w / doors
    for i in range(doors):
        x = -w / 2 + dw * (i + 0.5)
        a.box((dw - 0.012, h - 0.12, 0.022), (x, 0.03, d / 2 - 0.014), paint, bevel=0.005, seg=3)
        for s in (0.38, -0.40):
            for k in range(5):
                a.box((dw * 0.55, 0.006, 0.006), (x, h * s + k * 0.026, d / 2 - 0.002), "rubber", bevel=0)
                a.box((dw * 0.57, 0.012, 0.007), (x, h * s + k * 0.026 + 0.009, d / 2), paint, rot=(0.5, 0, 0), bevel=0.002)
        a.box((0.03, 0.11, 0.014), (x - dw * 0.34, 0.05, d / 2 + 0.002), "chrome", bevel=0.005)
        a.box((0.016, 0.06, 0.02), (x - dw * 0.34, 0.055, d / 2 + 0.012), "chrome", bevel=0.005)
        plate(a, [title if doors == 1 else f"{title} {i + 1}"], (dw * 0.5, 0.045), (x, h * 0.30, d / 2 - 0.0025))
    a.finish(512 if doors == 1 else 1024)


def filing(name, w, h, d, drawers):
    a = Asset(name)
    a.box((w, h, d - 0.03), (0, 0, -0.015), "steel_grey", bevel=0.006)
    dh = (h - 0.06) / drawers
    for i in range(drawers):
        y = h / 2 - 0.03 - dh * (i + 0.5)
        a.box((w - 0.05, dh - 0.016, 0.025), (0, y, d / 2 - 0.016), "steel_grey", bevel=0.006, seg=3)
        a.box((0.14, 0.018, 0.028), (0, y - 0.02, d / 2 + 0.008), "chrome", bevel=0.006)
        plate(a, [("PERSONNEL", "LOGS 1984-89", "SIGNALS", "CLOSED")[i % 4]], (0.11, 0.032), (0, y + 0.045, d / 2 - 0.0025), bg="#d3cdb9", fg="#222222")
    a.cyl(0.012, 0.012, (w * 0.38, h / 2 - 0.045, d / 2), "chrome", "z")
    a.finish(1024)


def safe():
    """Wall safe 0.5 x 0.6 x 0.2."""
    a = Asset("wall_safe")
    a.box((0.56, 0.66, 0.05), (0, 0, -0.06), "steel_dark", bevel=0.008)
    a.box((0.46, 0.56, 0.08), (0, 0, 0.0), "paint_green", bevel=0.012, seg=3)
    a.box((0.36, 0.46, 0.01), (0, 0, 0.043), "paint_green", bevel=0.004)
    for y in (-0.18, 0.18):
        a.cyl(0.02, 0.10, (0.245, y, 0.03), "bare_steel")
    a.lathe([(0.055, 0), (0.055, 0.012), (0.04, 0.02), (0.03, 0.05), (0.026, 0.055), (0, 0.055)], (-0.04, 0.07, 0.048), "chrome", 40, "z")
    for k in range(40):
        t = k * math.pi / 20
        a.box((0.006, 0.0012, 0.001), (-0.04 + 0.05 * math.cos(t), 0.07 + 0.05 * math.sin(t), 0.0605), "rubber", rot=(0, 0, t), bevel=0)
    a.cyl(0.016, 0.06, (-0.04, -0.10, 0.07), "chrome", "z")
    for k in range(3):
        t = k * 2 * math.pi / 3 + math.pi / 2
        a.tube([(-0.04, -0.10, 0.09), (-0.04 + 0.085 * math.cos(t), -0.10 + 0.085 * math.sin(t), 0.09)], 0.009, "chrome")
    a.finish(512)


def gate_control():
    a = Asset("gate_control")
    enclosure(a, 0.40, 0.50, 0.16, "paint_cream")
    plate(a, ["PERIMETER GATE"], (0.28, 0.045), (0, 0.18, 0.081), bg="#7d1b12")
    for i, (n, m) in enumerate((("OPEN", "paint_green"), ("CLOSE", "paint_red"))):
        x = -0.08 + i * 0.16
        a.lathe([(0.036, 0), (0.036, 0.014), (0.028, 0.018), (0.028, 0.004)], (x, 0.03, 0.08), "chrome", 32, "z")
        a.cyl(0.026, 0.024, (x, 0.03, 0.09), m, "z", sides=32)
        plate(a, [n], (0.075, 0.024), (x, 0.09, 0.081))
    a.cyl(0.02, 0.012, (0, -0.10, 0.085), "chrome", "z")
    a.box((0.004, 0.02, 0.004), (0, -0.10, 0.092), "rubber", bevel=0)
    conduits(a, (-0.1, 0.1), 0.25, 1.4, -0.03)
    a.finish(512)


def console_desk(name, w, h, d, drawers=True, skirt=False):
    """Steel desk with a linoleum top. Centre origin, front +Z (chair side)."""
    a = Asset(name)
    top = surface("lino", srgb("3a4a42"), rough=0.55, wear=0.35, rust=0.0, under=srgb("6a5a44"))
    a.box((w, 0.035, d), (0, h / 2 - 0.0175, 0), top, bevel=0.006)
    a.box((w + 0.006, 0.028, d + 0.006), (0, h / 2 - 0.024, 0), "bare_steel", bevel=0.004)
    n = 3 if w > 2.6 else 2
    pw = 0.48
    for i in range(n):
        x = (-1 + 2 * i / (n - 1)) * (w / 2 - pw / 2 - 0.02)
        a.box((pw, h - 0.14, d - 0.08), (x, 0.03, 0), "steel_grey", bevel=0.006)
        for s in (-1, 1):
            for q in (-1, 1):
                a.box((0.05, 0.10, 0.05), (x + s * (pw / 2 - 0.03), -h / 2 + 0.05, q * (d / 2 - 0.08)), "steel_dark")
        dh = (h - 0.18) / 3
        for k in range(3):
            y = h / 2 - 0.07 - dh * (k + 0.5)
            for side in ((1,) if not skirt else (1, -1)):
                a.box((pw - 0.04, dh - 0.014, 0.022), (x, y, side * (d / 2 - 0.036)), "steel_grey", bevel=0.005, seg=3)
                a.box((0.13, 0.016, 0.024), (x, y + 0.02, side * (d / 2 - 0.018)), "chrome", bevel=0.005)
    a.box((w - 0.1, h * 0.55, 0.018), (0, h * 0.14, -d / 2 + 0.05), "steel_grey", bevel=0.004)
    a.finish(1024)


def telephone():
    """Rotary set. `handset` lifts off; `cord` is a straight coil of 0.25 m
    along +Y, which the game stretches between the two; `wheel` turns."""
    a = Asset("telephone")
    m = "bakelite"
    # The body: rounded sections stacked from the foot up to the cradle.
    bm, rows, n = bmesh.new(), [], 56
    for y, w, d, z in (
        (0.004, 0.109, 0.101, 0), (0.008, 0.113, 0.105, 0), (0.017, 0.114, 0.106, 0), (0.022, 0.111, 0.103, 0), (0.026, 0.105, 0.097, 0),
        (0.04, 0.098, 0.087, -0.003), (0.06, 0.087, 0.071, -0.010), (0.08, 0.077, 0.054, -0.017), (0.097, 0.070, 0.040, -0.024),
        (0.108, 0.066, 0.031, -0.029), (0.114, 0.061, 0.026, -0.031), (0.116, 0.052, 0.020, -0.031),
    ):
        row = []
        for k in range(n):
            c, q = math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)
            fold = (abs(c) ** 4.5 + abs(q) ** 4.5) ** (-1 / 4.5)
            row.append(bm.verts.new((w * c * fold, y, z + d * q * fold)))
        rows.append(row)
    for low, high in zip(rows, rows[1:]):
        for k in range(n):
            bm.faces.new((low[k], low[(k + 1) % n], high[(k + 1) % n], high[k]))
    bm.faces.new(rows[-1])
    bm.faces.new(rows[0])
    a.add(bm, m)
    for x in (-0.085, 0.085):
        for z in (-0.075, 0.075):
            a.cyl(0.009, 0.006, (x, 0.003, z), "rubber", sides=14)
    # The dial lies on the sloping front.
    lean = math.radians(-46)
    rot, up, out = (lean, 0, 0), Vector((0, math.cos(lean), math.sin(lean))), Vector((0, -math.sin(lean), math.cos(lean)))
    on = lambda u, v, w: tuple(Vector((0, 0.0645, 0.0585)) + Vector((u, 0, 0)) + up * v + out * w)
    a.cyl(0.0535, 0.012, on(0, 0, 0.001), m, rot=rot, sides=56, bevel=0.002)
    a.cyl(0.0505, 0.004, on(0, 0, 0.008), "chrome", rot=rot, sides=56, bevel=0.001)
    face = Image.new("RGB", (768, 768), "#0c0b0a")
    pen = ImageDraw.Draw(face)
    pen.ellipse((8, 8, 760, 760), fill="#d8d0ba")
    angles = [math.radians(62 + k * 28.5) for k in range(10)]
    for k, q in enumerate(angles):
        at = (384 + 384 * 0.755 * math.cos(q), 384 - 384 * 0.755 * math.sin(q))
        pen.text(at, str((k + 1) % 10), "#16140f", ImageFont.truetype(FONT, 74), anchor="mm")
    a.decal(face, (0.094, 0.094), on(0, 0, 0.0104), rot, name="numbers", round=True, wear=0.1, rust=0.1, rough=0.35)
    # The finger stop reaches in from the rim.
    q = math.radians(-24)
    spoke = lambda r, w: on(r * math.cos(q), r * math.sin(q), w)
    a.tube([spoke(0.052, 0.008), spoke(0.050, 0.0175), spoke(0.032, 0.0165)], 0.0016, "chrome", sides=10, bend=0.004)
    # Rest for the handset.
    for s in (-1, 1):
        for z in (-0.056, -0.006):
            a.box((0.017, 0.03, 0.009), (s * 0.05, 0.125, z), m, bevel=0.004, seg=3)
        a.cyl(0.0045, 0.012, (s * 0.024, 0.12, -0.031), "chrome", sides=16)
    a.at("wheel", on(0, 0, 0.0135))
    bm = bmesh.new()
    def ring(x, y, r, k):
        vs = [bm.verts.new((x + r * math.cos(2 * math.pi * i / k), y + r * math.sin(2 * math.pi * i / k), 0)) for i in range(k)]
        return [bm.edges.new((vs[i], vs[(i + 1) % k])) for i in range(k)]
    edges = ring(0, 0, 0.0475, 64)
    for q in angles:
        edges += ring(0.0355 * math.cos(q), 0.0355 * math.sin(q), 0.0072, 18)
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    for f in [f for f in bm.faces if any((f.calc_center_median() - Vector((0.0355 * math.cos(q), 0.0355 * math.sin(q), 0))).length < 0.0066 for q in angles)]:
        bm.faces.remove(f)
    got = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, 0, 0.0022), verts=[v for v in got["geom"] if isinstance(v, bmesh.types.BMVert)])
    a.add(bm, "chrome", on(0, 0, 0.0128), rot)
    a.cyl(0.0205, 0.003, on(0, 0, 0.0158), "chrome", rot=rot, sides=40, bevel=0.001)
    card = Image.new("RGB", (256, 256), "#d8d0ba")
    pen = ImageDraw.Draw(card)
    pen.text((128, 92), "ECHO", "#16140f", ImageFont.truetype(FONT, 52), anchor="mm")
    pen.text((128, 158), "3", "#7a1c14", ImageFont.truetype(FONT, 76), anchor="mm")
    a.decal(card, (0.031, 0.031), on(0, 0, 0.0176), rot, name="card", round=True, wear=0.1, rust=0.1)
    # The handset, resting along X.
    a.at("handset", (0, 0.158, -0.031))
    a.tube([(-0.098, 0.150, -0.031), (-0.064, 0.168, -0.031), (0.064, 0.168, -0.031), (0.098, 0.150, -0.031)], 0.0118, m, sides=20, bend=0.045)
    for s, deep in ((-1, 0.004), (1, 0)):
        a.lathe([(0, 0.004), (0.020, 0.003), (0.0225, 0), (0.0285, 0), (0.0305, 0.003), (0.031, 0.012 + deep), (0.029, 0.018 + deep), (0.022, 0.028), (0.013, 0.038), (0, 0.041)], (s * 0.098, 0.117 - deep, -0.031), m, 40)
        for r, k in ((0, 1), (0.007, 6), (0.014, 12)):
            for i in range(k):
                q = 2 * math.pi * i / k
                a.cyl(0.0016, 0.001, (s * 0.098 + r * math.cos(q), 0.1205 - deep, -0.031 + r * math.sin(q)), "rubber", sides=8, bevel=0)
    a.at("cord", (0, 0, 0))
    q = lambda i: i * math.pi / 2
    a.tube([(0.0078 * math.cos(q(i)), 0.25 * i / 112, 0.0078 * math.sin(q(i))) for i in range(113)], 0.002, "rubber", sides=4, bend=0.0052)
    a.finish(1024)


def light_strip():
    """Ceiling fluorescent, 1.25 m along X, hangs from y=0."""
    a = Asset("light_strip")
    a.box((1.26, 0.05, 0.12), (0, -0.03, 0), "paint_cream", bevel=0.008)
    for s in (-1, 1):
        a.box((1.24, 0.004, 0.085), (0, -0.062, s * 0.085), "paint_cream", rot=(s * 0.5, 0, 0), bevel=0.001)
        a.box((0.022, 0.05, 0.10), (s * 0.60, -0.075, 0), "ceramic", bevel=0.004)
    a.at("tube", (0, -0.085, 0))
    for z in (-0.028, 0.028):
        a.cyl(0.0125, 1.17, (0, -0.085, z), plain("tube", (0.92, 0.96, 1.0), emit=1.0, rough=0.3), "x", sides=16, bevel=0)
    a.finish(512)


def bulkhead():
    """Caged bulkhead lamp facing +Z, back at z=0."""
    a = Asset("bulkhead_lamp")
    a.lathe([(0, 0), (0.105, 0), (0.105, 0.03), (0.092, 0.05), (0.08, 0.05)], (0, 0, 0), "cast_iron", 36, "z")
    for k in range(6):
        t = k * math.pi / 6
        c, s = math.cos(t), math.sin(t)
        a.tube([(0.092 * c, 0.092 * s, 0.045), (0.085 * c, 0.085 * s, 0.11), (0.0, 0.0, 0.135), (-0.085 * c, -0.085 * s, 0.11), (-0.092 * c, -0.092 * s, 0.045)], 0.004, "bare_steel", sides=6, bend=0.04)
    a.torus(0.088, 0.004, (0, 0, 0.09), "bare_steel", ring=6)
    a.cyl(0.013, 1.0, (0, 0.6, 0.02), "galvanised")
    a.at("tube", (0, 0, 0.05))
    a.lathe([(0.076, 0), (0.074, 0.03), (0.05, 0.065), (0, 0.075)], (0, 0, 0.045), plain("tube", (1.0, 0.85, 0.62), emit=1.0, rough=0.3), 28, "z")
    a.finish(512)


def flood_mast():
    """5 m yard light on a tapered pole, twin heads towards +Z. Base y=0."""
    a = Asset("flood_mast")
    a.box((0.55, 0.30, 0.55), (0, 0.10, 0), "concrete", bevel=0.03)
    a.box((0.30, 0.025, 0.30), (0, 0.262, 0), "galvanised")
    a.bolts([(sx * 0.115, 0.285, sz * 0.115) for sx in (-1, 1) for sz in (-1, 1)], 0.014, axis="y", h=0.03)
    a.cyl(0.085, 4.7, (0, 2.62, 0), "galvanised", r2=0.05, sides=24)
    a.box((0.11, 0.30, 0.06), (0, 0.95, 0.075), "galvanised", bevel=0.008)
    a.cyl(0.03, 1.3, (0, 4.95, 0.0), "galvanised", "x")
    for s in (-1, 1):
        x = s * 0.48
        a.box((0.05, 0.16, 0.05), (x, 5.02, 0.03), "galvanised")
        a.box((0.44, 0.30, 0.13), (x, 5.12, 0.12), "steel_dark", rot=(0.55, 0, 0), bevel=0.02)
        for k in range(8):
            a.box((0.40, 0.006, 0.05), (x, 5.22 - k * 0.022, 0.022 - k * 0.013), "steel_dark", rot=(0.55, 0, 0), bevel=0)
        a.box((0.47, 0.025, 0.12), (x, 5.225, 0.27), "steel_dark", rot=(0.55, 0, 0), bevel=0.004)
    a.tube([(0.3, 4.93, 0.0), (0.2, 4.8, 0.06), (0.06, 4.5, 0.07), (0.075, 1.1, 0.09)], 0.011, "rubber", bend=0.12, sides=8)
    a.at("tube", (0, 5.1, 0.18))
    for s in (-1, 1):
        a.box((0.38, 0.24, 0.006), (s * 0.48, 5.086, 0.178), plain("tube", (1.0, 0.93, 0.80), emit=1.0, rough=0.2), rot=(0.55, 0, 0), bevel=0)
    a.finish(1024)


def hatch():
    """1.2 m tunnel hatch set in a concrete kerb, top at y=0.05."""
    a = Asset("tunnel_hatch")
    for s in (-1, 1):
        a.box((0.16, 0.16, 1.50), (s * 0.67, 0.0, 0), "concrete", bevel=0.012)
        a.box((1.50, 0.16, 0.16), (0, 0.0, s * 0.67), "concrete", bevel=0.012)
    a.box((1.18, 0.05, 1.18), (0, 0.03, 0), "paint_yellow", bevel=0.008)
    for i in range(9):
        for j in range(9):
            a.box((0.055, 0.006, 0.014), (-0.48 + i * 0.12, 0.057, -0.48 + j * 0.12), "paint_yellow", rot=(0, 0.78 if (i + j) % 2 else -0.78, 0), bevel=0.002, seg=1)
    a.torus(0.17, 0.014, (0, 0.095, 0.0), "bare_steel", axis="y", seg=40)
    for k in range(4):
        t = k * math.pi / 2 + 0.4
        a.box((0.16, 0.014, 0.02), (0.085 * math.cos(t), 0.09, 0.085 * math.sin(t)), "bare_steel", rot=(0, -t, 0))
    a.cyl(0.03, 0.06, (0, 0.075, 0), "bare_steel")
    for s in (-1, 1):
        a.cyl(0.025, 0.18, (s * 0.35, 0.065, -0.60), "bare_steel", "x")
    a.decal(label(["TUNNEL ACCESS", "CONFINED SPACE"], (512, 192), bg="#d3cdb9", fg="#8c1d12"), (0.46, 0.17), (0, 0.0565, 0.40), (-math.pi / 2, 0, 0), wear=0.6)
    a.finish(1024)


def barrier_arm():
    """Road barrier: post origin at base; the arm runs towards +X, 7 m."""
    a = Asset("barrier_arm")
    a.box((0.46, 1.05, 0.42), (0, 0.53, 0), "paint_yellow", bevel=0.02, seg=3)
    a.box((0.36, 0.5, 0.02), (0, 0.5, 0.215), "paint_yellow", bevel=0.008)
    a.box((0.50, 0.06, 0.46), (0, 1.07, 0), "steel_dark", bevel=0.01)
    a.cyl(0.06, 0.62, (0, 0.98, 0), "bare_steel", "z")
    a.at("arm", (0, 1.0, 0))
    n = 14
    for i in range(n):
        a.box((0.5, 0.12, 0.05), (0.35 + i * 0.5, 1.0, 0.28), "paint_red" if i % 2 else surface("arm_white", srgb("cfcac0"), rough=0.5, wear=0.6, rust=0.4), bevel=0.004)
    a.box((0.55, 0.34, 0.16), (-0.35, 1.0, 0.28), "cast_iron", bevel=0.02)
    a.decal(label(["STOP"], (256, 256), bg="#9c1f17", fg="#efe9da"), (0.42, 0.42), (3.6, 0.92, 0.31), wear=0.4)
    a.cyl(0.25, 0.01, (3.6, 0.92, 0.303), "paint_red", "z", sides=8)
    a.finish(1024)


def truck():
    """Snowbound 4x4 utility truck, front +X, 5.4 m, ground y=0."""
    a = Asset("truck")
    p = "paint_orange"
    dk = "steel_dark"
    glass = plain("glass", (0.02, 0.03, 0.035), rough=0.06, metal=0.0)
    for s in (-1, 1):
        a.box((5.1, 0.16, 0.10), (-0.05, 0.62, s * 0.42), dk, bevel=0.01)
    for wx in (1.62, -1.62):
        a.cyl(0.06, 1.8, (wx, 0.48, 0), dk, "z")
        for s in (-1, 1):
            z = s * 0.94
            a.lathe([(0.24, -0.13), (0.42, -0.14), (0.475, -0.11), (0.48, 0), (0.475, 0.11), (0.42, 0.14), (0.24, 0.13)], (wx, 0.48, z), "rubber", 40, "z")
            for k in range(26):
                t = k * 2 * math.pi / 26
                a.box((0.03, 0.055, 0.27), (wx + 0.478 * math.cos(t), 0.48 + 0.478 * math.sin(t), z), "rubber", rot=(0, 0, t + math.pi / 2 + (0.3 if k % 2 else -0.3)), bevel=0.004, seg=1)
            a.lathe([(0.25, 0.10), (0.24, 0.05), (0.13, 0.03), (0.11, 0.09), (0, 0.10)], (wx, 0.48, z) , "steel_grey", 32, "z") if s > 0 else a.lathe([(0.25, -0.10), (0.24, -0.05), (0.13, -0.03), (0.11, -0.09), (0, -0.10)], (wx, 0.48, z), "steel_grey", 32, "z")
            a.box((1.24, 0.05, 0.34), (wx, 1.02, s * 0.95), p, bevel=0.02, seg=3)
            for q in (-1, 1):
                a.box((0.05, 0.34, 0.34), (wx + q * 0.60, 0.88, s * 0.95), p, rot=(0, 0, q * 0.35), bevel=0.02)
    # Bonnet, grille, lamps, bumper.
    a.box((1.35, 0.55, 1.66), (1.80, 1.18, 0), p, bevel=0.07, seg=5)
    a.box((1.25, 0.05, 0.9), (1.78, 1.475, 0), p, bevel=0.02, seg=3)
    a.box((0.04, 0.42, 1.25), (2.475, 1.15, 0), dk, bevel=0.01)
    for k in range(11):
        a.box((0.03, 0.36, 0.035), (2.50, 1.15, -0.45 + k * 0.09), "bare_steel", bevel=0.006)
    for s in (-1, 1):
        a.lathe([(0.10, 0), (0.10, 0.03), (0.085, 0.04), (0.08, 0.01)], (2.47, 1.17, s * 0.68), "chrome", 32, "x")
        a.at("lamps")
        a.lathe([(0.082, 0.012), (0.06, 0.035), (0, 0.045)], (2.47, 1.17, s * 0.68), plain("headlamp", (0.75, 0.75, 0.68), rough=0.1), 28, "x")
        a.at("body")
    a.box((0.14, 0.22, 2.0), (2.62, 0.72, 0), dk, bevel=0.03, seg=3)
    a.cyl(0.10, 0.5, (2.56, 0.90, 0), "bare_steel", "z")
    a.tube([(2.68, 0.62, -0.65), (2.68, 1.42, -0.65), (2.68, 1.42, 0.65), (2.68, 0.62, 0.65)], 0.03, dk, bend=0.1)
    # Cab with real window openings.
    a.box((1.55, 0.78, 1.86), (0.38, 1.14, 0), p, bevel=0.04, seg=4)
    a.box((1.36, 0.07, 1.80), (0.28, 2.16, 0), p, bevel=0.03, seg=4)
    for s in (-1, 1):
        for x0, x1, r in ((1.13, 0.90, 0.05), (0.22, 0.22, 0.045), (-0.36, -0.36, 0.06)):
            a.tube([(x0, 1.50, s * 0.88), (x1, 2.14, s * 0.84)], r, p, sides=8)
        a.box((0.68, 0.54, 0.012), (0.60, 1.82, s * 0.865), glass, rot=(s * 0.05, 0, 0), bevel=0)
        a.box((0.52, 0.54, 0.012), (-0.08, 1.82, s * 0.865), glass, rot=(s * 0.05, 0, 0), bevel=0)
        a.box((0.012, 0.70, 0.012), (0.98, 1.16, s * 0.934), "rubber", bevel=0)
        a.box((0.012, 0.70, 0.012), (0.20, 1.16, s * 0.934), "rubber", bevel=0)
        a.box((0.14, 0.025, 0.03), (0.34, 1.36, s * 0.945), "chrome", bevel=0.008)
        a.tube([(1.02, 1.52, s * 0.92), (1.10, 1.58, s * 1.12), (1.10, 1.70, s * 1.14)], 0.01, dk)
        a.box((0.03, 0.26, 0.17), (1.09, 1.80, s * 1.15), dk, bevel=0.02)
        a.box((1.3, 0.04, 0.18), (0.36, 0.66, s * 0.98), "bare_steel", bevel=0.006)
    a.box((0.012, 0.66, 1.66), (1.02, 1.80, 0), glass, rot=(0, 0, 0.34), bevel=0)
    a.box((0.012, 0.46, 1.5), (-0.385, 1.84, 0), glass, bevel=0)
    for z in (-0.35, 0.30):
        a.tube([(1.15, 1.52, z), (1.04, 1.80, z + 0.28)], 0.008, "rubber")
    a.box((0.30, 0.10, 1.0), (0.25, 2.24, 0), dk, bevel=0.01)
    a.at("beacon", (0.25, 2.30, 0))
    a.lathe([(0.075, 0), (0.075, 0.10), (0.05, 0.14), (0, 0.145)], (0.25, 2.29, 0), plain("beacon", (0.75, 0.30, 0.02), rough=0.15), 24)
    a.at("body")
    # Load bed with stakes, tarpaulin, crates.
    a.box((2.10, 0.07, 1.96), (-1.60, 1.04, 0), "wood", bevel=0.008)
    for i in range(9):
        a.box((2.08, 0.012, 0.20), (-1.60, 1.08, -0.88 + i * 0.22), "wood", bevel=0.004)
    for s in (-1, 1):
        for y in (1.20, 1.40, 1.60):
            a.box((2.08, 0.13, 0.03), (-1.60, y, s * 0.96), "wood", bevel=0.005)
        for x in (-2.58, -1.95, -1.27, -0.62):
            a.box((0.05, 0.62, 0.06), (x, 1.36, s * 0.985), dk)
    for y in (1.20, 1.40, 1.60):
        a.box((0.03, 0.13, 1.88), (-2.62, y, 0), "wood", bevel=0.005)
    a.box((0.75, 0.55, 0.62), (-1.05, 1.36, -0.45), "wood", bevel=0.01)
    a.box((0.62, 0.62, 0.60), (-2.10, 1.39, -0.35), "steel_grey", bevel=0.012)
    a.lathe([(0, 0), (0.28, 0), (0.29, 0.02), (0.28, 0.30), (0.295, 0.32), (0.28, 0.60), (0.29, 0.80), (0.27, 0.82), (0, 0.82)], (-1.95, 1.08, 0.45), "paint_blue", 36)
    # Settled snow.
    for sz, pos in (((1.28, 0.12, 1.70), (0.28, 2.235, 0)), ((1.18, 0.10, 1.50), (1.80, 1.50, 0)), ((2.0, 0.12, 1.84), (-1.6, 1.10, 0)), ((0.74, 0.12, 0.60), (-1.05, 1.66, -0.45)), ((0.60, 0.11, 0.58), (-2.10, 1.73, -0.35))):
        a.box(sz, pos, "snow", bevel=0.055, seg=5)
    a.finish(2048, 78)


def figure():
    """The thing seen at the edge of the light: tall, wrapped, wrong. Base y=0."""
    a = Asset("figure")
    skin = surface("shroud", (0.012, 0.012, 0.014), rough=0.95, wear=0, rust=0, grime=0, bump=0.8)
    ball = bpy.data.metaballs.new("m")
    ball.resolution = 0.035
    ball.threshold = 0.6
    def b(x, y, z, r, sx=1.0, sy=1.0, sz=1.0):
        e = ball.elements.new(type="ELLIPSOID")
        e.co = (x, -z, y)
        e.radius = r
        e.size_x, e.size_y, e.size_z = sx, sz, sy
    b(0.01, 1.80, 0.03, 0.17, 0.62, 0.85, 0.72)
    b(0.0, 1.64, 0.02, 0.13, 0.5, 0.9, 0.5)
    for s in (-1, 1):
        b(s * 0.10, 1.50, 0, 0.20, 0.9, 0.55, 0.6)
        b(s * 0.21, 1.42, 0, 0.15, 0.6, 0.9, 0.6)
        for k in range(9):
            f = k / 8
            b(s * (0.25 + 0.035 * f), 1.36 - 0.86 * f, 0.02 + 0.05 * f, 0.105 - 0.035 * f, 0.55, 1.1, 0.55)
        for q in range(3):
            b(s * 0.288 + (q - 1) * 0.022, 0.42 - 0.03 * (q == 1), 0.075, 0.05, 0.28, 1.4, 0.28)
    for k in range(12):
        f = k / 11
        b(0.0, 1.45 - 1.35 * f, 0, 0.23 + 0.05 * f, 0.72 + 0.12 * f, 0.8, 0.50 + 0.12 * f)
    ob = bpy.data.objects.new("mb", ball)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    for v in bm.verts:  # hanging folds and a ragged hem; undo the axis change
        x, y, z = v.co.x, v.co.z, -v.co.y
        t = math.atan2(z, x)
        k = max(0.0, 1.35 - y) * 0.035
        if abs(x) < 0.24:
            r = 1 + k * math.sin(t * 9 + y * 2) + k * 0.6 * math.sin(t * 17)
            x, z = x * r, z * r
        if y < 0.1:
            y += 0.06 * math.sin(t * 7) + 0.04 * math.sin(t * 13)
        v.co = (x, y, z)
    a.add(bm, skin)
    a.finish(1024)


def railing():
    """1 m of roof guard rail along X, base y=-0.6, top 0.5; tiles by instancing."""
    a = Asset("railing")
    a.cyl(0.024, 1.12, (-0.5, -0.05, 0), "galvanised", sides=16)
    for y in (0.5, 0.0):
        a.cyl(0.022, 1.0, (0, y, 0), "galvanised", "x", sides=16, bevel=0)
    a.lathe([(0.032, -0.03), (0.032, 0.03)], (-0.5, 0.0, 0), "galvanised", 16)
    a.lathe([(0.033, -0.035), (0.033, 0.02), (0.0, 0.034)], (-0.5, 0.5, 0), "galvanised", 16)
    a.box((1.0, 0.14, 0.012), (0, -0.52, 0), "galvanised", bevel=0.002)
    a.cyl(0.055, 0.016, (-0.5, -0.592, 0), "galvanised", sides=16)
    a.finish(512)


def bunk():
    """Steel station bunk 2 x 0.9, long axis X, head at -X; base at y=0."""
    a = Asset("bunk")
    L, W, T = 1.98, 0.88, 0.40
    for x, top in ((-L / 2, 0.92), (L / 2, 0.70)):
        a.tube([(x, 0.02, -W / 2), (x, top, -W / 2), (x, top, W / 2), (x, 0.02, W / 2)], 0.019, "steel_grey", 12, bend=0.09)
        for k in range(1, 6):
            z = -W / 2 + W * k / 6
            a.cyl(0.008, top - T, (x, (top + T) / 2, z), "steel_grey", sides=10)
        for z in (-W / 2, W / 2):
            a.cyl(0.025, 0.03, (x, 0.015, z), "rubber")
    for z in (-W / 2, W / 2):
        a.box((L, 0.045, 0.028), (0, T, z), "steel_grey", bevel=0.004)
    for k in range(14):
        a.box((0.03, 0.006, W), (-L / 2 + 0.07 + k * (L - 0.14) / 13, T + 0.02, 0), "bare_steel", bevel=0)

    def pad(size, pos, m, soft, lumps, seed):
        """Cushion: a subdivided box, rounded and slightly uneven."""
        w, h, d = size
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=11, use_grid_fill=True)
        for v in bm.verts:
            x, y, z = v.co.x * 2, v.co.y * 2, v.co.z * 2
            r = 1 - soft * (abs(x) ** 6 + abs(z) ** 6)
            lump = lumps * (math.sin(x * 5.1 + seed) * math.sin(z * 4.3 + seed * 2) + 0.6 * math.sin(x * 13 + z * 9 + seed))
            v.co.x = x * w / 2 * (1 - 0.02 * abs(y) ** 4)
            v.co.y = y * h / 2 * max(0.15, r) + (lump if y > 0 else 0)
            v.co.z = z * d / 2 * (1 - 0.03 * abs(y) ** 4)
        a.add(bm, m, pos)

    pad((1.9, 0.13, 0.84), (0, T + 0.09, 0), "canvas", 0.12, 0.003, 1)
    pad((1.32, 0.17, 0.92), (0.30, T + 0.085, 0), "blanket", 0.10, 0.007, 3)
    pad((0.16, 0.176, 0.925), (-0.27, T + 0.087, 0), "linen", 0.10, 0.006, 3)
    pad((0.36, 0.13, 0.60), (-0.74, T + 0.20, 0.01), "linen", 0.42, 0.006, 5)
    a.finish(1024)


ASSETS = dict(
    bunk=bunk,
    locker_double=lambda: locker("locker_double", 0.8, 2.0, 0.6, 2, "paint_green", "TOOLS"),
    locker_single=lambda: locker("locker_single", 0.7, 2.0, 0.6, 1, "steel_grey", "GUARD"),
    wardrobe_open=lambda: locker("wardrobe_open", 1.12, 2.2, 1.0, 1, "steel_grey", "", True),
    cabinet_open=lambda: locker("cabinet_open", 1.4, 2.2, 1.4, 1, "paint_green", "", True),
    filing_tall=lambda: filing("filing_tall", 0.6, 1.5, 0.7, 4),
    filing_low=lambda: filing("filing_low", 0.5, 1.0, 0.6, 3),
    wall_safe=safe, gate_control=gate_control,
    desk_comms=lambda: console_desk("desk_comms", 4.0, 0.9, 1.2, skirt=True),
    desk_duty=lambda: console_desk("desk_duty", 2.0, 0.9, 1.0, skirt=True),
    desk_booth=lambda: console_desk("desk_booth", 2.5, 0.9, 1.2, skirt=True),
    desk_supervisor=lambda: console_desk("desk_supervisor", 3.0, 0.9, 1.5, skirt=True),
    telephone=telephone, light_strip=light_strip, bulkhead_lamp=bulkhead, flood_mast=flood_mast,
    tunnel_hatch=hatch, barrier_arm=barrier_arm, truck=truck, figure=figure, railing=railing,
)
