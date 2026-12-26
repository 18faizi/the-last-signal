"""aurora.py OUT [WIDTH]: three aurora curtains as they look from the ground.

Each is a folded sheet of rays 100 to 300 km up, drawn by adding up the light
along it, so that folds seen edge-on burn brighter, as in the real thing.
Columns are azimuth from the game's +Z towards +X; rows run from 0 to 90 degrees.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d

out = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
H = W // 4


def wander(n, scale, rng, octaves=4):
    t = np.zeros(n)
    amp = 1.0
    for _ in range(octaves):
        t += amp * gaussian_filter1d(rng.standard_normal(n), scale, mode="wrap") * np.sqrt(scale * 3.5)
        amp *= 0.55
        scale = max(1, scale / 2.7)
    return t


def curtain(seed, bearing, offset, fold, reach):
    """`offset` km away at its nearest, running at right angles to `bearing`."""
    rng = np.random.default_rng(seed)
    n = 60000
    s = np.linspace(-reach, reach, n)  # km along the sheet
    away = offset + fold * wander(n, 2600, rng) + fold * 0.3 * wander(n, 420, rng) + (s / 900) ** 2 * 60
    along = s + fold * 0.8 * wander(n, 1300, rng)
    c, d = np.cos(bearing), np.sin(bearing)
    x, z = away * d + along * c, away * c - along * d
    # Rays: narrow bright threads inside broad patches.
    patch = np.clip(0.5 + 0.55 * wander(n, 4200, rng, 3), 0.03, None)
    thread = np.exp(0.75 * wander(n, 34, rng, 3))
    power = patch * thread * np.exp(-((s / (reach * 0.55)) ** 2))
    tall = np.clip(1 + 0.5 * wander(n, 160, rng, 3), 0.3, 2.4)
    img = np.zeros((H, W, 3))
    for h in np.linspace(0, 1, 260):
        up = 98 + 300 * h ** 1.4  # km
        lift = (up - 98) / tall
        glow = np.exp(-lift / 30) * (1 - np.exp(-(lift + 0.7) / 3.2))
        red = np.exp(-(((up - 215) / 62) ** 2)) * 0.035
        violet = np.exp(-(((up - 101) / 4.5) ** 2)) * 0.1
        green = np.array([0.09, 1.0, 0.36])
        colour = glow[:, None] * green + red * np.array([1.0, 0.16, 0.42]) + violet * np.array([0.75, 0.2, 0.9])
        weight = power[:, None] * colour * (0.25 + h ** 0.4) * (1 - h) ** 0.8  # samples are further apart higher up
        far = np.hypot(x, z)
        el = np.degrees(np.arctan2(up - far * far / 12742, far))
        az = np.degrees(np.arctan2(x, z)) % 360
        ok = el > 0.5
        u = az[ok] / 360 * W
        v = (1 - el[ok] / 90) * H
        thin = np.exp(-0.18 / np.sin(np.radians(np.maximum(el[ok], 1.5))))  # air near the horizon
        # Sheet brightness goes with length per angle, which adding points gives.
        ui, vi = np.floor(u).astype(int), np.floor(v).astype(int)
        for du in (0, 1):
            for dv in (0, 1):
                k = np.abs(1 - du - (u - ui)) * np.abs(1 - dv - (v - vi)) * thin
                at = ((vi + dv).clip(0, H - 1)) * W + (ui + du) % W
                for ch in range(3):
                    img[..., ch] += np.bincount(at, weight[ok, ch] * k, H * W).reshape(H, W)
    # Columns near the zenith are squeezed; share their light out.
    el = np.radians(90 * (1 - (np.arange(H) + 0.5) / H))
    img /= np.maximum(np.cos(el), 0.06)[:, None, None]
    soft = np.stack([gaussian_filter(img[..., k], (5, 0.9), mode=("nearest", "wrap")) for k in range(3)], -1)
    haze = np.stack([gaussian_filter(img[..., k], (16, 14), mode=("nearest", "wrap")) for k in range(3)], -1)
    img = soft * 0.72 + haze * 0.45
    return img / np.percentile(img[..., 1], 99.4)


SHEETS = {
    # seed, bearing, km away, fold, half length
    "a": (4, np.radians(62), 150, 42, 900),
    "b": (11, np.radians(28), 330, 60, 1300),
    "c": (23, np.radians(118), 95, 30, 620),
}
if __name__ == "__main__":
    for name, spec in SHEETS.items():
        img = curtain(*spec)
        img = 1 - np.exp(-1.25 * img)
        srgb = np.power(np.clip(img, 0, 1), 1 / 2.2) * 255
        srgb += np.random.default_rng(2).random(srgb.shape) - 0.5
        srgb[-6:] *= np.linspace(1, 0, 6)[:, None, None]
        Image.fromarray(np.clip(srgb + 0.5, 0, 255).astype(np.uint8)).save(f"{out}/aurora_{name}.webp", quality=82, method=6)
        print(name, flush=True)
