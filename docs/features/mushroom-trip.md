# Mushroom trip

`docs/handoff/mushroom-trip-design.md` is the approved design. Built: the field as a place of its own (all
mushrooms, the spores rising off their caps), the giant mushrooms on the trees' own colliders and the trip's tree
kit (paper trees and giants, built ahead and warmed: `forest.js` `buildAlt`, `main.js` `tripKit`). **Not built**:
the live Low-poly look on the ground, sky, fog and light (section 5) and the talk (section 6).

## 1. The owner's words (2026-12-08, verbatim)

1. "can you add a mushroom field for them to ride through?  I am thinking that they ride through the mushroom
   field and the art style changes to the low poly one as they ride through and then they are in the low poly
   world for the next couple of miles and are all talking about the trip they are on."
2. "You were doing it with the Journey art style before"
3. "the mushrooms should be normal size as they enter it and then as it switches to the low poly version they
   are HUGE mushrooms all around them."
4. "And yes the dialog never mentions they did drugs, just they are finding it trippy and such."
5. "When I said Mushroom fild I meant ALL Mushrooms.  Like a field of mushrooms.  I like the idea of having the
   mushrooms you have there to start appearing and then there is just a whole field of them.  and I like the
   floating things coming from the mushrooms."
6. "I feel like you need a new section for the mushroom field rather than adding it to an existing area?"

The owner approved all the design's defaults (its questions 1 to 8): a partial first version; giants where the
trees stood; the first about 4.5 km of trail in, then about every 17 km; the end after about 2 miles with a
mirrored exit; solo gets one line, another launch style gets field, giants and talk with no look change for now;
the "my wife" conversation cut; a harder edge if too heavy; and the removed styles' CLAUDE.md entries moved to
`art-styles-plan.md` to make room for this one.

## 2. A trip

A record in trail parameter (= z), `world/tripplan.js` `trailTrips(s0, s1)`, laid from land.js's mushroom place:

```
a0 .. fa ...... f0 . g . f1 ...... b . b1 ............................ x0 . e . x1 ...... e0
the field: few to all, growing   gate   grove   the trip (TRACE scatter)       exit      field, shrinking
```

