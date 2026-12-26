"""Power equipment. Fronts face +Z; origins match the game's pick volumes."""
from kit import *

LAMP = lambda n, c, e=2.5: plain(n, c, emit=e, rough=0.25)


def plate(a, lines, size, pos, bg="#1e2124", fg="#dcd8c8", **kw):
    w, h = size
    a.decal(label(lines, (512, max(64, int(512 * h / w))), bg=bg, fg=fg, border=False), size, pos, wear=0.35, **kw)


def dial(a, title, unit, lo, hi, r, pos, value, node):
    """Bezelled gauge with its own needle node (rotates about Z)."""
    x, y, z = pos
    a.lathe([(r * 1.16, 0), (r * 1.18, 0.018), (r * 1.08, 0.028), (r * 1.0, 0.024), (r * 1.0, 0.006)], (x, y, z), "bakelite", 40, "z")
    a.decal(gauge(title, unit, lo, hi), (r * 2.02, r * 2.02), (x, y, z + 0.007), bake=False, round=True, name=f"dial_{node}")
    a.cyl(r * 0.99, 0.002, (x, y, z + 0.0225), plain("glass", (0.8, 0.85, 0.85), alpha=0.08, rough=0.03), "z", sides=36, bevel=0)
    prev = a.node
    a.at(node, (x, y, z + 0.012))
    needle = plain("needle", (0.35, 0.02, 0.01), rough=0.5)
    # Zero reading points to the lower left (225 degrees).
    ang = math.radians(225)
    a.box((r * 0.98, r * 0.045, 0.0015), (x + math.cos(ang) * r * 0.32, y + math.sin(ang) * r * 0.32, z + 0.012), needle, rot=(0, 0, ang), bevel=0)
    a.cyl(r * 0.09, 0.006, (x, y, z + 0.013), needle, "z", sides=16, bevel=0)
    a.at(prev)


def enclosure(a, w, h, d, m, *, foot=0.0):
    """Wall box with folded door, hinges and quarter-turn locks. Centre origin."""
    a.box((w, h, d * 0.8), (0, 0, -d * 0.1), m, bevel=0.006)
    a.box((w - 0.03, h - 0.03, d * 0.2), (0, 0, d * 0.4), m, bevel=0.005, seg=3)
    for y in (-h * 0.36, h * 0.36):
        a.cyl(0.007, 0.05, (w / 2 - 0.012, y, d / 2 - 0.012), "bare_steel")
        a.cyl(0.009, 0.008, (-w / 2 + 0.032, y, d / 2 + 0.003), "chrome", "z")
        a.box((0.012, 0.003, 0.004), (-w / 2 + 0.032, y, d / 2 + 0.007), "rubber", bevel=0)


def conduits(a, xs, y0, y1, z, r=0.016):
    for x in xs:
        a.cyl(r, y1 - y0, (x, (y0 + y1) / 2, z), "galvanised", sides=16)
        a.cyl(r * 1.5, 0.03, (x, y0 + 0.012, z), "galvanised", sides=6)
        a.box((r * 4, 0.022, 0.006), (x, (y0 + y1) / 2, z - r * 0.6), "galvanised", bevel=0.001)


