# Straights

The owner (2026-12-10): "there are a few long stretches that are straight and kinda boring". Offered: bend long
straights with gentle S-curves (1), add rolling ground (2), rocks and roots (3). The owner: "I like 1 and 2.  Add
some of those humps we have here and there, a couple of rocks and roots as well.  and then bend a few".

Code: `land.js` "Straights" (`straightLake`, `shoreStraight`, `shoreLift`, `shoreRockSlots`, `onShoreRollers`), read by
`rawProfile` and `makeObstacle`; `tools/straights.mjs`; `tests/straights.test.mjs`. Pins moved: `tests/greatlake.test.mjs`
(the shore's level, the ground-step bound), `tests/speedscale.test.mjs` (the ride from 3600).

## What is straight (measured, not assumed)

`node tools/straights.mjs` lists every run of 300 m of trail or more with no bend tighter than 30 m radius (the
centre line's curvature every 2 m of z), with what lies in it. On z 0 to 31200 (43.4 km of trail) there are 7:

| z | trail | what | held | humps before / after | rocks, roots before / after |
| --- | --- | --- | --- | --- | --- |
| 3394-3932 | 664 m | great lake 3640 | 319 | 3 / 8 | 4, 11 / 5, 13 |
| 6746-7056 | 311 m | the grand hill | 303 | 0 / 0 | 0 / 0 |
| 9624-10220 | 801 m | great lake 9880 | 374 | 1 / 6 | 4, 3 / 6, 4 |
| 15906-16354 | 574 m | great lake 16120 | 319 | 4 / 7 | 4, 3 / 6, 5 |
| 18522-18874 | 397 m | the long bridge | 353 | 1 / 1 | 0 / 0 |
| 22146-22570 | 529 m | great lake 22360 | 319 | 1 / 7 | 3, 4 / 5, 6 |
| 28358-28810 | 582 m | great lake 28600 | 319 | 0 / 4 | 4, 4 / 5, 6 |

(`held`: m of z where the tread is held for the place: no rollers, kickers, drops, rocks or roots. A hump: the tread's
highest within 6 m, 0.12 m and more over its lowest within 15 m both sides.) The R 50 list is the same five lakes and
bridge. **The ordinary wander is never straight**: its 6 m / 102 m and 1.6 m / 48 m wiggle terms are on everywhere a
zone does not iron them out, and they turn it about 270 degrees in every 300 m of trail (median; 5th percentile 161);
no 300 m window stays within 5 m of its chord. So every long straight lies in a zone that irons them out: the five
great lakes' rides (the shore's long arc, R 43 to 65 m at its tightest, level and held clear for 130 m of z either side
of s0), the long bridge (its deck) and the grand hill (straight on purpose: the owner's photo). Mountain switchback
legs (200 to 260 m) are the only other gentle stretches; they climb, and were left alone.

## What was added (every great lake, endless)

On the shore, from 30 m either side of s0 (the beach, at the apex) to 120 m (fading out by 150, where the place's own
hold ends and the ordinary trail's rollers and rocks take over):

- **Swells** (`ST_SWELL` 0.5 to 0.8 m, crest to crest `ST_WAVE` 36 to 50 m of z, seeded per lake): the tread rises
  and falls. Up only from the level, so the tread is never nearer the water than 0.8 m. Steepest about 7%; the crest's
  curvature lifts the wheel only past about 30 m/s: no air.
- **Rollers**: the ordinary trail's own (`rawProfile`: 0.26 m, `ROLLER_LENGTH` 8.5 m), three in a set: one set on the
  way in (82 to 114 m before s0) and one on the way out (52 to 88 m after), added to the swell.
- **Rocks and roots**: makeObstacle's own (shape, size, rng), in up to two roots and two rocks per lake
  (`ST_ROCKS`), chosen root, rock, root, rock from the slots on the whole shore in a seeded order, 15 m of z apart
  (`ST_ROCK_GAP`), off the rollers (4 m). On the first 13 lakes: 2 to 4 each, always at least one of each. 364
  obstacles in z 0 to 31200 before, 381 after. No other slot changes: a shore slot's own pick replaces the place's
  "nothing on the tread", every other slot runs exactly as before.
- **Kept clear of**: the beach (|z - s0| under 30, whole by 48), the dock's foot (10 m, whole by 20), and on a lake two
  slots after a mushroom field the mushroom trip's last metres: its `e0` is 114 m before s0, so on the way in nothing
  reaches past 100 m (`ST_TRIP`) and there is no roller set. Nothing of it is on a bridge, ford, steep, grand hill, flow,
  pump, a sign or a berm (a lake has none of those on its shore: pinned).

What changed elsewhere: nothing but the tread on the five shores in 31 km and those 17 obstacles. `where.mjs` for
berms, signs, bends, drops, places, steeps, long steeps, hills, ruts, pumps, flows, skills, brush, boulders, splits, fords, berm jumps, landmarks, bridges,
slow signs, burns, vistas, long views and trips: identical. Trail length identical (43391.3 m).

## Not done: the bends

Tried and taken out. An S (3 to 7 m swing, 80 to 140 m of z) on a lake's approaches (120 to 250 m from s0, beyond the
level shore, inside its zone) that never made a bend tighter than 34 m where it had been gentler (so no new berm, which
starts at 32 m, nor sign, 16.5 m) added under 20 degrees of turning: those approaches already turn 85 to 120 degrees
as the bulge's exit bend and the returning wiggles meet, and the tightest it could go is still "straight" to the 30 m
measure. Bending the shore ride itself means reshaping the lake's arc, which `tests/greatlake.test.mjs` pins as one arc
turning one way (105 to 135 degrees, never under 40 m) and the shore, the dock and the cabin follow. That is the owner's
call.

## Must not break

- The swells and rollers only ever lift the level shore (`tests/straights.test.mjs`: lowest 0.8 m over the water).
- The tread never steps along a shore (0.075 m in 0.25 m at most).
- Nothing on the beach, at the dock's foot or inside a mushroom trip (`tripplan.js trailTrips` checks it); no berm, no sign.
- The autopilot rides every shore at 17 mph with the obstacles on: no fall, no speed wobble.
- `makeObstacle`'s draws for every other slot are unchanged (the shore pick reads them, never reorders them).

## Not verified

The feel. Whether 0.5 to 0.8 m swells read as rolling ground at speed on a phone (in the chase camera's screenshots,
headless software GL, they are subtle: the trail ahead dips out of sight over a crest), and how the rollers ride.
