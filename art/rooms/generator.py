"""generator.py MODELS OUT MODE: the generator hall and the store behind it."""
import math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from fittings import *
from roomkit import P, Room, finish

F, C = 0.15, 3.85
X0, X1, Z0, Z1 = 40.2, 53.8, -5.8, 5.8
models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)
palette(r, "wallPeel", "concreteBlock", "dadoGreen", "dadoBrown", "stripe", "ceilingWhite", "ceiling", "steel", "galvanised", "floorPaint", "floorConcrete", "treadPlate")
for name in ("spines", "status", "rota", "order", "poster", "form", "sheet", "grid", "sticky", "calendar", "dials", "ears", "start", "danger", "clock"):
    path = f"{out}/prints/{name}.png"
    if os.path.exists(path):
        r.flat(name, "#ffffff", 0.85, 0, path)

DOOR = (42.8, 44.2, F, 2.7)
GAP = (50.25, 51.75, F, 2.5)
r.panel("hall-floor", "y", F, 1, X0, X1, -1.85, Z1, "floorPaint")
r.panel("store-floor", "y", F, 1, X0, X1, Z0, -2.15, "floorConcrete")
r.panel("store-floor", "y", F, 1, X0, 42.0, -2.15, -1.85, "floorConcrete")
r.panel("sill", "y", F, 1, *GAP[:2], -2.15, -1.85, "treadPlate")
r.panel("ceil", "y", C, -1, X0, X1, Z0, Z1, "ceilingWhite")
kw = dict(finish="concreteBlock", dado="dadoGreen", high=1.5)
wall(r, "n", "z", Z1, -1, X0, X1, F, C, **kw)
wall(r, "s", "z", Z0, 1, X0, X1, F, C, holes=(DOOR,), **kw)
wall(r, "w", "x", X0, 1, Z0, Z1, F, C, **kw)
wall(r, "e", "x", X1, -1, Z0, Z1, F, C, **kw)
wall(r, "div-n", "z", -1.85, 1, 42.0, X1, F, C, holes=(GAP,), **kw)
wall(r, "div-s", "z", -2.15, -1, 42.0, X1, F, C, holes=(GAP,), **kw)
wall(r, "div-end", "x", 42.0, -1, -2.15, -1.85, F, C, **kw)
doorway(r, "z", -5.98, 0.36, *DOOR)
doorway(r, "z", -2.0, 0.3, *GAP)

# Roof steel: lattice joists carrying lamps, pipes and a chain hoist.
for x in (41.6, 44.9, 48.2, 51.5):
    for y in (C - 0.06, C - 0.42):
        r.box("chord", (x - 0.05, y - 0.04, Z0), (x + 0.05, y + 0.04, Z1), "darkiron", 0.004, 0.5)
    n = 16
    for i in range(n):
        a, b = Z0 + (Z1 - Z0) * i / n, Z0 + (Z1 - Z0) * (i + 1) / n
        up = i % 2 == 0
        r.tube("web", [(x, C - (0.42 if up else 0.06), a), (x, C - (0.06 if up else 0.42), b)], 0.014, "darkiron", 0.3, 6, smooth_path=False)
r.box("hoist-beam", (X0, 3.2, 1.9), (X1, 3.34, 2.0), "crane", 0.006, 0.9)
r.box("hoist-flange", (X0, 3.18, 1.86), (X1, 3.2, 2.04), "crane", 0.003, 0.7)
r.box("hoist", (45.8, 2.86, 1.83), (46.12, 3.16, 2.07), "red", 0.03, 1)
r.tube("chain", [(45.96, 2.88, 1.95), (45.96, 2.2, 1.95)], 0.012, "iron", 0.5)
r.tube("hook", [(45.96, 2.2, 1.95), (45.99, 2.1, 1.95), (45.93, 2.05, 1.95), (45.9, 2.12, 1.95)], 0.014, "iron", 0.6)
r.tube("chain", [(45.88, 2.9, 2.03), (45.84, 1.5, 2.06), (45.8, 2.9, 2.0)], 0.007, "iron", 0.4)
duct(r, (X0, 4.95), (X1, 4.95), 3.12, 3.42, 0.5, grilles=(42.6, 46.2, 49.8, 52.6))
tray(r, (40.5, 1.2), (53.4, 1.2), 3.0, C, 0.34, 8, 4)
tray(r, (40.62, -5.5), (40.62, 5.5), 3.1, C, 0.3, 8, 6)
for i, (z, rad, m) in enumerate(((5.68, 0.045, "red"), (5.55, 0.03, "cream"), (5.44, 0.022, "pipegreen"))):
    run(r, [(X0, 2.92, z), (X1 - 0.1 - i * 0.12, 2.92, z), (X1 - 0.1 - i * 0.12, 2.92, -1.6), (X1 - 0.1 - i * 0.12, F, -1.6)], rad, m)
