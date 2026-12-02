# Trail editor (prototype)

The full write-up for the v0 desktop trail editor prototype. Paths are from the repository root. Original plan and design reasoning: `docs/features/editor-plan.md`. Handoff brief: `docs/handoff/editor-gemini.md`.

The owner (2026-12-02): "What about making a trail editor that i could actually make some of these sections myself?"; "I was thinking i could edit on a desktop with a mouse and keyboard to make it easier. It could be in the same repo i suppose and just live at /editor? I just consider this a prototype that we may not keep so i do not want to screw anything up on the main game."

## What exists

A strictly additive desktop editor served by the existing Vite dev server at `/editor/` (`editor/index.html`). It reads the real generated world from `src/world/land.js` and the six feature planners (read-only, default endless trail) and lets the author place, move, inspect, validate, and export features along an existing trail zone as a plain JSON "section file" (`trailfloat-section` v0).

Nothing under `src/`, `public/`, `index.html`, `vite.config.js`, `package.json`, `CLAUDE.md`, `README.md`, `tools/`, or existing `tests/` is modified. Deleting `editor/`, `tests/editor-*`, and `docs/features/editor.md` leaves the game byte for byte unchanged.

### Files

- `editor/index.html` — desktop dark-theme shell (toolbar, left feature & validation list, centre 3D viewport + side elevation profile, right schema-driven inspector, bottom status bar).
- `editor/main.js` — boots `Model`, `Viewport`, and `Panels`, runs `validate()` on every edit, wires Save/Load JSON and `localStorage` autosave (`tf-editor-draft`, every storage call in `try/catch`).
- `editor/world.js` (pure, no DOM / no three.js) — thin read-only wrappers over `src/world/land.js`, `skillplan.js`, `brushplan.js`, `slowplan.js`, `bermjumps.js`, `burnplan.js`, and `vistaplan.js`: `leftSign()`, `sideToSign()`, `trailPoint()`, `centreLine()`, `realFeatures()`, `featureCounts()`, `describeRange()`.
- `editor/schema.js` (pure) — v0 section JSON format (`FORMAT = 'trailfloat-section'`, `FORMAT_VERSION = 0`), the single-table `KINDS` catalogue (`berm`, `rock`, `root`, `drop`, `kicker`, `seesaw`, `beam`, `log`, `boulder`, `ruts`, `sign`), `emptyDocument()`, `defaults()`, `parse()` (collects every structural error into one readable message), and `serialize()` (stable key order, 2-space indent, trailing newline).
- `editor/model.js` (pure) — `Model` with command-pattern undo/redo (`AddFeatureCommand`, `MoveFeatureCommand`, `SetParamCommand`, `RemoveFeatureCommand`, `SetZoneCommand`, `SetMetaCommand`), exact deep-equal undo restoration, and `onChange` subscriptions.
- `editor/validate.js` (pure) — rule checker returning `[{ severity: 'error' | 'warn', featureId, rule, message }]` with exported named thresholds citing their source in `land.js` / `bermjumps.js`.
- `editor/viewport.js` (three.js + DOM) — `Viewport` with `OrbitControls`, heightfield terrain strip (~60 m wide around `trailX(z)` sampled from real `groundHeight()` on a 2–4 m grid), yellow centre line + tread edges, zone start/end gates, muted real-feature markers, bright distinct section-feature markers with selection halo, click-to-place and 0.5 m snapped trail dragging via raycasting, top-down toggle (`T`), frame selection (`F`), and an interactive `trailHeight` side-elevation profile canvas.
- `editor/panels.js` (DOM) — toolbar, left section/validation/real-feature lists, right inspector built directly from `schema.js` `KINDS`, keyboard shortcuts (`1..9`, arrows + `Shift`, `Delete`, `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`/`Ctrl+Y`, `Ctrl/Cmd+S`, `T`, `F`), status bar, and non-blocking banners (never `alert()`).
- `editor/sample-section.json` — 5-feature passing sample section in `z = 5200..5800` (zero errors, zero warnings).
- `editor/README.md` — quick start, keys, and format summary.

### Tests

Run with `node tools/testsum.mjs editor` (all pure headless Node tests using `node:test` + `node:assert/strict`):

- `tests/editor-world.test.mjs` — pins `leftSign() === +1` against `src/rider/physics.js`, `nearestTrail`, and real left/right `trailBerms` (`trailDX` slope and `outside` sign); verifies `centreLine` monotonicity and `trailX`/`trailHeight` agreement; verifies `realFeatures` returns sorted records with finite ordered footprints `[s0, s1]`.
- `tests/editor-schema.test.mjs` — pins format constants, `parse(serialize(doc))` deep-equal round-trip (including `sample-section.json`), multi-error reporting from `parse()`, and `defaults()`.
- `tests/editor-model.test.mjs` — pins `add`, `move`, `remove`, `duplicate`, `setParam`, `setZone`, `setMeta` undo/redo deep-equality, full unwind/rewind, redo-stack clearing, and `onChange` call counts.
- `tests/editor-validate.test.mjs` — pins exported game constants, passing and failing cases for each rule (`outside-zone`, `near-zone-end`, `feature-spacing`, `real-overlap`, `berm-limits`, `solid-clearance`, `skill-centerline`), and verifies `editor/sample-section.json` passes with zero issues.

