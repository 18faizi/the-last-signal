"""booth.py MODELS[:MODELS...] OUT look|draft|final|export-draft|export-final: the gate booth."""
import math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prints
from roomkit import Room, P, save

N, E, W = math.pi, math.pi / 2, -math.pi / 2
F, C = 0.15, 2.85  # finished floor and ceiling
X0, X1, Z0, Z1 = -19.85, -12.15, 4.15, 10.85

models, out, mode = sys.argv[1].split(":"), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
prints.make(f"{out}/prints")
r = Room(models)

r.surface("plaster", "paint", 2.6, "#ded6c0")
r.surface("wallPeel", "paint_peel", 3.4, "#cfc7ac")
r.surface("dadoPeel", "paint_peel", 2.9, "#5d7862", 0.8)
r.surface("stripe", "paint", 2.2, "#2b2d2b", 0.6)
r.surface("floorWorn", "tiles_worn", 1.9, "#c9c6b8", 0.8)
r.surface("ceiling", "ceiling", 2.5, "#f2f1ec")
r.surface("steel", "steel", 1.6, "#c0c9c6", 0.8, 0.35)
r.surface("corrugated", "corrugated", 2.2, "#c2ccd2", 0.8, 0.5)
for name, colour, rough, metal in (
    ("iron", "#8f9490", 0.55, 0.5), ("cable", "#1b1b1c", 0.6, 0), ("cream", "#b9b196", 0.5, 0),
    ("wood", "#5a4027", 0.65, 0), ("black", "#121314", 0.5, 0), ("brass", "#8c7440", 0.4, 0.8),
    ("coat", "#2c3b33", 0.95, 0), ("red", "#7d1c14", 0.45, 0), ("rag", "#7a7263", 0.95, 0),
):
    r.flat(name, colour, rough, metal)
for name in ("plan", "roster", "poster", "form", "sheet", "grid", "sticky", "calendar", "cork"):
    r.flat(name, "#ffffff", 0.85, 0, f"{out}/prints/{name}.png")

# ---------------------------------------------------------------- the shell
DOOR = (4.3, 5.3, F, 2.2)          # west wall, z and y
WEST = (7.9, 10.1, 1.15, 2.2)      # west window onto the road
SOUTH = (-18.1, -15.3, 1.15, 2.2)  # south window onto the gate
r.panel("floor", "y", F, 1, X0, X1, Z0, Z1, "floorWorn")
r.panel("ceil", "y", C, -1, X0, X1, Z0, Z1, "ceiling")
for name, axis, at, sign, a, b, holes in (
    ("w", "x", X0, 1, Z0, Z1, (DOOR, WEST)), ("e", "x", X1, -1, Z0, Z1, ()),
    ("s", "z", Z0, 1, X0, X1, (SOUTH,)), ("n", "z", Z1, -1, X0, X1, ()),
):
    r.panel(f"{name}-dado", axis, at, sign, a, b, F, 1.0, "dadoPeel", holes)
    r.panel(f"{name}-stripe", axis, at, sign, a, b, 1.0, 1.05, "stripe", holes)
    r.panel(f"{name}-wall", axis, at, sign, a, b, 1.05, C, "wallPeel" if name in "nw" else "plaster", holes)
    r.panel(f"{name}-out", axis, at - sign * 0.3, -sign, a - 0.15, b + 0.15, 0, 3.15, "corrugated", holes)
# Window and door linings.
def lining(name, x, z0, z1, y0, y1, along):
    t = 0.04
    for a0, a1, b0, b1, bit in ((z0 - 0.07, z1 + 0.07, y1, y1 + 0.07, "top"), (z0 - 0.07, z0, y0, y1, "l"), (z1, z1 + 0.07, y0, y1, "r"), (z0 - 0.1, z1 + 0.1, y0 - 0.06, y0, "sill")):
        if bit == "sill" and y0 < 0.3:
            continue
        g = 0.05 if bit == "sill" else 0.02
        lo, hi = (x - 0.15 - g, b0, a0), (x + 0.15 + g, b1, a1)
        if along == "x":
            lo, hi = (a0, b0, x - 0.15 - g), (a1, b1, x + 0.15 + g)
        r.box(f"{name}-{bit}", lo, hi, "steel", 0.006)
