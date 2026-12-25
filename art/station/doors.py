"""Doors: the hinge is at +X, the handle at -X, the front faces +Z.

Nodes: leaf (moves), handle (levers, pivot at the spindle), frame (static).
"""
from kit import *

FRAME_DEPTH = 0.37


def frame(a, w, h, paint, sill=True):
    a.at("frame")
    j = 0.09
    for sx in (-1, 1):
        a.box((j, h + j, FRAME_DEPTH), (sx * (w / 2 + j / 2 - 0.004), j / 2, 0), paint, bevel=0.006)
        a.box((0.022, h, 0.05), (sx * (w / 2 - 0.007), 0, -0.072), paint, bevel=0.003)
        a.bolts([(sx * (w / 2 + j / 2), y, FRAME_DEPTH / 2 + 0.002) for y in (-h * 0.4, -h * 0.13, h * 0.13, h * 0.4)], 0.009)
    a.box((w + 2 * j, j, FRAME_DEPTH), (0, h / 2 + j / 2 - 0.004, 0), paint, bevel=0.006)
    if sill:
        a.box((w, 0.014, FRAME_DEPTH), (0, -h / 2 + 0.004, 0), "bare_steel", bevel=0.003)


def lever(a, x, y, t):
    """Handles on both faces, sharing one spindle."""
    a.at("leaf", (0, 0, 0))
    for s in (-1, 1):
        a.box((0.052, 0.21, 0.009), (x, y - 0.03, s * (t / 2 + 0.004)), "chrome", bevel=0.003)
        a.cyl(0.0125, 0.012, (x, y - 0.095, s * (t / 2 + 0.008)), "brass", "z")
        a.box((0.004, 0.014, 0.013), (x, y - 0.095, s * (t / 2 + 0.009)), "rubber", bevel=0)
        a.bolts([(x, y + 0.062, s * (t / 2 + 0.009)), (x, y - 0.122, s * (t / 2 + 0.009))], 0.005)
    a.at("handle", (x, y, 0))
    a.cyl(0.0105, t + 0.13, (x, y, 0), "chrome", "z")
    for s in (-1, 1):
        z = s * (t / 2 + 0.058)
        a.cyl(0.019, 0.016, (x, y, s * (t / 2 + 0.018)), "chrome", "z")
        a.tube([(x, y, z), (x + 0.03, y, z), (x + 0.125, y - 0.004, z), (x + 0.135, y - 0.004, z - s * 0.03)], 0.0105, "chrome", sides=14, bend=0.012)
    a.at("leaf")


def hinges(a, w, h, t, paint):
    for y in (-h * 0.38, 0.0, h * 0.38):
        a.cyl(0.017, 0.12, (w / 2 + 0.004, y, t / 2 + 0.008), "bare_steel")
        a.cyl(0.010, 0.145, (w / 2 + 0.004, y, t / 2 + 0.008), "bare_steel")
        a.box((0.06, 0.11, 0.006), (w / 2 - 0.034, y, t / 2 + 0.002), "bare_steel", bevel=0.001)


