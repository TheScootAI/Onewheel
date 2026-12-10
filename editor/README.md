# Trail Float editor (prototype)

Desktop (mouse and keyboard) trail section editor for Trail Float. Strictly additive prototype: deleting `editor/`, `tests/editor-*`, and `docs/features/editor.md` leaves the game byte for byte unchanged.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173/editor/ in a desktop browser.

## Run tests

```bash
node tools/testsum.mjs editor
```

## Controls & keys

- **Test ride & custom start**: click **Test ride** to save your draft to `localStorage['tf-editor-draft']` and launch `/?section=draft` in a new tab. Type a `start z`, click **Set start**, or click **Ride from here (-25m)** in the inspector to spawn 25 m before your selected item (`/?section=draft&z=<startZ>`).
- **Select mode (`Esc` / `V`, default)**: click markers or their floating labels to select and drag without accidentally placing new items; press **`Esc`** (or click an active placement button again) to return to Select mode.
- **Pump track circuits**: each pump track's loop beside the trail is drawn from the game's own record (purple centre line and spur, orange berm walls in the turns, white ticks at the roller crests, a "Pump circuit 86 m" label), with the ground widened to show it whole. **Click the loop** (or **Pump circuit (86 m lap)** in the Real trail list) to edit it: the change goes to EVERY pump circuit along the whole trail, in test rides and in the saved file (the section's `world`). The inspector has sliders for the turn radius, the second turn's taper (an egg), the straights, the rollers and their height and the walls, with a live preview, and says at how many of the 7 pump tracks the new loop fits (one that does not keeps the world's own). Drag the white handles on the loop: the end of a turn for longer straights, the side for a wider loop. **Reset to the world's own** removes the edit; Ctrl+Z undoes. `F` frames the loop.
- **Grand hills**: click **Grand hill (52 m drop, 26% face)** in the Real trail list to reshape that hill (only that one; the edit goes in the section's `world`). Sliders for the face grade and length, the plunge at the top and how long it holds, and the three radii, each named as in `land.js`; the 3D view and the profile follow live (the world's own line dashed). The verdict says if it is too steep, steps, or runs into the next place. **Ride this hill** test rides it from 80 m before the crest; **Copy values for Claude** copies the changed numbers in `land.js` names, old and new, to paste to Claude. **Reset to the world's own** removes the edit.
- **Water & blockers**: lakes, great lakes, rivers, streams, and fords render directly from `waterAt()`. Click **Blockers** to toggle shading of `sectionBlockers(zone.a, zone.b)` (red = tread blocker, orange = sculpt blocker, amber = curve-only blocker). The kind marked with `°` and a dashed border (`sign`) is not built in the game yet and is dropped on Test ride.
- **Placing is checked against the game**: with a tool picked, the trail shows a green / red band (green: the game lays it here), the cursor ring turns green or red, and the status bar says why not. A refused click places nothing and says where it would go; a drag that ends on a bad spot snaps to the nearest green within 25 m or goes back. Things must stay 15 m inside each end of the zone.
- **Test ride is off while anything is wrong**: the button's tooltip and a line in the validation box say what. **Delete the dropped items** removes what the game would leave out; **Ride anyway** rides as it is; an item outside the zone has **Extend the zone to include it** in the inspector.
- **Changing the zone hides, never deletes.** Items outside the zone (features and curve, height, terrain points) stay in the editor's document (`tf-editor-doc`) but are hidden, left out of validation, Test ride and Save; set the zone back over them and they return. A line under Validation says how many are kept and where, with **Forget them** to delete them. The game's draft (`tf-editor-draft`) holds only what is inside the zone.
- **Trees**: pick **Tree** and click off the trail where it should stand (side and offset from the pointer). Species pine, oak, ash, aspen or bush, size 0.6 to 1.6, yaw. Trunks are solid in the game; a bush is soft. At most 200 a section, never on the tread.
- **Orbit / pan / zoom**: left-drag to orbit (when Top-Down is off), right-drag / Ctrl-drag to pan, scroll wheel to zoom (`OrbitControls`).
- **Features mode (`1`–`9`)**: click the trail to place the selected kind at `s` (0.5 m snap); drag markers along the trail. The game builds every kind but `sign`: a seesaw, balance beam and log ride are the game's own timber at its own size (the inspector says how long; leave 3 m between two), a boulder is solid and may stand in the tread if it leaves a 1.1 m line, ruts are a rut section's grooves.
- **Curve mode (`C`)**: click on/near the trail to add a local cyan curve handle; drag the cyan diamond left/right in 3D or Top-Down to pull that local `±span` stretch sideways (`Shift+drag` moves along the trail; `[` / `]` changes reach).
- **Height mode (`H`)**: click on the trail or the bottom elevation profile (or double-click the profile in any mode) to add a local pink height handle; drag the pink sphere **up/down right in 3D** (or in the bottom elevation profile) to raise a hill or carve a dip (`[` / `]` changes reach).
- **Terrain Hills mode (`G`)**: click anywhere on the 72 m terrain strip (left, right, or on the trail) to drop a hill (**`Shift+click`** for a hollow); drag horizontally to position it, **`Shift+drag` up/down** for height, and **`[` / `]`** for radius.
- **Arrow keys**: nudge selected feature along `s`, bend curve left/right, or adjust height/offset (`Shift` for larger step).
- **`Delete` / `Backspace`**: remove selected feature or sculpt handle.
- **`Ctrl/Cmd+Z`**: undo; **`Ctrl/Cmd+Shift+Z`** or **`Ctrl/Cmd+Y`**: redo.
- **`T`**: toggle top-down overhead view (`+z` up, `+x` left).
- **`F`**: frame the selected feature/handle (or the whole zone if none selected).
- **`Ctrl/Cmd+S`**: download the section as `.json`.

## File format (v0 + optional sculpting arrays)

Plain JSON document (`format: "trailfloat-section"`, `version: 0`), autosaved to `localStorage` under `tf-editor-draft`:

```json
{
  "format": "trailfloat-section",
  "version": 0,
  "name": "Sample section",
  "author": "",
  "zone": { "a": 5200, "b": 5800 },
  "features": [
    { "id": "f1", "kind": "sign", "s": 5246, "side": "right", "text": "FLOW LINE", "offset": 1.8 },
    { "id": "f2", "kind": "berm", "s": 5266, "side": "left", "height": 1.1, "length": 26 },
    { "id": "f3", "kind": "rock", "s": 5286, "offset": 0, "size": 0.4 }
  ],
  "curve": [
    { "id": "c1", "s": 5271.5, "dx": 10, "span": 30 }
  ],
  "height": [
    { "id": "h1", "s": 5424.5, "dy": 6, "span": 30 }
  ],
  "terrain": [
    { "id": "t1", "s": 5270, "offset": 14, "dy": 8, "radius": 10 }
  ]
}
```

- `zone.a < zone.b` in world `z` (the trail parameter `s`).
- `side` is `"left"` or `"right"` relative to travel in `+z` (`+x` is left, matching `src/rider/physics.js`).
- `curve`, `height`, and `terrain` are optional arrays (omitted when unused; backwards-compatible with v0 files). Each point uses a smooth $C^1$ raised-cosine bell that is identically zero beyond `±span` (or `radius`) and outside `[zone.a, zone.b]`.
- Kinds (`editor/schema.js` `KINDS`): `berm`, `rock`, `root`, `drop`, `kicker`, `seesaw`, `beam`, `log`, `boulder`, `ruts`, `tree`, `sign`.
- See `editor/sample-section.json` for a passing sample document, and `docs/features/editor.md` for architecture, shaper math, and validator constants.
