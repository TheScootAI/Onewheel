# Side trails

The owner (2026-12-10): "I want to add some side trails.  These would be much more technical trails.  Narrower, more drops and rocks and roots.  Real windy.  They could be in spots where it would connect to parts of the main trail.   TO test it try adding one around 873m that goes up the hill and connects to the trail at the top around 1024m.  It is fine if it is only ridable going down versus up.  Try it and we can adjust"

A side trail is a second ride line: a narrow, winding, technical tread that leaves the main trail at one
point and rejoins it at another. Nothing forces a rider onto it: it is dirt on the ground, a Y at each
end and a brown SIDE TRAIL sign before each Y. Riding onto it is steering onto it.

Code: `src/world/sidetrailplan.js` (pure: the list, the line, the tread, its ledges, rocks, roots and
signs), thin hooks in `land.js` (the exported wrappers only), `physics.js` `respawn`, `groundcover.js`
(the rocks and roots drawn), `signs.js` (the SIDE TRAIL face), `forest.js` / `fauna.js` / `passersby.js`
(keep off it). Test: `tests/sidetrail.test.mjs`. Tool: `node tools/where.mjs sidetrail`.

## What "873 m" and "1024 m" are

The pause screen's build line reads `z 873 m` (`main.js`: `BUILD_TEXT + ' · z ' + Math.round(trailS())`):
the owner's numbers are the trail parameter `s` (= world z), not metres ridden. Both readings were checked:

