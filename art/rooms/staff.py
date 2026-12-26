"""staff.py MODELS OUT MODE: galley, mess, bunk room, a private room and the store."""
import math, os, random, sys


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from fittings import *
from roomkit import P, Room, finish
from mathutils import Matrix

F, C = 0.15, 2.85
X0, X1, Z0, Z1 = 38.2, 57.8, -23.8, -10.2
models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)
palette(r, "plaster", "wallPeel", "dadoPeel", "dadoBlue", "dadoBrown", "stripe", "ceiling", "steel", "galvanised", "floorMosaic", "floorWood", "floorConcrete", "wallTiles", "concreteBlock")
for name in ("spines", "rota", "order", "poster", "form", "sheet", "grid", "sticky", "calendar", "menu", "letter", "travel", "roster", "cork", "clock", "rug"):
    r.flat(name, "#ffffff", 0.85, 0, f"{out}/prints/{name}.png")

ENTRY = (47.0, 49.0, F, 2.5)
HATCH = (45.0, 47.0, F, 2.5)   # galley to bunk room
EXIT = (53.0, 55.0, F, 2.5)
STORE = (55.75, 57.25, F, 2.5)
ROOM = (38.9, 40.1, F, 2.2)
# ================================================================ the shell
r.panel("galley-floor", "y", F, 1, X0, X1, -13.85, Z1, "floorMosaic")
r.panel("sill", "y", F, 1, *HATCH[:2], -14.15, -13.85, "floorMosaic")
r.panel("bunk-floor", "y", F, 1, X0, X1, -18.85, -14.15, "floorWood")
r.panel("bunk-floor", "y", F, 1, 43.15, 51.85, Z0, -18.85, "floorWood")
r.panel("bunk-floor", "y", F, 1, X0, 43.15, -19.35, -18.85, "floorWood")
r.panel("room-floor", "y", F, 1, X0, 42.85, Z0, -19.65, "floorWood")
r.panel("sill", "y", F, 1, *ROOM[:2], -19.65, -19.35, "floorWood")
r.panel("store-floor", "y", F, 1, 52.15, X1, Z0, -19.15, "floorConcrete")
r.panel("sill", "y", F, 1, *STORE[:2], -19.15, -18.85, "floorConcrete")
r.panel("ceil", "y", C, -1, X0, X1, -13.85, Z1, "ceiling")
r.panel("ceil", "y", C, -1, X0, X1, -18.85, -14.15, "ceiling")
r.panel("ceil", "y", C, -1, 43.15, 51.85, Z0, -18.85, "ceiling")
r.panel("ceil", "y", C, -1, X0, 43.15, -19.35, -18.85, "ceiling")
r.panel("ceil", "y", C, -1, X0, 42.85, Z0, -19.65, "ceiling")
r.panel("ceil", "y", C, -1, 52.15, X1, Z0, -19.15, "ceiling")
WG = window(r, "z", Z1, -1, 42.0, 1.75, blind=0.25)
WM = [window(r, "z", Z1, -1, x, 1.75, blind=b) for x, b in ((52.0, 0.45), (55.0, 0.0))]
WR = window(r, "z", Z0, 1, 41.4, 1.75, blind=0.0)
WB = [window(r, "z", Z0, 1, x, 1.75, blind=b) for x, b in ((47.0, 0.7), (50.4, 0.4))]
gk = dict(finish="plaster", dado="wallTiles", high=1.45)
wall(r, "gal-n", "z", Z1, -1, X0, X1, F, C, holes=(ENTRY, WG, *WM), **gk)
wall(r, "gal-s", "z", -13.85, 1, X0, X1, F, C, holes=(HATCH,), **gk)
wall(r, "gal-w", "x", X0, 1, -13.85, Z1, F, C, **gk)
wall(r, "gal-e", "x", X1, -1, -13.85, Z1, F, C, **gk)
bk = dict(finish="plaster", dado="dadoBlue")
wall(r, "bnk-n", "z", -14.15, -1, X0, X1, F, C, holes=(HATCH,), **bk)
wall(r, "bnk-w", "x", X0, 1, -19.35, -14.15, F, C, **bk)
wall(r, "bnk-e", "x", X1, -1, -18.85, -14.15, F, C, **bk)
wall(r, "bnk-se", "z", -18.85, 1, 51.85, X1, F, C, holes=(STORE,), **bk)
wall(r, "bnk-sw", "z", -19.35, 1, X0, 43.15, F, C, holes=(ROOM,), **bk)
wall(r, "bnk-x1", "x", 43.15, 1, Z0, -19.35, F, C, **bk)
wall(r, "bnk-x2", "x", 51.85, -1, Z0, -18.85, F, C, **bk)
wall(r, "bnk-s", "z", Z0, 1, 43.15, 51.85, F, C, holes=WB, **bk)
rk = dict(finish="wallPeel", dado="dadoBrown")
wall(r, "rm-n", "z", -19.65, -1, X0, 42.85, F, C, holes=(ROOM,), **rk)
wall(r, "rm-w", "x", X0, 1, Z0, -19.65, F, C, **rk)
wall(r, "rm-e", "x", 42.85, -1, Z0, -19.65, F, C, **rk)
wall(r, "rm-s", "z", Z0, 1, X0, 42.85, F, C, holes=(WR,), **rk)
wall(r, "st-n", "z", -19.15, -1, 52.15, X1, F, C, "concreteBlock", holes=(STORE,))
wall(r, "st-w", "x", 52.15, 1, Z0, -19.15, F, C, "concreteBlock")
wall(r, "st-e", "x", X1, -1, Z0, -19.15, F, C, "concreteBlock")
wall(r, "st-s", "z", Z0, 1, 52.15, X1, F, C, "concreteBlock", holes=(EXIT,))
r.solid("wall-room", (42.85, F, Z0), (43.15, C, -19.35))
r.solid("wall-store", (51.85, F, Z0), (52.15, C, -18.85))
doorway(r, "z", -10.03, 0.34, *ENTRY)
doorway(r, "z", -23.97, 0.34, *EXIT)
doorway(r, "z", -14, 0.3, *HATCH)
doorway(r, "z", -19, 0.3, *STORE)
doorway(r, "z", -19.5, 0.3, *ROOM, mat="steel")
for x in (41.4, 44.6, 50.6, 54.2):
    beam(r, "x", x, -13.85, Z1, C - 0.18, C, 0.1)
