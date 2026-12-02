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
| trunks, cabin walls, sign posts (2.55 m), skills sign posts, landmark solids | tall | no `collideAbove` |
| garden / split boulders | the crown, `boulderTall(q)` (1.1 to 1.8 radii, 0.7 an island rock's, 0.75 a flank one's) | `slowplan.js`; `groundcover.js` draws with the same function |
| cover rocks (over 0.5 m) | the scan's height at its scale | `groundcover.js` `tops` |
| stumps | the stump scan's height | `groundcover.js` `tops` (`stumpH`) |
| fallen logs | 2 radii (they lie on the ground) | `groundcover.js` `tops` |
| a steep drop's stakes | 1.15 m | `groundcover.js` `tops` |
| dock posts, dock end, buoy post, beached boat, canoe rack, fire ring, benches | as `greatlake.js` draws them | `lakeplan.js` `solid(x, z, r, top)` |

No placement changed: `groundcover.js` keeps a `tops` array parallel to `solids` (no draw from any rng), and
`lakeplan.js` adds a field. `tests/bodycollide.test.mjs` hashes every garden and split boulder.

Not in the body pass, on purpose:
- rocks and roots on the tread (`obstacleAt`), drop lips, skills timber: surface the wheel rides;
- a sign's panel: its own rule as before (the board's column at body height; `SIGN_LANE_CLEAR` is sized for that);
- a long bridge's rails: the board meets the rail first; a body leaning over it is over its top (1 m);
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

## Not verifiable here

Feel: whether a near miss with a trunk now reads as fair at speed, and whether a clipped shoulder should
throw a rider at 5 mph or only bump. The autopilot does not carve like a person: it rides the middle of
the tread, so a person cutting the inside of a bend near a trunk will meet this rule more often than any
measurement here shows.
