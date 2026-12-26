"""Radio room, consoles, antennas. Fronts face +Z."""
from kit import *
from power import plate, dial, enclosure, conduits, LAMP


def crt(a, w, h, pos, tilt=0.0, node="screen"):
    """Curved tube face with clean 0-1 UVs; the game draws the picture."""
    prev = a.node
    a.at(node, pos)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("src")
    n = 12
    grid = [[bm.verts.new(((i / n - 0.5) * w, (j / n - 0.5) * h, 0.018 * (1 - ((i / n - 0.5) * 2) ** 2) * (1 - ((j / n - 0.5) * 2) ** 2))) for i in range(n + 1)] for j in range(n + 1)]
    for j in range(n):
        for i in range(n):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            for loop, (u, v) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (u / n, v / n)
    a.add(bm, plain("screen", (0.01, 0.03, 0.02), rough=0.12), pos, (tilt, 0, 0))
    a.at(prev)


def knob(a, x, y, z, r=0.018, m="bakelite"):
    a.lathe([(r * 1.25, 0), (r * 1.25, 0.004), (r, 0.006), (r * 0.92, r * 1.3), (0, r * 1.35)], (x, y, z), m, 24, "z")
    a.box((r * 0.16, r * 0.8, 0.002), (x, y + r * 0.45, z + r * 1.36), "ceramic", bevel=0)


def rack_front(a, y, h, w, z, kind, i):
    """One 19-inch module."""
    m = ("steel_dark", "steel_grey", "bakelite")[i % 3]
    a.box((w, h - 0.004, 0.012), (0, y, z), m, bevel=0.002)
    for sx in (-1, 1):
        a.bolts([(sx * (w / 2 - 0.012), y + s * (h / 2 - 0.014), z + 0.008) for s in (-1, 1)], 0.005)
        if h > 0.08:
            a.tube([(sx * (w / 2 - 0.035), y - h * 0.32, z), (sx * (w / 2 - 0.035), y - h * 0.32, z + 0.035), (sx * (w / 2 - 0.035), y + h * 0.32, z + 0.035), (sx * (w / 2 - 0.035), y + h * 0.32, z)], 0.005, "chrome", bend=0.012)
    f = z + 0.006
    if kind == "meters":
        for k in range(3):
            dial(a, ("SIG", "RF", "AGC")[k], "dB", 0, 60, h * 0.34, ((k - 1) * w * 0.25, y, f), 0, f"needle_{i}{k}")
    elif kind == "knobs":
        for k in range(6):
            knob(a, (k - 2.5) * w * 0.125, y + h * 0.12, f, 0.014 + 0.004 * (k % 2))
            plate(a, [("GAIN", "TUNE", "BFO", "BAND", "AF", "SQL")[k]], (0.045, 0.012), ((k - 2.5) * w * 0.125, y - h * 0.28, f + 0.001))
    elif kind == "patch":
        for r in range(2):
            for k in range(14):
                a.torus(0.0065, 0.0022, ((k - 6.5) * w * 0.055, y + (r - 0.5) * h * 0.4, f + 0.001), "brass", seg=12, ring=6)
        for k0, k1, r in ((1, 5, "paint_red"), (4, 9, "rubber"), (8, 12, "paint_yellow")):
            x0, x1 = (k0 - 6.5) * w * 0.055, (k1 - 6.5) * w * 0.055
            a.tube([(x0, y + h * 0.2, f), (x0, y + h * 0.2, f + 0.05), ((x0 + x1) / 2, y - h * 0.8, f + 0.06), (x1, y - h * 0.2, f + 0.05), (x1, y - h * 0.2, f)], 0.004, r, bend=0.03, sides=8)
    elif kind == "vent":
        for k in range(int(h / 0.014)):
            a.box((w * 0.72, 0.006, 0.004), (0, y - h / 2 + 0.012 + k * 0.014, f), "rubber", bevel=0)
    elif kind == "lamps":
        prev = a.node
        for k in range(12):
            a.torus(0.007, 0.002, ((k - 5.5) * w * 0.062, y, f + 0.001), "chrome", seg=14, ring=6)
        a.at("leds")
        for k in range(12):
            c = ((0.1, 0.9, 0.25), (0.1, 0.9, 0.25), (0.95, 0.55, 0.08), (0.95, 0.1, 0.05))[(k * 7 + i) % 4]
            a.lathe([(0.006, 0), (0.004, 0.004), (0, 0.005)], ((k - 5.5) * w * 0.062, y, f), plain(f"led{c[0]}", c, emit=2.2), 10, "z")
        a.at(prev)
    elif kind == "reels":
        for sx in (-1, 1):
            a.lathe([(0.0, 0.0), (h * 0.40, 0.0), (h * 0.40, 0.004), (0.02, 0.004), (0.02, 0.018), (0, 0.018)], (sx * w * 0.2, y, f), "bare_steel", 40, "z")
            a.lathe([(0.0, 0.004), (h * 0.30, 0.004), (h * 0.30, 0.012), (0, 0.012)], (sx * w * 0.2, y, f), surface("tape", srgb("2a1a12"), rough=0.3, wear=0, rust=0), 40, "z")
        a.box((0.10, 0.03, 0.03), (0, y - h * 0.36, f + 0.012), "steel_dark")


