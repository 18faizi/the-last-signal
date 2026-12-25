"""Pickups: keys, access cards, override seal."""
from kit import *


def key(name, metal, tag, tag_color):
    a = Asset(name)
    # Bow: a flattened ring with a hole, built from a lathe-like torus pair.
    a.torus(0.019, 0.0065, (0, 0, -0.045), metal, axis="y", seg=40, ring=12)
    a.box((0.030, 0.0042, 0.006), (0, 0, -0.045), metal, bevel=0.001)
    a.box((0.012, 0.0075, 0.012), (0, 0, -0.023), metal, bevel=0.002)
    # Blade with a milled groove and cut bitting.
    a.box((0.0095, 0.0032, 0.062), (0.0, 0, 0.012), metal, bevel=0.0006)
    a.box((0.0022, 0.0040, 0.060), (0.0016, 0, 0.012), "steel_dark", bevel=0.0003)
    for i, d in enumerate((0.0045, 0.002, 0.0055, 0.003, 0.0048, 0.0018)):
        a.box((d, 0.003, 0.0062), (-0.0047 - d / 2, 0, -0.008 + i * 0.0083), metal, bevel=0.0009)
    a.cyl(0.0046, 0.008, (0, 0, 0.046), metal, "z", r2=0.0015, sides=16)
    # Split ring and a stamped fibre tag.
    for dy in (-0.0009, 0.0009):
        a.torus(0.016, 0.0009, (0.004, dy, -0.074), "chrome", axis="y", seg=40, ring=8)
    a.box((0.030, 0.0022, 0.052), (0.013, -0.001, -0.112), tag_color, rot=(0, -0.22, 0), bevel=0.0009)
    a.torus(0.0036, 0.0011, (0.0082, 0.0003, -0.0905), "brass", axis="y", seg=20, ring=8)
    a.decal(label(tag, (256, 512), bg="#e4dcc3", sizes=[0.5] * len(tag)), (0.024, 0.036), (0.0145, 0.0003, -0.116), (-math.pi / 2, -0.22, 0), wear=0.4)
    a.finish(512)


def card(name, title, sub, accent):
    a = Asset(name)
    W, H = 1024, 646
    im = Image.new("RGB", (W, H), "#dcdad2")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 130), fill=accent)
    d.text((40, 65), "STATION ECHO", "#f2efe6", ImageFont.truetype(FONT, 58), anchor="lm")
    d.text((W - 40, 65), "ACCESS", "#f2efe6", ImageFont.truetype(FONT, 36), anchor="rm")
    d.rectangle((40, 170, 300, 510), fill="#8b9296")
    d.ellipse((115, 215, 225, 340), fill="#5c6469")
    d.pieslice((70, 350, 270, 660), 180, 360, fill="#5c6469")
    d.rectangle((40, 510, 300, 646), fill="#dcdad2")
    d.text((340, 215), title, "#1c1f22", ImageFont.truetype(FONT, 50), anchor="lm")
    d.text((340, 285), sub, "#4a4f53", ImageFont.truetype(MONO, 30), anchor="lm")
    d.text((340, 340), "NO. 0417-E", "#4a4f53", ImageFont.truetype(MONO, 30), anchor="lm")
    d.rectangle((345, 385, 465, 480), fill="#c9a34a", outline="#7d6121", width=4)
    for x in (385, 425):
        d.line((x, 385, x, 480), fill="#7d6121", width=3)
    d.line((345, 432, 465, 432), fill="#7d6121", width=3)
    x = 40
    for i in range(110):
        w = (i * 7919 % 5) + 2
        d.rectangle((x, 545, x + w, 615), fill="#15171a")
        x += w + (i * 104729 % 5) + 2
    a.box((0.0856, 0.0014, 0.054), (0, 0, 0), surface("pvc", srgb("d2cfc6"), rough=0.35, wear=0.2, rust=0, grime=0.3), bevel=0.0005)
    a.decal(im, (0.0850, 0.0534), (0, 0.00085, 0), (-math.pi / 2, 0, 0), wear=0.15, rust=0, rough=0.3)
    a.box((0.0856, 0.0003, 0.012), (0, -0.0008, -0.017), "rubber", bevel=0)
    # Rigid holder and spring clip, so it reads as an object from a distance.
    a.tube([(-0.0445, 0, -0.029), (0.0445, 0, -0.029), (0.0445, 0, 0.029), (-0.0445, 0, 0.029)], 0.0019, "bakelite", closed=True, bend=0.005)
    a.box((0.016, 0.003, 0.022), (0, 0.001, -0.040), "chrome", bevel=0.001)
    a.cyl(0.004, 0.018, (0, 0.003, -0.051), "chrome", "x", sides=14)
    a.finish(1024)


def seal(name):
    a = Asset(name)
    a.lathe([(0, -0.006), (0.014, -0.006), (0.0165, -0.003), (0.0165, 0.003), (0.014, 0.006), (0, 0.006)], (0, 0.012, 0), surface("lead", (0.2, 0.2, 0.21), rough=0.55, metal=0.8, wear=0.4, rust=0.05, bump=0.5), sides=32, axis="z")
    a.decal(label(["ECHO", "07"], (256, 256), bg="#6e7073", border=False, sizes=[0.6, 0.6]), (0.017, 0.017), (0, 0.012, 0.0062), wear=0.5)
    pts = [(-0.006, 0.022, 0), (-0.03, 0.045, 0.004), (-0.022, 0.085, -0.004), (0.004, 0.098, 0.003), (0.028, 0.08, -0.003), (0.027, 0.045, 0.004), (0.006, 0.022, 0)]
    a.tube(pts, 0.0012, "chrome")
    a.tube([(x + 0.001, y, z + 0.0016) for x, y, z in pts], 0.0010, "chrome")
    a.box((0.042, 0.03, 0.0012), (0.03, 0.05, 0.008), "paint_red", rot=(0, 0.3, 0.5), bevel=0.0004)
    a.finish(512)


ASSETS = {
    "key_gate": lambda: key("key_gate", "bare_steel", ["GATE", "01"], "paint_yellow"),
    "key_generator": lambda: key("key_generator", "brass", ["GEN", "HALL"], "paint_red"),
    "key_supervisor": lambda: key("key_supervisor", "brass", ["SUPV", "OFFICE"], "paint_blue"),
    "key_archive": lambda: key("key_archive", "bare_steel", ["ARCH", "IVE"], "paint_green"),
    "card_antenna": lambda: card("card_antenna", "ANTENNA DECK", "ROOFTOP / RF AREA", "#8c2f1d"),
    "card_maintenance": lambda: card("card_maintenance", "MAINTENANCE", "TUNNEL / SERVICE", "#28506b"),
    "seal_override": lambda: seal("seal_override"),
}
