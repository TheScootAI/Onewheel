# Wildlife

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

Deer, bears, squirrels, rabbits, foxes, turkeys, a hawk and, rarely, Bigfoot, seeded per 40 m of trail, reacting to the player; never solid, nothing downloaded.
Code: `world/fauna.js` (logic), `world/critters.js` (models), `world/wildlife.js` (drawing); `tests/fauna.test.mjs`.

**Wildlife** (the owner: "Add some animals. Deer, a bear, squirrels, etc."; `world/fauna.js`
decides, `world/critters.js` is the models and poses, `world/wildlife.js` draws; pinned by
`tests/fauna.test.mjs`). Nothing is downloaded: every animal is made in code.
- **Who.** Deer (does, about three in ten encounters led by a buck: antlers are a bone scaled to
  nothing on a doe), a bear, squirrels, rabbits, foxes, wild turkeys, and a hawk circling.
- **Where they come from.** The trail is cut into `SPAWN_CELL` = 40 m of z; `faunaCell(k)` is a
  pure function of the cell (three seeded streams: the ordinary encounter, a bear, a hawk, so
  tuning one does not move the others). `habitat(z)` says what the land is like where the trail
  passes (`meadow | open | edge | forest | mountain`, from the place record, `relief` and
  `treeDensity` 12 m either side) and `WHO` weights the species by it: deer in meadows and at
  edges, squirrels among trees (and only where `treeDensity` >= 0.3), a bear 15 to 30 m off the
  trail on the most open or highest of six tries, a hawk only over meadow, open ground or a
  mountain, circling 9 to 15 m up. Meadows get 1.7 times the encounters (`MEADOW_MORE`).
- **Where nobody is put**: `blocked(x, z)`, ONE predicate: the first `START_CLEAR` = 140 m (the
  tutorial signs' stretch), within 3 m of water, 14 m of a cabin's middle, 16 m of a lookout.
  **Add a landmark's footprint there and nowhere else.** A spot must also be `minOff` from the
  centre line by `nearestTrail` (on a mountain another leg passes at the same z), no steeper
  than `SLOPE_MAX` 0.5, and off any sign post.
- **Density** (43 km of trail, the first 31 km of z): High / Ultra keep everything: a sighting
  every 155 m of trail, 20 bears (one in 2.2 km). Medium keeps the spawns with `rank` < 0.8:
  every 210 m, 16 bears. Low 0.6: every 277 m, 13 bears (one in 3.3 km). A lower preset's animals
  are a subset of a higher one's (`quality.fauna`: `density`, `range` 95 to 160 m of z in which
  they are awake and drawn, `shadows`). `SEED` was picked from 120 tried so the ride starts
  well on every preset: a buck at z 185 (the first thing after the tutorial signs), a squirrel
  at 232, a hawk, a fox and a rabbit coming into the first meadow, two deer in it (z 572), and
  a bear on the first mountain's climb (z 983). High adds three deer at z 392. Changing
  `ENCOUNTER`, `BEAR` or `HAWK` keeps who is where and only thins or thickens them; changing
  `SEED`, a species' `minOff` / `maxOff` or `WHO` moves everybody: look at the start again.
