# Editing the world's own features in the trail editor: design

Status (2026-12-05): **phase 1 is built** (the pump circuits, mechanism A, `scope: 'all'`: every circuit at once, the
owner's answer; params radius, taper (an egg), straight, rollers, rollerHeight, berm; editor selection, sliders,
handles, reset, undo). What was built and measured: `docs/features/editor.md` "Editing every pump circuit". Phase 1b
and later are not. Paths are from the repository root.

2026-12-05, later: the owner's edit (radius 14, straight 36, rollerHeight 0.52, berm 1.3) became the world's own
(`docs/features/berms-pump-tracks.md` "The circuit at the owner's size"); `CIRC_DEFAULT` and the `WORLD_KINDS` defaults
are those numbers, every circuit is sited by what were the edit-only rules, and the table in section 4 was measured
against the old 7 m world.

The owner: "I wanted to edit the pump track circle trail near 1332m but it does not show in the editor", then
"i wanted to change the size.  I thought it would be a good use for the editor to be able to make the track as I
want it.  I want to be able to edit everything in the editor."

Today a section is strictly additive (`docs/features/editor.md`): the world's own features are blockers, and
`editor/viewport.js` draws no circuit at all (only a marker at `p.a` from `editor/world.js` `realFeatures`).
This is how a section gets to CHANGE a feature of the world's own, starting with the pump track's circuit,
without giving up the four rules: one world function, headless core, no step, nothing changes outside the zone.

## 1. The decision in one paragraph

A section gains an optional list `world`: edits to features the world already has, each naming its target by
kind and the feature's own key. `land.js` `setSection` turns each into an edited RECORD (the same record type the
base world makes, built by the same code with other numbers) and the wrappers hand that record to the one world
function in place of the base one. The base world, and every picker, keeps reading the base record, so nothing
is renumbered and nothing moves. An edited feature must stay inside the room the base world already keeps for
it (its **budget**, measured, per kind); what does not fit is dropped with a reason, as today.

## 2. Data: `world` in `trailfloat-section`

```json
"world": [
  { "id": "w1", "kind": "pump", "k": 2, "at": 1298, "op": "edit",
    "circuit": { "radius": 10, "straight": 30, "rollers": 4, "rollerHeight": 0.4, "berm": 1.0 } },
  { "id": "w2", "kind": "rock", "k": 5123, "at": 1250.5, "op": "remove" }
]
```