def switchboard():
    """Distribution panel, 0.9 x 1.2 x 0.15: knife switch, six breakers, meters."""
    a = Asset("switchboard")
    a.box((0.92, 1.22, 0.10), (0, 0, -0.035), "paint_green", bevel=0.008)
    a.box((0.90, 0.04, 0.17), (0, 0.61, 0.0), "paint_green", bevel=0.008)
    a.box((0.80, 1.06, 0.012), (0, -0.01, 0.02), "bakelite", bevel=0.004)
    a.corner_bolts(0.80, 1.06, 0.028, 0, -0.01, 0.022, 0.009, "brass")
    # Open cabinet door folded back against the wall.
    a.box((0.40, 1.16, 0.022), (0.64, 0, 0.07), "paint_green", rot=(0, 0.42, 0), bevel=0.006)
    a.box((0.32, 1.06, 0.012), (0.645, 0, 0.086), "paint_green", rot=(0, 0.42, 0), bevel=0.008)
    a.decal(label(["MAIN DISTRIBUTION", "415V 3-PHASE"], (512, 192), bg="#c9a21f", fg="#141414", sizes=[0.62, 0.62]), (0.24, 0.09), (0.652, 0.30, 0.097), (0, 0.42, 0), wear=0.5)
    # Meters.
    for i, (t, u, hi) in enumerate((("LINE", "VOLTS", 500), ("LOAD", "AMPS", 200), ("FREQ", "HERTZ", 60))):
        dial(a, t, u, 0, hi, 0.075, (-0.255 + i * 0.205, 0.405, 0.026), 0, f"needle_{i}")
    # Three-pole knife switch: fixed jaws, copper blades on a moving yoke.
    X = (-0.30, -0.225, -0.15)
    for x in X:
        a.box((0.045, 0.40, 0.014), (x, -0.02, 0.032), "ceramic", bevel=0.004)
        for y in (0.13, -0.17):
            a.box((0.03, 0.05, 0.02), (x, y, 0.045), "copper", bevel=0.003)
            for s in (-1, 1):
                a.box((0.004, 0.045, 0.04), (x + s * 0.009, y, 0.068), "copper", bevel=0.001)
            a.bolts([(x, y - 0.034, 0.042)], 0.007, "brass")
        a.tube([(x, 0.16, 0.05), (x, 0.24, 0.055), (x, 0.29, 0.03)], 0.007, "rubber")
        a.tube([(x, -0.20, 0.05), (x, -0.30, 0.055), (x - 0.02, -0.53, 0.035)], 0.007, "rubber")
    a.at("lever", (-0.225, -0.17, 0.068))
    for x in X:
        a.box((0.006, 0.32, 0.028), (x, -0.02, 0.068), "copper", bevel=0.002)
    a.box((0.20, 0.028, 0.022), (-0.225, 0.155, 0.078), "bakelite", bevel=0.006)
    a.cyl(0.008, 0.10, (-0.225, 0.165, 0.12), "bare_steel", "z")
    a.lathe([(0.0, 0), (0.014, 0), (0.017, 0.03), (0.021, 0.07), (0.018, 0.10), (0.0, 0.108)], (-0.225, 0.165, 0.155), "paint_red", 24, "z")
    a.at("body")
    # Breakers with toggle nodes and jewelled lamps.
    names = ("CONTROL", "SECURITY", "GEN AUX", "TUNNEL", "QUARTERS", "ROOFTOP")
    for i, n in enumerate(names):
        y = 0.235 - i * 0.118
        a.box((0.17, 0.088, 0.05), (0.055, y, 0.05), "bakelite", bevel=0.005)
        a.box((0.075, 0.045, 0.012), (0.055, y, 0.075), "steel_dark", bevel=0.003)
        plate(a, [n], (0.13, 0.034), (0.235, y, 0.0275), bg="#d3cdb9", fg="#17171a")
        a.lathe([(0.017, 0), (0.017, 0.012), (0.012, 0.016), (0.012, 0.006)], (0.345, y, 0.026), "chrome", 24, "z")
        a.at(f"breaker_{i}", (0.055, y, 0.07))
        a.box((0.022, 0.026, 0.05), (0.055, y, 0.095), "ceramic", rot=(-0.35, 0, 0), bevel=0.005)
        a.at(f"lamp_{i}", (0.345, y, 0.034))
        a.lathe([(0.0125, 0.0), (0.011, 0.008), (0.006, 0.013), (0, 0.015)], (0.345, y, 0.032), LAMP(f"lamp_{i}", (0.1, 0.8, 0.2)), 16, "z")
        a.at("body")
    conduits(a, (-0.32, -0.24, -0.02, 0.10, 0.22, 0.32), 0.62, 1.38, -0.04, 0.018)
    a.decal(hazard((512, 40), 40), (0.88, 0.05), (0, -0.575, 0.0165), wear=0.8)
    a.decal(label(["DANGER", "LIVE PARTS"], (384, 256), bg="#d9b21c", fg="#111111"), (0.15, 0.10), (-0.225, -0.46, 0.0275), wear=0.5)
    a.finish(1024)


def status_panel():
    """Generator status, 0.8 x 0.6 x 0.12."""
    a = Asset("gen_status")
    enclosure(a, 0.8, 0.6, 0.12, "paint_cream")
    a.box((0.70, 0.50, 0.008), (0, 0, 0.062), "steel_dark", bevel=0.003)
    a.corner_bolts(0.70, 0.50, 0.068, inset=0.02, r=0.007)
    for i, (t, u, hi) in enumerate((("OIL PRESS", "BAR", 10), ("COOLANT", "DEG C", 120), ("SPEED", "RPM x100", 20))):
        dial(a, t, u, 0, hi, 0.085, (-0.22 + i * 0.22, 0.10, 0.066), 0, f"needle_{i}")
    for i, (n, c) in enumerate((("RUN", (0.1, 0.85, 0.2)), ("CRANK", (0.95, 0.55, 0.08)), ("LOW FUEL", (0.95, 0.55, 0.08)), ("E-STOP", (0.95, 0.08, 0.04)), ("FAULT", (0.95, 0.08, 0.04)))):
        x = -0.26 + i * 0.13
        a.lathe([(0.022, 0), (0.022, 0.014), (0.016, 0.018), (0.016, 0.004)], (x, -0.085, 0.066), "chrome", 24, "z")
        plate(a, [n], (0.10, 0.026), (x, -0.135, 0.0675), bg="#d3cdb9", fg="#17171a")
        a.at(f"lamp_{i}", (x, -0.085, 0.075))
        a.lathe([(0.0165, 0.0), (0.014, 0.011), (0.008, 0.018), (0, 0.02)], (x, -0.085, 0.072), LAMP(f"lamp_{i}", c), 16, "z")
        a.at("body")
    plate(a, ["SET 1  ENGINE STATUS"], (0.44, 0.042), (0, -0.205, 0.0675), bg="#7d1b12")
    conduits(a, (-0.2, 0.2), 0.30, 1.9, -0.02)
    a.finish(1024)


