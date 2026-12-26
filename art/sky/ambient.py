"""ambient.py SKY_DIR OUT.hdr: one picture of the whole night sky and the
moonlit snow below, for reflections and ambient light. env.cjs turns it into
the filtered .env the game loads. Columns run from +Z towards +X."""
import sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
W, H = 1024, 512


def load(name, h):
    im = Image.open(f"{src}/{name}.webp").convert("RGBA").resize((W, h), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    rgb = a[..., :3]
    return np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4), a[..., 3:]


sky, _ = load("night", H // 2)
img = np.zeros((H, W, 3), np.float32)
img[: H // 2] = sky * (1.5, 1.7, 2.1)
for k in "abc":
    a, m = load(f"aurora_{k}", H // 2)
    img[: H // 2] += a * m * 0.3
rows = lambda deg: int(round((90 - deg) / 180 * H))
top, bottom = rows(26), rows(-4)
m, alpha = load("mountains", bottom - top)
img[top:bottom] = img[top:bottom] * (1 - alpha) + m * 0.62 * alpha
el = np.radians(90 - (np.arange(H) + 0.5) / H * 180)[:, None, None]
snow = np.array([0.1, 0.138, 0.205]) * (0.75 + 0.25 * np.clip(-np.sin(el), 0, 1))
below = np.clip((-np.degrees(el) - 1) / 3, 0, 1)
img = img * (1 - below) + snow * below
# Half a turn matches the engine; the level suits the game's exposure.
img = np.roll(img, W // 2, axis=1) * 4.4
e = np.ceil(np.log2(np.maximum(img.max(-1), 1e-6)))
rgbe = np.dstack([np.clip(img / (2.0 ** e)[..., None] * 256, 0, 255), e + 128]).astype(np.uint8)
with open(out, "wb") as f:
    f.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % (H, W))
    for row in rgbe:  # run-length rows, written as plain runs
        f.write(bytes([2, 2, W >> 8, W & 255]))
        for c in range(4):
            line = row[:, c].tobytes()
            for i in range(0, W, 128):
                chunk = line[i : i + 128]
                f.write(bytes([len(chunk)]) + chunk)
