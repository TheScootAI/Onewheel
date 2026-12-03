# Lessons learned building Trail Float

History moved out of `CLAUDE.md` to keep it cheap to load: what went wrong while each feature
was built and why it is built the way it is. The rules these lessons produced stay in `CLAUDE.md`;
read this before reworking one of these features.

## Mountains

From the Mountains section of CLAUDE.md (the rules they taught are kept there).

- Lessons from building it:
  1. Low-passing the mountain's height along z with the rest of the profile gave 21% at the
     hairpins: the terraces smear into one ramp. The face is added after the smoothing.
  2. Leaving the rolling hills under the ridge gave the same problem from the other side
     (their slope across a leg is a grade along the next hairpin): flatten them under the band.
  3. Pulling the whole wander straight toward a centre line made a bend under 5 m radius at
     the foot wherever the wander stood far off to one side, and a band measured from a fixed
     x left the outer hairpins hanging off its edge (25% grades on the mountains at 7 and
     13 km, found only by scanning twenty). **Check every change against many mountains, not
     the first: the wander differs under each.**
  4. A broad round shoulder beyond the lookout left nothing to look down on: the fall has to
     start just outside the rail.
  5. The first mountain is not enough of a test: `tests/mountain.test.mjs` checks the
     geometric rules on every mountain in the first 30 km.

## Great lakes

From the Great lakes section of CLAUDE.md (the rules they taught are kept there).

- Lessons: (1) adding the bulge to the whole wander gave arcs of 32 m radius where 80 was
  designed, and a bridge cubic fitted to the wander WITH its wiggles took their slope (up to
  1.5) into the zone: bridge the long swings only, iron the wiggles. **Scan every lake, not the
  first.** (2) `offTrail` is no distance inside a bulge (the same-z point of a 60 degree leg is
  far along it): the shore uses the true distance to the trail, baked. (3) The record cache
  evicts: compare records by `k`, not identity. (4) A patch drawn proud of the ground
  (polygon offset) also draws over anything lying within a few cm of it: the beached boat sits
  10 cm up. (5) A pale boat on sand is a ring of gunwale. (6) Fixed offsets for things afloat
  landed one boat on a shore on the lake at 34.8 km: `afloat()` finds the nearest deep water.

## Berms, pump tracks and circuits

From the Berms, pump tracks and circuits section of CLAUDE.md (the rules they taught are kept there).

- Lessons:
  1. A wall that rose with the curvature itself rose in 5 m where a bend tightens fast, and at
     10 m/s that is a kicker: boards flew off it. It now grows over `BERM_RAMP` 9 m of trail,
     starting 3 m before the bend; the circuit's walls likewise.
  2. The shoulder's 3.5 cm lumps (`nD` at 0.9 m) are a washboard at 9 m/s: on a wall they threw
     the board into the air every metre. They are smoothed away under a berm.
  3. Tests of the wall must pick bends whose tread has no kicker, drop or rollers
     (`smoothTread`): the first "the berm launches riders" was a kicker in the bend.
  4. The first pump gate ("only on level going") was added for a wrong diagnosis: the boost
     came from kickers' backs, not from hairpins. Measure the face over 1.2 m and it goes away.
  5. Check every zone, not the first: the grade, the S and the circuit's site differ under each
     (`trailPumps(0, 31200)` and the list in `tests/berms.test.mjs`).
  6. The spur first came in square across the end of a straight: over the foot of the turn's
     wall (a 0.3 m bank) and the shoulder's lumps, a hop each. It now slants into a roller's
     trough, and the lumps are swept off it.
  7. (2026-11-30, walls 25% taller and through the whole curve) A taller wall at the same lip
     profile is a steeper lip: 31 degrees at 1.21 m threw a rider 1.24 m off the top. Ease the
     crest more and lengthen the back rather than loosen the test. The ramp rule is a rate, not a
     length: a taller wall needs a longer ramp (`BERM_RATE`). Multiplying the wall by a zone's own
     fade (`bermAllowed`) lets that fade set the rate (3.5 cm per 0.1 m of s): end the wall half way
     into the fade with its own full ramp before it. An S's two walls cannot share one signed
     number: keep each side's wall apart (`bermSide`).
  7. `mountain.test.mjs` now measures "ran away" on the climb itself (the zone less its last
     45 m at either end, which are ordinary trail whose rollers are pumped).

## Trail skills features

From the Trail skills features section of CLAUDE.md (the rules they taught are kept there).

