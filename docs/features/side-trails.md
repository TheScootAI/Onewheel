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
{ a: 872, b: 1016,      // main trail parameters of the two junctions (a < b)
  seed: 7,              // the weave's phases, where the ledges, rocks and roots fall
  half: 0.45,           // half width of the tread (the main trail's is 0.8)
  weave: 6, wave: 44,   // m: how far and how often it winds
  bulge: 0, vertex: .., // the shape of the base line (see the file)
  drops: 6, dropH: [0.35, 0.55],   // ledges, their height
  rocks: 0.6, roots: 0.4 }         // how full the slots are, how many are roots
```

## The tread and the ground

- Its height `T(u)`: the ground as it lies along the line (the base world's `groundHeight`, without any
  side trail), low-passed over about 5 m of path, so cuts and fills stay small; then ledges are added.
- The ground: `h += (T - h) * w`, `w` 1 across the tread, fading over `SIDE_BLEND` 3.5 m to nothing (a
  bench cut like the main trail's, narrower), times a mask that is 0 within 0.95 m of the main trail's
  centre line and 1 from 3.2 m: **the main tread is never touched**, and since `T` at the ends is the
  main trail's own ground the two meet with no step.
- Width: `out.t` (how far from a tread "as |d| reads on the ordinary trail") is `0.8 + |d| - half`, the
  trail split's own formula. `physics.js` `onTrail` and the terrain's dirt ribbon read `out.t`, so the
  narrow tread rides and paints with no change to either. `out.d` is the side line's on it.
- `dirtDistance` takes the same number: trees, bushes, grass, props, flowers and animals keep off the
  side tread by the rules that keep them off the main one.
- Hooked at the exported wrappers (`groundHeight`, `surfaceHeight`, `dirtDistance`, `obstacleAt`), as an
  editor section is. The base world (`baseGroundHeight` ..., what every picker reads) never sees a side
  trail, so **nothing else in the world moves because of one**, and beyond `SIDE_REACH` of its line the
  exported world is the base world bit for bit (the test hashes it).

## Technical features (existing mechanisms, denser)

- **Ledges** ("drops"): `drops` of them, at least 14 m apart and 14 m from either end. Going down, the
  tread runs flatter for 12 m, then falls `dropH` within 1.2 m of path; the same shape as the main
  trail's drops (`rawProfile`), smaller and closer together. A ledge is a ramp in the surface, never a
  step (`STEP_MAX` 0.3 m is per physics step; the test walks the surface in 5 cm steps).
- **Rocks and roots**: the main trail's obstacle records (`type`, `a`, `b`, `h`, `yaw`: `obstacleAt`'s
  dome and root mat), one slot per 3 m of path against the main trail's 7 m. A rock hugs one edge and
  leaves at least 0.4 m of clean tread on the other; a root mat crosses the whole tread, 5 to 8 cm
  high, to be ridden over. None within 8 m of a junction, or from 4 m above a ledge to 3 m below.
  **Never a minefield: a clean line always exists** (tested).
- They are a list of their own (`sideObstacles`), added to `obstacleAt` for the wheel and drawn by
  `groundcover.js`; **not** in `trailObstacles`, which the pickers and the friends read.

## Who rides it

- **The player**: by steering onto it. A fall on it starts again on it (`respawn`: the nearest point of
  the side line, facing the way of travel), not on a main leg 50 m away.
- **Friends stay on the main trail.** `buddy.js` rides the main line by `s`; a friend on a 0.9 m tread
  with rocks would need its own line-follower and would block the player. They ride round and the group
  meets again at the far junction (the pump circuit's pattern). While the player is on the side trail,
  `nearestTrail` gives the nearest main leg, so the gap the friends read jumps by the length of the loop
  cut off: they see a player far ahead (going up) or behind (going down) and catch up or wait as they
  already do. Nothing in `buddy.js` changes.
- **Traffic and wildlife never on it**: passers-by ride the main line by `s`; animals are not placed
  within 3 m of it.
- **Segments, checkpoints**: read the main trail's `s`. A segment that spans the loop is finished sooner
  by the short cut (open question for the owner). Start at: `?z=860` is 12 m before the bottom fork.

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

## What cannot be verified here

Feel (how hard it is by hand, up or down), frame rate, sound, touch and gamepad: no GPU, no hands.
