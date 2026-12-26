"""control.py MODELS OUT MODE: lobby, control room, duty office and archive."""
import math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from fittings import *
from roomkit import P, Room, finish

F, C = 0.15, 2.85
X0, X1 = -9.8, 9.8
models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)
palette(r, "plaster", "wallPeel", "dadoPeel", "dadoGreen", "dadoBrown", "stripe", "ceiling", "steel", "galvanised", "floorCheck", "floorWorn", "treadPlate")
for name in ("sectors", "chalk", "spines", "status", "rota", "order", "plan", "poster", "form", "sheet", "grid", "sticky", "calendar", "cork", "roster", "letter", "travel", "dials", "clock", "clock_gmt", "clock_msk"):
    r.flat(name, "#ffffff", 0.85, 0, f"{out}/prints/{name}.png")

# ================================================================ the shell
ENTRY = (0.0, 1.12, F, 2.45)
HALL = (-1.0, 1.0, F, 2.5)   # lobby to control room
ARCH = (5.0, 6.02, F, 2.25)  # archive door
STAIR = (3.6, 7.6, 12.2, 14.2)
WELL = (-8.6, -4.6, 25.35, 26.8)

r.panel("lobby-floor", "y", F, 1, X0, X1, 12.2, 15.85, "floorWorn")
r.panel("sill", "y", F, 1, HALL[0], HALL[1], 15.85, 16.15, "floorWorn")
r.panel("room-floor", "y", F, 1, X0, X1, 16.15, 19.85, "floorCheck")
r.panel("room-floor", "y", F, 1, X0, -0.15, 19.85, 26.8, "floorCheck")
r.panel("sill", "y", F, 1, ARCH[0], ARCH[1], 19.85, 20.15, "floorCheck")
r.panel("arch-floor", "y", F, 1, 0.15, X1, 20.15, 26.8, "floorWorn")
r.panel("lobby-ceil", "y", C, -1, X0, X1, 12.2, 15.85, "ceiling", (STAIR,))
r.panel("room-ceil", "y", C, -1, X0, X1, 16.15, 19.85, "ceiling")
r.panel("room-ceil", "y", C, -1, X0, -0.15, 19.85, 26.8, "ceiling", (WELL,))
r.panel("arch-ceil", "y", C, -1, 0.15, X1, 20.15, 26.8, "ceiling")
for name, (a0, a1, b0, b1), ends in (("stair", STAIR, "x1z1"), ("well", WELL, "z0x1")):
    for axis, at, sign, lo, hi in (("x", a0, 1, b0, b1), ("x", a1, -1, b0, b1), ("z", b0, 1, a0, a1), ("z", b1, -1, a0, a1)):
        r.panel(f"{name}-edge", axis, at, sign, lo, hi, C, 3.15, "ceiling")

W1 = window(r, "z", 12.2, 1, -7.4, 1.75, blind=0.55)
W2 = window(r, "z", 12.2, 1, -4.6, 1.75, blind=0.3)
W3 = window(r, "z", 12.2, 1, 6.0, 1.75, blind=0.0)
kw = dict(finish="plaster", dado="dadoGreen")
wall(r, "lob-s", "z", 12.2, 1, X0, X1, F, C, holes=(ENTRY, W1, W2, W3), **kw)
wall(r, "lob-n", "z", 15.85, -1, X0, X1, F, C, holes=(HALL,), **kw)
wall(r, "lob-w", "x", X0, 1, 12.2, 15.85, F, C, holes=(), **kw)
wall(r, "lob-e", "x", X1, -1, 12.2, 15.85, F, C, holes=(), **kw)
wall(r, "ctl-s", "z", 16.15, 1, X0, X1, F, C, holes=(HALL,), **kw)
wall(r, "ctl-w", "x", X0, 1, 16.15, 26.8, F, C, finish="wallPeel", dado="dadoPeel")
wall(r, "ctl-n", "z", 26.8, -1, X0, -0.15, F, C, finish="wallPeel", dado="dadoPeel")
wall(r, "ctl-e", "x", -0.15, -1, 19.85, 26.8, F, C, **kw)
wall(r, "duty-n", "z", 19.85, -1, -0.15, X1, F, C, holes=(ARCH,), **kw)
wall(r, "duty-e", "x", X1, -1, 16.15, 19.85, F, C, **kw)
ak = dict(finish="wallPeel", dado="dadoBrown")
wall(r, "arc-s", "z", 20.15, 1, 0.15, X1, F, C, holes=(ARCH,), **ak)
wall(r, "arc-w", "x", 0.15, 1, 20.15, 26.8, F, C, **ak)
wall(r, "arc-n", "z", 26.8, -1, 0.15, X1, F, C, **ak)
wall(r, "arc-e", "x", X1, -1, 20.15, 26.8, F, C, **ak)
doorway(r, "z", 12.03, 0.34, *ENTRY)
doorway(r, "z", 16, 0.3, *HALL, mat="steel")
doorway(r, "z", 20, 0.3, *ARCH)