def steel_door(name, w, h, paint, frame_paint, title, window=True, band=False):
    a = Asset(name)
    t = 0.066
    g = 0.012
    a.at("leaf")
    lw, lh = w - g, h - g
    wy, ww, wh = h * 0.24, 0.24, 0.42
    wx = 0.0
    if window:  # leaf built around a real opening so you can see through it
        top, bot = lh / 2 - (wy + wh / 2), (wy - wh / 2) + lh / 2
        a.box((lw, top, t), (0, lh / 2 - top / 2, 0), paint, bevel=0.003)
        a.box((lw, bot, t), (0, -lh / 2 + bot / 2, 0), paint, bevel=0.003)
        side = (lw - ww) / 2
        for sx in (-1, 1):
            a.box((side, wh + 0.004, t), (sx * (ww / 2 + side / 2), wy, 0), paint, bevel=0.001)
        for s in (-1, 1):
            z = s * (t / 2 + 0.006)
            for sx in (-1, 1):
                a.box((0.03, wh + 0.06, 0.014), (sx * (ww / 2 + 0.012), wy, z), frame_paint)
                a.box((ww + 0.05, 0.03, 0.014), (0, wy + sx * (wh / 2 + 0.012), z), frame_paint)
            a.corner_bolts(ww + 0.054, wh + 0.054, s * (t / 2 + 0.014), 0, wy, 0.012, 0.005)
        for i in range(1, 9):
            a.cyl(0.0008, wh, (-ww / 2 + ww * i / 9, wy, 0), "bare_steel", sides=4, bevel=0)
        for i in range(1, 16):
            a.cyl(0.0008, ww, (0, wy - wh / 2 + wh * i / 16, 0), "bare_steel", "x", sides=4, bevel=0)
        a.box((ww, wh, 0.006), (0, wy, 0), plain("glass", (0.10, 0.14, 0.15), alpha=0.35, rough=0.08), bevel=0)
    else:
        a.box((lw, lh, t), (0, 0, 0), paint, bevel=0.003)
    # Pressed stiffening panels and kick plates.
    low = wy - wh / 2 - 0.10 if window else lh / 2 - 0.12
    ph = low + lh / 2 - 0.36
    for s in (-1, 1):
        z = s * (t / 2 + 0.004)
        cy = low - ph / 2
        for sx in (-1, 1):
            a.box((0.024, ph, 0.012), (sx * (lw / 2 - 0.15), cy, z), paint, bevel=0.005)
            a.box((lw - 0.30, 0.024, 0.012), (0, cy + sx * ph / 2, z), paint, bevel=0.005)
        a.box((lw - 0.05, 0.24, 0.004), (0, -lh / 2 + 0.135, s * (t / 2 + 0.001)), "bare_steel", bevel=0.001)
        a.bolts([(x * (lw / 2 - 0.05), -lh / 2 + y, s * (t / 2 + 0.004)) for x in (-1, -0.33, 0.33, 1) for y in (0.035, 0.235)], 0.006)
        if band:
            a.decal(hazard(), (lw - 0.04, 0.09), (0, -lh / 2 + 0.33, s * (t / 2 + 0.002)), (0, 0 if s > 0 else math.pi, 0), wear=0.7)
        if title:
            a.decal(label(title, (768, 224 if len(title) > 1 else 150), bg="#d8d2be", sizes=[0.72, 0.5][: len(title)]), (0.40, 0.117 if len(title) > 1 else 0.078), (0.05, wy - wh / 2 - 0.22 if window else h * 0.27, s * (t / 2 + 0.0025)), (0, 0 if s > 0 else math.pi, 0), wear=0.35, rust=0.4)
    lever(a, -(w / 2 - 0.10), -0.08, t)
    hinges(a, w, h, t, paint)
    # Overhead closer arm.
    a.box((0.24, 0.055, 0.045), (w / 2 - 0.26, lh / 2 - 0.07, t / 2 + 0.024), "steel_dark", bevel=0.008)
    a.box((0.30, 0.012, 0.02), (w / 2 - 0.30, lh / 2 - 0.028, t / 2 + 0.03), "bare_steel", rot=(0, 0.25, 0))
    frame(a, w, h, frame_paint)
    a.finish(1024)


