# Trail Float

A third-person onewheel ride on endless singletrack through a procedurally grown forest.
three.js r187 + Vite, plain ES modules, no game engine and no physics library.
`README.md` has the player-facing overview; this file is for whoever changes the code.

**Keep this file and `README.md` current.** When a change adds a module, a tool, an
asset pipeline, a control, a convention or a gotcha, update both in the same change.
The owner asked for this explicitly. **A new module (or test, tool, skill) goes into the Layout
tree in the same change**: `tests/docs.test.mjs` fails when a `src/` module is missing from it or a
file it names is gone. Re-measure trail-feature counts with `node tools/where.mjs <kind>` and
name the range (this file: z 0 to 31200, 43.4 km of trail).

**This file is loaded whole into every session and every helper, so it stays short** (the test
fails over 60 KB). A **new feature** gets its full write-up in `docs/features/<name>.md` and a 3 to
6 line entry under Features here (what it is, the owner's request quoted verbatim, modules, test,
the rules that must not break, `Details:`), a row in the table below, its modules in the Layout
tree and a line in `README.md`. Owner decisions and their quotes always stay here, word for word.
After moving text out, `node tools/docs_diff.mjs` proves nothing was lost.

## Read first: which doc for which job

Read this file, then ONLY the docs for the job in hand (`docs/features/`):

| Working on | Read |
| --- | --- |
| mountains / the Sidewinder downhill, `course.js` | `mountains.md` / `sidewinder.md` |
| great lakes / landmarks / trail signs | `great-lakes.md` / `landmarks.md` / `signs.md` |
| berms, bank physics, pump tracks / flow sections / steep drops / long steeps | `berms-pump-tracks.md` / `flow-section.md` / `steep-drops.md` / `long-steeps.md` |
| grand hills | `grand-hills.md` |
| berm jumps | `berm-jumps.md` |
| skills features / trail traffic / wildlife | `skills.md` / `traffic.md` / `wildlife.md` |
| brush runs (`brushplan.js`) / long bridges | `brush.md` / `long-bridges.md` |
| burnt forest / meadow flower cards (`meadowcards.js`) | `burnt-forest.md` / `valley-cards.md` |
| vistas, long views, how far the trail is seen | `vista.md` |
| boulder gardens, trail splits, fords (`slowplan.js`) | `slowareas.md` |
| friends (`buddy.js`) / pile-ups / voices and chatter | `friends.md` / `pileups.md` / `voices.md` (then `docs/voices.md`, `voices` skill) |
| day and sunset / the Workshop, board colours / the sunset headlight | `time-of-day.md` / `workshop.md` / `headlight.md` |
| art styles, the launch page (`styles.js`) | `art-styles-plan.md` |
| the title screen's steps (`menuflow.js`) / rider switching / Start at (`checkpoints.js`) | `menu.md` / `rider-loading.md` / `checkpoints.md` |
| segment timing, the Times screen | `segments.md` |
| speed numbers, pushback, TOP / BEST / sound / controls / goofy / stepping off, the quick stop (`stepoff.js`) / the ambulance / health | `speed.md` / `sound.md` / `controls.md` / `goofy.md` / `step-off.md` / `ambulance.md` / `health.md` |
| how characters are built / motion on a straight | `characters.md` / `rider-motion.md` |
| a controller in the menus, rumble / haptics | `controller.md` |
| GPU cost, post chain, forest thinning | `graphics-pass.md` |
| the rider's body against solids | `body-collision.md` |
| the trail editor, `?section=` (`sections.js`) | `editor.md`, `docs/handoff/editor-section-contract.md` |

**Open to-do from the owner: `docs/next.md`** (read it first).

Elsewhere in `docs/`: `rules.md`, `gotchas.md` (long rules), `measurements.md` (costs), `threejs.md` (read before shadows, instancing, materials; threejs.org is not reachable: read `node_modules/three`), `lessons.md` (history).

## Quick facts

- Run: `npm run dev` (:5173; `tools/wt-setup.sh` in a worktree) · ship: `publish` skill · biting rules: `docs/rules.md` (top).
- Where: `tools/where.mjs <kind>` (trail features), `src/world/land.js` (the world), `src/rider/physics.js` (the board; sign conventions in its header), `src/main.js` (loop, `window.__tf`).
- Screenshots only with `?frames=3`, `tools/shot.cjs` / `shotset.cjs`; no GPU here: frame rate, sound, touch, gamepad are unverifiable (say so).

## Working with subagents

The owner's rule for every session and repo: use subagents as much as possible, orchestrate, run independent jobs in parallel, and pick each one's model (Agent tool `model`): `fable` design, hard debugging, judgment reviews; `opus` substantial implementation, refactors, careful review; `sonnet` simple fixes, tuning, tests, docs, publishing; `haiku` mechanical lookups. Cheap models for simple work.

Brief each fully (it knows nothing else). Decisions and the final report stay in the orchestrating session, which names each job's model.

## Commands

`node tools/testsum.mjs [pattern]` prints failing files, test names and the first error line (full log saved): use it, not raw `npm test` (about 5 minutes). Other tools: `docs/measurements.md`.

Skills: `.claude/skills/`. Hooks (`.claude/settings.json`): `session-start.sh` installs packages in cloud sessions; `check-edit.sh` syntax-checks edited JS and runs `npm test` after edits to tested code. A hook failure is real.

## How the owner works