hangers(r, [(x, 2.96, 5.5) for x in (41, 43.4, 46, 48.4, 51, 53)], C)
for x in (44.0, 48.0):  # fuel to each set, exhaust to the roof
    run(r, [(x + 1.2, 2.92, 5.44), (x + 1.2, 2.92, 4.5), (x + 1.2, 0.6, 4.5), (x + 1.2, 0.6, 3.5)], 0.018, "pipegreen")
    r.box("plinth", (x - 1.75, F, 2.25), (x + 1.75, F + 0.09, 4.35), "floorConcrete", 0.012)
    r.box("edge", (x - 1.75, F + 0.085, 2.25), (x + 1.75, F + 0.093, 2.3), "yellow", 0)
    r.ghost("generator", (x, 1.15, 3.3), 0)
    r.solid("set", (x - 1.5, F, 2.6), (x + 1.5, 2.3, 4.05))

# Oil, tyre-black and years of boots on the painted floor.
rnd = random.Random(4)
for x, z, size in ((44.3, 2.0, 0.42), (47.2, 1.75, 0.3), (48.8, 2.1, 0.5), (45.1, 4.6, 0.26), (50.4, 4.5, 0.2), (52.2, -3.3, 0.36), (43.2, -4.0, 0.22), (49.6, 0.2, 0.16)):
    pts = []
    n = 26
    p = [rnd.uniform(0, 6.3) for _ in range(3)]
    for i in range(n):
        a = 2 * math.pi * i / n
        d = size * (0.7 + 0.16 * math.sin(2 * a + p[0]) + 0.12 * math.sin(3 * a + p[1]) + 0.06 * math.sin(7 * a + p[2]))
        pts.append(((x + d * math.cos(a), F + 0.003, z + d * 0.75 * math.sin(a)), None))
    ob = r.mesh("oil", [pts], "oil", 0.7)
    facing(ob, (x, F - 1, z))
    r._unwrap(ob)
for lo, hi in (((42.2, 1.6), (50.0, 1.68)), ((42.2, 1.6), (42.28, 4.9)), ((49.92, 1.6), (50.0, 4.9))):
    r.box("line", (lo[0], F, lo[1]), (hi[0], F + 0.002, hi[1]), "yellow", 0, 0.6)
r.box("gully", (42.2, F, 0.98 + 0.2), (53.6, F + 0.006, 1.36), "darkiron", 0, 0.4)
for i in range(90):
    x = 42.25 + i * 0.126
    r.box("grate", (x, F + 0.004, 1.19), (x + 0.03, F + 0.014, 1.35), "iron", 0, 0.25)

# ------------------------------------------------------ the switchgear wall
r.ghost("switchgear", (41.0, 1.15, 3.0), E)
r.solid("switchgear", (40.2, F, 1.4), (41.25, 2.3, 4.6))
r.sheet("ears", (40.212, 1.95, 0.7), (0.5, 0.66), "ears", wall=E, weight=1.6)
r.sheet("start", (42.75, 1.72, 5.786), (0.3, 0.424), "start", wall=N, weight=2.2)
r.model("prop_extinguisher", (42.35, F, 5.55), N)
r.model("prop_fire_alarm", (42.3, 1.6, 5.79), N)
r.clock((51.6, 2.55, 5.78), N, 1.2)
r.model("prop_trash_can", (40.6, F, 5.35), E, 0.8)
# Ribbed rubber to stand on while switching, laid in three lengths.
for i, (a, b, off) in enumerate(((43.2, 45.55, 0.0), (45.62, 48.0, 0.035), (48.06, 50.4, -0.02))):
    r.box("mat", (a, F, 4.76 + off), (b, F + 0.008, 5.6 + off), "rubber", 0.003, 1.2)
    for k in range(26):
        z = 4.785 + off + k * 0.0315
        r.box("rib", (a + 0.03, F + 0.007, z), (b - 0.03, F + 0.0125, z + 0.014), "rubber", 0, 0.3)
    for z in (4.77 + off, 5.57 + off):
        r.box("edging", (a + 0.004, F + 0.007, z), (b - 0.004, F + 0.0105, z + 0.02), "mustard", 0, 0.4)