def gate(name, w, h):
    a = Asset(name)
    a.at("leaf")
    r = 0.024
    lw, lh = w - 0.05, h - 0.05
    for sx in (-1, 1):
        a.cyl(r, lh, (sx * (lw / 2 - r), 0, 0), "galvanised", sides=18)
    for y in (-lh / 2 + r, -0.12, lh / 2 - r):
        a.cyl(r * 0.92, lw - 2 * r, (0, y, 0), "galvanised", "x", sides=18)
    # Welded mesh.
    n = 17
    for i in range(1, n):
        a.cyl(0.0028, lh - 0.06, (-lw / 2 + lw * i / n, 0, 0.003), "galvanised", sides=6, bevel=0)
    m = 30
    for i in range(1, m):
        a.cyl(0.0028, lw - 0.06, (0, -lh / 2 + lh * i / m, -0.003), "galvanised", "x", sides=6, bevel=0)
    a.box((0.20, 0.30, 0.055), (-(lw / 2 - 0.13), -0.08, 0), "steel_dark", bevel=0.006)
    lever(a, -(w / 2 - 0.12), -0.05, 0.055)
    for s in (-1, 1):
        a.decal(label(["RESTRICTED AREA", "AUTHORISED PERSONNEL ONLY"], (768, 384), bg="#d3cdb9", fg="#8c1d12", sizes=[0.75, 0.5]), (0.62, 0.31), (0.05, 0.45, s * 0.012), (0, 0 if s > 0 else math.pi, 0), wear=0.6, rust=0.7)
    a.box((0.63, 0.32, 0.016), (0.05, 0.45, 0), "galvanised", bevel=0.002)
    for y in (-h * 0.38, h * 0.38):
        a.cyl(0.02, 0.12, (w / 2 - 0.01, y, 0), "bare_steel")
    a.at("frame")
    for sx in (-1, 1):
        a.cyl(0.05, h + 0.5, (sx * (w / 2 + 0.05), 0.2, 0), "galvanised", sides=24)
        a.lathe([(0.055, 0), (0.05, 0.03), (0.0, 0.055)], (sx * (w / 2 + 0.05), h / 2 + 0.45, 0), "galvanised")
        a.box((0.2, 0.012, 0.2), (sx * (w / 2 + 0.05), -h / 2 + 0.006, 0), "galvanised")
    a.cyl(0.03, w + 0.1, (0, h / 2 + 0.35, 0), "galvanised", "x", sides=18)
    a.finish(1024)


def blast(name, w, h, paint, title):
    """Sliding door; +X is the closing edge. The frame node carries the track."""
    a = Asset(name)
    a.at("leaf")
    t = 0.07
    a.box((w, h - 0.02, t * 0.7), (0, 0, 0), paint, bevel=0.004)
    for s in (-1, 1):
        z = s * t * 0.45
        for sx in (-1, 1):
            a.box((0.09, h - 0.02, 0.03), (sx * (w / 2 - 0.045), 0, z), paint, bevel=0.005)
        for y in (-h / 2 + 0.06, -h * 0.17, h * 0.17, h / 2 - 0.06):
            a.box((w - 0.16, 0.09, 0.03), (0, y, z), paint, bevel=0.005)
        for y0, y1 in ((-h * 0.17, h * 0.17),):
            L = math.hypot(w - 0.2, y1 - y0 - 0.1)
            an = math.atan2(y1 - y0 - 0.1, w - 0.2)
            for q in (-1, 1):
                a.box((L, 0.06, 0.022), (0, 0, z), paint, rot=(0, 0, q * an), bevel=0.004)
        a.bolts([(sx * (w / 2 - 0.045), y, s * (t * 0.45 + 0.017)) for sx in (-1, 1) for y in [h * k / 14 - h / 2 for k in range(1, 14)]], 0.0085)
        a.decal(hazard((1024, 96), 64), (w - 0.02, 0.13), (0, -h / 2 + 0.24, s * (t * 0.36 + 0.002)), (0, 0 if s > 0 else math.pi, 0), wear=0.8, rust=0.3)
        a.decal(label(title, (768, 200), bg="#d8d2be", sizes=[0.72, 0.5][: len(title)]), (0.5, 0.13), (0, h * 0.30, s * (t * 0.36 + 0.002)), (0, 0 if s > 0 else math.pi, 0), wear=0.4, rust=0.5)
        # Pull handle.
        a.tube([(-w / 2 + 0.17, -0.16, s * 0.03), (-w / 2 + 0.17, -0.16, s * 0.095), (-w / 2 + 0.17, 0.16, s * 0.095), (-w / 2 + 0.17, 0.16, s * 0.03)], 0.012, "chrome", bend=0.03)
    for x in (-w * 0.3, w * 0.3):  # hangers that ride the track
        a.box((0.10, 0.16, 0.012), (x, h / 2 + 0.05, 0.05), "bare_steel", bevel=0.002)
        a.cyl(0.04, 0.025, (x, h / 2 + 0.10, 0.065), "bare_steel", "z")
    a.at("frame")
    j = 0.10
    for sx in (-1, 1):
        a.box((j, h + j, 0.10), (sx * (w / 2 + j / 2), j / 2, -0.12), "steel_dark", bevel=0.006)
        a.box((j, h + j, 0.10), (sx * (w / 2 + j / 2), j / 2, 0.12), "steel_dark", bevel=0.006)
    a.box((w + 2 * j, 0.10, 0.10), (0, h / 2 + 0.05, -0.12), "steel_dark", bevel=0.006)
    a.box((w * 2.15, 0.16, 0.05), (-w * 0.5, h / 2 + 0.12, 0.125), "steel_dark", bevel=0.006)
    a.box((w * 2.15, 0.03, 0.10), (-w * 0.5, h / 2 + 0.20, 0.10), "galvanised", bevel=0.004)
    a.box((w * 2.15, 0.012, FRAME_DEPTH), (-w * 0.5, -h / 2 + 0.002, 0), "bare_steel", bevel=0.002)
    a.finish(1024)