lining("door", -20, *DOOR[:2], *DOOR[2:], "z")
lining("west", -20, *WEST[:2], *WEST[2:], "z")
lining("south", 4, *SOUTH[:2], *SOUTH[2:], "x")
for z in (8.63, 9.37):
    r.box("bar", (-20.03, 1.15, z - 0.02), (-19.97, 2.2, z + 0.02), "steel")
for x in (-17.17, -16.23):
    r.box("bar", (x - 0.02, 1.15, 3.97), (x + 0.02, 2.2, 4.03), "steel")
# Skirting, ceiling beams and coving.
r.box("skirt-n", (X0, F, Z1 - 0.025), (X1, F + 0.11, Z1), "stripe", 0.004)
r.box("skirt-e", (X1 - 0.025, F, Z0), (X1, F + 0.11, Z1), "stripe", 0.004)
r.box("skirt-s", (X0, F, Z0), (X1, F + 0.11, Z0 + 0.025), "stripe", 0.004)
r.box("skirt-w", (X0, F, 5.37), (X0 + 0.025, F + 0.11, Z1), "stripe", 0.004)
for x in (-17.6, -14.9):
    r.box("beam", (x - 0.09, C - 0.16, Z0), (x + 0.09, C, Z1), "ceiling", 0.01)

# ------------------------------------------------------- pipes and wiring
r.tube("conduit-n", [(X1, 2.52, 10.8), (X0 + 0.1, 2.52, 10.8)], 0.016, "iron", smooth_path=False)
r.tube("conduit-n2", [(X1, 2.46, 10.81), (-17.2, 2.46, 10.81), (-17.2, 2.0, 10.81)], 0.011, "iron", smooth_path=False)
r.tube("heating-a", [(X0 + 0.09, 0.32, 5.6), (X0 + 0.09, 0.32, 10.75), (-12.3, 0.32, 10.75)], 0.021, "cream", smooth_path=False)
r.tube("heating-b", [(X0 + 0.09, 0.42, 5.6), (X0 + 0.09, 0.42, 7.98)], 0.021, "cream", smooth_path=False)
for x in (-19, -17.4, -15.8, -14.2, -12.8):
    r.box("clip", (x - 0.02, 2.44, 10.775), (x + 0.02, 2.55, 10.85), "iron")
# Loose wire hanging where a ceiling fitting was pulled down.
r.tube("wire-1", [(-13.2, C, 5.4), (-13.22, 2.5, 5.42), (-13.1, 2.25, 5.5), (-13.16, 2.05, 5.46)], 0.007, "cable")
r.tube("wire-2", [(-13.16, C, 5.42), (-13.05, 2.6, 5.36), (-13.1, 2.4, 5.3)], 0.006, "cable")
# From the desk, across the floor, to the socket.
r.tube("lead-1", [(-15.3, 0.9, 8.35), (-15.4, 0.8, 8.66), (-15.42, 0.2, 8.74), (-15.0, 0.165, 9.5), (-15.6, 0.165, 10.2), (-15.35, 0.2, 10.72), (-15.35, 0.45, 10.82)], 0.007, "cable")
r.tube("lead-2", [(-13.62, 0.91, 8.2), (-13.7, 0.86, 8.64), (-13.72, 0.2, 8.7), (-13.9, 0.165, 9.9), (-15.0, 0.165, 10.5), (-15.25, 0.2, 10.75), (-15.27, 0.45, 10.82)], 0.006, "cable")
r.box("socket", (-15.42, 0.42, 10.815), (-15.2, 0.54, 10.85), "cream", 0.006)

# Radiator under the west window.
for i in range(14):
    z = 8.15 + i * 0.075
    r.box("rib", (X0 + 0.07, 0.3, z), (X0 + 0.2, 0.92, z + 0.055), "cream", 0.018, 0.7)
