"""upper.py MODELS OUT MODE: the corridor over the control room and the relay room."""
import math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from fittings import *
from roomkit import P, Room, finish

F, C = 3.15, 5.85
X0, X1 = -9.8, 9.8
models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)
palette(r, "plaster", "wallPeel", "dadoPeel", "dadoBlue", "dadoGreen", "stripe", "ceiling", "steel", "galvanised", "floorWorn", "floorPaint", "treadPlate")
for name in ("sectors", "spines", "status", "rota", "order", "plan", "poster", "form", "sheet", "grid", "sticky", "calendar", "letter", "dials", "travel", "ears", "clock"):
    r.flat(name, "#ffffff", 0.85, 0, f"{out}/prints/{name}.png")

DOWN = (3.6, 7.6, 12.2, 14.2)
WELL = (-8.6, -4.6, 25.35, 26.8)
ROOF = (-5.6, -1.6, 13.5, 15.5)
DOOR = (1.5, 2.42, F, 5.27)
PART = (15.5, 15.68)

# ================================================================ the shell
r.panel("hall-floor", "y", F, 1, X0, X1, 12.2, 19.85, "floorWorn", (DOWN,))
r.panel("relay-floor", "y", F, 1, X0, X1, 20.15, 26.8, "floorPaint", (WELL,))
r.panel("sill", "y", F, 1, DOOR[0], DOOR[1], 19.85, 20.15, "treadPlate")
r.panel("hall-ceil", "y", C, -1, X0, X1, 12.2, 19.85, "ceiling", (ROOF,))
r.panel("relay-ceil", "y", C, -1, X0, X1, 20.15, 26.8, "ceiling")
for axis, at, sign, lo, hi in (("x", ROOF[0], 1, 13.5, 15.5), ("x", ROOF[1], -1, 13.5, 15.5), ("z", 13.5, 1, -5.6, -1.6), ("z", 15.5, -1, -5.6, -1.6)):
    r.panel("hatch", axis, at, sign, lo, hi, C, 6.08, "ceiling")
WS = [window(r, "z", 12.2, 1, x, 4.6, blind=b) for x, b in ((-7.4, 0.2), (-3.6, 0.6), (7.4, 0.0))]
WM = window(r, "z", 12.2, 1, 3.6, 4.6, blind=0.35)
WW = window(r, "x", X0, 1, 15.0, 4.6, blind=0.45)
WE = [window(r, "x", X1, -1, z, 4.6, blind=b) for z, b in ((15.0, 0.25), (18.0, 0.7))]
kw = dict(finish="wallPeel", dado="dadoPeel")
wall(r, "hall-s", "z", 12.2, 1, X0, X1, F, C, holes=(*WS, WM), **kw)
wall(r, "hall-n", "z", 19.85, -1, X0, X1, F, C, holes=(DOOR,), **kw)
wall(r, "hall-w", "x", X0, 1, 12.2, 19.85, F, C, holes=(WW,), **kw)
wall(r, "hall-e", "x", X1, -1, 12.2, 19.85, F, C, holes=WE, **kw)
kw = dict(finish="plaster", dado="dadoBlue")
wall(r, "rel-s", "z", 20.15, 1, X0, X1, F, C, holes=(DOOR,), **kw)
wall(r, "rel-w", "x", X0, 1, 20.15, 26.8, F, C, **kw)
wall(r, "rel-n", "z", 26.8, -1, X0, X1, F, C, **kw)
wall(r, "rel-e", "x", X1, -1, 20.15, 26.8, F, C, **kw)
doorway(r, "z", 20, 0.3, *DOOR)
# The partition that makes a corridor of it.
kw = dict(finish="wallPeel", dado="dadoPeel")
wall(r, "part-n", "z", PART[1], 1, -5.6, 3.4, F, C, **kw)
wall(r, "part-s", "z", PART[0], -1, -5.6, 3.4, F, C, **kw)
for x, s in ((-5.6, -1), (3.4, 1)):
    wall(r, "part-end", "x", x, s, *PART, F, C, **kw)
