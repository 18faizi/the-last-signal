"""stars.py OUT [WIDTH]: a clear polar night sky: stars by the real
distribution of brightness and colour, a faint Milky Way, darker overhead.
Columns are azimuth from +Z towards +X; rows run from 90 to 0 degrees."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

out = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
H = W // 4
rng = np.random.default_rng(77)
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
pole = np.array([0.62, 0.38, -0.69])
pole /= np.linalg.norm(pole)
band = np.exp(-((d @ pole / 0.17) ** 2))
dust = np.clip(cloud(d, 3) - 0.46, 0, 1) * np.exp(-((d @ pole / 0.07) ** 2)) * 3.2
milk = band * (0.35 + 1.5 * np.clip(cloud(d * 1.7, 9) - 0.3, 0, 1)) * np.clip(1 - dust, 0.15, 1)
air = np.exp(-0.16 / np.maximum(np.sin(el), 0.03))
sky = base + (milk * air)[..., None] * np.array([0.020, 0.024, 0.032])

n = 9000
v = rng.standard_normal((n * 3, 3))
v /= np.linalg.norm(v, axis=1, keepdims=True)
keep = (v[:, 1] > 0.01) & (rng.random(len(v)) < 0.35 + 0.65 * np.exp(-((v @ pole / 0.2) ** 2)))
v = v[keep][:n]
mag = np.log10(1 - rng.random(len(v)) * (1 - 10 ** (-0.48 * 6.2))) / -0.48  # few bright, many faint
mag = 6.3 - np.clip(mag, 0, 6.6)
flux = 10 ** (-0.4 * (mag - 1.2))
kelvin = rng.choice([3600, 4600, 5800, 7500, 11000, 18000], len(v), p=[0.1, 0.2, 0.2, 0.2, 0.2, 0.1])
tone = {3600: (1, 0.66, 0.4), 4600: (1, 0.8, 0.6), 5800: (1, 0.94, 0.86), 7500: (0.86, 0.92, 1), 11000: (0.72, 0.83, 1), 18000: (0.62, 0.76, 1)}
e, a = np.arcsin(v[:, 1]), np.arctan2(v[:, 0], v[:, 2]) % (2 * np.pi)
cx, cy = a / (2 * np.pi) * W, (1 - np.degrees(e) / 90) * H
stretch = 1 / np.maximum(np.cos(e), 0.04)  # columns crowd together overhead
for x, y, f, k, s, up in zip(cx, cy, flux, kelvin, stretch, e):
    f *= np.exp(-0.2 / max(np.sin(up), 0.02))
    size = 0.62 * W / 4096 + 0.16 * min(f, 6) ** 0.5
    rx, ry = int(np.ceil(4 * size * s)), int(np.ceil(4 * size))
    if rx > 160:
        continue
    xs, ys = np.arange(int(x) - rx, int(x) + rx + 1), np.arange(max(0, int(y) - ry), min(H, int(y) + ry + 1))
    g = np.exp(-(((xs + 0.5 - x) / s) ** 2 + (ys[:, None] + 0.5 - y) ** 2) / (2 * size * size))
    sky[ys[:, None], xs % W] += (g * min(0.05 + 0.85 * f ** 0.8, 1.6))[..., None] * np.array(tone[k])
srgb = np.where(sky <= 0.0031308, sky * 12.92, 1.055 * np.power(np.maximum(sky, 1e-9), 1 / 2.4) - 0.055) * 255
srgb += rng.random(srgb.shape) + rng.random(srgb.shape) - 1  # hides the steps in the gradient
Image.fromarray(np.clip(srgb + 0.5, 0, 255).astype(np.uint8)).save(f"{out}/night.webp", quality=88, method=6)