- Lessons:
  1. A `dip` under the baseline at each end of the profile (so the ramp starts under the ground)
     put a 0.34 slope and back within 0.8 m: a kicker at the foot of every ramp. The line now
     simply runs on past its ends at the grade it has.
  2. A ramp shaped as a smoothstep throws a board at 5 m/s (curvature 6h / r^2); a straight grade
     with only its top eased does not until 8.
  3. The first seesaw of the search tested fine and the tenth did not: where the ground stands
     high beside one, its side is a kerb, not a wall. Tests of "the side is a wall" must look at
     how tall the side is THERE.
  4. A test rider that steers at a point ahead drifts off a narrow line on a side slope, and one
     with too stiff a correction weaves off it at 7 m/s. `rideOver` heads along the feature and
     turns toward its line by `4.2 / v` radians per metre off it.
  5. A landing that the engine catches within 0.5 mm of the ground reports an impact of 0 (about
     one in sixty: `grounded` is tested before the body has sunk in). It was there before; a
     test must not ask for a least impact.
  6. Moving them onto the centre line (2026-11-29): the cross-slope samples of a board running
     alongside the timber read its edge as a 0.6 bank and carried the board, and an old test of
     "brushing its side" had only ever passed because of that (it was set up moving away). The
     autopilot weaves 0.2 m about the trail at 9 m/s and 0.7 m flat out, so the narrow kinds were
     widened and each site's trail must keep within `wander` of the timber's line. Sites on the
     tread were scarce until the search went every metre, the spacing came down to 330 m and the
     kind with fewest so far was tried first (in turn, the long ones were starved).

## Trail traffic

From the Trail traffic section of CLAUDE.md (the rules they taught are kept there).

- Lessons:
  1. Before the first `render` after `t.run(..., { render: false })` the camera's `matrixWorld` is
     the last drawn one: `traffic.update` calls `camera.updateMatrixWorld()` before culling or a
     person 10 m ahead was culled by the frustum of a camera 40 m back.
  2. A wide lane beside a bridge is not wet until well after the deck starts (the stream crosses at
     an angle): "free" on and near a deck has to be the deck's width, not the water test.
  3. A bike planning its braking for a hairpin with its full brake arrived too fast: `bendLimit`
     plans at 0.6 of it, and a forced spawn starts no faster than the limit where it stands.
  4. Kids each solving their own line split round an obstacle (2 m spread): followers solve
     toward the leader's d, not the lane.
  5. A post at 2.6 to 3.4 m left no room between it and the riders for traffic on its side: posts
     stand 3.5 to 3.8 m out.

## Wildlife

From the Wildlife section of CLAUDE.md (the rules they taught are kept there).

- Lessons:
  1. Shade a tube's underside by the direction round the ring, not weighted by the radii: a
     flat wing's underside never passed the weighted test and the hawk was brown from below.
  2. A soaring bird seen from the ground a way off is a thin line with a kink, whatever its
     underside looks like. It is recognised by how it moves.
  3. Measuring a sound cue right after the 11 m/s row reads the mix still falling: the tool
     now lets the mix settle first. A short cue hardly moves a 0.34 s RMS window anyway; the
     levels were set beside `_bird()`'s (0.02 to 0.065 at the same bus).
  4. Test set-up by "22 m of `s` before the animal" was 29 m on the ground and never
     alerted it: bring the rider up until the real distance is right (`comeWithin`).
  5. A squirrel making for its tree must not treat that tree as an obstacle (`_bad` skips
     the collide test near `a.trunk`), or it circles it for ever.
  6. The first squirrel was orange above, white below, with pointed ears: at fifteen pixels it
     was the fox. It is now grizzled grey-brown above and rusty below with next to no ears and a
     pale tail (in dark pines a climbing squirrel is still easily lost against the bark, or
     behind the trunk it is going round).
     Species that share a world need different VALUE patterns, not only different shapes.
  7. The chase camera sees about 20 degrees above level: a hawk 13 to 22 m up was out of the
     top of the frame whenever it was near enough to matter. Low and wide is what gets seen.
  8. Every close-up of a placed, pinned animal looked right long before the ride did. Ride up
     to the world's own animals with the default friends (`playtest`, "Wildlife") and log how
     far from the camera each thing happens before believing a radius.

## Skills (2026-12-03)

Ideas taken, in our own words, from reading two public agent skills for 3D work (3dviz-pro-max, MIT;
Forma, GPL: ideas only, nothing copied): report what was run, looked at and measured apart from what
was not; treat a near-black or flat capture as a failed shot; compare builds with one change and the
rest held; name places semantically (kind and index), not by raw position; check a helper's merge and
a publish against what was claimed. Where they went: `playtest` (`looking.md`, section 5),
`brief-helper`, `merge-branch`, `publish`, `add-scanned-asset`.