def rack():
    """0.7 x 2 x 0.5 equipment rack."""
    a = Asset("equipment_rack")
    for sx in (-1, 1):
        a.box((0.055, 2.0, 0.50), (sx * 0.32, 0, 0), "steel_grey", bevel=0.005)
    a.box((0.70, 0.05, 0.50), (0, 0.975, 0), "steel_grey", bevel=0.005)
    a.box((0.70, 0.09, 0.50), (0, -0.955, 0), "steel_dark", bevel=0.005)
    a.box((0.60, 1.88, 0.42), (0, 0, -0.03), "rubber", bevel=0)
    y = 0.94
    for i, (k, h) in enumerate((("vent", 0.09), ("lamps", 0.07), ("meters", 0.19), ("knobs", 0.13), ("reels", 0.33), ("patch", 0.12), ("lamps", 0.07), ("knobs", 0.13), ("vent", 0.13), ("meters", 0.19), ("vent", 0.26), ("lamps", 0.07))):
        rack_front(a, y - h / 2, h, 0.585, 0.215, k, i)
        y -= h
    a.finish(1024)


def receiver():
    """Wall rack receiver, 1.1 wide x 1.0 high, 0.15 deep."""
    a = Asset("receiver")
    a.box((1.12, 1.02, 0.14), (0, 0, -0.03), "steel_dark", bevel=0.010, seg=3)
    a.box((1.06, 0.96, 0.02), (0, 0, 0.045), "steel_grey", bevel=0.005)
    a.corner_bolts(1.06, 0.96, 0.057, inset=0.022, r=0.009)
    sx, sy = -0.20, 0.15
    for s in (-1, 1):
        a.box((0.64, 0.045, 0.05), (sx, sy + s * 0.245, 0.07), "bakelite", bevel=0.012, seg=3)
        a.box((0.045, 0.446, 0.048), (sx + s * 0.2975, sy, 0.07), "bakelite", bevel=0.012, seg=3)
    crt(a, 0.57, 0.47, (sx, sy, 0.062))
    # Tuning section: big fluted dial with a crank, vernier and meters.
    a.lathe([(0.115, 0), (0.115, 0.01), (0.10, 0.014), (0.10, 0.004)], (0.32, 0.24, 0.055), "chrome", 48, "z")
    a.at("tuning", (0.32, 0.24, 0.07))
    a.lathe([(0.088, 0), (0.088, 0.03), (0.08, 0.036), (0.03, 0.036), (0.03, 0.046), (0, 0.046)], (0.32, 0.24, 0.06), "bakelite", 48, "z")
    for k in range(36):
        t = k * math.pi / 18
        a.box((0.006, 0.005, 0.026), (0.32 + 0.0885 * math.cos(t), 0.24 + 0.0885 * math.sin(t), 0.075), "bakelite", rot=(0, 0, t), bevel=0.001)
    a.cyl(0.009, 0.045, (0.32 + 0.055, 0.24, 0.115), "chrome", "z")
    a.at("body")
    dial(a, "SIGNAL", "dB", 0, 60, 0.078, (0.225, 0.02, 0.055), 0, "needle_0")
    dial(a, "NOISE", "dB", 0, 60, 0.078, (0.415, 0.02, 0.055), 0, "needle_1")
    for k in range(8):
        knob(a, -0.45 + k * 0.128, -0.23, 0.055, (0.024, 0.017)[k % 2])
        plate(a, [("BAND", "RF GAIN", "FILTER", "BFO", "DEMOD", "AF GAIN", "SQUELCH", "RECORD")[k]], (0.09, 0.019), (-0.45 + k * 0.128, -0.285, 0.0565))
    for k in range(9):
        a.box((0.012, 0.012, 0.02), (-0.46 + k * 0.045, -0.36, 0.062), "chrome", rot=(0.4 if k % 3 else -0.4, 0, 0), bevel=0.003)
    a.box((0.40, 0.09, 0.004), (0.27, -0.385, 0.057), "rubber", bevel=0)
    for k in range(9):
        a.box((0.40, 0.004, 0.008), (0.27, -0.425 + k * 0.010, 0.060), "steel_dark", bevel=0)
    plate(a, ["RX-1420  SIGNAL RECEIVER"], (0.42, 0.034), (-0.20, 0.442, 0.0565), bg="#7d1b12")
    a.at("lamp", (0.45, 0.42, 0.06))
    a.lathe([(0.012, 0), (0.010, 0.008), (0, 0.011)], (0.45, 0.42, 0.056), LAMP("lamp", (0.1, 0.9, 0.2)), 16, "z")
    a.at("body")
    conduits(a, (-0.4, -0.3, 0.35), 0.51, 1.35, -0.05)
    a.finish(1024)


