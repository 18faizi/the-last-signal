"""surfaces.py CACHE OUT: resizes the CC0 Poly Haven surface scans to WebP."""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

# game id: Poly Haven id
SURFACES = {
    "concrete": "concrete_wall_008",
    "concrete_stained": "concrete_wall_006",
    "concrete_block": "concrete_wall_004",
    "concrete_slab": "concrete_slab_wall_02",
    "concrete_floor": "concrete_floor_worn_001",
    "concrete_floor_dark": "hangar_concrete_floor",
    "paint": "painted_plaster_wall",
    "corrugated": "corrugated_iron_02",
    "profile_sheet": "box_profile_metal_sheet",
    "ceiling": "ceiling_interior",
    "wood_floor": "wood_floor_worn",
    "tiles": "anti_skid_tiles",
    "snow": "snow_02",
    "road": "asphalt_snow",
    "tread_plate": "metal_plate",
    "steel": "green_metal_rust",
    "rock": "rock_face_03",
    "vinyl_check": "floor_tiles_06",
    "floor_paint": "painted_concrete",
    "tiles_mosaic": "square_tiles",
    "tiles_white": "long_white_tiles",
}


def one(args):
    cache, out, name, src = args
    base = f"{cache}/textures/{src}"
    for kind, size, quality in (("diff", 1024, 76), ("nor", 1024, 80), ("arm", 512, 76)):
        im = Image.open(f"{base}/{kind}.jpg").convert("RGB").resize((size, size), Image.LANCZOS)
        im.save(f"{out}/{name}_{kind}.webp", quality=quality, method=6)


if __name__ == "__main__":
    cache, out, *names = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, [(cache, out, n, s) for n, s in SURFACES.items() if not names or n in names]))
