"""Printed matter for the rooms: maps, rosters, notes and posters.

ART_FONTS is a folder with the lettering as .ttf files, converted from the
@fontsource packages: barlow-condensed-600 (signs), special-elite-400
(typewriter), reenie-beanie-400 (pen), covered-by-your-grace-400 (chalk) and
nothing-you-could-do-400 (letters). All are free to use (OFL or Apache).
"""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

D = os.environ["ART_FONTS"] + "/"
SANS = lambda s: ImageFont.truetype(D + "barlow-condensed-600.ttf", round(s * 1.22))
MONO = lambda s: ImageFont.truetype(D + "special-elite-400.ttf", round(s * 1.06))
PEN = lambda s: ImageFont.truetype(D + "reenie-beanie-400.ttf", round(s * 1.45))
CHALK = lambda s: ImageFont.truetype(D + "covered-by-your-grace-400.ttf", round(s * 1.25))
LETTER = lambda s: ImageFont.truetype(D + "nothing-you-could-do-400.ttf", s)


def typewrite(d, xy, text, size, fill, rnd):
    """One character at a time: an old machine strikes unevenly."""
    step = size * 0.602
    for i, ch in enumerate(text):
        if ch == " ":
            continue
        k = rnd.uniform(0.86, 1.28)
        ink = tuple(min(150, int(c * k)) for c in fill)
        d.text((xy[0] + (i + 0.5) * step + rnd.uniform(-0.5, 0.5), xy[1] + size + rnd.uniform(-0.9, 0.9)), ch, font=MONO(size), fill=ink, anchor="ms")


def stamp(im, at, lines, turn, colour=(150, 40, 34)):
    """A rubber stamp, patchy where the pad was dry."""
    rnd = random.Random(sum(at))
    mark = Image.new("L", (300, 130), 0)
    d = ImageDraw.Draw(mark)
    d.rounded_rectangle([6, 6, 293, 123], 14, outline=255, width=6)
    for i, line in enumerate(lines):
        d.text((150, 65 + (i - (len(lines) - 1) / 2) * 42), line, font=SANS(30), fill=255, anchor="mm")
    dry = Image.new("L", (60, 26))
    dry.putdata([rnd.randrange(20, 256) for _ in range(60 * 26)])
    from PIL import ImageChops

    mark = ImageChops.multiply(mark, dry.resize((300, 130), Image.BICUBIC).point(lambda v: min(200, v + 40)))
    mark = mark.rotate(turn, expand=True, resample=Image.BICUBIC)
    im.paste(colour, at, mark)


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
    d.text((512, 38), "STATION ECHO  -  SITE PLAN", font=SANS(26), fill=ink, anchor="mm")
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
    d.text((60, 790), "who is left?", font=PEN(42), fill=(30, 40, 96))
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

    def typed(name, title, lines, seed, colour=(228, 222, 202), size=(620, 877), mark=None, pen=()):
        im, d = aged(*size, colour, seed)
        rnd = random.Random(seed)
        d.text((50, 60), title, font=SANS(30), fill=(46, 42, 40))
        d.line([50, 104, size[0] - 50, 104], fill=(60, 54, 50), width=3)
        for i, line in enumerate(lines):
            typewrite(d, (50, 136 + i * 34), line, 21, (52, 48, 46), rnd)
        if mark:
            stamp(im, *mark)
        for x, y, text, tone in pen:
            d.text((x, y), text, font=PEN(30), fill=tone)
        im.save(f"{out}/{name}.png")

    typed("form", "VEHICLE PASS", ["REG ........ 4471-K", "IN ......... 05:50", "OUT ........ 17:42", "PASSENGERS . 6", "", "REMARKS:", "Driver would not wait.", "Said the road was", "already closing."], 4, mark=((280, 640), ("STATION ECHO", "17 NOV"), 8))
    typed("sheet", "WEATHER WARNING", ["VISIBILITY   NIL BY 18:00", "WIND         NW 9, GUSTS 11", "TEMP         -23 AND FALLING", "", "All external work to cease.", "Gate to remain manned until", "relieved.", "", "Relief: NOT SCHEDULED"], 5, (214, 214, 206), pen=[(60, 470, "again??", (36, 46, 104))])
    im, d = aged(620, 877, (226, 220, 198), 6)
    d.text((40, 34), "GATE LOG", font=SANS(30), fill=(46, 42, 40))
    d.text((580, 34), "PAGE 31", font=SANS(20), fill=(46, 42, 40), anchor="ra")
    ruled = (134, 150, 160)
    for x in (40, 132, 214, 286, 580):
        d.line([x, 90, x, 836], fill=ruled, width=2)
    for i, head in enumerate(("DATE", "TIME", "I/O", "NAME AND REMARKS")):
        d.text(((50, 142, 224, 298)[i], 94), head, font=SANS(16), fill=(70, 70, 70))
    blue, dark = (36, 46, 104), (44, 42, 44)
    log = ["14/11|0610|IN|Supply truck|0", "14/11|0725|OUT|Supply truck, empty|0", "14/11|1800|--|Halvorsen on|0", "15/11|0600|--|Petric on. Quiet|1",
        "15/11|1420|OUT|Lindqvist, aerial 2|1", "15/11|1535|IN|Lindqvist|1", "15/11|1800|--|Halvorsen on|0", "15/11|2350|--|Someone at fence?|0",
        "16/11|0012|--|No tracks|0", "16/11|0600|--|Petric on|1", "16/11|0940|OUT|Okafor, Devereux|1", "16/11|----|--|not back|1",
        "17/11|0550|IN|Truck 4471-K|0", "17/11|1742|OUT|Truck. 6 aboard|0", "17/11|1801|--|Nobody relieved me|0", "17/11|2216|IN|Okafor|0", "17/11|2217|--|It was not Okafor|0"]
    for i, row in enumerate(log):
        y = 126 + i * 41
        d.line([40, y + 38, 580, y + 38], fill=ruled, width=1)
        *cells, who = row.split("|")
        for x, cell in zip((46, 140, 222, 296), cells):
            d.text((x, y + 2), cell, font=PEN(23), fill=(blue, dark)[int(who)])
    im.save(f"{out}/grid.png")
    im, d = aged(300, 300, (222, 200, 96), 7)
    for i, line in enumerate(["GATE KEY", "stays on", "the DESK!"]):
        d.text((150, 80 + i * 62), line, font=PEN(46), fill=(38, 42, 90), anchor="mm")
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
    more(out, typed)


