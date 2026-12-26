"""The front of the station's receiver, for the start screen.

    python art/title/receiver.py OUT [draft|final]

Writes front-dark.png and front-lit.png: the same set with its dial lamps off
and on. The option names, the needle and the tuning eye are drawn by the game.
All places are in panel units: 6 wide, 1 high, origin in the lower left corner.
"""
import math, os, random, sys
import bpy
from PIL import Image, ImageDraw, ImageFont

OUT, MODE = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "draft")
FONTS = os.environ["ART_FONTS"]
os.makedirs(OUT, exist_ok=True)
W, H = 6.0, 1.0
GLASS = (0.62, 0.2, 4.72, 0.8)  # also in src/ui/title/ReceiverFront.ts
EYE = (4.985, 0.5, 0.12)
KNOB = (5.53, 0.5, 0.3)
LOW, HIGH = 108, 128

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(4)


# ---------------------------------------------------------------- the printing
def dial_plate(path):
    k = 1000
    gw, gh = GLASS[2] - GLASS[0], GLASS[3] - GLASS[1]
    im = Image.new("RGB", (int(gw * k), int(gh * k)), (46, 31, 17))
    d = ImageDraw.Draw(im)
    font = lambda name, size: ImageFont.truetype(f"{FONTS}/{name}.ttf", size)
    cream, dim, red = (236, 222, 184), (168, 152, 116), (205, 62, 34)
    left, right = 0.2 * k, (gw - 0.2) * k
    num, small = font("barlow-condensed-600", 74), font("barlow-condensed-500", 46)
    x = lambda t: left + (right - left) * t
    # Megahertz above, the logging scale below; the stations go in between.
    for i in range((HIGH - LOW) * 10 + 1):
        t = i / ((HIGH - LOW) * 10)
        size = 56 if i % 10 == 0 else 38 if i % 5 == 0 else 20
        w = 5 if i % 10 == 0 else 3
        d.rectangle([x(t) - w / 2, 112, x(t) + w / 2, 112 + size], fill=cream if i % 5 == 0 else dim)
        if i % 20 == 0:
            d.text((x(t), 96), str(LOW + i // 10), font=num, fill=cream, anchor="ms")
    d.rectangle([left, 110, right, 114], fill=cream)
    for i in range(101):
        size = 40 if i % 10 == 0 else 26 if i % 5 == 0 else 15
        d.rectangle([x(i / 100) - 1.5, 498 - size, x(i / 100) + 1.5, 498], fill=dim)
        if i % 10 == 0:
            d.text((x(i / 100), 552), str(i), font=small, fill=dim, anchor="ms")
    d.rectangle([left, 497, right, 500], fill=dim)
    # The guarded band.
    d.rectangle([x((121.4 - LOW) / 20), 104, x((121.6 - LOW) / 20), 112], fill=red)
    # Somebody has marked one place, in pencil, more than once.
    px = x((117.4 - LOW) / 20)
    for _ in range(5):
        a, b = random.uniform(-4, 4), random.uniform(-6, 6)
        d.line([(px + a, 176 + b), (px + a * 1.6, 214 + b * 2)], fill=(150, 148, 140), width=3)
    im.save(path)


dial_plate(f"{OUT}/plate.png")


def label(path, lines, size, wh, bg, fg):
    im = Image.new("RGB", wh, bg)
    d = ImageDraw.Draw(im)
    for i, (text, s) in enumerate(lines):
        f = ImageFont.truetype(f"{FONTS}/barlow-condensed-600.ttf", int(size * s))
        d.text((wh[0] / 2, wh[1] * (i + 0.5) / len(lines)), text, font=f, fill=fg, anchor="mm")
    im.save(path)


# ---------------------------------------------------------------- materials
def material(name, color, rough, metal=0.0, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for key, value in kw.items():
        b.inputs[key.replace("_", " ")].default_value = value
    return m


def paint():
    """Wrinkle finish, rubbed thin where hands rest."""
    m = material("paint", (0.05, 0.066, 0.056), 0.52)
    t = m.node_tree
    n, l = t.nodes, t.links
    b = n["Principled BSDF"]
    co = n.new("ShaderNodeTexCoord")
    big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = 2.2; big.inputs["Detail"].default_value = 8
    warp = n.new("ShaderNodeTexNoise"); warp.inputs["Scale"].default_value = 26; warp.inputs["Detail"].default_value = 3
    mix = n.new("ShaderNodeVectorMath"); mix.operation = "MULTIPLY_ADD"; mix.inputs[1].default_value = (0.03,) * 3
    cell = n.new("ShaderNodeTexVoronoi"); cell.feature = "SMOOTH_F1"; cell.inputs["Scale"].default_value = 62
    cell.inputs["Smoothness"].default_value = 0.6
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.42; bump.inputs["Distance"].default_value = 0.006
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.35, 0.72
    ramp.color_ramp.elements[0].color = (0.030, 0.040, 0.035, 1)
    ramp.color_ramp.elements[1].color = (0.075, 0.094, 0.078, 1)
    for node in (big, warp):
        l.new(co.outputs["Object"], node.inputs["Vector"])
    l.new(warp.outputs["Color"], mix.inputs[0]); l.new(co.outputs["Object"], mix.inputs[2])
    l.new(mix.outputs[0], cell.inputs["Vector"])
    l.new(cell.outputs["Distance"], bump.inputs["Height"])
    l.new(bump.outputs[0], b.inputs["Normal"])
    l.new(big.outputs["Fac"], ramp.inputs[0])
    # Bare metal shows on the edges.
    geo = n.new("ShaderNodeNewGeometry")
    edge = n.new("ShaderNodeValToRGB")
    edge.color_ramp.elements[0].position, edge.color_ramp.elements[1].position = 0.53, 0.6
    grit = n.new("ShaderNodeMath"); grit.operation = "MULTIPLY_ADD"
    grit.inputs[1].default_value, grit.inputs[2].default_value = 0.22, -0.12
    add = n.new("ShaderNodeMath"); add.operation = "ADD"
    l.new(warp.outputs["Fac"], grit.inputs[0]); l.new(geo.outputs["Pointiness"], add.inputs[0])
    l.new(grit.outputs[0], add.inputs[1]); l.new(add.outputs[0], edge.inputs[0])
    col = n.new("ShaderNodeMix"); col.data_type = "RGBA"
    l.new(edge.outputs[0], col.inputs[0]); l.new(ramp.outputs[0], col.inputs[6])
    col.inputs[7].default_value = (0.33, 0.32, 0.3, 1)
    l.new(col.outputs[2], b.inputs["Base Color"])
    l.new(edge.outputs[0], b.inputs["Metallic"])
    return m


def picture(path, rough=0.5, glow=None):
    m = material(os.path.basename(path), (1, 1, 1), rough)
    t = m.node_tree
    tex = t.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(path)
    b = t.nodes["Principled BSDF"]
    t.links.new(tex.outputs[0], b.inputs["Base Color"])
    if glow:
        t.links.new(tex.outputs[0], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = glow
    return m


PAINT = paint()
BLACK = material("bakelite", (0.012, 0.011, 0.010), 0.27, 0, Coat_Weight=0.4)
STEEL = material("steel", (0.42, 0.41, 0.38), 0.36, 1)
DARKSTEEL = material("darksteel", (0.11, 0.108, 0.1), 0.38, 1)
CAP = material("spun", (0.55, 0.53, 0.49), 0.3, 1, Anisotropic=0.75)
CREAM = material("cream", (0.75, 0.68, 0.5), 0.5)
FELT = material("inside", (0.01, 0.009, 0.008), 0.9)


# ---------------------------------------------------------------- shapes
def add(obj, mat, bevel=0.0, seg=3):
    obj.data.materials.clear(); obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("b", "BEVEL"); mod.width, mod.segments = bevel, seg
        mod.limit_method = "ANGLE"
        for p in obj.data.polygons: p.use_smooth = True
    return obj


def box(x0, y0, z0, x1, y1, z1, mat, bevel=0.0):
    """x to the right, y up, z towards the viewer."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return add(o, mat, bevel)


def turned(x, y, profile, mat, steps=96, flute=0):
    """A round part from (radius, height) pairs, seen from above."""
    verts, faces = [], []
    n = len(profile)
    for i in range(steps):
        a = 2 * math.pi * i / steps
        for r, z, *f in profile:
            r = r * (1 + (0.028 * math.cos(a * flute) if f else 0))
            verts.append((x + r * math.cos(a), y + r * math.sin(a), z))
    for i in range(steps):
        for j in range(n - 1):
            a, b = i * n + j, (i + 1) % steps * n + j
            faces.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new("turned"); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new("turned", me); scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    return o


def cut(target, cutter):
    m = target.modifiers.new("cut", "BOOLEAN"); m.object, m.solver = cutter, "EXACT"
    cutter.hide_render = True


def rounded(x0, y0, x1, y1, z0, z1, r, mat):
    o = box(x0, y0, z0, x1, y1, z1, mat)
    m = o.modifiers.new("r", "BEVEL"); m.width, m.segments, m.limit_method = r, 8, "WEIGHT"
    me = o.data
    attr = me.attributes.new("bevel_weight_edge", "FLOAT", "EDGE")
    for e in me.edges:
        a, b = (me.vertices[i].co for i in e.vertices)
        attr.data[e.index].value = 1.0 if abs(a.z - b.z) > 1e-6 else 0.0
    return o


gx0, gy0, gx1, gy1 = GLASS
front = box(-0.4, -0.4, -0.2, W + 0.4, H - 0.035, 0, PAINT, 0)
cut(front, rounded(gx0, gy0, gx1, gy1, -0.4, 0.4, 0.05, PAINT))
hole = turned(EYE[0], EYE[1], [(0, -0.4), (EYE[2], -0.4), (EYE[2], 0.4), (0, 0.4)], PAINT, 64)
cut(front, hole)
b = front.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method = 0.014, 4, "ANGLE"
for p in front.data.polygons: p.use_smooth = True

# The dial: a frame round the window, the printed plate behind, glass in front.
ring = rounded(gx0 - 0.045, gy0 - 0.045, gx1 + 0.045, gy1 + 0.045, -0.02, 0.028, 0.085, DARKSTEEL)
cut(ring, rounded(gx0 + 0.002, gy0 + 0.002, gx1 - 0.002, gy1 - 0.002, -0.3, 0.3, 0.05, DARKSTEEL))
b = ring.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method = 0.012, 4, "ANGLE"
for p in ring.data.polygons: p.use_smooth = True
PLATE = picture(f"{OUT}/plate.png", 0.55)
bpy.ops.mesh.primitive_plane_add(size=1, location=((gx0 + gx1) / 2, (gy0 + gy1) / 2, -0.11))
plate = bpy.context.object; plate.scale = (gx1 - gx0, gy1 - gy0, 1); add(plate, PLATE)
box(gx0 - 0.1, gy0 - 0.1, -0.3, gx1 + 0.1, gy1 + 0.1, -0.2, FELT)

# The tuning eye's socket; its glow is drawn live.
turned(*EYE[:2], [(EYE[2] - 0.008, -0.08), (EYE[2] - 0.004, 0.02), (EYE[2] + 0.012, 0.036), (EYE[2] + 0.032, 0.03), (EYE[2] + 0.04, 0)], STEEL)
turned(*EYE[:2], [(0, -0.05), (EYE[2] * 0.7, -0.055), (EYE[2], -0.08)], material("eyeglass", (0.004, 0.006, 0.005), 0.08))

# The tuning knob: skirt, fluted grip, spun cap. The game turns a pointer on it.
kx, ky, kr = KNOB
turned(kx, ky, [(kr, 0.0), (kr, 0.018), (kr - 0.014, 0.03), (kr * 0.8, 0.042)], BLACK, 128)
turned(kx, ky, [(kr * 0.82, 0.04, 1), (kr * 0.80, 0.16, 1), (kr * 0.76, 0.185, 1), (kr * 0.70, 0.19)], BLACK, 720, 40)
turned(kx, ky, [(kr * 0.70, 0.186), (kr * 0.69, 0.192), (kr * 0.62, 0.194), (0.0, 0.19)], CAP, 160)

# Left of the dial: name plate, lamp and mains switch.
label(f"{OUT}/name.png", [("STATION ECHO", 1.0), ("RECEIVER  No. 2", 0.72)], 92, (640, 230), (16, 17, 15), (196, 188, 160))
nx = 0.29
box(nx - 0.2, 0.735, 0, nx + 0.2, 0.735 + 0.145, 0.008, DARKSTEEL, 0.003)
bpy.ops.mesh.primitive_plane_add(size=1, location=(nx, 0.8075, 0.0085))
o = bpy.context.object; o.scale = (0.385, 0.132, 1); add(o, picture(f"{OUT}/name.png", 0.4))
turned(nx, 0.56, [(0.062, 0), (0.062, 0.02), (0.05, 0.034), (0.04, 0.03)], STEEL)
LAMP = material("lamp", (0.35, 0.03, 0.015), 0.15, 0, Coat_Weight=1.0)
turned(nx, 0.56, [(0.042, 0.02), (0.036, 0.046), (0.022, 0.058), (0, 0.062)], LAMP)
turned(nx, 0.29, [(0.075, 0), (0.075, 0.012), (0.045, 0.02), (0.04, 0.05), (0.026, 0.056), (0, 0.056)], STEEL, 6 * 12)
bpy.ops.mesh.primitive_cone_add(radius1=0.014, radius2=0.024, depth=0.2, location=(nx, 0.325, 0.12), rotation=(-0.62, 0, 0))
add(bpy.context.object, STEEL, 0.006)
for x, y in ((0.07, 0.09), (0.07, 0.9), (W - 0.07, 0.09), (W - 0.07, 0.9), (4.985, 0.11), (4.985, 0.885)):
    turned(x, y, [(0.036, 0), (0.034, 0.012), (0.02, 0.018), (0, 0.019)], STEEL, 48)
    a = random.uniform(0, 3)
    s = box(-0.032, -0.0045, 0.012, 0.032, 0.0045, 0.0205, FELT)
    s.location = (x, y, 0.0165); s.rotation_euler = (0, 0, a)


# ---------------------------------------------------------------- light
def area(loc, size, power, color, target, sy=None):
    l = bpy.data.lights.new("a", "AREA"); l.energy, l.color, l.size = power, color, size
    if sy: l.shape, l.size_y = "RECTANGLE", sy
    o = bpy.data.objects.new("a", l); o.location = loc; scene.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


# Night from the window above, a little warmth from somewhere in the room.
area((2.2, 3.4, 1.1), 6, 58, (0.45, 0.68, 0.86), (3, 0.6, 0), 0.8)
area((-1.6, 1.6, 2.6), 0.7, 13, (0.62, 0.8, 0.95), (1.5, 0.4, 0))
area((8.0, 1.9, 1.9), 0.5, 12, (1, 0.72, 0.42), (5.2, 0.4, 0))
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.018, 0.026, 1)

lamps = []
span = gx1 - gx0
for i, (at, power) in enumerate(((0.1, 0.62), (0.37, 0.8), (0.63, 0.74), (0.9, 0.62))):
    x = gx0 + span * at
    for y, share in ((gy1 - 0.012, 1.0), (gy0 + 0.012, 0.5)):
        l = bpy.data.lights.new("dial", "POINT"); l.color = (1, 0.52, 0.17); l.shadow_soft_size = 0.02
        l["on"] = power * share
        o = bpy.data.objects.new("dial", l); o.location = (x, y, -0.05); scene.collection.objects.link(o)
        lamps.append(l)

# What comes out of the window and falls on the set.
for x, y in ((gx1 - 0.1, 0.5), (gx0 + 0.1, 0.5), (gx0 + span * 0.35, 0.5), (gx0 + span * 0.65, 0.5)):
    l = bpy.data.lights.new("spill", "POINT"); l.color = (1, 0.5, 0.17); l.shadow_soft_size = 0.12; l["on"] = 0.9
    o = bpy.data.objects.new("spill", l); o.location = (x, y, 0.32); scene.collection.objects.link(o)
    lamps.append(l)

cam = bpy.data.cameras.new("c"); cam.type, cam.ortho_scale = "ORTHO", W
co = bpy.data.objects.new("c", cam); co.location = (W / 2, H / 2, 5); scene.collection.objects.link(co)
scene.camera = co
r = scene.render
r.engine = "CYCLES"
scene.cycles.device, scene.cycles.use_denoising = "CPU", True
scene.cycles.samples = 48 if MODE == "draft" else 420
r.threads_mode, r.threads = "FIXED", int(os.environ.get("ART_THREADS", "4"))
r.film_transparent = True
r.resolution_x, r.resolution_y = (1440, 240) if MODE == "draft" else (2880, 480)
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = 0.7
for name, on in (("dark", 0), ("lit", 1)):
    for l in lamps: l.energy = l["on"] * on
    b = LAMP.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = (1, 0.035, 0.008, 1)
    b.inputs["Emission Strength"].default_value = 1.5 * on
    p = PLATE.node_tree.nodes["Principled BSDF"]
    if on:
        tex = next(n for n in PLATE.node_tree.nodes if n.type == "TEX_IMAGE")
        PLATE.node_tree.links.new(tex.outputs[0], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = 0.3
    r.filepath = f"{OUT}/front-{name}.png"
    bpy.ops.render.render(write_still=True)