# Beams, column and services overhead.
for z in (18.95, 21.9, 24.75):
    beam(r, "z", z, X0, -0.15, C - 0.2, C, 0.12)
for x in (4.0, 8.0):
    beam(r, "x", x, 16.15, 19.85, C - 0.2, C, 0.12)
beam(r, "x", 3.4, 20.15, 26.8, C - 0.2, C, 0.12)
beam(r, "x", 6.8, 20.15, 26.8, C - 0.2, C, 0.12)
for x in (-6.0, -2.6, 2.6):
    beam(r, "x", x, 12.2, 15.85, C - 0.18, C, 0.11)
column(r, -9.55, 21.0, F, C, 0.2)
duct(r, (-0.75, 16.15), (-0.75, 26.8), 2.36, 2.68, 0.5, grilles=(18.0, 22.4, 25.6))
duct(r, (-0.45, 18.55), (9.8, 18.55), 2.38, 2.64, 0.36, grilles=(2.6, 6.2))
tray(r, (X0, 23.95), (-1.05, 23.95), 2.34, C, 0.34, 8, 2)
tray(r, (-9.45, 16.2), (-9.45, 23.8), 2.38, C, 0.26, 6, 5)
tray(r, (0.4, 20.75), (9.8, 20.75), 2.42, C, 0.2, 3, 9)
run(r, [(X0, 2.72, 26.72), (-0.2, 2.72, 26.72)], 0.03, "cream")
run(r, [(X0, 2.62, 26.71), (-0.2, 2.62, 26.71)], 0.022, "pipegreen")
run(r, [(X0 + 0.08, 0.28, 19.4), (X0 + 0.08, 0.28, 16.23), (-1.3, 0.28, 16.23)], 0.022, "cream")
run(r, [(9.72, 2.7, 12.3), (9.72, 2.7, 15.8)], 0.04, "lagging")
run(r, [(X0 + 0.1, 2.68, 12.3), (X0 + 0.1, 2.68, 15.75), (2.4, 2.68, 15.75)], 0.028, "cream")
run(r, [(1.25, F, 16.24), (1.25, C, 16.24)], 0.03, "cream")
run(r, [(9.7, 2.66, 16.3), (9.7, 2.66, 19.7)], 0.03, "cream")
run(r, [(0.24, 2.7, 26.7), (9.7, 2.7, 26.7)], 0.035, "lagging")
r.tube("drops", [(-9.7, 2.4, 22.05), (-9.72, 2.25, 22.02), (-9.72, 2.1, 22.0)], 0.02, "cable", 0.4)
r.tube("drops", [(-9.6, 2.4, 21.85), (-9.7, 2.28, 21.9), (-9.72, 2.1, 21.9)], 0.014, "cablegrey", 0.4)
for i, z in enumerate((17.75, 17.9, 18.05, 18.2)):
    r.tube("riser", [(-9.72, 2.2, z), (-9.72, 2.4, z)], 0.017, "iron", 0.4, smooth_path=False)

# =============================================================== the lobby
flight(r, 3.6, F, 13.2, 1.8, rail=1)
r.solid("stair-side", (4.9, F, 14.02), (7.6, 2.0, 14.14))
r.box("landing", (7.55, 3.1, 12.2), (7.65, 3.15, 14.2), "treadPlate")
radiator(r, "z", 12.2, 1, -8.0, -6.9, F + 0.12)
radiator(r, "z", 12.2, 1, -5.2, -4.1, F + 0.12)
r.solid("radiators", (-8.1, F, 12.2), (-3.9, 1.0, 12.42))
# Door mat, wet boots and what people dropped coming in.
r.box("mat", (-0.35, F, 12.35), (1.45, F + 0.018, 13.35), "rag", 0.006)
r.model("rubber_boots", (2.05, F, 12.5), N + 0.2, only="dirt", tris=2600, anchor="floor")
r.model("prop_boots", (-1.0, F, 12.5), N)
r.model("prop_boots", (-1.42, F, 12.48), N - 0.2)
# Coat rail with the parkas still on it.
r.box("rail", (-3.7, 1.86, 12.2), (-0.7, 1.95, 12.225), "pale", 0.006)
for i in range(9):
    x = -3.5 + i * 0.33
    r.tube("hook", [(x, 1.9, 12.22), (x, 1.87, 12.29), (x, 1.93, 12.31)], 0.007, "brass", 0.4)