r.solid("partition", (-5.6, F, PART[0]), (3.4, C, PART[1]))
for x in (-7.6, -4.2, -0.8, 2.6, 6.0):
    beam(r, "x", x, 15.68 if -5.6 < x < 3.4 else 14.3, 19.85, C - 0.18, C, 0.11)
for x in (-6.4, -2.6, 1.2, 5.0, 8.4):
    beam(r, "x", x, 20.15, 26.8, C - 0.22, C, 0.13)

# Services: everything on its way to the roof passes along this corridor.
duct(r, (X0, 19.45), (X1, 19.45), F + 2.2, F + 2.5, 0.46, grilles=(-6.0, -1.6, 4.4, 8.0))
tray(r, (X0, 16.0), (X1, 16.0), F + 2.28, C, 0.34, 9, 6)
run(r, [(X0, F + 2.62, 18.95), (X1, F + 2.62, 18.95)], 0.045, "lagging")
run(r, [(X0, F + 2.6, 18.78), (X1, F + 2.6, 18.78)], 0.025, "pipegreen")
run(r, [(9.7, F, 16.6), (9.7, C, 16.6)], 0.05, "lagging")
run(r, [(9.7, F, 16.8), (9.7, C, 16.8)], 0.025, "cream")
hangers(r, [(x, F + 2.56, z) for x in (-8.8, -5.9, -2.4, 0.9, 4.3, 7.4) for z in (18.72, 19.02)], C)
tray(r, (-9.4, 22.1), (9.6, 22.1), F + 2.24, C, 0.36, 9, 8)
tray(r, (0.2, 22.3), (0.2, 26.4), F + 2.3, C, 0.3, 7, 3)
duct(r, (X0, 20.55), (X1, 20.55), F + 2.2, F + 2.52, 0.44, grilles=(-7.4, -2.0, 5.5))

# ============================================================ the stairheads
flight(r, -5.6, F, 14.5, 1.8, rail=-1)
r.solid("roof-side", (-4.4, F, 13.5), (-1.6, 5.2, 13.62))
r.box("roof-landing", (-1.65, 6.1, 13.5), (-1.55, 6.15, 15.5), "treadPlate")
guard(r, [(3.52, 12.25), (3.52, 14.28), (7.55, 14.28)], F)
r.solid("guard-w", (3.46, F, 12.2), (3.6, F + 1.05, 14.3))
r.solid("guard-n", (3.46, F, 14.2), (7.6, F + 1.05, 14.32))
guard(r, [(-8.65, 25.27), (-4.7, 25.27)], F)
guard(r, [(-8.68, 25.27), (-8.68, 26.75)], F)
r.solid("well-s", (-8.72, F, 25.23), (-4.65, F + 1.05, 25.33))
r.solid("well-w", (-8.74, F, 25.23), (-8.62, F + 1.05, 26.8))
r.box("nosing", (-4.62, F - 0.02, 25.35), (-4.55, F + 0.004, 26.8), "yellow", 0.002)
r.box("nosing", (7.58, F - 0.02, 12.2), (7.66, F + 0.004, 14.2), "yellow", 0.002)

# ============================================================== the corridor
def lockers(x0, n, z, yaw, dx):
    for i in range(n):
        r.model("locker_single", (x0 + i * dx, F + 1.0, z), yaw, weight=0.85)