for x in (42.0, 48.4, 54.0):
    beam(r, "x", x, -18.85, -14.15, C - 0.18, C, 0.1)
beam(r, "z", -19.2, 43.15, 51.85, C - 0.2, C, 0.13)
run(r, [(X0, 2.68, -13.72), (X1, 2.68, -13.72)], 0.03, "cream")
run(r, [(X0, 2.6, -13.74), (X1, 2.6, -13.74)], 0.02, "cream")
run(r, [(X0, 2.7, -14.26), (X1, 2.7, -14.26)], 0.032, "lagging")
duct(r, (43.6, Z1 - 0.55), (43.6, -13.85), 2.4, 2.7, 0.36)
r.box("hood", (42.98, 2.0, -11.05), (44.22, 2.4, Z1), "steel", 0.02)

# ================================================================ the galley
def fronts(x0, x1, zf, face, n):
    """Cupboard doors along a counter."""
    w = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * w
        near, far = sorted((zf, zf + face * 0.02))
        r.box("front", (a + 0.012, F + 0.12, near), (a + w - 0.012, F + 0.78, far), "cream", 0.006, 0.7)
        k = a + w * (0.85 if i % 2 else 0.15)
        near, far = sorted((zf + face * 0.02, zf + face * 0.045))
        r.box("pull", (k - 0.012, F + 0.52, near), (k + 0.012, F + 0.66, far), "iron", 0.004, 0.5)

