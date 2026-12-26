"""snow.py OUT: a seamless 6 m patch of wind-packed snow, and one of snow
trodden by boots and sledges. Both come from height fields, so colour, bumps
and roughness agree with each other."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

out = sys.argv[1]
N, SIDE = 2048, 6.0
rng = np.random.default_rng(5)
blur = lambda a, s: gaussian_filter(a, s, mode="wrap")


def spectrum(slope, low, high, stretch=1.0, turn=0.0, seed=0):
    """Seamless noise with a power-law spectrum between two wavelengths (m)."""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(N, SIDE / N)
    fx, fy = np.meshgrid(f, f)
    c, s = np.cos(turn), np.sin(turn)
    a, b = fx * c + fy * s, (-fx * s + fy * c) * stretch
    k = np.hypot(a, b)
    k[0, 0] = 1
    amp = k ** (-slope) * np.exp(-((low * 0.5 * k) ** -2)) * np.exp(-((k * high) ** 2))
    amp[0, 0] = 0
    n = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * amp).real
    return n / n.std()


def wrap_at(a, dx, dy):
    y, x = np.mgrid[0:N, 0:N].astype(float)
    return map_coordinates(a, [y + dy, x + dx], order=1, mode="wrap")


def save(name, height, dirt, rough):
    """height in metres"""
    step = SIDE / N
    gy, gx = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * step), (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step)
    n = np.dstack([-gx, gy, np.ones_like(gx)])  # OpenGL: green points up the page
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # Light sinks into snow: hollows are a shade darker and bluer.
    hollow = np.clip((blur(height, 14) - height) / 0.012, -1, 1) * 0.5 + np.clip((blur(height, 60) - height) / 0.04, -1, 1) * 0.5
    grain = rng.standard_normal((N, N)) * 0.012 + blur(rng.standard_normal((N, N)), 1.2) * 0.05
    v = 0.86 - 0.075 * np.clip(hollow, -0.5, 1) + grain - 0.18 * dirt
    rgb = np.dstack([v * (0.972 - 0.03 * hollow), v * (0.988 - 0.008 * hollow), v * 1.012])
    rgb = rgb * (1 - dirt[..., None] * np.array([0.05, 0.1, 0.2]))
    def write(kind, a, size, q):
        im = Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
        im.save(f"{out}/{name}_{kind}.webp", quality=q, method=6)
    write("diff", rgb, 1024, 80)
    write("nor", n * 0.5 + 0.5, 1024, 84)
    write("arm", np.dstack([1 - 0.35 * np.clip(hollow, 0, 1), rough, np.zeros_like(rough)]), 512, 78)
    print(name, "slope", np.hypot(gx, gy).mean(), "height", height.min(), height.max())


# Wind from one side: long low ridges with a steep lee edge (sastrugi).
wind = 0.35
base = spectrum(2.6, 3.0, 0.08, 0.45, wind, 1)
ridges = spectrum(2.5, 1.1, 0.03, 0.4, wind, 2)
lee = wrap_at(ridges, 26 * np.clip(base, -2, 2), 9 * np.clip(base, -2, 2))
# Only here and there does the wind cut a proper ledge.
calm = 1 / (1 + np.exp(-3 * (spectrum(2.4, 3.0, 0.2, 0.8, 0, 6) - 0.55)))
sheet = (np.tanh(3.2 * lee) * 0.7 + 0.3 * lee) * calm + 0.35 * lee * (1 - calm)
crust = spectrum(1.3, 0.12, 0.006, 0.8, wind, 3)
packed = 0.012 * base + 0.0075 * sheet + 0.0003 * crust
packed = blur(packed, 1.4)
save("snow", packed, np.zeros((N, N)), 0.82 + 0.05 * np.tanh(crust) * 0.5)

# The same snow after boots: overlapping prints, scuffs and thrown crumbs.
prints = 0.5 * packed + 0.007 * spectrum(2.4, 0.8, 0.05, 1, 0, 8)
y, x = np.mgrid[0:N, 0:N].astype(np.float32)
px = N / SIDE


def boot(cx, cy, angle, deep, left):
    """One 30 cm print with a heel, a waist and a barred sole."""
    dx, dy = (x - cx + N / 2) % N - N / 2, (y - cy + N / 2) % N - N / 2
    box = (np.abs(dx) < 0.28 * px) & (np.abs(dy) < 0.28 * px)
    dx, dy = dx[box] / px, dy[box] / px
    c, s = np.cos(angle), np.sin(angle)
    along, side = dx * c + dy * s, (-dx * s + dy * c) * (1 if left else -1)
    half = 0.047 - 0.012 * np.exp(-(((along + 0.03) / 0.035) ** 2)) + 0.006 * np.clip(along / 0.1, -1, 1)
    side = side - 0.012 * np.clip(along / 0.12, 0, 1)
    end = np.sqrt(np.clip(1 - (along / 0.155) ** 4, 0, 1))
    edge = np.abs(side) - half * end
    edge = np.where(np.abs(along) > 0.155, np.maximum(edge, (np.abs(along) - 0.155)), edge)
    inside = 1 / (1 + np.exp(edge / 0.0032))
    bars = 0.0032 * np.tanh(3 * np.sin(along * 2 * np.pi / 0.026)) * (np.abs(along + 0.045) > 0.016)
    rim = np.exp(-(((edge - 0.012) / 0.011) ** 2)) * 0.006
    prints[box] = prints[box] * (1 - 0.75 * inside) + (-deep + bars) * inside + rim * (0.5 + 0.5 * np.sin(along * 40 + cx))


for walk in range(13):
    ang = (0 if walk % 2 else np.pi) + rng.normal(0, 0.16)
    cx, cy = rng.random(2) * N
    for i in range(9):
        left = i % 2
        c, s = np.cos(ang), np.sin(ang)
        lx, ly = cx + (-s if left else s) * 0.1 * px, cy + (c if left else -c) * 0.1 * px
        boot(lx % N, ly % N, ang + rng.normal(0, 0.09), 0.012 + 0.016 * rng.random(), left)
        ang += rng.normal(0, 0.05)
        cx, cy = cx + c * 0.72 * px, cy + s * 0.72 * px
crumbs = np.clip(spectrum(0.8, 0.06, 0.01, 1, 0, 12) - 1.9, 0, 2) * 0.004 * np.clip(spectrum(2.2, 1.5, 0.1, 1, 0, 15), 0, 1.5)
trod = blur(prints + crumbs, 0.9) + 0.0003 * spectrum(1.2, 0.05, 0.004, 1, 0, 13)
dirt = np.clip(spectrum(2.2, 1.5, 0.06, 1, 0, 14) * 0.16 + 0.12 - trod * 6, 0, 0.6)
save("snow_trodden", trod, dirt, 0.72 + 0.08 * np.clip(-trod * 20, 0, 1))

# Crystals and crust for the last few metres, laid over both: 1.2 m a side.
# Packed as the engine wants it: colour, normal y, roughness, normal x.
D = 512
step = 1.2 / D
near = np.random.default_rng(21)
f = np.fft.fftfreq(D, step)
k = np.hypot(*np.meshgrid(f, f))
k[0, 0] = 1
def layer(slope, low, high, seed):
    amp = k ** (-slope) * np.exp(-((low * 0.5 * k) ** -2)) * np.exp(-((k * high) ** 2))
    amp[0, 0] = 0
    n = np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).standard_normal((D, D))) * amp).real
    return n / n.std()
pits = layer(1.6, 0.16, 0.008, 1)
fine = 0.0016 * pits + 0.0011 * np.tanh(2 * layer(1.2, 0.05, 0.004, 2)) + 0.0003 * layer(0.3, 0.01, 0.002, 3)
gy, gx = (np.roll(fine, -1, 0) - np.roll(fine, 1, 0)) / (2 * step), (np.roll(fine, -1, 1) - np.roll(fine, 1, 1)) / (2 * step)
length = np.sqrt(gx**2 + gy**2 + 1)
glint = near.random((D, D)) > 0.985  # a few facets shine
shade = np.clip(0.5 + 0.05 * np.clip(pits, -2, 2) + near.normal(0, 0.035, (D, D)), 0, 1)
packed = np.dstack([shade, gy / length * 0.5 + 0.5, np.where(glint, 0.12, 0.5), -gx / length * 0.5 + 0.5])
Image.fromarray(np.clip(packed * 255 + 0.5, 0, 255).astype(np.uint8), "RGBA").save(f"{out}/snow_detail.webp", quality=62, alpha_quality=62, exact=True, method=6)
print("detail slope", np.hypot(gx, gy).mean())