coat(r, -3.17, 1.88, 12.23, 0, "coat", 3)
coat(r, -2.5, 1.88, 12.23, 0, "red", 8, 0.88)
coat(r, -1.52, 1.88, 12.23, 0, "coat", 12, 1.0)
r.model("prop_hat", (-1.85, 1.9, 12.34), 0.4)
r.solid("coats", (-3.6, F, 12.2), (-1.1, 1.9, 12.5))
# Waiting bench, notices, lost property.
r.model("painted_wooden_bench", (-7.2, F, 15.55), N, anchor="floor", tint="#9c8f7c")
r.model("painted_wooden_bench", (-5.9, F, 15.56), N + 0.04, anchor="floor", tint="#9c8f7c")
r.solid("bench", (-7.85, F, 15.25), (-5.25, 0.75, 15.85))
r.model("vintage_suitcase", (-5.0, F, 15.55), N + 0.35, only="_02_", anchor="floor", tris=1800)
r.model("vintage_suitcase", (-8.35, F, 15.5), N - 0.3, only="_01_", anchor="floor", tris=1800)
r.box("board", (-4.3, 1.25, 15.82), (-2.5, 2.25, 15.85), "wood", 0.008)
r.sheet("cork", (-3.4, 1.75, 15.816), (1.72, 0.92), "cork", wall=N, weight=0.6)
for k, x, y, t in (("rota", -3.95, 1.8, 0.03), ("order", -3.6, 1.74, -0.04), ("calendar", -3.2, 1.8, 0.02), ("sheet", -2.86, 1.7, 0.07), ("sticky", -2.75, 2.06, -0.1)):
    r.sheet(k, (x, y, 15.81), (0.09, 0.09) if k == "sticky" else (0.33, 0.406) if k == "calendar" else (0.21, 0.297), k, wall=N, curl=0.014, weight=2, tilt=t)
r.sheet("plan", (2.05, 1.72, 15.838), (1.1, 0.752), "plan", wall=N, weight=1.8)
r.sheet("poster", (9.788, 1.8, 14.9), (0.62, 0.868), "poster", wall=W, weight=2.6)
r.clock((-1.85, 2.2, 15.84), N)
r.model("prop_extinguisher", (1.35, F, 15.62), N)
r.model("prop_fire_alarm", (1.35, 1.5, 15.84), N)
# Lockers and parcels at the west end; stores below and beside the stairs.
for i in range(3):
    r.model("locker_single", (-9.48, F + 1.0, 13.42 + i * 0.71), E, weight=0.9)
r.solid("lockers", (-9.8, F, 13.05), (-9.15, 2.15, 15.2))
r.model("prop_wooden_crate", (-9.2, F, 12.65), 0.1)
r.model("prop_cardboard_box", (-9.35, F, 15.35), 0.3)
r.model("prop_cardboard_box", (-9.3, F + 0.33, 15.4), 0.75, 0.85)
r.solid("parcels", (-9.6, F, 12.2), (-8.4, 0.65, 12.95))
r.model("hand_truck", (8.95, F, 15.35), N - 0.5, anchor="floor", tris=5000)
r.model("prop_wooden_crate", (9.2, F, 12.8), 0.05)
r.model("prop_wooden_crate", (9.15, F + 0.46, 12.85), 0.25)
r.model("prop_ammo_crate", (8.2, F, 12.5), 0.0)
r.solid("crates", (7.75, F, 12.2), (9.8, 1.0, 13.4))
r.model("prop_wooden_crate", (6.75, F, 13.0), 0.0)
r.model("prop_cardboard_box", (6.2, F, 13.3), 1.2)
r.model("prop_cardboard_box", (6.3, F + 0.33, 13.25), 1.5, 0.8)
r.model("prop_barrel", (7.25, F, 13.75), 1.0)
r.model("prop_ladder", (9.7, F, 14.0), W, pitch=0.0)
r.model("rusted_spade_01", (2.55, F, 12.32), 0.2, anchor="floor", pitch=0.12, tris=1500)
r.model("prop_broom", (2.85, F, 12.3), 0.1, roll=0.07)
r.model("prop_trash_can", (2.6, F, 15.35), 0.2, 0.7)
switch(r, "z", 12.2, 1, 1.4, 1.35)

# ======================================================== the control room
D = F + 0.755  # desk tops, 0.95 scale
for x in (-5.0, -3.0):
    r.model("metal_office_desk", (x, F, 18.0), 0, 1.0, weight=1.3, drop=("tray",), tint="#8d897c")