lockers(-5.1, 3, 15.99, 0, 0.71)
r.solid("lockers", (-5.46, F, 15.68), (-3.32, F + 2, 16.3))
radiator(r, "z", 15.68, 1, -2.6, -1.4, F + 0.12)
r.sheet("poster", (-2.0, F + 1.65, 15.692), (0.6, 0.84), "travel", wall=0, weight=1.4)
r.model("painted_wooden_bench", (0.1, F, 16.0), 0, anchor="floor", tint="#8f8878")
r.solid("bench", (-0.5, F, 15.68), (0.7, F + 0.8, 16.3))
r.model("prop_gas_mask", (0.35, F + 0.46, 15.98), 0.5, weight=1.2)
r.sheet("order", (0.95, F + 1.62, 15.692), (0.21, 0.297), "order", wall=0, curl=0.014, weight=2)
r.model("prop_extinguisher", (1.4, F, 15.95), 0)
r.model("prop_fuse_box", (2.35, F + 1.35, 15.69), 0, weight=1.2)
switch(r, "z", 15.68, 1, 3.05, F + 1.2, F + 2.6)
# Along the north side: store cupboards, a trolley left half unloaded.
r.model("filing_low", (-6.2, F + 0.5, 19.52), N, weight=0.9)
r.model("filing_low", (-5.7, F + 0.5, 19.52), N, weight=0.9)
r.model("prop_cardboard_box", (-6.15, F + 1.0, 19.55), 0.2, 0.9)
r.solid("filing", (-6.46, F, 19.2), (-5.44, F + 1.3, 19.85))
r.model("drawer_cabinet", (-4.3, F, 19.58), N, anchor="floor", tris=4500)
r.solid("cabinet", (-4.9, F, 19.3), (-3.7, F + 1.9, 19.85))
r.model("tool_cart", (-2.3, F, 19.36), 0.05, 0.9, anchor="floor", tris=5500)
r.solid("cart", (-2.95, F, 18.98), (-1.65, F + 0.9, 19.75))
r.model("Television_01", (-2.45, F + 0.8, 19.4), N + 0.2, 0.8, anchor="floor")
r.clock((-0.6, F + 2.05, 19.84), N)
r.sheet("rota", (-0.35, F + 1.55, 19.842), (0.21, 0.297), "rota", wall=N, curl=0.014, weight=1.8)
r.box("sign", (1.6, F + 2.2, 19.82), (2.32, F + 2.42, 19.85), "darkiron", 0.004)
r.model("prop_medical_box", (3.3, F + 1.5, 19.84), N)
r.model("prop_tool_chest", (4.7, F, 19.45), N)
r.solid("chest", (4.3, F, 19.15), (5.1, F + 0.8, 19.85))
r.model("prop_toolbox", (4.65, F + 0.65, 19.45), N + 0.2)
r.model("steel_frame_shelves_03", (7.4, F, 19.45), N, 0.96, anchor="floor", tris=3500)
r.solid("shelves", (6.25, F, 19.05), (8.55, F + 2.2, 19.85))
rnd = random.Random(7)
for lv, y in enumerate((0.16, 0.7, 1.24, 1.78)):
    for i in range(4):
        x = 6.6 + i * 0.54
        k = rnd.random()
        if k < 0.4:
            r.model("prop_cardboard_box", (x, F + y, 19.45), E + rnd.uniform(-0.1, 0.1), 0.86)
        elif k < 0.72:
            files(r, rnd.randrange(12), (x, F + y + 0.01, 19.28), N, 0.42, 0.29)
        elif k < 0.85:
            r.model("prop_instrument", (x, F + y, 19.45), N + rnd.uniform(-0.2, 0.2))
