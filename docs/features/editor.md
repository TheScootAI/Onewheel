# Trail editor (prototype)

The full write-up for the v0 desktop trail editor prototype. Paths are from the repository root. Original plan and design reasoning: `docs/features/editor-plan.md`. Handoff brief: `docs/handoff/editor-gemini.md`.

The owner (2026-12-02): "What about making a trail editor that i could actually make some of these sections myself?"; "I was thinking i could edit on a desktop with a mouse and keyboard to make it easier. It could be in the same repo i suppose and just live at /editor? I just consider this a prototype that we may not keep so i do not want to screw anything up on the main game."

## What exists

A strictly additive desktop editor served by the existing Vite dev server at `/editor/` (`editor/index.html`). It reads the real generated world from `src/world/land.js` and the six feature planners (read-only, default endless trail) and lets the author place, move, inspect, validate, and export features along an existing trail zone as a plain JSON "section file" (`trailfloat-section` v0).

Nothing under `src/`, `public/`, `index.html`, `vite.config.js`, `package.json`, `CLAUDE.md`, `README.md`, `tools/`, or existing `tests/` is modified. Deleting `editor/`, `tests/editor-*`, and `docs/features/editor.md` leaves the game byte for byte unchanged.

### Files

- `editor/index.html` — desktop dark-theme shell (toolbar, left feature & validation list, centre 3D viewport + side elevation profile, right schema-driven inspector, bottom status bar).
- `editor/main.js` — boots `Model`, `Viewport`, and `Panels`, runs `validateWithVerdict()` (`sectionRidable` + editor rules) on every edit, shades `sectionBlockers(zone.a, zone.b)`, wires the **Test ride** button (`/?section=draft`), Save/Load JSON, and `localStorage` autosave (`SECTION_DRAFT_KEY`, every storage call in `try/catch`).
- `editor/world.js` (pure, no DOM / no three.js) — thin read-only wrappers over `src/world/land.js`, `skillplan.js`, `brushplan.js`, `slowplan.js`, `bermjumps.js`, `burnplan.js`, and `vistaplan.js`: `leftSign()`, `sideToSign()`, `trailPoint()`, `centreLine()`, `realFeatures()`, `featureCounts()`, `describeRange()`, plus re-exports of `sectionBlockers`, `SECTION_BUILDS`, and `SECTION_UNBUILT`.
- `editor/shaper.js` (pure) — localized trail curve, trail elevation, and off-trail terrain hill/hollow shaping (`evalLocalBells`, `createShaper`) importing its fade, bell, and shear falloff (`shiftOut`, `SHIFT_IN`, `HEIGHT_IN`, `HEIGHT_OUT`) directly from `src/world/sections.js`.
- `editor/schema.js` (pure) — re-exports the v0 section JSON format, `SECTION_KINDS`, `SECTION_LIMITS`, `parseSection`, and `serializeSection` directly from `src/world/sections.js`.
- `editor/model.js` (pure) — `Model` with command-pattern undo/redo for features and `curve` / `height` / `terrain` sculpt points, exact deep-equal undo restoration, and `onChange` subscriptions.
- `editor/validate.js` (pure) — runs the game's authoritative `sectionRidable(doc)` (`src/world/sectioncheck.js`) plus editor rules, returning `{ issues, verdict }` with all thresholds imported from `src/world/sections.js`, `src/world/land.js`, `src/world/sectioncheck.js`, and `src/rider/physics.js`.
- `editor/viewport.js` (three.js + DOM) — `Viewport` with `OrbitControls`, 72 m wide `shapedGroundHeight()` strip around the shaped centre line, translucent blue water sheets & shorelines sampled from `waterAt()`, translucent `sectionBlockers(zone.a, zone.b)` shading on both the 3D trail and the bottom elevation profile, yellow shaped centre line + cyan dashed original trail ghost line, zone start/end gates + custom `RIDE START` spawn flag, muted real-feature markers, bright distinct section-feature markers with clickable labels + 22 px screen-space hit fallback, interactive 3D Curve / Height / Terrain Hill handles, dedicated `Select` mode, top-down toggle (`T`), and frame selection (`F`).
- `editor/panels.js` (DOM) — toolbar with **Test ride** + `start z` / **Set start**, **Select (`Esc`/`V`)**, `Curve (C)` / `Height (H)` / `Terrain (G)` sculpting modes, `1..9` feature palette with `SECTION_UNBUILT` kinds visually marked, **Blockers** toggle, left feature / sculpt / game-verdict validation / blockers / real-trail lists, right inspector with live sliders, **Ride from here (-25m)**, and unbuilt-kind warnings, status bar showing hovered blocker reasons, and non-blocking banners (never `alert()`).
- `editor/sample-section.json` — 5-feature passing sample section in `z = 3790..3960` (`rock`, `root`, `kicker`, `berm`, `drop`; all 5 built by the game with 0 dropped and 0 validation issues).
- `editor/README.md` — quick start, keys, and format summary.

### Tests

Run with `node tools/testsum.mjs editor` (all pure headless Node tests using `node:test` + `node:assert/strict`, 24 tests across 5 files):