- **Behaviour** (`Fauna.step(dt, riders)`, riders = the player, then the friends; distances are
  to the PLAYER, see below): `idle` (the
  species' own loop: `IDLE`), `alert` inside `alert` metres (stop, head up, watch), `flee`
  inside `spook` metres (wider the faster the rider: x0.72 standing to x1.35 at 10 m/s) or when
  one of its group bolts, `settle` (look back; that spot is home now). Fleeing is away from the
  rider AND away from the trail, trying nine headings for one that is not `noGo` (water, cabin,
  lookout), not into the tread's corridor (`keep`), not nearer the rider, not into a trunk
  (`forest.collide`). A bear `alert`s (inside 37 m: wider than the 30 m it can stand from the trail, so every bear you pass does) by rearing up once (`up`), huffs, and ambles
  off at 2.3 m/s (5.5 only if you ride to within 10 m); it also stands up now and then by itself. A squirrel takes `forest.nearestTrunk` if it
  is on its own side and away from the rider: `flee` to it, `climb` (3.2 m/s up, spiralling),
  `perch`, `descend` head first when the rider is 16 m off. A rabbit may `cross` the tread
  ahead of you, only if every rider is over 6 m away and cannot arrive before it is over
  (`_mayCross`). A hawk just circles (`soar`).
- **Not colliders, never in the way.** Nothing in the physics knows about animals. The tests
  ride a point down the centre line for 12 km with a friend 7 m ahead and require: nobody
  within 1.5 m of a rider, nobody on the tread within 5 m of the player, no step into water or
  a cabin, no fleeing step that brings an animal nearer the rider, no NaN.
- **Animals mind the player, not whoever is nearest** (`_threat` reads `riders[0]`). The friends
  ride 5 and 8.5 m ahead: keyed on the nearest rider, a rabbit crossed 22 m from the player (8 px
  tall, behind two riders) and a bear stood up 60 m from the camera. Measured on High with two
  friends over 3 km (`__tf.run` unrendered, logging state changes): deer look up about 36 m from
  the camera and bolt at 20 to 27; a bear stands up at 38 to 40 (about 23 px tall standing);
  squirrels go at 13 to 16 (all seven found a tree to climb, once the forest was asked for the
  nearest trunk that SUITS, `nearestTrunk(..., accept)`, instead of the nearest: before, none of
  six did on this seed), foxes at 16, turkeys at 14 to 30, rabbits cross at 18 to 20. The
  friends still count where it is about getting out of the way (`_mayCross`), and nothing was
  ever stuck fleeing.
- **Size on screen is arithmetic**: pixels = 350 x metres / distance at 844 x 390 (fov 58). A
  deer (1.9 m to the ears as drawn) is 40 px at 15 m and 17 px at 35 m; a bear the same; a
  squirrel (drawn 1.7 times life size, tail up 0.65 m) is 15 px at 15 m and a smudge at 35 m.
  So: big animals read at 15 to 40 m by silhouette and by value contrast (white rump and
  throat on a deer, pale muzzle on a bear, white bib and tail tip on a fox, red head on a
  turkey), small ones live at the tread's edge (`minOff` 1.7 to 4.5 m) and are seen from 5 to
  15 m. Deer and bear are drawn 1.12 times life size, fox 1.25, rabbit 1.8, hawk 1.7.
- **Models** (`critters.js`): each species is one merged vertex-coloured mesh of lofted tubes
  (`Kit.tube`: sections of centre, half width, half depth, bone, colour; `belly` recolours the
  underside), 250 to 850 triangles, with 6 to 14 rigid bones (`aSkin` = bone a, bone b, weight:
  the ring at a joint is half and half). Bind pose has no rotations, so a skinning matrix is
  world x translate(-pivot). `quadruped()` is the shared gait: a four-beat walk blending into a
  bound as `a.gallop` rises, body bob, back flex, neck down to graze, head turned by `a.look`;
  each species adds its own (tail flag, rear up, sit up, ears, wattle, wing beats). Gait phase
  advances with distance covered, so feet do not slide. Rotation signs are at the top of the
  file: about +X a positive angle tips +Y toward +Z, so a leg swings FORWARD with a negative one.
- **Drawing** (`wildlife.js`): one `InstancedMesh` per species and one for the soft blob of
  shade under each animal; `count` is managed there (frustum test per animal), so a species
  with nobody in view costs nothing. Bones go to the GPU as a float texture, a row per animal
  on screen (`MAX_SLOTS` 48), written on the CPU each frame and read with `texelFetch`. The
  material is a patched `MeshLambertMaterial` (so the fog and shadow chunks apply) with the
  same patch on a `customDepthMaterial`; the patch warns if three's chunks change. A coat also
  keeps `SHADE_GLOW` (0.16) of its own colour unlit: under dense pines a deer at 25 m was a dark
  shape on dark ground.
  `Wildlife.update(camera)` runs in `present()`, so `t.view` shows animals; `step` in `tick()`.
- Cost (draw calls, triangles, microseconds; software GL): `docs/measurements.md`, "Wildlife".
- **Sounds** (`Sound.animal(type, pan, far)`, synthesised): `snort` (deer bolting), `chatter`
  (squirrel reaching its perch), `huff` (bear), `cry` (hawk, every 22 to 52 s when one is
  within 110 m), `gobble`, `thump` (rabbit). Through `duckBus` like the birds, low-passed,
  quieter and duller with distance, never two within 3 s and each kind with its own gap; only
  while riding. `tools/soundlevel.cjs` plays each over the mix at 7 m/s: none lifts it by more
  than 1 dB. Nobody has heard them.
- Ride up to the world's own animals with the default friends (`playtest`, "Wildlife") and log distances from the camera before believing a radius. Lessons from building it (history): `docs/lessons.md`, "Wildlife".

## Bigfoot

The owner (2026-12-05): "Add bigfoot as an animal". The rare one: a glimpse, not an encounter.
Code: `world/fauna.js` "Bigfoot" (`bigfootBlock`, `bigfootBetween`, `RARE.bigfoot`, `Fauna._bigfoot`,
`vanish`), `world/critters.js` (`LAZY.bigfoot`, `buildCritter`), `world/wildlife.js` (`_lazy`); `tests/bigfoot.test.mjs`.
- **Where.** NOT in `faunaCell` / `faunaBetween`: `skillplan.js` reads those to keep skills features off animals, and
  the tests meet every `SPECIES` on every ride, so he has his own blocks of z (`BIGFOOT_BLOCK` 2600 m), his own seeded
  stream (`BIGFOOT_SEED` 108, picked from 60 tried) and his own numbers (`RARE`). Every other animal is where it was,
  bit for bit (`tests/bigfoot.test.mjs` hashes `faunaBetween(0, 31200)`: 373 animals). A block has one with chance
  `BIGFOOT_CHANCE` 0.62, somewhere in its middle half (`BIGFOOT_SPAN` 0.5), so two are at least 1300 m of z apart.
  On this seed: six in z 0 to 31200 (43.4 km of trail, one every 7 km), at z 1795, 3306, 9723, 16249, 19584,
  30482; three of them (1795, 3306, 16249) mean to cross. Medium keeps six, Low five (`rank` as the others).
  He stands among trees (`treeDensity` >= 0.25 where he is, the most cover of ten tries: the bear's score turned
  round), 22 to 40 m off the centre line, or 11 to 15 m off where he means to cross (never on a mountain's
  switchbacks); `blocked` as everyone else.
- **Out of sight in, out of sight out.** He is woken only while 70 m or more from the player (`BIGFOOT_WAKE`;
  a ride that starts beside him never has him). Once he has walked off past `safe` 60 m he is `away`, and
  `wildlife.js` lets him `vanish` the first frame he is outside the view frustum and over `BIGFOOT_GONE` 70 m
  from the player; gone, he does not come back that ride (`Fauna.gone`), even riding back past his spot.
  Seen and then left behind out of range: gone too. Put down by hand (`__tf.wildlife.spawn('bigfoot', ...)`) he stays.
- **Behaviour** (`Fauna._bigfoot`, its own branch: the others' code is untouched): `idle` (`stand` swaying,
  `look` about, a slow `amble`), `alert` inside 62 m (a long look at the player, 1.2 to 2.6 s), then `flee`:
  walks (1.5 m/s) away from the rider and the trail, glancing back over his shoulder, a lope (5 m/s) only if
  the player comes within 26 m. One who means to `cross` waits, watching, until the player is within `notice`
  55 m, and crosses only if EVERY rider is 22 m off or more and cannot arrive before he is well clear plus
  `margin` 1 s (`_bigfootMayCross`), the far side open; then strides over at 5.5 m/s, a look over his shoulder
  mid-stride, and walks off on the far side. Too fast a rider (or a friend out in front too near): he just slips
  away. (First tried at 120 m: in the game that was 115 to 123 m from the camera, 7 px tall, a smudge. At 55 m
  and 5 m/s he started 57 m from the camera, 14 px, and was on the tread at 46 m, 18 px: `bfshots/ride-cross-5`.) Never a step toward the tread except crossing (`keep` 9 m), never toward a rider
  inside 35 m. Not a collider; no sound (no recorded line fits; no new voices were made).
  Measured (rides over z 0 to 31000 at 5 to 15 m/s with a friend 7 m ahead): never nearer a rider than 15 m (a
  crosser who had no time, at 15 m/s); on the tread never within 23 m of one, the friend out in front (the test
  holds 20). At 15 m/s nobody crosses; at a mixed pace one of three does, at 5 m/s all three.
- **Model** (`critters.js`): 2.3 m tall, 12 bones, about 1,640 triangles (lofted tubes and 52 four-sided
  tufts of shag that break up the outline; pale-tipped only on the shoulders and back: at sunset pale tufts
  along the arms lit up like spines), dark brown, a pointed crown, a heavy brow over a lighter face with
  friendly pale eyes, long arms with hands by the knees, big flat feet. A rolling biped stride (knee kept bent,
  arms swinging wide and late, the body rolling over each step); breathing and a slow sway standing; head and
  chest turn with `look`. The art styles come from `Kit` like every animal (Pixar's big head, Storybook's
  plump paint, Low-poly's facets). Built only when one is awake (`LAZY`, `buildCritter`), dropped 20 s after
  the last (`LAZY_KEEP`); the shared material, so no new shader; `CAP` 2.
- **No HUD toast**: toasts are used only for a new top speed, not for sightings.

## Rules that must not break (moved from CLAUDE.md)

Must not break: not colliders, never in the way; `blocked(x, z)` is the ONE predicate for where nobody is put (add a landmark's footprint there and nowhere else); animals mind the player (`riders[0]`), not the nearest rider; changing `SEED`, `minOff` / `maxOff` or `WHO` moves everybody: look at the start again.

Moved from CLAUDE.md 2026-12-03, full text: Must not break: not colliders, never in the way; `blocked(x, z)` is the ONE predicate for where nobody is put; animals mind the player (`riders[0]`); changing `SEED`, `minOff` / `maxOff` or `WHO` moves everybody: look at the start again.

Original CLAUDE.md text, before the 2026-12-03 trim (`;the rest in the write-up` boilerplate dropped everywhere):

```
Must not break: not colliders, never in the way; `blocked(x, z)` is the ONE predicate for where nobody is put; animals mind the player (`riders[0]`).
```

Must not break (moved from CLAUDE.md): not colliders, never in the way; `blocked(x, z)` is the ONE predicate for where nobody is put.

Speed scale (2026-12-04; the owner: "Hikers, animails, bikers, should not be faster."): `main.js` steps the animals with the frame's own `dt` (the wall clock) and gives them the riders' speed over the ground (`v * SCALE`); `fauna.js` itself knows nothing of the scale. `speed.md` "Feel pass".

## As CLAUDE.md had it before the docs review (2026-12-05, verbatim)

Lines shortened, regrouped or corrected in CLAUDE.md on 2026-12-05 (every owner quote stays there), as they stood.

From "Wildlife":

```text
(the owner: "Add some animals. Deer, a bear, squirrels, etc.") `world/fauna.js` (logic), `world/critters.js`, `world/wildlife.js`; `tests/fauna.test.mjs`.
```

From "Bigfoot":

```text
(the owner: "Add bigfoot as an animal") Rare: a glimpse in trees, or crossing far ahead. `fauna.js`, `critters.js`; `tests/bigfoot.test.mjs`.
Must not break: not in `faunaBetween`; never appears, vanishes, crosses near a rider.
```
