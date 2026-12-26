"""library.py CACHE OUT [NAME...]: trims CC0 Poly Haven models for the game.

Keeps the named parts, reduces polygons, resizes textures, puts the origin at
the bottom centre (or back centre for wall items) and exports one GLB each.
"""
import os, re, sys

import bpy, bmesh
from mathutils import Matrix, Vector

# name: (source, part filter, triangle target, texture size, anchor)
PROPS = {
    "chair": ("SchoolChair_01", None, 2600, 512, "floor"),
    "shelves": ("steel_frame_shelves_01", None, 3000, 512, "floor"),
    "metal_rack": ("worn_metal_rack", None, 3000, 512, "floor"),
    "transceiver": ("vintage_radio_transceiver", None, 9000, 1024, "floor"),
    "compressor": ("old_military_compressor", None, 9000, 1024, "floor"),
    "extinguisher": ("korean_fire_extinguisher_01", None, 3000, 512, "floor"),
    "wall_clock": ("wall_clock", None, 2000, 512, "wall"),
    "security_camera": ("security_camera_01", None, 3000, 512, "top"),
    "road_barrier": ("concrete_road_barrier", None, 1600, 512, "floor"),
    "ammo_crate": ("old_military_crate", "_a$", 4000, 512, "floor"),
    "wooden_crate": ("wooden_crate_02", None, 2500, 512, "floor"),
    "cardboard_box": ("cardboard_box_01", None, 1200, 512, "floor"),
    "barrel": ("barrel_03", None, 1473, 512, "floor"),
    "trash_can": ("metal_trash_can", "^(?!.*rust)", 2500, 512, "floor"),
    "desk_lamp": ("desk_lamp_arm_01", None, 5000, 512, "floor"),
    "television": ("television_02", None, 2310, 512, "floor"),
    "clipboard": ("clipboard", None, 1500, 512, "floor"),
    "binder_open": ("binder_notebook", "notebook$", 2000, 512, "floor"),
    "binder_closed": ("binder_notebook", "_closed$", 1500, 512, "floor"),
    "table": ("painted_wooden_table", None, 600, 512, "floor"),
    "stove": ("electric_stove", None, 5000, 512, "floor"),
    "kettle": ("vintage_electric_kettle", None, 2500, 512, "floor"),
    "food_cans": ("russian_food_cans_01", None, 1348, 512, "floor"),
    "boulder": ("namaqualand_boulder_02", None, 2500, 512, "floor"),
    "rock_face": ("rock_face_01", None, 6000, 1024, "floor"),
    "tool_chest": ("metal_tool_chest", None, 4500, 512, "floor"),
    "toolbox": ("metal_toolbox", None, 4000, 512, "floor"),
    "jerrycan": ("metal_jerrycan_green", None, 2500, 512, "floor"),
    "covered_car": ("covered_car", None, 7000, 1024, "floor"),
    "boots": ("rubber_boots", "_dirt", 3000, 512, "floor"),
    "fire_alarm": ("fire_alarm", None, 1500, 512, "wall"),
    "ladder": ("ladder_sectioned_01", None, 5000, 512, "floor"),
    "instrument": ("vintage_spacecraft_instrument", None, 4000, 512, "floor"),
    "microwave": ("vintage_microwave", None, 3000, 512, "floor"),
    "trolley_console": ("ClassicConsole_01", None, 4000, 512, "floor"),
    # Small things that make a room look lived in.
    "thermos": ("plastic_thermos", None, 1200, 512, "floor"),
    "cigarettes": ("cigarette_pack", "_(main|foil|cigarettes)$", 900, 512, "floor"),
    "a4_stack": ("office_notepads", "_a4_stack$", 200, 512, "floor"),
    "note_pad": ("office_notepads", "_yellow_pad$", 200, 512, "floor"),
    "pencil_cup": ("stationery_supplies", "_pencilcup$", 700, 256, "floor"),
    "pen": ("stationery_supplies", "_pen_blue$", 300, 256, "floor"),
    "pencil": ("stationery_supplies", "_pencil_used$", 200, 256, "floor"),
    "medical_box": ("medical_box", None, 1500, 512, "wall"),
    "stool": ("metal_stool_02", None, 1800, 512, "floor"),
    "gas_mask": ("old_gas_mask", None, 4000, 512, "top"),
    "boombox": ("boombox", None, 4000, 512, "floor"),
    "gloves": ("garden_gloves_01", None, 1800, 512, "floor"),
    "oil_can": ("small_oil_can_01", None, 1500, 512, "floor"),
    "trash_bag": ("trashbag", None, 1800, 512, "floor"),
    "stapler": ("vintage_stapler", "_(top|base)$", 900, 256, "floor"),
    "basket": ("wicker_basket_01", None, 2500, 512, "floor"),
    "fuse_box": ("power_box_01", None, 4000, 1024, "wall"),
    "hat": ("fishermans_hat", None, 1200, 512, "floor"),
    "broom": ("wooden_broom", None, 1800, 512, "floor"),
    "bean_can": ("long_life_food", "_beans$", 500, 256, "floor"),
    "pot": ("pot_enamel_01", None, 1500, 512, "floor"),
    "flashlight": ("vintage_flashlight", None, 4000, 512, "floor"),
}


def convert(cache, out, name):
    source, parts, target, size, anchor = PROPS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    bpy.ops.import_scene.gltf(filepath=f"{cache}/models/{source}/model.gltf")
    keep = []
    for ob in list(bpy.context.scene.objects):
        if ob.type == "MESH" and (not parts or re.search(parts, ob.name)):
            keep.append(ob)
    for ob in keep:
        world = ob.matrix_world.copy()
        ob.parent = None
        ob.data = ob.data.copy()
        ob.data.transform(world)
        ob.matrix_world = Matrix.Identity(4)
    for ob in list(bpy.context.scene.objects):
        if ob not in keep:
            bpy.data.objects.remove(ob)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in keep:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = keep[0]
    if len(keep) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = "body"
    bpy.ops.object.material_slot_remove_unused()
    for slot in ob.material_slots:  # variants whose textures are not shipped
        if any(n.type == "TEX_IMAGE" and not (n.image and n.image.size[0]) for n in slot.material.node_tree.nodes):
            slot.material = ob.material_slots[0].material
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(ob.data)
    bm.free()
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > target:
        m = ob.modifiers.new("d", "DECIMATE")
        m.ratio = target / tris
        bpy.ops.object.modifier_apply(modifier="d")
    vs = [v.co for v in ob.data.vertices]
    lo, hi = Vector(min(v[i] for v in vs) for i in range(3)), Vector(max(v[i] for v in vs) for i in range(3))
    c = (lo + hi) / 2
    # Blender axes here: front is -Y, up is +Z.
    origin = {"floor": (c.x, c.y, lo.z), "wall": (c.x, hi.y, c.z), "top": (c.x, hi.y, hi.z)}[anchor]
    ob.data.transform(Matrix.Translation(-Vector(origin)))
    for img in bpy.data.images:
        if img.size[0] > size:
            img.scale(size, size)
    path = f"{out}/glb/prop_{name}.glb"
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="WEBP", export_image_quality=78, export_animations=False)
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    d = hi - lo
    print(f"{name}: {n} tris, {os.path.getsize(path) // 1024} KB, {d.x:.2f}x{d.z:.2f}x{d.y:.2f}", flush=True)


if __name__ == "__main__":
    cache, out, *names = sys.argv[1:]
    for n in names or PROPS:
        try:
            convert(cache, out, n)
        except Exception as e:
            print("FAILED", n, e)