| Constant | Value | What |
| --- | --- | --- |
| `MUSH_FIELD_SLOT` | [5, 24] (land.js) | the field's slot: 5, then every 24th (slot 5 + 24 k, a cabin's) |
| `MUSH_FIELD_HALF` | 240 (land.js) | trail parameter either side of its middle: about 530 m of trail of open field |
| `ENTRY` | 150 m of trail | a0 to fa: from a few mushrooms to all of them |
| `FRONT` | 120 m of trail | the entry band f0..f1 centred on the gate g (the field's far end); the exit band x0..x1 on e |
| `GROVE` | 300 m of trail | g to b: the field whole, the giant grove |
| `TRIP_LEN` | 3200 m of trail | g to e ("the next couple of miles") |
| `TRACE` | 0.12 | the field's share between the grove (+60 m) and the exit band |
| `FIELD` | 160 m of trail | e to e0 (and `?trip=1`'s field) |
| `FIELD_WIDE` / `FIELD_EDGE` | 46 / 82 m | across the trail: whole to, gone by (wobble 12 m) |

Measured (`node tools/where.mjs trip`, z 0 to 31200, 43.4 km of trail): **3** trips, a0 at **2360**, 14840, 27320
(every 12480 of z). The first: a0 2360, all mushrooms from 2493, gate 2868, grove to 3142, exit 5097, end 5234.
To 80 km of z: 7 (2360, 14840, 27320, 39800, 52280, 64760, 77240).

Functions (all by z, nothing in time): `tripAt(z)` the look share (0..1, the bands); `tripRamp(z)` the size ramp
(a0 to g up, 1 to e, down to e0); `mushroomScale(z, grow)`; `fieldAt(x, z)` how thick; `fieldAlong(z)` on the centre
line; `giantAt(z)`, `treeLook(...)` (the giants); `tripState(z)`; `tripZone(s, margin)`;
`tripMushrooms(x0, z0, cell, { density, grow })` the mushrooms of a cover cell; `setTripDebug`.

## 3. The field: a place of its own

The owner's quote 6. `land.js` "Mushroom field": `slotType` is `'mushroom'` in the cabin's slot of every 24th
group (`isMushroomSlot`; never on the Sidewinder course); `makePlace` gives it no jitter, `half` `MUSH_FIELD_HALF`
and `radius` 62 m; `placeDensity` treats it as a meadow's open field (no trees but the giants); `ordinaryOwn` is 0
across it (no rollers, kickers, ledges, rocks or roots); no water, cabin or yard, and the land as it lies (nothing
levelled), so the tread never steps (`tests/trip.test.mjs` walks it every 0.5 m).

**Nothing else stands in it, and nothing else moved** (the grand hills' rule, "displaced features stay counted"):
every picker (steep drops, long steeps, rut sections in land.js; `skillplan`, `slowplan`, `brushplan`, `bermjumps`,
`burnplan`) still lays its features out exactly as before the fields, seeing the slot as the cabin it was
(`pickPlaceAt`) and reading the other pickers' full lists (`pickSteepDrops`, `pickLongSteeps`, `pickRutSections`,
`pickSteepSigns`, `pickLongSigns`, `pickBrush`, `pickBoulders`, `pickSplits`, `pickBermJumps`) and the tread as it
was (`pickTreadFree`, `pickTreadPlain`, `pickTrailObstacles`, `pickTrailDrops`: `ordinary(s, true)`). A feature
whose footprint comes within `MUSH_FIELD_CLEAR` 40 m of a field (`inMushroomField`) stays counted in its chain and
is left out of the world (`steepSlot` / `longSlot` / `rutSecSlot` over `*Chain`, `groupOut`, `away`, `j.out`,
`f.out`); a burn whose whole part (a to b) would lie in one is dropped. So every list is the old list minus the
features in the fields, checked against the commit before (77ede29) over 80 km of z.

Left out by the seven fields to 80 km: 6 steep drops (2447, 14919, 27427, 39873, 52353, 77355), 3 long steeps
(40154, 52622, 64846), 2 rut sections, 2 skills features (2521, 39947), 6 brush runs (2716 the first one, 15147,
27641, 52783, 65161, 77562), 1 boulder garden, 5 berm jumps; and 7 cabins (the slot itself). Tests whose counts
these took moved their bounds with a note (steep drops, berms, brush, bermjump, skillside, bodycollide's cabins,
bigfoot's spawn hash, longsteep's sample to 100 km and its 16 mph rut throws to "at least one", passersby's long
ride to 800 s); those that pin "where they were" read the pickers' lists (grandhill, longsteep).

- The trip (look, giants, talk) is an overlay that follows the field's far end for 3.2 km, over whatever is there.
- Never in the tutorial's field (`tutorialField()`), with an editor section (`getSection()`), or with `?trip=0`
  (the pictures only: the place stays, open meadow).
- **`?trip=1`**: one trip whose a0 is 40 m past the start (`?z=`, else the trailhead). `?tripscale=<n>`:
  `quality.tripScale`, the ramp's top (default `TRIP_GROW` 2).
- Start at: `{ id: 'trip', label: 'Mushroom field', at: a0 }` (`?start=trip:1`: the field's start, before its first
  mushrooms); the slot's segment "Mushroom field 1" and a feature segment "Mushroom trip" over a0 to b.

## 4. The mushrooms

`world/mushrooms.js`: three kinds, one mushroom each, 1 m tall at the origin (the instance scale is its height):
0 a red cap with pale spots, 1 a fat tan bolete, 2 a slender violet cone that glows a little (emissive from a
per-vertex `aMush.x`). Cap radius per metre of height: `MUSH_CAP` [0.42, 0.5, 0.32]. Spots are a jittered lattice
in the cap's own space in the fragment shader (fixed to the cap). Triangles: 72 (paper: 36) a mushroom.

- **Placement** (`tripMushrooms`, pure): up to `MUSH_CELL` 250 tries a 12 m cell (about 1.7 a square metre) times
  the field's share times the preset's cover density, two in three within a metre of the one before (clumps), 30%
  of the rest moved into the 2.2 m band beside the tread. Each kept with the chance `fieldAt(x, z)` and dropped if
  its cap at its own size would come within `MUSH_CLEAR` 0.1 m of the tread. None on a burn's char (`fieldAt`
  times 1 - `burnAt`). `groundcover.js` then keeps them out of water, yards, signs, landmarks, skills features,
  brush runs and boulders (its `clear`). Their own stream of numbers: no draw from the cell's `rng`, `vrng` or
  `mrng`, nothing in `solids` or `tops`.
- **Sizes**: `MUSH_H` 8 to 20 cm where the field begins, times `mushroomScale` (up to `TRIP_GROW` 2 at the gate;
  the size ramp `tripRamp` runs a0 to the gate, the look band `tripAt` f0 to f1 round it: both from the one record):
  8 to 40 cm, "normal size", no collider (as flowers and ferns). Each one's size is fixed by where it stands,
  never by time. The HUGE ones come with the Low-poly phases, on the trees' colliders. `?tripscale=30` previews a
  bigger ramp (still no collider: a preview only; the tread clearance holds at the bigger size).
- **The plants they replace**: grass, flowers and ferns go with the chance `MUSH_REPLACE` 1 times `fieldAt`, by a
  hash of where (as the burn's), so nothing else moves: where the field is whole there is nothing but mushrooms
  (the owner's quote 5).
- **Drawn**: one instanced layer per kind (`mush0..2`), ranked like the plants (they never appear in a wave),
  shrinking at the edge of their range `MUSH_REACH` (0.55 of the cover range, at most 48 m), cap `MUSH_LAYER_CAP`
  2200 each (times the cover density). No shadows. One material, `ow-mushroom` (Lambert, vertex colours).
- **The zone** (past the grove to the exit band): a `TRACE` scatter, so the 3.2 km keep a mark; over the great lake's
  shore and the Sidewinder's granite too (kept out of the water by `clear`). The exit band and the field after it
  mirror the entry: more and bigger to e, smaller and fewer to e0.
- **Per style**: Original the natural reds and tans, smooth; Cartoon and Pixar the same shapes, brighter ('vivid');
  Low-poly 5-sided caps, 4-sided stalks, flat-shaded ('paper'). All are new programs: Original's shader text is
  not touched (`tests/original-shader.test.mjs`).
- **Spores** (the owner: "I like the floating things coming from the mushrooms."): `Spores`, one `Points` draw of
  720 motes that rise from the caps themselves. `groundcover.js` keeps each cell's cap tops (`cell.mush`) and hands
  the caps within `SPORE_CELLS` 2 cells of the camera's to `Spores.from` when the camera crosses a cell (no work
  per frame); each mote leaves its cap, climbs `RISE` 2.8 m turning a little, fades in off the cap and out at the
  top, and starts again. Thick where the mushrooms are; strength `fieldAlong` at the camera (by place, never eased in
  time); hidden outside a field; faded by 26 m from the camera.

## 5. The look (not built)

Phase 2 (design section 1 A). Nothing here changes the style: `tf-style` is never read or written.

## 6. The talk (not built)

Phase 3 (design section 3): `TRIP_LINES`, the banned-word scan, `CONVO_ZONE`. The third conversation ("Nobody tells
my wife about the giant mushrooms") was cut by the owner's answer to question 6.

## 6a. The animals (built)

The owner (2026-12-08, verbatim): "When they are on their trip there should be more animals and they should run along sise of them rather than away from them.  It is a good vibe trip!"

Then (2026-12-08, verbatim): "And it needs like 10x the animals running along with us."

`fauna.js` reads the trip through one adapter, `tripMood(z)` (= `tripAt(z)`): about 10 times the animals (was 3.5),
nothing scary, none frightened or heard; near the player they come to the trail and run along 2 to 4.8 m out on
either side (swinging up to 6 m wider round a berm's wall rather than peeling off), a herd of 12 to 15 on average up to 20 mph
and up to 31 at once beside the riders (was 1 to 2, at most 8), at the player's speed up to the species' real top
speed, and drift off (slow, stop, watch) after a while, as the exit band lets the world go, or when the player
stops. No collider, no sound. Details and measurements: `wildlife.md` "On the mushroom trip"; `tests/tripfauna.test.mjs`.

## 7. Cost

The all-mushroom field (2026-12-08, the first field at its own place; headless SwiftShader, High, 844 x 390, one
frame after a synced present; a CPU rasteriser: triangles and draw calls are real, timings are not, and these are
not phone numbers):

| Where | Mushrooms in view (of 3 x 2200) | Triangles | Draw calls |
| --- | --- | --- | --- |
| entry, z 2420 (field 0.39) | 1495 | 0.87 M | 220 |
| mid-field, z 2600 | 4421 | 0.91 M | 212 |
| the same, `?trip=0` (grass, flowers, ferns) | 0 | 0.96 M | 216 |
| before the gate, z 2810 | 4779 | 0.90 M | 235 |
| the grove, z 3000 (giants) | 4343 | 1.00 M | 251 |

The carpet costs fewer triangles than the plants it replaces. Ground-cover cells in the field: 2.0 ms each warm
against 1.5 ms off it (361 cells regenerated in the page: 730 ms against 534 ms). Earlier numbers (the field as an
overlay, 30 tries a cell):

Measured headless (SwiftShader, High, 844 x 390, `renderer.info` of the frame; a CPU rasteriser: triangles and draw
calls are real, timings are not):

| Where (`?trip=1&z=200`, riding at 15 mph) | Mushrooms in view (of 3 x 900) | Triangles | Draw calls |
| --- | --- | --- | --- |
| mid-field, z 286, field off (`?trip=0`) | 0 | 2.04 M | 507 |
| mid-field, z 286, field on | 115 | 1.97 M | 511 |
| past the gate, z 372, off | 0 | 1.79 M | 497 |
| past the gate, z 372, on | 600 | 1.62 M | 503 |
| the real site past the gate (`?start=trip:1`, z 3265) | 543 | 2.51 M | 534 |

The mushrooms add about 43k triangles at the thickest (600 x 72) and 3 to 4 draws (the three kinds and the spores;
an empty layer is not drawn), and the grass, flowers and ferns they take the place of more than pay for them: the
frame has 4 to 10% FEWER triangles in the field. The busiest layer is at 210 of 900 (23%: room for a denser preset
or `?tripscale`). Low-poly in the field: 0.37 M triangles; Pixar 0.74 M. Memory: three small geometries and 3 x
900 instance buffers (about 0.2 MB), the spores 320 points. No download. A trip's layout: 2 to 17 ms in node with
the burns warm (section 3). Frame time on a phone: not measured.

## 8. What was looked at

2026-12-08, the field as its own place (`/tmp` screenshots, not kept): the entry (z 2420: grass still, the first
small caps), mid-field (z 2600: red, tan and violet caps out to the cover range on both sides, no grass, the tread
clear), before the gate and the grove (z 3000: giant violet cones and red caps over a carpet of small ones, the
spores rising). In the page at z 2900: the forest cells' trunks and the cover cells' solids hash the same with
`?trip=1` and `?trip=0` (forest 947971994 over 3107 trunks, cover 539720662 over 1086 solids, 403 and 361 cells).

Earlier (the field as an overlay, before it was a place):

Headless screenshots (software GL, 844 x 390, High; `tools/shotset.cjs`, not kept in the repository):

- Original by day at `?trip=1`: mid-field (few, small, hidden in the meadow grass), past the gate (red, tan and
  violet caps along both verges and out into the field, the tread clear), a low close view at the verge (the
  shapes read: a domed cap on a pale stalk, the violet one's glow); `?time=sunset` past the gate (the caps and the
  glow read in the low sun; no bloom blow-out).
- The zone at the great lake's shore (z 3634) and on the Sidewinder (z 4409): a handful in view (6 to 9), as meant;
  the exit field (z 5482): thick again, red caps and tan boletes along the verges under the pines.
- The real site (`?start=trip:1`, z 3265, past the gate in birch forest): caps all along the verges and under the
  trees, the spores showing as small pale-green motes, the tread the brightest ribbon.
- Low-poly (flat facets, cone caps), Pixar and Cartoon at the same place: each in its own palette.
- `?tripscale=30`: a corridor of giant caps 3 to 6 m tall (a preview only: no collider; the tread stays clear).
- In the page, over the first field (z 3100 to 3600, x -156 to 168): the cover cells' `solids` and `tops` and the
  forest cells' `solids` hash the same with the field on and with `?trip=0` (cover f5579919, forest 633601ea;
  8323 mushrooms on, 0 off).

## 9. Not verified

Frame rate on a phone (no GPU here: ask for the pause menu's FPS readout in the field); whether the ramp reads as
"growing" in motion; the spores' look on a real screen; iOS shader compile of the new program on first sight (it
compiles when the first field comes into view: a possible hitch).

## 10. Rules that must not break

- By z only: `tripAt`, `tripRamp`, `fieldAt` are functions of place; never of time, never `tf-style`.
- No collider: nothing the trip adds goes into `solids` or `tops`; forest and cover colliders are the same with the
  field on and off.
- Off the tread: a cap's edge stays `MUSH_CLEAR` off it at its own size; the tread is never touched.
- Never in the tutorial or with an editor section; nothing that lays the world out imports `tripplan.js`. (`fauna.js` reads it for the animals' behaviour only, through `tripMood`: no spawn of `faunaBetween`'s, no collider; `tests/trip.test.mjs` lists it.)
- The field is land.js's place: every picker lays out what it did before (`pickPlaceAt` and the `pick*` lists) and
  only leaves out what would stand in a field (`inMushroomField`); a new picker reads the `pick*` lists, never the
  world's (`tests/trip.test.mjs` "laid out as before and left out of the world").
- Original's materials are not edited; the mushrooms' material is its own program.

## CLAUDE.md lines as they were before this feature (2026-12-08, verbatim, for `tools/docs_diff.mjs`)

```text
**Headless-testable core** (tests and autopilot depend on it) must not import three.js or touch the DOM: `{util,controls,adapt,ambulance,health,voiceslice,fpsmeter,course,timeofday,boardstyle,styles,menuflow,menumusic,riderload,padnav,rumble,segments,pileup,chatter,tutorial,sectionload,checkpoints}.js`, `rider/{physics,buddy,idle,dims,ragdoll,stepoff}.js`, `world/{land,fauna,passersby,lakeplan,paper,treemetrics,sidewinder,skillplan,brushplan,slowplan,bermjumps,burnplan,meadowcards,vistaplan,sections,sectioncheck}.js`.
```
