# Body collision: the rider hits things too

The owner (2026-12-02): "i can't remember if we fixed this, but i think the collision with objects (rocks,
boulders, trees, etc) is for the board only and not the rider. If either hit things you should fall."

## What collided before

`BoardSim._advance` (`src/rider/physics.js`) tested one thing against solids: the board's footprint, a
`BOARD_R` (0.2 m) circle at the wheel, with no height, against

- every collider's `collide(x, z, r, out)`: trunks (`forest.js`, kind `tree`), rocks, stumps, fallen logs,
  garden boulders and drop stakes (`groundcover.js`, `rock`), cabin walls (`structures.js`, `cabin`), sign
  posts (`signs.js` / `land.js signCollide`, `sign`), the skills features' sign posts (`skills.js`, `sign`),
  landmark solids (`landmarks.js` / `land.js landmarkCollide`, `landmark`), a great lake's dock, boats,
  benches, fire ring and cabin (`greatlake.js` / `lakeplan.js lakeCollide`, `cabin`);
- the boulder gardens' and splits' boulders (`slowplan.js BOULDERS`, every board's own, `rock`);
- a long bridge's rails (`land.js railCollide`, `_railMove`).

The rider's body was tested only against a sign's panel (`c.panel`), and only as the board's own column
(BOARD_R at the board's x, z, from 0.25 to 1.85 m up). Rocks and roots on the tread (`obstacleAt`) and
skills timber are surface, ridden over by the wheel. So a rider carving with the head and hips hanging
out over the side of the trail went straight through a trunk or a boulder the wheel missed.

## What collides now

The board is unchanged (every test above, as it was). After it, `_bodyHit` places the leaning body
(`bodyPoints`, exported) and tests it against every collider at its own height.

**The body** is four circles (`BODY_PARTS`) along the pose `rider.js` solves, from the sim state alone
(`dims.js`: `BODY_LEGS` 1.226 m feet to pelvis, `BODY_CROUCH` 1.15, `SPINE_LEAN` 0.45, `BODY_CHEST` 0.3,
`BODY_HEAD` 0.62; `rider.js` now reads `SPINE_LEAN` from there):

| part | where | radius |
| --- | --- | --- |
| knee | halfway up the legs | 0.12 |
| pelvis | the legs, tipped by `lean` (and the knock's `wobbleRoll`) | 0.18 |
| chest | 0.3 m up the spine, which tips `SPINE_LEAN` of the lean | 0.2 |
| head | 0.62 m up the spine | 0.13 |

The crouch is the pose's own target (carving, landing, a held preload, a stuck landing's absorb), so a
preloaded rider is lower. In the air it is all at the board's height. Every radius is at most BOARD_R and
upright every part is inside the board's column, so **upright nothing changes** (and the pass is skipped).
At full lean (0.62 rad) the hips are about 0.6 m and the head 0.75 m out on the lean's side, which is the
inside of the turn, forward or switch (tested by riding). The rider stands sideways, so the shoulders and
arms lie along the board, which BOARD_R already stands for; the stance's small terms (hips over the toes,
the forward bend, under 0.1 m and opposite) are left out, so goofy is the same.

**Heights.** A collider may have `collideAbove(x, z, r, y, out)`: `collide` counting only what stands above
world height y. Each part asks it at its own centre's height (a dome's crown counts, so the edge of a
rounded rock is generous by a few centimetres). A collider without it is taller than any rider.

| solid | height | from |
| --- | --- | --- |
| trunks, cabin walls, sign posts (2.55 m), skills sign posts | tall | no `collideAbove` |
| landmark solids | tall: an approximation (a tower's guy anchors are low), harmless while nothing of a landmark stands within `LANDMARK_CLEAR` 3 m of the centre line | no `collideAbove` |
| garden / split boulders | the crown, `boulderTall(q)` (1.1 to 1.8 radii, 0.7 an island rock's, 0.75 a flank one's) | `slowplan.js`; `groundcover.js` draws with the same function |
| cover rocks (over 0.5 m) | the scan's height at its scale | `groundcover.js` `tops` |
| stumps | the stump scan's height | `groundcover.js` `tops` (`stumpH`) |
| fallen logs | 2 radii (they lie on the ground) | `groundcover.js` `tops` |
| a steep drop's stakes | 1.15 m | `groundcover.js` `tops` |
| dock posts, dock end, buoy post, beached boat, canoe rack, fire ring, benches | as `greatlake.js` draws them | `lakeplan.js` `solid(x, z, r, top)` |

No placement changed (the cover by inspection: the arrays only grow a parallel one, checked in the browser to match `solids` and be finite; the boulders by a hash): `groundcover.js` keeps a `tops` array parallel to `solids` (no draw from any rng), and
`lakeplan.js` adds a field. `tests/bodycollide.test.mjs` hashes every garden and split boulder.

Not in the body pass, on purpose:
- rocks and roots on the tread (`obstacleAt`), drop lips, skills timber: surface the wheel rides;
- a sign's panel: its own rule as before (the board's column at body height; `SIGN_LANE_CLEAR` is sized for that);
- a long bridge's rails (`RAIL_TOP` 1.07 m): a deliberate omission. The board meets the rail first (RAIL_CRASH,
  the scrape); at full lean the knee (0.47 m) and pelvis (0.74 m) are below the top rail, so a body test there
  would add falls to riding along a deck, which the owner did not ask for;
