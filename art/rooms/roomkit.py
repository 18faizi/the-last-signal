"""Builds a finished room as one model: shell, furniture and baked light.

Rooms are authored in the game's own coordinates (metres, left handed, +Y up)
so positions can be copied from the level code. Everything is joined into one
mesh with three UV sets:

  UVMap  tiling coordinates for walls, then the shared atlas for props
  atlas  a unique unwrap that all props' textures are baked into
  light  a unique unwrap for the light maps

The finished GLB holds one mesh per wall finish (material `surface:<id>`, which
the game swaps for its own), one for the props and one per moving part.
"""
import math, os, re, sys

import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TILES = f"{REPO}/public/art/surfaces"
P = lambda x, y, z: Vector((-x, -z, y))


def linear(hexa):
    return [((int(hexa[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)]


class Room:
    def __init__(self, models):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for addon in ("cycles", "io_scene_gltf2"):
            bpy.ops.preferences.addon_enable(module=addon)
        self.models = models
        self.scene = bpy.context.scene
        self.scene.render.engine = "CYCLES"
        self.mats, self.objects, self.weights = {}, [], {}
        self.lights = {}
        self.sky_layer = None
        w = self.scene.world = bpy.data.worlds.new("night")
        w.use_nodes = True
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        self.scene.collection.objects.link(cam)
        self.scene.camera = cam

    # ------------------------------------------------------------ materials
    def surface(self, sid, texture, tile, tint, rough=1.0, metal=None):
        """A tiling finish; `tile`, `tint` must match the game's Surfaces.ts."""
        m = bpy.data.materials.new(f"surface:{sid}")
        m["tile"] = tile
        m.use_nodes = True
        t = m.node_tree
        b = t.nodes["Principled BSDF"]
        img = lambda k: self._image(t, f"{TILES}/{texture}_{k}.webp", k != "diff")
        mix = t.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        t.links.new(img("diff").outputs[0], mix.inputs[6])
        mix.inputs[7].default_value = (*linear(tint), 1)
        t.links.new(mix.outputs[2], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.7 * rough
        b.inputs["Metallic"].default_value = metal or 0
        self.mats[sid] = m

    def flat(self, name, colour, rough=0.6, metal=0.0, image=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*linear(colour), 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if image:
            m.node_tree.links.new(self._image(m.node_tree, image, False).outputs[0], b.inputs["Base Color"])
        self.mats[name] = m

    def _image(self, tree, path, raw):
        n = tree.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(path, check_existing=True)
        if raw:
            n.image.colorspace_settings.name = "Non-Color"
        return n

    # ------------------------------------------------------------- geometry
    def mesh(self, name, faces, mat, weight=1.0, part=None, smooth=False):
        """faces: lists of (game position, uv or None)."""
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")
        for f in faces:
            face = bm.faces.new([bm.verts.new(P(*p)) for p, _ in f])
            face.smooth = smooth
            for loop, (_, t) in zip(face.loops, f):
                loop[uv].uv = t or (0, 0)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(ob)
        me.materials.append(self.mats[mat])
        return self._keep(ob, weight, part)

    def _keep(self, ob, weight, part):
        ob["weight"], ob["part"] = weight, part or ""
        self.objects.append(ob)
        return ob

    def panel(self, name, axis, at, sign, a0, a1, b0, b1, mat, holes=(), step=1.6):
        """A flat piece of wall, floor or ceiling facing `sign` along `axis`."""
        tile = self.mats[mat].get("tile", 1.0)
        cut = lambda lo, hi, i: sorted(
            {lo, hi, *(h[i + k] for h in holes for k in (0, 1) if lo < h[i + k] < hi)}
        )
        faces = []
        us, vs = cut(a0, a1, 0), cut(b0, b1, 2)
        for u0, u1 in zip(us, us[1:]):
            for v0, v1 in zip(vs, vs[1:]):
                cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
                if any(h[0] < cu < h[1] and h[2] < cv < h[3] for h in holes):
                    continue
                ring = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                pts = []
                for u, v in ring:
                    p = {"x": (at, v, u), "y": (u, at, v), "z": (u, v, at)}[axis]
                    pts.append((p, (u / tile, v / tile)))
                n = (P(*pts[1][0]) - P(*pts[0][0])).cross(P(*pts[2][0]) - P(*pts[0][0]))
                want = P(*{"x": (sign, 0, 0), "y": (0, sign, 0), "z": (0, 0, sign)}[axis])
                faces.append(pts if n.dot(want) > 0 else pts[::-1])
        return self.mesh(name, faces, mat)

    def box(self, name, lo, hi, mat, bevel=0.0, weight=1.0, part=None, turn=0.0, about=None):
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        a, b = P(*lo), P(*hi)
        size = [abs(b[i] - a[i]) for i in range(3)]
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.6, affect="EDGES")
        spin = Matrix.Rotation(-turn, 4, "Z")
        bm.transform(Matrix.Translation((a + b) / 2) @ spin)
        uv = bm.loops.layers.uv.new("UVMap")
        tile = self.mats[mat].get("tile", 1.0)
        for f in bm.faces:
            f.smooth = bool(bevel)
            k = max(range(3), key=lambda i: abs(f.normal[i]))
            i, j = [(1, 2), (0, 2), (0, 1)][k]
            for l in f.loops:
                l[uv].uv = (l.vert.co[i] / tile, l.vert.co[j] / tile)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(ob)
        me.materials.append(self.mats[mat])
        return self._keep(ob, weight, part)

    def tube(self, name, points, radius, mat, weight=0.6, sides=8, smooth_path=True):
        """A pipe or cable through the given game positions."""
        cu = bpy.data.curves.new(name, "CURVE")
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", radius, max(0, sides // 4 - 1)
        cu.resolution_u, cu.use_fill_caps = 5, True
        sp = cu.splines.new("BEZIER" if smooth_path else "POLY")
        if smooth_path:
            sp.bezier_points.add(len(points) - 1)
            for bp_, p in zip(sp.bezier_points, points):
                bp_.co = P(*p)
                bp_.handle_left_type = bp_.handle_right_type = "AUTO"
        else:
            sp.points.add(len(points) - 1)
            for q, p in zip(sp.points, points):
                q.co = (*P(*p), 1)
        ob = bpy.data.objects.new(name, cu)
        self.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        ob = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(ob)
        me.materials.clear()
        me.materials.append(self.mats[mat])
        for poly in me.polygons:
            poly.use_smooth, poly.material_index = True, 0
        self._unwrap(ob)
        return self._keep(ob, weight, None)

    def sheet(self, name, at, size, mat, yaw=0.0, wall=None, curl=0.0, weight=1.6, tilt=0.0):
        """A sheet of paper: flat on something, or on a wall facing `wall`."""
        w, h = size
        n = 5 if curl else 1
        x, y, z = at
        faces = []
        for i in range(n):
            quad = []
            for u, v in ((i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)):
                bend = curl * ((2 * u - 1) ** 2) * (0.5 + 0.5 * v)
                a, b = (u - 0.5) * w, (v - 0.5) * h
                a, b = a * math.cos(tilt) - b * math.sin(tilt), a * math.sin(tilt) + b * math.cos(tilt)
                if wall is None:
                    c, s = math.cos(yaw), math.sin(yaw)
                    p = (x + a * c + b * s, y + bend, z - a * s + b * c)
                else:
                    c, s = math.cos(wall), math.sin(wall)
                    p = (x - a * c + bend * s, y + b, z + a * s + bend * c)
                quad.append((p, (u, v)))
            faces.append(quad)
        ob = self.mesh(name, faces, mat, weight, smooth=bool(curl))
        me = ob.data
        want = P(0, 1, 0) if wall is None else P(math.sin(wall), 0, math.cos(wall))
        if me.polygons[0].normal.dot(want) < 0:
            me.flip_normals()
        return ob

    def model(self, name, at, yaw=0.0, scale=1.0, weight=1.0, pitch=0.0, roll=0.0, parts=None, drop=(), part=None, tris=None):
        """A library model. `parts` maps its node names to moving-part names."""
        path = next(p for d in self.models for p in (f"{d}/{name}.glb", f"{d}/{name}/model.gltf") if os.path.exists(p))
        old = set(self.scene.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in self.scene.objects if o not in old]
        turn = (
            Matrix.Translation(P(*at))
            @ Matrix.Rotation(-yaw, 4, "Z")
            @ Matrix.Rotation(pitch, 4, "X")
            @ Matrix.Rotation(roll, 4, "Y")
            @ Matrix.Scale(scale, 4)
        )
        bpy.context.view_layer.update()
        for o in new:
            if o.type != "MESH" or any(re.search(d, o.name) for d in drop):
                continue
            o.data = o.data.copy()
            self._tidy(o.data)
            o.data.transform(turn @ o.matrix_world)
            pivot = (turn @ o.matrix_world).translation.copy()
            if tris:
                self._thin(o, tris)
            o.parent = None
            o.matrix_world = Matrix.Identity(4)
            own = (parts or {}).get(re.sub(r"\.\d+$", "", o.name))
            if own:
                o["pivot"] = list(pivot)
            self._keep(o, weight, own or part)
        for o in new:
            if o.type != "MESH" or o not in self.objects:
                bpy.data.objects.remove(o)

    def _tidy(self, me):
        """Joins the vertices that files split, so faces share UV islands."""
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bm.to_mesh(me)
        bm.free()
        if me.has_custom_normals:
            me.free_custom_split_normals() if hasattr(me, "free_custom_split_normals") else me.attributes.remove(me.attributes["custom_normal"])
        me.shade_smooth()
        me.set_sharp_from_angle(angle=0.7)

    def _thin(self, ob, limit):
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if tris <= limit:
            return
        m = ob.modifiers.new("thin", "DECIMATE")
        m.ratio = limit / tris
        with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
            bpy.ops.object.modifier_apply(modifier="thin")

    def _unwrap(self, ob):
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.002)
        bpy.ops.object.mode_set(mode="OBJECT")

    # --------------------------------------------------------------- lights
    def light(self, layer, kind, at, power, colour, size=0.1, size_y=None, aim=None, cone=None):
        l = bpy.data.lights.new(layer, kind)
        l.energy, l.color = power, colour
        o = bpy.data.objects.new(layer, l)
        self.scene.collection.objects.link(o)
        o.location = P(*at)
        if kind == "AREA":
            l.shape, l.size, l.size_y = "RECTANGLE", size, size_y or size
        else:
            l.shadow_soft_size = size
        if aim:
            o.rotation_euler = (P(*aim) - P(*at)).to_track_quat("-Z", "Y").to_euler()
        if cone:
            l.spot_size, l.spot_blend = cone, 0.7
        self.lights.setdefault(layer, []).append(o)
        return o

    # --------------------------------------------------------------- output
    def join(self):
        """Joins everything, remembering which part each face belongs to."""
        self.parts = [""] + sorted({o["part"] for o in self.objects} - {""})
        self.pivots = {o["part"]: list(o["pivot"]) for o in self.objects if o.get("pivot")}
        for o in self.objects:
            me = o.data
            for key, value in (("part", self.parts.index(o["part"])), ("weight", o["weight"])):
                a = me.attributes.new(key, "INT" if key == "part" else "FLOAT", "FACE")
                a.data.foreach_set("value", [value] * len(me.polygons))
            me.uv_layers[0].name = "UVMap"
            while len(me.uv_layers) > 1:
                me.uv_layers.remove(me.uv_layers[-1])
            for a in list(me.color_attributes):
                me.color_attributes.remove(a)
        count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
        print("heaviest", [(o.name, count(o)) for o in sorted(self.objects, key=count)[:-13:-1]])
        bpy.ops.object.select_all(action="DESELECT")
        for o in self.objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.objects[0]
        bpy.ops.object.join()
        self.ob = ob = bpy.context.view_layer.objects.active
        ob.name = "room"
        self.is_shell = np.array(
            [ob.material_slots[p.material_index].material.name.startswith("surface:") for p in ob.data.polygons]
        )
        print("triangles", sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)

    def _pack(self, layer, faces, margin, weight):
        """Lays out the given faces' islands; all others are parked outside."""
        ob = self.ob
        me = ob.data
        me.uv_layers.active = me.uv_layers[layer]
        sizes = [len(p.vertices) for p in me.polygons]
        loops = np.repeat(faces, sizes)
        def scale(k):
            uv = np.zeros(len(me.loops) * 2, np.float32)
            me.uv_layers[layer].data.foreach_get("uv", uv)
            uv = uv.reshape(-1, 2) * np.repeat(k, sizes)[:, None]
            uv[~loops] = -3
            me.uv_layers[layer].data.foreach_set("uv", uv.ravel())
        me.polygons.foreach_set("hide", ~faces)
        bpy.context.view_layer.objects.active = ob
        bpy.context.tool_settings.use_uv_select_sync = False
        def edit(*ops):
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.select_all(action="SELECT")
            for op in ops:
                op()
            bpy.ops.object.mode_set(mode="OBJECT")
        edit(bpy.ops.uv.average_islands_scale)
        scale(weight)
        edit(lambda: bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=margin, shape_method="CONVEX"))
        scale(np.ones(len(faces), np.float32))
        me.polygons.foreach_set("hide", np.zeros(len(faces), bool))
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers[layer].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)[loops]
        print(layer, "uv range", uv.min(0), uv.max(0), flush=True)

    def unwrap(self, light_margin, atlas_margin):
        me = self.ob.data
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers.new(name="atlas", do_init=True)
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers.new(name="light", do_init=True)
        weight = np.zeros(len(me.polygons), np.float32)
        me.attributes["weight"].data.foreach_get("value", weight)
        self._pack("atlas", ~self.is_shell, atlas_margin, weight)
        # Outer cladding is lit by the game; props need less light detail
        # than walls and floor, where the soft shadows fall.
        outer = np.array([self.ob.material_slots[p.material_index].material.name == "surface:corrugated" for p in me.polygons])
        self._pack("light", ~outer, light_margin, np.where(self.is_shell, 1.0, 0.75).astype(np.float32))

    def _target(self, name, size, raw):
        img = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color" if raw else "Linear Rec.709"
        for slot in self.ob.material_slots:
            t = slot.material.node_tree
            n = t.nodes.get("bake") or t.nodes.new("ShaderNodeTexImage")
            n.name, n.image = "bake", img
            t.nodes.active = n
        return img

    def _bake(self, img, uv, **kw):
        me = self.ob.data
        me.uv_layers.active = me.uv_layers[uv]
        bpy.ops.object.select_all(action="DESELECT")
        self.ob.select_set(True)
        bpy.context.view_layer.objects.active = self.ob
        bpy.ops.object.bake(margin=6, use_clear=True, **kw)
        a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(img.size[1], img.size[0], 4)[::-1]

    def _emit(self, pick):
        """Temporarily shows one input of every material as plain light."""
        undo = []
        for slot in self.ob.material_slots:
            t = slot.material.node_tree
            out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
            before = out.inputs[0].links[0].from_socket
            e = t.nodes.new("ShaderNodeEmission")
            shader = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
            pick(t, shader, e)
            t.links.new(e.outputs[0], out.inputs[0])
            undo.append((t, e, before, out))
        def restore():
            for t, e, before, out in undo:
                t.links.new(before, out.inputs[0])
                t.nodes.remove(e)
        return restore

    def atlas(self, size):
        """Colour, normal and occlusion/roughness/metal of all props."""
        self.scene.cycles.samples = 4
        def take(socket):
            def pick(t, shader, e):
                s = shader.inputs[socket] if shader else None
                if s is None:
                    return
                if s.links:
                    t.links.new(s.links[0].from_socket, e.inputs[0])
                else:
                    v = s.default_value
                    e.inputs[0].default_value = v if hasattr(v, "__len__") else (v, v, v, 1)
            return pick
        maps = {}
        for key in ("Base Color", "Roughness", "Metallic"):
            restore = self._emit(take(key))
            maps[key] = self._bake(self._target(key, size, True), "atlas", type="EMIT")[..., :3].copy()
            restore()
        maps["Normal"] = self._bake(self._target("Normal", size, True), "atlas", type="NORMAL", normal_space="TANGENT")[..., :3].copy()
        return maps

    def bake_light(self, size, samples, exposure, slide=None):
        """One light map per layer, multiplied by dirt; linear RGB."""
        s = self.scene
        c = s.cycles
        c.max_bounces, c.diffuse_bounces = 7, 6
        c.sample_clamp_indirect = 6
        s.render.bake.use_pass_color = False
        cut = []  # bumps are added by the game; the map only holds light
        for slot in self.ob.material_slots:
            for n in slot.material.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED" and n.inputs["Normal"].links:
                    slot.material.node_tree.links.remove(n.inputs["Normal"].links[0])
        layers = {}
        mask = None
        if slide is not None:
            mask = self._bake(self._part_mask(size), "light", type="EMIT")[..., :1] > 0.5
            self._restore()
        for layer in self.lights:
            for name, obs in self.lights.items():
                for o in obs:
                    o.hide_render = name != layer
            s.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0 if layer == self.sky_layer else 0.0
            c.samples = samples
            img = self._target(layer, size, True)
            shoot = lambda: self._bake(img, "light", type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})[..., :3].copy()
            light = shoot()
            if mask is not None:  # moving parts are lit as they look pulled out
                self._shift(slide)
                c.samples = max(16, samples // 3)
                light = np.where(mask, shoot(), light)
                self._shift(-slide)
            layers[layer] = self._denoise(light * exposure)
            print("baked", layer, layers[layer].mean(), np.percentile(layers[layer], 99), flush=True)
        c.samples = 48
        restore = self._emit(self._dirt)
        dirt = self._denoise(self._bake(self._target("dirt", size, True), "light", type="EMIT")[..., :3])
        restore()
        return {k: v * dirt for k, v in layers.items()}

    def _part_mask(self, size):
        def pick(t, shader, e):
            a = self._node(t, "ShaderNodeAttribute", attribute_name="part")
            t.links.new(a.outputs["Fac"], e.inputs[0])
        self._restore = self._emit(pick)
        self.scene.cycles.samples = 1
        return self._target("mask", size, True)

    def _shift(self, by):
        me = self.ob.data
        part = np.zeros(len(me.polygons), np.int32)
        me.attributes["part"].data.foreach_get("value", part)
        moving = {v for p in me.polygons if part[p.index] for v in p.vertices}
        for v in moving:
            me.vertices[v].co += by
        me.update()

    def _dirt(self, t, shader, e):
        """Grime in corners, along skirtings and in blotches."""
        L = t.links.new
        new = lambda kind, **kw: self._node(t, kind, **kw)
        ao = new("ShaderNodeAmbientOcclusion", samples=8)
        ao.inputs["Distance"].default_value = 0.32
        geo = new("ShaderNodeNewGeometry")
        noise = new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 3.1, 9
        L(geo.outputs["Position"], noise.inputs[0])
        stretch = new("ShaderNodeMapping")
        stretch.inputs["Scale"].default_value = (7, 7, 0.5)
        L(geo.outputs["Position"], stretch.inputs[0])
        streak = new("ShaderNodeTexNoise")
        streak.inputs["Detail"].default_value = 5
        L(stretch.outputs[0], streak.inputs[0])
        def math_(op, a, b, c=0.0):
            m = new("ShaderNodeMath", operation=op)
            for i, v in enumerate((a, b, c)):
                if isinstance(v, bpy.types.NodeSocket):
                    L(v, m.inputs[i])
                else:
                    m.inputs[i].default_value = v
            return m.outputs[0]
        v = math_("MULTIPLY_ADD", noise.outputs[0], 0.7, -0.35)
        v = math_("ADD", v, math_("MULTIPLY_ADD", streak.outputs[0], 0.45, -0.22))
        v = math_("ADD", v, ao.outputs[1])
        ramp = new("ShaderNodeValToRGB")
        r = ramp.color_ramp.elements
        r[0].position, r[0].color = 0.3, (0.3, 0.24, 0.17, 1)
        r[1].position, r[1].color = 0.98, (1, 1, 1, 1)
        L(v, ramp.inputs[0])
        L(ramp.outputs[0], e.inputs[0])

    def _node(self, t, kind, **kw):
        n = t.nodes.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def _denoise(self, a):
        """Runs the map through the compositor's denoiser."""
        import tempfile

        s, size = self.scene, a.shape[0]
        img = bpy.data.images.new("noisy", size, size, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        full = np.ones((size, size, 4), np.float32)
        full[..., :3] = a
        img.pixels.foreach_set(full[::-1].ravel())
        tree = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        src, dn, out = (tree.nodes.new(k) for k in ("CompositorNodeImage", "CompositorNodeDenoise", "NodeGroupOutput"))
        src.image = img
        tree.links.new(src.outputs[0], dn.inputs[0])
        tree.links.new(dn.outputs[0], out.inputs[0])
        s.compositing_node_group = tree
        r = s.render
        r.compositor_device = "CPU"
        r.use_compositing, r.resolution_x, r.resolution_y, r.resolution_percentage = True, size, size, 100
        r.image_settings.file_format, r.image_settings.color_depth = "OPEN_EXR", "32"
        with tempfile.TemporaryDirectory() as d:
            r.filepath = f"{d}/clean.exr"
            bpy.ops.render.render(write_still=True)
            clean = bpy.data.images.load(r.filepath)
            clean.colorspace_settings.name = "Non-Color"
            px = np.empty(size * size * clean.channels, np.float32)
            clean.pixels.foreach_get(px)
        r.use_compositing = False
        return px.reshape(size, size, -1)[::-1, :, :3].copy()

    def export(self, path):
        """Splits the room into its meshes and writes the GLB."""
        ob, me = self.ob, self.ob.data
        me.attributes.active_index = 0
        n = len(me.polygons)
        part = np.zeros(n, np.int32)
        me.attributes["part"].data.foreach_get("value", part)
        # Props now read the atlas; walls keep their tiling.
        loops = np.repeat(self.is_shell, [len(p.vertices) for p in me.polygons])
        a, b = (np.zeros(len(me.loops) * 2, np.float32) for _ in range(2))
        me.uv_layers["UVMap"].data.foreach_get("uv", a)
        me.uv_layers["atlas"].data.foreach_get("uv", b)
        me.uv_layers["UVMap"].data.foreach_set("uv", np.where(np.repeat(loops, 2), a, b))
        me.uv_layers.remove(me.uv_layers["atlas"])
        prop = bpy.data.materials.new("props")
        names = [s.material.name for s in ob.material_slots]
        slot = np.zeros(n, np.int32)
        me.polygons.foreach_get("material_index", slot)
        groups = {}
        for i in range(n):
            name = names[slot[i]] if self.is_shell[i] else "props"
            groups.setdefault((name, int(part[i])), []).append(i)
        keep = []
        for (name, k), faces in groups.items():
            o = ob.copy()
            o.data = me.copy()
            self.scene.collection.objects.link(o)
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bm.faces.ensure_lookup_table()
            inside = set(faces)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in inside], context="FACES")
            for f in bm.faces:
                f.material_index = 0
            bm.to_mesh(o.data)
            bm.free()
            o.data.materials.clear()
            o.data.materials.append(prop if name == "props" else bpy.data.materials[name])
            label = self.parts[k] or name.replace("surface:", "shell_")
            o.name = o.data.name = label
            if self.parts[k] in self.pivots:
                pivot = Vector(self.pivots[self.parts[k]])
                o.data.transform(Matrix.Translation(-pivot))
                o.location = pivot
            keep.append(o)
        for m in {o.data.materials[0] for o in keep}:
            m.node_tree and m.node_tree.nodes.clear()
            m.use_nodes = False
        bpy.ops.object.select_all(action="DESELECT")
        for o in keep:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_animations=False, export_tangents=False)


def save(path, linear_rgb, encode, size=None, quality=90):
    from PIL import Image

    a = np.clip(linear_rgb, 0, None)
    if encode == "srgb":
        a = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-9), 1 / 2.4) - 0.055)
    elif encode == "gamma":  # matches the engine's toLinearSpace
        a = np.power(a, 1 / 2.2)
    rng = np.random.default_rng(1)
    a = a * 255 + (rng.random(a.shape) - 0.5 if encode == "gamma" else 0)
    im = Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8), "RGB")
    if size and im.width != size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=quality, method=6)