def fuel_valve():
    """Hand-wheel gate valve, 0.35 cube."""
    a = Asset("gen_fuel_valve")
    a.cyl(0.042, 1.5, (0, -0.55, -0.02), "paint_yellow", sides=24)
    a.cyl(0.042, 1.6, (0, 0.98, -0.02), "paint_yellow", sides=24)
    # At its foot the pipe turns into the wall.
    a.cyl(0.056, 0.10, (0, -1.24, -0.02), "cast_iron", sides=28, bevel=0.006)
    a.cyl(0.056, 0.10, (0, -1.29, -0.045), "cast_iron", "z", sides=28, bevel=0.012)
    a.cyl(0.042, 0.16, (0, -1.29, -0.13), "paint_yellow", "z", sides=24)
    a.cyl(0.085, 0.014, (0, -1.29, -0.155), "cast_iron", "z", sides=32)
    for y in (-0.115, 0.115):
        for d in (0, 0.024):
            a.cyl(0.082, 0.02, (0, y + (d if y > 0 else -d), -0.02), "cast_iron", sides=32)
        a.bolts([(0.064 * math.cos(k * math.pi / 3), y + (0.045 if y > 0 else -0.045), -0.02 + 0.064 * math.sin(k * math.pi / 3)) for k in range(6)], 0.009, axis="y", h=0.012)
    a.lathe([(0.05, -0.11), (0.062, -0.06), (0.078, 0.0), (0.062, 0.06), (0.05, 0.11)], (0, 0, -0.02), "cast_iron", 32)
    a.lathe([(0.052, 0.0), (0.052, 0.05), (0.068, 0.052), (0.068, 0.066), (0.03, 0.075), (0.024, 0.11), (0.0, 0.11)], (0, 0, 0.03), "cast_iron", 28, "z")
    a.bolts([(0.058 * math.cos(k * math.pi / 3 + 0.5), 0.058 * math.sin(k * math.pi / 3 + 0.5), 0.10) for k in range(6)], 0.008)
    a.at("wheel", (0, 0, 0.165))
    a.cyl(0.009, 0.10, (0, 0, 0.145), "bare_steel", "z")
    a.torus(0.115, 0.0125, (0, 0, 0.165), "paint_red", seg=48, ring=14)
    a.cyl(0.024, 0.03, (0, 0, 0.165), "paint_red", "z")
    for k in range(5):
        t = k * 2 * math.pi / 5
        a.box((0.10, 0.016, 0.012), (0.062 * math.cos(t), 0.062 * math.sin(t), 0.165), "paint_red", rot=(0, 0, t), bevel=0.004)
    a.cyl(0.011, 0.014, (0, 0, 0.187), "brass", "z", sides=6)
    a.at("body")
    a.box((0.19, 0.075, 0.004), (0.0, 0.215, 0.036), "bare_steel", bevel=0.001)
    plate(a, ["FUEL SUPPLY", "OPEN / SHUT"], (0.18, 0.066), (0, 0.215, 0.039), bg="#c99a1c", fg="#141414")
    for y in (-0.75, 0.75):
        a.torus(0.045, 0.008, (0, y, -0.02), "galvanised", axis="y", seg=24)
        a.box((0.03, 0.03, 0.18), (0, y, -0.12), "galvanised")
    a.finish(1024)


