# Editor sections in the game: the contract (for Gemini)

The game can now ride a section document made in `/editor/`. This file says exactly what the game
reads, what it refuses, and what the editor has to change to match. The game side is `src/world/sections.js`
(the format), `src/world/land.js` "Sections" (`setSection`: what a section does to the world),
`src/world/sectioncheck.js` (`sectionRidable`), `src/sectionload.js` (the URL) and `tests/sections.test.mjs`.
Branch `sections`. Nothing in `src/` imports from `editor/`; the editor imports from `src/`.

## Read this first: a section is laid OVER the world, and the world is full

The game does not clear the zone. Every lake, cabin, landmark, steep drop, rut section, skills feature and
sign of the generated trail stays exactly where it is (removing one would renumber the pickers and move
things kilometres further on; `tests/sections.test.mjs` holds "outside the zone nothing changes" by hash).
So each sculpt point and each feature is laid only where it does not meet something of the world's own,
and is otherwise **dropped with a reason**. Measured from z 1000 to 16000 (a point every 10 m, 12 m spans;
1501 spots), since 2026-12-03 (before it: 3 curve, 10 height, 198 rock):

- a **curve** point is accepted at 131 spots, a **height** point at 198 (in 3790 to 3960: height 3760 to 3930, curve 3780 to 3910);
- a **rock** or root at 361, a boulder at 393, a kicker at 215, ruts at 183, a seesaw at 166, a log at 123, a beam at 119, a drop at 118, a berm at 78.

Water, cabins and landmarks now block only where they stand (within the band a sculpt moves), not for a
whole place: `docs/features/editor.md` "What blocks a sculpt".

The shipped `editor/sample-section.json` has since been moved to zone 3790 to 3960, where all five of its
features are laid (`node tools/section_check.mjs editor/sample-section.json`).

The editor can show all of this before a test ride: `sectionBlockers(lo, hi)` in `land.js` lists what is in
the way (`[{ what, a, b, curve, timber, circle? }]`, trail parameter), and `sectionRidable(doc)` returns
every dropped item with its reason. Whether the owner would rather have a cleared zone (and accept that
the trail after it changes) or a blank course to author on is an open decision, not made here.

## Launch

| URL | What the game reads |
| --- | --- |
| `/?section=draft` | `localStorage['tf-editor-draft']` (`SECTION_DRAFT_KEY`): the serialized document, same origin as the editor |
| `/?section=<url>` | `fetch(<url>)`: a `.json` file, same origin or CORS-enabled (URL-encode it) |

- The ride starts `LEAD` (80 m of trail, `src/checkpoints.js`) before `zone.a`, slid further back off a skills feature, ford or the like (`clearBefore`). `&z=<trail parameter>` starts
  somewhere else; `&start=ruts:2` (a checkpoint) also wins over the section's start.
- Useful with it: `&controls=redwood` (capped at 25 mph), `&nosw` (no service worker while iterating).
- A grand hill edit (`world`, kind `grandHill`) is laid with `setGrandHillEdits(hillEditsOf(doc))` BEFORE
  `sectionRidable` / `setSection`, since it changes `datum` and the line; it throws once the world is sampled, so
  the editor previews it (`grandHillPreview`, `grandHillDelta`) and never lays it.
- The section is laid before anything samples the world, so a change needs a page load. The editor's
  "Test ride" should write the draft, then open `/?section=draft` (a new tab is fine).
- The title screen's build line shows `section "<name>" · N laid, M left out`; a line at the top of the
  page gives the first note (tap to hide); the console has every note (`[section] ...`); `window.__tf.section`
  holds `{ name, zone, start, ok, reasons, report, summary, warnings }`.
- **Anything wrong is never a crash**: the page shows a red `Section not loaded: <why>. Riding the normal
  trail.` and the normal game runs. Messages: no draft in storage; storage blocked; `<url> could not be
  fetched (404)`; `Invalid JSON: ...`; `Invalid section document:` with one `- ` line per problem; a zone
  the game cannot use (below).

## What is validated

