"""Blender kit for original station equipment: modelling, weathering, baking.

Everything is authored in the game's axes (metres, +Y up, +Z towards the
viewer) and converted on the way into Blender. Parts are grouped into named
nodes, so the game can animate a lever or light a lamp on its own; all baked
nodes of an asset share one texture atlas.
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont

OUT = os.environ.get("ART_OUT", "/tmp/art")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
if os.environ.get("ART_FONTS"):  # the lettering of the station's signs
    FONT = os.environ["ART_FONTS"] + "/barlow-condensed-600.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
CONV = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 2
    s.cycles.use_denoising = False
    s.render.threads_mode = "FIXED"
    s.render.threads = int(os.environ.get("ART_THREADS", "2"))
    s.world = bpy.data.worlds.new("w")


# ---------------------------------------------------------------- materials
class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()

    def n(self, kind, inputs=None, **props):
        node = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(node, k, v)
        for k, v in (inputs or {}).items():
            self.set(node.inputs[k], v)
        return node

    def set(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, socket)
        elif isinstance(v, tuple) and socket.type == "RGBA" and len(v) == 3:
            socket.default_value = (*v, 1)
        else:
            socket.default_value = v

    def math(self, op, a, b=0.0, clamp=True):
        return self.n("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def mix(self, f, a, b):
        node = self.t.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        for i, v in ((0, f), (6, a), (7, b)):
            self.set(node.inputs[i], v)
        return node.outputs[2]

    def mixf(self, f, a, b):
        node = self.t.nodes.new("ShaderNodeMix")
        for i, v in ((0, f), (2, a), (3, b)):
            self.set(node.inputs[i], v)
        return node.outputs[0]

    def noise(self, scale, detail=5.0, rough=0.6, stretch=(1, 1, 1)):
        co = self.n("ShaderNodeTexCoord").outputs["Object"]
        m = self.n("ShaderNodeMapping", {"Vector": co, "Scale": stretch}).outputs[0]
        return self.n(
            "ShaderNodeTexNoise", {"Vector": m, "Scale": scale, "Detail": detail, "Roughness": rough}
        ).outputs[0]

    def step(self, v, lo, hi):
        return self.n("ShaderNodeMapRange", {0: v, 1: lo, 2: hi, 3: 0.0, 4: 1.0}, clamp=True).outputs[0]


_cache = {}


def srgb(h):
    h = h.lstrip("#")
    return tuple(((int(h[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))


def surface(name, color, *, rough=0.5, metal=0.0, wear=0.5, rust=0.3, grime=0.6, bump=0.15, image=None, under=None):
    """A weathered industrial finish.

    wear: paint chipped off exposed edges down to bare steel.
    rust: staining and corrosion, strongest in chips and running downwards.
    grime: dirt collected in corners.
    """
    if name in _cache:
        return _cache[name]
    b = Nodes(name)
    geo = b.n("ShaderNodeNewGeometry")
    bev = b.n("ShaderNodeBevel", {"Radius": 0.006}, samples=4)
    dot = b.n("ShaderNodeVectorMath", {0: bev.outputs[0], 1: geo.outputs["Normal"]}, operation="DOT_PRODUCT")
    edge = b.step(b.math("SUBTRACT", 1.0, dot.outputs["Value"]), 0.01, 0.16)
    big, mid, fine = b.noise(2.3), b.noise(14.0), b.noise(95.0, 3.0)
    ao = b.n("ShaderNodeAmbientOcclusion", {"Distance": 0.12}, samples=7).outputs["AO"]
    ao_wide = b.n("ShaderNodeAmbientOcclusion", {"Distance": 0.5}, samples=7).outputs["AO"]

    if image:
        uv = b.n("ShaderNodeUVMap", uv_map="src").outputs[0]
        tex = b.n("ShaderNodeTexImage", {"Vector": uv}, image=bpy.data.images.load(image, check_existing=True))
        base = tex.outputs[0]
    else:
        base = b.mix(b.step(big, 0.35, 0.7), tuple(c * 0.86 for c in color), tuple(min(1, c * 1.1) for c in color))
    base = b.mix(b.math("MULTIPLY", b.step(fine, 0.55, 0.75), 0.12), base, (0.02, 0.02, 0.02))

    chips = b.math("MULTIPLY", edge, b.step(mid, 0.62 - 0.3 * wear, 0.68 - 0.3 * wear))
    spots = b.math("MULTIPLY", b.step(mid, 0.74 - 0.08 * wear, 0.76 - 0.08 * wear), b.step(big, 0.5, 0.6))
    chip = b.math("MAXIMUM", chips, b.math("MULTIPLY", spots, min(1.0, wear * 1.2)))
    steel = under or (0.33, 0.33, 0.34)
    col = b.mix(chip, base, b.mix(fine, tuple(c * 0.6 for c in steel), steel))

    streak = b.noise(7.0, 4.0, 0.6, (1.0, 1.0, 0.09))
    rust_mask = b.math("MULTIPLY", b.step(streak, 0.56, 0.74), b.step(big, 0.42, 0.62))
    rust_mask = b.math("MAXIMUM", rust_mask, b.math("MULTIPLY", chip, b.step(mid, 0.4, 0.7)))
    rust_mask = b.math("MAXIMUM", rust_mask, b.math("MULTIPLY", b.math("SUBTRACT", 1.0, ao), b.step(big, 0.45, 0.6)))
    rust_mask = b.math("MULTIPLY", rust_mask, rust)
    rust_col = b.mix(fine, srgb("4a2a17"), srgb("8a4f27"))
    col = b.mix(rust_mask, col, rust_col)

    dirt = b.math("MULTIPLY", b.math("SUBTRACT", 1.0, b.math("MULTIPLY", ao, ao_wide)), grime)
    col = b.mix(dirt, col, srgb("1d1a16"))

    r = b.mixf(b.step(big, 0.3, 0.7), rough * 0.85, min(1.0, rough * 1.15))
    r = b.mixf(b.math("MULTIPLY", b.step(mid, 0.5, 0.7), 0.35), r, min(1.0, rough + 0.25))
    r = b.mixf(chip, r, 0.42)
    r = b.mixf(rust_mask, r, 0.9)
    r = b.mixf(dirt, r, 0.85)
    m = b.mixf(chip, metal, 0.9)
    m = b.mixf(b.math("MAXIMUM", rust_mask, dirt), m, 0.0)

    height = b.math("ADD", b.math("MULTIPLY", fine, 0.25), b.math("MULTIPLY", mid, 0.35), clamp=False)
    height = b.math("SUBTRACT", height, b.math("MULTIPLY", chip, 0.7), clamp=False)
    height = b.math("ADD", height, b.math("MULTIPLY", rust_mask, b.math("MULTIPLY", fine, 0.9)), clamp=False)
    bumped = b.n("ShaderNodeBump", {"Height": height, "Strength": bump, "Distance": 0.004, "Normal": bev.outputs[0]})
    bsdf = b.n("ShaderNodeBsdfPrincipled", {"Base Color": col, "Roughness": r, "Metallic": m, "Normal": bumped.outputs[0]})
    out = b.n("ShaderNodeOutputMaterial", {"Surface": bsdf.outputs[0]})
    pack = b.n("ShaderNodeCombineColor", {0: ao_wide, 1: r, 2: m})
    b.mat["kind"] = "bake"
    _cache[name] = b.mat
    SOCKETS[name] = (b, {"col": col, "arm": pack.outputs[0], "bsdf": bsdf.outputs[0], "out": out})
    return b.mat


SOCKETS = {}

PRESETS = {
    "steel_grey": lambda: surface("steel_grey", srgb("6d7476"), rough=0.5, metal=0.0, wear=0.6, rust=0.35),
    "steel_dark": lambda: surface("steel_dark", srgb("2c3032"), rough=0.5, wear=0.5, rust=0.25),
    "paint_green": lambda: surface("paint_green", srgb("4f6552"), rough=0.45, wear=0.6, rust=0.45),
    "paint_cream": lambda: surface("paint_cream", srgb("a8a48f"), rough=0.5, wear=0.5, rust=0.35),
    "paint_blue": lambda: surface("paint_blue", srgb("3c5266"), rough=0.45, wear=0.55, rust=0.4),
    "paint_yellow": lambda: surface("paint_yellow", srgb("c08a1e"), rough=0.45, wear=0.7, rust=0.45),
    "paint_red": lambda: surface("paint_red", srgb("9c1f17"), rough=0.4, wear=0.45, rust=0.25),
    "paint_orange": lambda: surface("paint_orange", srgb("b4521c"), rough=0.5, wear=0.6, rust=0.4),
    "bare_steel": lambda: surface("bare_steel", (0.45, 0.45, 0.46), rough=0.35, metal=1.0, wear=0.2, rust=0.35),
    "galvanised": lambda: surface("galvanised", (0.42, 0.44, 0.45), rough=0.5, metal=0.9, wear=0.1, rust=0.4),
    "chrome": lambda: surface("chrome", (0.65, 0.65, 0.66), rough=0.18, metal=1.0, wear=0.0, rust=0.08, grime=0.4),
    "brass": lambda: surface("brass", (0.55, 0.36, 0.12), rough=0.32, metal=1.0, wear=0.3, rust=0.12, under=(0.85, 0.62, 0.25)),
    "copper": lambda: surface("copper", (0.55, 0.24, 0.12), rough=0.35, metal=1.0, wear=0.2, rust=0.15, under=(0.9, 0.5, 0.3)),
    "rubber": lambda: surface("rubber", (0.018, 0.018, 0.018), rough=0.8, wear=0.0, rust=0.0, grime=0.2),
    "bakelite": lambda: surface("bakelite", (0.025, 0.022, 0.02), rough=0.35, wear=0.15, rust=0.0, under=(0.08, 0.07, 0.06)),
    "cast_iron": lambda: surface("cast_iron", (0.06, 0.065, 0.07), rough=0.7, metal=0.4, wear=0.4, rust=0.7, bump=0.4),
    "concrete": lambda: surface("concrete", srgb("8a8882"), rough=0.9, wear=0.0, rust=0.12, grime=0.7, bump=0.5),
    "canvas": lambda: surface("canvas", srgb("4b4a38"), rough=0.95, wear=0.0, rust=0.0, bump=0.5),
    "blanket": lambda: surface("blanket", srgb("5a4b36"), rough=0.98, wear=0.0, rust=0.0, bump=0.8),
    "linen": lambda: surface("linen", srgb("a8a294"), rough=0.95, wear=0.0, rust=0.0, bump=0.4),
    "wood": lambda: surface("wood", srgb("6b4a2e"), rough=0.7, wear=0.4, rust=0.0, under=srgb("a07a50"), bump=0.4),
    "snow": lambda: surface("snow", srgb("e4ebf2"), rough=0.85, wear=0.0, rust=0.0, grime=0.0, bump=0.4),
    "ceramic": lambda: surface("ceramic", srgb("cfc9b8"), rough=0.25, wear=0.0, rust=0.05),
}


def plain(name, color, *, emit=0.0, alpha=1.0, rough=0.2, metal=0.0, image=None):
    """Unbaked material exported as it is: lamps, screens, glass, labels."""
    if name in _cache:
        return _cache[name]
    b = Nodes(name)
    args = {"Base Color": color, "Roughness": rough, "Metallic": metal, "Alpha": alpha}
    if image:
        tex = b.n("ShaderNodeTexImage", image=bpy.data.images.load(image, check_existing=True))
        args["Base Color"] = tex.outputs[0]
        if emit:
            args["Emission Color"] = tex.outputs[0]
    elif emit:
        args["Emission Color"] = color
    if emit:
        args["Emission Strength"] = emit
    bsdf = b.n("ShaderNodeBsdfPrincipled", args)
    b.n("ShaderNodeOutputMaterial", {"Surface": bsdf.outputs[0]})
    b.mat["kind"] = "plain"
    if alpha < 1:
        b.mat.surface_render_method = "BLENDED"
    _cache[name] = b.mat
    return b.mat


def mat(m):
    return PRESETS[m]() if isinstance(m, str) else m


# ----------------------------------------------------------------- geometry
class Asset:
    def __init__(self, name):
        reset()
        _cache.clear()
        SOCKETS.clear()
        self.name = name
        self.prints = []
        self.nodes = {}  # node -> list of objects
        self.origins = {}
        self.node = "body"

    def at(self, node, origin=(0, 0, 0)):
        """Following parts belong to this named node, which pivots at origin."""
        self.node = node
        self.origins[node] = Vector(origin)
        return self

    def add(self, bm, m, pos=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, seg=2, smooth=True):
        me = bpy.data.meshes.new("p")
        if bevel:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, affect="EDGES", profile=0.6, clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new("p", me)
        bpy.context.collection.objects.link(ob)
        r = Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X") @ Matrix.Rotation(rot[2], 4, "Z")
        me.transform(CONV @ Matrix.Translation(Vector(pos)) @ r)
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
            bpy.context.view_layer.objects.active = ob
            ob.select_set(True)
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
            ob.select_set(False)
        me.materials.append(mat(m))
        self.nodes.setdefault(self.node, []).append(ob)
        return ob

    def box(self, size, pos, m, rot=(0, 0, 0), bevel=0.004, seg=2):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        return self.add(bm, m, pos, rot, min(bevel, min(size) * 0.45), seg)

    def cyl(self, r, h, pos, m, axis="y", r2=None, sides=24, bevel=0.0015, rot=None):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=h)
        rr = rot or {"y": (-math.pi / 2, 0, 0), "z": (0, 0, 0), "x": (0, math.pi / 2, 0)}[axis]
        return self.add(bm, m, pos, rr, min(bevel, h * 0.4, r * 0.4), 1)

    def torus(self, R, r, pos, m, axis="z", seg=36, ring=10, rot=None):
        bm = bmesh.new()
        rows = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            rows.append([
                bm.verts.new(((R + r * math.cos(2 * math.pi * j / ring)) * math.cos(a), (R + r * math.cos(2 * math.pi * j / ring)) * math.sin(a), r * math.sin(2 * math.pi * j / ring)))
                for j in range(ring)
            ])
        for i in range(seg):
            for j in range(ring):
                bm.faces.new((rows[i][j], rows[(i + 1) % seg][j], rows[(i + 1) % seg][(j + 1) % ring], rows[i][(j + 1) % ring]))
        rr = rot or {"z": (0, 0, 0), "y": (math.pi / 2, 0, 0), "x": (0, math.pi / 2, 0)}[axis]
        return self.add(bm, m, pos, rr)

    def tube(self, pts, r, m, sides=10, closed=False, bend=None):
        """A pipe or cable through a list of points, with rounded corners."""
        P = [Vector(p) for p in pts]
        bend = bend or r * 4
        path = []
        for i, p in enumerate(P):
            if not closed and i in (0, len(P) - 1):
                path.append(p)
                continue
            u, v = P[i - 1] - p, P[(i + 1) % len(P)] - p
            d = min(bend, u.length * 0.49, v.length * 0.49)
            s0, s1 = p + u.normalized() * d, p + v.normalized() * d
            for k in range(6):
                t = k / 5
                path.append(s0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + s1 * t * t)
        bm = bmesh.new()
        rows = []
        n = len(path)
        ref = None
        for i, p in enumerate(path):
            nxt = path[(i + 1) % n] if closed or i < n - 1 else p
            prv = path[i - 1] if closed or i else p
            t = (nxt - prv).normalized()
            if ref is None:
                ref = t.orthogonal().normalized()
            ref = (ref - t * ref.dot(t)).normalized()
            q = t.cross(ref)
            rows.append([bm.verts.new(p + (ref * math.cos(a) + q * math.sin(a)) * r) for a in (2 * math.pi * j / sides for j in range(sides))])
        pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
        for x, y in pairs:
            for j in range(sides):
                bm.faces.new((x[j], x[(j + 1) % sides], y[(j + 1) % sides], y[j]))
        if not closed:
            bm.faces.new(rows[0])
            bm.faces.new(rows[-1])
        return self.add(bm, m)

    def lathe(self, profile, pos, m, sides=32, axis="y"):
        """Revolves (radius, height) points."""
        bm = bmesh.new()
        rows = [[bm.verts.new((r * math.cos(2 * math.pi * i / sides), h, r * math.sin(2 * math.pi * i / sides))) for i in range(sides)] for r, h in profile]
        for a, b2 in zip(rows, rows[1:]):
            for i in range(sides):
                bm.faces.new((a[i], a[(i + 1) % sides], b2[(i + 1) % sides], b2[i]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        return self.add(bm, m, pos, {"y": (0, 0, 0), "z": (math.pi / 2, 0, 0), "x": (0, 0, -math.pi / 2)}[axis])

    def bolts(self, positions, r=0.008, m="bare_steel", axis="z", h=0.006):
        for p in positions:
            self.cyl(r, h, p, m, axis, sides=6, bevel=0.001)

    def corner_bolts(self, w, h, z, cx=0, cy=0, inset=0.03, r=0.008, m="bare_steel"):
        self.bolts([(cx + sx * (w / 2 - inset), cy + sy * (h / 2 - inset), z) for sx in (-1, 1) for sy in (-1, 1)], r, m)

    def decal(self, img, size, pos, rot=(0, 0, 0), *, bake=True, name=None, **kw):
        """A flat printed panel facing +Z. Baked ones pick up wear and dirt."""
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("src")
        w, h = size[0] / 2, size[1] / 2
        corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        if kw.get("round"):
            corners = [(math.cos(k * math.pi / 24), math.sin(k * math.pi / 24)) for k in range(48)]
        f = bm.faces.new([bm.verts.new((x * w, y * h, 0)) for x, y in corners])
        for loop, (x, y) in zip(f.loops, corners):
            loop[uv].uv = (0.5 + x / 2, 0.5 + y / 2)
        if kw.get("emit"):
            path = f"{OUT}/tmp/{self.name}_{name or len(bpy.data.images)}.png"
            os.makedirs(os.path.dirname(path), exist_ok=True)
            img.save(path)
            m = plain(os.path.basename(path), (1, 1, 1), image=path, emit=kw["emit"], rough=kw.get("rough", 0.4))
        else:
            m = plain("print", (1, 1, 1))
        ob = self.add(bm, m, pos, rot, smooth=False)
        ob["decal"] = 1
        if not kw.get("emit"):
            self.prints.append((ob, img, size, bake))
        return ob

    def _print_sheet(self, density=2600):
        """All lettering of a model shares one sheet, sharp and lightly worn."""
        if not self.prints:
            return
        rng, wide, placed, x, y, row = np.random.default_rng(7), 1024, [], 4, 4, 0
        for k in sorted(range(len(self.prints)), key=lambda k: -self.prints[k][2][1]):
            ob, img, (w, h), worn = self.prints[k]
            d = min(density, 500 / max(w, h))
            px = (max(8, round(w * d)), max(8, round(h * d)))
            if x + px[0] + 4 > wide:
                x, y, row = 4, y + row + 8, 0
            placed.append((ob, img, px, worn, x, y))
            x, row = x + px[0] + 8, max(row, px[1])
        tall = -(-(y + row + 4) // 64) * 64
        sheet = Image.new("RGB", (wide, tall), "#8a867a")
        for ob, img, px, worn, x, y in placed:
            im = np.asarray(img.convert("RGB").resize(px, Image.LANCZOS), np.float32)
            cloud = Image.fromarray(rng.integers(0, 256, (5, 7), np.uint8)).resize(px, Image.BICUBIC)
            dirt = np.asarray(cloud, np.float32)[..., None] / 255
            im = im * (0.80 + 0.20 * dirt) if worn else im * (0.92 + 0.08 * dirt)
            im = Image.fromarray(im.clip(0, 255).astype(np.uint8))
            for r in (4, 0):  # a border, so that small copies do not bleed
                sheet.paste(im.resize((px[0] + 2 * r, px[1] + 2 * r)), (x - r, y - r))
            uv = ob.data.uv_layers["src"].data
            for loop in uv:
                u, v = loop.uv
                loop.uv = ((x + u * px[0]) / wide, 1 - (y + (1 - v) * px[1]) / tall)
        path = f"{OUT}/tmp/{self.name}_print.png"
        os.makedirs(os.path.dirname(path), exist_ok=True)
        sheet.save(path)
        m = plain(f"{self.name}_print", (1, 1, 1), image=path, rough=0.5)
        for ob, *_ in placed:
            ob.data.materials[0] = m

    def louvres(self, w, h, pos, m, count=6, rot=(0, 0, 0)):
        for i in range(count):
            y = pos[1] - h / 2 + h * (i + 0.5) / count
            self.box((w, h / count * 0.75, 0.008), (pos[0], y, pos[2]), m, (0.5, 0, 0), 0.002)

    # -------------------------------------------------------------- output
    def finish(self, size=1024, tex_quality=82):
        os.makedirs(f"{OUT}/glb", exist_ok=True)
        self._print_sheet()
        joined = []
        for node, obs in self.nodes.items():
            bpy.ops.object.select_all(action="DESELECT")
            for ob in obs:
                if not ob.data.uv_layers.get("src"):
                    ob.data.uv_layers.new(name="src")
                ob.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            if len(obs) > 1:
                bpy.ops.object.join()
            ob = bpy.context.view_layer.objects.active
            ob.name = ob.data.name = node
            o = CONV @ self.origins.get(node, Vector((0, 0, 0)))
            ob.data.transform(Matrix.Translation(-o))
            ob.location = o
            joined.append(ob)

        baked = []
        for ob in list(joined):
            kinds = [s.material["kind"] for s in ob.material_slots]
            if "bake" in kinds and "plain" in kinds:  # split so the atlas only holds baked faces
                bpy.ops.object.select_all(action="DESELECT")
                ob.select_set(True)
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.mode_set(mode="EDIT")
                bpy.ops.mesh.select_all(action="DESELECT")
                for i, k in enumerate(kinds):
                    if k == "plain":
                        ob.active_material_index = i
                        bpy.ops.object.material_slot_select()
                bpy.ops.mesh.separate(type="SELECTED")
                bpy.ops.object.mode_set(mode="OBJECT")
                part = next(o for o in bpy.context.selected_objects if o != ob)
                for o in (ob, part):
                    bpy.ops.object.select_all(action="DESELECT")
                    o.select_set(True)
                    bpy.context.view_layer.objects.active = o
                    bpy.ops.object.material_slot_remove_unused()
                part["owner"] = ob.name
                joined.append(part)
                baked.append(ob)
            elif "bake" in kinds:
                baked.append(ob)

        tris = sum(len(p.vertices) - 2 for o in joined for p in o.data.polygons)
        if baked:
            self._bake(baked, size)
        for ob in joined:  # rejoin the unbaked faces with their node
            if ob.get("owner"):
                target = bpy.data.objects[ob["owner"]]
                bpy.ops.object.select_all(action="DESELECT")
                ob.data.uv_layers["src"].name = target.data.uv_layers[0].name
                ob.select_set(True)
                target.select_set(True)
                bpy.context.view_layer.objects.active = target
                bpy.ops.object.join()
        path = f"{OUT}/glb/{self.name}.glb"
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="WEBP", export_image_quality=tex_quality, export_apply=True, export_animations=False, export_extras=False)
        print(f"{self.name}: {tris} tris, {os.path.getsize(path) // 1024} KB", flush=True)

    def _bake(self, obs, size):
        bpy.ops.object.select_all(action="DESELECT")
        for ob in obs:
            layer = ob.data.uv_layers.new(name="atlas")
            ob.data.uv_layers.active = layer
            layer.active_render = True
            ob.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003, scale_to_bounds=False)
        # Room around every patch, or its neighbour's paint shows along the edge.
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(margin_method="FRACTION", margin=7 / size, rotate=True)
        bpy.ops.object.mode_set(mode="OBJECT")

        scene = bpy.context.scene
        scene.render.bake.margin, scene.render.bake.margin_type = 3, "EXTEND"
        images = {}
        mats = {s.material for ob in obs for s in ob.material_slots}
        for channel in ("col", "arm", "nor"):
            img = bpy.data.images.new(f"{self.name}_{channel}", size, size, alpha=False)
            img.colorspace_settings.name = "sRGB" if channel == "col" else "Non-Color"
            images[channel] = img
            for m in mats:
                b, sock = SOCKETS[m.name]
                tex = b.n("ShaderNodeTexImage", image=img)
                b.t.nodes.active = tex
                if channel != "nor":
                    em = b.n("ShaderNodeEmission", {"Color": sock[channel]})
                    b.t.links.new(em.outputs[0], sock["out"].inputs[0])
                else:
                    b.t.links.new(sock["bsdf"], sock["out"].inputs[0])
            if channel == "nor":
                bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
            else:
                bpy.ops.object.bake(type="EMIT")

        final = Nodes(f"{self.name}_baked")
        uv = final.n("ShaderNodeUVMap", uv_map="atlas").outputs[0]
        c = final.n("ShaderNodeTexImage", {"Vector": uv}, image=images["col"])
        a = final.n("ShaderNodeTexImage", {"Vector": uv}, image=images["arm"])
        nn = final.n("ShaderNodeTexImage", {"Vector": uv}, image=images["nor"])
        sep = final.n("ShaderNodeSeparateColor", {0: a.outputs[0]})
        nm = final.n("ShaderNodeNormalMap", {"Color": nn.outputs[0]})
        bsdf = final.n("ShaderNodeBsdfPrincipled", {"Base Color": c.outputs[0], "Roughness": sep.outputs[1], "Metallic": sep.outputs[2], "Normal": nm.outputs[0]})
        final.n("ShaderNodeOutputMaterial", {"Surface": bsdf.outputs[0]})
        ao = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        ao.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        grp = final.n("ShaderNodeGroup", node_tree=ao)
        final.t.links.new(sep.outputs[0], grp.inputs[0])
        for ob in obs:
            ob.data.materials.clear()
            ob.data.materials.append(final.mat)
            ob.data.uv_layers.remove(ob.data.uv_layers["src"])


# ------------------------------------------------------------------ printing
def label(lines, size=(512, 128), bg="#d9d3bf", fg="#1a1a18", border=True, sizes=None, font=FONT):
    im = Image.new("RGB", size, bg)
    d = ImageDraw.Draw(im)
    if border:
        d.rectangle((6, 6, size[0] - 7, size[1] - 7), outline=fg, width=max(2, size[1] // 50))
    lines = lines if isinstance(lines, list) else [lines]
    pad = size[1] * 0.12
    h = (size[1] - 2 * pad) / len(lines)
    for i, text in enumerate(lines):
        px = int((sizes[i] if sizes else 0.72) * h)
        while px > 6 and d.textlength(text, ImageFont.truetype(font, px)) > size[0] * 0.88:
            px -= 1
        d.text((size[0] / 2, pad + h * (i + 0.5)), text, fg, ImageFont.truetype(font, px), anchor="mm")
    return im


def gauge(title, unit, lo, hi, n=5, red=0.8, size=512):
    im = Image.new("RGB", (size, size), "#e6e1cf")
    d = ImageDraw.Draw(im)
    c, R = size / 2, size * 0.42
    ang = lambda f: math.radians(225 - 270 * f)
    d.arc((c - R, c - R, c + R, c + R), 135 + 270 * red, 405, fill="#a3231a", width=size // 28)
    for i in range(n * 10 + 1):
        f = i / (n * 10)
        L = 0.17 if i % 10 == 0 else 0.09 if i % 5 == 0 else 0.05
        x, y = math.cos(ang(f)), -math.sin(ang(f))
        d.line((c + x * R, c + y * R, c + x * R * (1 - L), c + y * R * (1 - L)), fill="#15130f", width=5 if i % 10 == 0 else 2)
        if i % 10 == 0:
            d.text((c + x * R * 0.68, c + y * R * 0.68), str(round(lo + (hi - lo) * f)), "#15130f", ImageFont.truetype(FONT, size // 15), anchor="mm")
    d.text((c, c + size * 0.2), unit, "#15130f", ImageFont.truetype(FONT, size // 13), anchor="mm")
    d.text((c, c + size * 0.33), title, "#15130f", ImageFont.truetype(FONT, size // 20), anchor="mm")
    return im


def hazard(size=(512, 64), stripe=48):
    im = Image.new("RGB", size, "#c99a1c")
    d = ImageDraw.Draw(im)
    for x in range(-size[1], size[0] + size[1], stripe * 2):
        d.polygon([(x, size[1]), (x + stripe, size[1]), (x + stripe + size[1], 0), (x + size[1], 0)], fill="#17171a")
    return im