- brush: soft, never solid.

**What happens.** The deepest hit of any part decides. The board is pushed out with the body (it is one
thing). Into it faster than `BODY_CRASH` (2.4 m/s across it, CRASH_ROCK's figure: a shoulder into a trunk
at 5 mph) is a fall: `crash(kind, v, true)`, cause the solid's own kind (`tree`, `rock`, `sign`, `cabin`,
`landmark`), so health (`CAUSE_FACTOR` 1.0), voices and the rest treat it as hitting that thing; `sim.bodyHit`
is true and `rider.js startFall` stops the upper body against it while the legs and the board carry on
(the board keeps half its speed). Slower is a bump, exactly the board's (`onBump`, speed scrubbed or
bounced). `bodyHits` / `bodyBumps` count them; `bodyCollide = false` turns the pass off. Friends ride
real BoardSims and get the same pass (their ford, rut and wobble exemptions are untouched).

## Measured

2026-12-02, with the body pass on and off:

- Headless, the autopilot over the whole of z 0 to 31200 with the stand-ins the tests can build (signs,
  skills signs, landmarks, great lakes, and the boulders every board has): 8 m/s (97 min) and 11 m/s
  (78 min). 0 body falls and 0 body bumps; every fall the same with the pass off (none at 8, the same 81
  speed wobbles at 11). Full lean reached 0.44 and 0.57 rad.
- Headless, the passers-by harness (a player holding 9 or 11 m/s, two friends with their planned falls,
  1500 s each, about 10 km): 0 body falls or bumps for any of the three.
- The real game (`tools/shotset.cjs`, `t.run` on the game's autopilot at 9 m/s, Low, 150 s from each of
  start, boulders, boulders:2, split, split:2, skill, lake, landmark, mountain, brush, bridge, flow,
  sidewinder, hill, burn: about 13 km with the real forest, cover, cabins and signs): 0 body falls and 0
  body bumps for the player and both friends. Two friend falls (cause `sign`, the board's) happen at the
  same places with the pass off.

Trees are not 6 m from the dirt: `forest.js` lets bark stand about 1.35 m from the centre line
(`TRAIL_HALF_WIDTH + 0.55 + 1.6` trunk radii to the centre), and at full lean the head reaches about 0.87 m
from the board, so a trunk out to about 1.7 m is within reach of a rider on the tread's edge. The zero
counts above are a floor: the autopilot rides the middle.

A forced check in the browser (`?z=600`, a real trunk of 0.51 m radius at the board's left, the board 0.12 m
clear of the bark, lean 0.55 rad held, 5.5 m/s): a fall, cause `tree`, `bodyHit` true, the board still 0.54 m
from the bark; the ragdoll settled (calm 1.9 s after 3 s).

Cost: up to four parts times each collider's `collide` per sim per step while leaning (skipped upright);
not measured with `tools/cpuframe.cjs`.

## Not verifiable here

Feel: whether a near miss with a trunk now reads as fair at speed, and whether a clipped shoulder should
throw a rider at 5 mph or only bump. The autopilot does not carve like a person: it rides the middle of
the tread, so a person cutting the inside of a bend near a trunk will meet this rule more often than any
measurement here shows.

Moved from CLAUDE.md 2026-12-03, full text: Must not break: upright is as before; heights come from the solid's own source (`boulderTall`, cover `tops`, lake `top`), never a second copy; a collider without `collideAbove` counts as tall; tread rocks, sign panels, bridge rails keep their own rules.

Must not break (moved from CLAUDE.md): upright is as before; heights come from the solid's own source (`boulderTall`, cover `tops`, lake `top`).
