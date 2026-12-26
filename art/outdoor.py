"""outdoor.py MODELS OUT [NAME...]: things that have stood out in the snow.

Takes CC0 scans (and the station's truck), lets snow settle on whatever faces
up, bakes colour, bumps and roughness into one texture set and exports a GLB
with its origin at the bottom centre.
"""
import math, os, re, sys

import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

# name: (scan, part filter, triangles, texture size, scale, snow 0-1, rock tint)
THINGS = {
    "snow_boulder": ("namaqualand_boulder_02", None, 1800, 1024, 1, 0.75, "rock"),
    "snow_boulders": ("namaqualand_boulders_01", None, 3000, 1024, 1, 0.75, "rock"),
    "snow_outcrop": ("rock_face_01", None, 3600, 1024, 1, 0.85, "rock"),
    "snow_crag": ("rock_face_02", None, 3600, 1024, 1, 0.85, "rock"),
    "snow_shore": ("coast_rocks_03", None, 4200, 1024, 1, 0.8, "rock"),
    "snow_car": ("covered_car", None, 9000, 2048, 1, 0.86, None),
    "snow_barrier": ("concrete_road_barrier", None, 1500, 512, 1, 0.6, None),
    "snow_barrel": ("barrel_03", None, 1300, 512, 1, 0.6, None),
    "snow_crate": ("old_military_crate", "_a$", 1800, 512, 1, 0.6, None),
    "snow_aircon": ("exterior_aircon_unit", None, 2600, 512, 1, 0.5, None),
    "snow_tyre": ("old_tyre", None, 1500, 512, 1, 0.6, None),
    "snow_utility": ("utility_box_02", None, 2200, 512, 1, 0.45, None),
    "snow_figure": (None, None, 14000, 1024, 1, 0.42, None),
    "snow_truck": ("truck", None, 26000, 2048, 1, 0.84, None),
}