# East end and landing.
r.model("industrial_storage_cart", (9.2, F, 17.85), W, 0.72, anchor="floor", tris=5000)
r.solid("cart", (8.75, F, 17.25), (9.7, F + 1.0, 18.45))
r.model("prop_wooden_crate", (9.35, F, 12.7), 0.1)
r.model("prop_wooden_crate", (9.3, F + 0.46, 12.7), 0.4)
r.solid("crates", (9.0, F, 12.2), (9.8, F + 1.0, 13.1))
r.model("prop_trash_can", (5.2, F, 14.75), 0.2, 0.75)
radiator(r, "x", X1, -1, 14.3, 15.6, F + 0.12)
# The nook behind the partition, a listening post nobody was meant to use.
r.model("wooden_table_02", (0.6, F, 12.65), 0, 1.05, anchor="floor", weight=1.2)
r.solid("nook", (0.0, F, 12.2), (1.25, F + 0.95, 13.05))
T = F + 0.84
r.model("prop_transceiver", (0.45, T, 12.6), 0, weight=1.4, tris=5000)
r.model("industrial_pipe_lamp", (1.0, T, 12.55), -0.4, anchor="floor", tris=2500)
r.model("portable_cassette_player", (0.85, T, 12.85), 0.4, 1.1, anchor="floor", tris=2200)
r.sheet("letter", (0.2, T + 0.004, 12.88), (0.21, 0.297), "letter", yaw=0.3, curl=0.01, weight=2)
r.model("SchoolChair_01", (0.6, F, 13.4), N + 0.3, 0.86, anchor="floor", tris=2600)
rack_shelves(r, 2.6, 15.2, N, 90, 0.8, floor=F)
rack_shelves(r, 1.5, 15.2, N, 91, 0.8, floor=F)
rack_shelves(r, 0.4, 15.2, N, 92, 0.7, floor=F)
r.solid("nook-shelves", (-0.15, F, 14.9), (3.15, F + 2.2, 15.5))
for x, z, a in ((-1.2, 12.6, 0.2), (-1.3, 13.05, 1.2), (-2.0, 12.55, 0.4), (-4.9, 12.6, 0.1), (-5.3, 13.0, 1.4)):
    r.model("prop_cardboard_box", (x, F, z), a)
r.model("prop_cardboard_box", (-1.25, F + 0.34, 12.7), 0.7, 0.85)
r.model("wheelchair_01", (-2.9, F, 12.85), 0.9, 0.9, anchor="floor", tris=7000)
r.solid("junk", (-5.6, F, 12.2), (-0.9, F + 0.9, 13.3))
# West landing.
r.model("prop_ladder", (-9.72, F, 13.2), E)
r.model("prop_barrel", (-9.3, F, 12.65), 0.6)
r.model("prop_trash_bag", (-8.6, F, 12.6), 0.4)
radiator(r, "x", X0, 1, 14.4, 15.6, F + 0.12)
r.model("prop_boots", (-6.4, F, 12.5), 0.3)
r.model("prop_broom", (-9.7, F, 16.8), E, roll=0.06)
papers(r, F, ((-6.6, 17.6), (-1.1, 18.2), (3.7, 17.3), (6.8, 16.6), (8.3, 15.2), (-7.8, 15.8), (2.9, 14.4), (0.4, 17.4)), ("grid", "form", "sheet", "rota"), 9)

# ============================================================ the relay room
def racks(xs, z, yaw):
    for x in xs:
        r.model("equipment_rack", (x, F + 1.0, z), yaw, weight=1.05)
        r.tube("feed", [(x - 0.1, F + 1.98, z), (x - 0.12, F + 2.3, z + 0.02), (x - 0.1, C, z)], 0.02, "cable", 0.4)
        r.tube("feed", [(x + 0.06, F + 1.98, z + 0.03), (x + 0.1, F + 2.35, z), (x + 0.08, C, z)], 0.012, "cablegrey", 0.4)

A = [-2.99 + 0.71 * i for i in range(4)]
racks(A, 26.45, N)
r.solid("racks-n", (-3.35, F, 26.15), (-0.5, F + 2, 26.8))
B_ = [1.4 + 0.71 * i for i in range(7)]
racks(B_, 26.45, N)
r.solid("racks-n2", (1.04, F, 26.15), (6.02, F + 2, 26.8))
D_ = [-3.0 + 0.71 * i for i in range(4)]
racks(D_, 23.75, N)
for x in D_:  # their backs are on show from the aisle behind
    r.box("back", (x - 0.33, F + 0.06, 23.99), (x + 0.33, F + 1.96, 24.01), "steel", 0.004, 0.8)
    for i in range(12):
        for y in (F + 0.3, F + 1.5):
            r.box("vent", (x - 0.24, y + i * 0.028, 24.01), (x + 0.24, y + i * 0.028 + 0.012, 24.014), "black", 0, 0.3)