def isolator():
    """Battery isolator, 0.4 x 0.5 x 0.2: rotary knife handle."""
    a = Asset("gen_battery")
    enclosure(a, 0.40, 0.50, 0.17, "steel_grey")
    a.box((0.2, 0.2, 0.004), (0, 0.03, 0.087), "paint_yellow", bevel=0.001)
    a.lathe([(0.075, 0), (0.075, 0.014), (0.06, 0.02), (0, 0.02)], (0, 0.03, 0.086), "steel_dark", 36, "z")
    plate(a, ["BATTERY ISOLATOR", "24V DC"], (0.28, 0.062), (0, 0.185, 0.0865))
    plate(a, ["ON"], (0.05, 0.026), (0, 0.112, 0.0895), bg="#2f6b34")
    plate(a, ["OFF"], (0.05, 0.026), (0.112, 0.03, 0.0895), bg="#8c1d12")
    a.at("handle", (0, 0.03, 0.11))
    a.cyl(0.03, 0.03, (0, 0.03, 0.118), "paint_red", "z")
    a.box((0.034, 0.145, 0.024), (0, 0.075, 0.135), "paint_red", bevel=0.010, seg=3)
    a.box((0.006, 0.05, 0.003), (0, 0.11, 0.148), "ceramic", bevel=0)
    a.at("lamp", (0, -0.13, 0.09))
    a.lathe([(0.015, 0.0), (0.013, 0.01), (0.007, 0.016), (0, 0.018)], (0, -0.13, 0.090), LAMP("lamp", (0.1, 0.85, 0.2)), 16, "z")
    a.at("body")
    a.lathe([(0.021, 0), (0.021, 0.012), (0.015, 0.016), (0.015, 0.004)], (0, -0.13, 0.086), "chrome", 24, "z")
    a.tube([(-0.08, -0.25, -0.02), (-0.08, -0.55, -0.02), (-0.02, -0.9, -0.05), (-0.02, -1.58, -0.05)], 0.019, "rubber", bend=0.12)
    a.tube([(0.08, -0.25, -0.02), (0.08, -0.55, -0.02), (0.03, -0.9, -0.05), (0.03, -1.58, -0.05)], 0.019, "paint_red", bend=0.12)
    a.finish(1024)


def estop():
    a = Asset("gen_estop")
    a.box((0.26, 0.42, 0.11), (0, 0, -0.03), "paint_yellow", bevel=0.012, seg=3)
    a.decal(hazard((256, 416), 48), (0.235, 0.395), (0, 0, 0.0262), wear=0.6)
    a.box((0.19, 0.34, 0.006), (0, 0, 0.028), "paint_yellow", bevel=0.002)
    plate(a, ["EMERGENCY", "STOP"], (0.17, 0.066), (0, 0.125, 0.0325), bg="#8c1d12")
    plate(a, ["TWIST TO RESET"], (0.15, 0.024), (0, -0.14, 0.0325), bg="#d3cdb9", fg="#17171a")
    a.lathe([(0.058, 0), (0.058, 0.01), (0.044, 0.016), (0.044, 0.004)], (0, -0.01, 0.031), "steel_dark", 36, "z")
    a.at("button", (0, -0.01, 0.045))
    a.cyl(0.024, 0.045, (0, -0.01, 0.055), "bare_steel", "z")
    a.lathe([(0.03, 0), (0.05, 0.004), (0.053, 0.014), (0.048, 0.026), (0.03, 0.034), (0, 0.037)], (0, -0.01, 0.072), "paint_red", 40, "z")
    a.at("body")
    conduits(a, (0,), 0.21, 1.9, -0.03)
    a.finish(1024)


def selector():
    a = Asset("gen_selector")
    enclosure(a, 0.30, 0.44, 0.15, "steel_grey")
    a.lathe([(0.072, 0), (0.072, 0.006), (0, 0.006)], (0, 0.0, 0.075), "bare_steel", 36, "z")
    plate(a, ["MODE SELECT"], (0.21, 0.036), (0, 0.16, 0.0765))
    for t, x, y in (("OFF", -0.085, 0.075), ("MAN", 0, 0.105), ("AUTO", 0.085, 0.075)):
        plate(a, [t], (0.055, 0.024), (x, y, 0.0765), bg="#d3cdb9", fg="#17171a")
    a.at("knob", (0, 0, 0.085))
    a.lathe([(0.045, 0), (0.045, 0.012), (0.038, 0.016), (0, 0.016)], (0, 0, 0.081), "bakelite", 32, "z")
    a.box((0.022, 0.092, 0.03), (0, 0, 0.108), "bakelite", bevel=0.007, seg=3)
    a.box((0.004, 0.03, 0.002), (0, 0.03, 0.1235), "ceramic", bevel=0)
    a.at("body")
    a.cyl(0.013, 0.01, (0, -0.13, 0.078), "chrome", "z")
    a.box((0.003, 0.014, 0.004), (0, -0.13, 0.083), "rubber", bevel=0)
    conduits(a, (0,), 0.22, 1.9, -0.03)
    a.finish(1024)