| reading | bottom | top | what the land does |
| --- | --- | --- | --- |
| metres ridden from the start (the HUD's distance, `trailLength`) | 873 m = z 796 | 1024 m = z 889 | level approach (tread -5.6 m) to the first metres of the climb (+1.5 m): no hill, no top |
| z (the pause screen's `z ... m`) | z 873: the hairpin at the foot of the first mountain (x 42, tread -1.7 m) | z 1024: the level crest (x 60, tread +32.4 m) | the mountain's face: 34 m of climb. The main trail swings out to x -118 and back between the two (about 370 m of trail) |

So the test trail runs up the open face of the mountain of slot 2 (s0 1040) between its first hairpin and
its crest, inside the loop the main trail makes: a short cut straight up, or the fun way down.

## The line

World z is the main trail's parameter, and a side trail's too: its centre line is `x = X(z)` for z from
`a` to `b` (its two junctions, main trail parameters).

- At each end the line is tangent to the main trail (same x, same dx/dz), so each fork is a Y: at `a` the
  side trail carries straight on where the main trail bends; at `b` it sweeps in beside it.
- Between: a cubic through both ends plus `bulge` (how far it swings out, m) plus a weave of two sines
  (`weave` m, `wave` m long, phases from `seed`), faded to nothing at the ends. Tightest bend is checked
  (`minRadius`): the main trail's ordinary bends are 15 m and wider, a side trail's about 4 to 6 m.
- Metres along it (`u`, from `a`) come from a table (0.25 m of z a step): "so many metres along" is
  always `u`, never z (a metre of z is up to three of side trail).

`SIDE_TRAILS` (the list; `setSideTrails(list)` replaces it, `[]` turns them off) holds one record each:

```js
{ a: 872, b: 1024,      // main trail parameters of the two junctions (a < b): all an entry must have
  seed: 7,              // the weave's phases, where the ledges, rocks and roots fall
  half: 0.45,           // half width of the tread (the main trail's is 0.8)
  weave: 5.5, wave: 34, // m: how far it winds either side, and the length of one wind (m of z)
  turn: 0.12,           // how hard it bends off the main trail at each fork (dx/dz per m of z)
  bulge: 0,             // m the middle swings out toward +x
  drops: 7, dropH: [0.35, 0.55],   // ledges, their heights
  rocks: 0.7, roots: 0.4 }         // how full the 2.5 m slots are, the share that are root mats
```

`sideTrailProblems(info)` says why an entry cannot stand where it is (below); the test runs it on every
entry, and `node tools/where.mjs sidetrail` prints each one's numbers.

**The test trail as built** (`where.mjs sidetrail`): z 872 to 1024, 188 m of path against 381 m of main
trail, 34.4 m of climb (18% on average; its steepest 2 m is 65%, over a ledge), tightest bend 3.75 m,
7 ledges, 26 rocks, 9 root mats. It leaves the foot hairpin straight on where the main trail bends
right, winds up the open face about x 35 to 47, and sweeps right on the crest to join the main trail
beside the hairpin sign at z 1022.

## The tread and the ground

- The mouth: at each junction the tread is `MOUTH_HALF` 0.8 m to the side (the main trail's width) and
  narrows to the trail's own `half` between 6 and 18 m of path (`halfAt`), so the fork reads as a Y.
  Rocks and roots keep to the trail's own width.
- Its height `T(u)`: the ground as it lies along the line (the base world's `groundHeight`, without any
  side trail), low-passed over about 5 m of path, so cuts and fills stay small; then ledges are added.
- The ground: `h += (T - h) * w`, `w` 1 across the tread, fading over `SIDE_BLEND` 3.5 m to nothing (a
  bench cut like the main trail's, narrower), times a mask that is 0 within 0.95 m of the main trail's
  centre line and 1 from 3.2 m: **the main tread is never touched**, and since `T` at the ends is the
  main trail's own ground the two meet with no step.
- Width: `out.t` (how far from a tread "as |d| reads on the ordinary trail") is `0.8 + |d| - half`, the
  trail split's own formula. `physics.js` `onTrail` and the terrain's dirt ribbon read `out.t`, so the
  narrow tread rides and paints with no change to either. `out.d` is the side line's on it.
- `dirtDistance` takes the same number less `VEG_CLEAR` 0.3 m: trees, bushes, grass, props, flowers and
  animals keep off the side tread by the rules that keep them off the main one, 0.3 m further out (a
  rider's body is as wide on a narrow tread).
- Hooked at the exported wrappers (`groundHeight`, `surfaceHeight`, `dirtDistance`, `obstacleAt`), as an
  editor section is. The base world (`baseGroundHeight` ..., what every picker reads) never sees a side
  trail, so **nothing else in the world moves because of one**, and beyond `SIDE_REACH` of its line the
  exported world is the base world bit for bit (the test hashes it).

## Technical features (existing mechanisms, denser)

- **Ledges** ("drops"): `drops` of them, 14 m or more from either fork. Going down, the
  tread runs flatter for 9 m, then falls `dropH` within 1.2 m of path; the same shape as the main
  trail's drops (`rawProfile`), smaller and closer together. A ledge is a ramp in the surface, never a
  step (`STEP_MAX` 0.3 m is per physics step; the test walks the surface in 5 cm steps). The terrain mesh
  (1 m vertices) cannot show a 1.2 m fall, so `groundcover.js` lays a short log across the tread just
  below each lip, as it does on the main trail's drops (a look only).
- **Rocks and roots**: the main trail's obstacle records (`type`, `a`, `b`, `h`, `yaw`: `obstacleAt`'s
  dome and root mat), one slot per 2.5 m of path against the main trail's 7 m. A rock hugs one edge (alternate
  edges: a slalom) and leaves at least `CLEAN` 0.42 m of clean tread on the other; a root mat crosses the whole tread, 5 to 8 cm
  high, to be ridden over. None within 8 m of a junction, or from 4 m above a ledge to 3 m below.
  **Never a minefield: a clean line always exists** (tested).
- They are a list of their own (`sideObstacles`), added to `obstacleAt` for the wheel and drawn by
  `groundcover.js`; **not** in `trailObstacles`, which the pickers and the friends read.

## Who rides it

- **The player**: by steering onto it. A fall on it starts again on it (`respawn`: the nearest point of
  the side line, facing the way of travel), not on a main leg 50 m away. The restart moves back
  along the line, off a ledge and its landing (`sideRestart`), so a fall on a ledge is not followed by
  another; within 3 m of the main trail (the forks) the restart is the main trail's.
- **Only on the endless trail**: on the Sidewinder course and in the tutorial's field there are none
  (`away()` in `sidetrailplan.js`).
- **Friends stay on the main trail.** `buddy.js` rides the main line by `s`; a friend on a 0.9 m tread
  with rocks would need its own line-follower and would block the player. They ride round and the group
  meets again at the far junction (the pump circuit's pattern). While the player is on the side trail,
  `nearestTrail` gives the nearest main leg, so the gap the friends read jumps by the length of the loop
  cut off: they see a player far ahead (going up) or behind (going down) and catch up or wait as they
  already do. Nothing in `buddy.js` changes. Tested: the player up the side trail with two friends,
  nobody falls, the friends never leave the main trail.
  **Superseded 2026-12-10** (the owner: "i was riding and the other riders suddenly appeared in front of me all
  stopped and I crashed into them"): that jump was the bug. Riding the test trail down, at z 950 the nearest leg changed
  and both friends read the player more than `TOO_FAR` (420 m) away, and were both put 5 and 8.5 m "in front" of them,
  standing on the tread. Now `buddy.js` `playerTrail` reads a player on a side trail at the same share of the main trail
  between the junctions as they have ridden of the side trail (a table per trail; eased in over `SIDE_EASE` 20 m from
  each fork and from 3 to 10 m off the main line, where the two run side by side): at most 3.2 m of main trail per 0.5 m
  of side trail, never backwards. `friends.md` "Never stood in your way"; `tests/friendstop.test.mjs`.
- **Traffic and wildlife never on it**: passers-by ride the main line by `s`; animals are not placed
  within 3 m of it.
- **Segments**: read the main trail's `s`, and the side trail cuts 193 m off "Mountain 1" (z 780 to
  1300). So a run on a side trail (more than 3 m from the main tread) voids the open segments
  (`main.js` `stepSegments`, `segments.voidAll()`): no best time by the short cut.
- **Checkpoints**: none of its own. `?z=860` starts 12 m before the bottom fork.

## Rules a side trail must keep (`sideTrailProblems(t)`, tested for every entry)

Clear of water, cabins, landmarks, lookouts and sign posts; never crosses the main trail between its
junctions (at least 6 m from it once 12 m along from either end); tightest bend 3.5 m or wider; grade
along the path within the editor's `SECTION_GRADE_WARN` 1.07 (the owner climbed 18 m over 30 m); only
where the main trail under both junctions is ordinary trail or a mountain's zigzag (no pump track, flow
section, lake, bridge, slow area, steep, rut section or grand hill within reach).

## The editor

A side trail is the base world's, like a grand hill: `secThings` lists each (`the side trail at ...`) so
no sculpt goes through one, and a section's validation is unchanged (the test trail stands on a mountain,
which is never sculpted anyway).

## Cost

One table per side trail (about 600 samples), built the first time anything asks near it. Outside its
bounding box the hook is two comparisons. No new mesh for the tread (the terrain's own), no downloads;
the SIDE TRAIL face is one small canvas, its rocks and roots are instances of the meshes already drawn.

## How it rides (the line follower in the test; the board with tail drag on, rocks and wobble on)

| | result (asserted by `tests/sidetrail.test.mjs` on the built trail) |
| --- | --- |
| down at 6, 8, 10 mph | to the bottom fork, on the tread all the way, no fall |
| down at 17 mph | the line is lost (a fall, a stop, or off the tread) |
| up at 9 mph | climbs it |

Measured once on an earlier build (five ledges, smaller rocks; not re-measured): down at 13 mph got down
but left the tread in the bends; up at 5 mph stalled on the first ledge.

A follower rides the middle of the tread exactly; a hand will not. Expect it to be harder than the table.

## Open questions for the owner

- Too easy or too hard? The knobs are per trail: `half`, `weave` / `wave`, `drops` / `dropH`, `rocks` / `roots`.
- Should the side trail be a timed segment of its own? Now a run on it only voids the main trail's open segments.
- To ride it DOWN from a start: `?z=1034` is just past the top fork, facing up the trail; turn round
  (or ride switch) and the SIDE TRAIL sign faces you. A "Start at: Side trail" checkpoint is not built.
- The friends ride round. Following the player onto it is possible later (a line follower for `buddy.js`).

## What cannot be verified here

Feel (how hard it is by hand, up or down), frame rate, sound, touch and gamepad: no GPU, no hands.
