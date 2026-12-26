"""sound.py PACK: builds public/audio and src/systems/audio/recordings.json.

PACK is the `public/sounds` folder of the npm package game-sound-effects
0.2.6, a collection of CC0 recordings; docs/production/third-party-assets.md
lists who made them. Every clip becomes one file holding all its takes.
"""
import json
import os
import subprocess
import sys

import numpy as np

pack = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
RATE = 44100
GAP = 0.12  # players add a little silence when decoding; keep takes apart


def load(name, start=0.0, end=None, low=None):
    chain = [f"atrim={start}" + (f":{end}" if end else "")]
    if low:
        chain.append(f"lowpass=f={low}")
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", f"{pack}/{name}.mp3", "-af", ",".join(chain), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    x = np.frombuffer(raw, np.float32).copy()
    n = min(len(x) // 4, int(0.02 * RATE))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def takes(pattern, numbers, **kw):
    return [load(pattern.format(i), **kw) for i in numbers]


def mix(a, b, gain):
    n = max(len(a), len(b))
    return np.pad(a, (0, n - len(a))) + gain * np.pad(b, (0, n - len(b)))


def looped(x, blend=1.5):
    """Folds the end over the start, so that it repeats without a seam."""
    f = int(blend * RATE)
    t = np.linspace(0, np.pi / 2, f)
    return np.concatenate([x[-f:] * np.cos(t) + x[:f] * np.sin(t), x[f:-f]])


I = "impact-sounds/"
R = "rpg-audio/"
O = "opengameart/"
steps = {k: takes(I + f"footstep_{k}_00{{}}", range(5)) for k in ("concrete", "snow", "wood")}
grate = takes(I + "impactMetal_light_00{}", range(5))
CLIPS = {
    "footstep_concrete": steps["concrete"],
    "footstep_snow": steps["snow"],
    "footstep_wood": steps["wood"],
    "footstep_metal": [mix(a, b, 0.4) for a, b in zip(steps["concrete"], grate)],
    "landing_thud": takes(I + "impactSoft_heavy_00{}", range(3)),
    "door_open": takes(R + "doorOpen_{}", (1, 2)),
    "door_creak": takes(R + "creak{}", (1, 2, 3)),
    "door_shut": takes(R + "doorClose_{}", (1, 2, 3, 4)),
    "gate_open": [load("freesound/gate-1", 0.35, 2.4)],
    "gate_shut": [load("freesound/gate-1", 4.2)],
    "door_unlock": takes(O + "unlock-{}", (1, 2)),
    "drawer_open": takes(R + "{}", ("metalLatch", "metalClick")),
    "drawer_shut": takes(I + "impactTin_medium_00{}", range(3)),
    "torch_click": [load(O + "lever-2")],
    "key_pickup": [load(O + "chain-1", 0.25, 0.8)],
    "paper": takes(O + "page_turn-{}", (1, 2, 3)),
}
LOOPS = {
    "ambience_wind": looped(load(O + "wind-4", 0.2, 14.6)),
    "ambience_facility_hum": looped(load("freesound/fridge-1", 0.2, 9)),
    "generator_rumble": looped(load("freesound/generator-2", 0.2, 11)),
}

out = f"{root}/public/audio"
os.makedirs(out, exist_ok=True)
table = {}


def write(name, x):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "80k", f"{out}/{name}.mp3"],
        input=x.astype(np.float32).tobytes(), check=True,
    )


for name, list_ in CLIPS.items():
    peak = max(np.abs(x).max() for x in list_)
    at, parts, sprites = 0.0, [], []
    for x in list_:
        sprites.append([round(at * 1000), round((len(x) / RATE + GAP * 0.7) * 1000)])
        parts += [x * 0.7 / peak, np.zeros(int(GAP * RATE), np.float32)]
        at += len(x) / RATE + GAP
    write(name, np.concatenate(parts))
    table[name] = {"takes": sprites}
for name, x in LOOPS.items():
    x = x * 0.11 / np.sqrt((x**2).mean())
    x = np.tanh(x)
    pad = int(0.3 * RATE)
    write(name, np.concatenate([x[-pad:], x, x[:pad]]))
    table[name] = {"takes": [[300, round(len(x) / RATE * 1000)]], "loop": True}
with open(f"{root}/src/systems/audio/recordings.json", "w") as f:
    json.dump(table, f, indent=2)
    f.write("\n")
print(sum(os.path.getsize(f"{out}/{f}") for f in os.listdir(out)) // 1024, "KB")