r.solid("comms-desk", (-6.0, F, 17.52), (-2.0, 0.94, 18.48))
T = F + 0.79
# The set-up along the back of the desk, in a wooden frame.
r.box("bench-back", (-6.0, T, 17.5), (-2.0, T + 0.035, 17.62), "wood", 0.006)
r.box("bench-top", (-6.0, T + 0.44, 17.5), (-2.0, T + 0.47, 17.86), "wood", 0.006)
for x in (-6.0, -4.66, -3.32, -2.03):
    r.box("bench-post", (x, T, 17.5), (x + 0.03, T + 0.45, 17.86), "wood", 0.004)
r.box("bench-panel", (-5.98, T, 17.5), (-2.02, T + 0.45, 17.512), "wood")
r.model("prop_transceiver", (-5.42, T, 17.86), 0.0, weight=1.4, tris=5000)
r.model("prop_instrument", (-4.95, T + 0.01, 17.74), 0.0, 0.95, weight=1.2)
r.model("Television_01", (-3.95, T, 17.82), 0.0, 0.92, anchor="floor", weight=2.0)
r.model("prop_instrument", (-3.12, T + 0.01, 17.74), 0.0, 0.95, weight=1.2)
r.model("retro_multimeter", (-2.7, T, 17.78), 0.2, anchor="floor", tris=2500, weight=1.2)
r.box("dial-box", (-2.45, T + 0.02, 17.56), (-2.08, T + 0.38, 17.76), "darkiron", 0.01)
r.sheet("dials", (-2.265, T + 0.2, 17.765), (0.32, 0.32), "dials", wall=0, weight=1.4)
for i, x in enumerate((-5.75, -4.35, -2.75)):
    files(r, i * 5, (x, T + 0.47, 17.84), 0, 0.5, 0.3, weight=2.6)
r.model("prop_boombox", (-5.1, T + 0.47, 17.68), 0.08, 0.72, tris=2500)
r.model("prop_cardboard_box", (-3.45, T + 0.47, 17.68), E, 0.62)
r.model("prop_desk_lamp", (-2.2, T, 18.2), 0.5, weight=1.2)
r.model("prop_binder_open", (-3.9, T, 18.28), 0.1, 1.1, weight=1.5)
r.model("prop_binder_closed", (-2.75, T, 18.25), 0.6, weight=1.2)
r.model("prop_clipboard", (-5.35, T, 18.3), -0.2, weight=1.3)
r.model("prop_thermos", (-4.55, T, 18.2), 1.0, weight=1.2)
r.model("prop_pencil_cup", (-3.3, T, 18.05), 0, weight=1.2)
r.model("prop_cigarettes", (-4.35, T + 0.028, 18.32), 0.5, pitch=-E, weight=1.4)
r.model("prop_pencil", (-3.6, T + 0.004, 18.36), 0.8, weight=1.2)
r.sheet("log", (-4.85, T + 0.003, 18.3), (0.21, 0.297), "grid", yaw=0.1, weight=2)
r.sheet("log", (-3.45, T + 0.003, 18.26), (0.21, 0.297), "form", yaw=-0.3, curl=0.01, weight=1.6)
r.tube("mic", [(-4.6, T, 17.98), (-4.6, T + 0.12, 17.99), (-4.62, T + 0.24, 18.06)], 0.008, "darkiron", 0.6)
r.box("mic-head", (-4.655, T + 0.22, 18.04), (-4.585, T + 0.3, 18.1), "iron", 0.02, 1)
r.model("prop_chair", (-4.2, F, 19.2), N + 0.5)
r.model("prop_chair", (-5.55, F, 19.05), N - 0.25)
# South wall over the desk: status board and sector chart.
r.box("board", (-5.75, 1.52, 16.15), (-3.45, 2.6, 16.2), "darkiron", 0.012)
r.sheet("status", (-4.6, 2.06, 16.203), (2.2, 1.0), "status", wall=0, weight=2.6)
r.box("frame", (-3.2, 1.35, 16.15), (-1.45, 2.5, 16.18), "wood", 0.008)
r.sheet("sectors", (-2.325, 1.925, 16.184), (1.66, 1.06), "sectors", wall=0, weight=2.8)
r.sheet("rota", (-6.25, 1.72, 16.158), (0.21, 0.297), "rota", wall=0, curl=0.01, weight=1.8, tilt=0.03)
r.sheet("order", (-6.55, 1.68, 16.158), (0.21, 0.297), "order", wall=0, curl=0.016, weight=1.8, tilt=-0.02)
for i, x in enumerate((-8.35, -7.85, -7.35)):  # three zones, three clocks
    r.clock((x, 2.2, 16.16), 0, 1.15, ("clock_gmt", "clock", "clock_msk")[i])
    r.box("zone", (x - 0.13, 1.93, 16.15), (x + 0.13, 1.99, 16.158), "black", 0.002)
