# Long steeps

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

Rarer 22 to 30 m faces at 20 to 32 % with two or three ruts that hold the wheel, about one every 5 km of trail.
Code: `land.js` `trailLongSteeps` / `rutHeight` / `inLongSteep`, `physics.js` `RUT_PULL` / `RUT_ALIGN`, `world/ruts.js`; `tests/longsteep.test.mjs`.

**Long steeps** (the owner: "The steeps you have are ok, but i was thinking of much longer steeps.
Like 25 meter long steeps with ruts. Leave the ones you have though. That first one is a good intro
one."; `land.js` `trailLongSteeps` / `trailLongSigns` / `rutHeight` / `inLongSteep`, `physics.js`
`RUT_PULL` / `RUT_ALIGN`, `world/ruts.js`, pinned by `tests/longsteep.test.mjs`). A second kind of
steep beside the short ones, which do not read it and did not move (26 in 31 km since the Sidewinder took two slots: 353, 1712, 2447,
3253...: the test pins them).
- **Shape**, in metres of trail from the lip (`t`, through an arc-length table in the record, `d.S`:
  the footprint is 40 + `len` + 60 m of trail, about 125 m, and not quite straight): 32 m of gentle
  climb (`LONG_CLIMB`), 8 m of level run-up (`LONG_LEVEL`: friends stand 2.6 and 6.2 m back), a lip
  rolling over in 3.5 m, a face held at `grade` for most of `len`, a 9 m transition, 10 m level, 50 m
  of climb back to the land (`LONG_CLIMB_OUT`). The seeded face is 24 to 30 m at 0.27 to 0.32; where
  the land will not take it the picker tries gentler faces (0.03 at a time, down to
  `LONG_GRADE_MIN` 0.2), shorter ones (4 m less, then 22 m) and another split of cut and fill
  (`fits` in `makeLong`). Inside the footprint the tread IS the design (an absolute height,
  `longProfile`), blended into the land over the two climbs: added to the land the way a short one
  is, 6 m would be a causeway and a trench. The run-up is raised `share` (0.4, else 0.25 or 0.55) of
  what the face falls beyond the land's own fall, the bottom dug the rest (`dig` at most `LONG_CUT`
  3.5 m). Measured over the first 65 km (19 of them): 22 to 29 m of face at 0.22 to 0.32 (12 to 18
  degrees), falls 3.2 to 6.9 m, nothing else in the footprint over 19 % per metre (`LONG_EASY` 0.16,
  checked on `smoothBase` every metre).
- **Ruts** (`rutAt`): two (at +-0.38 m) or three (-0.62, 0, 0.62) grooves, 0.28 to 0.38 m wide
  and 0.10 to 0.18 m deep, a cosine in section, wandering together (`ruts.sway`, 5 to 10 cm over
  11 to 19 m) and a little each, steadier on the face; they start 0.5 m over the lip and fade out
  18 m down the run-out. **They are in `surfaceHeight` (what a wheel rides on), not
  `groundHeight`**: the finest terrain tile has a vertex every 0.5 m, which would alias a 0.3 m
  groove. They are built UP: the grooves' floors lie at the tread and the ridges and the spoil
  either side (out to 0.4 m past the outer walls) stand proud, so `world/ruts.js` can lay a fine
  strip (0.06 m across, 0.2 m along, sampled from `surfaceHeight` itself, 2.5 cm proud) over a
  ground that stays whole at every level of detail; nothing is cut out of the terrain. The strip
  uses the ground's own material (`terrainVariant` in `terrain.js`: same shader patch and
  textures, `vertexColors` on) with the grooves darkened, the ridges paler and a scatter of grit.
  The shoulder's lumps are swept off the footprint (`groundHeight`).
- **The rut physics** (`BoardSim.step`, only where `_g.r > 0`, so nothing else rides
  differently): the bank (`cross`, measured over +-0.3 m) cannot see a 0.3 m groove, so the walls
  are measured +-`RUT_E` 0.07 m and turn a free wheel back down into the groove like `SIDE_PULL`
  (`RUT_PULL` 0.36 of g * wall slope), and the floor turns it to run along it (`RUT_ALIGN` 3.5/s, by
  how far down it is, `_g.g`). Both fade with the steer (`1 - |steer|`, squared for the floor).
  Measured at 4 m/s: a wheel left alone stays in its groove (8 cm off and 0.05 rad, or 0.15 rad of
  heading error, it settles back); steering 0.3 gets out in 4.8 to 5.0 m, 0.5 in 2.5 to 2.9 m; at
  7 m/s 0.5 in 3.2 to 4.6 m (the test asks 0.7 at 7 m/s, the worst site having taken 13.5 m with
  0.5 before the pull was raised). A 7 degree slant toward the outside climbs out of an outer rut
  over its spoil, and a wheel let go at the lip with some heading in it can drift across the
  shallow tops of the ruts for 10 m before one takes it.