r.box("rad-foot", (X0 + 0.06, 0.33, 8.12), (X0 + 0.21, 0.37, 9.24), "cream", 0.008, 0.5)

# ------------------------------------------------------------- furniture
DRAWERS = {f"metal_office_desk_drawer_0{i}": f"drawer_{i}" for i in range(1, 7)}
r.model("metal_office_desk", (-14.5, F, 8.0), 0, 0.95, weight=1.5, parts=DRAWERS, drop=("tray",))
# Left in the drawers, and moving with them.
r.model("prop_note_pad", (-13.82, 0.69, 8.2), 0.1, weight=1.3, part="drawer_4")
r.model("prop_pencil", (-13.78, 0.71, 8.28), 0.9, weight=1.3, part="drawer_4")
r.model("prop_gloves", (-13.82, 0.54, 8.2), 0.6, 0.9, part="drawer_5")
r.model("prop_cigarettes", (-15.15, 0.71, 8.28), 0.4, weight=1.4, pitch=-E, part="drawer_1")
r.model("prop_binder_closed", (-15.18, 0.53, 8.18), 0.2, part="drawer_2")
r.model("locker_single", (-19.3, F + 1.0, 6.0), E, weight=1.2)
r.model("filing_low", (-19.3, F + 0.5, 10.45), E, weight=1.1)
r.model("prop_chair", (-14.6, F, 9.15), N + 0.7)
r.model("prop_shelves", (-12.45, F, 9.2), W, 0.095, weight=0.8)
r.model("gate_control", (-12.3, 1.4, 10), W, weight=1.3)
r.model("prop_fuse_box", (-13.6, 1.75, Z1), N, weight=1.1)
r.model("prop_stool", (-17.0, F, 5.0), 0.4)
# Work table with the radio, under the noticeboard.
r.model("prop_table", (-17.9, F, 10.38), 0, 0.8, weight=1.2)
T = F + 0.77
r.model("prop_transceiver", (-18.3, T, 10.42), 0.12, weight=1.5, tris=4000)
r.model("prop_boombox", (-17.45, T, 10.5), -0.15, 0.8, weight=1.3, tris=2200)
r.model("prop_medical_box", (-17.85, T + 0.05, 10.75), 0.25)
r.model("prop_a4_stack", (-17.85, T, 10.15), -0.3, weight=1.2)

# The shelves by the east wall.
for name, level, z, yaw, scale in (
    ("prop_cardboard_box", 0, 8.98, W + 0.1, 0.95), ("prop_toolbox", 0, 9.42, W - 0.1, 0.75),
    ("prop_oil_can", 1, 8.9, -0.6, 1), ("prop_food_cans", 1, 9.3, W, 1), ("prop_bean_can", 1, 9.55, 2, 1),
    ("prop_binder_closed", 2, 8.95, W + 0.3, 1.2), ("prop_binder_closed", 2, 9.2, W - 0.2, 1.2),
    ("prop_gloves", 2, 9.5, 1.1, 1), ("prop_cardboard_box", 3, 9.35, W + 0.2, 0.85),
):
    r.model(name, (-12.45, F + 0.127 + level * 0.4825, z), yaw, scale, weight=0.9)

# On the desk.
D = 0.9
r.model("prop_desk_lamp", (-13.72, D, 7.85), 2.6 + 0.9, weight=1.3)
r.model("prop_television", (-15.15, D, 8.15), 0.25, weight=1.2)
r.model("prop_binder_closed", (-13.75, D, 7.66), 0.5, weight=1.3)
r.model("prop_thermos", (-14.1, D, 8.42), 2.2, weight=1.4)
r.model("prop_pencil_cup", (-13.98, D, 8.12), 0, weight=1.3)
r.model("prop_cigarettes", (-14.02, D + 0.028, 7.72), 0.9, weight=1.8, pitch=-E)
r.model("prop_stapler", (-14.0, D, 7.92), -0.5, weight=1.3)
r.model("prop_note_pad", (-14.45, D, 7.72), 0.22, weight=1.5)
r.model("prop_pen", (-14.33, D + 0.013, 7.7), 1.1, weight=1.5)
r.model("prop_hat", (-19.3, F + 2.0, 6.0), 0.7)
r.sheet("form", (-14.72, D + 0.003, 7.98), (0.21, 0.297), "form", yaw=0.35, curl=0.012, weight=2.4)
r.sheet("log", (-14.9, D + 0.002, 7.82), (0.21, 0.297), "grid", yaw=-0.25, weight=1.6)
r.sheet("sticky", (-14.96, D + 0.36, 8.294), (0.076, 0.076), "sticky", wall=0.25, weight=2.6)