# West wall: cabinets between the distribution board and the receiver.
for i in range(3):
    r.model("filing_low", (-9.46, F + 0.5, 19.35 + i * 0.5), E, weight=0.9)
r.solid("filing", (-9.8, F, 19.1), (-9.1, 1.15, 20.6))
r.model("prop_a4_stack", (-9.5, F + 1.0, 19.3), 1.3)
r.model("vintage_microscope", (-9.5, F + 1.0, 19.85), 1.2, anchor="floor", tris=1800)
r.model("prop_binder_closed", (-9.45, F + 1.0, 20.35), 1.4, 1.2)
r.sheet("poster", (X0 + 0.012, 1.95, 19.6), (0.5, 0.7), "poster", wall=E, weight=2.6)
# A card index and trolley by the east wall, under the blackboard.
r.box("chalk-frame", (-0.21, 1.02, 20.35), (-0.15, 2.18, 22.15), "pale", 0.01)
r.sheet("chalk", (-0.214, 1.6, 21.25), (1.7, 1.08), "chalk", wall=W, weight=2.2)
r.box("chalk-tray", (-0.29, 1.0, 20.35), (-0.15, 1.02, 22.15), "pale", 0.004)
r.model("vintage_wooden_drawer_01", (-0.5, F, 23.35), W, 0.72, anchor="floor", weight=1.1)
r.solid("card-index", (-0.9, F, 22.7), (-0.15, 0.95, 24.0))
r.model("filmstrip_projector_8mm", (-0.5, F + 0.785, 23.1), W + 0.3, anchor="floor", tris=4000)
r.model("prop_note_pad", (-0.5, F + 0.785, 23.7), 1.0, weight=1.3)
r.model("prop_kettle", (-0.42, F + 0.785, 23.95), 1.2, 0.9)
r.model("industrial_storage_cart", (-1.05, F, 17.3), E, 0.62, anchor="floor", tris=5000)
r.solid("cart", (-1.4, F, 16.75), (-0.62, 1.0, 17.0))
r.model("prop_extinguisher", (-1.35, F, 16.42), 0)
# The rack row, and the back of the room behind it.
RACKS = [-6.55 + 0.72 * i for i in range(5)]
for i, x in enumerate(RACKS):
    r.model("equipment_rack", (x, F + 1.0, 24.35), N, weight=1.15)
    r.tube("feed", [(x - 0.1, 2.15, 24.3), (x - 0.12, 2.28, 24.15), (x - 0.1, 2.37, 23.98)], 0.02, "cable", 0.4)
    r.tube("feed", [(x + 0.12, 2.15, 24.35), (x + 0.1, 2.3, 24.2), (x + 0.14, 2.37, 24.0)], 0.013, "cablegrey", 0.4)
r.box("rack-plinth", (-6.95, F, 24.08), (-3.27, F + 0.05, 24.62), "darkiron", 0.004)
r.solid("racks", (-6.95, F, 24.08), (-3.27, 2.15, 24.62))
# The plotting table, where the bearings were laid off under a pulled-down lamp.
r.model("painted_wooden_table", (-5.2, F, 22.65), 0, (0.92), anchor="floor", tint="#8f8a78", weight=1.2)
r.solid("plot", (-6.3, F, 22.15), (-4.1, 1.05, 23.15))
Q = F + 0.885
r.sheet("sectors", (-5.35, Q, 22.65), (1.36, 0.86), "sectors", yaw=0.03, curl=0.004, weight=2.2)
r.sheet("grid", (-4.45, Q, 22.5), (0.3, 0.42), "grid", yaw=-0.3, curl=0.006, weight=1.8)
r.sheet("log", (-4.4, Q + 0.002, 22.85), (0.21, 0.297), "form", yaw=0.4, curl=0.01, weight=1.8)
r.model("prop_pencil", (-5.0, Q + 0.006, 22.5), 0.6, weight=1.4)
r.model("prop_pencil_cup", (-6.1, Q, 22.4), 0, weight=1.2)
r.model("jug_01", (-4.3, Q, 23.0), 1.0, 0.8, anchor="floor", tris=1200)
r.model("prop_binder_closed", (-6.05, Q, 22.9), 0.2, 1.1, weight=1.2)
r.model("prop_stool", (-4.5, F, 21.75), 0.6)
flight(r, -8.6, F, 26.075, 1.45, rail=-1)
r.solid("well-side", (-7.4, F, 25.31), (-4.6, 2.0, 25.4))
r.model("prop_barrel", (-5.0, F, 26.4), 0.3)
r.model("prop_cardboard_box", (-5.1, F, 25.75), 0.4)
r.model("prop_toolbox", (-5.75, F, 25.8), 0.5)
# Repair bench in the north-east corner.
r.model("wooden_table_02", (-2.3, F, 26.35), N, 1.15, anchor="floor", weight=1.1)
r.solid("bench", (-3.0, F, 25.95), (-1.6, 1.05, 26.8))
B = F + 0.92
r.model("circuit_board", (-2.65, B, 26.35), 0.3, 0.6, anchor="floor", tris=3000, weight=1.4)
r.model("retro_multimeter", (-2.2, B, 26.45), N + 0.4, anchor="floor", tris=2500, weight=1.3)
r.model("screwdrivers_02", (-2.35, B, 26.15), 0.8, anchor="floor", weight=1.3)
r.model("lubricant_spray", (-1.85, B, 26.5), 0, only="tin", anchor="floor", tris=700)
r.model("prop_stool", (-2.2, F, 25.6), 0.4)
r.model("industrial_pipe_lamp", (-1.8, B, 26.3), N + 0.6, anchor="floor", tris=2500)
shelf(r, "z", 26.8, -1, -3.1, -1.5, 1.75)
shelf(r, "z", 26.8, -1, -3.1, -1.5, 2.15)
for i, x in enumerate((-2.8, -2.25, -1.75)):
    files(r, 3 + i * 4, (x, 1.75, 26.55), N, 0.5, 0.29)
