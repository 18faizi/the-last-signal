"""stars.py OUT [WIDTH]: the light of a clear polar night behind the stars:
the Milky Way with its dust, paler towards the horizon. The stars themselves
are points of light (Stars.ts), which no picture could keep sharp. Columns are azimuth from +Z towards +X; rows run from 90 to 0 degrees."""
import math
import sys
import numpy as np
from PIL import Image

out = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
H = W // 4
el = np.radians(90 * (1 - (np.arange(H) + 0.5) / H))[:, None]
az = np.radians((np.arange(W) + 0.5) / W * 360)[None]
d = np.stack([np.sin(az) * np.cos(el), np.repeat(np.sin(el), W, 1), np.cos(az) * np.cos(el)], -1)


def cloud(p, seed, octaves=6):
    """Noise on the sphere, so that nothing pinches overhead."""
    from scipy.ndimage import map_coordinates

    r = np.random.default_rng(seed)
    g = r.random((32, 32, 32)).astype(np.float32)
    total, amp, f = 0, 0.5, 2.0
    for _ in range(octaves):
        c = [(p[..., k] * f + 40.3 * (k + 1)) % 32 for k in range(3)]
        total = total + amp * map_coordinates(g, c, order=1, mode="wrap")
        amp *= 0.55
        f *= 2.07
    return total


glow = np.exp(-np.degrees(el) / 16)
base = np.array([0.0062, 0.0135, 0.0285]) * (0.62 + 0 * az[..., None]) + glow[..., None] * np.array([0.011, 0.028, 0.045])



def sky_at(ra, dec, lst=18.9, lat=78.0):
    """Hours and degrees to a direction; the same sums as in Stars.ts."""
    h, dec, lat = math.radians(15 * (lst - ra)), math.radians(dec), math.radians(lat)
    return np.array([-math.cos(dec) * math.sin(h), math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(h), math.cos(lat) * math.sin(dec) - math.sin(lat) * math.cos(dec) * math.cos(h)])


pole, heart = sky_at(12.857, 27.13), sky_at(17.76, -28.94)
off, toward = d @ pole, d @ heart  # above the plane; towards the centre
wide = 0.13 + 0.10 * np.clip(toward, 0, 1)
band = np.exp(-((off / wide) ** 2)) * (0.55 + 0.75 * np.clip(0.5 + 0.5 * toward, 0, 1) ** 2)
lane = np.abs(off + 0.05 * (cloud(d, 5) - 0.5))
dust = np.clip(cloud(d * 1.6, 3) - 0.40, 0, 1) * np.exp(-((lane / 0.055) ** 2)) * 4.2 * np.clip(0.75 + 0.5 * toward, 0.2, 1)
dust += np.clip(cloud(d * 2.6, 13) - 0.52, 0, 1) * 2.4 * np.exp(-((off / 0.15) ** 2))
knots = np.clip(cloud(d * 2.2, 9, 7) - 0.36, 0, 1)
milk = band * (0.30 + 2.3 * knots) * np.exp(-1.25 * dust)
air = np.exp(-0.16 / np.maximum(np.sin(el), 0.03))
sky = base + (milk * air)[..., None] * np.array([0.050, 0.055, 0.066])

# Kept six times too bright, for finer steps; Sky.ts turns it down again.
sky *= 6
srgb = np.where(sky <= 0.0031308, sky * 12.92, 1.055 * np.power(np.maximum(sky, 1e-9), 1 / 2.4) - 0.055) * 255
Image.fromarray(np.clip(srgb + 0.5, 0, 255).astype(np.uint8)).save(f"{out}/night.webp", lossless=True, quality=100, method=6)