r.box("plinth", (-3.36, F, 23.46), (-0.5, F + 0.04, 24.04), "darkiron", 0.004)
r.solid("racks-mid", (-3.36, F, 23.46), (-0.5, F + 2, 24.04))
# Relay frames: rows of plug-in relays behind a wire guard.
for k in range(3):
    x = 3.1 + k * 1.02
    r.box("frame", (x - 0.48, F, 23.6), (x + 0.48, F + 2.1, 23.9), "darkiron", 0.008)
    for j in range(9):
        y = F + 0.24 + j * 0.2
        r.box("bar", (x - 0.45, y - 0.012, 23.56), (x + 0.45, y, 23.6), "iron", 0, 0.5)
        for i in range(11):
            if (i * 7 + j * 5 + k) % 13 == 0:
                continue
            u = x - 0.4 + i * 0.08
            r.box("relay", (u - 0.03, y, 23.53), (u + 0.03, y + 0.115, 23.6), ("cream", "darkiron", "black", "cablegrey")[(i * 3 + j) % 4], 0.006, 0.6, kind=f"relay{(i * 3 + j) % 4}")
    r.tube("loom", [(x - 0.3, F + 2.1, 23.75), (x - 0.3, F + 2.24, 23.4), (x - 0.25, F + 2.3, 22.3)], 0.035, "cable", 0.4)
r.solid("relays", (2.6, F, 23.5), (5.64, F + 2.1, 23.9))
# The watch desk that looks along the racks.
r.model("metal_office_desk", (-7.6, F, 21.0), 0, 0.95, weight=1.2, drop=("tray",), tint="#8d897c")
r.solid("desk", (-8.6, F, 20.5), (-6.6, F + 0.9, 21.46))
T = F + 0.755
r.model("prop_instrument", (-8.2, T, 20.8), 0.1, weight=1.2)
r.model("prop_desk_lamp", (-6.9, T, 20.75), 0.4, weight=1.2)
r.model("prop_binder_open", (-7.55, T, 21.2), 0.1, 1.1, weight=1.4)
r.model("prop_thermos", (-7.1, T, 21.2), 0.4)
r.sheet("sectors", (-7.6, F + 1.72, 20.162), (1.5, 0.95), "sectors", wall=0, weight=1.8)
r.sheet("status", (-4.6, F + 1.7, 20.162), (1.9, 0.89), "status", wall=0, weight=1.5)
r.sheet("sticky", (-6.65, F + 1.6, 20.163), (0.09, 0.09), "sticky", wall=0, curl=0.01, weight=2)
r.model("prop_chair", (-7.5, F, 22.0), N + 0.7)
r.model("utility_box_02", (-1.4, F, 20.4), 0, anchor="floor", tris=2600)
r.model("utility_box_01", (-0.2, F, 20.4), 0, anchor="floor", tris=2600)
r.solid("boxes", (-1.9, F, 20.15), (0.15, F + 1.15, 20.65))
run(r, [(-1.4, F + 1.1, 20.24), (-1.4, F + 2.2, 20.24)], 0.03, "iron")
run(r, [(-0.2, F + 1.1, 20.24), (-0.2, F + 2.2, 20.24)], 0.03, "iron")
r.model("prop_wooden_crate", (4.2, F, 20.7), 0.1)
r.model("prop_wooden_crate", (4.9, F, 20.65), 1.5)
r.model("prop_wooden_crate", (4.5, F + 0.46, 20.7), 0.5)
r.solid("crates", (3.85, F, 20.15), (5.3, F + 0.95, 21.1))
r.model("prop_metal_rack", (8.9, F, 21.0), W, 1.0)
r.solid("rack-e", (8.5, F, 20.4), (9.8, F + 1.0, 21.6))
r.model("prop_barrel", (9.35, F, 26.35), 0.5)
r.model("hand_truck", (7.1, F, 26.35), N + 0.3, anchor="floor", tris=5000)
r.tube("trailing", [(-0.5, F + 0.02, 23.9), (0.2, F + 0.02, 24.3), (0.9, F + 0.02, 24.0), (1.7, F + 0.02, 24.6), (2.7, F + 0.02, 24.2)], 0.012, "cable", 0.5)
papers(r, F, ((-5.6, 22.6), (-3.9, 22.7), (0.9, 23.0), (6.4, 22.7), (0.6, 25.3), (-4.0, 25.0), (3.6, 25.1)), ("grid", "sheet", "form"), 13)
switch(r, "z", 20.15, 1, 1.15, F + 1.2, F + 2.6)
r.ghost("cabinet_open", (8.55, F + 1.1, 24.0), W)
# The alcove at the end of the corridor: a riser cupboard without its door.
for z in (17.72, 19.36):
    r.box("alcove", (X0, F, z), (-8.45, F + 2.18, z + 0.12), "dadoPeel", 0.008)
