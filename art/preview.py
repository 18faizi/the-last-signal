"""preview.py OUT.png COLS GLB...: contact sheet of exported assets."""
import math, os, sys, tempfile
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw

out, cols, *files = sys.argv[1:]
cols = int(cols)
W, H = 520, 400
tiles = []
for path in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    bpy.ops.import_scene.gltf(filepath=path)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 20
    s.cycles.use_denoising = False
    s.render.resolution_x, s.render.resolution_y = W, H
    s.view_settings.view_transform = "AgX"
    w = s.world = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.4, 0.48, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    pts = [o.matrix_world @ Vector(c) for o in s.objects if o.type == "MESH" for c in o.bound_box]
    lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
    c, r = (lo + hi) / 2, (hi - lo).length / 2
    for d, e, size in ((Vector((-1, -1.2, 1.4)), 90, 1), (Vector((1.6, -0.5, 0.4)), 30, 1)):
        l = bpy.data.lights.new("l", "AREA")
        l.energy, l.size = e * r * r, size * r
        o = bpy.data.objects.new("l", l)
        o.location = c + d.normalized() * r * 3
        o.rotation_euler = (c - o.location).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(o)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.lens = 55
    cam.data.clip_start = 0.001
    v = Vector((0.55, -1, 0.55)) if hi.z - lo.z > 0.02 * r else Vector((0.3, -0.7, 1.1))
    cam.location = c + v.normalized() * r * 3.1
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(cam)
    s.camera = cam
    s.render.filepath = tempfile.mktemp(suffix=".png")
    bpy.ops.render.render(write_still=True)
    im = Image.open(s.render.filepath).convert("RGB")
    ImageDraw.Draw(im).text((6, 4), os.path.basename(path), fill=(255, 220, 0))
    tiles.append(im)
sheet = Image.new("RGB", (W * cols, H * -(-len(tiles) // cols)))
for i, t in enumerate(tiles):
    sheet.paste(t, (i % cols * W, i // cols * H))
sheet.save(out)
