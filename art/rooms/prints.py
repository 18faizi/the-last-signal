"""Printed matter for the rooms: maps, rosters, notes and posters."""
import os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

D = "/usr/share/fonts/truetype/dejavu/"
SANS = lambda s: ImageFont.truetype(D + "DejaVuSans-Bold.ttf", s)
MONO = lambda s: ImageFont.truetype(D + "DejaVuSansMono.ttf", s)


def aged(w, h, colour, seed):
    """Old paper: mottled, yellowed at the edges, with a fold."""
    rnd = random.Random(seed)
    im = Image.new("RGB", (w, h), colour)
    spots = Image.new("L", (w // 8, h // 8))
    spots.putdata([rnd.randrange(90, 166) for _ in range((w // 8) * (h // 8))])
    spots = spots.filter(ImageFilter.GaussianBlur(3)).resize((w, h), Image.BICUBIC)
    im = Image.composite(im, Image.new("RGB", (w, h), tuple(int(c * 0.8) for c in colour)), spots.point(lambda v: min(255, max(0, (v - 100) * 5))))
    edge = Image.new("L", (w, h), 255)
    ImageDraw.Draw(edge).rectangle([w // 40, h // 40, w - w // 40, h - h // 40], fill=0)
    edge = edge.filter(ImageFilter.GaussianBlur(w // 25))
    im = Image.composite(Image.new("RGB", (w, h), tuple(int(c * 0.66) for c in colour)), im, edge.point(lambda v: v // 2))
    d = ImageDraw.Draw(im)
    d.line([0, h // 2, w, h // 2 + 2], fill=tuple(int(c * 0.86) for c in colour), width=2)
    return im, d


def make(out):
    os.makedirs(out, exist_ok=True)
    # Site plan, blueprint style, following the real layout.
    im, d = aged(1024, 700, (38, 66, 104), 1)
    ink = (196, 214, 232)
    X = lambda x: int(90 + (x + 24) * 9.8)
    Y = lambda z: int(610 - (z + 33) * 7.6)
    for g in range(-20, 64, 6):
        d.line([X(g), 70, X(g), 620], fill=(56, 86, 124))
    for g in range(-32, 34, 6):
        d.line([80, Y(g), 960, Y(g)], fill=(56, 86, 124))
    for n, a, b, c, e in (("GATE", -20, 4, -12, 11), ("CONTROL", -10, 12, 10, 27), ("GENERATOR", 40, -8, 56, 8), ("QUARTERS", 40, -24, 58, -10), ("OFFICE", 20, -23, 28, -14)):
        d.rectangle([X(a), Y(e), X(c), Y(b)], outline=ink, width=4)
        d.text(((X(a) + X(c)) // 2, Y(e) - 12), n, font=SANS(15), fill=ink, anchor="mm")
    d.rectangle([X(-20), Y(32), X(62), Y(-32)], outline=ink, width=2)
    d.line([X(10), Y(16), X(40), Y(2)], fill=ink, width=3)
    d.text((X(24), Y(13)), "CABLE TUNNEL", font=SANS(12), fill=ink, anchor="mm")
    d.text((512, 38), "STATION 7  -  SITE PLAN", font=SANS(26), fill=ink, anchor="mm")
    d.text((850, 660), "SHEET 1 OF 4", font=MONO(16), fill=ink, anchor="mm")
    im.save(f"{out}/plan.png")

    im, d = aged(620, 877, (226, 217, 190), 2)
    d.text((310, 60), "GATE DUTY ROSTER", font=SANS(36), fill=(40, 36, 34), anchor="mm")
    names = ["HALVORSEN", "PETRIC", "LINDQVIST", "OKAFOR", "MARSH", "DEVEREUX", "TANAKA", "ROWE"]
    for i, n in enumerate(names):
        y = 150 + i * 74
        d.line([50, y + 34, 570, y + 34], fill=(150, 140, 120), width=2)
        d.text((60, y), n, font=MONO(28), fill=(44, 40, 38))
        d.text((330, y), "0600-1800" if i % 2 else "1800-0600", font=MONO(26), fill=(44, 40, 38))
        if i < 6:
            d.line([54, y + 18, 300, y + 12], fill=(150, 34, 28), width=5)
            d.text((500, y), "OUT", font=SANS(24), fill=(150, 34, 28))
    d.text((60, 790), "who is left?", font=ImageFont.truetype(D + "DejaVuSans-Oblique.ttf" if os.path.exists(D + "DejaVuSans-Oblique.ttf") else D + "DejaVuSans.ttf", 38), fill=(30, 40, 96))
    im.save(f"{out}/roster.png")

    im, d = aged(600, 840, (206, 188, 146), 3)
    d.rectangle([0, 0, 600, 560], fill=(122, 36, 26))
    for r in range(60, 300, 44):
        d.arc([300 - r, 300 - r, 300 + r, 300 + r], 205, 335, fill=(222, 204, 160), width=12)
    d.polygon([(300, 300), (232, 540), (368, 540)], fill=(222, 204, 160))
    d.text((300, 640), "KEEP THE", font=SANS(64), fill=(40, 32, 26), anchor="mm")
    d.text((300, 720), "LINE CLEAR", font=SANS(64), fill=(40, 32, 26), anchor="mm")
    d.text((300, 795), "UNLOGGED TRANSMISSION IS AN OFFENCE", font=SANS(19), fill=(40, 32, 26), anchor="mm")
    im.save(f"{out}/poster.png")

    def typed(name, title, lines, seed, colour=(228, 222, 202), size=(620, 877)):
        im, d = aged(*size, colour, seed)
        d.text((50, 60), title, font=SANS(30), fill=(46, 42, 40))
        d.line([50, 104, size[0] - 50, 104], fill=(60, 54, 50), width=3)
        for i, line in enumerate(lines):
            d.text((50, 136 + i * 34), line, font=MONO(21), fill=(52, 48, 46))
        im.save(f"{out}/{name}.png")

    rnd = random.Random(9)
    block = lambda n: ["".join(rnd.choice("etaoinshrdlu   ") for _ in range(rnd.randrange(24, 40))) for _ in range(n)]
    typed("form", "VEHICLE PASS", ["REG ........ 4471-K", "IN ......... 05:50", "OUT ........ 17:42", "PASSENGERS . 6", "", "REMARKS:", "Driver would not wait.", "Said the road was", "already closing."], 4)
    typed("sheet", "WEATHER WARNING", ["VISIBILITY   NIL BY 18:00", "WIND         NW 9, GUSTS 11", "TEMP         -23 AND FALLING", "", "All external work to cease.", "Gate to remain manned until", "relieved.", "", "Relief: NOT SCHEDULED"], 5, (214, 214, 206))
    typed("grid", "GATE LOG  P.31", block(19), 6)
    im, d = aged(300, 300, (222, 200, 96), 7)
    for i, line in enumerate(["GATE KEY", "stays on", "the DESK!"]):
        d.text((150, 80 + i * 62), line, font=ImageFont.truetype(D + "DejaVuSans.ttf", 44), fill=(38, 42, 90), anchor="mm")
    im.save(f"{out}/sticky.png")
    # Calendar, crossed off until the days stop.
    im, d = aged(520, 640, (232, 228, 214), 8)
    d.rectangle([0, 0, 520, 110], fill=(34, 72, 62))
    d.text((260, 56), "NOVEMBER", font=SANS(48), fill=(230, 226, 210), anchor="mm")
    for k in range(30):
        x, y = 44 + (k % 7) * 64, 150 + (k // 7) * 90
        d.text((x + 24, y + 26), str(k + 1), font=SANS(28), fill=(40, 38, 36), anchor="mm")
        if k < 17:
            d.line([x + 2, y + 4, x + 46, y + 50], fill=(150, 34, 28), width=4)
            d.line([x + 46, y + 4, x + 2, y + 50], fill=(150, 34, 28), width=4)
    im.save(f"{out}/calendar.png")
    # Cork.
    rnd = random.Random(10)
    im = Image.new("RGB", (512, 320), (140, 100, 62))
    im.putdata([tuple(int(c * k) for c in (140, 100, 62)) for k in (rnd.uniform(0.62, 1.18) for _ in range(512 * 320))])
    im.filter(ImageFilter.GaussianBlur(1.1)).save(f"{out}/cork.png")