def starter():
    """Starter push-button with guard ring and charge lamps, 0.35 x 0.6 x 0.25."""
    a = Asset("gen_starter")
    enclosure(a, 0.35, 0.56, 0.18, "paint_blue")
    plate(a, ["ENGINE START", "HOLD 2 SEC"], (0.26, 0.07), (0, 0.205, 0.0915), bg="#c99a1c", fg="#141414")
    a.lathe([(0.08, 0), (0.08, 0.03), (0.07, 0.04), (0.058, 0.04), (0.055, 0.004)], (0, 0.045, 0.09), "bare_steel", 40, "z")
    a.at("button", (0, 0.045, 0.10))
    a.lathe([(0.05, 0), (0.05, 0.026), (0.044, 0.032), (0, 0.034)], (0, 0.045, 0.094), surface("btn_green", srgb("1f6e34"), rough=0.4, wear=0.5, rust=0.05), 40, "z")
    a.at("body")
    for i in range(4):
        x = -0.09 + i * 0.06
        a.lathe([(0.016, 0), (0.016, 0.01), (0.011, 0.013), (0.011, 0.003)], (x, -0.12, 0.09), "chrome", 24, "z")
        a.at(f"lamp_{i}", (x, -0.12, 0.095))
        a.lathe([(0.0115, 0.0), (0.0095, 0.008), (0.005, 0.012), (0, 0.013)], (x, -0.12, 0.094), LAMP(f"lamp_{i}", (0.95, 0.6, 0.1)), 16, "z")
        a.at("body")
    plate(a, ["CRANK"], (0.10, 0.026), (0, -0.165, 0.0915), bg="#d3cdb9", fg="#17171a")
    conduits(a, (-0.07, 0.07), 0.28, 1.9, -0.03)
    a.finish(1024)


def main_breaker():
    """Moulded-case breaker with a big throw lever, 0.4 x 0.5 x 0.25."""
    a = Asset("gen_breaker")
    a.box((0.40, 0.52, 0.10), (0, 0, -0.07), "steel_grey", bevel=0.008)
    a.box((0.30, 0.40, 0.09), (0, -0.02, 0.02), "bakelite", bevel=0.010, seg=3)
    a.box((0.09, 0.22, 0.014), (0, -0.02, 0.067), "steel_dark", bevel=0.005)
    a.box((0.03, 0.18, 0.018), (0, -0.02, 0.069), "rubber", bevel=0.002)
    a.corner_bolts(0.40, 0.52, -0.018, inset=0.025, r=0.010)
    a.corner_bolts(0.30, 0.40, 0.066, 0, -0.02, 0.02, 0.007, "brass")
    plate(a, ["MAIN BREAKER", "400A"], (0.24, 0.056), (0, 0.145, 0.0665), bg="#7d1b12")
    plate(a, ["ON"], (0.05, 0.028), (0.095, 0.055, 0.0665), bg="#2f6b34")
    plate(a, ["OFF"], (0.05, 0.028), (0.095, -0.10, 0.0665), bg="#8c1d12")
    a.at("lever", (0, -0.02, 0.05))
    a.box((0.022, 0.03, 0.12), (0, -0.02, 0.115), "bare_steel", bevel=0.004)
    a.tube([(-0.075, -0.02, 0.18), (0.075, -0.02, 0.18)], 0.016, "paint_red", sides=18)
    a.at("lamp", (-0.095, -0.02, 0.07))
    a.lathe([(0.013, 0.0), (0.011, 0.01), (0.006, 0.015), (0, 0.016)], (-0.095, -0.02, 0.067), LAMP("lamp", (0.1, 0.85, 0.2)), 16, "z")
    a.at("body")
    conduits(a, (-0.12, -0.04, 0.04, 0.12), 0.26, 1.9, -0.07, 0.022)
    a.finish(1024)