def more(out, typed):
    """Printed matter for the control building, quarters and generator hall."""
    # Polar chart of the listening sectors.
    im, d = aged(1200, 760, (214, 208, 184), 21)
    cx, cy = 440, 380
    rnd = random.Random(5)
    for r in range(70, 351, 56):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(92, 104, 110), width=2)
    for k in range(24):
        a = k * math.pi / 12
        d.line([cx + 30 * math.cos(a), cy + 30 * math.sin(a), cx + 352 * math.cos(a), cy + 352 * math.sin(a)], fill=(120, 130, 132), width=3 if k % 6 == 0 else 1)
        d.text((cx + 367 * math.cos(a), cy + 365 * math.sin(a)), f"{(k * 15 + 90) % 360:03d}", font=MONO(15), fill=(60, 60, 58), anchor="mm")
    for k in range(9):  # coastlines
        a, r = rnd.uniform(0, 6.3), rnd.uniform(120, 320)
        pts = []
        for i in range(26):
            a += rnd.uniform(0.01, 0.07)
            r += rnd.uniform(-13, 13)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        d.line(pts, fill=(70, 96, 84), width=3)
    d.pieslice([cx - 350, cy - 350, cx + 350, cy + 350], 125, 137, outline=(160, 32, 26), width=5)
    for i in range(4):
        r = 336 - i * 62
        a = math.radians(131 + (i % 2) * 2 - 1)
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        d.ellipse([x - 9, y - 9, x + 9, y + 9], outline=(160, 32, 26), width=4)
        d.text((x - 92, y - 24), f"{14 - i * 3} NOV", font=PEN(22), fill=(160, 32, 26))
    d.text((880, 70), "SECTOR CHART", font=SANS(34), fill=(44, 44, 42))
    d.text((880, 124), "STATION ECHO  POLAR 1:4M", font=MONO(16), fill=(60, 60, 58))
    for i in range(12):
        d.rectangle([880, 170 + i * 40, 1140, 206 + i * 40], outline=(110, 110, 104), width=1)
        d.text((890, 178 + i * 40), f"S-{i + 1:02d}  {rnd.choice(['QUIET', 'QUIET', 'TRAFFIC', 'JAMMED', 'NOISE'])}", font=MONO(18), fill=(54, 54, 52))
    d.text((880, 676), "it is getting closer", font=PEN(32), fill=(160, 32, 26))
    im.save(f"{out}/sectors.png")

    # Chalkboard, wiped and written over.
    rnd = random.Random(3)
    im = Image.new("RGB", (1100, 700), (34, 46, 41))
    dust = Image.new("L", (110, 70))
    dust.putdata([rnd.randrange(0, 90) for _ in range(7700)])
    im.paste((84, 98, 92), (0, 0), dust.filter(ImageFilter.GaussianBlur(4)).resize((1100, 700), Image.BICUBIC).point(lambda v: max(0, (v - 38) * 5)))
    layer = Image.new("L", (1100, 700), 0)
    d = ImageDraw.Draw(layer)
    for i, line in enumerate(["NIGHT WATCH  17/11", "1420.405  STRONG  BRG 221", "REPEATS EVERY 11 MIN", "NOT IN ANY TABLE", "DO NOT ANSWER IT"]):
        d.text((60, 46 + i * 84), line, font=CHALK(50 if i else 58), fill=205 if i < 4 else 245)
    d.line([60, 124, 640, 120], fill=190, width=5)
    d.line([56, 446, 560, 442], fill=240, width=7)
    pts = [(700 + i * 4, 560 + 60 * math.sin(i / 5) * math.exp(-((i - 45) / 26) ** 2)) for i in range(90)]
    d.line(pts, fill=200, width=4)
    d.line([700, 640, 1060, 640], fill=150, width=3)
    for i in range(9):
        d.text((70 + i * 68, 560), rnd.choice(["11", "22", "33", "44", "IIII", "?"]), font=CHALK(40), fill=130)
    speck = Image.new("L", (1100, 700))
    speck.putdata([rnd.randrange(90, 256) for _ in range(770000)])
    from PIL import ImageChops

    im.paste((226, 228, 220), (0, 0), ImageChops.multiply(layer, speck))
    im.filter(ImageFilter.GaussianBlur(0.7)).save(f"{out}/chalk.png")

    # Box-file and binder spines, several rows to cut from.
    rnd = random.Random(14)
    im = Image.new("RGB", (1600, 1200), (20, 19, 18))
    d = ImageDraw.Draw(im)
    tones = [(62, 66, 62), (88, 74, 52), (46, 58, 72), (102, 90, 66), (70, 40, 34), (54, 70, 56), (36, 36, 38), (120, 108, 84)]
    for row in range(4):
        x = 0
        while x < 1600:
            w = rnd.choice((44, 58, 58, 70, 86))
            tall = rnd.randrange(0, 34)
            c = tuple(int(v * rnd.uniform(0.75, 1.2)) for v in rnd.choice(tones))
            y0, y1 = row * 300 + 10 + tall, row * 300 + 298
            d.rectangle([x + 1, y0, x + w - 2, y1], fill=c)
            d.line([x + 3, y0, x + 3, y1], fill=tuple(min(255, int(v * 1.35)) for v in c), width=2)
            d.line([x + w - 4, y0, x + w - 4, y1], fill=tuple(int(v * 0.55) for v in c), width=3)
            if rnd.random() < 0.82:
                lab = (206, 196, 166)
                d.rectangle([x + 8, y0 + 40, x + w - 9, y0 + 130], fill=lab)
                text = Image.new("L", (90, w - 18), 0)
                ImageDraw.Draw(text).text((4, 2), rnd.choice(["LOG", "RX", "TX", "MET", "ACC", "SIG", "INV"]) + f" {rnd.randrange(61, 88)}", font=SANS(18), fill=255)
                im.paste((50, 46, 42), (x + 9, y0 + 41), text.rotate(90, expand=True))
            d.ellipse([x + w // 2 - 9, y1 - 62, x + w // 2 + 9, y1 - 44], fill=(16, 15, 14), outline=(150, 146, 132))
            x += w
    grime = Image.new("L", (100, 75))
    grime.putdata([rnd.randrange(0, 120) for _ in range(7500)])
    im.paste((30, 25, 20), (0, 0), grime.filter(ImageFilter.GaussianBlur(3)).resize((1600, 1200), Image.BICUBIC).point(lambda v: max(0, (v - 50) * 3)))
    im.save(f"{out}/spines.png")

    # Station status board: engraved plastic, coloured windows.
    im = Image.new("RGB", (1200, 560), (38, 52, 47))
    d = ImageDraw.Draw(im)
    d.text((600, 40), "STATION ECHO   -   PLANT AND CIRCUITS", font=SANS(30), fill=(206, 204, 188), anchor="mm")
    line = (150, 156, 146)
    d.line([80, 300, 1120, 300], fill=line, width=8)
    for i, name in enumerate(("GEN 1", "GEN 2", "CONTROL", "ARCHIVE", "AERIALS", "QUARTERS", "TUNNEL")):
        x = 120 + i * 160
        up = i % 2 == 0
        y = 170 if up else 430
        d.line([x, 300, x, y], fill=line, width=6)
        d.rectangle([x - 58, y - 38, x + 58, y + 38], fill=(24, 32, 30), outline=line, width=4)
        d.text((x, y - 14), name, font=SANS(19), fill=(206, 204, 188), anchor="mm")
        for k, c in enumerate(((96, 34, 26), (40, 74, 44))):
            d.ellipse([x - 24 + k * 30, y + 6, x - 6 + k * 30, y + 24], fill=c, outline=(12, 12, 12), width=2)
        d.ellipse([x - 7, 293, x + 7, 307], fill=(196, 60, 40))
    im.filter(ImageFilter.GaussianBlur(0.6)).save(f"{out}/status.png")

    typed("rota", "WATCH ROTA  WK 46", ["MON  HALVORSEN / MARSH", "TUE  PETRIC / ROWE", "WED  LINDQVIST / OKAFOR", "THU  HALVORSEN / TANAKA", "FRI  MARSH / -------", "SAT  ------- / ROWE", "SUN  ------- / -------", "", "Two persons at all times.", "Nobody listens alone."], 22)
    typed("order", "STANDING ORDER 9", ["1. All bearings to be logged.", "2. Carrier 1420 MHz is NOT", "   to be acknowledged.", "3. Lamps to stay lit in the", "   corridor after 22:00.", "4. If the lamps fail, stay", "   where you are and keep", "   quiet. Do not run.", "", "       E. MARSH, SUPERVISOR"], 23, (222, 214, 196))
    typed("menu", "GALLEY  THIS WEEK", ["MON  TINNED STEW", "TUE  TINNED STEW", "WED  FISH (TINNED)", "THU  STEW", "FRI  WHATEVER IS LEFT", "", "Wash your own cup.", "This means you, Rowe."], 24, (226, 220, 206))
    typed("start", "START PROCEDURE", ["1  OPEN FUEL VALVE", "2  CONNECT BATTERY", "3  RELEASE EMERGENCY STOP", "4  SELECTOR TO MANUAL", "5  HOLD STARTER 4 SEC", "6  WAIT FOR STEADY SPEED", "7  CLOSE MAIN BREAKER", "", ""], 25, (216, 212, 160), pen=[(56, 420, "Loud! Everything out there", (150, 34, 28)), (56, 462, "will hear it.  P.", (150, 34, 28))])
    im, d = aged(620, 877, (224, 214, 188), 26)
    for i, line in enumerate(["Dear Ingrid,", "", "The plane did not come again.", "Marsh says weather. The sky", "was clear all day.", "", "At night the set plays back", "what we said the day before.", "Last night it played what", "we have not said yet.", "", "Save me some of the"]):
        d.text((48, 60 + i * 52 + (i % 3) * 2), line, font=LETTER(27), fill=(34, 38, 74))
    im.save(f"{out}/letter.png")

    im, d = aged(700, 980, (196, 186, 158), 27)
    d.rectangle([40, 40, 660, 700], fill=(48, 74, 92))
    d.polygon([(40, 700), (220, 380), (330, 520), (470, 250), (660, 600), (660, 700)], fill=(206, 210, 204))
    d.polygon([(470, 250), (520, 370), (450, 420), (410, 372)], fill=(150, 166, 176))
    d.ellipse([500, 90, 590, 180], fill=(226, 214, 170))
    d.text((350, 780), "SVALBARD", font=SANS(70), fill=(48, 50, 52), anchor="mm")
    d.text((350, 860), "WHERE THE NIGHT IS LONG", font=SANS(26), fill=(48, 50, 52), anchor="mm")
    im.save(f"{out}/travel.png")

    im, d = aged(620, 820, (214, 204, 172), 28)
    d.rectangle([0, 0, 620, 150], fill=(150, 112, 20))
    d.text((310, 76), "HEARING", font=SANS(82), fill=(30, 26, 20), anchor="mm")
    d.ellipse([170, 220, 450, 540], outline=(40, 36, 32), width=22)
    d.rectangle([140, 330, 200, 460], fill=(40, 36, 32))
    d.rectangle([420, 330, 480, 460], fill=(40, 36, 32))
    d.arc([150, 190, 470, 520], 180, 360, fill=(40, 36, 32), width=26)
    d.text((310, 640), "WEAR EAR DEFENDERS", font=SANS(40), fill=(40, 36, 32), anchor="mm")
    d.text((310, 700), "IN THE GENERATOR HALL", font=SANS(34), fill=(40, 36, 32), anchor="mm")
    im.save(f"{out}/ears.png")

    # A woven rug: stepped diamonds, faded where people walk.
    w, h = 960, 760
    yarn = [(96, 34, 28), (34, 40, 50), (166, 138, 92), (120, 62, 38), (52, 62, 48)]
    rug = np.zeros((h // 4, w // 4, 3), np.float32)
    gy, gx = np.mgrid[0 : h // 4, 0 : w // 4]
    side = np.minimum(np.minimum(gx, w // 4 - 1 - gx), np.minimum(gy, h // 4 - 1 - gy))
    rug[:] = yarn[0]
    cx, cy = np.abs((gx - w / 8) // 3 * 3), np.abs((gy - h / 8) // 3 * 3)
    for k in (-1, 0, 1):
        d = np.abs((gx - w / 8 - k * 62) // 3 * 3) + cy * 1.15
        for limit, c in ((44, 1), (36, 2), (30, 3), (20, 1), (13, 2), (6, 0)):
            rug[d < limit] = yarn[c]
    small = (np.abs(gx // 3 % 12 - 5.5) + np.abs(gy // 3 % 12 - 5.5) < 2.6) & (np.abs(rug - np.array(yarn[0])).sum(-1) < 1)
    rug[small] = yarn[2]
    for lo, hi, c in ((0, 3, 1), (3, 5, 2), (5, 19, 1), (19, 21, 2), (21, 23, 3)):
        rug[(side >= lo) & (side < hi)] = yarn[c]
    zig = (side >= 6) & (side < 18) & (np.abs((gx + gy) // 2 % 12 - 6) + np.abs(side - 12) < 6)
    rug[zig] = yarn[3]
    noise = np.random.default_rng(8)
    rug = np.asarray(Image.fromarray(rug.astype(np.uint8)).resize((w, h), Image.NEAREST)).astype(np.float32)
    rug *= (0.80 + 0.2 * (np.arange(h) % 4 / 3))[:, None, None] * (0.93 + 0.07 * (np.arange(w) % 3 / 2))[None, :, None]
    rug *= noise.normal(1, 0.07, (h, w, 1)) * noise.normal(1, 0.05, (h, 1, 1))
    worn = np.asarray(Image.fromarray((noise.random((9, 11)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32)[..., None] / 255
    rug = rug * (1 - 0.35 * worn) + np.array((104, 92, 74)) * 0.35 * worn
    Image.fromarray(np.clip(rug, 0, 255).astype(np.uint8)).resize((760, 602), Image.LANCZOS).save(f"{out}/rug.png")

    # A wall clock's face. They all stopped together: the control room's other
    # two were set to London and Moscow, so only their hours differ.
    for name, hours, words in (("clock", 0, "STATION TIME"), ("clock_gmt", -1, "G.M.T."), ("clock_msk", 2, "MOSCOW")):
        im, d = aged(512, 512, (214, 210, 196), 29)
        for k in range(60):
            a, long = k * math.pi / 30, k % 5 == 0
            d.line([256 + 236 * math.sin(a), 256 - 236 * math.cos(a), 256 + (212 if long else 224) * math.sin(a), 256 - (212 if long else 224) * math.cos(a)], fill=(30, 30, 30), width=8 if long else 3)
        for k in range(1, 13):
            a = k * math.pi / 6
            d.text((256 + 176 * math.sin(a), 256 - 176 * math.cos(a)), str(k), font=SANS(50), fill=(30, 30, 30), anchor="mm")
        d.text((256, 350), words, font=SANS(24), fill=(60, 60, 58), anchor="mm")
        for turn, long, wide in ((3 + hours + 33 / 60, 118, 15), (33 / 5, 188, 10)):
            a = turn * math.pi / 6
            d.line([256 - 34 * math.sin(a), 256 + 34 * math.cos(a), 256 + long * math.sin(a), 256 - long * math.cos(a)], fill=(24, 24, 24), width=wide)
        d.ellipse([244, 244, 268, 268], fill=(24, 24, 24))
        im.save(f"{out}/{name}.png")

    # Tape labels and radio dials for equipment faces.
    im = Image.new("RGB", (512, 512), (52, 58, 54))
    d = ImageDraw.Draw(im)
    for i in range(4):
        for j in range(4):
            x, y = 64 + i * 128, 64 + j * 128
            d.ellipse([x - 44, y - 44, x + 44, y + 44], fill=(196, 190, 168), outline=(16, 16, 16), width=6)
            for k in range(11):
                a = math.radians(150 + k * 24)
                d.line([x + 30 * math.cos(a), y + 30 * math.sin(a), x + 38 * math.cos(a), y + 38 * math.sin(a)], fill=(20, 20, 20), width=2)
            a = math.radians(150)
            d.line([x, y, x + 32 * math.cos(a), y + 32 * math.sin(a)], fill=(150, 26, 20), width=3)
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(20, 20, 20))
    im.save(f"{out}/dials.png")
