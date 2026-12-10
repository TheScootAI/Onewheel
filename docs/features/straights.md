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
| 9624-10220 | 801 m | great lake 9880 | 374 | 1 / 8 | 4, 3 / 6, 5 |
| 15906-16354 | 574 m | great lake 16120 | 319 | 4 / 9 | 4, 3 / 5, 5 |
| 18522-18874 | 397 m | the long bridge | 353 | 1 / 1 | 0 / 0 |
| 22146-22570 | 529 m | great lake 22360 | 319 | 1 / 7 | 3, 4 / 5, 5 |
| 28358-28810 | 582 m | great lake 28600 | 319 | 0 / 5 | 4, 4 / 6, 5 |

(`held`: m of z where the tread is held for the place: no rollers, kickers, drops, rocks or roots. A hump: the tread's
highest within 6 m, 0.12 m and more over its lowest within 15 m both sides.)
(with 50 m instead of 30 m: five, the bridge and four of the lakes; 9880's ride has a 32 to 50 m bend). **The ordinary wander is never straight**: its 6 m / 102 m and 1.6 m / 48 m wiggle terms are on everywhere a
zone does not iron them out, and they turn it about 270 degrees in every 300 m of trail (median; 5th percentile 161);
no 300 m window stays within 5 m of its chord. So every long straight lies in a zone that irons them out: the five
great lakes' rides (the shore's long arc, R 43 to 65 m at its tightest, level and held clear for 130 m of z either side
of s0), the long bridge (its deck) and the grand hill (straight on purpose: the owner's photo). Mountain switchback
legs (200 to 260 m) are the only other gentle stretches; they climb, and were left alone.
(Then the owner: "one of those long boring sections is the ones around 1170M mark.  Those long straights down the
hill." The legs, 130 to 282 m of trail apex to apex, now weave, swell and have rocks and roots: `mountains.md`,
"Legs"; `node tools/straights.mjs --legs`.)

## What was added (every great lake, endless)

On the shore, from 30 m of z either side of s0 (the beach, at the apex) to 130 m (fading out by 160, as the place's
own hold ends and the ordinary trail's rollers and rocks take over). **Laid out in metres of trail, not of z**: the
shore's legs run 57 to 62 degrees off the z axis, so a metre of z there is 1.6 to 2.1 of trail (`shoreTable`: a
lake's trail-length table, 0.5 m of z a step, worked out the first time asked, since `greatLake` cannot walk its own
trail while it builds it).

- **Swells** (`ST_SWELL` 0.5 to 0.8 m, crest to crest `ST_WAVE` 36 to 50 m of trail, seeded per lake): the tread rises
  and falls. Up only from the level, so the tread is never nearer the water than its 0.8 m. Steepest about 7%; the
  crest's curvature lifts the wheel only past about 25 m/s: no air.
- **Rollers**: the ordinary trail's own (`rawProfile`: 0.26 m, `ROLLER_LENGTH` 8.5 m of trail), three in a set (25.5 m
  of trail): one on the way in (its seeded spot 130 to 190 m of trail before the apex) and one on the way out (75 to 130
  after), each slid a metre at a time either way until the whole set lies on the whole shore. `trailShoreRollers(s0, s1)`
  lists them. On the first 13 lakes the way out's sits 91 to 116 m of z after s0, the way in's 88 to 128 before.
- **Rocks and roots**: makeObstacle's own (shape, size, rng), up to two roots and two rocks per lake (`ST_ROCKS`),
  chosen root, rock, root, rock from the obstacle slots on the whole shore in a seeded order, 15 m of trail apart
  (`ST_ROCK_GAP`), 4 m of trail off the rollers. On the first 13 lakes: 2 to 4 each, always at least one of each. 364
  obstacles in z 0 to 31200 before, 380 after. No other slot changes: a shore slot's own pick replaces the place's
  "nothing on the tread"; every other slot runs exactly as before.
- **Kept clear of**: the beach (|z - s0| under 30, whole by 48), the dock's foot (10 m of z, whole by 20), the lake's
  cabin (its pad and fire ring reach within 11 m of the tread, and `cabinDistance` levels them: 10 m of z, whole by 20),
  and, on a lake two slots after a mushroom field, the mushroom trip's last metres: its `e0` is 114 m before s0, so on
  the way in nothing reaches past 100 m (`ST_TRIP`) and there is no roller set. Nothing of it is on a bridge, ford,
  steep, grand hill, flow, pump, a sign or a berm (a lake has none of those on its shore: pinned). Along the shore the
  surface the wheel rides (`groundHeight` on the centre line) is the profile less the tread's dish to 0.03 m, as it was.

What changed elsewhere: nothing but the tread on the five shores in 31 km and those 16 more obstacles. `where.mjs` for
berms, signs, bends, drops, places, steeps, long steeps, hills, ruts, pumps, flows, skills, brush, boulders, splits, fords, berm jumps, landmarks, bridges,
slow signs, burns, vistas, long views and trips: identical. Trail length identical (43391.3 m). `src/rider/` is untouched.

## Not done: the bends

Tried and taken out. An S (3 to 7 m swing, 80 to 140 m of z) on a lake's approaches (120 to 250 m from s0, beyond the
level shore, inside its zone) that never made a bend tighter than 34 m where it had been gentler (so no new berm, which
starts at 32 m, nor sign, 16.5 m) added under 20 degrees of turning: those approaches already turn 85 to 120 degrees
as the bulge's exit bend and the returning wiggles meet, and the tightest it could go is still "straight" to the 30 m
measure. Bending the shore ride itself means reshaping the lake's arc, which `tests/greatlake.test.mjs` pins as one arc
turning one way (105 to 135 degrees, never under 40 m) and the shore, the dock and the cabin follow. So no straight is bent yet:
that waits on the owner (bends that count, with the berms and sign they bring, or none).

## Must not break

- The swells and rollers only ever lift the level shore (`tests/straights.test.mjs`: lowest 0.8 m over the water).
- The riding surface never steps along a shore (under 0.1 m in 0.25 m), and matches the profile there (0.03 m).
- Nothing on the beach, at the dock's foot, by the cabin or inside a mushroom trip (`tripplan.js trailTrips` checks it); no berm, no sign.
- The autopilot rides every shore at 17 mph with the obstacles on: no fall, no speed wobble.
- `makeObstacle`'s draws for every other slot are unchanged (the shore pick reads them, never reorders them).

## Pins moved

- `tests/greatlake.test.mjs`: the shore's tread varied under 0.1 m (level); now under 1.16 (the swell and a roller
  over the level), its lowest still 0.8 m over the water. The ground-step bound, random lines across the zone in
  0.25 m steps, 0.45 to 0.5: one line down the bank beside the raised tread at s0 - 85 drops 0.46 (square across the
  trail that bank already dropped 0.73 before).
- `tests/speedscale.test.mjs`: the autopilot ride from 3600 at 25 mph runs the first lake's shore; re-taken (no fall,
  17 jumps as before, 5 bonks for 4).

## Not verified

The feel: whether 0.5 to 0.8 m swells over 36 to 50 m of trail read as rolling ground at speed on a phone, and how the
rollers ride. In headless software GL the chase camera shows them only a little (the tread ahead dips out of sight
over a crest); see the report for the frames looked at.
