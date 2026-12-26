"""figure.py: the one who stands out there. A tall person in a sentry's long
sheepskin coat, hood up, sleeves hanging past where the hands should end, and
nothing in the hood. Used by outdoor.py (snow_figure).
"""
import math

import bpy, bmesh
import numpy as np
from mathutils import Matrix


# ---- Shapes as distance fields (x right, -y front, z up) ---------------------
def capsule(p, a, b, ra, rb, squash=1.0):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    d = p - (a + t[..., None] * ab)
    d[..., 1] /= squash
    return np.sqrt((d ** 2).sum(-1)) - (ra + (rb - ra) * t)


def blob(p, c, r):
    r = np.array(r, float)
    q = np.sqrt((((p - np.array(c)) / r) ** 2).sum(-1))
    return (q - 1) * r.min()


def join(*ds, k=0.05):
    out = ds[0]
    for d in ds[1:]:
        h = np.clip(0.5 + 0.5 * (d - out) / k, 0, 1)
        out = d * (1 - h) + out * h - k * h * (1 - h)
    return out


def boot(p, s):
    d = join(capsule(p, (s * 0.115, 0.012, 0.26), (s * 0.115, 0.016, 0.07), 0.066, 0.062),
             capsule(p, (s * 0.115, 0.03, 0.052), (s * 0.133, -0.165, 0.045), 0.058, 0.052), k=0.05)
    return np.maximum(d, -p[..., 2] + 0.0)


def hood(p):
    """A deep hood, bowed forward, with an open front."""
    c = math.cos(0.20), math.sin(0.20)
    q = p - np.array((0, -0.012, 1.73))
    q = np.stack([q[..., 0], q[..., 1] * c[0] + q[..., 2] * c[1], -q[..., 1] * c[1] + q[..., 2] * c[0]], -1)
    out = join(blob(q, (0, 0.012, 0.015), (0.122, 0.155, 0.166)),
               capsule(q, (0, -0.09, 0.035), (0, 0.0, 0.03), 0.112, 0.124), k=0.05)
    hole = join(blob(q, (0, -0.135, -0.005), (0.078, 0.145, 0.112)),
                blob(q, (0, -0.03, -0.01), (0.095, 0.112, 0.122)), k=0.03)
    return np.maximum(out, -hole), q


def rim(t):
    """The edge of the opening, in the hood's own frame."""
    return np.stack([0.088 * np.cos(t), -0.150 + 0.030 * np.sin(t) ** 2, 0.005 + 0.123 * np.sin(t)], -1)


def ruff(p):
    """The hide the fur grows from."""
    _, q = hood(p)
    t = np.arctan2((q[..., 2] - 0.005) / 1.4, q[..., 0])
    return np.sqrt(((q - rim(t)) ** 2).sum(-1)) - 0.017


def tufts(material, count=420):
    """Matted, frozen fur: thin blades that lean outwards and forwards."""
    rng = np.random.default_rng(4)
    c, s = math.cos(0.20), math.sin(0.20)
    verts, faces = [], []
    for t in rng.uniform(0, 2 * math.pi, count):
        e = rim(np.array(t))
        out = np.array((math.cos(t), rng.uniform(-1.1, 0.35), math.sin(t) * 1.15)) + rng.normal(0, 0.22, 3)
        out /= np.linalg.norm(out)
        side = np.cross(out, (0, 1, 0)) + rng.normal(0, 0.3, 3)
        side *= rng.uniform(0.004, 0.008) / np.linalg.norm(side)
        foot = e + out * 0.010
        tip = foot + out * rng.uniform(0.022, 0.050) + np.array((0, 0, -0.010))
        n = len(verts)
        for q in (foot - side, foot + side, (foot + tip) / 2 + side * 0.8, (foot + tip) / 2 - side * 0.8, tip):
            verts.append((q[0], q[1] * c - q[2] * s - 0.012, q[1] * s + q[2] * c + 1.73))
        faces += [(n, n + 1, n + 2, n + 3), (n + 3, n + 2, n + 4)]
    me = bpy.data.meshes.new("tufts")
    me.from_pydata(verts, [], faces)
    me.materials.append(material)
    me.shade_smooth()
    ob = bpy.data.objects.new("tufts", me)
    bpy.context.collection.objects.link(ob)
    return ob


