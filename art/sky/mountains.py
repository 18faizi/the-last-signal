"""mountains.py OUT [WIDTH SAMPLES]: grows a mountain range round the station by
letting rivers and landslides cut an uplifted plateau, then renders it by
moonlight as a 360 degree strip with a transparent sky.

The strip's left edge looks along the game's +Z and azimuth grows towards +X.
"""
import math, os, sys
import numpy as np

out = sys.argv[1]
WIDTH, SAMPLES = (int(v) for v in (sys.argv[2:4] or ("2048", "24")))
LOW, HIGH = -4.0, 26.0  # degrees of elevation covered
N, SPAN = 1100, 16500.0  # grid cells and metres a side
CELL = SPAN / N
FINE = 3  # times finer for the last cuts


def value_noise(shape, scale, seed, octaves=5, gain=0.5):
    from scipy.ndimage import zoom

    rng = np.random.default_rng(seed)
    total, amp, size = np.zeros(shape, np.float32), 1.0, scale
    for _ in range(octaves):
        n = max(4, int(math.ceil(shape[0] / size)) + 3)
        grid = rng.random((n, n)).astype(np.float32)
        z = zoom(grid, (shape[0] / size + 3) / n * size, order=3)
        ox, oy = rng.integers(0, max(1, z.shape[0] - shape[0] + 1), 2) if z.shape[0] > shape[0] else (0, 0)
        total += amp * z[ox : ox + shape[0], oy : oy + shape[1]]
        amp *= gain
        size = max(2.0, size / 2)
    total -= total.min()
    return total / total.max()


