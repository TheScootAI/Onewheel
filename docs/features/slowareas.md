# Slow areas: boulder gardens, trail splits, fords

The full write-up (CLAUDE.md's "Slow areas" entry keeps the rules that must not break). Paths are from the repository root.

The owner (2026-11-30): "Need more areas to force a slowdown. Some stream crossings with large flat
rocks to go over. Some sections with boulders to work around, etc. trail splits but each side is only
half as wide."

Then (2026-11-30, after playing it): "For the stream crossing the rocks need to be closer together all the
way across like you could actually ride over them. And I can drive full throttle into them and i just slow
down, but i should crash if I don't go like 12mph or less through it is what I meant. They are areas that
require slowdown, not force slowdown. Same for any other areas you added for slow down spots."

## Require, not force (`SLOW_CRASH`)

- Nothing in a slow area slows a board by itself any more: `ISLAND_DRAG` is gone (the island is off-tread
  ground like any other, `ROLL_OFF`), a ford's riffle has no wade drag (`_water.ford > 0.5`), and a slab
  never knocks (`_meet` returns for a slab unless the jump is held: a bonk).
- Instead `physics.js` `SLOW_CRASH` 6.3 m/s (14.1 mph): on the ground faster than that is a wipe-out,
  cause `'rock'` (the full-body ragdoll, `health.js` damage by speed, factor 1), in a boulder garden (a to
  b, within `BOULDER_REACH` + 1 m of the centre line) and in a ford (the wheel on a slab, or in its water). `'water'` was not used: its
  damage factor is 0.3.
- Why 6.3 and not 5.4: Redwood's default 13 mph peaks at 6.1 m/s down a ford's 12% bank (its throttle
  overshoots); 12 mph cruising peaks at 5.7; 15 mph (6.7) is down every time. The ford and boulder signs say 12 MPH MAX.
- Measured (`tests/slowareas.test.mjs`, every area of z 0 to 31200, both paths of every split): 12 mph
  cruise and Redwood 10 / 13 pass all runs; 15 and 20 mph, cruising or Redwood, fall in every ford and garden.
- **A boulder garden has no speed limit either** (the owner, 2026-11-30: "again, the boulders are forcing me to slow down.  Just let me go through there.  The boulders will make me crash if I can't control myself"): the boulders are solid (run into faster than `CRASH_TREE` is a fall, 'rock') and that is all; its sign says WEAVE THROUGH. Only a ford keeps `SLOW_CRASH`.
- **A split has no speed limit** (the owner, 2026-11-30: "the split is good, but that should not limit me to 12 mph.  it is not even rutty or anything.  it is just making me fall for no reason."): its two narrow paths ride clean at any speed (tested at 15 and 20 mph, both paths); its sign says PICK A SIDE.
- `sim.respawn()` after a fall in one starts `SLOW_BACK` 12 m of trail before it (from a standstill a
  Redwood 15 or 20 would run past the limit inside the area and fall again and again).
- `slowFalls` false (`buddy.js`): the friends are never thrown by it (they ride `V_FORD`, `V_BOULDER`,
  `V_SPLIT`, all under it). Tests riding fast for something else skip slow areas (physics' stretches) or
  set `slowFalls` false (ruts' run-up); `jump.test.mjs`'s Redwood riders pick 10 mph for them.
- Brush runs and ruts are left as they were: the brush's drag is the bushes the wheel ploughs into off
  the line (with its own fall, `BRUSH_CRASH`), and ruts already throw a rider who crosses them fast.

Code: `src/world/slowplan.js` (where, shape, lanes, slabs, boulder collision; no three.js),
`src/world/land.js` (`ordinary` / `bermAllowed` holds, the split's tread in `groundHeight` `out.t`,
the ford's riffle in `waterAt` and its bank in `groundHeight`, the signs `trailSlowSigns`),
`src/rider/physics.js` (boulders, slabs, island drag, `slowSpeed`, `laneOffset`, `trailAim`'s lane
look-ahead, `reset` on the lane), `src/rider/buddy.js`, `src/world/passersby.js`, `src/world/fauna.js`,
`src/world/skillplan.js`, `src/world/groundcover.js` (draws boulders and slabs), `src/world/forest.js`,
`src/world/terrain.js` (paints `out.t`), `src/world/water.js` (a ford reads shallow), `src/world/signs.js`
(third atlas row); `tests/slowareas.test.mjs`. `node tools/where.mjs boulders | split | ford | slowsign`.

## Counts (z 0 to 31200, 43.4 km of trail; measured 2026-11-30)

- Boulder gardens: 8, `a` at s 4914, 6892, 8966, 11756, 14495, 17845, 24088, 27025; 40 to 73 m long.
- Trail splits: 8, `a` at s 5273, 8484, 11376, 12675, 15773, 20736, 25316, 30056; 42 to 81 m whole
  (plus 12 m of taper each end), islands 2.1 to 3.9 m wide.
- Fords: 7 (every stream; rivers keep their bridges), s0 1558, 7781, 10926, 14065, 20259, 23387, 26496;
  riffles 10 to 15 m along the trail, 15 to 25 slabs (11 to 22 in the line).
- Together 23: one every 1.9 km of trail (each kind every 5.4 to 6.2 km). Room is the limit: places,
  steeps, ruts, brush runs, pump tracks and power lines leave about 5 km of 30 free.

## Where (the picker, `slowplan.js`)

Copies brushplan.js: groups of `SLOW_GROUP` 4 place slots, at most one garden and one split each (the
kind there are fewer of so far first), `SLOW_SPACING` 250 m of parameter between footprints, never before
`SLOW_START` 2400. Footprint = `SLOW_LEAD` 30 m (the sign stands `SLOW_SIGN_LEAD` 24 m before the area)
+ area + `SLOW_TAIL` 12 m; every metre of it and `STRAIGHT` 6 m either side bends no tighter than 24 m
(no berm of a real corner lost), the lie of the land under 12% over 4 m, water at least 5 m from the
centre line, no cabin within 30 m, and no signed bend (1/17) within 70 m after it. Kept clear of: a
mountain's zone and pump track, a great lake (280), a Sidewinder (half + 40), a meadow's middle (0.6
half), a river's level tread and bridge (flat + 30), a stream's ford and sign (flat[0] + flat[1] + 12),
a power line's crossing (40), a steep drop (112 m before the lip: friends lead up to it and stop, to 60
after), long steeps (20), rut sections (20), brush runs (20). Reads place records, steep / long steep /
rut / brush records, `landLie`, the curve, `waterAt` and `cabinDistance` only; `groupAt` throws if asked
during a build. Lakes and cabins are allowed (a garden or split along a lake shore).

`ordinary()` takes 1 - `slowHold` (footprint, easing over `SLOW_EASE` 30 m): no rocks, roots, ledges,
kickers or rollers. `bermAllowed` takes `slowCore` (footprint easing over 6 m). `skillplan.js` keeps 12 m
from footprints and from fords (half + 40 / + 30); posts 30 m (`postSpotOk`); animals `blocked` via
`inSlow`; trees `inSlow` (no tree) and `rockDistance` (2 m; bushes 1.2); ground cover 0.25 m off a boulder.

## Boulder gardens

- Corridor first: centre line `corridorAt` = `amp` sin(pi t / `leg` + ph), ramped over the first and
  last leg; `BOULDER_LEG` 10 to 12.5 m, `BOULDER_AMP` 0.8 to 0.95 m (1.6 to 1.9 m swing to swing). At
  7 m/s the worst asks 4.6 m/s^2 of the tread's 6; at 9 m/s 7.6 (a line too fast to hold).
- Boulders `BOULDER_R` 0.35 to 0.7 m (0.7 to 1.4 m across), none nearer the corridor's line than
  `BOULDER_HALF` 0.55 m (a clear line 1.1 m wide by construction; the test samples every 25 cm: >= 1.0),
  0.9 m apart (`BOULDER_GAP`), none past 2.7 m from the centre line. A gate boulder at each swing stands
  0.25 to 0.4 m across the centre line (a slalom: riding the centre line at 7 m/s is a wipe-out at every
  garden), one across the corridor from it, and a scatter (len / 3.5) out to 2.7 m. 18 to 35 per garden.
- Solid: `boulderCollide` (circles), run by every BoardSim after its collider list (`BOULDERS` in a list
  is skipped by the board: `board: false`); faster into one than `CRASH_TREE` 3.2 m/s is cause 'rock',
  slower bounces / stops. In the game the same circles are ground cover `solids` (ragdoll, near misses).
- Drawn: a scanned rock (`rock_moss_set`) sized to the boulder, 1.3 to 1.8 radii tall, sunk a quarter radius.

## Trail splits

- Shape at t m of trail from `a`: fork w = smoothstep over `SPLIT_TAPER` 12 m in and out; each path's
  middle at c = w (island + 0.4), its half width 0.8 - 0.4 w (`SPLIT_HALF` 0.4 when whole), island half
  width `SPLIT_ISLAND` 1.0 to 2.0 m. Symmetric about the centre line.
- `groundHeight`: `out.t` = 0.8 + |ad - c| - rw (the tread distance as the ordinary trail's |d| reads;
  `out.d` stays the true offset). The bench is widened by w * island; the island rises 7 cm in its middle
  (`ISLAND_RISE`, a smooth mound) and keeps the shoulder's lumps. Terrain paints `out.t` (two ribbons),
  `dirtDistance` returns it (grass and ferns on the island), physics' `onTrail` reads it.
- Physics: off the tread on the island (`ROLL_OFF`, grip), nothing more (`ISLAND_DRAG` is gone); too
  fast on the forked paths is a fall (`SLOW_CRASH`).
- 2 to 4 low solid rocks in the island's middle.

## Fords

- Every stream (`fordOf(p)`, kept on the record): water `FORD_LOW` 0.25 m under the tread's level;
  where the trail crosses, the channel spreads along it into a riffle `FORD_HALF` 5 to 8 m either way
  (on `offTrail`, whole within 4 m of the trail, gone by 14); the tread eases down into it at
  `FORD_BANK` 0.12 from its own height (no step) to a gravel bed `FORD_DEEP` 0.08 m under the water; the
  stream's own channel (0.45 deep) is back by `FORD_WIDE` 3 to 6 m off the trail.
- Slabs (since the owner's "closer together all the way across like you could actually ride over them"):
  an unbroken line from bank to bank, `SLAB_LEN` 0.9 to 1.4 m long, `SLAB_WIDE` 1.2 to 1.7 m across, each
  overlapping the last by `SLAB_OVERLAP` 0.45 to 0.55 m (two rims make 0.6, so the top dips 2 to 3 cm
  between two, never to the gravel), middles within `SLAB_STAGGER` 0.1 m of the centre line, turned up to
  0.12 rad. The line runs between the points `SLAB_IN` 0.6 m inside the riffle's ends, found along the
  trail with waterAt's own formula (the stream's line wanders, so the riffle is not centred on s0): there
  the bank is still above the slabs' tops, so the first slab's flat meets the bank coming down to it,
  flush. 11 to 22 in a line, plus 2 to 4 beside it (1.9 to 2.5 m out). Flat tops `SLAB_PROUD` 0.08 m over
  the water, rims rounding off over `SLAB_EDGE` 0.3 m (`slabAt`, on top of the surface).
  Measured on all 7 fords on the centre line and 20 cm either side: dry all the way, the tops dip at most
  3.1 cm, the steepest change 2 cm in 3 cm (the old line left the wheel on the gravel between slabs).
- Physics: no knock from a slab (`_meet`), no wade drag in a riffle; too fast is a fall (`SLOW_CRASH`).
  A wheel off the line in the riffle's gravel is wet (`rough`). Coasting across at 13 mph only plain
  tread's rolling resistance and air slow it on the slabs (under 0.75 m/s^2, tested).
- `bridgeOf` builds no stream bridge any more (17 bridges in 31 km became 10: rivers only).
- Water: `water.js` shows a riffle as at most 0.4 m in from a shore (`FORD_SHORE`): clear, pale tread under it.

## Everybody else

- Followers: `slowSpeed` in `trailSpeed`: `V_FORD` 2.6, `V_BOULDER` 3.6, `V_SPLIT` 5.0 m/s, braking from
  40 m out. Lane: `trailLane(s, pick)` (corridor; a split's path, pick +1 = the +x path = the rider's
  LEFT, tested by riding); `laneOffset` corrects for the lane's curvature like `aimOffset`; `trailAim`
  looks no further than `AIM_LANE` 0.2 / `laneBend`. Main's and the tests' autopilots, `reset` / respawn
  and `Buddy.place` all land on the lane.
- Friends: the lane (eased over 10 m), a split's path by `splitPick` (mostly left, by the split's seed;
  two friends one each), single file in a garden (a friend just ahead of a quicker player keeps ahead), no
  pulling over in or near an area or a ford, no planned fall within 30 m, no water stall in a ford.
  Tested at 10 and 15 mph at every area and ford: nobody falls, nobody left behind.
- Trail traffic keeps out (simplification): no encounter with an area or ford within 240 m (oncoming) /
  500 m ahead, no path through one, no post within 30 m. So nobody is met in a split or a ford.
- Tests whose "off the centre line" now meant a boulder or an island measure `offLine` (helpers.mjs:
  the nearer lane).

## Changes elsewhere it caused (measured, each with its reason in the test)

skills 27 to 26 (bound 25, one per 1.75 km); jump: obstacles in the first 3 km > 50 (was 60), ledges >= 5
(6), long-ride knocks > 280 (370); the first lake's areas moved tests' stretches, hence `SLOW_START` 2400;
skills' random-board test measures lift only within 3.2 m of the feature (a board sent on across the trail
at 23 mph rose 5.2 m/s off the hillside at s 27159, identical before this change).

## Not verified here

Feel (whether 12 mph reads as the right limit with a thumb, whether a fall with no boulder touched feels
fair on a split), frame rate (software GL only), the look on a
phone; sunset Low makes the split's paths faint from the chase camera. Not built: traffic through
splits and fords, a sound of water.

## CLAUDE.md's entry before 2026-11-30 (kept verbatim; `ISLAND_DRAG` is gone: "Require, not force" above)

(the owner: "Need more areas to force a slowdown. Some stream crossings with large flat rocks to go over. Some sections with boulders to work around, etc. trail splits but each side is only half as wide.") Boulder gardens (a weaving corridor 1.1 m wide between solid boulders), splits (two 0.8 m paths round an island), fords (every stream: a shallow riffle with stepping slabs; rivers keep bridges). `world/slowplan.js`, `land.js` (`out.t`, the riffle), `physics.js` (`BOULDERS`, `slabAt`, `ISLAND_DRAG`, `slowSpeed`, `laneOffset`), `groundcover.js`, `signs.js`; `tests/slowareas.test.mjs`.
Must not break: pickers read records only (like brush); `out.d` stays the true offset, `out.t` is tread distance; anything that puts a body on the trail goes through `trailLane` (centre line is a boulder or an island there); followers' left path is `pick` +1 (tested by riding).