def generator():
    """Skid-mounted diesel set, 3 x 2 x 2; floor at y=-1, long axis X."""
    a = Asset("generator")
    F = -1.0
    g, dk = "paint_green", "steel_dark"
    for z in (-0.62, 0.62):  # skid rails
        a.box((2.96, 0.16, 0.10), (0, F + 0.08, z), dk, bevel=0.01)
        a.box((2.96, 0.02, 0.18), (0, F + 0.17, z), dk)
        for x in (-1.2, -0.4, 0.4, 1.2):
            a.cyl(0.055, 0.05, (x, F + 0.205, z * 0.92), "rubber")
    for x in (-1.4, -0.5, 0.5, 1.4):
        a.box((0.10, 0.12, 1.24), (x, F + 0.08, 0), dk)
    a.decal(hazard((1024, 48), 48), (2.9, 0.09), (0, F + 0.085, 0.6705), wear=0.8)
    # Engine block, sump and heads.
    a.box((1.34, 0.26, 0.50), (0.15, F + 0.36, 0), dk, bevel=0.03)
    a.box((1.42, 0.52, 0.58), (0.15, F + 0.74, 0), g, bevel=0.025, seg=3)
    a.box((1.44, 0.03, 0.62), (0.15, F + 0.50, 0), g, bevel=0.006)
    for i in range(6):
        x = -0.43 + i * 0.232
        a.box((0.21, 0.17, 0.44), (x, F + 1.09, 0), "cast_iron", bevel=0.010)
        a.box((0.185, 0.10, 0.30), (x, F + 1.22, 0.03), g, bevel=0.03, seg=4)
        a.bolts([(x + sx * 0.075, F + 1.18, sz) for sx in (-1, 1) for sz in (-0.19, 0.20)], 0.013, axis="y", h=0.02)
        a.bolts([(x, F + 1.277, 0.03)], 0.014, "brass", "y", 0.014)
        a.tube([(x, F + 1.05, 0.21), (x, F + 1.05, 0.33), (x, F + 1.01, 0.36)], 0.036, "cast_iron", sides=14)
        a.tube([(x, F + 1.18, -0.21), (x, F + 1.18, -0.30), (x + 0.03, F + 0.86, -0.36)], 0.0065, "bare_steel", bend=0.05)
        a.cyl(0.028, 0.05, (x, F + 0.66, 0.30), "bare_steel", "z")
    a.tube([(-0.55, F + 1.0, 0.37), (0.80, F + 1.0, 0.37)], 0.058, "cast_iron", sides=18)
    # Turbocharger and exhaust with lagging, up to the ceiling.
    a.lathe([(0.05, -0.05), (0.13, -0.045), (0.15, 0), (0.13, 0.045), (0.05, 0.05)], (0.93, F + 1.05, 0.37), "cast_iron", 32, "x")
    a.lathe([(0.05, -0.05), (0.12, -0.045), (0.14, 0), (0.12, 0.045), (0.05, 0.05)], (1.06, F + 1.05, 0.37), "bare_steel", 32, "x")
    a.tube([(0.93, F + 1.13, 0.37), (0.93, F + 1.6, 0.37), (0.80, F + 1.75, 0.2), (0.80, F + 3.9, 0.2)], 0.062, "cast_iron", sides=18, bend=0.14)
    a.cyl(0.13, 0.62, (0.80, F + 2.35, 0.2), "galvanised", sides=32)
    for y in (F + 2.06, F + 2.64):
        a.torus(0.13, 0.010, (0.80, y, 0.2), "bare_steel", axis="y")
    a.tube([(1.12, F + 1.05, 0.37), (1.30, F + 1.05, 0.37), (1.30, F + 1.32, 0.15), (1.30, F + 1.32, -0.05)], 0.05, "rubber", bend=0.10, sides=16)
    # Air cleaner.
    a.lathe([(0, -0.19), (0.14, -0.19), (0.155, -0.17), (0.155, 0.17), (0.14, 0.19), (0, 0.19)], (1.28, F + 1.34, -0.22), dk, 32, "z")
    a.torus(0.157, 0.008, (1.28, F + 1.34, -0.10), "bare_steel")
    # Radiator with a finned core and fan shroud.
    a.box((0.16, 1.24, 1.16), (1.37, F + 0.80, 0), g, bevel=0.015)
    a.box((0.02, 1.02, 0.96), (1.455, F + 0.80, 0), dk)
    for i in range(34):
        a.box((0.014, 0.009, 0.94), (1.468, F + 0.32 + i * 0.029, 0), "bare_steel", bevel=0)
    a.cyl(0.04, 0.035, (1.37, F + 1.435, 0.2), "brass", sides=8)
    a.torus(0.44, 0.028, (1.24, F + 0.80, 0), dk, axis="x", seg=48)
    for i in range(7):
        a.torus(0.07 + i * 0.055, 0.0035, (1.205, F + 0.80, 0), "bare_steel", axis="x", seg=40, ring=6)
    a.tube([(1.30, F + 1.28, -0.35), (1.10, F + 1.28, -0.35), (0.95, F + 1.16, -0.1)], 0.034, "rubber", bend=0.08)
    a.tube([(1.30, F + 0.35, -0.35), (1.0, F + 0.35, -0.38), (0.75, F + 0.45, -0.28)], 0.034, "rubber", bend=0.08)
    a.at("fan", (1.12, F + 0.80, 0))
    a.cyl(0.07, 0.06, (1.12, F + 0.80, 0), dk, "x")
    for k in range(6):
        t = k * math.pi / 3
        a.box((0.008, 0.15, 0.30), (1.12, F + 0.80 + 0.22 * math.sin(t), 0.22 * math.cos(t)), "paint_yellow", rot=(-t, 0.0, 0.45), bevel=0.002)
    a.at("body")
    # Fan belt.
    a.torus(0.09, 0.012, (0.99, F + 0.80, 0), "rubber", axis="x")
    a.torus(0.11, 0.012, (0.99, F + 0.52, 0.02), "rubber", axis="x")
    # Alternator on the other end.
    a.lathe([(0.05, -0.42), (0.30, -0.42), (0.36, -0.38), (0.37, -0.30), (0.37, 0.24), (0.40, 0.26), (0.40, 0.33), (0.34, 0.36), (0.05, 0.36)], (-1.0, F + 0.72, 0), g, 48, "x")
    for i in range(20):
        t = i * 2 * math.pi / 20
        a.box((0.46, 0.022, 0.02), (-1.03, F + 0.72 + 0.375 * math.sin(t), 0.375 * math.cos(t)), g, rot=(-t, 0, 0), bevel=0.004)
    for i in range(12):
        t = i * 2 * math.pi / 12
        a.box((0.012, 0.13, 0.035), (-1.425, F + 0.72 + 0.20 * math.sin(t), 0.20 * math.cos(t)), "rubber", rot=(-t, 0, 0), bevel=0)
    a.box((0.40, 0.24, 0.40), (-1.02, F + 1.19, 0), dk, bevel=0.012)
    a.decal(label(["DANGER 415V"], (512, 160), bg="#d9b21c", fg="#111111"), (0.28, 0.0875), (-1.02, F + 1.20, 0.203), wear=0.5)
    a.tube([(-1.1, F + 1.31, 0), (-1.1, F + 1.7, 0), (-1.1, F + 1.9, -0.3), (-1.1, F + 3.9, -0.3)], 0.035, "rubber", bend=0.15)
    # Engine-side services: filters, injection pump, dipstick, starter motor.
    for i, x in enumerate((-0.30, -0.10)):
        a.lathe([(0, -0.12), (0.055, -0.12), (0.062, -0.10), (0.062, 0.10), (0.04, 0.12), (0, 0.12)], (x, F + 0.66, 0.38), "paint_orange" if i else "paint_cream", 28)
        a.box((0.10, 0.06, 0.14), (x, F + 0.80, 0.34), "cast_iron", bevel=0.01)
    a.box((0.42, 0.14, 0.13), (0.42, F + 0.70, 0.35), "bare_steel", bevel=0.015)
    a.lathe([(0, -0.18), (0.07, -0.18), (0.075, 0.10), (0.05, 0.13), (0.03, 0.18), (0, 0.18)], (0.15, F + 0.46, 0.36), dk, 28, "x")
    a.tube([(0.70, F + 0.5, 0.30), (0.70, F + 0.95, 0.33)], 0.007, "bare_steel")
    a.torus(0.02, 0.004, (0.70, F + 0.975, 0.33), "paint_yellow")
    a.decal(label(["STATION ECHO", "SET 240 kVA", "1500 RPM  50 Hz"], (512, 320), bg="#8f918c", fg="#121212", sizes=[0.6, 0.6, 0.5]), (0.24, 0.15), (0.35, F + 0.88, 0.2925), wear=0.4)
    a.finish(2048, 80)


