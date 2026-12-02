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

- **Orbit / pan / zoom**: left-drag to orbit, right-drag to pan, scroll wheel to zoom (`OrbitControls`).
- **Click trail**: place a feature of the active kind at the snapped `s` (0.5 m grid).
- **Drag marker**: drag any section feature marker along the trail (snaps to 0.5 m on the centre line).
- **Click elevation profile** (bottom of viewport): jump the camera to that `z`.
- **`1`–`9`**: pick a feature kind from the toolbar palette.
- **Arrow keys**: nudge selected feature along `s` by ±0.5 m (`Shift` + arrow: ±5 m).
- **`Delete` / `Backspace`**: remove selected feature.
- **`Ctrl/Cmd+Z`**: undo; **`Ctrl/Cmd+Shift+Z`** or **`Ctrl/Cmd+Y`**: redo.
- **`T`**: toggle top-down overhead view (`+z` up, `+x` left).
- **`F`**: frame the selected feature (or the whole zone if none selected).
- **`Ctrl/Cmd+S`**: download the section as `.json`.

## File format (v0)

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
  ]
}
```

- `zone.a < zone.b` in world `z` (the trail parameter `s`).
- `side` is `"left"` or `"right"` relative to travel in `+z` (`+x` is left, matching `src/rider/physics.js`).
- Kinds (`editor/schema.js` `KINDS`): `berm`, `rock`, `root`, `drop`, `kicker`, `seesaw`, `beam`, `log`, `boulder`, `ruts`, `sign`.
- See `editor/sample-section.json` for a complete document that passes every validator rule, and `docs/features/editor.md` for architecture and rule thresholds.
