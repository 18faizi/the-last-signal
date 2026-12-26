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


# Files that call cloth, wood, card, leather or paint metal: what is true of it.
METAL = {
    "sofa|throw_pillows|prop_cardboard|prop_trash_bag|prop_gloves|round_wooden|prop_table$|prop_boots": 0.0,
    "prop_thermos|prop_a4|prop_note_pad|vintage_suitcase|prop_boombox|book_|retro_multimeter|prop_pencil": 0.0,
    "prop_gas_mask|prop_medical|electric_stove|prop_stapler|prop_fire_alarm|wheelchair|long_life|prop_bean": 0.2,
    "desk_supervisor|metal_office_desk|prop_chair|SchoolChair|prop_shelves|prop_television|filing|drawer_cabinet|industrial_storage": 0.3,
}

PAPERS = {"form", "sheet", "grid", "letter", "menu", "order", "roster", "rota", "sectors", "start", "calendar", "sticky"}
AGED = 0.76  # multiplies their stored colour, as `_tint` does

SHEET = (4096, 2048)  # the one picture that holds every printed thing


def print_layout(folder):
    """Where each print lies on the shared sheet: name -> x, y, w, h in pixels."""
    from PIL import Image

    sizes = {f[:-4]: Image.open(f"{folder}/{f}").size for f in sorted(os.listdir(folder)) if f.endswith(".png")}
    order = sorted(sizes, key=lambda n: (-sizes[n][1], n))
    gap = 12

    def lay(k):
        at, x, y, row = {}, 0, 0, 0
        for n in order:
            w, h = (int(v * k) for v in sizes[n])
            if x + w + gap > SHEET[0]:
                x, y, row = 0, y + row + gap, 0
            at[n], x, row = (x + gap // 2, y + gap // 2, w, h), x + w + gap, max(row, h)
        return at if y + row + gap <= SHEET[1] else None

    return next(got for got in (lay(1 - i / 200) for i in range(180)) if got)


def print_sheet(folder, path):
    """Draws the shared sheet; edges run on, so nothing bleeds in from afar."""
    from PIL import Image

    sheet = np.zeros((SHEET[1], SHEET[0], 3), np.uint8)
    for name, (x, y, w, h) in print_layout(folder).items():
        im = np.asarray(Image.open(f"{folder}/{name}.png").convert("RGB").resize((w, h), Image.LANCZOS)).astype(np.float32)
        if name in PAPERS:
            im = im * AGED
        sheet[y - 6 : y + h + 6, x - 6 : x + w + 6] = np.pad(im, ((6, 6), (6, 6), (0, 0)), "edge").astype(np.uint8)
    Image.fromarray(sheet).save(path, quality=88, method=6)


class Room:
    def __init__(self, models):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for addon in ("cycles", "io_scene_gltf2"):
            bpy.ops.preferences.addon_enable(module=addon)
        self.models = models
        self.scene = bpy.context.scene
        self.scene.render.engine = "CYCLES"
        self.printed = {}  # print material -> picture
        self.mats, self.objects, self.weights = {}, [], {}
        self.lights = {}
        self.solids, self.strips, self.bulkheads = [], [], []  # boxes the player bumps into
        self.kinds = {}  # library models, by what makes them identical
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
            self.printed[name] = image
            m.node_tree.links.new(self._image(m.node_tree, image, False).outputs[0], b.inputs["Base Color"])
            if name in PAPERS:  # old, greyed paper: fresh white burns out under a lamp
                self._tint(m, "#c2c2c2")
        self.mats[name] = m

    def _image(self, tree, path, raw):
        n = tree.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(path, check_existing=True)
        if raw:
            n.image.colorspace_settings.name = "Non-Color"
        return n

    # ------------------------------------------------------------- geometry
    def mesh(self, name, faces, mat, weight=1.0, part=None, smooth=False, kind=None):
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
        return self._keep(ob, weight, part, kind)

    def _keep(self, ob, weight, part, kind=None):
        """`kind` names meshes that are copies of one another: they share
        their place in the props' texture, so repeats cost nothing."""
        ob["weight"], ob["part"] = weight, part or ""
        seen = self.kinds.setdefault(kind, []) if kind else []
        ob["kind"] = list(self.kinds).index(kind) if kind else -1
        ob["copy"] = len(seen)
        seen.append(ob.name)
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

    def box(self, name, lo, hi, mat, bevel=0.0, weight=1.0, part=None, turn=0.0, kind=None):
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
        return self._keep(ob, weight, part, kind)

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

    def model(self, name, at, yaw=0.0, scale=1.0, weight=1.0, pitch=0.0, roll=0.0, parts=None, drop=(), part=None, tris=None, only=None, anchor=None, tint=None):
        """A library model. `parts` maps its node names to moving-part names.
        `anchor` moves the origin of an untrimmed scan: floor, wall or top."""
        tris = tris or USUAL.get(name)
        if name.startswith("wooden_bookshelf"):  # as tall as the player, and seen up close
            weight *= 1.6
        if re.match("vintage_suitcase|.*trunk|.*chest", name):  # lettering and labels
            weight *= 1.8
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
        used = [o for o in new if o.type == "MESH" and not any(re.search(d, o.name) for d in drop) and (not only or re.search(only, o.name))]
        if anchor:
            pts = [o.matrix_world @ v.co for o in used for v in o.data.vertices]
            lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
            c = (lo + hi) / 2
            turn = turn @ Matrix.Translation(-Vector({"floor": (c.x, c.y, lo.z), "wall": (c.x, hi.y, c.z), "top": (c.x, c.y, hi.z), "centre": c}[anchor]))
        if re.match("prop_a4|prop_note_pad", name):
            tint = tint or "#c4baa0"  # as old as the other papers
        if tint:
            for m in {s.material for o in used for s in o.material_slots if s.material}:
                self._tint(m, tint)
        for m in {s.material for o in used for s in o.material_slots if s.material}:
            self._unlayer(m)
        for part_of, share in METAL.items():
            if re.match(part_of, name):
                for m in {s.material for o in used for s in o.material_slots if s.material}:
                    self._less_metal(m, share)
        if tris:  # shared out by size, so that small parts are not flattened
            count = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in used}
            share = tris / max(1, sum(count.values()))
        for o in used:
            o.data = o.data.copy()
            if re.search("clock|equipment_rack|switch|gen_", name):  # all is opaque here: a dial goes without its glass
                self._unglaze(o)
            self._tidy(o.data)
            o.data.transform(turn @ o.matrix_world)
            pivot = (turn @ o.matrix_world).translation.copy()
            if tris:
                self._thin(o, max(24, int(count[o.name] * share)))
            self._level(o)
            o.parent = None
            o.matrix_world = Matrix.Identity(4)
            own = (parts or {}).get(re.sub(r"\.\d+$", "", o.name))
            if own:
                o["pivot"] = list(pivot)
            self._keep(o, weight, own or part, f"{name}/{re.sub(r'[.][0-9]+$', '', o.name)}/{tris}/{tint}")
        for o in new:
            if o.type != "MESH" or o not in self.objects:
                bpy.data.objects.remove(o)

    def _less_metal(self, m, share):
        t = m.node_tree
        for n in [n for n in t.nodes if n.type == "BSDF_PRINCIPLED"]:
            socket = n.inputs["Metallic"]
            if not socket.links:
                socket.default_value *= share
                continue
            less = t.nodes.new("ShaderNodeMath")
            less.operation, less.inputs[1].default_value = "MULTIPLY", share
            t.links.new(socket.links[0].from_socket, less.inputs[0])
            t.links.new(less.outputs[0], socket)

    def _unlayer(self, m):
        """Takes out a colour layer multiplied over the paint: joining the
        room's models drops such layers, which would leave the model black."""
        t = m.node_tree
        for layer in [n for n in t.nodes if n.type in ("ATTRIBUTE", "VERTEX_COLOR")]:
            for mix in {l.to_node for l in t.links if l.from_node == layer and l.to_node.type == "MIX"}:
                paint = next((l.from_socket for l in t.links if l.to_node == mix and l.from_node != layer), None)
                for socket in [l.to_socket for l in t.links if l.from_node == mix]:
                    if paint:
                        t.links.new(paint, socket)
            t.nodes.remove(layer)

    def _unglaze(self, ob):
        glass = {i for i, s in enumerate(ob.material_slots) if s.material and "glass" in s.material.name}
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in glass], context="FACES")
        bm.to_mesh(ob.data)
        bm.free()

    def clock(self, at, yaw=0.0, scale=1.0, face="clock"):
        """A wall clock with a sharp printed face."""
        self.model("prop_wall_clock", at, yaw, scale)
        c, s, n = math.cos(yaw), math.sin(yaw), 28
        x, y, z = at[0] + 0.04 * scale * s, at[1], at[2] + 0.04 * scale * c
        ring = []
        for i in range(n):
            u, v = math.cos(i * 2 * math.pi / n), math.sin(i * 2 * math.pi / n)
            k = 0.137 * scale
            ring.append(((x - u * k * c, y + v * k, z + u * k * s), (0.5 + u / 2, 0.5 + v / 2)))
        ob = self.mesh("clock_face", [ring], face, 1.0)
        if ob.data.polygons[0].normal.dot(P(s, 0, c)) < 0:
            ob.data.flip_normals()
        return ob

    def ghost(self, *args, **kw):
        """A model the game shows itself: here it only casts its shadow."""
        before = len(self.objects)
        self.model(*args, **kw)
        for o in self.objects[before:]:
            for seen in self.kinds.values():
                if o.name in seen:
                    seen.remove(o.name)
        del self.objects[before:]

    def _tint(self, m, colour):
        """Repaints a scan, keeping its wear."""
        t = m.node_tree
        b = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b is None or not b.inputs["Base Color"].links:
            return
        mix = t.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        t.links.new(b.inputs["Base Color"].links[0].from_socket, mix.inputs[6])
        mix.inputs[7].default_value = (*linear(colour), 1)
        t.links.new(mix.outputs[2], b.inputs["Base Color"])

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

    def _level(self, ob):
        """Big flat faces keep their own normal and rounded edges take the
        turn; otherwise a desk top reflects as a fan of triangles."""
        m = ob.modifiers.new("level", "WEIGHTED_NORMAL")
        m.weight, m.keep_sharp, m.thresh = 50, True, 0.01
        with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
            bpy.ops.object.modifier_apply(modifier="level")

    def _unwrap(self, ob):
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.002)
        bpy.ops.object.mode_set(mode="OBJECT")

    def solid(self, name, lo, hi):
        """Something the player cannot walk through; the game builds it."""
        lo, hi = ([min(a, b) for a, b in zip(lo, hi)], [max(a, b) for a, b in zip(lo, hi)])
        self.solids.append({"name": name, "min": [round(v, 3) for v in lo], "max": [round(v, 3) for v in hi]})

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
        for number, o in enumerate(self.objects):
            me = o.data
            n = len(me.polygons)
            for key, value in (("owner", number), ("part", self.parts.index(o["part"])), ("weight", o["weight"]), ("kind", o["kind"]), ("copy", o["copy"]), ("face", None)):
                a = me.attributes.new(key, "FLOAT" if key == "weight" else "INT", "FACE")
                a.data.foreach_set("value", [value] * n if value is not None else range(n))
            me.uv_layers[0].name = "UVMap"
            while len(me.uv_layers) > 1:
                me.uv_layers.remove(me.uv_layers[-1])
            for a in list(me.color_attributes):
                me.color_attributes.remove(a)
        count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
        kinds = {}
        names = dict(enumerate(self.kinds))
        for o in self.objects:
            k = names.get(o["kind"], re.sub(r"[.][0-9]+$", "", o.name))
            n, t = kinds.get(k, (0, 0))
            kinds[k] = (n + 1, t + count(o))
        print("heaviest", *[f"{t:7d} in {n:3d} {k}" for k, (n, t) in sorted(kinds.items(), key=lambda i: -i[1][1])[:45]], sep="\n  ")
        if os.environ.get("ART_COUNT"):
            raise SystemExit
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
        self._stitch()
        self.is_shell = np.array(
            [ob.material_slots[p.material_index].material.name.startswith("surface:") for p in ob.data.polygons]
        )
        print("triangles", sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)

    def _stitch(self):
        """Gives every wall edge a vertex wherever another wall's corner
        touches it; without that, pinholes sparkle along the seam."""
        me = self.ob.data
        bm = bmesh.new()
        bm.from_mesh(me)
        # Walls, and whatever else is built from flat pieces; not library models.
        kind = bm.faces.layers.int["kind"]
        shell = [f for f in bm.faces if self.is_shell[f.index] or f[kind] < 0]
        known = {tuple(round(c, 5) for c in v.co): v.co.copy() for f in shell for v in f.verts}
        for f in shell:  # corners that all but touch become one
            for v in f.verts:
                v.co = known[tuple(round(c, 5) for c in v.co)]
        points, exact = np.array(list(known)), list(known.values())
        added = 0
        for e in list({e for f in shell for e in f.edges}):
            a, b = np.array(e.verts[0].co), np.array(e.verts[1].co)
            along = b - a
            length = np.linalg.norm(along)
            if length < 0.05:
                continue
            q = points - a
            t = q @ along / length**2
            off = np.linalg.norm(q - t[:, None] * along, axis=1)
            hits = np.flatnonzero((off < 0.0006) & (t > 0.0006) & (t < 0.9994))
            cuts = sorted((t[k], k) for k in hits)
            v, done = e.verts[0], 0.0
            for c, k_ in cuts:
                e, v = bmesh.utils.edge_split(e, v, (c - done) / (1 - done))[0:2]
                v.co = exact[k_]  # to the last bit, or rounding opens the seam again
                e = next(k for k in v.link_edges if np.dot(np.array(k.other_vert(v).co) - np.array(v.co), along) > 0 and k.other_vert(v) is not None and abs(np.linalg.norm(np.cross(np.array(k.other_vert(v).co) - a, along)) / length) < 0.001)
                done = c
                added += 1
        bm.to_mesh(me)
        bm.free()
        print("stitched", added, flush=True)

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
        self.copies = self._face("copy") > 0
        self.is_print = np.array([self.ob.material_slots[p.material_index].material.name in self.printed for p in me.polygons])
        self._pack("atlas", ~self.is_shell & ~self.copies & ~self.is_print, atlas_margin, weight)
        # Outer cladding is lit by the game; props need less light detail
        # than walls and floor, where the soft shadows fall.
        outer = np.array([self.ob.material_slots[p.material_index].material.name == "surface:corrugated" for p in me.polygons])
        self.lit = (~outer, np.where(self.is_shell, 1.0, 0.72))
        self._light_chart("light", self.lit[0], light_margin, self.lit[1])

    def share_detail(self, margin, trial):
        """Lays the light map out again after a quick trial: more detail where
        light changes quickly, next to none where it is dark or even."""
        size = 1024
        tone = [np.clip(v, 0, None).max(2) ** (1 / 2.2) for v in self.bake_light(size, trial, 1.0).values()]
        need = []
        for x, y, w, h, scale in self.charts:
            x0, x1 = int(x * size), max(int(x * size) + 1, math.ceil((x + w) * size))
            y1, y0 = size - int(y * size), size - max(int(y * size) + 1, math.ceil((y + h) * size))
            steep = 0.0
            for t in tone:
                part = t[max(0, y0) : y1, x0:x1]
                steps = [np.abs(np.diff(part, axis=i)).ravel() for i in (0, 1) if part.shape[i] > 1]
                steps = np.concatenate(steps) if steps else np.zeros(1)
                # Change per metre, as the eye sees it.
                steep = max(steep, float(np.percentile(steps, 92)) * scale * size)
            need.append(steep)
        need = np.clip((np.array(need) / 0.55) ** 0.5, 0.16, 3.2)
        self._light_chart("light", self.lit[0], margin, self.lit[1], need)
        return need

    def _light_chart(self, layer, use, margin, weight, need=None):
        """Lays out the light map. Every object is seen from its six sides, so
        that it needs a few pieces and not one for every bevel. `need` gives
        each piece its share of detail."""
        from collections import defaultdict

        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components

        me = self.ob.data
        nv, npoly, nl = len(me.vertices), len(me.polygons), len(me.loops)
        co = np.zeros(nv * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        vi = np.zeros(nl, np.int32)
        me.loops.foreach_get("vertex_index", vi)
        normal, centre = np.zeros(npoly * 3, np.float32), np.zeros(npoly * 3, np.float32)
        me.polygons.foreach_get("normal", normal)
        me.polygons.foreach_get("center", centre)
        normal, centre = normal.reshape(-1, 3), centre.reshape(-1, 3)
        start, size = np.zeros(npoly, np.int32), np.zeros(npoly, np.int32)
        me.polygons.foreach_get("loop_start", start)
        me.polygons.foreach_get("loop_total", size)
        owner = self._face("owner")
        axis = np.abs(normal).argmax(1)
        side = np.take_along_axis(normal, axis[:, None], 1)[:, 0] > 0
        # Faces that hang together and look the same way make one piece. The
        # inside of a cup faces the same way as its far outside, and must not
        # land on the same spot of the map.
        edge = np.zeros(nl, np.int32)
        me.loops.foreach_get("edge_index", edge)
        face_of = np.repeat(np.arange(npoly), size)
        order = np.argsort(edge, kind="stable")
        e, f = edge[order], face_of[order]
        look = axis * 2 + side
        same = (e[1:] == e[:-1]) & (owner[f[1:]] == owner[f[:-1]]) & (look[f[1:]] == look[f[:-1]]) & use[f[1:]] & use[f[:-1]]
        n = int(same.sum())
        _, piece = connected_components(coo_matrix((np.ones(n), (f[1:][same], f[:-1][same])), (npoly, npoly)), directed=False)
        groups = defaultdict(list)
        for i in np.nonzero(use)[0]:
            groups[piece[i]].append(i)
        sets = defaultdict(list)
        for faces in groups.values():
            sets[(owner[faces[0]], axis[faces[0]], side[faces[0]])].append(faces)
        other = [(1, 2), (0, 2), (0, 1)]
        charts = []  # faces, box, weight
        for (_, ax, _), pieces in sets.items():
            a, b = other[ax]
            boxes = []
            for faces in pieces:
                p = co[vi[np.concatenate([np.arange(start[i], start[i] + size[i]) for i in faces])]]
                boxes.append([p[:, a].min(), p[:, b].min(), p[:, a].max(), p[:, b].max(), faces, p[:, ax].min(), p[:, ax].max()])
            boxes.sort(key=lambda q: q[0])
            merged = True
            while merged and len(boxes) > 1:  # neighbours that do not cover each other
                merged, out = False, []
                for q in boxes:
                    for r in out[-60:]:
                        gap = max(q[0] - r[2], r[0] - q[2], q[1] - r[3], r[1] - q[3])
                        flush = max(q[6], r[6]) - min(q[5], r[5]) < 0.012
                        u = (min(q[0], r[0]), min(q[1], r[1]), max(q[2], r[2]), max(q[3], r[3]))
                        area = lambda z: (z[2] - z[0] + 0.03) * (z[3] - z[1] + 0.03)
                        if (flush and gap < 1e-4) or (gap > -1e-5 or flush) and area(u) < 1.15 * (area(q) + area(r)):
                            r[:4], merged = u, True
                            r[4] = r[4] + q[4]
                            r[5], r[6] = min(q[5], r[5]), max(q[6], r[6])
                            break
                    else:
                        out.append(q)
                boxes = out
            for q in boxes:
                charts.append((q[4], a, b, q[0], q[1], (q[2] - q[0]), (q[3] - q[1]), float(weight[q[4][0]])))
        if need is not None:
            assert len(need) == len(charts), "the room changed since its trial bake"
            charts = [(*c[:7], c[7] * float(v)) for c, v in zip(charts, need)]
        w = np.array([c[5] * c[7] for c in charts])
        h = np.array([c[6] * c[7] for c in charts])
        turn = h > w
        w, h = np.where(turn, h, w), np.where(turn, w, h)
        order = np.lexsort((-w, -h))

        def lay(k):
            """Skyline packing at `k` map widths per metre; None if it spills."""
            sky = [(0.0, 0.0, 1.0)]  # x, y, width
            at = np.zeros((len(charts), 2))
            for i in order:
                cw, ch = w[i] * k + 2 * margin, h[i] * k + 2 * margin
                best = None
                for j in range(len(sky)):
                    x = sky[j][0]
                    if x + cw > 1:
                        break
                    y, m, left = 0.0, j, cw
                    while left > 1e-9 and m < len(sky):
                        y = max(y, sky[m][1])
                        left -= sky[m][2]
                        m += 1
                    if best is None or y < best[0] - 1e-6:
                        best = (y, x, j)
                if best is None or best[0] + ch > 1:
                    return None
                y, x, j = best
                at[i] = x + margin, y + margin
                new, end = [(x, y + ch, cw)], x + cw
                rest = []
                for sx, sy, sw in sky[j:]:
                    if sx + sw <= end + 1e-9:
                        continue
                    if sx < end:
                        rest.append((end, sy, sx + sw - end))
                    else:
                        rest.append((sx, sy, sw))
                if rest and abs(rest[0][1] - new[0][1]) < 1e-4:
                    new = [(x, y + ch, cw + rest.pop(0)[2])]
                sky = sky[:j] + new + rest
            return at

        lo, hi, best = 0.0, 1.05 / math.sqrt((w * h).sum()), None
        for _ in range(9):
            k = (lo + hi) / 2
            got = lay(k)
            if got is None:
                hi = k
            else:
                lo, best = k, (k, got)
        k, at = best
        uv = np.full((nl, 2), -3, np.float32)
        for i, (faces, a, b, x, y, _, _, wt) in enumerate(charts):
            for f in faces:
                span = slice(start[f], start[f] + size[f])
                p = co[vi[span]]
                q = np.stack([(p[:, a] - x), (p[:, b] - y)], 1) * wt * k
                uv[span] = at[i] + (q[:, ::-1] if turn[i] else q)
        me.uv_layers[layer].data.foreach_set("uv", uv.ravel())
        self.charts = np.column_stack([at, w * k, h * k, np.array([c[7] for c in charts]) * k])
        print(f"light map: {len(charts)} pieces, {k:.4f} widths per metre, filled {(w * h).sum() * k * k:.0%}", flush=True)

    def _face(self, name):
        me = self.ob.data
        out = np.zeros(len(me.polygons), np.int32)
        me.attributes[name].data.foreach_get("value", out)
        return out

    def _share(self):
        """Points every copy of a model at the original's textures."""
        me = self.ob.data
        kind, copy, face = (self._face(k) for k in ("kind", "copy", "face"))
        first = {(k, f): i for i, (k, c, f) in enumerate(zip(kind, copy, face)) if k >= 0 and c == 0}
        start = np.array([p.loop_start for p in me.polygons])
        size = np.array([p.loop_total for p in me.polygons])
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers["atlas"].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        lost = 0
        for i in np.nonzero(copy > 0)[0]:
            j = first.get((kind[i], face[i]))
            if j is None or size[j] != size[i]:
                lost += 1
                continue
            uv[start[i] : start[i] + size[i]] = uv[start[j] : start[j] + size[j]]
        me.uv_layers["atlas"].data.foreach_set("uv", uv.ravel())
        print("copies", int((copy > 0).sum()), "unmatched", lost, flush=True)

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
        self._share()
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
                if n.type != "BSDF_PRINCIPLED":
                    continue
                # Metal takes no matt light, and would be recorded as black.
                for name in ("Normal", "Metallic"):
                    if n.inputs[name].links:
                        slot.material.node_tree.links.remove(n.inputs[name].links[0])
                n.inputs["Metallic"].default_value = 0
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
        names = [s.material.name for s in ob.material_slots]
        slot = np.zeros(n, np.int32)
        me.polygons.foreach_get("material_index", slot)
        if self.printed:  # printed things read the sheet that all rooms share
            place = print_layout(os.path.dirname(next(iter(self.printed.values()))))
            b = b.reshape(-1, 2)
            own = np.clip(a.reshape(-1, 2), 0, 1)
            each = np.repeat(slot, [len(p.vertices) for p in me.polygons])
            for k, name in enumerate(names):
                if name in self.printed:
                    x, y, w, h = place[os.path.basename(self.printed[name])[:-4]]
                    at = each == k
                    b[at] = (own[at] * (w, h) + (x, SHEET[1] - y - h)) / SHEET
            b = b.ravel()
        me.uv_layers["UVMap"].data.foreach_set("uv", np.where(np.repeat(loops, 2), a, np.clip(b, 0, 1)))
        me.uv_layers.remove(me.uv_layers["atlas"])
        made = {k: bpy.data.materials.new(k) for k in ("props", "prints")}
        groups = {}
        for i in range(n):
            name = names[slot[i]] if self.is_shell[i] else "prints" if self.is_print[i] else "props"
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
            o.data.materials.append(made.get(name) or bpy.data.materials[name])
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


# Enough triangles for each of the usual things at arm's length.
USUAL = {
    "battery_bank": 3200, "bunk": 3000, "equipment_rack": 5200, "locker_single": 1300, "metal_office_desk": 4600,
    "prop_ammo_crate": 1100, "prop_barrel": 1000, "prop_basket": 900, "prop_bean_can": 240, "prop_binder_closed": 200,
    "prop_binder_open": 900, "prop_boots": 1300, "prop_cardboard_box": 200, "prop_chair": 1900, "prop_compressor": 4500,
    "prop_desk_lamp": 2600, "prop_extinguisher": 1600, "prop_flashlight": 1500, "prop_food_cans": 480, "prop_gas_mask": 2200,
    "prop_instrument": 1900, "prop_jerrycan": 900, "prop_kettle": 3200, "prop_ladder": 1800, "prop_metal_rack": 1500,
    "prop_pot": 600, "prop_shelves": 520, "prop_stool": 1100, "prop_tool_chest": 2600, "prop_toolbox": 1800,
    "prop_trash_can": 1100, "prop_wall_clock": 1000, "prop_wooden_crate": 480, "telephone": 3500,
}

# 1.0 in a light map file stands for this in the game (BakedLight.ts).
RANGE = 4.0


def finish(r, out, mode, views=(), slide=None, sizes=(2048, 160, 2048), draft=(1024, 24, 1024)):
    """Renders quick looks, or bakes and exports the room."""
    s = r.scene
    s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("ART_THREADS", "4"))
    if r.solids or r.strips:  # what the game needs to know about the room
        import json

        with open(f"{out}/room.json", "w") as f:
            json.dump({"solids": r.solids, "strips": r.strips, "bulkheads": r.bulkheads}, f, indent=1)
            f.write("\n")
    if mode == "plan":
        return
    if mode.startswith("look"):
        c = s.camera
        c.data.lens_unit, c.data.angle = "FOV", math.radians(80)
        s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = 20, True, 6
        s.render.resolution_x, s.render.resolution_y = 900, 506
        s.view_settings.view_transform, s.view_settings.exposure = "AgX", 1.0
        wanted = mode[4:].split(",") if len(mode) > 4 else None
        for name, at, to, on in views:
            if wanted and name not in wanted:
                continue
            for o in r.lights.get("mains", []):
                o.hide_render = not on
            for o in r.lights.get("battery", []):
                o.hide_render = False
            c.location = P(*at)
            c.rotation_euler = (P(*to) - P(*at)).to_track_quat("-Z", "Y").to_euler()
            s.render.filepath = f"{out}/look-{name}.png"
            bpy.ops.render.render(write_still=True)
        return
    size, samples, atlas = draft if "draft" in mode else sizes
    r.join()
    r.unwrap(1.5 / size, 0.0015)
    if mode.startswith("export"):  # the same model again, keeping the baked maps
        r._light_chart("light", r.lit[0], 1.5 / size, r.lit[1], np.load(f"{out}/need.npy"))
        if r.printed:
            print_sheet(os.path.dirname(next(iter(r.printed.values()))), f"{out}/printed.webp")
        r._share()
        r.export(f"{out}/room.glb")
        return
    if r.printed:
        print_sheet(os.path.dirname(next(iter(r.printed.values()))), f"{out}/printed.webp")
    maps = r.atlas(atlas)
    arm = np.dstack([np.ones(maps["Roughness"].shape[:2]), maps["Roughness"][..., 0], maps["Metallic"][..., 0]])
    save(f"{out}/props_diff.webp", maps["Base Color"], "srgb", quality=84)
    save(f"{out}/props_nor.webp", maps["Normal"], "raw", quality=84)
    save(f"{out}/props_arm.webp", arm, "raw", 1024, quality=80)
    np.save(f"{out}/need.npy", r.share_detail(1.5 / size, 10))
    for name, light in r.bake_light(size, samples, 1.0, slide=slide).items():
        np.save(f"{out}/light_{name}.npy", light.astype(np.float16))
        save(f"{out}/light_{name}.webp", light / RANGE, "gamma", quality=92)
    r.export(f"{out}/room.glb")


def save(path, linear_rgb, encode, size=None, quality=90):
    from PIL import Image

    a = np.clip(linear_rgb, 0, None)
    if encode == "srgb":
        a = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-9), 1 / 2.4) - 0.055)
    elif encode == "gamma":  # matches BakedLight.ts; spends its steps on the dark end
        a = np.power(a, 1 / 4)
    rng = np.random.default_rng(1)
    a = a * 255 + (rng.random(a.shape) - 0.5 if encode == "gamma" else 0)
    im = Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8), "RGB")
    if size and im.width != size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=quality, method=6)