# --------------------------------------------------- workbench, east side
r.box("bench-top", (53.05, 1.0, -0.9), (53.8, 1.06, 2.9), "wood", 0.008, 1.1)
r.box("bench-shelf", (53.12, 0.42, -0.85), (53.8, 0.45, 2.85), "wood", 0.005, 0.7)
for z in (-0.86, 0.98, 2.8):
    r.box("bench-leg", (53.1, F, z), (53.18, 1.0, z + 0.08), "darkiron", 0.006)
    r.box("bench-leg", (53.68, F, z), (53.76, 1.0, z + 0.08), "darkiron", 0.006)
r.box("pegboard", (53.76, 1.25, -0.8), (53.785, 2.3, 2.7), "pale", 0.004, 0.9)
r.solid("bench", (53.0, F, -0.95), (53.8, 1.1, 2.95))
r.model("bench_vice_01", (53.32, 1.06, 2.35), W, 0.16, anchor="floor", tris=2800, weight=1.2)
r.model("drill_press_01", (53.45, 1.06, -0.45), W, 0.95, anchor="floor", tris=6000, weight=1.1)
r.model("prop_toolbox", (53.4, 1.06, 1.45), W + 0.3)
r.model("prop_oil_can", (53.3, 1.06, 0.95), 0.4)
r.model("brass_blowtorch", (53.55, 1.06, 0.7), 1.0, anchor="floor", tris=1800)
r.model("prop_gloves", (53.25, 1.06, 0.35), 0.7)
r.model("prop_flashlight", (53.35, 1.06, 1.05 + 0.75), 0.4)
r.model("lubricant_spray", (53.65, 1.06, 1.0), 0, only="tin", anchor="floor", tris=700)
for i, (m, z, y, k) in enumerate((("pipe_wrench", -0.5, 1.8, 1), ("adjustable_wrench", -0.1, 1.85, 1), ("cross_pein_hammer", 0.25, 1.85, 1), ("rusted_hacksaw", 0.85, 1.9, 1), ("crowbar_01", 1.5, 1.8, 1), ("adjustable_wrench", 1.8, 1.8, 1.25), ("pipe_wrench", 2.2, 1.8, 0.8))):
    r.model(m, (53.75, y, z), W, k, anchor="wall", tris=900, weight=1.1)
    r.box("peg", (53.72, y + 0.1, z - 0.005), (53.77, y + 0.11, z + 0.005), "iron", 0, 0.3)
r.model("prop_jerrycan", (53.35, 0.45, 0.2), 0.6)
r.model("prop_cardboard_box", (53.45, 0.45, 1.7), 0.1, 0.8)
r.model("old_tyre", (53.35, F, 3.6), 0.4, anchor="floor", tris=2600)
r.model("old_tyre", (53.3, F + 0.23, 3.55), 1.4, anchor="floor", tris=2600)
r.model("prop_barrel", (53.4, F, 5.3), 0)
r.model("prop_barrel", (52.7, F, 5.35), 1.2)
r.model("prop_barrel", (53.35, F, 4.6), 2.3)
r.solid("barrels", (52.35, F, 4.25), (53.8, 1.05, 5.8))
r.solid("tyres", (52.95, F, 3.15), (53.8, 0.65, 4.0))
r.model("prop_stool", (52.55, F, 1.4), 0.4)
r.model("prop_jerrycan", (52.35, F, 4.75), 0.8)
r.sheet("calendar", (53.788, 1.85, 3.3), (0.36, 0.443), "calendar", wall=W, curl=0.012, weight=1.6)
# South side of the hall, against the dividing wall.
r.model("prop_ladder", (45.2, F, -1.75), 0)
r.model("hand_truck", (43.3, F, -1.45), 0.2, anchor="floor", tris=5000)
r.solid("truck", (42.95, F, -1.85), (43.65, 1.3, -1.15))
r.model("steel_frame_shelves_03", (47.6, F, -1.45), 0, 0.95, anchor="floor", tris=3500)
r.solid("shelves", (46.45, F, -1.85), (48.75, 2.2, -1.1))
rnd = random.Random(12)
for lv, y in enumerate((0.16, 0.69, 1.22, 1.76)):
    for i in range(4):
        x, k = 46.8 + i * 0.54, rnd.random()
        if k < 0.3:
            r.model("prop_cardboard_box", (x, F + y, -1.45), E + rnd.uniform(-0.1, 0.1), 0.86)
        elif k < 0.5:
            r.model("prop_jerrycan", (x, F + y, -1.45), rnd.uniform(0, 1), 0.9)
        elif k < 0.65:
            r.model("prop_ammo_crate", (x + 0.1, F + y, -1.45), 0, 0.8)
        elif k < 0.8:
            files(r, rnd.randrange(12), (x, F + y + 0.01, -1.28), 0, 0.42, 0.29)
        else:
            r.model("oil_tin", (x, F + y, -1.4), rnd.uniform(0, 3), anchor="floor", tris=900)
            r.model("oil_tin", (x + 0.17, F + y, -1.5), rnd.uniform(0, 3), anchor="floor", tris=900)