- `tests/editor-world.test.mjs` — pins `leftSign() === +1` against `src/rider/physics.js`, `nearestTrail`, and real left/right `trailBerms` (`trailDX` slope and `outside` sign); verifies `centreLine` monotonicity and `trailX`/`trailHeight` agreement; verifies `realFeatures` returns sorted records with finite ordered footprints `[s0, s1]`.
- `tests/editor-schema.test.mjs` — pins format constants, `parse(serialize(doc))` deep-equal round-trip (including `sample-section.json`), multi-error reporting from `parse()`, and `defaults()`.
- `tests/editor-model.test.mjs` — pins `add`, `move`, `remove`, `duplicate`, `setParam`, `setZone`, `setMeta` undo/redo deep-equality, full unwind/rewind, redo-stack clearing, and `onChange` call counts.
- `tests/editor-validate.test.mjs` — pins exported game constants, passing and failing cases for each rule (`outside-zone`, `near-zone-end`, `feature-spacing`, `real-overlap`, `berm-limits`, `solid-clearance`, `skill-centerline`), and verifies `editor/sample-section.json` passes with zero issues.
- `tests/editor-shaper.test.mjs` — pins `evalLocalBells` locality & $C^1$ zero boundary behavior, unshaped identity with `land.js`, local curve bends + `sharp-bend-unsigned` validation, local trail height bumps + `steep-grade` validation, off-trail left/right terrain hills & hollows leaving distant tread untouched, and schema round-trip + model undo/redo for `curve`, `height`, and `terrain`.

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
| `game-verdict` | error / warn | Authoritative `sectionRidable(doc)` (`src/world/sectioncheck.js`): `invalid`, `bend` (`< SECTION_RADIUS_MIN`), `slant` (`> 1.5`), `narrow` (`< 75%`), `grade` (`> SECTION_GRADE_MAX` 30%), `step` (`> STEP_MAX` 0.3 m), `tilt` (`> 0.5 m`), `sharp-bend` (`< SIGN_RADIUS` 16.5 m), `steep` (`> 14.3%`), and every `dropped` item with its `id` and `s` |
| `outside-zone` | error | `s < zone.a` or `s > zone.b` |
| `near-zone-end` | warn | `< SECTION_MARGIN` (15 m in trail parameter z, `src/world/sections.js`) |
| `feature-spacing` | warn | `< KICKER_LENGTH` (4.6 m, `src/world/land.js` `SECTION_BUILDS.kicker.length`) |
| `real-overlap` | warn | overlaps physical real feature `[s0 - 2, s1 + 2]` |
| `berm-limits` | error | `height > FLOW_BERM` (1.4 m, `land.js`) or `length < 2 * max(BERM_RAMP_MIN, height / BERM_RATE)` (`SECTION_BUILDS.berm`) |
| `solid-clearance` | error / warn | boulder/sign `< JUMP_IN` (0.9 m, `bermjumps.js`) is error; boulder `< LANDMARK_CLEAR` (3 m, `land.js`) is warn |
| `skill-centerline` | error | `seesaw`/`beam`/`log` with `|offset| > 0.25 m` |
| `drop-height` | warn | `drop.height > DROP_HEIGHT` (0.8 m, `SECTION_BUILDS.drop.height[1]`; game clamps above 0.8 m) |
| `steep-grade` | warn | shaped tread grade `> SECTION_GRADE_WARN` (14.3%, `sectioncheck.js`) |
| `sharp-bend-unsigned` | warn | shaped bend tighter than `SIGN_RADIUS` (16.5 m, `land.js`) with no real or section sign ahead (`SIGN_LEAD = 30 m`) |

## Riding a section in the game (2026-12-02)

The owner: "What about making a trail editor that i could actually make some of these sections myself?" The
game can now ride what the editor writes. The contract for whoever works on the editor is
`docs/handoff/editor-section-contract.md`; this is how the game side is built.

- **Launch**: `/?section=draft` reads `localStorage['tf-editor-draft']`; `/?section=<url>` fetches a `.json`.
  `src/sectionload.js` `loadSection()` runs at the top of `main.js`, right after `setCourse`, before anything
  samples the world. A missing or broken document is a red line on the page and the normal game. The
  ride starts `LEAD` 80 m of trail before the zone (`?z=` and `?start=` win). The build line on the title
  screen names the section; `window.__tf.section` has the report.
- **One format, in src**: `src/world/sections.js` (no imports) holds the format, the kinds table, the
  sculpt limits, `parseSection` / `serializeSection`, `zoneFade`, `evalLocalBells`, `compileSection`.
  `editor/schema.js` and `editor/shaper.js` re-export from it. The game never imports from `editor/`
  (a test greps for it).