# Noticeboard and north wall.
r.box("board", (-18.75, 1.3, Z1 - 0.03), (-17.25, 2.3, Z1), "wood", 0.008)
r.sheet("cork", (-18.0, 1.8, Z1 - 0.034), (1.42, 0.92), "cork", wall=N, weight=0.7)
r.sheet("roster", (-18.42, 1.85, Z1 - 0.04), (0.3, 0.42), "roster", wall=N, curl=0.02, weight=2.2, tilt=0.03)
r.sheet("weather", (-18.02, 1.96, Z1 - 0.04), (0.21, 0.297), "sheet", wall=N, curl=0.018, weight=2.2, tilt=-0.05)
r.sheet("gridnote", (-18.0, 1.57, Z1 - 0.038), (0.21, 0.297), "grid", wall=N, curl=0.01, weight=1.4, tilt=0.08)
r.sheet("calendar", (-17.58, 1.82, Z1 - 0.04), (0.33, 0.406), "calendar", wall=N, curl=0.012, weight=2.0)
r.sheet("plan", (-15.85, 1.78, Z1 - 0.012), (1.25, 0.855), "plan", wall=N, weight=1.9)
r.sheet("poster", (X1 - 0.012, 1.85, 6.55), (0.62, 0.868), "poster", wall=W, weight=1.7, tilt=0.015)
r.model("prop_wall_clock", (-14.6, 2.3, Z1 - 0.01), N)
r.model("prop_fire_alarm", (X1 - 0.01, 1.6, 7.45), W)
r.model("prop_extinguisher", (-12.42, F, 5.05), W)

# Coat rail beside the door, south wall.
r.box("rail", (-14.9, 1.82, Z0), (-13.5, 1.9, Z0 + 0.025), "wood", 0.006)
for x in (-14.7, -14.35, -14.0, -13.65):
    r.tube("hook", [(x, 1.86, Z0 + 0.02), (x, 1.83, Z0 + 0.08), (x, 1.88, Z0 + 0.1)], 0.006, "brass", 0.4)
r.model("prop_gas_mask", (-13.65, 1.95, Z0 + 0.05), 0, 0.85)
r.model("prop_boots", (-14.35, F, Z0 + 0.25), 0.2)

# Clutter around the edges.
r.model("prop_cardboard_box", (-12.75, F, 10.4), 0.3)
r.model("prop_cardboard_box", (-12.8, F, 8.1), 1.5, 0.9)
r.model("prop_trash_bag", (-19.35, F, 7.0), 0.6)
r.model("prop_basket", (-13.15, F, 8.75), 0.3)
r.model("prop_broom", (-12.32, F, 4.45), W + 0.4, roll=0.09)
r.model("prop_kettle", (-19.25, 1.15, 10.5), 1.2)
r.model("prop_bean_can", (-19.42, 1.15, 10.3), 0.4)
for i, (x, z, a, k) in enumerate(((-15.9, 7.1, 0.5, "sheet"), (-16.7, 8.6, 2.2, "grid"), (-16.35, 9.6, 4.0, "form"), (-18.6, 5.2, 1.2, "grid"), (-15.7, 5.9, 5.1, "form"), (-13.9, 9.7, 3.0, "sheet"), (-17.9, 7.7, 0.9, "grid"))):
    r.sheet(f"floor-{i}", (x, F + 0.004 + i * 0.0004, z), (0.21, 0.297), k, yaw=a, curl=0.01 * (i % 3), weight=1.1)

