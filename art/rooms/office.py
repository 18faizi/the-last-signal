"""office.py MODELS OUT MODE: the supervisor's office."""
import math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from fittings import *
from roomkit import P, Room, finish

F, C = 0.15, 2.85
X0, X1, Z0, Z1 = 20.2, 30.45, -21.8, -12.2
models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)
palette(r, "plaster", "dadoBrown", "stripe", "ceiling", "steel", "galvanised", "floorWood")
for name in ("sectors", "spines", "rota", "order", "poster", "form", "sheet", "grid", "sticky", "calendar", "plan", "letter", "roster", "cork", "clock"):
    r.flat(name, "#ffffff", 0.85, 0, f"{out}/prints/{name}.png")

r.flat("carpet", "#54291f", 0.98)
r.flat("carpetedge", "#8a7350", 0.98)
DOOR = (23.0, 24.2, F, 2.4)
r.panel("floor", "y", F, 1, X0, X1, Z0, Z1, "floorWood")
r.panel("ceil", "y", C, -1, X0, X1, Z0, Z1, "ceiling")
WW = window(r, "x", X0, 1, -18.5, 1.75, blind=0.4)
WN = window(r, "z", Z1, -1, 27.0, 1.75, w=1.7, blind=0.3)
kw = dict(finish="plaster", dado="dadoBrown", high=1.1)
wall(r, "s", "z", Z0, 1, X0, X1, F, C, holes=(DOOR,), **kw)
wall(r, "n", "z", Z1, -1, X0, X1, F, C, holes=(WN,), **kw)
wall(r, "w", "x", X0, 1, Z0, Z1, F, C, holes=(WW,), **kw)
wall(r, "e", "x", X1, -1, Z0, Z1, F, C, **kw)
r.solid("partition", (X1, F, Z0), (X1 + 0.3, C, Z1))
doorway(r, "z", -21.98, 0.36, *DOOR, mat="wood")
# Panelling strips over the dado, a picture rail, and pipes that spoil both.
for u in range(21, 31):
    for z, s, skip in ((Z1, -1, ()), (Z0, 1, (23, 24))):
        if u not in skip:
            bar(r, "z", z, z + s * 0.018, u - 0.03, u + 0.03, F + 0.11, F + 1.1, "wood", 0.004, 0.5)
for u in range(-21, -12):
    for x, s in ((X0, 1), (X1, -1)):
        bar(r, "x", x, x + s * 0.018, u - 0.03, u + 0.03, F + 0.11, F + 1.1, "wood", 0.004, 0.5)
for z, s in ((Z1, -1), (Z0, 1)):
    bar(r, "z", z, z + s * 0.024, X0, X1, 2.5, 2.545, "wood", 0.006, 0.6)
for x, s in ((X0, 1), (X1, -1)):
    bar(r, "x", x, x + s * 0.024, Z0, Z1, 2.5, 2.545, "wood", 0.006, 0.6)
for z in (-15.4, -18.6):
    beam(r, "z", z, X0, X1, C - 0.18, C, 0.12)
run(r, [(X0, 2.68, -21.7), (X1, 2.68, -21.7)], 0.03, "cream")
run(r, [(20.3, F, -12.35), (20.3, C, -12.35)], 0.035, "cream")
radiator(r, "z", Z1, -1, 26.3, 27.7, F + 0.1)
radiator(r, "x", X0, 1, -19.1, -17.9, F + 0.1)

