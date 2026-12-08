# Mushroom trip

Phase 1 of `docs/handoff/mushroom-trip-design.md` (the approved design; read it for the later phases): the field,
drawn in the launch style. The look change to Low-poly, the giant mushrooms on the trees' colliders and the talk are
phases 2 to 4 and are **not built**.

## 1. The owner's words (2026-12-08, verbatim)

1. "can you add a mushroom field for them to ride through?  I am thinking that they ride through the mushroom
   field and the art style changes to the low poly one as they ride through and then they are in the low poly
   world for the next couple of miles and are all talking about the trip they are on."
2. "You were doing it with the Journey art style before"
3. "the mushrooms should be normal size as they enter it and then as it switches to the low poly version they
   are HUGE mushrooms all around them."
4. "And yes the dialog never mentions they did drugs, just they are finding it trippy and such."

The owner approved all the design's defaults (its questions 1 to 8): a partial first version; giants where the
trees stood; the first about 4.5 km of trail in, then about every 17 km; the end after about 2 miles with a
mirrored exit; solo gets one line, another launch style gets field, giants and talk with no look change for now;
the "my wife" conversation cut; a harder edge if too heavy; and the removed styles' CLAUDE.md entries moved to
`art-styles-plan.md` to make room for this one.

## 2. A trip

A record in trail parameter (= z), `world/tripplan.js` `trailTrips(s0, s1)`:

```
a0 ...... f0 . g . f1 ...... b . b1 ............................ x0 . e . x1 ...... e0
small mushrooms   gate        grove   the trip (TRACE scatter)       exit      field, shrinking
```

| Constant | Value | What |
| --- | --- | --- |
| `FIELD` | 160 m of trail | a0 to the gate g (and e to e0) |
| `FRONT` | 120 m of trail | the entry band f0..f1 centred on g; the exit band x0..x1 on e |
| `GROVE` | 300 m of trail | g to b: the field whole (later: the giant grove) |
| `TRIP_LEN` | 3200 m of trail | g to e ("the next couple of miles") |
| `TRACE` | 0.12 | the field's share between the grove (+60 m) and the exit band |
| `FIELD_WIDE` / `FIELD_EDGE` | 38 / 72 m | across the trail: whole to, gone by (wobble 14 m) |
| `TRIP_SPAN` | 12480 (24 slots) | a group: one trip at most |
| `TRIP_FIRST` | 3000 | group 0 looks from here on |

Measured (`node tools/where.mjs trip`, z 0 to 31200, 43.4 km of trail): **3** trips, a0 at **3120**, 17364,
29844 (spacing 12480 to 14244 of z, about 17 to 20 km of trail). The first: a0 3120 (3.95 km of trail in), gate
3252, grove to 3529, exit 5475, end 5615; it covers the great lake (3640) and the Sidewinder (4020 to 4780). To
80 km of z: 7 (3120, 17364, 29844, 39042, 54804, 64008, 79764).

Functions (all by z, nothing in time): `tripAt(z)` the look share (0..1, the bands); `tripRamp(z)` the size ramp
(a0 to g up, 1 to e, down to e0); `mushroomScale(z, grow)`; `fieldAt(x, z)` how thick; `fieldAlong(z)` on the centre
line; `tripState(z)` `{ trip, phase, t, ramp, field }` for the talk later; `tripZone(s, margin)`;
`tripMushrooms(x0, z0, cell, { density, grow })` the mushrooms of a cover cell; `setTripDebug`.

## 3. The picker

A copy of `burnplan.js`'s pattern. Reads place records, `trailBrush`, `trailBurns`, `trailVistas`,
`trailRollVistas` and `grandHillZones()`; never the ground. Nothing in the world reads it: only `groundcover.js`,
`mushrooms.js`, `checkpoints.js`, `segments.js`, `main.js` (the `?trip=` knob) and `tools/where.mjs`
(`tests/trip.test.mjs` holds the list). A new `PLACE_ORDER` type was rejected: it would move every feature.

- **Hard** (the field and the entry band, a0 to f1, only): a mountain's zone and pump track, a great lake, a
  Sidewinder, a meadow, a cabin, a stream / lake / river (its half and 10 m), a long bridge, a brush run, a burn, a
  grand hill, a vista or long view. The grove and the trip run over whatever is there.