r.model("utility_box_02", (49.4, F, -1.62), 0, anchor="floor", tris=2600)
r.solid("box", (48.9, F, -1.85), (49.9, 1.3, -1.35))
r.sheet("poster", (45.95, 2.0, -1.838), (0.5, 0.7), "ears", wall=0, weight=1.2)
switch(r, "z", -1.85, 1, 50.0, 1.35, 3.0)
# Steel housing over the tunnel stairs: plates on an angle-iron frame, a
# chequer-plate lid with lifting eyes, stiffeners, rivets and a louvre.
r.flat("housing", "#56665c", 0.5, 0.1)
HX, HZ, HT = (46.42, 47.58), (0.16, 1.62), 1.33
for i, x in enumerate(HX):
    s = (-1, 1)[i]
    r.box("plate", (x - 0.004, F, HZ[0]), (x + 0.004, HT, HZ[1]), "housing", 0, 1.2)
    for z in HZ:
        r.box("angle", (x - 0.02, F, z - 0.02), (x + 0.02, HT, z + 0.02), "housing", 0.004, 0.8)
    for z in (0.64, 1.13):
        r.box("rib", (x + s * 0.004, F + 0.09, z - 0.018), (x + s * 0.034, HT - 0.05, z + 0.018), "housing", 0.004, 0.6)
    r.box("foot", (x - 0.03, F, HZ[0]), (x + 0.03, F + 0.07, HZ[1]), "iron", 0.004, 0.6)
    for z in (0.28, 0.4, 0.52, 0.76, 0.88, 1.0, 1.25, 1.37, 1.49):
        for y in (F + 0.14, HT - 0.06):
            r.box("rivet", (x + s * 0.004, y - 0.009, z - 0.009), (x + s * 0.011, y + 0.009, z + 0.009), "housing", 0.003, 0.2)
r.box("plate", (HX[0], F, HZ[1] - 0.004), (HX[1], HT, HZ[1] + 0.004), "housing", 0, 1.2)
for i in range(9):
    y = 0.62 + i * 0.05
    r.box("slat", (46.72, y, HZ[1] + 0.004), (47.28, y + 0.03, HZ[1] + 0.03), "housing", 0.004, 0.4)
r.box("louvre", (46.68, 0.58, HZ[1] + 0.002), (46.72, 1.1, HZ[1] + 0.034), "housing", 0.004, 0.4)
r.box("louvre", (47.28, 0.58, HZ[1] + 0.002), (47.32, 1.1, HZ[1] + 0.034), "housing", 0.004, 0.4)
r.panel("lid", "y", HT + 0.05, 1, HX[0] - 0.05, HX[1] + 0.05, HZ[0] - 0.06, HZ[1] + 0.05, "treadPlate")
for lo, hi in (((HX[0] - 0.055, HZ[0] - 0.065), (HX[0] - 0.045, HZ[1] + 0.055)), ((HX[1] + 0.045, HZ[0] - 0.065), (HX[1] + 0.055, HZ[1] + 0.055)), ((HX[0] - 0.055, HZ[1] + 0.045), (HX[1] + 0.055, HZ[1] + 0.055))):
    r.box("rim", (lo[0], HT - 0.02, lo[1]), (hi[0], HT + 0.056, hi[1]), "housing", 0.002, 0.7)
# The low lintel is striped, because everyone hits it once.
n = 13
for i in range(n):
    x = HX[0] - 0.055 + i * (HX[1] - HX[0] + 0.11) / n
    r.box("stripe", (x, HT - 0.045, HZ[0] - 0.075), (x + (HX[1] - HX[0] + 0.11) / n, HT + 0.056, HZ[0] - 0.06), "yellow" if i % 2 else "iron", 0, 0.8)
for x in (46.62, 47.38):
    for z in (0.4, 1.4):
        r.tube("eye", [(x - 0.04, HT + 0.05, z), (x - 0.035, HT + 0.1, z), (x + 0.035, HT + 0.1, z), (x + 0.04, HT + 0.05, z)], 0.008, "iron", 0.3)
r.solid("housing", (46.39, F, 0.12), (47.61, 1.39, 1.66))
for x in (45.7, 48.3):
    for z in (-0.35, 1.9):
        r.tube("bollard", [(x, F, z), (x, F + 0.85, z)], 0.05, "yellow", 0.6, 12, smooth_path=False)