# The desk, facing the door, with the rug it stands on.
r.box("rug", (24.7, F, -17.9), (29.4, F + 0.012, -13.6), "carpet", 0.004, 1)
r.box("rug-edge", (24.85, F + 0.0125, -17.75), (29.25, F + 0.0135, -13.75), "mustard", 0, 0.9)
r.box("rug-field", (25.0, F + 0.0135, -17.6), (29.1, F + 0.0145, -13.9), "carpet", 0, 1)
r.model("desk_supervisor", (27, 0.45 + 0.012, -15), N, weight=1.5)
r.solid("desk", (25.5, F, -15.75), (28.5, 0.92, -14.25))
D = 0.912
# Green linoleum, faded and scuffed; the file's own top is next to black.
r.surface("lino", "paint", 1.3, "#7c927f", 0.75)
r.box("lino", (25.53, D - 0.012, -15.72), (28.47, D + 0.0004, -14.28), "lino", 0.002, 1.4)
r.model("mid_century_lounge_chair", (27.2, F, -13.35), N, 0.86, anchor="floor", tris=3500)
# A writing surface of green leather, worn at the edge, in a wooden border.
r.flat("leather", "#30463b", 0.55)
r.box("border", (26.35, D - 0.001, -15.42), (27.65, D + 0.004, -14.68), "wood", 0.002, 1.2)
r.box("pad", (26.38, D, -15.39), (27.62, D + 0.006, -14.71), "leather", 0.002, 1.6)
r.model("prop_desk_lamp", (25.85, D, -14.65), 2.4, weight=1.3)
r.model("telephone", (28.2, D, -15.1), N, weight=1.3, drop=("cord",))
r.model("prop_binder_closed", (26.55, D, -15.35), 2.8, 1.1, weight=1.3)
r.model("prop_binder_open", (28.0, D, -14.72), N, 1.1, weight=1.5)
r.model("prop_pencil_cup", (28.3, D, -14.55), 0, weight=1.2)
r.model("prop_a4_stack", (26.1, D, -15.35), 0.3, weight=1.3)
r.model("prop_stapler", (27.75, D, -15.4), 0.8, weight=1.2)
r.model("alarm_clock_01", (26.85, D, -15.45), 0.2 + N, anchor="floor", tris=1600)
r.sheet("letter", (27.35, D + 0.0085, -14.92), (0.21, 0.297), "letter", yaw=N - 0.2, curl=0.008, weight=2)
r.sheet("sectors", (26.75, D + 0.0075, -15.05), (0.62, 0.39), "sectors", yaw=N + 0.1, weight=1.6)
r.model("jug_01", (27.5, D, -15.55), 1.0, 0.8, anchor="floor", tris=1200)
r.model("painted_wooden_chair_01", (26.0, F, -17.2), 0.25, 1.0, anchor="floor", tris=2400, tint="#8a765a")
r.model("painted_wooden_chair_01", (28.1, F, -17.3), -0.3, 1.0, anchor="floor", tris=2400, tint="#8a765a")
r.solid("chair-1", (25.7, F, -17.6), (26.4, 0.95, -16.85))
r.solid("chair-2", (27.7, F, -17.7), (28.5, 0.95, -16.9))
r.model("prop_trash_can", (28.95, F, -14.5), 1, 0.6)
r.sheet("crumpled", (28.7, F + 0.02, -14.9), (0.18, 0.2), "sheet", yaw=0.7, curl=0.05, weight=1)
# North wall behind the desk: the big sector chart, plan, certificates.
r.box("frame", (23.05, 1.3, Z1 - 0.03), (25.15, 2.42, Z1), "wood", 0.01)
r.sheet("sectors", (24.1, 1.86, Z1 - 0.034), (1.62, 1.03), "sectors", wall=N, weight=2)
r.box("frame", (28.45, 1.35, Z1 - 0.025), (30.0, 2.4, Z1), "wood", 0.01)
r.sheet("plan", (29.22, 1.875, Z1 - 0.029), (1.38, 0.944), "plan", wall=N, weight=1.8)
r.model("vintage_cabinet_01", (21.45, F, -12.6), N, 0.98, anchor="floor", tris=3500)
r.solid("cabinet", (20.4, F, -12.95), (22.5, 2.3, Z1))
# West wall: bookshelves and the reading corner.
for i, z in enumerate((-14.0, -15.4)):
    r.model("wooden_bookshelf_worn", (20.52, F, z), E, 0.98, anchor="floor", tris=3000)
    for lv in range(5):
        y = F + 0.19 + lv * 0.345
        if (i + lv) % 3:
            r.model("book_encyclopedia_set_01", (20.52, y, z + 0.28), E, 0.95, anchor="floor", tris=2200)
        else:
            files(r, lv * 5 + i, (20.65, y, z + 0.27), E, 0.5, 0.29)
        if (lv, i) not in ((2, 0), (3, 1)):
            files(r, lv * 3 + i * 7 + 2, (20.65, y, z - 0.28), E, 0.5, 0.29)