- **Group 0** takes the earliest clear site from `TRIP_FIRST`; any other group the first clear site from a seeded
  place in its window, wrapping round. a0 is looked for in the group's first half only (to `G0 + TRIP_SPAN / 2 -
  1000`), so the whole trip ends inside its group and the hard lists only ever ask the burn group the forest
  needs there anyway.
- **Cost of a layout**: the hard lists are built per 520 m chunk, lazily, and the burns are asked per burn group
  (`BURN_SPAN`), never the next one's. With the burns' group warm (as the forest leaves it): group 0 in 2 ms,
  group 1 in 8 ms, group 2 in 17 ms (node, desktop). Cold, the burns' own scans dominate (0.5 to 1.1 s a burn
  group), which the forest pays at the same place without the trip.
- **Never** in the tutorial's field (`tutorialField()`), with an editor section (`getSection()`), or with
  `?trip=0`: asked at query time, the cached layout is the base world's (`base*` functions).
- **`?trip=1`** (main.js, beside `setCourse`, before anything samples): one trip whose a0 is 40 m past the start
  (`?z=`, else the trailhead) instead of the world's own. `?trip=0`: none. `?tripscale=<n>`: `quality.tripScale`,
  the ramp's top (default `TRIP_GROW` 2).
- Start at: `{ id: 'trip', label: 'Mushroom trip', at: a0 }` (`?start=trip:1`); a segment "Mushroom field" over
  a0 to b (the whole trip is 3.2 km, over the segments' 1700 m limit).

## 4. The mushrooms

`world/mushrooms.js`: three kinds, one mushroom each, 1 m tall at the origin (the instance scale is its height):
0 a red cap with pale spots, 1 a fat tan bolete, 2 a slender violet cone that glows a little (emissive from a
per-vertex `aMush.x`). Cap radius per metre of height: `MUSH_CAP` [0.42, 0.5, 0.32]. Spots are a jittered lattice
in the cap's own space in the fragment shader (fixed to the cap). Triangles: 72 (paper: 36) a mushroom.

- **Placement** (`tripMushrooms`, pure): up to 30 tries a 12 m cell times the field's share times the preset's
  cover density, two in three within a metre of the one before (clumps), 40% of the rest moved into the 2.2 m band
  beside the tread. Each kept with the chance `fieldAt(x, z)` and dropped if its cap at its own size would come
  within `MUSH_CLEAR` 0.1 m of the tread. None on a burn's char (`fieldAt` times 1 - `burnAt`): a burn can lie in
  a later trip's grove or zone (measured: the trips at 17364, 29844, 54804, 64008, 79764 each hold one), never in
  its field (the hard list), and its few hope flowers stand alone. `groundcover.js` then keeps them out of water, yards, signs, landmarks,
  skills features, brush runs and boulders (its `clear`). Their own stream of numbers: no draw from the cell's
  `rng`, `vrng` or `mrng`, nothing in `solids` or `tops`.
- **Sizes**: `MUSH_H` 8 to 20 cm where the field begins, times `mushroomScale` (up to `TRIP_GROW` 2 at the gate;
  the size ramp `tripRamp` runs a0 to the gate, the look band `tripAt` f0 to f1 round it: both from the one record):
  8 to 40 cm, "normal size", no collider (as flowers and ferns). Each one's size is fixed by where it stands,
  never by time. The HUGE ones come with the Low-poly phases, on the trees' colliders. `?tripscale=30` previews a
  bigger ramp (still no collider: a preview only; the tread clearance holds at the bigger size).
- **The plants they replace**: grass, flowers and ferns go with the chance `MUSH_REPLACE` 0.55 times `fieldAt`,
  by a hash of where (as the burn's), so nothing else moves.
- **Drawn**: one instanced layer per kind (`mush0..2`), ranked like the plants (they never appear in a wave),
  shrinking at the edge of their range `MUSH_REACH` (0.55 of the cover range, at most 48 m), cap `MUSH_LAYER_CAP`
  900 each (times the cover density). No shadows. One material, `ow-mushroom` (Lambert, vertex colours).
- **The zone** (past the grove to the exit band): a `TRACE` scatter, so the 3.2 km keep a mark; over the great lake's
  shore and the Sidewinder's granite too (kept out of the water by `clear`). The exit band and the field after it
  mirror the entry: more and bigger to e, smaller and fewer to e0.
- **Per style**: Original the natural reds and tans, smooth; Cartoon and Pixar the same shapes, brighter ('vivid');
  Low-poly 5-sided caps, 4-sided stalks, flat-shaded ('paper'). All are new programs: Original's shader text is
  not touched (`tests/original-shader.test.mjs`).
- **Spores**: `Spores`, one `Points` draw of 320 motes on a 36 m world grid wrapped round the camera, 0.2 to 3.4 m
  over the ground under the camera, drifting slowly, additive, fading with distance; strength `fieldAlong` at the
  camera (by place, never eased in time); hidden outside a field.

## 5. The look (not built)

Phase 2 (design section 1 A). Nothing here changes the style: `tf-style` is never read or written.

## 6. The talk (not built)

Phase 3 (design section 3): `TRIP_LINES`, the banned-word scan, `CONVO_ZONE`. The third conversation ("Nobody tells
my wife about the giant mushrooms") was cut by the owner's answer to question 6.

## 6a. The animals (built)

The owner (2026-12-08, verbatim): "When they are on their trip there should be more animals and they should run along sise of them rather than away from them.  It is a good vibe trip!"

`fauna.js` reads the trip through one adapter, `tripMood(z)` (= `tripAt(z)`): about 3.5 times the animals, nothing
scary, none frightened or heard; near the player they come to the trail and run along 2 to 4.8 m out on either side
at the player's speed (up to the species' real top speed), and drift off (slow, stop, watch) after a while, as the
exit band lets the world go, or when the player stops. No collider, no sound. Details and measurements:
`wildlife.md` "On the mushroom trip"; `tests/tripfauna.test.mjs`.

## 7. Cost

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
- Never in the tutorial or with an editor section; nothing in the world imports `tripplan.js`. (`fauna.js` reads it for the animals' behaviour only, through `tripMood`: no spawn of `faunaBetween`'s, no collider; `tests/trip.test.mjs` lists it.)
- Original's materials are not edited; the mushrooms' material is its own program.

## CLAUDE.md lines as they were before this feature (2026-12-08, verbatim, for `tools/docs_diff.mjs`)

```text
**Headless-testable core** (tests and autopilot depend on it) must not import three.js or touch the DOM: `{util,controls,adapt,ambulance,health,voiceslice,fpsmeter,course,timeofday,boardstyle,styles,menuflow,menumusic,riderload,padnav,rumble,segments,pileup,chatter,tutorial,sectionload,checkpoints}.js`, `rider/{physics,buddy,idle,dims,ragdoll,stepoff}.js`, `world/{land,fauna,passersby,lakeplan,paper,treemetrics,sidewinder,skillplan,brushplan,slowplan,bermjumps,burnplan,meadowcards,vistaplan,sections,sectioncheck}.js`.
```