- **Give a try-it link after every user-visible change** with a short list of what changed (`publish` skill); don't batch.
- **Push every change to `main` as well as the working branch**, so Pages matches the artifact; fast-forward only.
- The owner plays the build and reports by feel ("controls are opposite", "the fall is
  lame"): reproduce a bug report with a test or screenshot, then fix.
- Decisions already made, don't revisit without being asked:
  - Camera is third person only.
  - Board is tuned to a Onewheel **GT-S**, with the owner's own speed numbers (2026-11-29: "Pushback
    beep at 22, haptic starts at 25, nosedive at 30, unless going down hill where it could get to
    32. Uphill maybe 28"): `V_PUSHBACK`, `V_BUZZ`, `noseSpeed(grade)` in `physics.js` (riding switch the same).
    Friends' `V_MAX` stays 12.2 m/s (27 mph): a player holding more than that leaves them.
    Timings: `speed.md`.
  - Default rider is **Rootbeer**, HowLau second (the owner: "Make rootbeer the first and default character.  Make howlau the second"; `DEFAULT_RIDER`). Shoe soles on the mannequin are dark, not white.
  - The rider **Rootbeer** is the owner (it was first labelled "You"), dressed from their photo ("Use this photo as reference and try the new technique",
    "Replace the old Rootbeer with this look"): `docs/features/rootbeer.md`. Change the look in
    `tools/rider_rootbeer.mjs`, not in the `.glb`. Race plate "51", left thigh.
  - **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) each by its own `tools/rider_<name>.mjs`. Pixie has her own hair ("Pixie is just a clone of
    Michelle. She needs a different hair style": a spiky violet pixie cut). No voices until
    `voices.json` has an entry: a character without one is silent. Recipes: `docs/features/characters.md`.
  - **HowLau** (display name exactly "HowLau"; id and file `howlau`) is a friend of the owner's, from a photo ("Make a character called HowLau for him") (`tools/rider_howlau.mjs`;
    plate "59", left thigh).  Recipe: `docs/features/characters.md`.
  - **Redwood (Easy) steers from anywhere on the touch screen** (the owner: "When in redwood mode there should only be the right stick for turning no matter where i touch. On the phone i tend to grab in the middle and sometimes it is the left stick and i can't turn"): superseded: touch splits as in Skyline (`steerOnly` unused).
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    Pinned by `tests/input.test.mjs`. Jump is Space, gamepad A (Cross) or the right trigger R2 ("make right trigger be jump"; "R2 should be jump. R1 should be lookback. I am using a PS5 comtroller"), never RB, and an on-screen
    button on touch screens (right edge, a little below mid-screen: the owner asked for it there). Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".
  - **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS` (`boardstyle.js`).
  - **The Workshop** (the owner: "Add a workshop from main menu where you can customize your board
    by picking the color of your railguards and bumpers for now. It should be it's own screen with
    the board up on a workbench in the resting position"). `src/workshop.js` (state `'workshop'`), `src/boardstyle.js` (`tf-board`).
    Details: `docs/features/workshop.md`.
  - Wipe-outs use the full-body ragdoll, never a canned animation.
  - **Other people on the trail** ("Trail traffic": sparse, random, never solid, never in the way; lines are one table, `SHOUTS` in `passersby.js`). Onewheelers hold 32 mph ("The NPCs that pass by on the onewheel need to maintain like 32mph even around corners so they take off. I was able to keep up and even get ahead of him and since he looks bad, it is not great.": `ONEWHEEL_SPEED`).
  - **The camera stays calm in a wipe-out** ("when I fall the camera does a lot of jiggling.
    It should not"): `FALL_FOLLOW` in `camera.js`.
  - **Speed, battery and distance are in the top left corner** (the left thumb covers the
    bottom left). Under them, `#top` "TOP 26.0 mph · BEST 27.4" (the owner: "we should record your
    top speed in the upper left"): this ride's and the best ever (`tf-top-speed`); a new best toasts "New top speed 26.0 mph". `docs/features/speed.md`.
  - **Friends, not a race.** Up to two riders come along ("we are friends on an adventure
    ride together"): they let you pass ("if I send it and get in front for a bit that is fine"), catch up and take the front again ("the closest to a race we get"). No timer, positions or score; the taunt is opt-in ("Taunt"). Picked on the Friends step (Solo = none); "friends should default to Howlau and Gent". Behaviour: `docs/features/friends.md`.
- **How steep is "steep"**: +18 m over 30 m (about 107% grade), climbed with side-to-side turns ("When I had said STEEP, I meant this!"); no mountain-grade defaults. `docs/features/editor.md`.
- The owner plays on a phone held sideways (about 844 x 390 CSS px). Default is **High** everywhere, a phone included
  ("default to high quality not low", 2026-11-29): `pickQuality`, key `tf-quality-v2`; `adapt.js` sheds load. Ultra Lite was removed ("ultra lite is still unplayable.  So no need for it."). The
  whole title screen must fit that height (`@media (max-height: 480px)` in `index.html`); for performance ask for the pause menu's FPS readout.
- **Sound has to be heard on the phone's own speaker** ("I am not hearing sound"). Keep all three fixes (a tap, the silent switch, `LEVEL`: `sound.md`). The
  owner then said "the voices need to be louder": `VOICE_RMS` 0.11 / `VOICE_PEAK` 0.41, and the riding bed
  ducks to `DUCK` 0.4 under a spoken line. Later: "sound is not working from the start, i have to go in and adjust the sound to get it to work" (`sound.start()` on the first tap anywhere). Then "the sound is gone until i touch the screen again": pause only mutes. **There is no sound on / off
  control** (removed at the owner's request, 2026-11-29: no Sound button or M key, an old `tf-mute` ignored).
- **The tyre on dirt is the sound the owner cares about** ("the sound of the tire going
  over dirt when you are on a trail that is VERY ASMR"): `gritBuffer` in `audio.js`, separate grains. Made sandier: "less gravel and more sandy"; the gravel was "annoying, not ASMR" (10 dB down), "a smidge lower" (2 dB); then "still hard
  on the ears": `GRIT_LEVEL` 0.12. Details: `docs/features/sound.md`.
- **Bridge planks** (the owner: "a sound effect for going over bridges that sounds like going over wood planks. Thump Thump Thump Thump Thump real fast"): `Sound._planks()` in `audio.js`; `docs/features/sound.md`.
- **Pushback beep and haptic buzz** (the owner: "When I hit pushback there should be a slight
  beep, then haptic feedback as it approaches nosedive territory. That is what the real onewheel
  does"). `sim.beep` (22 mph), `sim.haptic` (25 mph to the nosedive speed); `Sound._warn()` ("just one beep", twice
  "a bit quieter"), `rumble.js`; the HUD says "Ease off — nosedive risk". `tests/physics.test.mjs`; `sound.md`.
  Then "Also there is no haptic feedback in the controller when I hit pushback": firmer. "remove the first pushback beep": no 22 mph sound. "lower the volume of the pushback "haptics"": the buzz sound is half (`Sound._warn`).
- **Voices** (the owner: "dialog voices for things like when people fall to make comments and
  such, or fun noises when people bonk etc. Use all the onewheel lingo"): see Features, "Voices";
  the recording history is `docs/voices.md`.
- **Control modes** (the owner: "add a simple control mode. You just go 13 mph and all you do is turn and jump. It is called Redwood (Easy) Mode. Current controls are Skyline (Advanced) mode"); kept in `tf-controls`; a new game defaults to Redwood (the owner: "Default a new game to Redwood controls"), a saved pick wins. The **speed picker** (the owner: "For redwood mode have a speed selection on the left. 10.15.20 mph speeds to select"; "10 mph in bottom and 20 on top and stop button at bottom") is superseded: "Let's change redwood mode to not have the speed selections on the left.  It controls the same as Skyline, except the max speed is 25 so there is no worry of nosedive." Redwood is Skyline's sticks capped at `REDWOOD_MAX` 25 mph (`physics.js` `vCap`, `controls.js` `applyControls`). Rocks never wobble a Redwood ride ("No rock wobble on redwood.": `wobbleFalls` off); roots are the logs, no more. `tests/redwood.test.mjs`; `docs/features/controls.md`.
- **Pause / back to the menu** (the owner: "how can I get back to home screen/settings?": a phone had no way). P, Esc, gamepad Start, touch `#pauseBtn`.
- **Goofy riders** (the owner: "have Trooper and Ranger ride goofy"): right foot forward. `GOOFY` in `rider/rider.js` (add an id to make a rider goofy). Details: `docs/features/goofy.md`.
- **The trail has to read at a glance**: check the phone-preset screenshot before changing ground colours. Installable web app; the title screen fits 292 px (`menu.md`).
- "Much better graphics" is a standing goal. Scanned assets beat procedural ones (`add-scanned-asset`). Characters first: "If there is one thing to up the budget on slightly i would say it is the character models if need be".

## Verifying changes

Read `docs/rules.md` ("Verifying changes") before claiming something works (`playtest` skill).

## Layout

```
src/
  main.js  boot, game state, tick() / present(), debug hooks
  offline.js  the service worker's registration
  quality.js  detail presets
  input.js  keys, mouse, touch sticks, gamepad: one stick mapping
  controls.js  Redwood (Easy): the 25 mph cap set up; a steady-speed lean
  padnav.js  menus by controller: pad, direction, spatial focus, actions
  padui.js  the menus' focus ring and button hints
  rumble.js  haptics: effects, mixer
  ambulance.js  the ambulance: state, route, medics
  pileup.js  pile-ups: riding into anyone who is down
  health.js  health per ride: damage, healing, knockout
  rideover.js  the Ride over screen
  menuflow.js  the title screen's steps
  checkpoints.js  Start at: each kind's n-th checkpoint
  segments.js  segment timing: stretches, timer, bests
  times.js  the Times screen: best and last per segment
  riderload.js  rider switching: prefetch, last pick wins
  camera.js  chase camera, calm in a wipe-out
  hud.js  speed, battery, distance, TOP / BEST, toasts, subtitles
  audio.js  all sound, synthesised; voice sprites
  post.js  light shafts, bloom, grade
  chatter.js  who says what, when
  course.js  which ride: always the endless trail
  sectionload.js  ?section=: an editor section laid
  timeofday.js  day or sunset: light presets, the pick
  boardstyle.js  the Workshop's colour choices
  styles.js  art styles: the registry, the pick
  workshop.js  the Workshop screen: scene, colour panel
  downloads.js  loading manager: file counter, failed URLs
  adapt.js  load shedding when the GPU lags
  speedblur.js  speed edge blur strength
  util.js  math, seeded noise, CellCache, deepestOverlap
  world/
    land.js  THE world: trail, ground, places, features (pure)
    sidewinder.js  the Sierra Sidewinder's profile
    sections.js  editor sections: format, sculpt math
    sectioncheck.js  sectionRidable(doc), with reasons
    env.js  sun, sky, fog, shadow rig, shader patches, shared GLSL
    terrain.js  quadtree ground tiles, scanned ground material
    trees.js  tree prototypes
    forest.js  trees: placement, thinning, 3 LODs, trunk collision
    groundcover.js  scanned props, grass and flower cards
    meadowcards.js  Valley meadow cards: tiles, picks
    water.js  water surfaces per 32 m cell
    structures.js  bridges, log cabins, a mountain's lookout
    lakeplan.js  a great lake's things at time t
    greatlake.js  draws a great lake
    ruts.js  ruts: a strip over the tread
    signs.js  trail signs (canvas atlas)
    brushplan.js  brush runs: where, how deep
    bermjumps.js  berm jumps: where, what shape
    burnplan.js  burnt forest: where, how burnt
    vistaplan.js  vistas, long views: where, how open, haze
    slowplan.js  boulder gardens, splits, fords: where, shape
    skillplan.js  skills features, a split's beams
    skills.js  draws them: timber boxes and logs, a seesaw's plank
    landmarks.js  the landmarks' models
    fauna.js  wildlife logic
    critters.js  the animals' models and poses
    wildlife.js  draws them (instanced per species)
    passersby.js  trail traffic: encounters, lanes, shouts
    folk.js  hiker, bike, onewheeler, truck models
    rescue.js  draws the ambulance
    traffic.js  draws them
    blank.jpg  stand-in for unused ez-tree photos
  rider/
    physics.js  BoardSim. Sign conventions are defined at the top of this file.
    buddy.js  a friend's riding brain
    friends.js  the two friends' boards, bodies, characters
    dims.js  board dimensions shared by physics and models
    board.js  board model + poseBoard()
    rider.js  pose solver
    stepoff.js  stepping off at a stop, the quick stop: state, eased weight
    idle.js  riding-straight motion
    skin.js  rigged character driven by the solved joints
    ragdoll.js  Verlet ragdoll for wipe-outs
    merge.js  collapses rigid parts into few draw calls
    dust.js  tyre dust
tests/
  helpers.mjs  autopilot ride, shared helpers
  passersby-harness.mjs  player, friends, traffic, headless
  bermjump-ride.mjs  rides a jump
  sections-world.mjs  the world outside a section, hashed
  fixtures/  section-*.json
  pileup-crew.mjs  the player and two friends with pile-ups, headless
  stepoff.test.mjs docs.test.mjs  the rest are named in Features
tools/
  testsum.mjs  the tests, short
  where.mjs  a trail feature's count, positions
  shot.cjs shotset.cjs  headless screenshots (software GL)
  soundlevel.cjs cullcheck.cjs gpucost.cjs cpuframe.cjs imgdiff.mjs  measurements
  section_check.mjs  check an editor section headless, --ride rides it
  ship.mjs merge_branch.mjs wt-setup.sh  ship, merge a branch, ready a worktree
  make-artifact.mjs sw-manifest.mjs make_icons.mjs  artifact build, sw file list, icons
  pack_ground.py pack_structures.mjs build_props.mjs bake_valley_cards.mjs  asset packs
  build_riders.mjs rider_kit.mjs  rider characters
  rider_rootbeer.mjs rider_bolt.mjs rider_ranger.mjs rider_pixie.mjs rider_howlau.mjs rootbeer_pads.py rider_howlau_blender.py
  voices.mjs voice_add.mjs voicelib.mjs voices_align_el.mjs voices_cut_gaps.mjs  every line's script, voice tools
  sidewinder_profile.mjs  the Sidewinder GPX
  docs_diff.mjs  proves a CLAUDE.md reshuffle lost nothing
editor/
  README.md  the trail editor (/editor/)
.claude/
  settings.json  hooks
  hooks/  session-start.sh, check-edit.sh
  skills/  add-scanned-asset brief-helper merge-branch playtest publish tune-ride voices
docs/
  lessons.md voices.md measurements.md threejs.md rules.md gotchas.md  history, recordings, costs, three.js, rules
public/
  sw.js  the service worker
  manifest.webmanifest  web app manifest
  assets/  ground/ props/ rider/ structures/ styles/ voices/ grass_card.webp (generated)
```

## Rules that keep it working

**Headless-testable core.** `util.js`, `controls.js`, `adapt.js`, `ambulance.js`, `health.js`, `world/land.js`, `world/fauna.js`, `world/passersby.js`, `rider/physics.js`, `rider/buddy.js`, `rider/idle.js`,
`rider/dims.js`, `rider/ragdoll.js`, `world/lakeplan.js`, `world/sidewinder.js`, `world/skillplan.js`, `world/brushplan.js`, `world/slowplan.js`, `course.js`, `timeofday.js`, `boardstyle.js`, `styles.js`, `menuflow.js`, `riderload.js`, `padnav.js`, `rumble.js`, `segments.js`, `pileup.js` and `chatter.js` must not import three.js or touch the DOM (the tests and autopilot depend on it). So must `bermjumps.js`, `burnplan.js`, `meadowcards.js` and `vistaplan.js`. And `sections.js`, `sectioncheck.js`, `sectionload.js`.

**One world function.** Physics, meshing and placement all sample `land.js`; a mesh never has its own ground. The world is endless: no global arrays of objects, everything is generated per cell from a seeded RNG and cached in a `CellCache`.

**Places** (`land.js`: `placeAt`, `trailPlaces`, `PLACE_PERIOD`) are somewhere to arrive at every 520 m of trail, in the rotation `PLACE_ORDER` (meadow, mountain, stream, lake, cabin, river); a place is a record of numbers everything reads (`groundHeight`, `treeDensity`, `waterAt`; deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules (`docs/rules.md`):
- Shape wide things on `offTrail(x, z)`, never `nearestTrail`; a place's influence ends inside its slot and fades out (`docs/rules.md`).
- Water sits in a basin (bed cut *or filled* to one profile, a rim round it). Running water crosses on a bridge (`trailBridges`); physics uses `surfaceHeight` (ground or deck), meshes `groundHeight`.
- **The riding surface must never step along the trail**: a step up reads as the ground rising at 100 m/s. Decks ease into the ground at both ends; `_advance` treats any real step as a wall (over `STEP_MAX`) or a kerb.
- Places need no downloads (`docs/rules.md`).

**Things on the tread have two halves that must agree.** Rocks and root mats are not in `groundHeight()`: `land.js` owns the list (`trailObstacles`, `obstacleAt`), physics adds it, `groundcover.js` draws it. Drops are in the trail profile (`rawProfile`, `trailDrops`). Change a shape in `land.js` only.

**Riding switch is just riding** (the owner: "you should be able to go just as fast backwards. That is just riding switch"). `BoardSim.step` writes its speed laws for the way of travel (`sw = travelSign`) and mirrors them: the same pushback, buzz and nosedive either way. Pinned by `tests/physics.test.mjs`.

**Jumping** is specified in the header of `physics.js` and pinned by `tests/jump.test.mjs`. The
owner: "When i bonk, it should be, hold down jump to preload (the rider goes lower and lower) and then
release jump right as i hit the rock for maximum bonk. If i also push the stick forward right at that
moment I get an extra bonk boost." The RELEASE is the jump (`sim.preload`); a release from 0.14 s before
to 0.1 s after the wheel meets a rock or root is a bonk (held through: a knock, a speed wobble over 20 mph (saved by easing off or holding jump): "Spots like this over 18mph and not actually bonking these things should cause me to lose control.  Maybe not fall, but get squirrelly for sure."; "don't have me wobbling when on the trail at speed.  it is annoying.  It should only happen when I am off trail or running over rocks and logs and such"; "the wobble is to fast back and forth.  It is like a spaz" (`SW_HZ` 2.2); before it "I am also not having any issues with hitting rocks or logs when going over 20mph like we talked about"; then "and still, when I am going over 20mph and run over logs and rocks in the trail, I should loose balance and bail if I do not slow down or press jump to lower myself"; "And do roots cause wobble?  They should"); at a lip it adds the hop.  Landing crooked bails ("When i land at an angle i should bail. The faster i am going the less the angle needs to be"): air steering past the takeoff carve twists the nose; over `landAngle(speed)` is cause `sideways`. Details: `docs/features/controls.md`.

**Sign conventions live in one place**, the header of `physics.js`; change a sign only together with `tests/physics.test.mjs`.

**Shared GLSL has one copy** (`env.js` atmosphere, `trees.js` foliage; `docs/rules.md`). Never paste a tuned copy.

**Foliage gives way to the rider** (`PUSH_GLSL`, a vertex shader: `docs/rules.md`).

**Global shader patches** (`installShaderPatches()`): after a three.js upgrade, read the console first. A material patch needs a `customProgramCacheKey` (`docs/rules.md`).

**LOD cross-fade**: one distance metric, complementary dither (`docs/rules.md`).

**Plants never appear in a wave** (a rank and a draw range per instance: `docs/rules.md`).

**Pop-in: never hard-cut what shows, and pick shadow casters by where their shadow falls**
(`docs/features/pop-in.md`; measure with `tools/popmeter.cjs`, day AND sunset, Low AND High).

**Sharpness is the last thing given up**: `adapt.js`'s ladder, pinned by `tests/adapt.test.mjs` (`docs/rules.md`).

**Presets need a reload** (`quality.js` sizes buffers and shader text at boot).

**Game time vs wall time**: `simDt`, `tick()` / `present()` (`docs/rules.md`).

## Features

Each entry: request, code, test, rules that must not break, write-up. Owner quotes are binding.

### Mountains
(the owner: "How about adding in going up a mountain, a spot to enjoy the view and then coming back down. Maybe a switchback or two along the way?") `land.js` `mountain(k)` / `mountainAt`, `structures.js` `buildLookout`; `tests/mountain.test.mjs`.
Must not break: anything "so many metres along the trail" uses `trailAhead(s, dist)` / `trailLength(a, b)`, never `s + dist`; the ridge is terraced so the tread lies level across at `MTN_GRADE` (worst 14.3%); no rocks, roots, kickers or drops (`ordinary(s)` 0); check every mountain, not the first.
Details: `docs/features/mountains.md`.

### Sidewinder
The Sierra Sidewinder downhill (the owner: recreate "the best onewheel trail" from its GPX; then "Build it as a separate ride from the menu as well as a spot you come to?"): a two-slot zone of bermed switchbacks, down only. `world/sidewinder.js`, `land.js`, `course.js`; `tests/sidewinder.test.mjs`, `tests/sidewinder-course.test.mjs`.
No menu pick now ("Remove the option for endless ride and sidewinder.  It is always endless trail"): `?course=sidewinder` is dev only.
Must not break: it is a mountain's zigzag with other numbers (`SW_G`); the land beyond lies lower by its `fall` (`datum(z)`, z alone); `setCourse` runs before anything samples the land (a change reloads).
Details: `docs/features/sidewinder.md`.

### Great lakes
(the owner, of the small lake: "I didn't feel like it was a lake. I thought it was just a river for a short stretch. Leave that as it is and add a new large lake to go around with the items".) `land.js` `greatLake(k)`, `world/lakeplan.js`, `world/greatlake.js`; `tests/greatlake.test.mjs`.
Must not break: the shore is the trail's own line plus a gap, so the tread is never in the water; its distance field is baked once per lake (`glGrid`), never searched in `groundHeight`; the lake is ONE sheet and `water.js` skips `out.great` cells (they must never overlap); scan every lake.
Details: `docs/features/great-lakes.md`.

### Warning signs and tutorial signs
("when there is a sharp corner add a trail sign so I know to slow down"; tutorial: "add signs at the start of the trail like that to intro the controls and then one by a rock to show how to bonk", "have the signs be much further apart", then "spread out some more"; look: "make the trail signs look like hiking trail signs. Brown and white"; then "And if the rider hits a sign and not just the sign post they should go down.") `land.js` `trailBends` / `trailSigns` / `tutorialSigns` / `signCollide` / `signPanel`, `world/signs.js`; `tests/signs.test.mjs`, `tests/signpanel.test.mjs`.
Must not break: `SIGN_RADIUS` 16.5 m follows the physics constants (the test holds it); left and right are tested by riding, not reasoned; a sign spot slides, it is never dropped; post and panel are one geometry in `land.js` for mesh, boards and bodies (friends and traffic keep clear: `signLane`).
Details: `docs/features/signs.md`.

### Landmarks
(the owner: "Some more things like a tv tower, etc as well".) `land.js` `trailLandmarks` / `landmarkAt` / `landmarkCollide`, `world/landmarks.js`; `tests/landmarks.test.mjs`.
Must not break: a landmark is a record like a place (pad, clearing, solids); while one is sited no other is (`siting`), and no sited point is within 180 m of another's pad, so build order cannot matter; nothing solid within `LANDMARK_CLEAR` 3 m of the centre line.
Details: `docs/features/landmarks.md`.

### Berms, pump tracks and circuits
(the owner: "Add a pump track section and some berms to ride up on corners", then a closed circuit to lap; berms raised at "a little higher"; then "The berms still need to be a bit taller and they do not go through the curve far enough. You need to be able to ride the berm through and out of the corners": 0.75 to 1.21 m, full height from before the bend to after its exit.) `land.js` `trailBerms` / `trailPumps` / `pumpCircuitAt` / `dirtDistance`, `physics.js` bank and `PUMP`; `tests/berms.test.mjs`.
Must not break: berm tables come from place records on a fixed grid (never `bridgeOf` or the ground while building); a wall grows over 9 m or more and no faster than `BERM_RATE`, or it is a kicker; an S's two walls end where the trail really bends back (both in the crossover: `bermSide`; but in a flow section: `flowWall`); none on a mountain's hairpins; check every zone (`trailPumps(0, 31200)`).
Details: `docs/features/berms-pump-tracks.md`.

### Berm jumps
(the owner: "There should be some spots where there is a boulder at the end of a berm that you can ride off of and get air"; then "you can make some work in the reverse.  I assume at some point i will turn around and run it in reverse.") `world/bermjumps.js`, `land.js`, `groundcover.js`; `tests/bermjump.test.mjs`.
Must not break: the picker reads records only (berm tables, curvature, `landLie`); nothing within `JUMP_IN` 0.9 m of the centre line; never a step either way; check every jump.
Details: `docs/features/berm-jumps.md`.

### Flow sections
(the owner: "Another good couple of features would be for a section to have like 8-10 high berms alternating on either side of the trail so you can ride up one, turn, ride down and back up the other side.  It is very flowy."; then "Those 8 berms that we did need to be spaces closer. Want to be able to go right down one and up the other. So they need to overlap a bit.") Nine 1.4 m berms 17 m apart (apex to apex), each one's fall overlapping the next one's rise (`flowWall`), at z 522 and 44106. `land.js` "Flow sections" (`FLOW_LIST`); `tests/flow.test.mjs`.
Must not break: `FLOW_LIST` is numbers (a section moves the trail's line, which every picker reads); outside its zone the world is byte for byte as without (`setFlowSections`); no bend under `FLOW_RADIUS`; walls are ordinary berms; no landmark in a zone (`landmarkSite`); check every section.
Details: `docs/features/flow-section.md`.

### Steep drops
(the owner: "there should be some spots where the other riders come to a stop at and contemplate going forward because the drop is so steep. Always a fun time.") `land.js` `trailSteepDrops` / `steepAhead` / `trailSteepSigns`, `buddy.js` `_ponder`; `tests/steepdrop.test.mjs`.
Must not break: the picker never samples the ground nor calls a landmark function (place records and `smoothBase` only); the face is a smooth curve, never a step; the landing transition must still be falling where a fast rider comes down.
Details: `docs/features/steep-drops.md`.

### Long steeps and rut sections
(the owner: "The steeps you have are ok, but i was thinking of much longer steeps. Like 25 meter long steeps with ruts. Leave the ones you have though. That first one is a good intro one."; then "The long steep is not steep at all. It needs to be really steep and long. The ruts were nice. I would actually add those in some more places and we need to slow through them and they can rock your board sideways if you don't pick the right lines."; then "The rutty section looks good, but that is where if I go into the rut that should cause me to fall.") `land.js`, `physics.js` "Ruts", `world/ruts.js`; tests `longsteep`, `ruts`.
Must not break: pickers read place records, `smoothBase`, curvature only (not `ordinary()`, ground, landmarks), never move a short drop; from 10.7 mph a wall climbed across a groove throws ("make 10mph be the limit before falling instead of 8mph"); over 15 mph in a groove, a fall (`rutRide`; "you should not be able to ride in a rut over 15mph.  You will wobble and hit the side and fall for sure."); friends never bail.
Details: `docs/features/long-steeps.md`.

### Grand hills
(the owner: "And you still are not getting what i mean my a long steep hill.   Leave what you have, add two more spots though that are like THIS.", with two photos; then "the grand hill is actually a bit too long.  It still does not feel steep at the top.  It needs a drop into it I think.  I was not sure why HowLau stopped there.  maybe a few trees near the top to show the angle a bit more?  and the ruts are straght some and should be curvy, not criss crossing curve, but not just straing down.  Water does not take a path straight down.  There should be a clean line down though, even if it turns a bit."; then "grand hill ruts still just run down the sides along the trail.  They don't really force you to find a line.  and it still is not giving me a sense of steep.  Try a few more trees on the left at the top and then a couple near the edge further down to try and show depth?") `land.js` "Grand hills", `ruts.js`, `forest.js`; `tests/grandhill.test.mjs`.
Must not break: `HILL_LIST` bounds are numbers; displaced features stay counted; groove walls 0.8 m off the line; no traffic.
Details: `docs/features/grand-hills.md`.

### Trail skills features
(the owner: "Should add the occasional mountain bike obstacle near the side of the trail. Seesaw, balance beam, etc. they are fun on onewheels too."; then "Put the mountain bike skill things right in the middle of the path actually because they are hard to see.") `world/skillplan.js`, `world/skills.js`; `tests/skills.test.mjs`.
Must not break: each stands ON the centre line (the trail within its `wander`; no rock, ledge or kicker); its surface never steps (but a drop's end, down); friends ride round it (`buddy.js` `SKIRT`); the seesaw has no state, is 6.6 m, picked as 6 (`lengthen`; keep `SPECS.seesaw.L`); waves: `SPECS.wave` is the picked 12.8 m, `growWave()` builds the longest `WAVE_LADDER` variant allowed (all 12.8 m with humps 4.8 m apart today); no top-level value across the `land.js` / `skillplan.js` cycle.
Details: `docs/features/skills.md`.

### Trail traffic
(the owner: "Add mountain bikers randomly on the trail both coming and going. And then have other onewheelers just sending it full throttle on the track and hooting and hollering as they go by us. Both coming at us and passing us sometimes."; "Add hikers as well"; "the hikers and what not should be right on the edge of the trail".) `world/passersby.js` (logic), `world/folk.js`, `world/traffic.js`; `tests/passersby.test.mjs`, `tests/chatter.test.mjs`.
Then "The hikers are a bit too quiet now, bump up their chances of saying something a little bit." and "The first Karin, Hiker, ranger, etc should all say something the first time. that way people playing for the first time know there are voices." (`PASSER_SPEAK_CHANCE`, `FIRST_KINDS`). Rangers, Karens always ("The rangers should always speak"; `SHOUT_WAIT`).
Must not break: never solid, never in the way; onewheelers hold `ONEWHEEL_SPEED` 32 mph (`steady`); lanes at the tread's edge, oncoming and overtaking on the player's LEFT; shouts go through `chatter.js` (one speaker at a time) from the `SHOUTS` / `LINES` text the recordings were made from.
Details: `docs/features/traffic.md`.

### Friends
Up to two riders on real `BoardSim`s (decision above; the owner: "the other riders match my speed too well. If I slow down they should not slow right down. Fine for them to get ahead of me and then realize it and slow a bit for me to catch up. Or get way ahead and pull over and wait for slow poke ... and have a comment about it", "the other riders should just slow a bit here and there to let me get in front", "Don't let riders clip through each other"). `rider/buddy.js` (lead, pace, wait, yield, ponder, pit, chase), `rider/friends.js`; `tests/buddy.test.mjs`.
Then (2026-12-01): "other riders are not able to get in front of me anymore.  they are always way back.": left behind at a slow place, a friend chases to the front (`LEFT_BEHIND`).
Must not break: distances to people are metres on the ground / of trail (`trailLength`), never `s`; riders who are up are solid (`separate`, `RIDER_SPACE` 1.25 m, the player never moved), one who is down is a pile-up; go to the fallen body (`rider.root.position`), not the board; check the four-place friends screenshot before changing leads, sides or the lift.
Details: `docs/features/friends.md`.

### Taunt
(the owner: "And I want a way to taunt the friends. L1 on the controller should give them a verbal taunt and then they will ride more aggressively and it will feel more like a race. Press it again to verbally move back to a friendly pattern.") L1 / LB or key G toggles the friends race / friendly (every ride starts friendly; Solo nothing); lines `PENDING_TAUNT` in `tools/voices.mjs`, silent until recorded. `buddy.js` race mode; `tests/taunt.test.mjs`.
Then (2026-12-03): "We also need to work on the other riders when we taunt. They just seem to match my speed. We were going 20 together and then I floored it and they just stayed right in front of me at the same distance. They need some racing logic if we can.": racing friends ride flat out (no player speed in the target; `V_RACE`), pull away or come by; friendly unchanged (hashed rides in `tests/taunt.test.mjs`).
Details: `docs/features/taunt.md`.

### Look behind
(the owner: "i want to press a button to have a look behind me camera. r1 on the controller."; then "R2 should be jump. R1 should be lookback. I am using a PS5 comtroller") Hold RB / R1 (button 5) or key B: a hard cut to the front of the board looking back ("for the reverse camera just have it swtich to reverse, not spin around"; `tests/lookback.test.mjs`).
Must not break: riding only, never in a fall; still third person; no touch button; RB is still next step in menus.
Details: `docs/features/controls.md`.

### Body collision
(the owner: "i think the collision with objects (rocks, boulders, trees, etc) is for the board only and not the rider. If either hit things you should fall.") The leaning body (four parts, `bodyPoints`) is tested at its own height after the board; into a solid over `BODY_CRASH` 2.4 m/s is a fall (`sim.bodyHit`), slower a bump. `physics.js` `_bodyHit`, `dims.js`, `collideAbove` in `groundcover.js` / `slowplan.js` / `lakeplan.js`; `tests/bodycollide.test.mjs`.
Must not break: upright is as before; heights come from the solid's own source (`boulderTall`, cover `tops`, lake `top`), never a second copy; a collider without `collideAbove` counts as tall; tread rocks, sign panels, bridge rails keep their own rules.
Details: `docs/features/body-collision.md`.

### Voices
Recorded speech, one mp3 sprite per speaker (decision above; the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer Float. Get it?'", "All the hikers and what not should have their lines recorded"; the Trooper and the Mannequin swapped voices: "I feel the mannequin voice and the trooper voices are reversed"; "Rootbeer is also known for singing a song in the ruts.  I forget how it goes but it is something about the rut itself."; "redo the rut song.  Cut out the whole last part from the Rootbeer part."; "Gent;s line that has Chin up needs to be redone, it does not sound like all his others"; "Record some conversations between the riders.  Do a trial with just Rootbeer, Howlau and Gent.  Rootbeer and Howlau are brother in laws.  Rootbeer married his sister.  Gent is visiting from England and they are showing him these trails."; then "Ok the conversations are great.  Can you make a bunch more between the different characters.  I don't have any other backgrounds or relationships for the rest so it is all up to your imagination."). `chatter.js`, `audio.js` `Sound.say`, `hud.say`, `tools/voices.mjs`, the `voices` skill; `tests/chatter.test.mjs`.
Must not break: lines change in `tools/voices.mjs` (or `SHOUTS` / `LINES` in `passersby.js`), never by hand in `voices.json`; one speaker at a time, priorities and cooldowns keep it sparse (the grit must not be buried); a character without a `voices.json` entry is silent; the rut song (`rutsong`) is only the PLAYER's Rootbeer, once per rut section (`RUT`) and at most every 10 minutes ("Don't sing the rut song more than once every 10 minutes."), a fall cuts it off.
Bart Miller (the owner: "Do we have any dialog in the game about the most famous onewheeler and his nosedive, Bart Miller? Bart Miller is widely known in the Onewheel community for a high-speed nosedive crash captured on camera while riding alongside a vehicle."; "Oh that would be good to work it into when people take a nose dive. Be good to add a couple of conversations between the riders about it too."): `BART_LINES` now and then at a nosedive or pushback (`BART`, `?bart=1`; `tests/bart.test.mjs`); a real person: no jokes about his injuries, no drinking, nothing invented or insulting.
Conversations (`CONVOS`, 56): their rules in `voices.md`; new ones at the END, in character (nothing invented about Rootbeer or HowLau), appended to the sprites.
Details: `docs/features/voices.md`; recording log `docs/voices.md`.

### Pile-ups
(the owner: "Build it on the main game and it is if anyone falls and anyone else hits that player or board, they go down too. Anyone could hit anyone...it can be funny actually. Should have dialogs for it as well.") Not trail traffic. `src/pileup.js`, `buddy.js` `_avoid`, `chatter.js`; `tests/pileup.test.mjs`.
Must not break: decided in `pileup.js` only, from `sim.crashed` each step (`PILE_V` 3 m/s; friends creep past under it, `V_PAST`); health as a fall (x0.8), never the ambulance alone; planned falls wait (`FALL_CLEAR`); lines recorded (`PILEUP_LINES`).
Details: `docs/features/pileups.md`.

### Wildlife
(the owner: "Add some animals. Deer, a bear, squirrels, etc.") `world/fauna.js` (logic), `world/critters.js`, `world/wildlife.js`; `tests/fauna.test.mjs`.
Must not break: not colliders, never in the way; `blocked(x, z)` is the ONE predicate for where nobody is put (add a landmark's footprint there and nowhere else); animals mind the player (`riders[0]`), not the nearest rider; changing `SEED`, `minOff` / `maxOff` or `WHO` moves everybody: look at the start again.
Details: `docs/features/wildlife.md`.

### Pop-in
(the owner: "there is too much pop in, especially from shadows. Thoughts on how to fix that? Maybe a little less foilage/flowers and trees?") `tools/popmeter.cjs`, `forest.js` (caster rule, LOD0/LOD1 fade), `trees.js` (`uFadeIn`, `uShadowCap`, `uEye`), `env.js` `shadowPlan`, `util.js` `castsInto`; `tests/shadowcast.test.mjs`.
Must not break: casters are picked by where their shadow falls (up-sun), and enter beyond the end of the shadow-to-dapple fade; no hard LOD swap; the light stands far enough up-sun for every caster (`sunDistance`).
Details: `docs/features/pop-in.md`.

### Title screen steps
(the owner: "We need to rethink the selection process here. I am fine with it being the rider selection step, the friends selection step, the ride settings step and then Let's Ride!") `src/menuflow.js`, `index.html`, `main.js` `goStep`; `tests/menuflow.test.mjs`.
Must not break: no scrolling at 390 x 664, 844 x 390, 874 x 292; 44 px targets; returning players open on step 4; paused, Resume on every step.
Details: `docs/features/menu.md`.

### Start at (checkpoints)
(the owner: "I need a way to start at different checkpoints so i can test different areas. I did not even get to any ruts that time.") Settings step: Start, or ‹ kind › and Next (n-th one); `?start=ruts:2`, `?z=`. `src/checkpoints.js`, `main.js` `pickStart` / `resetTo`; `tests/checkpoints.test.mjs`.
Must not break: places come from the pickers only (no ground sampling); start `LEAD` 80 m of trail before, slid back off skills, fords, steeps, ruts; never in localStorage (sessionStorage across a reload only); a pick is a fresh ride (health, TOP, distance from there).
Details: `docs/features/checkpoints.md`.

### Brush runs
(the owner: "We should have a section of trail that runs through bushes that are chest high. This happens. A longish section too so we feel lost in it. Hard to tell what is coming up and not a lot of room for error. Can just be smooth sailing through it through, no logs or rocks.") `world/brushplan.js`, `forest.js` `_brushRun`, `physics.js` `BRUSH_*`; `tests/brush.test.mjs`.
Must not break: the picker never samples the ground (a run holds the tread through `ordinary`); skills, posts, animals and traffic keep off it in their own files; within 0.7 m of the centre line it costs nothing.
Details: `docs/features/brush.md`.

### Slow areas: boulder gardens, trail splits, fords
(the owner: "Need more areas to force a slowdown. Some stream crossings with large flat rocks to go over. Some sections with boulders to work around, etc. trail splits but each side is only half as wide.") `world/slowplan.js`, `skillplan.js` `splitBeams`, `land.js`, `physics.js`, `groundcover.js`, `signs.js`; `tests/slowareas.test.mjs`.
Then: "For the stream crossing the rocks need to be closer together all the way across like you could actually ride over them. And I can drive full throttle into them and i just slow down, but i should crash if I don't go like 12mph or less through it is what I meant. They are areas that require slowdown, not force slowdown. Same for any other areas you added for slow down spots."
Then: "the split is good, but that should not limit me to 12 mph.  it is not even rutty or anything.  it is just making me fall for no reason."
Then: "again, the boulders are forcing me to slow down.  Just let me go through there.  The boulders will make me crash if I can't control myself"
Then: "and add more trail splits and have one side have a skills obsticle like this.   again, i can go as fast as I can control, don't force me to go slow through those.  And make the split last WAY longer."
Then: "put a boulder or two in the middle of splits to make it harder. Put more boulders to the sides of the boulder sections so you can't just go around them. This is coming along nice!"
Then: "couple more boulders in the trail in the boulder section.  You built a wall on either side.  I meant to just have a them scattered on the sides of the trail and go quite a bit out from the trail so it is not easy to just go around all the boulders."; "i hit a boulder and just bounced off of it.  Was like 9mph" (`CRASH_ROCK` 2.4 m/s); "make the rock boulder sections twice as long, they are great".
Then: "And loosening the garden spacing still feels like it would help" (80 to 146 m).
Must not break: nothing drags; only a ford over `SLOW_CRASH` (14 mph) is a fall ('rock'), never a friend's; boulders solid, flanks 1.5 m apart; slabs bank to bank; pickers read records only; `out.d` true offset, `out.t` tread distance; pick +1 (the left, tested by riding) is the plain default, no friend on a beam.
Details: `docs/features/slowareas.md`.

### The ambulance
(the owner: "If you crash from a 30mph+ nosedive there should be an ambulance and the ride is over."; 2026-12-01: "make it so falling at max speed just does a lot of damage, not instant kill anymore") `src/ambulance.js`, `world/rescue.js`, `rideover.js`, `audio.js` `siren`, `main.js` state `'over'`; `tests/ambulance.test.mjs`.
Must not break: only a fall that empties the health meter sends it (reason `'health'`; never a nosedive alone; `?health=off`: nothing); other falls get up as before; `respawn()` refuses while `ambulance.holds`; it is stepped in `tick()` (so `__tf.ambulance.send()` + `__tf.run` play it out), is not solid, and costs nothing until sent.
Details: `docs/features/ambulance.md`.

### Health
(the owner: "And i think we have a "health" meter. The more you fall the more damage you take. Falls at different speeds take more damage. And then the ambulance carts you off when you run out.") `src/health.js`, `hud.js` meter, `main.js` `onCrash`; `tests/health.test.mjs`.
Must not break: damage only in `onCrash`, the player's, while riding with no ambulance (0 always sends it); a 30 mph+ nosedive is 60 + 3 per mph over 30, at most 78 (`nosediveDamage`), never a knockout by itself; 5 to 7 falls at 15 to 20 mph (the test); reset on a new ride, not on Resume; `?health=off`.
Details: `docs/features/health.md`.

### Art styles and the launch page
(the owner: "Ok, I just love all the art styles.  On the first start page that just had the Click to Float button, we can add in the different art styles to select to load up.  Can we load that screen real quick and then load the rest of the app after with the correct textures."; "sorry I meant this page.  I just want 1-6, not 7 and 8.") `src/styles.js` (no imports, no three.js, no DOM), `index.html` `#launch`, `tests/styles.test.mjs`.
Must not break: a style is a look only; Original is the fallback and its shader text stays byte for byte; new visuals are written for Original and a style kit replaces only what it lists (a `KITS` table with a default, never a bare ternary); a new feature is checked in each ready style before it ships; the launch page paints with no dependency on `app.js`.
Details: `docs/features/art-styles-plan.md`.

### Headlight
(the owner: "How hard would it be to have the lights in the front of the onewheel actually cast light on the sunset setting? There are some points that are a bit dark and it would look cool to have the headlight showing light. But is that costly for the GPU?"; "Yes go ahead with both") At a sunset on High and Ultra one SpotLight (no shadows) on the player's board lights the way of travel. `timeofday.js` `headlightWanted` / `headlightLevel`, `board.js` `addHeadlight`, `env.js` spot guard; `tests/headlight.test.mjs`.
Must not break: decided at boot, never added or removed mid-ride (off = intensity 0); day and Low/Medium have no light and no patch; off on the title screen, in a wipe-out and once the adapt ladder sheds (rest of the ride).
Details: `docs/features/headlight.md`.

### Step off at a stop, quick stop
(the owner: "Is it possible that when a rider stops he steps off the board and the board drops to it's resting position. They can keep their rear foot on and take the other foot off and put their hands on their hips? Or maybe there is a button to do it, which would allow us to try to perform a quick stop. and then when I press forward he puts his front foot back on and goes.") Stood still 0.8 s, no input: front foot down, hands on hips, board on its tail; X / Square or key X: a quick stop moving, off / on stopped. `rider/stepoff.js`, `physics.js` `QS_*`, `rider.js`, `poseBoard(…, rest)`; `tests/stepoff.test.mjs`.
Must not break: a look only (the input reaches the board the same step; friends' rides unchanged); the quick stop never falls or nosedives, mirrored by `travelSign`, never in the air; no touch button; X while riding only.
Details: `docs/features/step-off.md`.

### Time of day
(the owner: "The ride should be at sunset time too".) Day (default, unchanged, the easy level) or Sunset (the harder one: "We should mark that the Daytime level is easy and the Sunset level is harder. The visability is tougher....and it is awesome.", tagged on the picker). `src/timeofday.js`, `env.js`, `post.js`; `tests/timeofday.test.mjs`.
Must not break: the light is baked into shader text at boot, so a change reloads like a preset; judge the palette with post on (sky values are linear and dark on purpose).
Details: `docs/features/time-of-day.md`.

### Controller
(the owner: "Make sure you can use a controller from the opening menu all the way through the game with haptic feedback".) `padnav.js`, `padui.js`, `rumble.js`, `input.js`; `tests/padnav.test.mjs`, `tests/rumble.test.mjs`, `tests/input.test.mjs`.
Must not break: RB / R1 is look-back, never jump; riding sticks unchanged (the right stick looks round only in the Workshop); every send is short and `stop()` runs on pause, crash end, disconnect, a hidden page; no rumble while cruising; the menus still fit with the hint bar.
Details: `docs/features/controller.md`.

### Riding-straight motion
(the owner: "The riders need a bit of animation when they are riding straight. If they are turning it is ok, but when i have a straight line we are all so stiff. Just a little bending of the knees and raising and lowering a bit of the elbows would work. Maybe even a head turn back towards the camera as if they were checking what is behind them. Like i do.") `rider/idle.js`; `tests/idle.test.mjs`.
Must not break: visual only; hips only drop; off in turns, air, falls, preload.
Details: `docs/features/rider-motion.md`.

### Graphics pass
(the owner: "Try doing a graphics optimization pass like mentioned above.  And loosening the garden spacing still feels like it would help.  After that do another code review.  We have over night for you to work.  Could loosen the tree spacing away from the trail as well if it would help.") `post.js`, `env.js`, `forest.js` `THIN_CURVES`; `tools/gpucost.cjs`.
Then: "I think you could do a few less trees as well to help with performace.  Performance is fine on High, still unplayable on my iPad at Ultra.  But if we free up some head room then we can add more details to other things as they come up": `quality.js` `TOUCH`. "I still think you could cut the amount of the number grass objects in half and it would still look good and increase performance?": `groundcover.js` `GRASS_THIN`, `?grass=1` the old amount.
Then (2026-12-02, off the trail in a thick stretch): "I went off the trail and see all these trees close together and foliage.  This is where i think we could save triangles by thinning these areas out?  Also there are a bit too many branches that grow over the trail and block the vision.  It is good here and there but there are too many.": `forest.js` `CROWD` (`?crowd=0`), `OVERHANG` (`?overhang=0`).
Must not break: High's look (compare shots, `tools/imgdiff.mjs`); thinning drops a tree, never moves one (both switches off is the old forest, bit for bit); nothing is crowded out within 6 m of the dirt; low leaves over the centre line only in one stretch in five.
Details: `docs/features/graphics-pass.md`.

### Long bridges
(the owner: "is there a really long bridge to go over?  Because that sound is so satisfying!!!!"; then "oh I can just go off the side of bridges.  THe railings do nothing.") `land.js` "Long bridges", `structures.js`, `water.js` (one sheet), `buddy.js` `deckHold`; `tests/longbridge.test.mjs`.
Must not break: a river place with a wide `flat` (all keep clear by reading it), reach inside the slot; the deck never steps (`onDeck` end to end); friends single file, nobody passes on it; an earlier river would move a short steep drop; rails are one geometry (`railCollide`) for mesh, boards and bodies, deck proper only.
Details: `docs/features/long-bridges.md`.

### Segment timing
(the owner: "Lets add in some timing of segments.  Different parts of the ride and how quickly do i make it through those segments.  Remember the best times etc.") What is timed, where it shows: `segments.md`. `src/segments.js`, `src/times.js`; `tests/segments.test.mjs`.
Must not break: game time, the player only; pickers asked only just ahead (cold, 0.5 s); void if the ride began or was reset inside, back over the start, a jump or cut, the ambulance; a fall only costs time (`respawned`).
Details: `docs/features/segments.md`.

### Burnt forest
(the owner: "Dis you ever do a burnt forrest section?" then "Ok, if you just use the trees we have with no texture or leaves they look burnt.  Try that first.  Try 400m") Leafless charcoal trees on char and ash (sizes, spacing: `burnt-forest.md`). `world/burnplan.js`, drawn by `forest.js`, `trees.js`, `terrain.js`, `groundcover.js`; `tests/burn.test.mjs`.
Must not break: only pictures, checkpoints and segments import burnplan.js; its picker reads records only; charred trees go last in a buffer (leaves draw `green`); the tread keeps its dirt.
Then "Add just a couple of flowers in the burnt forrest as signs of hope.  Just a couple.": `hopeFlowers` (2 to 12 a burn, off the tread).
Details: `docs/features/burnt-forest.md`.

### Valley meadow cards
The flower cards show 28 meadow species baked from the Valley catalog's plants, 20 to 30% still the old daisies (the owner: "The new plants look great"; "and do what you want with the plants"). `tools/bake_valley_cards.mjs`, `meadowcards.js`, `groundcover.js`; `tests/meadowcards.test.mjs`.
Must not break: one layer and draw call (`aTile`); species from the cell's own stream, never `rng`; no card over the tread; `?cards=old`.
Details: `docs/features/valley-cards.md`.

### Vistas
(the owner, with a photo: "I want to make a spot like this.  Where you can see the trail curving way off into the distance.  Would we need a bit less trees and such to increase the draw distance this far?") Every third mountain's way down: no forest, less haze. `world/vistaplan.js`; `tests/vista.test.mjs`.
Long views (then "it is great. 1. Try another one where you can see it going for a long distance in front of you curling and rolling over the hills like the photo I sent."): mountains 26, 44, ...: open, thin haze, ground to 1500 m.
Must not break: a look only (tested with and without); terrain's signed trail distance (`aLand.w`) keeps the far tread; far ground before thin haze (`rollFar`).
Details: `docs/features/vista.md`.

### Trail editor sections
(the owner: "What about making a trail editor that i could actually make some of these sections myself?"; "I was thinking i could edit on a desktop with a mouse and keyboard to make it easier. It could be in the same repo i suppose and just live at /editor? I just consider this a prototype that we may not keep so i do not want to screw anything up on the main game.") `editor/` writes a section's JSON; `/?section=draft` (or `=<url>`) rides it. `world/sections.js`, `land.js` "Sections" (`setSection`, an overlay), `sectioncheck.js`, `sectionload.js`; `tests/sections.test.mjs`.
Must not break: the game never imports `editor/`; no section = the base world, nothing changes outside the zone; pickers read `base*` names; what meets the world's own is dropped, with a reason; no step.
Then (2026-12-03): "I think you are underestimating how steep a hill a onewheel can climb. I just got up this steep! It took some side to side slow turns, but that is what we do in real life. Make 16 the max height before giving a warning and know that for yourself. When I had said STEEP, I meant this!"; then "Check that, make it 18!  I just got up an 18 with enough speed!": `SECTION_GRADE_WARN` 1.07 (18 m over 30 m), `MAX` 1.5.
Details: `docs/features/editor.md`.

## Publishing targets

`docs/rules.md`, `publish` skill.

## Gotchas learned the hard way

- **Stale builds.** Commit before building and quote the title screen's `build <short commit>` with each link; ask for it when the owner reports that a change "is not there" (`docs/gotchas.md`).
- **Load order is a feature.** Tree photos, ground textures and **the characters** block the title screen (the owner: "the characters need to all
  be loaded before it starts. It is weird without them"); a switch shows a stand-in at once (the owner: "The characters take to long to load when
  switching. Need to have a placeholder that goes there or something else"). `docs/features/rider-loading.md`, `docs/gotchas.md`.
- **The service worker keeps the files on the phone** (`?nosw` turns it off). **Publishing the artifact must always send `sw-manifest.json`** (and `sw.js` when changed). `docs/gotchas.md`.
- **Never put a time limit on a download** (`docs/gotchas.md`).
- three r187: use `PCFShadowMap` (not `PCFSoftShadowMap`) and `THREE.Timer` (not `Clock`).
- More (ez-tree, Node's `fetch`, asset hosts, `playwright`, terrain arrays, `prune()`; instanced meshes manage their own culled `count`): `docs/gotchas.md`, `tools/cullcheck.cjs`.
- Title-screen picks bind by their data attribute only (`button[data-q]`, ...): `docs/gotchas.md`.