# ---- Distance field to mesh (surface nets) -----------------------------------
def surface(field, lo, hi, cell):
    axes = [np.arange(a, b + cell, cell) for a, b in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    v = field(grid)
    n = v.shape
    ins = v < 0
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cut = lambda a, o: a[tuple(slice(o[d], n[d] - 1 + o[d]) for d in range(3))]
    count = sum(cut(ins, c).astype(int) for c in corners)
    live = (count > 0) & (count < 8)
    total, crossings = np.zeros(live.shape + (3,)), np.zeros(live.shape)
    for a in corners:
        for d in range(3):
            if a[d]:
                continue
            b = tuple(a[i] + (i == d) for i in range(3))
            va, vb = cut(v, a), cut(v, b)
            hit = (va < 0) != (vb < 0)
            t = np.where(hit, va / np.where(hit, va - vb, 1), 0)
            at = np.array(a, float) + np.eye(3)[d] * t[..., None]
            total += at * hit[..., None]
            crossings += hit
    ids = np.full(live.shape, -1)
    ids[live] = np.arange(live.sum())
    pos = (np.argwhere(live) + total[live] / crossings[live][:, None]) * cell + np.array(lo)
    faces = []
    for d in range(3):
        u, w = (d + 1) % 3, (d + 2) % 3
        a = np.take(ins, range(n[d] - 1), d)
        b = np.take(ins, range(1, n[d]), d)
        for at in np.argwhere(a != b):
            if at[u] < 1 or at[w] < 1 or at[u] >= n[u] - 1 or at[w] >= n[w] - 1:
                continue
            quad = []
            for du, dw in ((1, 1), (0, 1), (0, 0), (1, 0)):
                q = at.copy()
                q[u] -= du
                q[w] -= dw
                quad.append(ids[tuple(q)])
            faces.append(quad if a[tuple(at)] else quad[::-1])
    return pos, faces


def add(name, field, lo, hi, cell, material, smooth=2):
    v, f = surface(field, lo, hi, cell)
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], f)
    me.materials.append(material)
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if smooth:
        m = ob.modifiers.new("s", "SMOOTH")
        m.factor, m.iterations = 0.5, smooth
        apply(ob)
    return ob


def apply(ob):
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = done