- **How it rides** (all of them; figures in `docs/measurements.md`, "Long steeps: how it rides"): held at 3 or 6 m/s the wheel stays down, the lip throws no air below about 10.7 m/s, a hop lands on the face; the risk is leaning down it, which can nose over (`noseSpeed`: 32 mph downhill). `CRASH_IMPACT`, `BANK_E`, `SIDE_PULL` and `SLOPE_HOLD` are untouched.
- **Where** (`makeLong`, by arithmetic on the place records and `smoothBase` alone, never the ground
  nor a landmark): one candidate per slot, searched every 2 m, never before `LONG_START` (1000),
  `LONG_SPACING` (800 m) after the last, its footprint `LONG_CLEAR` (100 m of ordinary trail) from
  every short steep drop's (which never move), never in a mountain's, Sidewinder's or great lake's
  zone, a pump track, where the tread is levelled for water, a bridge or a cabin (with the whole
  footprint clear), nor within the landmark margins the short ones use (the power line's with the
  whole footprint); the face no tighter than 20 m, the footprint than 16 m; the land falling -0.08
  to 0.22 across the face, near level before.
- **How many**: eight in the first 31 km of z (43 km of trail), 36 in 130 km, about one every 5 km of trail (gaps 1.9 to 10.6 km). The first ten
  lips: s 2702, 5828, 8932, 12601, 15222, 18335, 24573, 27914, 31292, 34462 (the first is about 3.4 km
  of trail in: `?z=2640`). The first version kept 300 m between lips and found one in 31 km: a short
  steep sits in almost every gap between the places (`STEEP_KEEP` is 1) and a +-300 m band was
  wider than the windows the places and landmarks leave. The orchestrator relaxed that one rule to
  footprints 100 m apart; every other rule stands. Several of the sites are the milder fallback
  (22 m at 0.2 to 0.23, about 3.5 m of fall: 2702, 8932, 12601).
- **Everybody else**: `steepAhead` returns a long steep too (same fields: `s`, `end`, `len`, `w`,
  `side`, `heading`; `kind: 'long'`), so `steepSpeed` (followers at `V_ROLL` from 1.5 m before the
  lip to the bottom), buddy.js `_ponder` (friends stop at the lip and say the dropWait / dropGo /
  dropCheer lines), passersby.js `steepLimit` (traffic at 3.2 m/s on the face) and main.js's chatter
  need nothing new. `trailSteepDrops` / `trailSteepSigns` list only the short ones (their tests key
  on them). No traffic post stands in one (`postSpotOk`), no skills feature or its sign is built
  within 20 m of its footprint (`skillplan.js`; four beyond 31 km moved for it), wildlife keeps 10 m off its tread
  (`blocked`, `inLongSteep`), no berms, rocks, roots, kickers or ledges in the footprint, and the
  log and stakes at its lip are the short ones'. The LONG STEEP sign (`kind: 'longsteep'`, seventh
  column of the sign atlas's top row, now 7 cells wide (`TOP` in signs.js): LONG / STEEP, RUTS, ROLL IN SLOW and a pictogram of
  a long face with two ruts) stands `LONG_SIGN_LEAD` 35 m of trail before the lip, its post solid.
- The rut strip is built within 650 m of z and dropped beyond 800, receives shadows and casts none; building it samples `surfaceHeight` 12k times (once per long steep). A wipe-out on the face lies on the ruts (`ragdoll.js` adds `rutHeight` to its floor). Cost (draw calls, triangles, microseconds; software GL): `docs/measurements.md`, "Long steeps".
- **A bug fixed on the way**: `groundHeight` kept `nearestTrail`'s answer in a shared object that
  the first look at a not-yet-sited landmark overwrote (siting samples the ground again), so that
  one call returned another point's `out.s` / `out.d` (and `out.q` / `out.b`). It keeps its own
  copies now, and `surfaceHeight` has its own scratch object.
- Not checked on a phone: how the ruts feel with a thumb on the stick, frame rate. Not built: loose
  rocks you can hit, a separate sound for the ruts.