- **An overlay, not a rebuild** (`land.js` "Sections", `setSection(doc)`). The base world's functions are
  untouched; the names everyone imports (`trailX`, `groundHeight`, `surfaceHeight`, `trailObstacles`,
  `trailBerms`, `trailDrops`, `nearestTrail`, 21 in all) are wrappers that return the base value when no
  section is laid, and the same functions are also exported as `baseTrailX`, `baseGroundHeight`, ... .
  Everything that PICKS where things stand (`skillplan.js`, `brushplan.js`, `slowplan.js`, `bermjumps.js`,
  `burnplan.js`, `vistaplan.js`, the animals' cells and the traffic's posts) reads the `base*` names, so a
  section cannot move a picker's choice, in the zone or after it. Why not suppress what is in the zone,
  as a flow section does: the pickers slide and renumber under each other's keep-offs, so removing one
  thing changes the trail kilometres further on, and "nothing changes outside the zone" could not hold.
- **Curve** is a shear: the ground at (x, z) is the base ground at (x - shift(z) * w, z), w = 1 within
  10 m of the trail and 0 beyond `shiftOut` (wider for a larger shift, so it never folds). `trailPoint(s, d)`
  is the inverse of `nearestTrail`. **Height** lifts the tread whole and tapers to 22 m. **Terrain** mounds
  are raised cosines beside the trail. Authored **kickers and drops** are the profile's own shapes, **berms**
  the trail's own wall (`BERM_RAMP_MIN`, `BERM_RATE`), **rocks and roots** the trail's own obstacles.
- **Dropped, never forced**: a point or feature that would meet something of the world's own (a place's
  ground, water, a bridge, a landmark, a steep, ruts, a skills feature, a sign, the trail's own berm or
  kicker) is left out and reported with its reason (`report.dropped`); a zone is refused only before
  z 140 or outside 40 to 3000 m. Mountains, the Sidewinder, water and bridges are never modified.
  **The trail is packed**: from z 1000 to 16000 a curve point fits at about four spots, a rock on about one
  metre in eight. `sectionBlockers(lo, hi)` lists what is in the way.
- **Animals and traffic** are placed on the base world, so none appear within 30 m of a curved stretch
  (`sectionCurved`).
- **`sectionRidable(doc)`** (`src/world/sectioncheck.js`) lays a document, measures the line and surface
  and returns `{ ok, reasons, report, stats }`: errors for a bend under 7 m, a line over 56 degrees across the
  route, a tread sheared under 75%, a grade over 30%, a step over `STEP_MAX`, a tipped tread; warnings for a
  sharp bend with no sign, a steep grade, and each dropped item.
- **One section per page / process**: `land.js` itself can swap sections at any time, but physics keeps
  the bends it sampled and the terrain its tiles, so the game loads a section at boot only and the ride
  tests run each document in a child process (`tools/section_check.mjs <file> --ride`).
- **Tests** (`tests/sections.test.mjs`, 12): the format and the no-import rule; with no section every
  wrapped name equals its base; with / without in child processes (`tests/sections-world.mjs`: the world
  outside the zone, the base world everywhere and every `trail*` list hash the same, section laid first or
  after sampling); the shear's round trip; no step on and across the tread; each built kind; refusals and
  drops; `sectionRidable` on an unsafe curve; the launch contract with a fake storage and fetch; and the
  sample plus two fixtures (`tests/fixtures/section-*.json`: a 10.4 m bend with a 26% hill, a mound and a
  kicker; a rock, root, kicker, berm, drop and hill) ridden end to end at 13 mph by the autopilot, twice,
  bit for bit the same.
- **Cost**: `dist/assets/app.js` grows by about 30 KB (1,279,450 to 1,309,313 bytes); with no `?section=`
  each wrapped call costs one comparison.
- **Not verified**: how a sheared tread, an authored berm or a mound looks up close (one software-GL boot
  was looked at: the title screen with a section laid); frame rate; the editor's own preview against the
  game's ground on a curved stretch.

## What is missing (out of scope for v0)

- **A cleared zone**: the game lays a section over the generated trail and drops whatever meets the world's own (below), so most of a zone cannot be sculpted; clearing a zone, or a blank course to author on, is an open decision.
- **Six kinds in the game**: seesaw, beam, log, boulder, ruts and sign are in the editor but not built by the game yet.
- **A Test ride button** in the editor (the game side is there: `/?section=draft`).
- **Centre line and height-profile drawing**: v0 places features along the existing generated trail only.
- **Production build**: `/editor/` is dev-server only (`vite.config.js` is untouched so `dist/assets/app.js` stays identical).
- **Game-accurate 3D feature meshes**: section features are rendered as distinct schematic primitives rather than the game's scanned props/terrain deformation.
- **Ride-it launcher, touch support, multi-select, and box-select**.

## Verified & not verified

- **Verified in headless Google Chrome (1440×900, via CDP against `npm run dev` at `http://localhost:5173/editor/`)**: 3D terrain mesh & centre line rendering, top-down toggle (`T`) with left-side (`+x`) berm orientation visually confirmed, frame (`F`), click-to-place (`Rock`), dragging a marker along the trail snapped to 0.5 m, arrow nudge (+0.5 m), Undo/Redo, Validator error panel + click-to-select, Save `.json`, `localStorage` draft persistence across reload, Load JSON error banner on invalid files and clean reload of `sample-section.json`, zero console/page errors.
- **Not verified**: hardware GPU frame rate under very large z windows (> 2 km), manual OrbitControls mouse feel, and Firefox testing (owner confirmed it loads in Safari).