def bring(models, name, only):
    path = next(p for d in models for p in (f"{d}/{name}.glb", f"{d}/{name}/model.gltf") if os.path.exists(p))
    bpy.ops.import_scene.gltf(filepath=path)
    keep = [o for o in bpy.context.scene.objects if o.type == "MESH" and (not only or re.search(only, o.name))]
    for o in keep:
        world = o.matrix_world.copy()
        o.parent = None
        o.data = o.data.copy()
        o.data.transform(world)
        o.matrix_world = Matrix.Identity(4)
    for o in list(bpy.context.scene.objects):
        if o not in keep:
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in keep:
        o.select_set(True)
    bpy.context.view_layer.objects.active = keep[0]
    if len(keep) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def tarpaulin(truck):
    """Lets a canvas fall over the truck and freeze there."""
    lo = Vector(min(v.co[i] for v in truck.data.vertices) for i in range(3))
    hi = Vector(max(v.co[i] for v in truck.data.vertices) for i in range(3))
    truck.modifiers.new("hit", "COLLISION")
    truck.collision.thickness_outer, truck.collision.cloth_friction = 0.012, 25
    truck.collision.use_culling = False
    # Over the cab and the load; the bonnet stays out in the weather.
    x0, x1 = lo.x - 0.42, 1.2
    y0, y1 = lo.y - 0.72, hi.y + 0.72
    nx, ny = int((x1 - x0) / 0.062), int((y1 - y0) / 0.062)
    bm = bmesh.new()
    grid = [[bm.verts.new((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, hi.z + 0.05)) for j in range(ny + 1)] for i in range(nx + 1)]
    uv = bm.loops.layers.uv.new("UVMap")
    for i in range(nx):
        for j in range(ny):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (a / nx, b / ny)
    me = bpy.data.meshes.new("canvas")
    bm.to_mesh(me)
    bm.free()
    cloth = bpy.data.objects.new("canvas", me)
    bpy.context.collection.objects.link(cloth)
    c = cloth.modifiers.new("cloth", "CLOTH")
    s = c.settings
    s.quality, s.mass = 7, 0.6
    s.tension_stiffness = s.compression_stiffness = 60
    s.shear_stiffness, s.bending_stiffness, s.air_damping = 25, 1.6, 2
    c.collision_settings.distance_min, c.collision_settings.collision_quality = 0.012, 3
    c.collision_settings.use_self_collision, c.collision_settings.self_distance_min = True, 0.012
    c.point_cache.frame_end = 75
    ground = bpy.data.objects.new("ground", bpy.data.meshes.new("ground"))
    ground.data.from_pydata([(-6, -6, 0.02), (6, -6, 0.02), (6, 6, 0.02), (-6, 6, 0.02)], [], [(0, 1, 2, 3)])
    bpy.context.collection.objects.link(ground)
    ground.modifiers.new("hit", "COLLISION")
    for f in range(1, 76):
        bpy.context.scene.frame_set(f)
    bpy.context.view_layer.update()
    done = bpy.data.meshes.new_from_object(cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    cloth.modifiers.clear()
    cloth.data = done
    bpy.data.objects.remove(ground)
    truck.modifiers.clear()
    done.shade_smooth()
    m = bpy.data.materials.new("canvas")
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.85
    n, r = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeValToRGB")
    n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = 3.5, 9
    geo = t.nodes.new("ShaderNodeNewGeometry")
    t.links.new(geo.outputs["Position"], n.inputs[0])
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.35, (0.030, 0.036, 0.022, 1)
    e[1].position, e[1].color = 0.68, (0.085, 0.092, 0.058, 1)
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Base Color"])
    done.materials.clear()
    done.materials.append(m)
    # Rope round the load.
    solid = cloth.modifiers.new("thick", "SOLIDIFY")
    solid.thickness = 0.012
    solid.use_rim = False  # a rim would tie both faces to one patch of texture
    bpy.context.view_layer.objects.active = cloth
    bpy.ops.object.modifier_apply(modifier="thick")
    bpy.ops.object.select_all(action="DESELECT")
    truck.select_set(True)
    cloth.select_set(True)
    bpy.context.view_layer.objects.active = truck
    bpy.ops.object.join()
    return truck


def make(models, out, name):
    source, only, limit, size, scale, snow, tint = THINGS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    if name == "snow_figure":
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import figure
        ob = figure.build()
    else:
        ob = bring(models, source, only)
    if name == "snow_truck":
        ob = tarpaulin(ob)
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if tris > limit:
        m = ob.modifiers.new("d", "DECIMATE")
        m.ratio = limit / tris
        bpy.ops.object.modifier_apply(modifier="d")
    me.shade_smooth()
    me.set_sharp_from_angle(angle=2.2 if name == "snow_figure" else 0.9)
    vs = [v.co for v in me.vertices]
    lo, hi = (Vector(f(v[i] for v in vs) for i in range(3)) for f in (min, max))
    me.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))

    if name in ("snow_car", "snow_truck"):  # weeks of snow: a thick, soft-edged lid
        from mathutils import noise as wave

        me.update()
        top = max(v.co.z for v in me.vertices)
        lift = []
        deep = 1 if name == "snow_car" else 0.7
        for v in me.vertices:
            k = max(0.0, min(1.0, (v.normal.z - 0.35) / 0.5))
            k *= k * (3 - 2 * k) * max(0.0, min(1.0, (v.co.z - 0.35 * top) / (0.25 * top)))
            lift.append(k * deep * (0.10 + 0.05 * wave.noise(v.co * 1.7) + 0.015 * wave.noise(v.co * 7)))
        for v, k in zip(me.vertices, lift):
            v.co.z += k
        me.update()

    # A layout of its own: scans often reuse parts of their texture.
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(me.uv_layers[-1])
    old = me.uv_layers[0]
    old.name = "scan"
    old.active_render = True
    new = me.uv_layers.new(name="UVMap", do_init=True)
    me.uv_layers.active = new
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    if name == "snow_truck":
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(margin_method="FRACTION", margin=0.0015, shape_method="CONVEX")
    else:
        bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")

    s.render.engine = "CYCLES"
    s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("ART_THREADS", "2"))
    s.cycles.samples = 5 if size > 1024 else 12
    targets = {}
    for slot in ob.material_slots:
        t = slot.material.node_tree
        L = t.links.new
        node = lambda kind: t.nodes.new(kind)
        shader = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
        for n in t.nodes:  # the scan's own textures keep their own layout
            if n.type == "TEX_IMAGE" and not n.inputs[0].links:
                u = node("ShaderNodeUVMap")
                u.uv_map = "scan"
                L(u.outputs[0], n.inputs[0])
            if n.type == "NORMAL_MAP":
                n.uv_map = "scan"
        def math_(op, a, b, c=None):
            n = node("ShaderNodeMath")
            n.operation = op
            for k, v in enumerate((a, b, c)):
                if v is None:
                    continue
                if isinstance(v, bpy.types.NodeSocket):
                    L(v, n.inputs[k])
                else:
                    n.inputs[k].default_value = v
            return n.outputs[0]
        geo, split, noise, fine, ao = (node(k) for k in ("ShaderNodeNewGeometry", "ShaderNodeSeparateXYZ", "ShaderNodeTexNoise", "ShaderNodeTexNoise", "ShaderNodeAmbientOcclusion"))
        L(shader.inputs["Normal"].links[0].from_socket if shader.inputs["Normal"].links else geo.outputs["Normal"], split.inputs[0])
        for n, k, d in ((noise, 2.2, 6), (fine, 19, 5)):
            n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = k, d
            L(geo.outputs["Position"], n.inputs[0])
        flat = node("ShaderNodeSeparateXYZ")
        L(geo.outputs["Normal"], flat.inputs[0])
        up = math_("ADD", math_("MULTIPLY", split.outputs[2], 0.45), math_("MULTIPLY", flat.outputs[2], 0.55))
        ao.inputs["Distance"].default_value, ao.samples = 0.5, 4 if size > 1024 else 16
        k = math_("ADD", up, math_("MULTIPLY_ADD", noise.outputs[0], 0.5, -0.25))
        k = math_("ADD", k, math_("MULTIPLY_ADD", fine.outputs[0], 0.24, -0.12))
        # Overhangs above keep a surface bare.
        k = math_("MULTIPLY", k, math_("MULTIPLY_ADD", ao.outputs[1], 0.6, 0.45))
        ramp = node("ShaderNodeMapRange")
        ramp.interpolation_type = "SMOOTHSTEP"
        edge = 1.02 - 0.72 * snow
        ramp.inputs[1].default_value, ramp.inputs[2].default_value = edge - 0.07, edge + 0.09
        L(k, ramp.inputs[0])
        cover = ramp.outputs[0]
        # Rime clings a little to everything else.
        rime = math_("MULTIPLY", math_("SUBTRACT", 1.0, cover), math_("MULTIPLY", fine.outputs[0], {"snow_car": 0.5, "snow_truck": 0.26}.get(name, 0.13)))
        base = shader.inputs["Base Color"]
        def mix(factor, a, b):
            m = node("ShaderNodeMix")
            m.data_type = "RGBA"
            for sock, v in ((m.inputs[0], factor), (m.inputs[6], a), (m.inputs[7], b)):
                if isinstance(v, bpy.types.NodeSocket):
                    L(v, sock)
                else:
                    sock.default_value = v
            return m.outputs[2]
        colour = base.links[0].from_socket if base.links else tuple(base.default_value)
        if tint == "rock":  # tan desert rock becomes dark arctic gneiss
            hsv = node("ShaderNodeHueSaturation")
            hsv.inputs["Saturation"].default_value, hsv.inputs["Value"].default_value = 0.22, 0.62
            L(colour, hsv.inputs["Color"])
            colour = mix(0.35, hsv.outputs[0], (0.05, 0.056, 0.066, 1))
        white = (0.72, 0.77, 0.84, 1)
        colour = mix(cover, mix(rime, colour, white), white)
        rough = shader.inputs["Roughness"]
        rough = mix(cover, rough.links[0].from_socket if rough.links else (rough.default_value,) * 3 + (1,), (0.8, 0.8, 0.8, 1))
        metal = shader.inputs["Metallic"]
        metal = mix(cover, metal.links[0].from_socket if metal.links else (metal.default_value,) * 3 + (1,), (0, 0, 0, 1))
        bump = node("ShaderNodeBump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.6, 0.035
        L(math_("ADD", cover, math_("MULTIPLY", fine.outputs[0], math_("MULTIPLY", cover, 0.3))), bump.inputs["Height"])
        if shader.inputs["Normal"].links:
            L(shader.inputs["Normal"].links[0].from_socket, bump.inputs["Normal"])
        L(bump.outputs[0], shader.inputs["Normal"])
        targets[t] = {"diff": colour, "rough": rough, "metal": metal, "nor": None}

    def bake(kind):
        img = bpy.data.images.new(kind, size, size, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        for t, sockets in targets.items():
            n = t.nodes.new("ShaderNodeTexImage")
            n.image = img
            t.nodes.active = n
            if sockets[kind] is not None:
                e = t.nodes.get("show") or t.nodes.new("ShaderNodeEmission")
                e.name = "show"
                t.links.new(sockets[kind], e.inputs[0])
                t.links.new(e.outputs[0], next(o for o in t.nodes if o.type == "OUTPUT_MATERIAL").inputs[0])
            else:
                sh = next(o for o in t.nodes if o.type == "BSDF_PRINCIPLED")
                t.links.new(sh.outputs[0], next(o for o in t.nodes if o.type == "OUTPUT_MATERIAL").inputs[0])
        bpy.ops.object.bake(type="NORMAL" if kind == "nor" else "EMIT", margin=8, use_clear=True)
        a = np.empty(size * size * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(size, size, 4)

    maps = {k: bake(k) for k in ("diff", "rough", "metal", "nor")}

    def image(key, a, colour):
        img = bpy.data.images.new(key, size, size)
        img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        if colour:
            a = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-9), 1 / 2.4) - 0.055)
        full = np.ones((size, size, 4), np.float32)
        full[..., :3] = np.clip(a, 0, 1)
        img.pixels.foreach_set(full.ravel())
        img.pack()
        return img

    arm = np.dstack([np.ones((size, size)), maps["rough"][..., 0], maps["metal"][..., 0]])
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    def tex(img):
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = img
        return n
    t.links.new(tex(image("diff", maps["diff"][..., :3], True)).outputs[0], b.inputs["Base Color"])
    sp = t.nodes.new("ShaderNodeSeparateColor")
    t.links.new(tex(image("arm", arm, False)).outputs[0], sp.inputs[0])
    t.links.new(sp.outputs[1], b.inputs["Roughness"])
    t.links.new(sp.outputs[2], b.inputs["Metallic"])
    nm = t.nodes.new("ShaderNodeNormalMap")
    t.links.new(tex(image("nor", maps["nor"][..., :3], False)).outputs[0], nm.inputs["Color"])
    t.links.new(nm.outputs[0], b.inputs["Normal"])
    me.materials.clear()
    me.materials.append(m)
    me.polygons.foreach_set("material_index", np.zeros(len(me.polygons), np.int32))
    me.uv_layers.remove(me.uv_layers["scan"])
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    ob.name = me.name = "body"
    path = f"{out}/{name}.glb"
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="WEBP", export_image_quality=82, export_animations=False)
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    d = (hi - lo) * scale
    print(f"{name}: {n} tris, {os.path.getsize(path) // 1024} KB, {d.x:.2f} wide {d.z:.2f} high {d.y:.2f} deep", flush=True)
    look(ob, f"{out}/{name}.png")


def look(ob, path):
    """A quick moonlit picture."""
    s = bpy.context.scene
    d = max(ob.dimensions)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.location = (d * 0.9, -d * 1.15, ob.dimensions.z * 0.5 + d * 0.35)
    cam.rotation_euler = (Vector((0, 0, ob.dimensions.z * 0.42)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("m", bpy.data.lights.new("m", "SUN"))
    sun.data.energy, sun.rotation_euler = 3, (0.8, 0.2, 0.9)
    s.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=d * 8)
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.2, 0.26, 0.36, 1)
    s.cycles.samples, s.cycles.use_denoising = 12, True
    s.render.resolution_x, s.render.resolution_y = 480, 330
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    models, out, *names = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    for n in names or THINGS:
        make(models.split(":"), out, n)