r.model("prop_oil_can", (-2.9, 2.15, 26.62), 0.4)
r.model("can_rusted", (-2.55, 2.15, 26.65), 0, anchor="floor", tris=700)
r.model("prop_food_cans", (-2.1, 2.15, 26.65), N)
r.model("prop_cardboard_box", (-1.72, 2.15, 26.62), 0.1, 0.62)
r.model("prop_shelves", (-0.45, F, 25.6), W, 0.1)
rack_shelves(r, -0.45, 25.55, W, 41, 0.7)
r.solid("shelves", (-0.75, F, 25.0), (-0.15, 2.2, 26.15))
r.model("prop_trash_can", (-1.0, F, 24.5), 0.2, 0.66)
papers(r, F, ((-3.2, 20.4), (-6.8, 19.6), (-2.3, 19.4), (-7.6, 21.3), (-5.1, 22.6), (-1.5, 22.2), (-3.7, 21.7), (-5.9, 21.1), (-0.6, 19.4), (1.3, 17.4)), ("grid", "sheet", "form", "grid", "rota"), 4)
r.tube("floor-lead", [(-2.05, 0.8, 17.6), (-2.0, 0.2, 17.55), (-1.75, 0.166, 17.3), (-1.7, 0.166, 16.6), (-1.55, 0.2, 16.22), (-1.55, 0.42, 16.18)], 0.008, "cable")
socket(r, "z", 16.15, 1, -1.55, 0.46, None)
r.tube("floor-lead", [(-6.0, 0.7, 17.6), (-6.1, 0.18, 17.5), (-7.2, 0.166, 17.6), (-8.6, 0.166, 17.35), (-9.6, 0.2, 17.5), (-9.74, 0.5, 17.7)], 0.01, "cablegrey")
switch(r, "z", 16.15, 1, 1.55, 1.35)

# ========================================================= the duty office
r.model("metal_office_desk", (3.0, F, 17.0), 0, 0.98, weight=1.4, drop=("tray",), tint="#8d897c")
r.solid("duty-desk", (2.0, F, 16.55), (4.0, 0.94, 17.46))
r.model("prop_desk_lamp", (2.25, F + 0.775, 16.95), 0.8, weight=1.3)
r.model("prop_binder_closed", (2.45, F + 0.775, 17.2), 1.2, 1.1, weight=1.3)
r.model("prop_a4_stack", (3.55, F + 0.775, 17.2), 0.2, weight=1.3)
r.model("prop_pencil_cup", (3.72, F + 0.775, 16.85), 0)
r.model("jug_01", (3.8, F + 0.775, 17.2), 2.2, 0.8, anchor="floor", tris=1200)
r.sheet("letter", (3.05, F + 0.779, 17.2), (0.21, 0.297), "letter", yaw=0.22, curl=0.008, weight=2)
r.model("prop_chair", (3.05, F, 18.15), N - 0.5)
r.sheet("calendar", (3.0, 1.75, 16.16), (0.36, 0.443), "calendar", wall=0, curl=0.01, weight=1.8)
r.sheet("order", (3.45, 1.72, 16.158), (0.21, 0.297), "order", wall=0, curl=0.012, weight=1.7, tilt=0.04)
r.model("vintage_telephone_wall_clock", (2.2, 1.7, 16.16), 0, anchor="wall", tris=4000)
r.model("wooden_bookshelf_worn", (5.4, F, 16.48), 0, 0.98, anchor="floor", tris=3000)
for lv in range(5):
    y = F + 0.19 + lv * 0.345
    for i, x in enumerate((5.13, 5.62)):
        if (lv, i) != (3, 1):
            files(r, lv * 3 + i * 7, (x, y, 16.62), 0, 0.5, 0.29)