def terminal():
    """Command console, 1.2 x 1.1 x 0.8, floor at y=-1.1."""
    a = Asset("command_terminal")
    F = -1.1
    for s in (-1, 1):
        a.box((0.05, 0.98, 0.74), (s * 0.575, F + 0.49, -0.02), "steel_dark", bevel=0.01)
    a.box((1.10, 0.90, 0.40), (0, F + 0.47, -0.19), "paint_cream", bevel=0.006)
    a.louvres(0.7, 0.24, (0, F + 0.28, 0.015), "paint_cream", 8)
    a.box((1.20, 0.05, 0.62), (0, F + 0.93, 0.06), "steel_grey", rot=(0.12, 0, 0), bevel=0.012, seg=3)
    # Keyboard.
    a.box((0.52, 0.035, 0.20), (-0.10, F + 0.965, 0.20), "bakelite", rot=(0.12, 0, 0), bevel=0.008)
    for r in range(5):
        for c in range(15):
            if r == 4 and 3 < c < 10:
                continue
            a.box((0.026, 0.016, 0.026), (-0.10 + (c - 7) * 0.0325 + r * 0.003, F + 0.99 - (r - 2) * 0.004, 0.13 + r * 0.0325), "ceramic" if 1 < c < 13 else "steel_grey", rot=(0.12, 0, 0), bevel=0.004, seg=1)
    a.box((0.19, 0.016, 0.026), (-0.12, F + 0.981, 0.26), "ceramic", rot=(0.12, 0, 0), bevel=0.004)
    # Two-key authorisation block with a guarded switch.
    a.box((0.20, 0.03, 0.20), (0.36, F + 0.965, 0.20), "paint_red", rot=(0.12, 0, 0), bevel=0.006)
    for x in (0.31, 0.41):
        a.cyl(0.019, 0.018, (x, F + 0.99, 0.15), "chrome", rot=(-math.pi / 2 + 0.12, 0, 0))
        a.box((0.004, 0.008, 0.018), (x, F + 0.998, 0.15), "rubber", bevel=0)
    a.box((0.07, 0.025, 0.05), (0.36, F + 0.985, 0.24), "paint_yellow", rot=(0.12, 0, 0), bevel=0.006)
    # Monitor housing.
    a.box((0.98, 0.70, 0.42), (0, F + 1.33, -0.17), "paint_cream", rot=(-0.10, 0, 0), bevel=0.035, seg=4)
    z = 0.052
    for s in (-1, 1):
        a.box((0.90, 0.05, 0.03), (0, F + 1.335 + s * 0.27, z - s * 0.027), "bakelite", rot=(-0.10, 0, 0), bevel=0.010)
        a.box((0.05, 0.58, 0.03), (s * 0.43, F + 1.335, z), "bakelite", rot=(-0.10, 0, 0), bevel=0.010)
    crt(a, 0.83, 0.51, (0, F + 1.335, 0.047), -0.10)
    plate(a, ["STATION ECHO  COMMAND PROTOCOL"], (0.40, 0.022), (-0.2, F + 1.046, 0.079))
    a.tube([(0.3, F + 1.3, -0.36), (0.3, F + 1.3, -0.45), (0.3, F + 0.4, -0.45), (0.3, F + 0.03, -0.42)], 0.02, "rubber", bend=0.1)
    a.finish(1024)


