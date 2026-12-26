# Station art

The level is still built from simple boxes by `builders/*`. Those boxes are
the colliders and interaction targets, and gameplay depends on their exact
size. `src/scenes/facility-greybox/art` then hides them (visibility 0, still
solid and pickable) and draws the station over them.

| Module                                  | Role                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `FacilityArt`                           | Runs the steps below and links moving parts to game state                                         |
| `ArtLibrary`                            | Loads `public/art/models`, places instanced copies                                                |
| `StructureSkin` + `Surfaces`            | Cuts wall, floor and ceiling faces into tiles and gives each the finish of the room it looks into |
| `zones` + `StationLights`               | One set of lamps per room, dimmed until its circuit is powered                                    |
| `Terrain`, `Fences`, `Windows`, `Signs` | Generated outdoors and wall details                                                               |
| `Sky`, `Snowfall`, `PostProcessing`     | Atmosphere and camera look                                                                        |
| `FinishedRoom` + `BakedLight`           | Rooms modelled whole in Blender, with their light baked in                                        |
| `placements`                            | Which prop stands where                                                                           |
| `liveControls`                          | Levers, wheels, gauges, lamps and buttons                                                         |

## Rules

- Never resize or move a block-out box to suit its model; fit the model.
- A new prop needs a line in `placements.ts` and a model in `public/art/models`.
- Models face +Z, are in metres, and split moving parts into named nodes whose
  origin is the pivot.
- If the models cannot be downloaded the game runs with the plain boxes.

## Making assets

`art/station` holds the Blender scripts for the original models:

```sh
pip install bpy pillow numpy
export ART_OUT=build/art
sh art/station/run.sh python3 power:generator yard:bunk   # model and bake
node art/pack.mjs build/art/glb public/art/models         # compress
node art/lite.mjs public/art                              # light copy for phones and low quality
```

`art/fetch.py`, `art/library.py` and `art/surfaces.py` download and trim the
CC0 scans listed in `docs/production/third-party-assets.md`.

## Finished rooms

Rooms listed in `FINISHED_ROOMS` (so far the gate booth) are not dressed from
separate props. `art/rooms/booth.py` builds the shell and furniture in Blender,
packs every prop into one texture and bakes two light maps: `battery` (lamps
that are always on, and moonlight) and `mains` (the ceiling tubes). The game
adds the second as the room's circuit comes up, so nothing is lit twice and the
only real light in the room is the flashlight.

```sh
python3 art/rooms/booth.py MODELS OUT look    # quick renders to judge the room
python3 art/rooms/booth.py MODELS OUT final   # bake, about 40 minutes on 4 cores
node art/rooms/pack.mjs OUT public/art booth  # compress, with a light copy
```

- The boxes in `builders/*` still decide where the player can walk, so the
  model must match them.
- Drawers are separate pieces, baked pulled out so their insides are lit.
  `FinishedRoom.drawers()` makes them things the player can slide.
- Keep the scene's quantization grid shared in `pack.mjs`; a grid per piece
  opens hairline gaps between walls and trim.