r.solid("books", (20.2, F, -16.1), (20.85, 2.2, -13.3))
r.model("sofa_02", (21.2, F, -20.3), E, anchor="floor", tris=2700, weight=1.1)
r.solid("sofa", (20.7, F, -21.3), (21.65, 0.9, -19.3))
r.model("side_table_01", (20.6, F, -18.75), 0.1, anchor="floor", tris=1400)
r.model("round_wooden_table_01", (22.5, F, -19.2), 0, 0.55, anchor="floor", tris=2500)
r.solid("low-table", (22.12, F, -19.58), (22.88, 0.58, -18.82))
r.model("chess_set", (22.5, F + 0.45, -19.2), 0.3, 0.55, anchor="floor", tris=7000, weight=1.2)
# East partition: safe, filing, radio; a coat still on its stand.
r.model("wall_safe", (X1 - 0.12, 1.5, -15), W)
for i in range(3):
    r.model("filing_tall", (30.1, F + 0.75, -19.9 + i * 0.56), W)
r.solid("filing", (29.7, F, -20.2), (30.45, 1.7, -18.45))
r.model("prop_a4_stack", (30.1, F + 1.5, -19.3), 0.4)
r.model("prop_cardboard_box", (30.1, F + 1.5, -19.85), 0.2)
r.model("prop_transceiver", (30.0, F + 0.98, -17.05), W, weight=1.2, tris=5000)
r.model("painted_wooden_cabinet", (30.1, F, -17.1), W, 0.83, anchor="floor")
r.solid("radio", (29.75, F, -17.6), (30.45, 1.15, -16.6))
r.model("barrel_stove", (29.9, F, -21.2), W, anchor="floor", tris=3500)
run(r, [(29.9, 0.98, -21.2), (29.9, 2.3, -21.2), (30.45, 2.3, -21.2)], 0.062, "darkiron")
r.solid("stove", (29.55, F, -21.6), (30.3, 1.05, -20.85))
r.sheet("roster", (30.435, 1.75, -13.6), (0.5, 0.7), "roster", wall=W, weight=1.5)
r.sheet("order", (25.0, 1.65, Z0 + 0.012), (0.21, 0.297), "order", wall=0, weight=1.8)
r.sheet("calendar", (26.2, 1.7, Z0 + 0.012), (0.36, 0.443), "calendar", wall=0, curl=0.01, weight=1.6)
r.clock((27.8, 2.1, Z0 + 0.012), 0, 1.15)
r.model("vintage_wooden_drawer_01", (27.6, F, -21.4), 0, 0.72, anchor="floor")
r.solid("drawers", (26.95, F, Z0), (28.25, 0.95, -21.0))
r.model("prop_boombox", (27.9, F + 0.785, -21.45), 0.2, 0.8, tris=2500)
r.model("vintage_oil_lamp", (27.2, F + 0.785, -21.4), 0.1, anchor="floor", tris=2500)
for i in range(3):
    r.tube("hook", [(22.0 + i * 0.3, 1.86, Z0 + 0.01), (22.0 + i * 0.3, 1.82, Z0 + 0.08), (22.0 + i * 0.3, 1.88, Z0 + 0.1)], 0.007, "brass", 0.4)
coat(r, 22.3, 1.84, Z0 + 0.02, 0, "coat", 44, 1.0)
r.model("prop_hat", (22.0, 1.86, Z0 + 0.12), 0.3)
switch(r, "z", Z0, 1, 24.5, 1.35)
papers(r, F, ((24.2, -18.4), (25.3, -19.6), (23.4, -16.3), (29.0, -18.4), (26.6, -18.7), (24.4, -14.6)), ("form", "grid", "letter", "sheet"), 22)

strip_lights(r, [(27, C, -17.4, 0), (23.0, C, -17.4, 0)], 58, (1, 0.9, 0.72))
r.scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.035, 0.07, 1)
r.light("battery", "SPOT", (26.15, D + 0.5, -14.78), 20, (1, 0.6, 0.27), 0.03, aim=(26.45, D, -14.95), cone=2.1)
r.light("battery", "POINT", (27.2, F + 1.02, -21.38), 5, (1, 0.55, 0.2), 0.03)
r.light("battery", "POINT", (29.62, F + 0.4, -21.2), 3, (1, 0.35, 0.1), 0.05)
moon(r, "battery", 20.02, 1.75, -18.5, E, power=9)
moon(r, "battery", 27.0, 1.75, -12.02, N, 1.6, power=10)

VIEWS = (
    ("desk", (23.8, 1.72, -20.2), (27.3, 1.0, -14.5), True), ("behind", (28.9, 1.72, -13.4), (22.5, 1.0, -19.5), True),
    ("east", (24.0, 1.72, -15.0), (30.4, 1.1, -19.0), True), ("dark", (23.8, 1.72, -20.2), (27.3, 1.0, -14.5), False),
)
finish(r, out, mode, VIEWS)