def fuel_tank():
    """1.5 x 1.5 x 2.5 with long axis Z; floor at -0.75."""
    a = Asset("fuel_tank")
    a.lathe([(0.0, -1.22), (0.35, -1.21), (0.55, -1.15), (0.62, -1.05), (0.62, 1.05), (0.55, 1.15), (0.35, 1.21), (0, 1.22)], (0, 0.08, 0), "paint_red", 48, "z")
    for z in (-0.7, 0, 0.7):
        a.torus(0.622, 0.010, (0, 0.08, z), "paint_red")
    for z in (-0.75, 0.75):
        a.box((1.2, 0.30, 0.10), (0, -0.60, z), "steel_dark", bevel=0.01)
        a.box((1.3, 0.03, 0.22), (0, -0.735, z), "steel_dark")
    a.cyl(0.11, 0.07, (0, 0.72, 0.45), "cast_iron")
    a.bolts([(0.085 * math.cos(k), 0.76, 0.45 + 0.085 * math.sin(k)) for k in (0, 1.05, 2.1, 3.14, 4.2, 5.2)], 0.010, axis="y", h=0.014)
    a.tube([(0, 0.70, -0.4), (0, 0.95, -0.4), (0.35, 1.1, -0.4), (0.35, 3.2, -0.4)], 0.028, "paint_yellow", bend=0.08)
    a.cyl(0.012, 0.8, (-0.635, 0.1, 0.3), plain("sight", (0.55, 0.32, 0.06), rough=0.1), sides=12)
    a.decal(label(["DIESEL FUEL", "NO NAKED LIGHTS"], (768, 320), bg="#d3cdb9", fg="#8c1d12"), (0.70, 0.29), (-0.63, 0.10, -0.25), (0, -math.pi / 2, 0), wear=0.5)
    a.finish(1024)