r.solid("bookshelf", (4.7, F, 16.15), (6.1, 2.2, 16.8))
r.model("sofa_02", (7.9, F, 16.62), 0, anchor="floor", tris=2700, weight=1.1)
r.solid("sofa", (6.95, F, 16.15), (8.85, 0.9, 17.08))
r.model("throw_pillows_01", (7.4, F + 0.42, 16.62), 0.25, 0.8, only="02", anchor="floor", tris=1400)
r.model("side_table_01", (7.9, F, 17.75), 0.1, anchor="floor", tris=1400)
r.model("chess_set", (7.9, F + 0.55, 17.75), 0.3, 0.62, anchor="floor", tris=9000, weight=1.4)
r.sheet("travel", (7.9, 1.75, 16.16), (0.6, 0.84), "travel", wall=0, weight=1.4)
for i in range(2):
    r.model("locker_single", (9.48, F + 1.0, 18.52 + i * 0.71), W, weight=0.9)
r.solid("lockers", (9.2, F, 18.2), (9.8, 2.15, 19.65))
r.model("barrel_stove", (9.3, F, 17.55), 0.2, 0.95, anchor="floor", tris=3500)
run(r, [(9.3, 0.95, 17.55), (9.3, 2.3, 17.55), (9.8, 2.3, 17.55)], 0.062, "darkiron")
r.solid("stove", (8.95, F, 17.2), (9.7, 1.0, 17.9))
r.model("prop_basket", (9.4, F, 16.75), 0.3)
r.model("dartboard", (1.15, 1.75, 19.84), N, anchor="wall", tris=1800, weight=3.0)
r.model("mid_century_lounge_chair", (1.1, F, 19.2), N + 0.5, 1.0, anchor="floor", tris=3500)
r.solid("armchair", (0.6, F, 18.85), (1.6, 0.9, 19.85))
socket(r, "z", 19.85, -1, 2.7, 0.46)
switch(r, "z", 19.85, -1, 4.6, 1.35)
r.model("prop_medical_box", (7.0, 1.6, 19.84), N)
r.sheet("rota", (7.6, 1.65, 19.842), (0.21, 0.297), "rota", wall=N, curl=0.012, weight=1.7)

# ============================================================= the archive
seed = 60
for z in (21.6, 22.75, 23.9, 25.05, 26.2):
    rack_shelves(r, 9.48, z, W, seed, 0.95)
    seed += 1
r.solid("arch-e", (9.2, F, 21.05), (9.8, 2.2, 26.8))
for x in (3.6, 4.75, 5.9, 7.05, 8.2):
    rack_shelves(r, x, 26.5, N, seed, 0.95)
    seed += 1
r.solid("arch-n", (3.05, F, 26.2), (8.8, 2.2, 26.8))
for z in (22.0, 23.15, 24.3, 25.45):
    rack_shelves(r, 0.45, z, E, seed, 0.95)
    seed += 1
r.solid("arch-w", (0.15, F, 21.4), (0.75, 2.2, 26.05))
for z in (22.6, 23.75, 24.9):  # double row down the middle
    rack_shelves(r, 2.55, z, W, seed, 0.95)
    rack_shelves(r, 3.1, z, E, seed + 30, 0.95)
    seed += 1
r.solid("arch-mid", (2.27, F, 22.05), (3.4, 2.2, 25.45))
r.model("prop_table", (7.0, F, 23.0), 0, 0.88, weight=1.1)
r.solid("table", (6.0, F, 22.55), (8.0, 0.95, 23.45))
A = F + 0.845
r.model("prop_binder_open", (6.45, A, 23.0), 0.2, 1.1, weight=1.4)
r.model("prop_binder_closed", (7.6, A, 22.75), 0.5, 1.2, weight=1.2)
r.model("prop_binder_closed", (7.62, A + 0.02, 22.78), 0.9, 1.2, weight=1.2)
r.model("prop_desk_lamp", (7.75, A, 23.1), 0.4, weight=1.2)
r.model("portable_cassette_player", (6.7, A, 22.7), 0.6, 1.2, anchor="floor", tris=2200, weight=1.3)
r.sheet("sectors", (7.2, A + 0.002, 23.25), (0.6, 0.38), "sectors", yaw=0.1, curl=0.006, weight=1.4)
r.model("prop_chair", (6.7, F, 23.95), N + 0.6)
r.model("wooden_ladder", (4.6, F, 25.4), 0.5, anchor="floor", tris=3000)
for x, z, a, k in ((8.35, 21.0, 0.3, 1), (8.3, 25.6, 1.1, 0.95), (4.1, 21.0, 0.2, 1), (1.5, 26.35, 0.5, 1), (1.45, 25.85, 1.7, 0.9), (0.6, 20.75, 0.1, 0.9)):
    r.model("prop_cardboard_box", (x, F, z), a, k)
