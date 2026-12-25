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