# ----------------------------------------------------- the store behind
r.model("locker_double" if any(os.path.exists(f"{d}/locker_double.glb") for d in models) else "locker_single", (40.62, F + 1.0, -4.0), E)
r.model("locker_single", (40.62, F + 1.0, -5.05), E)
r.solid("locker", (40.2, F, -5.45), (41.0, 2.15, -3.5))
r.model("filing_low", (40.52, F + 0.5, -2.95), E)
r.solid("filing", (40.2, F, -3.22), (40.85, 1.15, -2.68))
r.model("prop_tool_chest", (40.55, F, -2.3), E)
r.model("prop_barrel", (42.25, F, -5.42), 0.8)
r.solid("barrel", (41.93, F, -5.8), (42.57, 1.08, -5.1))
r.model("prop_compressor", (43.35, F, -2.62), N)
r.solid("compressor", (42.7, F, -3.2), (44.05, 1.0, -2.15))
for i in range(4):
    x = 45.6 + i * 1.18
    r.model("battery_bank", (x, 0.75, -5.2), 0, 0.76)
r.solid("batteries", (44.95, F, -5.8), (49.75, 1.1, -4.8))
r.tube("bus", [(45.0, 1.35, -5.72), (49.8, 1.35, -5.72)], 0.03, "brass", 0.5, smooth_path=False)
run(r, [(49.8, 1.35, -5.7), (49.8, 3.05, -5.7), (40.7, 3.05, -5.7)], 0.035, "iron")
r.sheet("danger", (47.3, 2.05, -5.788), (0.5, 0.66), "order", wall=0, weight=1)
r.ghost("fuel_tank", (53.0, 0.9, -4.0), 0)
r.solid("tank", (52.2, F, -5.3), (53.8, 1.7, -2.7))
r.model("propane_tank", (51.3, F, -5.45), 0.3, anchor="floor", tris=2500)
r.model("cement_bag", (44.6, F, -2.6), 0.2, anchor="floor")
r.model("cement_bag", (44.65, F + 0.17, -2.58), 1.7, anchor="floor")
r.model("cement_bag", (45.3, F, -2.62), 1.5, anchor="floor")
r.model("prop_wooden_crate", (46.6, F, -2.6), 0.1)
r.model("prop_wooden_crate", (47.4, F, -2.62), 1.5)
r.model("prop_wooden_crate", (47.0, F + 0.46, -2.6), 0.3)
r.solid("sacks", (44.2, F, -3.0), (47.9, 0.65, -2.15))
r.model("exterior_aircon_unit", (49.1, F, -2.6), N, only="unit$", anchor="floor", tris=3500)
r.solid("unit", (48.2, F, -2.95), (50.0, 0.85, -2.15))
r.model("prop_broom", (42.2, F, -2.24), N, roll=0.05)
r.model("prop_trash_bag", (41.6, F, -2.6), 0.3)
papers(r, F, ((43.6, 0.4), (49.4, -0.6), (44.4, -3.6), (50.6, 3.4)), ("form", "grid", "sheet"), 6)

LAMPS = [(42.6, 3.75, 0.0, 0), (46.0, 3.75, 0.2, 0), (49.6, 3.75, 0.2, 0), (52.4, 3.75, 2.6, E), (46, 3.75, -3.9, 0), (50, 3.75, -3.9, 0)]
strip_lights(r, LAMPS, 95, (1, 0.93, 0.78), 0.16)
r.scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.01, 0.015, 0.03, 1)
bulkhead(r, 47, 2.62, 5.79, N, 16)
bulkhead(r, 53.79, 2.6, 1.0, W, 9)
bulkhead(r, 43.5, 2.95, -5.79, 0, 7)
bulkhead(r, 51.0, 2.75, -1.84, 0, 4, (1, 0.16, 0.08))
r.light("battery", "SPOT", (38.5, 5.0, -10), 900, (1, 0.76, 0.48), 0.25, aim=(44.0, 0.5, -4.5), cone=0.5)

VIEWS = (
    ("hall", (50.6, 1.72, -1.2), (44.0, 1.3, 4.0), True), ("controls", (45.2, 1.72, 1.2), (50.5, 1.4, 5.0), True),
    ("bench", (49.4, 1.72, 0.8), (54.0, 1.1, 1.6), True), ("west", (49.5, 1.72, 1.5), (40.5, 1.5, 0.5), True),
    ("store", (42.5, 1.72, -3.4), (51.0, 0.9, -4.6), True), ("dark", (50.6, 1.72, -1.2), (44.0, 1.3, 4.0), False),
)
finish(r, out, mode, VIEWS)
