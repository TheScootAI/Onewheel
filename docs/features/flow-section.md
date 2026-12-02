# Flow sections

The full write-up (CLAUDE.md's "Flow sections" entry keeps the rules that must not break). Paths are from the repository root.

The owner (2026-12-02): "Another good couple of features would be for a section to have like 8-10 high berms
alternating on either side of the trail so you can ride up one, turn, ride down and back up the other side.  It is
very flowy."

So a flow section is a stretch where the trail snakes left, right, left, right through a row of tall berms: ride up a
wall, turn on it, come down, cross the tread and ride up the next one on the other side. Nine walls of 1.40 m (the
ordinary trail's tallest is 1.21 m, a pump track's 1.22), each on a bend of 18 to 19 m that turns the trail 42 to 50
degrees, 25 to 28 m of trail from one apex to the next, on a smooth tread with nothing else on it. The first begins
0.58 km of trail in.

Code: `src/world/land.js` "Flow sections" (`FLOW_LIST`, `flowLineOf`, `flowTrail`, `flowRec`, `flowBase`, `flowHold`,
`flowOpen`, `flowZones`, `inFlow`, `trailFlows`, `trailFlowSigns`, `setFlowSections`; `lieX` in `smoothBase`; the
`flowAt` lines in `trailX` / `trailDX`, `ordinaryOwn`, `rawProfile`, `bermHeightFor`, `bermAllowed`, `makeObstacle`,
`treeDensity`, `makeSteep`, `makeLong`, `makeRutSec`), `src/world/signs.js` (the FLOW SECTION sign), `src/world/skillplan.js`,
`src/world/slowplan.js`, `src/world/brushplan.js`, `src/world/burnplan.js` (keep off the zones; the displaced skills
feature counted, unplaced), `src/world/passersby.js` (`slowAround`: no traffic, nobody standing), `src/checkpoints.js`
("Flow section"), `src/segments.js` ("Flow section"), `tools/where.mjs` (`flow`); test `tests/flow.test.mjs`.

## Where (measured 2026-12-02, `node tools/where.mjs flow --to 66000`)

| | zone (z = trail parameter) | trail | walls | tightest bend | tread, end to end |
| --- | --- | --- | --- | --- | --- |
| 1 | 522 to 774 (meadow 1, before the first mountain; 0.58 km of trail in) | 266 m | 9 x 1.40 m | 17.9 m | falls 4.9 m (-1.8 %) |
| 2 | 44106 to 44355 (meadow 85; 57.7 km of trail in) | 273 m | 9 x 1.40 m | 18.3 m | climbs 6.5 m (+2.4 %) |

In z 0 to 31200 (43.4 km of trail) there is **one**. On the Sidewinder ride there is none before the second (its own
Sidewinder stands in slots 1 and 2, the first section's place). `?start=flow`, `?start=flow:2`.

### Why only there, and why a list

- **The trail is packed.** A section needs about 250 m of the trail parameter with nothing on the tread. Scanned over
  z 0 to 66000 on both courses, against every place (but a meadow's open ground), landmark, steep drop, long steep, rut
  section, pump track, grand hill, brush run, boulder garden, split, ford, bridge and Sidewinder: the only windows of
  250 m and more are meadow slots before a mountain, 401 to 790 (389 m), 44094 to 44412 (318 m) and 56639 to 56950
  (311 m). Nothing else in the first 31 km is longer than 200 m (19129 to 19329, which has its meadow's barn in the
  middle and a long steep beginning where it ends).
- **What a second one inside 31 km would cost** (not done: the owner asked for each of these): meadow 49 (z 25394 to
  25750, 356 m) if the steep drop at 25556 went; meadow 37 (z 19129 to 19329, 200 m) only as 5 or 6 berms, with its
  barn gone, and friends braking inside it for the long steep that begins where it ends. The third window (56639) has
  its meadow's barn 56 m in: a section there is 7 berms after the barn, or 9 with the barn gone. Not built.
- **`FLOW_LIST` is a list of numbers, not a picker** (as `HILL_LIST`, and for the same reason). A section changes the
  trail's own line (`trailX`), which every picker reads: the steep drops', long steeps', ruts', slow areas', skills' and
  berm jumps' pickers read the curve and `smoothBase`, the berm and sign tables the curvature. A picker for flow sections
  that read any of them would be read back by them. So the bounds are numbers, found by the scan above, and each site's
  line parameters were searched for offline (below). A fixed grid of candidate slots was asked for; the grid would have
  one occupied cell in 31 km, and the rule that fills it would be this list.
- **What stood in a zone goes** (`tests/flow.test.mjs` holds the whole list): the ordinary trail's own berms there (2 in
  each zone: 0.81 and 1.21 m at 582 and 674; 44190 and 44221) and their berm jumps (2 and 1: 582, 674; 44230), rocks and
  roots (18 and 6), a ledge (none; 44182), a kicker (651), one sharp-bend sign (645; none) and one skills feature (the
  seesaw at 617, which was the first of the ride: the first is now the seesaw at 1883; the log at 44282). The skills
  feature is a snapshot in `FLOW_LIST` (`skill`; `skillSw` on the Sidewinder ride, whose features are numbered from one
  fewer: a drop at 44274): `skillplan.js` counts it, unplaced, so every later feature is the kind and the place it was.
  In z 0 to 31200: berms 146 to 153 (9 new, 2 gone), berm jumps 29 to 27, skills features 22 to 21, sharp-bend signs
  84 to 83, obstacles on the tread 18 fewer.
- **Nothing else moves, and the ground outside a zone is byte for byte the same** (the test runs the world with and
  without the sections, `setFlowSections(false)`, on both courses in processes of their own, z 0 to 66000: 29 lists,
  and 27,000 samples of the tread, the berm table, the ground 4 and 30 m either side and the tree density). Three
  things make that so: the line is the wander's own point and heading at both ends; the lie of the land (`smoothBase`,
  which averages 40 m either way along the trail) is read along the wander inside a zone (`lieX`), so a tread 40 m
  outside one does not feel the S; and the zone's own hold, evened tread and walls all begin `FLOW_EDGE` 2.5 m inside
  it (the profile is a curve through samples a metre apart: the tread just outside reads the two inside).

## The line (`flowLineOf`)

Designed by its curvature, so every bend is as tight as it is meant to be whichever way the trail is heading (the first
version was a sine of z added to the wander's long sweep, as a pump track's S is: where the sweep runs 50 degrees off
the z axis its bends came out between 13 and 44 m, and the ramps at the ends had bends of 6.6 m). From the wander's own
point and heading at `a` the heading turns, per metre of trail `u`, at

    k0 + k1 * t + (1 / R) * env * sin(2 pi u / P + ph)

(`t` from -1 at `a` to 1 at `b` along z; `env` 0 at both ends and 1 from `fade` m of z inside them). `k0` and `k1` are
solved for (Newton, two unknowns) so the line arrives on the wander's point and heading at `b` to within a nanometre:
the long turn the wander makes across the zone is spread evenly along it, and the S swings about that. Integrated in
5 cm steps into tables of x and dx/dz on a 0.5 m grid of z; `trailX` / `trailDX` read a cubic through them and its own
slope, so the two agree exactly.

`P` (m of trail per full S: two berms), `R`, `ph` and `fade` were searched for per site (17 x 6 x 3 x 16 = 4,900
lines each) for: no bend tighter than 17.7 m; 8 to 10 bends of 30 degrees and more, alternating; no part bend left at
either end; the weakest bend as strong as may be. Both sites took `P` 53, `R` 18.5, `ph` 3 pi / 8 (`fade` 28 and 20):

| | bends (radius at the apex, m) | each turns (degrees) | apex to apex (m of trail) | a wall (m of trail) |
| --- | --- | --- | --- | --- |
| 1 | 19.4 17.9 18.9 18.3 18.4 18.8 18.0 19.3 18.4 | 42 to 50 | 25.2 to 26.8 | 27 to 33 |
| 2 | 18.5 18.5 18.6 18.4 18.5 18.4 18.6 18.3 18.6 | 47 to 48 | 25.6 to 27.6 | 28 to 29 |

`FLOW_RADIUS` 17.6 m is the pump tracks' rule (`SIGN_RADIUS` is 16.5): no warning sign in a section, and `trailSpeed`
stays Infinity, so friends and autopilots ride it like ordinary trail. Tighter bends would need the banked wall to be
part of the speed law, which is defined on the flat tread (`docs/features/berms-pump-tracks.md`, "The sign decision").

## The walls

They are ordinary berms: `makeBermChunk` finds each bend from the curvature as it does everywhere, and
`bermHeightFor` gives every bend of a section that turns 17 degrees and more `FLOW_BERM` 1.40 m. So the cross-section
(crest 2.7 m from the centre line, 3.3 m down the back), the dirt's colour and pale lip (`terrain.js` `aBerm`), the
bank law in the physics, the grass and trees kept off (`dirtDistance`) and the animals (`fauna.js` `blocked`) are the
berms' own: no new surface law, no new mesh.

- **Height: 1.40 m, and why not more.** A wall rises no faster than `BERM_RATE` (0.97 m in 9 m as a mean; the
  smoothstep's steepest is 1.5 times that), so a 1.40 m wall takes 13 m of trail to grow and 13 to die away, and a bend
  here is 28 m of wall between two crossovers: measured, each wall stands within 5 % of its full height for 6 to 8 m
  of trail about the apex, over 1.0 m for 12 to 13 m and over 0.7 m for 16 to 17 m, of a bend whose tight part
  (tighter than 45 m) is 17 to 19 m. The owner said of the ordinary berms "they do not go through the curve far
  enough": if these feel the same, the levers are fewer, longer bends (`P` 57 to 60 gives 8 walls of 29 to 30 m, each full
  for 1 to 4 m longer) or a lower wall (1.21 m would be full for 3.6 m longer). Taller than 1.40 needs longer bends as well. And at the lip the face is 29 degrees (1.21 m: 26): aimed half a radian
  at a wall from its apex a rider goes over the top with 1.0 m of air at 8 m/s (the ordinary berms' test allows 1.2)
  and tumbles down the back, no wipe-out; at 11 m/s it is 1.0 to 2.5 m of air and a wipe-out at about half the walls
  (not tested: the ordinary berms are not either).
- **Growth**, measured: 0.162 to 0.174 m per m of trail at the fastest (the ordinary trail's tallest walls: 0.16 to
  0.17), each wall up in 9 m and more and down in as many. In the crossover between two walls both are all but down
  (0.05 m): 3.6 to 4.5 m of trail with no wall over 0.25 m, the only level ground in a section.
- **Width.** The crest is 2.7 m from the centre line as on every berm, so there are 3 m of wall to pick a line on at each
  bend; a rider steering for a line 2 m out is 1.5 to 1.8 m up the wall (bank 0.55 to 0.60 rad).

## The tread

No rocks, roots, kickers, ledges or rollers (`ordinary` is 1 - `flowHold`: 0 from `FLOW_HOLD` 14 m inside each end;
`makeObstacle` skips the whole zone). Its height is the lie of the land along the section's own line, evened over 66 m
either way (`FLOW_EVEN`, as a pump track's), taking over from the lie the rest of the world reads over `FLOW_RAMP` 45 m
at each end. Section 1 lost a 4 m hump that way (it climbed 9 % into it and fell 11 % out): now -4.6 to +8.6 % over any
4 m (the 8.6 is the wander's own climb in the first metres), -1.8 % end to end. Section 2: -0.6 to +5.4 %, +2.4 % end
to end. The bench is cut into the hillside as everywhere: the ground 10 m aside is up to 2.9 m above the tread and
2.8 m below.

Trees stand back (`flowOpen`): none within 8 m of the centre line, the forest whole again by 18 m, so the next wall
and the one after are seen coming. The second section runs through its meadow.

## The sign

A brown and white FLOW SECTION sign (`signs.js`: FLOW over SECTION, BERMS LEFT · RIGHT, RIDE THE WALLS, a line weaving
between two walls; the fifth cell of the atlas's third row, which was empty) stands 4 m into the zone, 1.8 m from the
centre line, across the tread from the first wall. Its post is solid (`signCollide`, `signDistance`).

## How it rides (measured, every section, `tests/flow.test.mjs`)

| | centre line (autopilot) | 2 m up the walls |
| --- | --- | --- |
| Redwood 10 mph | 9.4 to 10.8 mph, 0.12 m off the line, 1.0 m/s^2 | 1.5 m up each wall, 2.3 m/s^2 |
| Redwood 13 mph | 12.3 to 13.4 mph, 1.7 m/s^2 | 1.5 m up, 3.5 m/s^2 |
| Redwood 15 mph | 14.2 to 14.6 mph, 2.4 m/s^2 | 1.6 m up, 4.3 m/s^2 |
| Redwood 20 mph | 18.8 to 19.3 mph, 0.42 m off the line, 4.0 m/s^2 | 1.8 m up, 7.6 m/s^2 (the flat tread's tyre has 6.0) |
| Skyline 8 / 12 / 16 / 20 mph held | as Redwood at the same speeds | as Redwood |
| Skyline, full lean asked for 24 mph (22 to 22.7 held: pushback) | 0.9 m off the line (the foot of the walls), 4.9 m/s^2, 0.1 to 0.2 s of air | 1.9 m up, 10.7 m/s^2 |
| Skyline, 27 asked (24 to 25 held, deep in pushback) | 1.2 m off the line, skipping (hops of under 0.3 s), no wipe-out | 1.9 m up, 13 m/s^2, on the ground |

No wipe-out, no stall (never under 85 % of the speed asked for on the centre line, 80 % up the walls; out of the last
wall at 90 % and more of the speed in), no air up to 20 mph, no pushback beep up to 20 mph. The test rides 8 to 24 mph;
the 27 row was measured once (2026-12-02) and is not pinned. From about 22 mph the walls are needed: the centre
line runs wide onto them, and a rider on them is held. Ridden the other way (the
board turned round at the far end): the same at 10, 15 and 20 mph, on the centre line and up the walls. Friends ride it
with the player at 10, 15 and 20 mph: nobody falls, both stay within 2.2 m of the centre line (they ride the tread and
the foot of a wall), riders keep `RIDER_SPACE` apart, and with the player at 15 mph and more no friend drops under
2 m/s (at 10 mph the one in front pulls over and waits, as on any trail).

At Redwood's speeds the centre line of an 18 m bend asks 1 to 4 m/s^2, which the flat tread gives: nobody needs the
walls there, they are the line to choose (as the ordinary berms: the berm is the reward for riding wide).

## Other things

- **Traffic keeps out** (`passersby.js` `slowAround`): nobody is met, overtakes or stands in a zone (as a boulder
  garden, a split, a ford or a grand hill). The long seeded ride of `tests/passersby.test.mjs` starts at 420 and so
  changed: its seed is 3 now (7 met no kids).
- **Pickers keep off**: steep drops (`STEEP_AFTER` before, `STEEP_BEFORE` + 12 after), long steeps (40), rut sections
  (20), brush runs (30), slow areas (40 before, 20 after), skills features (40 / 20), burnt forest (40). None of them
  had anything there: with the keep-offs and without, their lists are the same.
- **Start at** `Flow section` (`?start=flow`, `flow:2`): 80 m of trail before the zone. **Segment** `Flow section · km
  0.5` (`flow@522`), from where the zone begins to where it ends.
- **Cost**: no new geometry and no new draw call but the sign's (one instanced face of the existing atlas, drawn only
  near a section). `trailX` asks `flowAt` (two comparisons away from a section). Not measured with `tools/gpucost.cjs`.

## Screenshots (2026-12-02, software GL; in the session scratchpad, not in the repository)

Phone 844 x 390 and 1280 x 720, day and sunset: from behind the rider at the entry (the sign, the first wall), mid-run
(a wall beside the rider, the next one on the other side ahead), low on the tread, and from above. From the rider's
camera the walls read as berms at a glance: a dark dirt face with a pale lip, rising on the outside of each bend, the
next on the other side. From above, in the forest, the trees hide all but two or three walls at a time.

## Not verified

- No GPU and no phone here: frame rate, touch, how the bank and the rhythm feel, sound.
- Feel is the point of this one and it was judged by numbers (radii, lateral acceleration, speed carried), not by hand.
  Things the owner may want changed after riding it: taller walls (needs longer bends), tighter bends (needs the speed
  law to know the banks), a longer section (the window is 389 m; 252 are used: the rest is the run-in after the barn
  and the room the mountain's sign needs).
- Over 24 mph, and anything over the top of a wall above 8 m/s, are measured once, not pinned by a test.