r.box("alcove-top", (X0, F + 2.1, 17.72), (-8.45, F + 2.2, 19.48), "dadoPeel", 0.008)
for i, z in enumerate((17.95, 18.1, 19.2)):
    run(r, [(-9.7, F, z), (-9.7, F + 2.1, z)], (0.045, 0.03, 0.05)[i], ("lagging", "pipegreen", "iron")[i])
r.solid("alcove-s", (X0, F, 17.72), (-8.45, F + 2.18, 17.84))
r.solid("alcove-n", (X0, F, 19.36), (-8.45, F + 2.18, 19.48))

# =============================================================== the light
LAMPS = [(-7.9, C, 17.6, 0), (-3.9, C, 17.6, 0), (0.6, C, 17.6, 0), (4.4, C, 16.9, 0), (8.6, C, 15.0, E), (-7.7, C, 13.8, E), (-6.4, C, 23.6, 0), (-1.8, C, 25.1, 0), (3.0, C, 25.1, 0), (3.6, C, 22.8, 0), (7.4, C, 23.0, E)]
strip_lights(r, LAMPS, 50)
r.scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.035, 0.07, 1)
bulkhead(r, 9.79, F + 2.2, 13.6, W, 27)
bulkhead(r, -9.79, F + 2.2, 17.2, E, 27)
bulkhead(r, 0.9, F + 2.25, 20.16, 0, 13, (1, 0.16, 0.08))
bulkhead(r, -9.79, F + 2.2, 24.4, E, 27)
bulkhead(r, 2.0, F + 2.2, 26.79, N, 23)
bulkhead(r, 1.9, F + 2.2, 15.9, 0, 20)
r.light("battery", "SPOT", (0.98, T + 0.36, 12.62), 12, (1, 0.6, 0.27), 0.03, aim=(0.8, T, 12.8), cone=2.2)
for x, k in ((-7.4, 6), (-3.6, 5), (3.6, 6), (7.4, 7)):
    moon(r, "battery", x, 4.6, 12.0, 0, power=k)
moon(r, "battery", -9.98, 4.6, 15.0, E, power=6)
for z in (15.0, 18.0):
    moon(r, "battery", 9.98, 4.6, z, W, power=6)

VIEWS = (
    ("landing", (8.4, F + 1.57, 13.6), (3.5, F + 1.1, 18.5), True), ("corridor", (8.0, F + 1.57, 17.4), (-6, F + 1.2, 17.4), True),
    ("west", (-2.2, F + 1.57, 17.5), (-8.0, F + 1.2, 15.0), True), ("nook", (3.0, F + 1.57, 14.4), (-1.0, F + 1.0, 12.6), True),
    ("relay", (2.0, F + 1.57, 20.6), (-3.5, F + 1.2, 25.5), True), ("relays", (0.6, F + 1.57, 22.2), (6.0, F + 1.0, 24.0), True),
    ("stairs", (-6.0, F + 1.57, 23.0), (-7.5, F + 0.6, 26.5), True), ("dark", (6.0, F + 1.57, 17.4), (-6, F + 1.2, 17.4), False),
)
finish(r, out, mode, VIEWS)
