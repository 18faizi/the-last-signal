"""ice.py OUT: the refrozen meltwater of the yard, as repeating pictures.

    python art/ice.py public/art/surfaces

Black ice with air frozen into it, cracks that branch, and snow dust that the
wind has combed along one direction. Everything repeats without a seam.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

OUT, N = sys.argv[1], 1024
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:N, 0:N].astype(float)


def noise(sx, sy=None, seed=0):
    """Repeating noise with features of about sx by sy dots, 0 to 1."""
    white = np.random.default_rng(seed).standard_normal((N, N))
    f = gaussian_filter(white, (sy or sx, sx), mode="wrap")
    lo, hi = np.percentile(f, (1, 99))
    return np.clip((f - lo) / (hi - lo), 0, 1)


def cracks(count, bend, seed, keep):
    """Edges between cells, bent, with only some of them actually split."""
    r = np.random.default_rng(seed)
    pts = r.random((count, 2)) * N
    tiled = np.concatenate([pts + (i * N, j * N) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    wx = xx + (noise(46, seed=seed + 1) - 0.5) * bend + (noise(9, seed=seed + 2) - 0.5) * bend * 0.22
    wy = yy + (noise(46, seed=seed + 3) - 0.5) * bend + (noise(9, seed=seed + 4) - 0.5) * bend * 0.22
    d, who = cKDTree(tiled).query(np.stack([wx, wy], -1).reshape(-1, 2), k=2)
    gap = (d[:, 1] - d[:, 0]).reshape(N, N)
    pair = np.sort(who.reshape(N, N, 2) % count, axis=-1)
    split = (pair[..., 0] * 7919 + pair[..., 1] * 104729) % 1000 / 1000 < keep
    fade = noise(30, seed=seed + 5)
    return gap, split * np.clip(fade * 1.9 - 0.35, 0, 1)


step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

big, big_on = cracks(16, 95, 3, 0.62)
small, small_on = cracks(110, 40, 40, 0.3)
line = np.exp(-((big / 1.5) ** 2)) * big_on + 0.55 * np.exp(-((small / 1.1) ** 2)) * small_on
# A crack goes down into the ice: a paler sheet beside it, on one side.
sheet = np.exp(-big / 16) * big_on * 0.34 * noise(7, seed=8)

air = step(0.52, 0.95, noise(60, seed=20) * 0.6 + noise(17, seed=21) * 0.4) * (0.35 + 0.65 * noise(2.2, seed=22))
bubbles, misty = np.zeros((N, N)), noise(60, seed=20)
for _ in range(900):
    x, y, r = rng.integers(N), rng.integers(N), rng.exponential(1.5) + 0.8
    if misty[y, x] < 0.4: continue
    s = int(r + 3)
    ax, ay = np.arange(x - s, x + s + 1) % N, np.arange(y - s, y + s + 1) % N
    gx, gy = np.meshgrid(np.arange(-s, s + 1), np.arange(-s, s + 1))
    d = np.hypot(gx, gy)
    bubbles[np.ix_(ay, ax)] = np.maximum(bubbles[np.ix_(ay, ax)], np.clip(1.2 - np.abs(d - r) / 0.8, 0, 1) * 0.6)

# Dust in long thin tails, thick where it caught on something.
dust = noise(70, 7, seed=30) * 0.55 + noise(22, 3, seed=31) * 0.3 + noise(3, 1.4, seed=32) * 0.15
where = noise(120, 60, seed=33)
dust = step(0.50, 0.90, dust * 0.72 + where * 0.4)
dust *= 0.55 + 0.45 * noise(1.2, seed=34)

height = noise(52, seed=50) * 1.4 + noise(15, seed=51) * 0.32 + dust * 0.5 + noise(1.1, seed=52) * dust * 0.16 - line * 0.24
gy, gx = np.gradient(np.pad(height, 1, mode="wrap"))
gx, gy = gx[1:-1, 1:-1] * 9, gy[1:-1, 1:-1] * 9
l = np.sqrt(gx**2 + gy**2 + 1)
normal = np.stack([-gx / l, gy / l, 1 / l], -1) * 0.5 + 0.5

mix = lambda a, b, t: a + (b - a) * t[..., None]
c = np.ones((N, N, 3)) * (np.array([38, 56, 68]) / 255)
c = mix(c, np.array([92, 122, 138]) / 255, np.clip(air * 0.9 + sheet, 0, 1))
c = mix(c, np.array([150, 172, 184]) / 255, np.clip(line * 0.8 + bubbles * 0.45, 0, 1))
c = mix(c, np.array([196, 206, 218]) / 255, dust)
rough = 0.05 + 0.07 * noise(24, seed=60) + 0.18 * line + 0.62 * dust + 0.05 * air
arm = np.stack([np.ones((N, N)), np.clip(rough, 0, 1), np.zeros((N, N))], -1)

for name, im, q in (("diff", c, 84), ("nor", normal, 88), ("arm", arm, 82)):
    Image.fromarray((np.clip(im, 0, 1) * 255).astype("uint8")).save(f"{OUT}/ice_{name}.webp", quality=q, method=6)