r.model("prop_cardboard_box", (8.4, F + 0.34, 20.98), 0.9, 0.85)
r.model("prop_cardboard_box", (1.5, F + 0.34, 26.3), 0.1, 0.9)
r.model("prop_wooden_crate", (7.4, F, 20.6), 0.03)
papers(r, F, ((5.4, 21.6), (4.4, 23.4), (5.2, 24.2), (6.2, 25.2), (8.2, 24.4), (5.7, 22.7), (1.5, 23.3), (1.6, 21.6), (4.3, 22.3), (7.9, 21.8), (5.0, 25.9), (6.0, 21.2)), ("grid", "form", "sheet", "grid", "letter", "travel", "dials"), 8)
switch(r, "z", 20.15, 1, 4.65, 1.35)

# What the game places itself, for its shadows.
r.ghost("switchboard", (-9.7, 1.6, 18), E)
r.ghost("receiver", (-9.7, 1.6, 22), E)
r.ghost("command_terminal", (-2, 1.0, 23.5), N)
r.ghost("wardrobe_open", (-9.25, 1.12, 23.02), E, 0.93)

# =============================================================== the light
LAMPS = [(-7.4, C, 17.6, 0), (-3.7, C, 20.4, 0), (-7.0, C, 23.1, 0), (-2.4, C, 22.9, 0), (2.6, C, 17.6, 0), (6.0, C, 17.4, 0), (-6.9, C, 14.0, 0), (-0.2, C, 14.0, 0), (8.7, C, 14.6, E), (1.6, C, 23.4, E), (5.0, C, 23.4, E), (8.0, C, 22.6, E)]
DEAD = {(6.0, C, 17.4, 0), (1.6, C, 23.4, E)}
strip_lights(r, [l for l in LAMPS if l not in DEAD], 62)
r.strips += [[*l, 0] for l in DEAD]  # the tubes that have failed
r.sky_layer = "battery"
r.scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.035, 0.07, 1)
bulkhead(r, -9.79, 2.42, 15.2, E, 5)
bulkhead(r, 7.5, 2.4, 15.84, N, 6)
bulkhead(r, -9.3, 2.35, 26.78, N, 6)
bulkhead(r, 9.79, 2.4, 20.6, W, 4)
r.light("battery", "SPOT", (2.42, 1.42, 17.05), 42, (1, 0.6, 0.27), 0.03, aim=(2.75, 0.9, 16.95), cone=2.1)
r.light("battery", "SPOT", (7.93, 1.5, 22.95), 26, (1, 0.6, 0.27), 0.03, aim=(7.55, 0.95, 23.05), cone=2.0)
for x, k in ((-7.4, 5), (-4.6, 8), (6.0, 9)):
    moon(r, "battery", x, 1.72, 12.0, 0, power=k)
# Floodlight from the yard falling through the open entrance and glass.
r.light("battery", "SPOT", (-9.5, 5.0, 3.6), 1900, (1, 0.76, 0.48), 0.25, aim=(-6.4, 1.0, 13.4), cone=0.62)
r.light("battery", "SPOT", (9.5, 5.0, 3.6), 1900, (1, 0.76, 0.48), 0.25, aim=(5.0, 1.2, 13.0), cone=0.5)

VIEWS = (
    ("lobby", (0.6, 1.72, 12.7), (-6, 1.3, 15.2), True), ("lobby2", (-4.5, 1.72, 14.8), (6, 1.4, 13.2), True),
    ("control", (0.0, 1.72, 16.6), (-6.5, 1.1, 22.5), True), ("desk", (-3.3, 1.72, 20.6), (-4.4, 1.1, 17.5), True),
    ("racks", (-8.6, 1.72, 20.2), (-3.0, 1.2, 25.0), True), ("back", (-1.6, 1.72, 23.0), (-7.5, 1.4, 18.0), False),
    ("duty", (0.3, 1.72, 18.8), (6.5, 1.0, 17.0), True), ("dark", (1.0, 1.72, 18.9), (3.2, 0.9, 16.8), False),
    ("archive", (5.5, 1.72, 20.7), (6.6, 1.0, 25.5), True), ("aisle", (4.6, 1.72, 25.9), (1.0, 1.2, 21.0), True),
)
finish(r, out, mode, VIEWS)