`parseSection(text | object)` (structure; the editor's `parse` now calls it): `format` must be
`"trailfloat-section"`, `version` must be `0`, `name` a string, `zone { a, b }` with `a < b`, `features` an
array of `{ id, kind, s, ... }` with a known `kind`, optional `curve` / `height` / `terrain` arrays, and an
optional `world` array of edits to the world's own things (2026-12-05: `{ id, kind: 'pumpCircuit', op: 'edit',
scope: 'all', params }`, one per kind, params in `WORLD_KINDS` ranges; not tied to the zone: it changes every pump
circuit on the trail, `docs/features/editor.md` "Editing every pump circuit"; 2026-12-10: `{ id, kind:
'grandHill', op: 'edit', scope: 'one', k, params }`, `k` the hill's place slot, one per hill, `docs/features/editor.md`
"Reshaping a grand hill"). Every problem is one line of the
thrown message.

`setSection(doc)` (land.js) then **refuses the whole section** (throws, normal game) only when:

- `zone.a < 140` (`SECTION_START`): the start of the trail and its tutorial signs stay as they are;
- the zone is shorter than 40 m or longer than 3000 m (`SECTION_ZONE`).

Everything else is per item. An item is **dropped** (the rest is laid) when:

- it reaches within `SECTION_MARGIN` 15 m of a zone end (the sculpt itself fades to exactly nothing over
  `SECTION_FADE` 16 m and is identically zero for the last `SECTION_EDGE` 4 m);
- a curve / height point's span, or a terrain mound's circle, touches a mountain or a Sidewinder, comes
  within its band (22 m either side for a height point, 32 m and more for a curve) of water, a cabin, a
  landmark or what stands at a great lake (`secClear`), or touches a pump track, flow section, grand hill, steep drop,
  long steep, rut section, bridge, landmark, brush run, boulder garden, trail split, ford, skills feature,
  berm jump or sign; a curve also minds the trail's own berms and signed bends;
- a tread feature stands on any of those (water, a cabin or a landmark within 3 m), on a kicker, ledge or
  rollers of the trail's own, on a berm jump, or on another feature of the section;
- timber (seesaw, beam, log) stands on a berm, on a bend that strays more than 0.6 m off its straight line,
  on a grade over 12% or uneven ground, or within 3 m of another's end; a boulder leaves no 1.1 m line;
- a berm is too short for its height (`length < 2 * max(BERM_RAMP_MIN, height / BERM_RATE)`), stands where
  no berm may (beside water, a cabin, a landmark, a sign post), or on a berm of the trail's own;
- its kind is not built yet.

Mountains, the Sidewinder, water and bridges are therefore never modified: a zone may overlap them, and
whatever is authored there is dropped.

## Kinds

| Kind | In the game | Notes |
| --- | --- | --- |
| `rock` | built | the trail's own rock; `size` 0.2 to 0.6 maps to its height and footprint, `offset` across the tread |
| `root` | built | the trail's own root mat, right across the tread |
| `kicker` | built | `s` is the foot of the ramp (`KICKER_LENGTH` 4.6 m on); `height` clamped 0.2 to 0.6 |
| `drop` | built | `s` is the lip; the tread climbs before it (`DROP_LIP` back); `height` clamped 0.3 to `DROP_HEIGHT` 0.8 |
| `berm` | built | `s` is its middle, `side`, `height` 0.5 to `FLOW_BERM` 1.4, `length` (metres of trail) |
| `seesaw`, `beam`, `log` | built | the game's own seesaw, skinny and log ride **at the game's own length** (`SECTION_BUILDS.seesaw.L`, ...: no `length` parameter any more; seesaw 6.6 m, beam 10, log 9.5), `s` their middle, on the centre line; `SECTION_TIMBER_GAP` 3 m between two |
| `boulder` | built | solid; `size` is its radius 0.35 to 1.2, `offset` 0.5 to 5 to `side`; in the tread it must leave a 1.1 m line |
| `ruts` | built | a rut section's grooves over `length` 10 to 60 m about `s` |
| `tree` | built | the forest's own tree: `species` pine / oak / ash / aspen / bush (variant by a hash of the spot), `side`, `offset` 1.5 to 30, `size` 0.6 to 1.6, `yaw` deg; solid by its trunk (`SECTION_BUILDS.tree.trunk` x size; a bush is soft); dropped within the tread (`TRAIL_HALF_WIDTH + 0.55 + 1.6 r`), near water, a cabin, a landmark, a sign, a pump circuit, a skills feature, a boulder, another tree, or past 200 a section; drawn by `forest.js` from `sectionTreesIn(x0, z0, x1, z1)` |
| `sign` | **not built** | dropped with `the game does not build a "sign" from a section yet` (`SECTION_UNBUILT`) |

`SECTION_BUILDS` (land.js) has the numbers above as data.

## The sculpt (changed from the editor's v0 preview)

- **Curve is a shear.** The line moves by `shift(z)`; the ground within `SHIFT_IN` 10 m of the trail moves
  with it whole, and the move tapers to nothing at `shiftOut(cmax) = max(28, 10 + 2 * cmax)` m (so the
  ground never folds: the v0 preview's fixed 28 m folded for shifts over 9 m). `editor/shaper.js` now
  imports these, so the preview matches.
- **Height** lifts the tread whole within `HEIGHT_IN` 3 m and tapers to `HEIGHT_OUT` 22 m.
- `zoneFade` is exactly 0 for `SECTION_EDGE` 4 m inside each end, then rises over `SECTION_FADE`.
- A section feature's `s` is the trail parameter of the BASE trail (world z), also on a curved stretch.

## sectionRidable(doc, { keep })

`src/world/sectioncheck.js`, callable from the editor (no three.js, no DOM). Returns
`{ ok, reasons: [{ severity: 'error' | 'warn', rule, s, id?, message }], report, stats }`.
Errors (`ok` false): `invalid`, `bend` (under `SECTION_RADIUS_MIN` 7.0 m: 1.25 x the tightest bend held
at 13 mph), `slant` (over 1.5: 56 degrees across the route), `narrow` (tread sheared under 75%), `grade`
(over 30% over 4 m), `step` (over the wheel's `STEP_MAX` 0.3 m in 0.25 m), `tilt` (0.5 m edge to edge).
Warnings: `sharp-bend` (under `SIGN_RADIUS` 16.5 m), `steep` (over 107%: an 18 m hill over a 30 m reach; error over 150%), `dropped` (one per item).
It lays the document to measure it and puts back what was laid before (`keep: true` leaves it laid).
The limits are guards, not measured cliffs: the test fixture at a 10.4 m bend and a 26% grade is ridden
by the autopilot at 13 mph. `node tools/section_check.mjs <file> [--ride] [--json]` is the same check
from a shell, with a headless ride.

## Version policy

`version` is `0` and only `0` is read. Additive changes (a new optional field, a new kind) keep `0`:
unknown kinds are a parse error today, so a new kind must be added to `SECTION_KINDS` in
`src/world/sections.js` in the same change. Anything that changes the meaning of an existing field bumps
the version, and the game will refuse the old one with a message rather than guess.

## What the editor must change

1. **Done here, minimal:** `editor/schema.js` and `editor/shaper.js` import the format, limits, bells, fade
   and falloff constants from `src/world/sections.js` (the editor's 24 tests pass). Do not copy them back.
2. **Add "Test ride":** write `serialize(doc)` to `localStorage['tf-editor-draft']`, open `/?section=draft`.
3. **Use the game's verdict in the validator.** `import { sectionRidable } from '../src/world/sectioncheck.js'`
   and show its `reasons` (each has `s` and usually `id`). Replace the `TODO verify against land.js`
   thresholds in `editor/validate.js` with the exported constants: `SECTION_MARGIN`, `SECTION_START`,
   `SECTION_ZONE` (sections.js); `SECTION_BUILDS`, `SECTION_UNBUILT`, `BERM_RAMP_MIN`, `BERM_RATE`,
   `DROP_HEIGHT`, `DROP_LIP`, `KICKER_LENGTH`, `SIGN_RADIUS` (land.js); `STEP_MAX` (physics.js);
   `SECTION_RADIUS_MIN`, `SECTION_GRADE_MAX` (sectioncheck.js). `drop.height` over 0.8 is clamped, not 1.2.
4. **Show where things can go.** Shade `sectionBlockers(zone.a, zone.b)` on the trail, and mark the unbuilt
   kinds in the toolbar.
5. **Move the sample** to somewhere it builds, for example zone 3790 to 3960 (`tests/fixtures/section-features.json`
   builds a rock, root, kicker, berm and drop there) or 3130 to 3230 for a curve and a hill
   (`tests/fixtures/section-sculpt.json`).
6. **Preview through the game's functions when a section is laid** if exact agreement matters: after
   `setSection(doc)`, `trailX`, `groundHeight`, `trailObstacles`, `trailBerms`, `trailDrops` from `land.js`
   are the section's world (and the `base*` names the world without it). One document per page at a time.

## Not verified

No GPU here: frame rate, sound and touch are unchecked. The page was booted once in headless Chromium
(software GL) with `?section=` and the title screen, build line and note were seen; how a curve or an
authored berm LOOKS up close (terrain tiles, ruts strip, forest edge along a sheared line) has not been
looked at. The full test suite was not run for this change (owner's rule); only the sections, flow,
editor, signpanel and docs tests.