r.box("counter", (39.0, F + 0.1, -10.8), (42.9, F + 0.82, Z1), "cream", 0)
r.box("kick", (39.0, F, -10.74), (42.9, F + 0.1, Z1), "black", 0)
r.box("worktop", (38.95, F + 0.82, -10.86), (42.93, F + 0.86, Z1), "steel", 0.006, 1)
fronts(39.0, 42.9, -10.8, -1, 7)
r.solid("counter-n", (38.95, F, -10.86), (42.93, F + 0.9, Z1))
r.box("sink", (41.6, F + 0.861, -10.72), (42.4, F + 0.868, -10.34), "iron", 0.002, 1)
r.box("bowl", (41.65, F + 0.869, -10.68), (42.35, F + 0.871, -10.38), "darkiron", 0, 0.8)
r.tube("tap", [(42.0, F + 0.86, -10.28), (42.0, F + 1.16, -10.28), (42.0, F + 1.2, -10.4), (42.0, F + 1.1, -10.5)], 0.013, "iron", 0.8)
r.model("electric_stove", (43.6, F, -10.56), N, 1.0, anchor="floor", tris=5000)
r.solid("stove", (43.3, F, -10.9), (43.95, 1.05, Z1))
r.model("steel_frame_shelves_03", (45.4, F, -10.56), N, 0.78, anchor="floor", tris=3500)
for i, (m, k) in enumerate((("prop_pot", 0.9), ("prop_basket", 0.55), ("prop_food_cans", 1), ("prop_cardboard_box", 0.8), ("prop_food_cans", 1), ("prop_pot", 0.8), ("prop_bean_can", 1.2), ("prop_kettle", 0.9), ("prop_basket", 0.5))):
    r.model(m, (44.85 + (i % 3) * 0.5, F + (0.13, 0.565, 0.99)[i // 3], -10.5), N + 0.2 * (i % 2), k)
r.solid("dresser", (44.5, F, -10.95), (46.3, 2.0, Z1))
# The island where the shift note lies.
r.box("island", (40.0, F + 0.1, -12.42), (44.0, 0.86, -11.58), "dadoBlue", 0)
r.box("kick", (40.05, F, -12.36), (43.95, F + 0.1, -11.64), "black", 0)
r.box("island-top", (39.96, 0.86, -12.48), (44.04, 0.9, -11.52), "steel", 0.006, 1.2)
fronts(40.0, 44.0, -12.42, -1, 6)
fronts(40.0, 44.0, -11.58, 1, 6)
r.solid("island", (39.96, F, -12.48), (44.04, 0.92, -11.52))
K = F + 0.86
r.model("prop_pot", (43.55, 1.02, -10.55), 0.3)
r.model("prop_kettle", (43.65, 1.02, -10.3), 0.6, 0.9)
r.model("prop_microwave", (39.5, K, -10.5), N, 0.55)
r.model("jug_01", (41.2, K, -10.45), 1.1, 0.85, anchor="floor", tris=1200)
r.model("jug_01", (41.05, K, -10.6), 2.4, 0.85, anchor="floor", tris=1200)
r.model("bleach_bottle", (42.6, K, -10.32), 0.2, anchor="floor", tris=1000)
r.model("cleaner_tin_01", (42.72, K, -10.36), 0.4, anchor="floor", tris=800)
r.model("prop_bean_can", (40.4, 0.9, -12.0), 0.1)
r.model("prop_food_cans", (41.4, 0.9, -12.15), 0.2)
r.model("prop_pot", (42.6, 0.9, -12.05), 1.2)
r.model("prop_thermos", (43.1, 0.9, -11.8), 0.8)
r.model("long_life_food", (40.9, 0.9, -11.8), 0.1, anchor="floor", tris=2500)
r.box("board", (41.75, 0.9, -12.2), (42.2, 0.92, -11.9), "pale", 0.006, 1, turn=0.2)
shelf(r, "x", X0, 1, -13.5, -11.1, 1.65, 0.3)
shelf(r, "x", X0, 1, -13.5, -11.1, 2.1, 0.3)
rnd = random.Random(2)
for y in (1.65, 2.1):
    for i in range(7):
        z, k = -13.3 + i * 0.33, rnd.random()
        name, scale = (("prop_food_cans", 0.9) if k < 0.35 else ("prop_bean_can", 1) if k < 0.6 else ("prop_pot", 0.8) if k < 0.75 else ("prop_basket", 0.5))
        r.model(name, (X0 + 0.15, y, z), E + rnd.uniform(-0.4, 0.4), scale)
r.model("prop_metal_rack", (38.75, F, -12.3), E)
r.model("prop_wooden_crate", (38.72, F + 0.02, -12.9), 0.1, 0.9)
r.model("prop_cardboard_box", (38.7, F + 0.45, -12.9), 0.3)
r.solid("rack", (38.2, F, -13.4), (39.2, 1.1, -11.7))
r.model("prop_trash_can", (39.6, F, -13.45), 0.2, 0.8)
r.model("prop_trash_bag", (40.3, F, -13.4), 0.6)
r.model("painted_wooden_cabinet_02", (42.3, F, -13.55), 0, 0.92, anchor="floor")
r.solid("cupboard", (41.8, F, -13.85), (42.8, 2.4, -13.2))
r.sheet("menu", (43.5, 1.72, -13.842), (0.21, 0.297), "menu", wall=0, curl=0.012, weight=2)
r.sheet("rota", (43.8, 1.7, -13.842), (0.21, 0.297), "rota", wall=0, curl=0.012, weight=2, tilt=0.03)
r.clock((44.4, 2.15, -13.84), 0)
r.model("prop_extinguisher", (44.75, F, -13.6), 0)
# ================================================================== the mess
r.model("painted_wooden_table", (50.6, F, -12.55), 0, 0.98, anchor="floor", weight=1.1)
r.solid("table", (49.45, F, -13.1), (51.75, 0.95, -12.0))
M = F + 0.94
for x, z, a in ((49.9, -11.4, N + 0.1), (50.8, -11.35, N - 0.25), (51.4, -13.6, 0.2)):
    r.model("prop_chair", (x, F, z), a)
r.model("folding_wooden_stool", (49.7, F, -13.5), 0.4, anchor="floor", tris=2200)
r.model("jug_01", (50.1, M, -12.3), 1.0, 0.85, anchor="floor", tris=1200)
r.model("prop_bean_can", (50.9, M, -12.4), 0)
r.model("prop_thermos", (51.3, M, -12.7), 0)
r.model("prop_pot", (50.55, M, -12.65), 0.6)
r.model("prop_cigarettes", (50.2, M + 0.028, -12.75), 0.5, pitch=-E)
r.model("alarm_clock_01", (51.35, M, -12.25), N + 0.4, anchor="floor", tris=1600)
r.model("sofa_03", (56.0, F, -13.25), 0, 0.95, anchor="floor", tris=3000)
r.solid("sofa", (54.9, F, -13.85), (57.1, 0.95, -12.75))
r.model("round_wooden_table_01", (55.7, F, -11.8), 0, 0.62, anchor="floor", tris=2500)
r.solid("coffee-table", (55.3, F, -12.2), (56.1, 0.62, -11.4))
r.model("chess_set", (55.7, F + 0.5, -11.8), 0.4, 0.6, anchor="floor", tris=9000, weight=1.2)
r.model("painted_wooden_cabinet", (57.45, F, -11.6), W, 0.8, anchor="floor")
r.solid("tv-stand", (57.1, F, -12.15), (57.8, 1.1, -11.05))
r.model("Television_01", (57.45, F + 0.945, -11.6), W, 0.95, anchor="floor", weight=1.8)
r.model("wooden_bookshelf_worn", (53.6, F, -13.52), 0, 0.92, anchor="floor", tris=3000)
r.solid("books", (52.95, F, -13.85), (54.25, 2.0, -13.2))
for lv in range(5):
    r.model("book_encyclopedia_set_01", (53.45 + 0.1 * (lv % 2), F + 0.18 + lv * 0.325, -13.52), 0, 0.9, anchor="floor", tris=2200)
r.sheet("poster", (56.0, 1.85, -13.842), (0.62, 0.87), "travel", wall=0, weight=1.5)
r.model("dartboard", (57.78, 1.75, -13.0), W, anchor="wall", tris=1800, weight=3.0)
radiator(r, "z", Z1, -1, 51.4, 52.6, F + 0.1)
r.model("prop_boots", (49.4, F, -10.5), N)
r.model("prop_boots", (49.75, F, -10.5), N + 0.2)
r.box("rail", (49.3, 1.8, -10.225), (50.9, 1.88, Z1), "pale", 0.006)
coat(r, 49.65, 1.82, -10.23, N, "coat", 21, 0.98)
coat(r, 50.35, 1.82, -10.23, N, "rag", 25, 0.9)
r.box("mat", (47.2, F, -11.6), (48.8, F + 0.016, -10.4), "rag", 0.005)
papers(r, F, ((46.5, -11.6), (52.6, -12.2), (48.6, -13.2)), ("sheet", "menu", "form"), 5)

# ============================================================= the bunk room
r.model("bunk", (45.0, F, -23.2), 0)
r.model("bunk", (49.0, F, -23.2), 0)
r.solid("bunk-1", (43.95, F, Z0), (46.05, 1.9, -22.65))
r.solid("bunk-2", (47.95, F, Z0), (50.05, 1.9, -22.65))
r.model("painted_wooden_nightstand", (47.0, F, -23.45), 0, 0.95, anchor="floor")
r.model("Lantern_01", (47.0, F + 0.62, -23.45), 0.4, anchor="floor", tris=3000)
r.model("vintage_day_bed", (43.75, F, -20.9), E, 0.98, anchor="floor", tris=3500, weight=1.1)
r.solid("day-bed", (43.15, F, -21.95), (44.25, 0.9, -19.85))
r.model("old_bed_frame", (51.3, F, -21.0), W, 0.95, anchor="floor", tris=3000)
r.box("mattress", (50.45, F + 0.46, -21.42), (51.75, F + 0.6, -20.58), "linen", 0.05)
r.solid("frame", (50.35, F, -21.5), (51.85, 0.9, -20.5))
r.model("vintage_suitcase", (50.0, F, -20.2), 0.5, only="_02_", anchor="floor", tris=1800)
for i in range(4):
    r.model("locker_single", (38.55, F + 1.0, -18.55 + i * 0.71), E, weight=0.9)
r.solid("lockers", (38.2, F, -18.92), (38.9, 2.15, -16.05))
r.model("prop_cardboard_box", (38.6, 2.15, -17.2), 0.3)
r.model("vintage_suitcase", (38.6, 2.15, -18.2), E, only="_01_", anchor="floor", tris=1800)
r.model("painted_wooden_bench", (40.4, F, -14.5), N, anchor="floor")
r.solid("bench", (39.8, F, -14.85), (41.0, 0.8, -14.15))
r.model("prop_boots", (39.5, F, -14.45), N + 0.1)
r.model("painted_wooden_chair_01", (49.8, F, -15.2), N + 0.5, 1.0, anchor="floor", tris=2400, tint="#94836a")
r.solid("armchair", (49.3, F, -15.65), (50.3, 0.95, -14.65))
r.model("side_table_01", (50.75, F, -14.7), 0.1, anchor="floor", tris=1400)
r.model("vintage_oil_lamp", (50.75, F + 0.55, -14.7), 0.4, anchor="floor", tris=2500)
r.model("drawer_cabinet", (52.4, F, -14.45), N, 0.95, anchor="floor", tris=4500)
r.solid("drawers", (51.8, F, -14.8), (53.0, 1.95, -14.15))
r.model("barrel_stove", (48.6, F, -14.65), N, anchor="floor", tris=3500)
run(r, [(48.6, 0.98, -14.65), (48.6, 2.35, -14.65), (48.6, 2.35, -14.15)], 0.062, "darkiron")
r.solid("stove", (48.25, F, -15.0), (48.95, 1.05, -14.15))
r.model("prop_basket", (47.8, F, -14.5), 0.4)
r.box("board", (54.2, 1.2, -14.18), (55.8, 2.1, -14.15), "wood", 0.008)
r.sheet("cork", (55.0, 1.65, -14.184), (1.52, 0.82), "cork", wall=N, weight=0.6)
for k, x, y, t in (("rota", 55.45, 1.7, 0.03), ("letter", 55.1, 1.62, -0.05), ("travel", 54.7, 1.66, 0.04)):
    r.sheet(k, (x, y, -14.19), (0.21, 0.297), k, wall=N, curl=0.012, weight=2, tilt=t)
r.model("painted_wooden_cabinet", (57.4, F, -15.9), W, 0.95, anchor="floor")
r.solid("cabinet", (57.0, F, -16.5), (57.8, 1.35, -15.3))
r.model("prop_boombox", (57.4, F + 1.12, -15.9), W + 0.2, 0.8, tris=2500)
r.model("life_jacket", (57.78, 1.6, -17.4), W, 0.8, anchor="wall", tris=2500)
r.model("prop_wooden_crate", (52.6, F, -18.42), 0.1)
r.model("prop_ammo_crate", (53.55, F, -18.5), 0.0)
r.solid("crates", (52.1, F, -18.85), (54.0, 0.62, -18.05))
# Film night: the screen still up, the projector still plugged in, the
# stools as they were left.
r.model("projector_screen", (46.3, F, -18.7), E - 0.12, anchor="floor", tris=2200)
r.solid("screen", (45.75, F, -19.3), (46.75, 1.8, -18.1))
r.model("painted_wooden_nightstand", (50.0, F, -18.5), W, 0.95, anchor="floor")
r.model("filmstrip_projector_8mm", (50.0, F + 0.62, -18.5), W + 0.08, 1.15, anchor="floor", tris=4200, weight=1.5)
r.solid("projector", (49.7, F, -18.8), (50.3, 0.95, -18.2))
r.tube("flex", [(50.2, F + 0.64, -18.55), (50.33, 0.5, -18.6), (50.5, F + 0.006, -18.7), (51.6, F + 0.006, -18.35), (52.05, F + 0.006, -18.6), (52.3, F + 0.05, -18.9)], 0.006, "cable", 0.4, 5)
r.model("folding_wooden_stool", (48.55, F, -18.0), W + 0.3, anchor="floor", tris=1500)
r.model("folding_wooden_stool", (48.4, F, -19.05), W - 0.5, anchor="floor", tris=1500)
r.model("folding_wooden_stool", (49.05, F, -17.55), 0.7, anchor="floor", tris=1500, roll=E)
r.model("SchoolChair_01", (49.3, F, -19.15), W - 0.2, 0.86, anchor="floor", tris=2600)
r.model("prop_bean_can", (48.75, F, -18.4), 0.5)
# A game of chess, broken off. One chair went over backwards.
r.model("round_wooden_table_01", (54.7, F, -15.8), 0.3, 0.74, anchor="floor", tris=2400)
r.solid("chess", (54.25, F, -16.25), (55.15, 0.95, -15.35))
r.model("chess_set", (54.7, F + 0.74, -15.8), 0.12, 0.8, anchor="floor", tris=7000, weight=1.4)
r.model("prop_cigarettes", (54.32, F + 0.768, -15.65), 0.6, weight=1.4, pitch=-E)
r.model("prop_pencil_cup", (55.08, F + 0.74, -15.6), 0.4)
r.model("painted_wooden_chair_01", (54.75, F, -14.95), N + 0.2, 1.0, anchor="floor", tris=2400, tint="#94836a")
r.model("painted_wooden_chair_01", (53.65, F, -15.75), 0.25, 1.0, anchor="floor", tris=2400, pitch=-E, tint="#94836a")
# Table tennis, and the game that was never finished.
r.box("tt-top", (41.7, 0.9, -17.15), (44.3, 0.925, -15.70), "pipegreen", 0.004, 1)
for z in (-17.15, -15.73):
    r.box("tt-line", (41.7, 0.925, z), (44.3, 0.926, z + 0.03), "linen", 0, 0.6)
for x in (41.7, 44.27):
    r.box("tt-line", (x, 0.925, -17.15), (x + 0.03, 0.926, -15.70), "linen", 0, 0.6)
r.box("tt-line", (41.7, 0.925, -16.43), (44.3, 0.9262, -16.42), "linen", 0, 0.6)
r.box("tt-net", (42.997, 0.93, -17.25), (43.003, 1.07, -15.60), "darkiron", 0, 0.8)
r.box("tt-tape", (42.994, 1.065, -17.25), (43.006, 1.08, -15.60), "linen", 0, 0.8)
for x in (42.1, 43.9):
    for z in (-16.95, -15.90):
        r.tube("tt-leg", [(x - 0.1, F, z), (x, 0.9, z)], 0.02, "darkiron", 0.5, smooth_path=False)
    r.tube("tt-stay", [(x - 0.06, 0.45, -16.95), (x - 0.06, 0.45, -15.90)], 0.012, "darkiron", 0.4, smooth_path=False)
for x, z, a, m in ((42.2, -16.10, 0.4, "red"), (43.8, -16.70, 2.2, "black")):
    n = 18
    ring = [(x + 0.078 * math.cos(6.2832 * i / n), 0.936, z + 0.074 * math.sin(6.2832 * i / n)) for i in range(n)]
    ob = r.mesh("bat", [[(p, None) for p in ring]], m, 1.2)
    facing(ob, (x, 0, z))
    r._unwrap(ob)
    r.box("handle", (x + 0.06, 0.927, z - 0.013), (x + 0.17, 0.945, z + 0.013), "pale", 0.005, 1)
r.model("prop_bean_can", (44.1, 0.926, -16.00), 0.3)
r.solid("table-tennis", (41.7, F, -17.15), (44.3, 0.95, -15.70))
r.box("rug-back", (48.71, F, -17.29), (51.09, F + 0.008, -15.41), "rag", 0.003, 0.4)
r.sheet("rug", (49.9, F + 0.0095, -16.35), (2.4, 1.9), "rug", weight=1.0)
for x0, x1 in ((46.2, 46.55), (47.45, 47.8), (49.6, 49.95), (50.85, 51.2)):  # curtains
    n = 14
    faces = [[((x0 + (x1 - x0) * (i + a) / n, y, Z0 + 0.09 + 0.028 * math.sin((i + a) * 2.1)), None) for a, y in ((0, 1.0), (1, 1.0), (1, 2.36), (0, 2.36))] for i in range(n)]
    ob = r.mesh("curtain", faces, "curtain", 0.7, smooth=True)
    r._tidy(ob.data)
    r._unwrap(ob)
    if ob.data.polygons[0].normal.dot(P(0, 0, 1)) < 0:
        ob.data.flip_normals()
r.tube("rod", [(46.1, 2.37, Z0 + 0.09), (47.9, 2.37, Z0 + 0.09)], 0.012, "brass", 0.5, smooth_path=False)
r.tube("rod", [(49.5, 2.37, Z0 + 0.09), (51.3, 2.37, Z0 + 0.09)], 0.012, "brass", 0.5, smooth_path=False)
# A line of washing, forgotten: it sags between its hooks and each piece
# hangs over it in folds that open towards the hem.
SAG = lambda x: 2.34 - 0.26 * math.sin(math.pi * (x - 43.2) / 8.6)
LINE = lambda x: -19.7 - 0.1 * (x - 43.2) / 8.6
r.tube("line", [(43.2 + 8.6 * k / 14, SAG(43.2 + 8.6 * k / 14), LINE(43.2 + 8.6 * k / 14)) for k in range(15)], 0.0055, "linen", 0.3, 5)
for x in (43.2, 51.8):
    r.tube("hook", [(x, SAG(x), LINE(x)), (x, SAG(x) + 0.09, LINE(x)), (x, C, LINE(x))], 0.007, "iron", 0.3, 6, smooth_path=False)


def washing(x, wide, long, mat, seed, legs=False):
    """A towel, sheet or pair of long johns pegged along its top."""
    rnd = random.Random(seed)
    nx, ny = max(12, round(wide / 0.035)), 14
    p, q, folds = rnd.uniform(0, 6), rnd.uniform(0, 6), rnd.uniform(2.2, 3.4)
    pegs = [x - wide / 2 + 0.02, x + wide / 2 - 0.02] + ([x] if wide > 0.55 else [])

    def pt(i, j):
        u, v = i / nx, j / ny
        a = x - wide / 2 + wide * u
        # Cloth droops a little between its pegs and gathers towards them.
        near = min(abs(a - k) for k in pegs)
        top = SAG(a) - 0.004 - 0.05 * min(1, near / 0.2) ** 1.5
        swing = (0.008 + 0.05 * v**0.8) * math.sin(2 * math.pi * folds * u + p + 0.5 * v)
        swing += 0.018 * v * math.sin(4.1 * folds * u + q)
        narrow = 1 - 0.07 * v - (0.10 * v if legs else 0)
        hem = 0.025 * math.sin(3 * u + q) * v
        return (x + (a - x) * narrow, top - long * v * (1 - 0.02 * math.sin(6 * u + p)) + hem, LINE(a) + swing)

    keep = lambda i, j: not (legs and j > ny * 0.36 and abs((i + 0.5) / nx - 0.5) < 0.09)
    faces = [
        [(pt(i, j), None), (pt(i + 1, j), None), (pt(i + 1, j + 1), None), (pt(i, j + 1), None)]
        for i in range(nx) for j in range(ny) if keep(i, j)
    ]
    for side in (-1, 1):
        ob = r.mesh("washing", faces, mat, 1.0, smooth=True)
        r._tidy(ob.data)
        # Each face looks away from the cloth's other side.
        if sum(f.normal.dot(P(0, 0, side)) for f in ob.data.polygons) < 0:
            ob.data.flip_normals()
        r._unwrap(ob)
        ob.data.transform(Matrix.Translation(P(0, 0, 0.004 * side)))
    for k in pegs:
        r.box("peg", (k - 0.006, SAG(k) - 0.045, LINE(k) - 0.012), (k + 0.006, SAG(k) + 0.03, LINE(k) + 0.012), "pale", 0.002, 0.4)


for k, (x, wide, long, mat, legs) in enumerate(((44.5, 0.42, 1.0, "linen", True), (45.25, 0.36, 0.5, "rag", False), (46.35, 0.95, 0.72, "blanket", False), (47.35, 0.12, 0.34, "coat", False), (47.55, 0.12, 0.36, "coat", False), (48.7, 0.78, 0.95, "linen", False), (49.75, 0.34, 0.46, "rag", False))):
    washing(x, wide, long, mat, 40 + k, legs)
papers(r, F, ((46.8, -17.0), (42.4, -16.4), (54.6, -16.6), (48.2, -20.8)), ("letter", "sheet", "form"), 15)
r.model("prop_boots", (46.5, F, -22.2), 0.5)

# ========================================================== the private room
r.model("bunk", (41.0, F, -23.2), 0)
r.solid("bunk-0", (39.95, F, Z0), (42.05, 1.9, -22.65))
r.model("wooden_table_02", (38.65, F, -21.3), E, anchor="floor", weight=1.2)
r.solid("writing-table", (38.2, F, -21.9), (39.1, 0.95, -20.7))
r.model("SchoolChair_01", (39.45, F, -21.3), W + 0.4, 0.86, anchor="floor", tris=2600)
r.sheet("letter", (38.7, F + 0.803, -21.25), (0.21, 0.297), "letter", yaw=E + 0.2, curl=0.008, weight=2.2)
r.model("vintage_oil_lamp", (38.5, F + 0.8, -21.65), 0.2, anchor="floor", tris=2500)
r.model("painted_wooden_cabinet_02", (42.4, F, -20.6), W, 0.85, anchor="floor")
r.solid("wardrobe", (42.1, F, -21.1), (42.85, 2.3, -20.1))
r.sheet("poster", (X0 + 0.012, 1.8, -22.6), (0.6, 0.84), "travel", wall=E, weight=1.5)
r.sheet("photo", (X0 + 0.012, 1.6, -21.1), (0.21, 0.297), "calendar", wall=E, weight=1.8, tilt=0.05)
r.model("vintage_suitcase", (40.9, F, -20.0), 0.5, only="_01_", anchor="floor", tris=1800)

# ================================================================== the store
rack_shelves(r, 52.45, -20.0, E, 120, 0.5, stores=True)
rack_shelves(r, 52.45, -21.15, E, 121, 0.5, stores=True)
rack_shelves(r, 52.45, -22.3, E, 122, 0.5, stores=True)
r.solid("store-w", (52.15, F, -22.95), (52.75, 2.2, -19.4))
rack_shelves(r, 55.75, -23.5, 0, 123, 0.5, stores=True)
rack_shelves(r, 57.0, -23.5, 0, 124, 0.5, stores=True)
r.solid("store-s", (55.15, F, Z0), (57.8, 2.2, -23.2))
r.model("prop_wooden_crate", (57.3, F, -20.4), E)
r.solid("key-crate", (56.95, F, -20.75), (57.7, 0.62, -20.05))
r.model("prop_wooden_crate", (57.35, F, -22.3), 0.1)
r.model("prop_cardboard_box", (57.3, F + 0.46, -22.35), 0.5)
r.model("old_military_crate", (53.9, F, -19.5), 0, 0.8, only="_b$", anchor="floor", tris=2500)
r.model("sledgehammer_01", (54.95, F, -19.25), 0, anchor="floor", tris=900)
r.model("prop_ammo_crate", (57.2, F, -21.4), W)

LAMPS = [(41.6, C, -12.0, 0), (48.0, C, -12.0, 0), (54.6, C, -12.2, 0), (40.4, C, -16.8, 0), (45.6, C, -16.8, 0), (51.2, C, -16.8, 0), (56.2, C, -16.6, E), (47.6, C, -21.2, 0), (40.6, C, -21.4, 0), (55.0, C, -21.4, 0)]
strip_lights(r, LAMPS, 52, (1, 0.93, 0.8))
r.scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.035, 0.07, 1)
bulkhead(r, 46.0, 2.62, -13.84, 0, 4, (1, 0.16, 0.08))
bulkhead(r, 57.79, 2.3, -10.8, W, 5)
bulkhead(r, 38.21, 2.35, -15.2, E, 5)
bulkhead(r, 57.79, 2.35, -21.5, W, 6)
bulkhead(r, 42.84, 2.3, -22.2, W, 4)
r.light("battery", "POINT", (50.75, F + 0.78, -14.72), 5, (1, 0.55, 0.2), 0.03)
r.light("battery", "POINT", (47.0, F + 0.82, -23.45), 4, (1, 0.55, 0.2), 0.03)
for x, k in ((42.0, 8), (52.0, 7), (55.0, 9)):
    moon(r, "battery", x, 1.75, -10.02, N, power=k)
for x, k in ((41.4, 8), (47.0, 5), (50.4, 7)):
    moon(r, "battery", x, 1.75, -23.98, 0, power=k)
r.light("battery", "AREA", (54.0, 1.4, -24.4), 14, (0.45, 0.62, 1), 1.9, 2.3, aim=(54.0, 1.0, -20))

VIEWS = (
    ("galley", (47.4, 1.72, -11.2), (40.0, 1.0, -11.8), True), ("mess", (47.0, 1.72, -11.0), (56.0, 1.0, -12.8), True),
    ("bunks", (52.5, 1.72, -15.4), (44.5, 1.0, -21.0), True), ("west", (50.5, 1.72, -18.4), (39.5, 1.2, -16.0), True),
    ("room", (39.6, 1.72, -20.0), (41.2, 1.0, -23.0), True), ("store", (56.5, 1.72, -19.5), (54.0, 0.9, -23.0), True),
    ("east", (47.0, 1.72, -17.5), (57.0, 1.2, -16.0), True), ("dark", (47.4, 1.72, -11.2), (40.0, 1.0, -11.8), False),
)
finish(r, out, mode, VIEWS)