def grow():
    """Stream-power erosion against uplift (Braun & Willett's ordering)."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) * CELL - SPAN / 2  # x: game x, y: game z
    r, az = np.hypot(x, y), np.arctan2(x, y)
    warp = value_noise((N, N), 260, 3) - 0.5
    # Flat valley round the station; it opens to a fjord behind the road.
    reach = 1350 + 1500 * warp + 2600 * np.exp(-(((np.angle(np.exp(1j * (az + 1.75)))) / 0.42) ** 2))
    reach += 1500 * np.exp(-(((np.angle(np.exp(1j * (az - 2.75)))) / 0.2) ** 2))
    lift = np.clip((r - reach) / 1500, 0, 1)
    # One great peak beyond the station, a lesser one across the road from it,
    # low passes between: no range is the same height all the way round.
    turn = lambda a: np.angle(np.exp(1j * (az - a)))
    bell = lambda a, w: np.exp(-((turn(a) / w) ** 2))
    tall = 0.42 + 0.55 * value_noise((N, N), 420, 8, 3)
    tall += 0.95 * bell(1.22, 0.17) * np.exp(-(((r - 3600) / 1300) ** 2))
    tall += 0.55 * bell(2.32, 0.2) + 0.5 * bell(-0.5, 0.25) + 0.4 * bell(-2.6, 0.3)
    tall *= 1 - 0.62 * bell(1.83, 0.13) - 0.6 * bell(0.35, 0.16) - 0.5 * bell(-1.2, 0.2)
    lift = 11 * lift * lift * (3 - 2 * lift) * tall
    h = lift * 5 + value_noise((N, N), 90, 5) * 14 * (0.1 + lift / 11)
    base = lift <= 0.04
    base[0], base[-1], base[:, 0], base[:, -1] = True, True, True, True
    hard = 0.75 + 0.5 * value_noise((N, N), 60, 13)

    step = eroder()
    h = h.astype(np.float32)
    jitter = np.random.default_rng(1)
    for i in range(170):
        h = h + (jitter.random((N, N)) * (0.6 if i < 120 else 0.15) * (~base)).astype(np.float32)
        h = step(h, lift.astype(np.float32), base, hard.astype(np.float32), 1.0, CELL, 0.085, 0.95)
    print("peaks", np.percentile(h, [50, 90, 99, 100]), flush=True)
    return h


def eroder():
    from numba import njit

    @njit(cache=False)
    def step(h, lift, base, hard, dt, cell, k, steep):
        n = h.shape[0]
        size = n * n
        flat = h.ravel()
        down = np.empty(size, np.int32)
        dist = np.ones(size, np.float32)
        for i in range(n):
            for j in range(n):
                p = i * n + j
                down[p] = p
                if base[i, j]:
                    continue
                best = 0.0
                for di in range(-1, 2):
                    for dj in range(-1, 2):
                        if di == 0 and dj == 0:
                            continue
                        a, b = i + di, j + dj
                        if a < 0 or b < 0 or a >= n or b >= n:
                            continue
                        d = cell * (1.4142 if di and dj else 1.0)
                        s = (h[i, j] - h[a, b]) / d
                        if s > best:
                            best = s
                            down[p] = a * n + b
                            dist[p] = d
        order = np.argsort(flat)
        area = np.full(size, cell * cell, np.float32)
        for q in range(size - 1, -1, -1):
            p = order[q]
            if down[p] != p:
                area[down[p]] += area[p]
        for q in range(size):
            p = order[q]
            t = down[p]
            i, j = p // n, p % n
            if base[i, j]:
                continue
            flat[p] += lift[i, j] * dt
            if t == p:
                continue
            f = k * hard[i, j] * dt * area[p] ** 0.45 / dist[p]
            flat[p] = (flat[p] + f * flat[t]) / (1 + f)
            limit = flat[t] + steep * hard[i, j] * dist[p]
            if flat[p] > limit:
                flat[p] = limit
        return flat.reshape(n, n)

    return step


def refine(h):
    """Cuts the gullies and ribs that the coarse grid is too blunt for."""
    from scipy.ndimage import zoom

    n = N * FINE
    f = zoom(h, FINE, order=3).astype(np.float32)
    cell = SPAN / n
    # Rough ground first: water needs somewhere to start.
    high = np.clip((f - 30) / 260, 0, 1)
    f += ((value_noise((n, n), 48, 31, 5, 0.6) - 0.5) * 95 * high).astype(np.float32)
    base = f < 14
    base[0], base[-1], base[:, 0], base[:, -1] = True, True, True, True
    hard = (0.55 + 0.9 * value_noise((n, n), 70, 33, 4)).astype(np.float32)
    rng = np.random.default_rng(4)
    step = eroder()
    for i in range(26):
        f += rng.random((n, n), np.float32) * 1.4 * high.astype(np.float32)
        f = step(f, (high * 1.6).astype(np.float32), base, hard, 1.0, cell, 0.055, 1.25)
        print("fine", i, flush=True)
    return f.astype(np.float32)


def render(h):
    import bpy
    from scipy.ndimage import gaussian_filter, map_coordinates

    n = h.shape[0]
    cell = SPAN / n
    az_n, r_n = min(WIDTH, 8192) // 2 + 1, 1500
    r = 420 * (SPAN / 2 * 1.38 / 420) ** (np.linspace(0, 1, r_n) ** 0.9)
    az = np.linspace(0, 2 * np.pi, az_n)
    R, A = np.meshgrid(r, az, indexing="ij")
    X, Z = R * np.sin(A), R * np.cos(A)
    at = lambda f: map_coordinates(f, [(Z + SPAN / 2) / cell, (X + SPAN / 2) / cell], order=1, mode="nearest")
    slope = np.hypot(*np.gradient(gaussian_filter(h, 0.8), cell))
    broad = np.hypot(*np.gradient(gaussian_filter(h, 7), cell))
    # Wind packs snow into the gullies and strips the ribs between them.
    gully = np.clip((gaussian_filter(h, 3) - h) / 4, -1.5, 1.5)
    bowl = np.clip((gaussian_filter(h, 16) - h) / 16, -1.5, 1.5)
    bare_ = (0.55 * slope + 0.75 * broad - 1.4) * 1.5 - 0.55 * gully - 0.3 * bowl
    H = at(h)
    H = np.where(R > SPAN / 2 * 1.02, np.minimum(H, 60), H)
    co = np.stack([-X, -Z, H - 2], -1).astype(np.float32).reshape(-1, 3)
    i = np.arange((r_n - 1) * (az_n - 1)).reshape(r_n - 1, az_n - 1)
    a = (np.arange(r_n - 1)[:, None] * az_n + np.arange(az_n - 1)[None]).ravel()
    faces = np.stack([a, a + 1, a + az_n + 1, a + az_n], 1).astype(np.int32)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    me = bpy.data.meshes.new("range")
    me.vertices.add(len(co))
    me.vertices.foreach_set("co", co.ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    bare = me.attributes.new("bare", "FLOAT", "POINT")
    rock = np.clip(at(bare_) + 0.5, 0, 1.6)
    bare.data.foreach_set("value", rock.astype(np.float32).ravel())
    ob = bpy.data.objects.new("range", me)
    s.collection.objects.link(ob)

    m = bpy.data.materials.new("range")
    m.use_nodes = True
    t = m.node_tree
    new, L = t.nodes.new, t.links.new
    b = t.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.8
    geo, attr = new("ShaderNodeNewGeometry"), new("ShaderNodeAttribute")
    attr.attribute_name = "bare"
    def noise(scale, detail, stretch=(1, 1, 1)):
        mp, n = new("ShaderNodeMapping"), new("ShaderNodeTexNoise")
        mp.inputs["Scale"].default_value = stretch
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        n.inputs["Roughness"].default_value = 0.68
        L(geo.outputs["Position"], mp.inputs[0])
        L(mp.outputs[0], n.inputs[0])
        return n.outputs[0]
    def calc(op, a, b_, c=None):
        n = new("ShaderNodeMath")
        n.operation = op
        for k, v in enumerate((a, b_, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            else:
                L(v, n.inputs[k])
        return n.outputs[0]
    strata = noise(0.02, 10, (0.4, 0.4, 2.4))
    grain = noise(0.06, 12)
    # Rock shows where it is steep, broken up by ledges that hold snow.
    k = calc("MULTIPLY_ADD", calc("ADD", strata, grain), 1.3, -1.3)
    k = calc("ADD", attr.outputs["Fac"], k)
    ramp = new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.45, (0.80, 0.84, 0.90, 1)
    e[1].position, e[1].color = 1.15 / 1.2, (0.045, 0.047, 0.054, 1)
    dusted = e.new(0.68)  # a dusting over broken rock
    dusted.color = (0.24, 0.25, 0.28, 1)
    L(k, ramp.inputs[0])
    # Air between: far slopes fade into the night.
    L(ramp.outputs[0], b.inputs["Base Color"])
    bump = new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.9, 9
    L(calc("ADD", strata, grain), bump.inputs["Height"])
    L(bump.outputs[0], b.inputs["Normal"])
    far, mix, air = new("ShaderNodeCameraData"), new("ShaderNodeMixShader"), new("ShaderNodeEmission")
    air.inputs[0].default_value, air.inputs[1].default_value = (0.055, 0.09, 0.15, 1), 0.9
    split = new("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], split.inputs[0])
    # Cold air lies in the valley: the foot of a slope is paler than its top.
    low = calc("EXPONENT", calc("MULTIPLY", split.outputs[2], -1 / 170), 0)
    thick = calc("MULTIPLY_ADD", low, 1.7, 0.75)
    way = calc("MULTIPLY", calc("MULTIPLY", far.outputs["View Distance"], -1 / 6200), thick)
    haze = calc("SUBTRACT", 1.0, calc("EXPONENT", way, 0))
    out_ = t.nodes["Material Output"]
    L(haze, mix.inputs[0])
    L(b.outputs[0], mix.inputs[1])
    L(air.outputs[0], mix.inputs[2])
    L(mix.outputs[0], out_.inputs[0])
    me.materials.append(m)

    moon = bpy.data.objects.new("moon", bpy.data.lights.new("moon", "SUN"))
    moon.data.energy, moon.data.angle, moon.data.color = 2.6, 0.009, (0.72, 0.84, 1)
    from mathutils import Vector
    moon.rotation_euler = Vector((-0.52, -0.42, -0.62)).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(moon)
    w = s.world = bpy.data.worlds.new("night")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.10, 0.17, 0.27, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.55

    cam = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.location = (0, 0, 4)
    cam.rotation_euler = (math.pi / 2, 0, 0)  # looks along the game's -Z
    c = cam.data
    c.type, c.clip_end = "PANO", 40000
    c.panorama_type = "EQUIRECTANGULAR"
    c.latitude_min, c.latitude_max = math.radians(LOW), math.radians(HIGH)
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = SAMPLES, True, 3
    s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("ART_THREADS", "4"))
    s.render.resolution_x, s.render.resolution_y = WIDTH, int(round(WIDTH * (HIGH - LOW) / 360))
    s.render.resolution_percentage = 100
    s.render.film_transparent = True
    s.view_settings.view_transform = "Raw"
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "OPEN_EXR", "RGBA"
    s.render.image_settings.color_depth = "32"
    s.render.filepath = f"{out}/mountains.exr"
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(s.render.filepath)
    img.colorspace_settings.name = "Non-Color"
    px = np.empty(len(img.pixels), np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(s.render.resolution_y, WIDTH, 4)[::-1]
    # Centre column looks along -Z and right goes towards -X, which is
    # azimuth pi to 3/2 pi: column 0 is +Z already.
    return px


if __name__ == "__main__":
    from PIL import Image

    os.makedirs(out, exist_ok=True)
    cache = f"{out}/height.npy"
    h = np.load(cache) if os.path.exists(cache) else grow()
    np.save(cache, h)
    cache = f"{out}/fine.npy"
    f = np.load(cache) if os.path.exists(cache) else refine(h)
    np.save(cache, f)
    px = render(f)
    a = px[..., 3:]
    rgb = np.where(a > 1e-3, px[..., :3] / np.maximum(a, 1e-3), 0)
    print("light", np.percentile(rgb[a[..., 0] > 0.5].mean(-1), [5, 50, 95, 99.5]))
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(np.maximum(rgb, 1e-9), 1 / 2.4) - 0.055)
    img = np.concatenate([np.clip(srgb, 0, 1), np.clip(a, 0, 1)], -1)
    img = img * 255 + np.random.default_rng(1).random(img.shape) - 0.5
    # Miles of cold air lie before them.
    air = np.array([58, 74, 99])
    img[..., :3] = air + (img[..., :3] - air) * 0.55
    Image.fromarray(np.clip(img + 0.5, 0, 255).astype(np.uint8), "RGBA").save(f"{out}/mountains.png")