# --------------------------------------------------------------- the light
r.sky_layer = "battery"
bg = r.scene.world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.02, 0.035, 0.07, 1)
r.light("battery", "SPOT", (-13.93, 1.42, 7.98), 46, (1, 0.6, 0.27), 0.03, aim=(-14.2, 0.9, 7.86), cone=2.1)
r.light("battery", "POINT", (-13.93, 1.40, 7.98), 1.2, (1, 0.6, 0.27), 0.03)
# Floodlight and moon through the windows and the open door.
r.light("battery", "SPOT", (-26, 5.2, 3.0), 2600, (0.5, 0.68, 1), 0.25, aim=(-17, 0.6, 7.6), cone=1.0)
r.light("battery", "SPOT", (-14.6, 4.6, -3.5), 2300, (1, 0.72, 0.42), 0.2, aim=(-17.2, 0.8, 6.6), cone=0.9)
r.light("battery", "AREA", (-20.3, 1.7, 9.0), 7, (0.45, 0.62, 1), 2.0, 1.0, aim=(-19, 1.5, 9.0))
r.light("battery", "AREA", (-16.7, 1.7, 3.7), 7, (0.45, 0.62, 1), 2.6, 1.0, aim=(-16.7, 1.5, 5))
# A battery lamp over the door.
r.light("battery", "POINT", (-19.7, 2.42, 4.8), 2.2, (1, 0.12, 0.05), 0.04)
for x in (-16.25, -13.4):
    r.light("mains", "AREA", (x, C - 0.13, 7.6), 26, (0.84, 1, 0.9), 0.1, 1.2, aim=(x, 0, 7.6))

if mode == "look":
    import bpy
    from mathutils import Vector

    s = r.scene
    c = s.camera
    c.data.lens_unit, c.data.angle = "FOV", math.radians(76)
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = 14, True, 6
    s.render.resolution_x, s.render.resolution_y = 900, 460
    s.view_settings.view_transform = "AgX"
    s.view_settings.exposure = 1.0
    for i, (at, to, on) in enumerate((((-19.2, 1.72, 5.0), (-14.6, 1.15, 8.6), True), ((-13.0, 1.72, 9.9), (-18.6, 1.0, 5.4), False), ((-15.0, 1.72, 6.6), (-14.3, 0.85, 8.1), True), ((-16.2, 1.72, 8.0), (-18.0, 1.3, 10.6), True))):
        for o in r.lights["mains"]:
            o.hide_render = not on
        c.location = P(*at)
        c.rotation_euler = (P(*to) - P(*at)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = f"{out}/look-{i}.png"
        bpy.ops.render.render(write_still=True)
    sys.exit()

size, samples, atlas = (1024, 24, 1024) if "draft" in mode else (2048, 160, 2048)
r.join()
r.unwrap(0.0025 if "draft" in mode else 0.0015, 0.0015)
if mode.startswith("export"):  # the same model again, keeping the baked maps
    r.export(f"{out}/room.glb")
    sys.exit()
maps = r.atlas(atlas)
import numpy as np

arm = np.dstack([np.ones(maps["Roughness"].shape[:2]), maps["Roughness"][..., 0], maps["Metallic"][..., 0]])
save(f"{out}/props_diff.webp", maps["Base Color"], "srgb", quality=84)
save(f"{out}/props_nor.webp", maps["Normal"], "raw", quality=84)
save(f"{out}/props_arm.webp", arm, "raw", 1024, quality=80)
# 1.0 in the file stands for LIGHT_RANGE in the game.
RANGE = 4.0
for name, light in r.bake_light(size, samples, 1.0, slide=P(0, 0, 0.36)).items():
    np.save(f"{out}/light_{name}.npy", light.astype(np.float16))
    save(f"{out}/light_{name}.webp", light / RANGE, "gamma", quality=92)
r.export(f"{out}/room.glb")
