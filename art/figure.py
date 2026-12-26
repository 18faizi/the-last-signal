"""figure.py: the one who stands out there. A tall person in the station's own
hooded parka, arms a little too long, nothing in the hood. The coat is cloth
that has been left to hang and then frozen. Used by outdoor.py (snow_figure).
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


def torso(p):
    return join(
        capsule(p, (0, 0.01, 0.92), (0, 0, 1.36), 0.150, 0.172, 0.74),
        capsule(p, (0, 0.012, 1.535), (0.175, 0.012, 1.475), 0.085, 0.068),
        capsule(p, (0, 0.012, 1.535), (-0.175, 0.012, 1.475), 0.085, 0.068),
        capsule(p, (0, 0.01, 1.5), (0, -0.01, 1.63), 0.085, 0.07), k=0.09)


def arm(p, s, grow=0.0):
    e, w = (s * 0.298, 0.05, 1.12), (s * 0.318, -0.03, 0.72)
    return join(capsule(p, (s * 0.198, 0.012, 1.462), e, 0.068 + grow, 0.054 + grow),
                capsule(p, e, w, 0.058 + grow, 0.05 + grow), k=0.02)


def mitt(p, s):
    return join(capsule(p, (s * 0.318, -0.03, 0.73), (s * 0.314, -0.05, 0.575), 0.040, 0.043, 1.25),
                capsule(p, (s * 0.308, -0.055, 0.67), (s * 0.286, -0.095, 0.605), 0.020, 0.018), k=0.025)


def leg(p, s):
    return join(capsule(p, (s * 0.095, 0.0, 0.95), (s * 0.112, 0.004, 0.30), 0.105, 0.078),
                capsule(p, (s * 0.112, 0.004, 0.33), (s * 0.115, 0.006, 0.20), 0.084, 0.088), k=0.03)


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


def collar(p):
    return np.maximum(capsule(p, (0, 0.0, 1.50), (0, -0.018, 1.66), 0.125, 0.105, 0.95), 1.49 - p[..., 2])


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


def coat(material, body):
    """Cloth a size too big, hung on the body and left to fall."""
    def field(p):
        z = p[..., 2]
        skirt = capsule(p, (0, 0.012, 0.40), (0, 0.01, 1.0), 0.232, 0.182, 0.80)
        return join(torso(p) - 0.022, skirt, arm(p, 1, 0.022), arm(p, -1, 0.022), k=0.035)
    ob = add("coat", field, (-0.45, -0.32, 0.1), (0.45, 0.32, 1.66), 0.0125, material)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    gone = [f for f in bm.faces if (lambda c: (abs(c.x) < 0.248 and c.z < 0.455) or (abs(c.x) >= 0.248 and c.z < 0.735) or c.z > 1.595)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    # Open down the front as far as the thigh, where the zip ends.
    split = [e for e in bm.edges if len(e.link_faces) == 2 and all(abs(v.co.x) < 0.0126 and v.co.y < 0 and v.co.z < 0.74 for v in e.verts) and abs((e.verts[0].co - e.verts[1].co).z) > 0.006 and e.verts[0].co.x >= -0.003 and e.verts[1].co.x >= -0.003]
    bmesh.ops.split_edges(bm, edges=split)
    bm.to_mesh(ob.data)
    bm.free()
    hold = ob.vertex_groups.new(name="hold")
    for v in ob.data.vertices:
        z = v.co.z
        w = min(1, max(0, (z - 1.49) / 0.06))
        if w > 0:
            hold.add([v.index], w, "REPLACE")
    body.modifiers.new("hit", "COLLISION")
    body.collision.thickness_outer, body.collision.cloth_friction = 0.006, 8
    c = ob.modifiers.new("cloth", "CLOTH")
    s = c.settings
    s.quality, s.mass = 8, 0.35
    s.tension_stiffness = s.compression_stiffness = 30
    s.shear_stiffness, s.bending_stiffness, s.air_damping = 14, 7, 2
    s.shrink_min = -0.035
    s.vertex_group_mass = "hold"
    s.pin_stiffness = 1
    c.collision_settings.distance_min, c.collision_settings.collision_quality = 0.006, 3
    c.collision_settings.use_self_collision, c.collision_settings.self_distance_min = True, 0.006
    c.point_cache.frame_end = 60
    # A little wind from the side while it freezes.
    wind = bpy.data.objects.new("wind", None)
    bpy.context.collection.objects.link(wind)
    bpy.context.view_layer.objects.active = wind
    wind.rotation_euler = (math.radians(80), 0, math.radians(60))
    bpy.ops.object.select_all(action="DESELECT")
    wind.select_set(True)
    bpy.ops.object.forcefield_toggle()
    wind.field.type, wind.field.strength, wind.field.noise = "WIND", 22, 1
    for f in range(1, 61):
        bpy.context.scene.frame_set(f)
    bpy.context.view_layer.update()
    settle = ob.modifiers.new("settle", "SMOOTH")
    settle.factor, settle.iterations = 0.5, 3
    apply(ob)
    bpy.data.objects.remove(wind)
    body.modifiers.clear()
    # Pockets, the flap over the zip, cuffs and hem stand out a little.
    me = ob.data
    n = len(me.vertices)
    co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", co)
    me.vertices.foreach_get("normal", no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    def patch(x, z, w, h, edge=0.010):
        d = np.maximum(np.abs(np.abs(co[:, 0]) - x) - w, np.abs(co[:, 2] - z) - h)
        return np.clip(0.5 - d / edge, 0, 1) * (no[:, 1] < -0.3)
    lift = 0.012 * patch(0.115, 0.98, 0.062, 0.085) + 0.006 * patch(0.115, 1.055, 0.068, 0.022)
    lift += 0.009 * patch(0.105, 1.33, 0.048, 0.055) + 0.005 * patch(0.105, 1.38, 0.054, 0.018)
    lift += 0.008 * np.clip(0.5 - (np.abs(co[:, 0] - 0.008) - 0.026) / 0.008, 0, 1) * (no[:, 1] < -0.3)
    lift += 0.006 * ((np.abs(co[:, 0]) > 0.248) & (co[:, 2] < 0.78))
    co += no * lift[:, None]
    me.vertices.foreach_set("co", co.ravel())
    m = ob.modifiers.new("thick", "SOLIDIFY")
    m.thickness, m.offset = 0.007, -1
    apply(ob)
    ob.data.shade_smooth()
    return ob


def build():
    cloth = stuff("coat", (0.020, 0.022, 0.020), (0.046, 0.048, 0.040), 0.92, 0.5, 320)
    trousers = stuff("trousers", (0.012, 0.013, 0.016), (0.026, 0.027, 0.030), 0.9, 0.5, 260)
    leather = stuff("leather", (0.014, 0.011, 0.009), (0.036, 0.028, 0.021), 0.62, 0.4, 90)
    fur = stuff("fur", (0.030, 0.026, 0.021), (0.105, 0.092, 0.075), 0.95, 1.0, 140)
    void = stuff("void", (0.0008, 0.0008, 0.001), (0.0012, 0.0012, 0.0015), 1.0, 0, 20)
    inner = add("inner", lambda p: join(torso(p), arm(p, 1), arm(p, -1), leg(p, 1), leg(p, -1), k=0.03),
                (-0.45, -0.3, 0.12), (0.45, 0.3, 1.75), 0.016, trousers)
    skin = coat(cloth, inner)
    parts = [inner, skin]
    for s in (1, -1):
        parts.append(add("boot", lambda p, s=s: boot(p, s), (s * 0.12 - 0.12, -0.28, -0.02), (s * 0.12 + 0.12, 0.14, 0.36), 0.009, leather))
        parts.append(add("mitt", lambda p, s=s: mitt(p, s), (s * 0.31 - 0.1, -0.18, 0.49), (s * 0.31 + 0.1, 0.06, 0.84), 0.008, leather))
    parts.append(add("collar", collar, (-0.2, -0.2, 1.44), (0.2, 0.2, 1.82), 0.011, cloth))
    parts.append(add("hood", lambda p: hood(p)[0], (-0.2, -0.3, 1.5), (0.2, 0.24, 1.98), 0.0095, cloth))
    parts.append(add("ruff", ruff, (-0.2, -0.32, 1.5), (0.2, 0.06, 1.98), 0.0068, fur, 1))
    # Spend the triangles where they show: the coat's folds and the outline.
    for o, most in zip(parts, (900, 6200, 420, 300, 420, 300, 300, 1100, 700)):
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = min(1, most / sum(len(f.vertices) - 2 for f in o.data.polygons))
        apply(o)
    parts.append(tufts(fur))
    dark = add("void", lambda p: blob(p, (0, -0.045, 1.725), (0.083, 0.108, 0.112)), (-0.14, -0.2, 1.58), (0.14, 0.12, 1.88), 0.012, void)
    parts.append(dark)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name="UVMap")
    bpy.context.view_layer.objects.active = skin
    bpy.ops.object.join()
    # He leans, very slightly, as nobody standing at ease does.
    skin.data.transform(Matrix.Rotation(math.radians(1.6), 4, "Y"))
    skin.data.transform(Matrix.Scale(1.03, 4))
    return skin