# ---- Materials ---------------------------------------------------------------
def stuff(name, dark, light, rough, bump, scale):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    geo = t.nodes.new("ShaderNodeNewGeometry")
    big, fine, ramp, bp = (t.nodes.new(k) for k in ("ShaderNodeTexNoise", "ShaderNodeTexNoise", "ShaderNodeValToRGB", "ShaderNodeBump"))
    for n, k in ((big, 6), (fine, scale)):
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = k, 8
        t.links.new(geo.outputs["Position"], n.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.36, (*dark, 1), 0.66, (*light, 1)
    t.links.new(big.outputs[0], ramp.inputs[0])
    t.links.new(ramp.outputs[0], b.inputs["Base Color"])
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = bump, 0.006
    t.links.new(fine.outputs[0], bp.inputs["Height"])
    t.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def drape(p):
    """The coat: heavy hide that falls straight from the shoulders and breaks
    into deep folds lower down, hanging a little to one side in the wind."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    low = np.clip((1.25 - z) / 1.1, 0, 1)
    q = p.copy()
    q[..., 0] = x - 0.030 * low ** 2
    q[..., 1] = y - 0.035 * low ** 2
    turn = np.arctan2(q[..., 1] / 0.8, q[..., 0])
    fold = np.sin(7 * turn + 0.9 * np.sin(2.1 * z + 0.4) + 1.3) * 0.6 + np.sin(12 * turn - 1.7 * z + 2.0) * 0.28
    fold += 0.5 * np.sin(4 * turn + 2.2 * z)
    skirt = capsule(q, (0, 0.012, 0.02), (0, 0.004, 1.16), 0.300, 0.196, 0.80) - 0.052 * low ** 1.1 * fold
    chest = join(capsule(p, (0, 0.01, 1.05), (0, 0, 1.36), 0.196, 0.190, 0.80),
                 capsule(p, (0, 0.012, 1.55), (0.205, 0.014, 1.455), 0.105, 0.088),
                 capsule(p, (0, 0.012, 1.55), (-0.205, 0.014, 1.440), 0.105, 0.088), k=0.10)
    # Cloth pulled down from the shoulders: long shallow creases.
    chest = chest - 0.006 * np.sin(31 * x + 5 * z) * np.clip((1.42 - z) / 0.25, 0, 1)
    return join(chest, skirt, k=0.08)


def sleeve(p, s):
    """Long enough to cover the hand, crushed into rings where it bends."""
    a, e, w = (s * 0.222, 0.012, 1.445), (s * 0.312, 0.045, 1.07), (s * 0.322, -0.035, 0.60)
    d = join(capsule(p, a, e, 0.094, 0.078), capsule(p, e, w, 0.078, 0.090), k=0.04)
    z = p[..., 2] + 0.25 * s * p[..., 0] + 0.3 * p[..., 1]
    bend = np.exp(-(((p[..., 2] - 1.06) / 0.15) ** 2)) + 0.8 * np.exp(-(((p[..., 2] - 0.72) / 0.10) ** 2))
    return d - 0.0085 * bend * np.sin(74 * z + 1.7 * np.sin(9 * p[..., 0]) + s) - 0.004 * np.sin(23 * z)


def front(z):
    """Where one side of the coat laps over the other."""
    return 0.040 + 0.012 * np.sin(3.1 * z) - 0.030 * np.clip((1.25 - z) / 1.1, 0, 1) ** 2


def shell(p):
    d = join(drape(p), sleeve(p, 1), sleeve(p, -1), k=0.026)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    # The lap: a step down one side of the opening.
    step = np.clip((front(z) - x) / 0.012, 0, 1) * np.clip((x + 0.30) / 0.2, 0, 1) * (y < 0)
    d = d - 0.010 * step
    # Turned-out wool at the hem and the cuffs.
    hem = 0.105 + 0.022 * np.sin(5 * x + 2) + 0.02 * y
    wool = np.exp(-(((z - hem - 0.035) / 0.030) ** 2)) * (np.abs(x) < 0.40)
    for s in (1, -1):
        wool = wool + np.exp(-(((z - 0.560) / 0.030) ** 2)) * (s * x > 0.215)
    d = d - 0.016 * np.clip(wool, 0, 1) * (1 + 0.5 * np.sin(61 * x + 40 * y) * np.sin(57 * z))
    return np.maximum(d, np.where(np.abs(x) > 0.225, np.where(z < 0.62, 0.528 - z, d), hem - z))


def coat(hide):
    return add("coat", shell, (-0.50, -0.40, 0.02), (0.50, 0.42, 1.70), 0.0105, hide, 1)


def show_wool(ob):
    """Marks where the wool shows, for the material to fade towards."""
    me = ob.data
    at = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", at)
    p = at.reshape(-1, 3).astype(float)
    x, y, z = p.T
    arm = np.minimum(sleeve(p, 1), sleeve(p, -1)) < drape(p)
    ragged = 0.010 * np.sin(47 * x + 31 * y) + 0.006 * np.sin(113 * x - 67 * y)
    hem = 0.105 + 0.022 * np.sin(5 * x + 2) + 0.02 * y + 0.062 + ragged
    k = np.where(arm, np.clip((0.592 + ragged - z) / 0.02, 0, 1), np.clip((hem - z) / 0.022, 0, 1))
    me.attributes.new("wool", "FLOAT", "POINT").data.foreach_set("value", k.astype(np.float32))


def fade(m, colour, dark):
    """Towards wool where the coat is marked for it."""
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    mark, mix, wool = (t.nodes.new(k) for k in ("ShaderNodeAttribute", "ShaderNodeMix", "ShaderNodeMix"))
    curls = t.nodes.new("ShaderNodeTexNoise")
    geo = next(n for n in t.nodes if n.type == "NEW_GEOMETRY")
    curls.inputs["Scale"].default_value, curls.inputs["Detail"].default_value = 85, 4
    t.links.new(geo.outputs["Position"], curls.inputs[0])
    wool.data_type = mix.data_type = "RGBA"
    wool.inputs[6].default_value, wool.inputs[7].default_value = (*dark, 1), (*colour, 1)
    t.links.new(curls.outputs[0], wool.inputs[0])
    mark.attribute_name = "wool"
    t.links.new(mark.outputs["Fac"], mix.inputs[0])
    t.links.new(b.inputs["Base Color"].links[0].from_socket, mix.inputs[6])
    t.links.new(wool.outputs[2], mix.inputs[7])
    t.links.new(mix.outputs[2], b.inputs["Base Color"])


def toggles(material):
    """Wooden pegs that hold the coat shut."""
    out = []
    for z in (1.40, 1.22, 1.04, 0.86):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.009, depth=0.062, rotation=(0, math.radians(84), 0))
        ob = bpy.context.object
        x = float(front(z)) - 0.012
        # Out from the middle until the coat's surface is met.
        y = next(-0.5 + 0.002 * k for k in range(250) if shell(np.array([[x, -0.5 + 0.002 * k, z]]))[0] < 0)
        ob.location = (x, y - 0.006, z)
        bpy.context.view_layer.update()
        ob.data.transform(ob.matrix_world)
        ob.matrix_world.identity()
        ob.data.materials.append(material)
        out.append(ob)
    return out


def build():
    hide = stuff("hide", (0.022, 0.017, 0.012), (0.060, 0.047, 0.034), 0.78, 0.6, 210)
    fade(hide, (0.17, 0.15, 0.118), (0.035, 0.030, 0.023))
    wool = stuff("wool", (0.045, 0.039, 0.030), (0.125, 0.110, 0.088), 0.97, 1.0, 150)
    cloth = stuff("cloth", (0.012, 0.013, 0.012), (0.030, 0.031, 0.027), 0.92, 0.5, 320)
    leather = stuff("leather", (0.005, 0.0045, 0.004), (0.014, 0.012, 0.010), 0.55, 0.4, 90)
    peg = stuff("peg", (0.05, 0.034, 0.02), (0.10, 0.07, 0.042), 0.6, 0.2, 60)
    void = stuff("void", (0.0008, 0.0008, 0.001), (0.0012, 0.0012, 0.0015), 1.0, 0, 20)
    skin = coat(hide)
    parts = [skin]
    for s in (1, -1):
        parts.append(add("boot", lambda p, s=s: boot(p, s), (s * 0.12 - 0.12, -0.28, -0.02), (s * 0.12 + 0.12, 0.14, 0.36), 0.009, leather))
    # A tall collar of the same wool, turned up round the hood.
    turned = lambda p: np.maximum(np.maximum(
        capsule(p, (0, 0.02, 1.48), (0, 0.022, 1.72), 0.165, 0.146, 0.98),
        -capsule(p, (0, -0.012, 1.40), (0, -0.02, 1.86), 0.112, 0.122, 1.05)),
        np.maximum(1.50 - p[..., 2], p[..., 2] - 1.655 - 0.30 * p[..., 1] - 0.012 * np.sin(17 * p[..., 0] + 1))) - 0.008
    parts.append(add("collar", turned, (-0.22, -0.22, 1.42), (0.22, 0.22, 1.82), 0.010, wool))
    parts.append(add("hood", lambda p: hood(p)[0], (-0.2, -0.3, 1.5), (0.2, 0.24, 1.98), 0.0095, cloth))
    parts.append(add("ruff", ruff, (-0.2, -0.32, 1.5), (0.2, 0.06, 1.98), 0.0068, wool, 1))
    # Spend the triangles where they show: the coat's folds and the outline.
    for o, most in zip(parts, (8600, 260, 260, 900, 1000, 600)):
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = min(1, most / sum(len(f.vertices) - 2 for f in o.data.polygons))
        apply(o)
    show_wool(skin)
    parts += toggles(peg)
    parts.append(tufts(wool, 520))
    # Nobody in there: the far wall of a hollow, not a face.
    hollow = add("void", lambda p: blob(p, (0, -0.040, 1.722), (0.092, 0.122, 0.120)), (-0.14, -0.2, 1.56), (0.14, 0.14, 1.90), 0.012, void)
    bm = bmesh.new()
    bm.from_mesh(hollow.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < -0.075], context="FACES")
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(hollow.data)
    bm.free()
    parts.append(hollow)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name="UVMap")
    bpy.context.view_layer.objects.active = skin
    bpy.ops.object.join()
    # It leans, very slightly, as nobody standing at ease does.
    skin.data.transform(Matrix.Rotation(math.radians(1.6), 4, "Y"))
    skin.data.transform(Matrix.Scale(1.03, 4))
    return skin