## How it works

### One world function and coordinate convention

The editor never synthesises ground. `Viewport._buildTerrain` samples `groundHeight(x, z)` perpendicular to `trailX(z)` across ±30 m (`X_STEP = 2` m, `Z_STEP = 2..4` m depending on window length), rebuilding only when the z window changes. `Viewport._buildTrailLine` and the side-elevation profile sample `trailX(z)`, `trailHeight(z)`, and `surfaceHeight(x, z)`.

Left/right matches `src/rider/physics.js` and `src/world/land.js`: travel is in `+z`, `+y` is up, and `+x` is **left** (`leftSign() === +1`). Offsets along a trail cross-section use the perpendicular `(inv, -dx * inv)` where `inv = 1 / sqrt(1 + dx^2)`, matching `land.js` `makeObstacle`.

### Section file format (v0)

Plain data only (numbers, strings, arrays), modeled on the data-only precedent of `FLOW_LIST` (`docs/features/flow-section.md`):

- Top-level keys in stable serialized order: `format`, `version`, `name`, `author`, `zone` (`{ a, b }`), `features`.
- Each feature has `id`, `kind`, `s`, optional `side` (`"left" | "right"`), and kind-specific parameters defined in `editor/schema.js` `KINDS`.
- Adding a new feature kind to the editor is a single row in `KINDS`; the toolbar kind selector, `defaults()`, `parse()`, `serialize()`, and right-hand inspector all read from that table.

### Validator rules and thresholds (`editor/validate.js`)

| Rule | Severity | Threshold & source |
| --- | --- | --- |
| `outside-zone` | error | `s < zone.a` or `s > zone.b` |
| `near-zone-end` | warn | `< ZONE_END_MARGIN` (15 m of trail via `trailLength`, `TODO verify against land.js`; signs at zone start exempt) |
| `feature-spacing` | warn | `< MIN_FEATURE_SPACING` (6 m of trail, `TODO verify against land.js`) |
| `real-overlap` | warn | overlaps physical real feature `[s0 - 2, s1 + 2]` (`REAL_OVERLAP_PAD = 2`, `TODO verify against land.js`) |
| `berm-limits` | error | `height > FLOW_BERM` (1.4 m, `land.js:821`) or `length < 2 * max(BERM_RAMP_MIN, height / BERM_RATE)` (`9 m`, `0.97 / 9`, `land.js:4565-4566`) |
| `solid-clearance` | error / warn | boulder/sign `< JUMP_IN` (0.9 m, `bermjumps.js:41`) is error; boulder `< LANDMARK_CLEAR` (3 m, `land.js:3999`) is warn |
| `skill-centerline` | error | `seesaw`/`beam`/`log` with `|offset| > SKILL_CENTER_MAX_OFFSET` (0.25 m, `CLAUDE.md` "Trail skills features") |
| `drop-height` | warn | `drop.height > DROP_HEIGHT_MAX` (1.2 m, `TODO verify against land.js`; game `DROP_HEIGHT = 0.8`) |
| `steep-grade` | warn | real trail grade at feature `> MTN_GRADE_MAX` (14.3%, `CLAUDE.md` "Mountains") |
| `sharp-bend-unsigned` | warn | real bend tighter than `FLOW_RADIUS` (17.6 m, `land.js:820`) with no real or section sign within `SIGN_LEAD + 25` m ahead (`SIGN_LEAD = 30`, `land.js:3608`) |

## What is missing (out of scope for v0)

- **Game loader**: `src/world/land.js` does not read section JSON files yet; authored sections cannot be ridden in the game or tested with the headless autopilot (`tests/helpers.mjs`).
- **Centre line and height-profile drawing**: v0 places features along the existing generated trail only.
- **Production build**: `/editor/` is dev-server only (`vite.config.js` is untouched so `dist/assets/app.js` stays identical).
- **Game-accurate 3D feature meshes**: section features are rendered as distinct schematic primitives rather than the game's scanned props/terrain deformation.
- **Ride-it launcher, touch support, multi-select, and box-select**.

## Verified & not verified

- **Verified in headless Google Chrome (1440×900, via CDP against `npm run dev` at `http://localhost:5173/editor/`)**: 3D terrain mesh & centre line rendering, top-down toggle (`T`) with left-side (`+x`) berm orientation visually confirmed, frame (`F`), click-to-place (`Rock`), dragging a marker along the trail snapped to 0.5 m, arrow nudge (+0.5 m), Undo/Redo, Validator error panel + click-to-select, Save `.json`, `localStorage` draft persistence across reload, Load JSON error banner on invalid files and clean reload of `sample-section.json`, zero console/page errors.
- **Not verified**: hardware GPU frame rate under very large z windows (> 2 km), manual OrbitControls mouse feel, and Firefox testing (owner confirmed it loads in Safari).