def reader(name):
    """Wall card reader, 0.12 x 0.2."""
    a = Asset(name)
    a.at("body")
    a.box((0.125, 0.205, 0.012), (0, 0, 0.006), "bare_steel", bevel=0.003)
    a.box((0.105, 0.185, 0.045), (0, 0, 0.030), "bakelite", bevel=0.010, seg=3)
    a.box((0.012, 0.13, 0.03), (0.036, 0.005, 0.045), "steel_dark", bevel=0.002)
    a.box((0.004, 0.14, 0.034), (0.036, 0.005, 0.0465), "rubber", bevel=0)
    for r in range(4):
        for c in range(3):
            a.box((0.0145, 0.0125, 0.006), (-0.034 + c * 0.0185, 0.018 - r * 0.0175, 0.054), "ceramic", bevel=0.002)
    a.decal(label(["ACCESS", "SWIPE CARD"], (256, 96), bg="#22262a", fg="#cfd3d6", border=False), (0.055, 0.02), (-0.016, 0.068, 0.0533), bake=False)
    a.tube([(0, 0.09, 0.02), (0, 0.22, 0.014), (0, 0.6, 0.014)], 0.008, "galvanised")
    a.at("lamp")
    a.cyl(0.0055, 0.006, (-0.016, 0.046, 0.055), plain("lamp", (0.9, 0.1, 0.05), emit=2.0), "z", sides=16)
    a.finish(512)


ASSETS = {
    "door_gate": lambda: gate("door_gate", 1.15, 2.2),
    "door_control": lambda: steel_door("door_control", 1.1, 2.4, "paint_green", "steel_dark", ["CONTROL BUILDING"]),
    "door_archive": lambda: steel_door("door_archive", 1.0, 2.2, "steel_grey", "steel_dark", ["ARCHIVE", "RECORDS STORE"], window=False),
    "door_tunnel": lambda: steel_door("door_tunnel", 0.9, 2.1, "paint_yellow", "steel_dark", ["SERVICE TUNNEL", "MIND YOUR HEAD"], window=False, band=True),
    "door_relay": lambda: steel_door("door_relay", 0.9, 2.1, "paint_blue", "steel_dark", ["RELAY ROOM"]),
    "door_office": lambda: steel_door("door_office", 1.2, 2.2, "paint_cream", "steel_dark", ["SUPERVISOR"]),
    "door_generator": lambda: blast("door_generator", 1.4, 2.4, "paint_orange", ["GENERATOR HALL", "HEARING PROTECTION"]),
    "door_rooftop": lambda: blast("door_rooftop", 1.2, 2.2, "steel_grey", ["ROOF ACCESS", "RF HAZARD"]),
    "card_reader": lambda: reader("card_reader"),
}