- **Target = `kind` + the record's own key**, never a bare z: `k` where the record has one (a pump track's place
  slot, an obstacle's `k`, a skills feature's `k`), else its grid position (a berm's `apex`, on the tables' fixed
  0.5 m grid). `at` is where it stood when edited (a pump's `a`, to 1 m): the game checks it and DROPS the edit if
  the world no longer has that feature there ("the world's pump track at 1298 is not there any more"), so a later
  change to generation can never apply an edit to the wrong thing.
- `op`: `edit` (only the listed params change; an absent param is the world's own) or `remove` (section 6).
- One table `WORLD_KINDS` in `src/world/sections.js`, shaped like `SECTION_KINDS` (label, params with min / max /
  def / step / unit): the editor's inspector, `parseSection`, `serializeSection` and the defaults read it.
- **Version stays 0.** The contract's policy: an additive optional key keeps 0. A document without `world` is
  byte for byte what it was (`serializeSection` omits an empty list). `parseSection` checks ids, kinds, numbers.
  At most one entry per target (a second is a parse error).
- Zone: an edit belongs to the zone that holds its `at`. `Model.inZone()` hides it otherwise and it comes back
  when the zone covers it again, exactly like features (the owner's model, `editor/model.js`).

## 3. Game side: how an edit is applied

Three mechanisms, by what the feature IS. Every kind uses exactly one.

| | The feature is... | Mechanism | Kinds |
| --- | --- | --- | --- |
| A | ground built from one memoised record, off the tread | **swap the record**: an optional last argument `W` | pump circuit; later landmark pads, cabins, what stands at a great lake |
| B | an additive shape on the tread or beside it | **a delta in the wrapper** (as `secLift` is) | pump rollers and table-top, the trail's kickers and drops, berm heights |
| C | laid over the ground, in a list | **phantom + hide** (as `SEC.hide` does for rocks under timber) | rocks, roots, skills features, signs, garden boulders, rut grooves, berm jumps |

**A, concretely (phase 1).** `groundHeight(x, z, out, W)`, `surfaceHeight(…, W)`, `treeDensity` / `pumpOpen(…, W)`,
`dirtDistance(x, z, nt, W)` get one optional last argument. In the circuit step (`land.js` about line 3490):
`const c = W ? W.circuit(pz) : circuitOf(pz)`. The `sec*` wrappers pass `SEC.W` (null with no `world` list, so a
section without edits takes today's path). Base names (`baseGroundHeight`, ...) are the same functions called
with three arguments. Why an argument and not a module variable: a nested call (siting a landmark, a cabin, a
bridge, `circuitOf` itself: all sample the ground and memoise) does not pass `W`, so **no base memo can ever be
made from edited ground**, whatever was sampled first. `tests/sections-world.mjs` already hashes "section laid
first or after sampling"; it gets a pump edit.

New wrappers (today exported bare, so pickers must move to `base*` names): `pumpCircuitAt`, `trailPumps`
(the edited zone is a copy `{ ...p, circuit: c2, edited: true }`), `circuitPoint` / `circuitNearest` (already
take `c`). `skillplan.js` imports `trailPumps`, `pumpSigns`, `pumpCircuitAt` directly: change to
`baseTrailPumps`, `basePumpSigns`, `basePumpCircuitAt`. `fauna.js` and `passersby.js` pick inside `baseWorld()`
(base automatically); `forest.js`, `buddy.js`, `checkpoints.js`, the editor read the wrapped names (edited).

**Budget: what if it grows.** Neighbours' keep-offs come from the base record, so an edit may only use room the
base already holds. Per kind, as data next to `WORLD_KINDS` and enforced in `setSection`:

- the zone must cover the feature's whole footprint (pump: `p.a - 20` to `p.b + 20`, 1278 to 1488 for the first),
  else dropped: "extend the zone to 1278..1488" (the editor's existing **Extend the zone** button);
- the edited thing is sited by the base's own rules with its own numbers (below) and must pass them;
- animals, posts and traffic are placed on the base world: `sectionSolid` learns the edited circuit (margin 8 m),
  as it learned timber, so none stands in a circuit that grew.

`sectionRidable` gains: errors `world-step` (lap, spur and the ground across it: the step checks of
`tests/berms.test.mjs`, at 0.1 m), `world-trail` (the trail's tread beside it changed); warnings `world-hop`,
`world-tight`, `world-cut`, `world-stall` (section 4) and one `dropped` per refused edit, with its reason.

## 4. The pump track (phase 1)

**Readers of the circuit, all found** (`grep CIRC_|circuit|trailPumps|pumpCircuitAt`): `land.js` `circuitEval`,
`circuitPoint`, `circuitOf`, `circuitBuilt`, `circuitGround`, `pumpOpen`, `pumpSign`, `trailPumps`, `pumpSigns`,
`pumpCircuitAt`, `circuitNearest`, `dirtDistance`, `bermAllowed` (no trail berm for the first 64 to 76 m of
trail), `secThings` (blocker `a - 36 .. b + 36`), the tree drop in `setSection`; `skillplan.js` (keep-off 8 m,
zone +-36), `fauna.js` (8 m, 2 m), `passersby.js` (zone +-20, 6 m), `forest.js` (4 m, `dirtDistance`),
`groundcover.js` (`dirtDistance`), `buddy.js` state `pit` (`c.wait`), `checkpoints.js` (`p.a` only),
`signs.js` (`pumpSigns`), `editor/world.js`, `tools/where.mjs`, `tools/grades.mjs`; tests `berms` (lap times,
`CIRCUIT_LAP`), `skills`, `brush`, `passersby`, `slowareas`, `burn`, `ruts`, `longsteep`, `grandhill`, `flow`,
`vista`. `physics.js` `PUMP` reads only the surface; `segments.js` reads nothing of it.

**Module constants become fields of the circuit record**: `c.R`, `c.straight`, `c.rollers`, `c.rollerH`,
`c.berm`, `c.ramp`, `c.lap` (already there), set from `CIRC_DEFAULT = { R: 7, straight: 21, rollers: 3,
rollerH: 0.4, berm: 1.0 }`. `circuitEval`, `circuitPoint`, `circuitBuilt` read them from `c` (`circuitPoint` must
use `c.lap`, not `CIRCUIT_LAP`). `circuitOf(p)` becomes the memo of `siteCircuit(p, CIRC_DEFAULT)`; an edit calls
`siteCircuit(p, dims, W_NONE)` (ground with no circuit at `p`) and keeps the result in `SEC.W`. The same doubles
in the same expressions give the same bits: `CIRCUIT_LAP` stays exported (86.0 m, the default's), and the
un-edited world is held by a hash pinned BEFORE the refactor (tests below). `CIRC_PAD`, `CIRC_BLEND`,
`CIRC_CLEAR`, `CIRC_LEAD`, `PUMP_CIRCUIT`, `PUMP_SPUR` stay constants. The wall's ramp is `9 * max(1, berm)` m so
a taller wall grows no faster than today's (the rule: a wall that grows too fast is a kicker).

**Measured** (probe: `land.js` copied with other constants, all seven circuits sited by the unchanged search,
laps on the first with the test's own steerer; base row matches `berms-pump-tracks.md`):

| radius / straight / rollers | lap | sited | cut (m) | neutral | lean 0.2 | lean 0.4 |
| --- | --- | --- | --- | --- | --- | --- |
| 7 / 21 / 3 (the world's) | 86 m | 7/7 | 2.6 to 5.0 | 17.8 s | 11.6 s, 1.4 m off line | 10.6 s |
| 4 / 21 / 3 | 67 | 7/7 | 1.3 to 5.0 | 10.7 s | leaves the track (11.9 m off) | leaves |
| 5 / 21 / 3 | 73 | 7/7 | 1.6 to 5.0 | 12.7 s | leaves the track (8.0 m off) | leaves |
| 10 / 21 / 3 | 105 | 7/7 | 2.7 to 5.2 | stalls in lap 3 | 14.0 s, 0.6 m | 12.2 s |
| 10 / 30 / 4 | 123 | 7/7 | 2.7 to 5.4 | 28 s, slowing | 16.1 s, 0.6 m | 13.8 s |
| 10 / 36 / 5 | 135 | 7/7 | 2.6 to 5.8 | 25.8 s | 17.4 s | 15.3 s |
| 14 / 21 / 3 | 130 | 7/7 | 2.8 to 6.0 | stalls | 17.6 s, 0.4 m | 14.9 s |
| 14 / 30 / 4 (58 m long) | 148 | **6/7** | 2.8 to 5.6 | stalls | 19.7 s | 16.3 s |
| 7 / 42 / 6 | 128 | 7/7 | 2.8 to 5.5 | 20.2 s | 16.4 s | 15.3 s |
| 7 / 12 / 2 | 68 | 7/7 | 2.2 to 5.0 | 17.4 s | 9.7 s | 8.8 s |
| 7 / 21 / **5** (4.2 m apart) | 86 | 7/7 | same | airborne 2.8 s | airborne 11 s of 93 | airborne |
| 7 / 21 / **2** (10.5 m apart) | 86 | 7/7 | same | stalls in lap 2 | 12.2 s | leaves (16 m off) |
| roller height 0.6 | 86 | 7/7 | same | 14.6 s | airborne 5.5 s | airborne |
| wall 1.4 | 86 | 7/7 | same | 16.6 s | 11.4 s, 0.9 m | 10.4 s |
| wall 0.5 | 86 | 7/7 | same | 18.2 s | 12.6 s, 2.9 m | leaves (18 m off) |

No crash and no ground step over 0.21 m in 0.2 m (the walls) in any row.

**Params and ranges (phase 1)**, all on the circuit:

| Param | Range (world's) | Refused / warned |
| --- | --- | --- |
| `radius` of the turns | 5 to 14 m (7) | warn `world-tight` under 7: "riders over about 12 mph leave the turns" |
| `straight` | 12 to 44 m (21) | refused "no room" when `straight + 2 * radius` does not site (about 58 m at 1298) |
| `rollers` per straight | 1 to 6 (3) | spacing `straight / rollers` 5 to 12 m, else refused |
| `rollerHeight` | 0.2 to 0.6 m (0.4) | warn `world-hop` when a crest lifts a board under 7 m/s (`g / ((h/2)(2 pi/L)^2)`; the world's: 7.8) |
| `berm` (wall height) | 0.6 to 1.4 m (1.0) | warn when `pi * radius < 2 * (ramp - 3.5)`: the wall never reaches its height |
| any | | warn `world-cut` over 6 m of earth moved (the world's worst is 5.0); warn `world-stall` for radius 10 and up or spacing over 9 m: "pumping alone will not carry a rider round; it needs a little lean" |

Phase 1 keeps the base circuit's **side**, its spur's junction (`sJ`), `c.wait`, the sign, the trail's line and
tread, and the search's window (`PUMP_CIRCUIT`: centre line 12 to 78 m into the zone, at least 9.5 m from the
trail): so the sign, `bermAllowed`, friends and every `trail*` list but `trailPumps`' own record are untouched.

**Phase 1b** (same mechanism, more wrappers): `side` (the sign follows: wrap `pumpSigns`, `signCollide`,
`signDistance`), dragging its position (`fwd`, `off` free instead of the 24 candidates; adds the check "no berm of
the trail's on its side beside the lap", since past the window the trail has walls), no circuit at all, and the
tread's own rollers and table-top (mechanism B: `pumpBuilt(p2, u) - pumpBuilt(p, u)` in `secTrailHeight` and the
ground's tread band; `rollerH` 0.3 to 0.5, count, table on / off).

**Not editable**: the zone's length and where it is (neighbours' keep-offs), and its S line (it is `trailX`; the
berm tables are built from the base curvature).

## 5. Editor UI

- **Phase 0, ship first: show it.** `editor/world.js` `realFeatures` passes `p.circuit` through; `viewport.js`
  draws the lap's centre line (`circuitPoint` every metre), the spur, the two walls (bands on the turns' outside),
  a tick per roller and a label "Pump circuit 86 m". The ground strip is +-36 m (`STRIP_HALF_WIDTH`): widen it
  beside a circuit to its far edge + 12 m. Other off-trail things of the world's get the same treatment as they
  become editable (cabins, landmark pads, garden boulders): outline + label, muted until selected.
- **Select**: click the outline or its label: selection type `world` (kind, key). The left list gets a "World's
  own" group for the zone; an edited one has an "edited" badge.
- **Inspector**: built from `WORLD_KINDS[kind].params` (sliders as for features), plus read-outs the game
  computes: lap length, which side, earth moved, "the game builds it: yes / no, why". **Reset to the world's own**
  removes the entry (one undo step). Phase 1b: handles on the outline (a turn's end drags `straight`, its side
  drags `radius`).
- **Live preview is the game's own ground**: the editor lays the document (`setSection`, about 1 ms, as
  `editor/placement.js` does), samples `groundHeight` over the circuit's patch (about 100 x 80 m at 1 m: 8000
  samples, about 25 ms; throttle a drag to one rebuild a frame) and reads `trailPumps` for the outline. No copy
  of the circuit's maths in `editor/`.
- **Undo**: `Model.setWorld(target, params)` / `resetWorld(target)` are commands like `setParam` (snapshot of the
  entry). `inZone()`, `outside()`, `removeOutside()` include `world` by `at`.
- **Validation**: `sectionRidable`'s new reasons show in the game-verdict list; a dropped edit turns Test ride
  off like any dropped item. Phase 1b: **Lap check** button (runs three headless laps, 0.2 s: "lean 0.2: 16.1 s a
  lap, stays on").

## 6. Removing a world feature

Yes, under the same list (`op: "remove"`), by mechanism:

- **C (rocks, roots first)**: the picker still counts it (a phantom); the wrappers leave it out. For rocks and
  roots this exists (`SEC.hide`, `secTrailObstacles`): hide by `k` instead of by a span. About half a day.
  Skills features, signs, garden boulders, rut grooves, berm jumps: each needs its hide in every reader
  (surface, collisions, drawing, friends, traffic, segments, checkpoints): about a day per kind (as
  `editor.md` "What blocks a sculpt" already says).
- **B (a berm, a kicker, a drop)**: scale 0: the wrapper subtracts the base shape (`bermAt`, with `out.q` /
  `out.b` cleared; `secBermSide`, `secTrailBerms` drop the record). The same code gives "lower / raise this berm".
- **A (the circuit)**: `W.circuit` returns null: `groundHeight` already handles a zone with none; the forest
  grows back inside the zone only. Phase 1b.
- Never: anything that is the line or the land itself (section 7, item 6).

## 7. Rollout for "edit everything"

1. **Pump circuit** (phases 0, 1, 1b above).
2. **On the tread, in lists**: remove / resize the trail's rocks and roots (C; resize = remove + the section's
   own); the trail's kickers and drops, height or gone (B).
3. **Berms**: height and gone per berm; a flow section's wall height (B). Not its length along the trail.
4. **Laid over, many readers** (C, about a day each): skills features (gone, or another kind in the same
   footprint), garden boulders (move / remove inside the garden), rut sections (gone, pattern), berm jumps, brush
   depth, signs (gone; new text needs the atlas to grow), wildlife and traffic off in the zone, a tree clearing.
5. **In the ground, same footprint** (A, each a design of its own): a steep drop's height, a long steep's ruts,
   a pump track's table-top, a landmark's model on its own pad, a cabin.
6. **Risky or not at all**: mountains and their switchbacks, the Sidewinder (a real trail's GPX; `SW_G`), lakes,
   great lakes, rivers, fords' water and bridges (water levels in basins, one sheet, decks that must not step),
   grand hills, the places themselves (`PLACE_ORDER`: everything keys off the slots), moving anything along the
   trail past its own footprint, any length (a zone, a steep, a flow section's S). They ARE `trailX` and
   `groundHeight`, and every picker spaces itself off them: changing one is a second world. The route for that
   scale of change stays a blank course to author on (`?course=`), not an edit.

## 8. Phase 1 plan (one implementer; about 2 to 3 days with tests)

Order matters: each step leaves the tests green.

1. **Pin first.** New `tests/worldedit.test.mjs`: a hash of `groundHeight` (0.5 m grid over each of the seven
   circuits' reach), `treeDensity`, `dirtDistance` and each `circuit` record, captured on today's code.
2. **Per-instance refactor** (`land.js`): fields on `c`, `siteCircuit(p, dims, W)`, `circuitOf` its memo. Step 1's
   hash, `tests/berms.test.mjs` (lap times) and `tests/sections.test.mjs` unchanged.
3. **Format** (`sections.js`): `WORLD_KINDS.pump`, `world` in `parseSection` / `serializeSection`.
4. **Apply** (`land.js`): the `W` argument, `SEC.W`, `setSection` builds or drops each edit (zone cover, `at`,
   ranges, no room), wrappers `trailPumps`, `pumpCircuitAt`; `base*` aliases and `skillplan.js`'s three imports;
   `sectionSolid` knows the edited circuit; `report.world`.
5. **Verdict** (`sectioncheck.js`): the reasons of section 3; `tools/section_check.mjs --lap`.
6. **Editor**: phase 0 drawing, selection, inspector, Reset, `Model` commands, `inZone`, live patch preview.
7. **Docs**: `docs/features/editor.md`, the contract, `editor/README.md`, CLAUDE.md's editor entry (quotes above).

Tests to add (`tests/worldedit.test.mjs`, fixture `tests/fixtures/section-pump.json`: zone 1270 to 1500, radius
10, straight 30, rollers 4):

- format: round trip with `world`; a document without it serialises as before; duplicate target, unknown kind,
  out-of-range numbers are errors;
- no section: step 1's hash (the un-edited world bit for bit); `CIRCUIT_LAP` is 86.0;
- with the fixture, in child processes (`tests/sections-world.mjs`): the world outside the zone, the base world
  everywhere and every `trail*` list but the edited pump's record hash the same, laid first or after sampling;
- the edited circuit: every lap point is tread, trees 0, 9.5 m or more from the trail; no step round the lap
  (centre and 1 m either side) nor across it; the spur is tread and level; the trail's own tread beside it is
  unchanged to 4.5 cm (the assertions of `berms.test.mjs`, on the edited record);
- a ride (child process): lean 0.2 laps it six times, no crash, under 1.2 m off the line (measured 0.6 m, 16.1 s);
  a friend waits at `c.wait` and never enters;
- refusals: zone not covering it, `at` wrong, 14 / 44 (no room): each dropped with its reason and the world's
  own circuit still there; `sectionRidable` warnings for 5 m radius, 5 rollers, 0.6 m rollers;
- editor: `Model` undo / redo / reset of a world edit, hidden outside the zone and back, `rideGate` off while
  one is dropped.

Not verifiable here (no GPU): how a larger pad's cut looks, the terrain mesh on taller walls, frame rate.

## 9. Open questions for the owner

1. When the pump track is how you like it, should it become the real one in the main game for everybody, or
   only in your own test ride? (Today a section is only ridden from the editor's Test ride.)
2. Is changing the loop (size, rollers, wall height) enough for the first version, or do you also need to move
   it, or put it on the other side of the trail, straight away?
3. The rollers on the trail itself beside the loop: do you want to edit those too, or just the loop?
4. Each of the seven pump tracks would be edited on its own. Or would you rather change one and have all of
   them follow?
5. A big loop (radius 10 m and up) cannot be lapped on pumping alone; it needs a little forward lean. Is that
   fine, or should the editor stop you making one that stalls?
6. After the pump track, which do you want to edit next: rocks and roots, berms, or the skills features?