def antenna_cabinet():
    """Weatherproof control kiosk, 1 x 2 x 0.6."""
    a = Asset("antenna_cabinet")
    a.box((0.98, 1.86, 0.52), (0, 0.0, -0.03), "paint_green", bevel=0.012)
    a.box((1.08, 0.05, 0.68), (0, 0.965, 0.0), "paint_green", rot=(0.05, 0, 0), bevel=0.01)
    a.box((1.04, 0.10, 0.60), (0, -0.95, 0), "concrete", bevel=0.01)
    a.box((0.90, 0.72, 0.03), (0, -0.52, 0.235), "paint_green", bevel=0.010, seg=3)
    a.louvres(0.5, 0.22, (0, -0.64, 0.252), "paint_green", 7)
    a.box((0.90, 0.92, 0.02), (0, 0.36, 0.232), "steel_dark", bevel=0.003)
    a.corner_bolts(0.90, 0.92, 0.244, 0, 0.36, 0.025, 0.009)
    dial(a, "AZIMUTH", "DEG", 0, 360, 0.13, (-0.24, 0.62, 0.243), 0, "needle_0")
    dial(a, "ELEVATION", "DEG", 0, 90, 0.13, (0.14, 0.62, 0.243), 0, "needle_1")
    # Hand wheels.
    for i, x in enumerate((-0.24, 0.14)):
        a.cyl(0.02, 0.05, (x, 0.30, 0.26), "bare_steel", "z")
        a.at(f"wheel_{i}", (x, 0.30, 0.29))
        a.torus(0.085, 0.0095, (x, 0.30, 0.29), "bakelite", seg=40)
        for k in range(3):
            t = k * 2 * math.pi / 3 + 0.5
            a.box((0.078, 0.014, 0.01), (x + 0.042 * math.cos(t), 0.30 + 0.042 * math.sin(t), 0.29), "bare_steel", rot=(0, 0, t), bevel=0.003)
        a.cyl(0.018, 0.02, (x, 0.30, 0.29), "bare_steel", "z")
        a.cyl(0.010, 0.05, (x + 0.085, 0.30, 0.32), "bakelite", "z")
        a.at("body")
    for i, n in enumerate(("PWR", "TRACK", "LOCK")):
        y = 0.70 - i * 0.12
        a.lathe([(0.02, 0), (0.02, 0.012), (0.014, 0.016), (0.014, 0.004)], (0.36, y, 0.243), "chrome", 24, "z")
        plate(a, [n], (0.07, 0.022), (0.36, y - 0.042, 0.2435), bg="#d3cdb9", fg="#17171a")
        a.at(f"lamp_{i}", (0.36, y, 0.25))
        a.lathe([(0.0145, 0), (0.012, 0.01), (0, 0.016)], (0.36, y, 0.246), LAMP(f"lamp_{i}", (0.1, 0.9, 0.2) if i != 1 else (0.95, 0.6, 0.1)), 16, "z")
        a.at("body")
    for k in range(4):
        knob(a, 0.31 + 0.10 * (k % 2), 0.31 - 0.10 * (k // 2), 0.243, 0.02)
    plate(a, ["ANTENNA ALIGNMENT"], (0.42, 0.045), (-0.05, 0.08, 0.2435), bg="#7d1b12")
    # Open door held back.
    a.box((0.03, 0.92, 0.46), (-0.505, 0.36, 0.46), "paint_green", rot=(0, -0.12, 0), bevel=0.01)
    a.box((0.9, 0.03, 0.22), (0, 0.85, 0.34), "paint_green", rot=(0.15, 0, 0), bevel=0.005)
    a.tube([(0.3, -0.8, -0.30), (0.3, -0.8, -0.42), (0.3, -0.97, -0.6), (0.3, -0.97, -2.0)], 0.03, "rubber", bend=0.1)
    a.finish(1024)


def junction():
    """Waveguide switch, 0.5 x 0.5 x 0.4 on a post; floor at -1.66."""
    a = Asset("waveguide_junction")
    F = -1.66
    a.box((0.40, 0.40, 0.26), (0, 0, -0.03), "paint_blue", bevel=0.012, seg=3)
    a.corner_bolts(0.40, 0.40, 0.103, inset=0.03, r=0.011)
    a.cyl(0.13, 0.04, (0, 0, 0.115), "bare_steel", "z", sides=40)
    a.bolts([(0.108 * math.cos(k * math.pi / 4), 0.108 * math.sin(k * math.pi / 4), 0.138) for k in range(8)], 0.009)
    # Brass rectangular guides with flanges.
    for s in (-1, 1):
        a.box((0.60, 0.072, 0.04), (s * 0.48, 0.0, -0.03), "brass", bevel=0.003)
        for x in (0.215, 0.76):
            a.box((0.016, 0.13, 0.10), (s * x, 0.0, -0.03), "brass", bevel=0.003)
            a.bolts([(s * (x + 0.012), sy * 0.05, -0.03 + sz * 0.036) for sy in (-1, 1) for sz in (-1, 1)], 0.007, axis="x")
    a.box((0.072, 0.60, 0.04), (0, 0.47, -0.03), "brass", bevel=0.003)
    a.box((0.13, 0.016, 0.10), (0, 0.215, -0.03), "brass", bevel=0.003)
    a.at("lever", (0, 0, 0.15))
    a.cyl(0.03, 0.05, (0, 0, 0.155), "bare_steel", "z")
    a.box((0.026, 0.19, 0.016), (0, 0.085, 0.172), "bare_steel", bevel=0.005)
    a.lathe([(0, 0), (0.014, 0), (0.019, 0.04), (0.016, 0.075), (0, 0.08)], (0, 0.165, 0.178), "paint_red", 24, "z")
    a.at("body")
    plate(a, ["WAVEGUIDE", "EAST RELAY"], (0.16, 0.056), (0.0, -0.165, 0.1015))
    a.box((0.09, 1.46, 0.09), (0, F + 0.73, -0.05), "galvanised", bevel=0.006)
    a.box((0.30, 0.02, 0.30), (0, F + 0.01, -0.05), "galvanised")
    a.bolts([(sx * 0.115, F + 0.026, -0.05 + sz * 0.115) for sx in (-1, 1) for sz in (-1, 1)], 0.014, axis="y", h=0.02)
    for s in (-1, 1):
        a.box((0.06, 0.012, 1.0), (s * 0.76, 0, -0.52), "brass", bevel=0.003)
    a.finish(1024)


def dish():
    """2.6 m tracking dish: mount (static yoke) and dish, boresight +Z."""
    a = Asset("dish")
    a.at("mount")
    a.lathe([(0.34, -1.4), (0.34, -1.36), (0.20, -1.34), (0.17, -0.55), (0.26, -0.50), (0.26, -0.38), (0, -0.38)], (0, 0, 0), "paint_cream", 40)
    a.bolts([(0.29 * math.cos(k * math.pi / 4), -1.352, 0.29 * math.sin(k * math.pi / 4)) for k in range(8)], 0.018, axis="y", h=0.03)
    a.box((0.66, 0.12, 0.34), (0, -0.33, 0), "paint_cream", bevel=0.02)
    for s in (-1, 1):
        a.box((0.09, 0.52, 0.28), (s * 0.29, -0.06, 0), "paint_cream", bevel=0.02)
        a.cyl(0.10, 0.05, (s * 0.35, 0, 0), "steel_dark", "x", sides=32)
    a.box((0.20, 0.26, 0.26), (0.46, -0.05, 0), "paint_green", bevel=0.02)
    a.lathe([(0, 0), (0.075, 0), (0.075, 0.24), (0, 0.25)], (0.46, -0.05, -0.36), "steel_dark", 24, "z")
    a.tube([(0.46, -0.18, 0), (0.46, -0.6, 0), (0.22, -0.9, 0.05), (0.22, -1.38, 0.05)], 0.022, "rubber", bend=0.12)
    a.at("dish", (0, 0, 0))
    a.cyl(0.075, 0.50, (0, 0, 0), "bare_steel", "x")
    a.cyl(0.16, 0.30, (0, 0, 0.13), "paint_cream", "z", sides=32)
    R, D, z0 = 1.3, 0.42, 0.30
    prof = [(R * k / 16, z0 + D * (k / 16) ** 2) for k in range(17)]
    a.lathe([(max(r, 1e-6), z) for r, z in prof] + [(R + 0.02, z0 + D + 0.004), (R + 0.02, z0 + D - 0.03)] + [(max(r, 1e-6), z - 0.022) for r, z in reversed(prof)], (0, 0, 0), "paint_cream", 72, "z")
    a.torus(R + 0.012, 0.018, (0, 0, z0 + D - 0.012), "steel_grey", seg=72)
    for k in range(16):  # backing ribs
        t = k * math.pi / 8
        a.tube([(0.14 * math.cos(t), 0.14 * math.sin(t), z0 - 0.10), (0.75 * math.cos(t), 0.75 * math.sin(t), z0 + 0.03), (1.27 * math.cos(t), 1.27 * math.sin(t), z0 + 0.36)], 0.014, "steel_grey", sides=6, bend=0.2)
    a.torus(0.75, 0.014, (0, 0, z0 + 0.05), "steel_grey", seg=48, ring=6)
    for k in range(3):
        t = k * 2 * math.pi / 3 + math.pi / 2
        a.tube([(1.18 * math.cos(t), 1.18 * math.sin(t), z0 + 0.34), (0.08 * math.cos(t), 0.08 * math.sin(t), z0 + 1.02)], 0.014, "steel_grey", sides=8)
    a.at("feed", (0, 0, z0 + 1.05))
    a.cyl(0.09, 0.20, (0, 0, z0 + 1.08), "paint_cream", "z", sides=28)
    a.lathe([(0.045, 0.12), (0.045, 0.06), (0.09, 0.0), (0.082, 0.0), (0.04, 0.055)], (0, 0, z0 + 0.86), "copper", 28, "z")
    a.box((0.10, 0.05, 0.14), (0, 0.11, z0 + 1.08), "steel_dark", bevel=0.01)
    a.at("lamp", (0, 0, 0))
    a.lathe([(0.05, 0), (0.05, 0.04), (0.03, 0.075), (0, 0.085)], (0, 0.14, 0), LAMP("lamp", (0.95, 0.1, 0.05)), 20)
    a.finish(1024)


def tower():
    """Lattice mast 3 x 2 m footprint, 6 m high, plus top mast. Base y=0."""
    a = Asset("tower")
    H = 6.0
    legs = [(-1.5, -1), (1.5, -1), (1.5, 1), (-1.5, 1)]
    top = 0.55
    at = lambda i, y: (legs[i][0] * (1 - (1 - top) * y / H), y, legs[i][1] * (1 - (1 - top) * y / H))
    for i in range(4):
        a.tube([at(i, 0), at(i, H)], 0.055, "galvanised", sides=14)
        a.box((0.34, 0.03, 0.34), at(i, 0.015), "galvanised")
        x, _, z = at(i, 0)
        a.bolts([(x + sx * 0.13, 0.04, z + sz * 0.13) for sx in (-1, 1) for sz in (-1, 1)], 0.018, axis="y", h=0.03)
    n = 5
    for lv in range(n + 1):
        y = 2.3 + (H - 2.3) * lv / n  # clear headroom below
        for i in range(4):
            a.tube([at(i, y), at((i + 1) % 4, y)], 0.022, "galvanised", sides=8)
            if lv < n:
                y1 = 2.3 + (H - 2.3) * (lv + 1) / n
                j, k = (i, (i + 1) % 4) if lv % 2 else ((i + 1) % 4, i)
                a.tube([at(j, y), at(k, y1)], 0.018, "galvanised", sides=8)
    a.box((1.9, 0.05, 1.3), (0, H + 0.02, 0), "galvanised")
    a.cyl(0.06, 6.0, (0, H + 3.0, 0), "paint_red", sides=18)
    for y in (H + 1.2, H + 2.4, H + 3.6, H + 4.8):
        a.cyl(0.0625, 0.6, (0, y, 0), surface("mast_white", srgb("cfcac0"), rough=0.5, wear=0.5, rust=0.4), sides=18)
        for s in (-1, 1):
            a.tube([(0, y, 0), (s * 0.55, y, 0)], 0.018, "galvanised", sides=8)
            a.tube([(s * 0.55, y - 0.45, 0), (s * 0.55, y + 0.45, 0)], 0.014, "bare_steel", sides=8)
    for s in (-1, 1):  # ladder
        a.tube([(s * 0.18, 0.1, -0.95), (s * 0.18, H, -0.62)], 0.016, "galvanised", sides=8)
    for k in range(20):
        y = 0.35 + k * 0.29
        a.cyl(0.011, 0.36, (0, y, -0.95 + 0.33 * (y - 0.1) / (H - 0.1)), "galvanised", "x", sides=8)
    a.at("beacon", (0, H + 6.1, 0))
    a.cyl(0.10, 0.06, (0, H + 6.03, 0), "steel_dark", sides=24)
    a.lathe([(0.085, 0), (0.085, 0.16), (0.05, 0.21), (0, 0.22)], (0, H + 6.06, 0), LAMP("lamp", (0.95, 0.06, 0.03), 5.0), 24)
    a.finish(1024)


ASSETS = dict(equipment_rack=rack, receiver=receiver, command_terminal=terminal, antenna_cabinet=antenna_cabinet, waveguide_junction=junction, dish=dish, tower=tower)