def battery_bank():
    """1.5 x 1.2 x 1.0 rack, open side -X."""
    a = Asset("battery_bank")
    for x in (-0.70, 0.70):
        for z in (-0.45, 0.45):
            a.box((0.045, 1.18, 0.045), (x, -0.01, z), "steel_dark")
    for y in (-0.48, 0.10):
        for z in (-0.45, 0.45):
            a.box((1.44, 0.05, 0.035), (0, y, z), "steel_dark")
        a.box((1.42, 0.014, 0.9), (0, y + 0.025, 0), "steel_dark", bevel=0.002)
        for i in range(5):
            for j in range(2):
                x, z = -0.55 + i * 0.275, -0.21 + j * 0.42
                a.box((0.23, 0.31, 0.34), (x, y + 0.19, z), surface("cell", srgb("22262b"), rough=0.45, wear=0.15, rust=0.0, under=(0.1, 0.1, 0.1)), bevel=0.012)
                a.box((0.235, 0.035, 0.345), (x, y + 0.345, z), surface("lid", srgb("7a2018"), rough=0.5, wear=0.2, rust=0.0), bevel=0.006)
                for s, m in ((-1, "copper"), (1, "bare_steel")):
                    a.cyl(0.013, 0.035, (x, y + 0.375, z + s * 0.10), m)
                if i:
                    a.box((0.27, 0.007, 0.03), (x - 0.137, y + 0.388, z + (0.10 if i % 2 else -0.10)), "copper", bevel=0.001)
    a.tube([(-0.55, 0.49, -0.1), (-0.62, 0.62, -0.1), (-0.62, 0.62, -0.45), (-0.62, 2.6, -0.45)], 0.018, "paint_red", bend=0.06)
    a.tube([(0.55, 0.49, -0.1), (0.62, 0.62, -0.1), (0.62, 0.62, -0.45), (0.62, 2.6, -0.45)], 0.018, "rubber", bend=0.06)
    a.finish(1024)


def switchgear():
    """Three-bay floor cabinet, 3 wide x 2 high x 0.4 deep."""
    a = Asset("switchgear")
    for i in range(3):
        x = -1 + i
        a.box((0.99, 1.90, 0.36), (x, 0.04, -0.02), "paint_cream", bevel=0.008)
        a.box((0.93, 1.78, 0.03), (x, 0.06, 0.17), "paint_cream", bevel=0.010, seg=3)
        a.louvres(0.55, 0.22, (x, -0.62, 0.187), "paint_cream", 7)
        a.louvres(0.55, 0.12, (x, 0.80, 0.187), "paint_cream", 4)
        a.box((0.035, 0.16, 0.018), (x - 0.38, 0.05, 0.192), "chrome", bevel=0.005)
        a.box((0.022, 0.10, 0.02), (x - 0.38, 0.06, 0.208), "chrome", bevel=0.006)
        for y in (-0.6, 0.0, 0.7):
            a.cyl(0.010, 0.09, (x + 0.468, y, 0.178), "bare_steel")
        plate(a, [("INCOMER", "BUS TIE", "FEEDERS")[i]], (0.30, 0.055), (x, 0.655, 0.1865))
        for k in range(2):
            dial(a, ("VOLTS", "AMPS")[k], ("V", "A")[k], 0, (500, 400)[k], 0.07, (x - 0.13 + k * 0.26, 0.48, 0.186), 0, f"needle_{i}{k}")
        a.decal(label(["⚡", "DANGER"], (256, 256), bg="#d9b21c", fg="#111111", sizes=[0.9, 0.55]), (0.13, 0.13), (x + 0.15, -0.12, 0.187), wear=0.5)
    a.box((3.0, 0.08, 0.40), (0, -0.96, 0), "steel_dark", bevel=0.004)
    for x in (-1.1, -0.8, 0.1, 0.9, 1.15):
        a.cyl(0.03, 2.2, (x, 2.05, -0.05), "galvanised", sides=16)
    a.finish(1024)


ASSETS = dict(switchboard=switchboard, gen_status=status_panel, gen_fuel_valve=fuel_valve, gen_battery=isolator, gen_estop=estop, gen_selector=selector, gen_starter=starter, gen_breaker=main_breaker, generator=generator, fuel_tank=fuel_tank, battery_bank=battery_bank, switchgear=switchgear)
