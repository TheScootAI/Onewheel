# Trail Float

A third-person onewheel ride on endless singletrack through a procedurally grown forest.
three.js r187 + Vite, plain ES modules, no game engine and no physics library.
`README.md` has the player-facing overview; this file is for whoever changes the code.

**Keep this file and `README.md` current.** A change that adds a module, tool, asset pipeline, control, convention or gotcha updates both in the same change.
**A new module (or test, tool, skill) goes into the Layout
tree in the same change**: `tests/docs.test.mjs` fails when a `src/` module is missing from it or a
file it names is gone. Re-measure trail-feature counts: `node tools/where.mjs <kind>` and
name the range (this file: z 0 to 31200, 43.4 km of trail).

**This file is loaded whole into every session and every helper, so it stays short** (the test
fails over 60 KB). A **new feature** gets its full write-up in `docs/features/<name>.md` and a 3 to
6 line entry under Features here (what it is, the owner's request quoted verbatim, modules, test,
the rules that must not break, `Details:`), a row in the table below, its modules in the Layout
tree and a line in `README.md`. Owner decisions and their quotes always stay here, word for word.
After moving text out, `node tools/docs_diff.mjs` proves nothing was lost.

## Read first: which doc for which job

Read this file, then ONLY the docs for the job (`docs/features/`):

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
| the Watercolour / Cartoon / Storybook / Pixar / Low-poly art style | `style-watercolor.md` / `style-cartoon.md` / `style-storybook.md` / `style-pixar.md` / `style-lowpoly.md` (then `art-styles-plan.md`) |
| memory / speed feel / board model / editor plan | `memory-budget.md` / `speed-feel.md` / `board-model.md` / `editor-plan.md` |
| the title screen's steps (`menuflow.js`) / rider switching / Start at (`checkpoints.js`) | `menu.md` / `rider-loading.md` / `checkpoints.md` |
| segment timing, the Times screen | `segments.md` |
| tail drag, steep descents | `tail-drag.md` |
| speed numbers, pushback, TOP / BEST / sound / controls / goofy / stepping off, the quick stop (`stepoff.js`) / the ambulance / health | `speed.md` / `sound.md` / `controls.md` / `goofy.md` / `step-off.md` / `ambulance.md` / `health.md` |
| how characters are built / motion on a straight | `characters.md` / `rider-motion.md` |
| a controller in the menus, rumble / haptics | `controller.md` |
| GPU cost, post chain, forest thinning | `graphics-pass.md` |
| the rider's body against solids | `body-collision.md` |
| the trail editor, `?section=` (`sections.js`) | `editor.md`, `docs/handoff/editor-section-contract.md` |
| Learn to ride (`tutorial.js`) | `tutorial.md` |

**Open to-do from the owner: `docs/next.md`** (read it first).

Elsewhere in `docs/`: `rules.md`, `gotchas.md`, `measurements.md`, `threejs.md` (before shadows, instancing, materials; read `node_modules/three`), `lessons.md`.

## Quick facts

- Run: `npm run dev` (:5173; `tools/wt-setup.sh` in a worktree) · ship: `publish` skill.
- Where: `tools/where.mjs <kind>` (trail features), `src/world/land.js` (the world), `src/rider/physics.js` (the board), `src/main.js` (loop, `window.__tf`).
- Screenshots only with `?frames=3`, `tools/shot.cjs` / `shotset.cjs`; no GPU: frame rate, sound, touch, gamepad are unverifiable (say so).

## Working with subagents

The owner's rule for every session and repo: use subagents as much as possible, orchestrate, run independent jobs in parallel, and pick each one's model (Agent tool `model`): `fable` design, hard debugging, judgment reviews; `opus` substantial implementation, refactors, careful review; `sonnet` simple fixes, tuning, tests, docs, publishing; `haiku` mechanical lookups.

Brief each fully (it knows nothing else). Decisions and the final report stay here; name each job's model.

## Commands

`node tools/testsum.mjs [pattern]` prints failing tests and the first error line (full log saved): use it, not raw `npm test` (about 5 minutes). Other tools: `docs/measurements.md`.

Skills: `.claude/skills/`. Hooks (`.claude/settings.json`): `session-start.sh` installs packages; `check-edit.sh` syntax-checks edited JS and runs the matching tests; a failure is real.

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
    Friends: Features. Timings: `speed.md`.
    **Speed scale** ("lets try adjusting the speed.  it still feels a slow."; "to be clear on speed.  What is 30mph now should be what 20 feels like I think"; picked "Real speed up 1.5x, numbers stay"; "i think it is a simple adjustment of the math is all for the speed."): the world plays `SPEED_SCALE` 1.25 times the wall clock (the owner of 1.5: "that is too fast.  I think you did 1.5x from what we had?  try 1.25") (`main.js` `tick`); numbers untouched. `tests/speedscale.test.mjs`. Then "ok, finish what you started, but if I want to tweek it further just to get the feel of the speed, could we just change the formula and try it and then once I find the right feel then you do the rest of the physics work?": `?speedscale=<n>` is saved, shown on the build line; `speed.md`.
    Feel pass (the owner: "I think you should take a pass.  Hikers, animails, bikers, should not be faster.  Other onewheelers would be so they pass by us.  And then the physics for everything should feel right."): hikers, bikers, animals keep the wall clock, onewheelers the world's; a board in the air and a fall keep the wall clock (`BoardSim.pace`); on the ground the world's. `speed.md` "Feel pass".
  - Default rider is **Rootbeer**, HowLau second (the owner: "Make rootbeer the first and default character.  Make howlau the second"; `DEFAULT_RIDER`). Shoe soles on the mannequin are dark, not white.
  - The rider **Rootbeer** is the owner (it was first labelled "You"), dressed from their photo ("Use this photo as reference and try the new technique",
    "Replace the old Rootbeer with this look"): `docs/features/rootbeer.md`. Change the look in
    `tools/rider_rootbeer.mjs`, not in the `.glb`. Race plate "51", left thigh.
  - **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) each by its own `tools/rider_<name>.mjs`. Pixie has her own hair ("Pixie is just a clone of
    Michelle. She needs a different hair style": a spiky violet pixie cut). No voices until
    `voices.json` has an entry: a character without one is silent. Recipes: `docs/features/characters.md`.
  - **HowLau** (display name exactly "HowLau"; id and file `howlau`) is a friend of the owner's, from a photo ("Make a character called HowLau for him") (`tools/rider_howlau.mjs`;
    plate "59", left thigh).  `characters.md`.
  - **Redwood (Easy) steers from anywhere on the touch screen** (the owner: "When in redwood mode there should only be the right stick for turning no matter where i touch. On the phone i tend to grab in the middle and sometimes it is the left stick and i can't turn"): superseded: touch splits as in Skyline (`steerOnly` unused).
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    `tests/input.test.mjs`. Jump is Space, gamepad A (Cross) or the right trigger R2 ("make right trigger be jump"; "R2 should be jump. R1 should be lookback. I am using a PS5 comtroller"), never RB, and an on-screen
    button on touch screens (right edge, a little below mid-screen: the owner asked for it there; with Look (hold), Stop, Taunt: "how do i look back, stop, taunt, etc?"). Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".
  - **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS` (`boardstyle.js`).
  - **The Workshop** (the owner: "Add a workshop from main menu where you can customize your board
    by picking the color of your railguards and bumpers for now. It should be it's own screen with
    the board up on a workbench in the resting position").
    Details: `docs/features/workshop.md`.
  - Wipe-outs use the full-body ragdoll, never a canned animation.
  - **Other people on the trail** ("Trail traffic": sparse, random, never solid, never in the way; lines are one table, `SHOUTS` in `passersby.js`). Onewheelers hold 32 mph ("The NPCs that pass by on the onewheel need to maintain like 32mph even around corners so they take off. I was able to keep up and even get ahead of him and since he looks bad, it is not great.": `ONEWHEEL_SPEED`).
  - **The camera stays calm in a wipe-out** ("when I fall the camera does a lot of jiggling.
    It should not"): `FALL_FOLLOW` in `camera.js`.
  - **Speed is top centre; the timer, battery, distance, health and `#top` top left** (the owner: "The speed should be in the top center of the screen.  And then move the timer to where the speed is now"). `#top` "TOP 26.0 mph · BEST 27.4" (the owner: "we should record your
    top speed in the upper left"; `tf-top-speed`); a best toasts "New top speed 26.0 mph". `speed.md`.
  - **Friends, not a race.** Up to two riders come along ("we are friends on an adventure
    ride together"): they let you pass ("if I send it and get in front for a bit that is fine"), catch up and take the front again ("the closest to a race we get"). No timer, positions or score; the taunt is opt-in ("Taunt"). Picked on the Friends step (Solo = none); "friends should default to Howlau and Gent". `friends.md`.
- **How steep is "steep"**: +18 m over 30 m (about 107% grade), climbed with side-to-side turns ("When I had said STEEP, I meant this!"); no mountain-grade defaults. `editor.md`.
- The owner plays on a phone held sideways (about 844 x 390 CSS px). Default is **High** everywhere, a phone included
  ("default to high quality not low", 2026-11-29): `pickQuality`, key `tf-quality-v2`; `adapt.js` sheds load. Ultra Lite was removed ("ultra lite is still unplayable.  So no need for it."). The
  title screen must fit that height (`index.html`); for performance ask for the pause menu's FPS readout.
- **Sound has to be heard on the phone's own speaker** ("I am not hearing sound"). Keep all three fixes (a tap, the silent switch, `LEVEL`: `sound.md`). The
  owner then said "the voices need to be louder": `VOICE_RMS` 0.11 / `VOICE_PEAK` 0.41, and the riding bed
  ducks to `DUCK` 0.4 under a spoken line. Later: "sound is not working from the start, i have to go in and adjust the sound to get it to work" (`sound.start()` on the first tap). Then "the sound is gone until i touch the screen again": pause only mutes. **There is no sound on / off
  control** (removed at the owner's request, 2026-11-29). The wind is muted ("lets try muting the background \"Wind\" sound": `WIND_LEVEL` 0, `sound.md`).
- **The tyre on dirt is the sound the owner cares about** ("the sound of the tire going
  over dirt when you are on a trail that is VERY ASMR"): `gritBuffer` in `audio.js`, separate grains. Made sandier: "less gravel and more sandy"; the gravel was "annoying, not ASMR" (10 dB down), "a smidge lower" (2 dB); then "still hard
  on the ears": `GRIT_LEVEL` 0.12. `sound.md`.
- **Bridge planks** (the owner: "a sound effect for going over bridges that sounds like going over wood planks. Thump Thump Thump Thump Thump real fast"): `Sound._planks()`; `sound.md`.
- **Pushback beep and haptic buzz** (the owner: "When I hit pushback there should be a slight
  beep, then haptic feedback as it approaches nosedive territory. That is what the real onewheel
  does"). `sim.beep`, `sim.haptic`; `Sound._warn()` ("just one beep", twice
  "a bit quieter"), `rumble.js`; HUD "Ease off — nosedive risk". `tests/physics.test.mjs`; `sound.md`.
  Then "Also there is no haptic feedback in the controller when I hit pushback": firmer. "remove the first pushback beep": no 22 mph sound. "lower the volume of the pushback "haptics"": the buzz sound is half (`Sound._warn`). Then "also lower the volume down some more for the pushback warning.  for me, it is always on.  I think in workshop we could have some board tuning settings and turning off pushback warning could be one of them." and "The pushback sound was faster.  Was that because it is starting later so it is already at the max warning?" (yes): the buzz rises over `BUZZ_RAMP` 3 mph; Workshop "Board tuning" switch (`tf-board-tune`); `sound.md`, `workshop.md`.
- **Voices** (the owner: "dialog voices for things like when people fall to make comments and
  such, or fun noises when people bonk etc. Use all the onewheel lingo"): see Features, "Voices";
  the recording history is `docs/voices.md`.
- **Control modes** (the owner: "add a simple control mode. You just go 13 mph and all you do is turn and jump. It is called Redwood (Easy) Mode. Current controls are Skyline (Advanced) mode"); kept in `tf-controls`; a new game defaults to Redwood (the owner: "Default a new game to Redwood controls"), a saved pick wins. The **speed picker** (the owner: "For redwood mode have a speed selection on the left. 10.15.20 mph speeds to select"; "10 mph in bottom and 20 on top and stop button at bottom") is superseded: "Let's change redwood mode to not have the speed selections on the left.  It controls the same as Skyline, except the max speed is 25 so there is no worry of nosedive." Redwood is Skyline's sticks capped at `REDWOOD_MAX` 25 mph (`physics.js` `vCap`, `controls.js` `applyControls`). Gentler steering (the owner: "Also maybe redwood should not only top out the speed but also make the turning less sensative so people don't go flying into the first tree."): reverted ("That steering change to redwood makes it to hard to turn.  Revert it"): `REDWOOD_STEER` 1. Rocks never wobble a Redwood ride ("No rock wobble on redwood.": `wobbleFalls` off); roots are the logs, no more. `tests/redwood.test.mjs`; `docs/features/controls.md`.
- **Pause / back to the menu** (the owner: "how can I get back to home screen/settings?"). P, Esc, gamepad Start, `#pauseBtn`.
- **Goofy riders** (the owner: "have Trooper and Ranger ride goofy"): right foot forward. `GOOFY` in `rider/rider.js` . Details: `docs/features/goofy.md`.
- **The trail has to read at a glance**: check the phone-preset screenshot before changing ground colours. Title screen fits 292 px (`menu.md`).
- "Much better graphics" is a standing goal. Scanned assets beat procedural ones (`add-scanned-asset`). Characters first: "If there is one thing to up the budget on slightly i would say it is the character models if need be".

## Verifying changes

Read `docs/rules.md` ("Verifying changes") before claiming something works (`playtest` skill).

## Layout

```
src/
  main.js  boot, game state, tick() / present(), debug hooks
  offline.js  service worker
  quality.js  detail presets
  input.js  keys, mouse, touch sticks, gamepad: one stick mapping
  controls.js  Redwood (Easy): the 25 mph cap
  padnav.js  menus by controller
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
  tutorial.js  Learn to ride: the beats, cards
  riderload.js  rider switching: prefetch, last pick wins
  camera.js  chase camera, calm in a wipe-out
  hud.js  speed, battery, distance, TOP / BEST, toasts, subtitles
  audio.js  all sound, synthesised; voice sprites
  voiceslice.js  voice lines cut from a sprite by byte range, decoded LRU
  post.js  light shafts, bloom, grade
  chatter.js  who says what, when
  course.js  which ride: always the endless trail
  sectionload.js  ?section=: an editor section laid
  timeofday.js  day or sunset: light presets, the pick
  boardstyle.js  the Workshop's colour choices
  styles.js  art styles: the registry, the pick
  storybook/
    paint.js metrics.js trees.js props.js ground.js build.js figure.js  Storybook
  toon/
    kit.js trees.js props.js character.js  Cartoon, Pixar
  workshop.js  the Workshop screen: scene, colour panel
  downloads.js  loading manager, failed URLs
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
    paper.js treemetrics.js  Low-poly facets, tree sizes (pure)
    lowpoly.js  draws Low-poly
    ruts.js  ruts: a strip over the tread
    signs.js  trail signs (canvas atlas)
    brushplan.js  brush runs: where, how deep
    bermjumps.js  berm jumps: where, what shape
    burnplan.js  burnt forest: where, how burnt
    vistaplan.js  vistas, long views: where, how open, haze
    slowplan.js  boulder gardens, splits, fords: where, shape
    skillplan.js  skills features, a split's beams
    skills.js  draws them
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
    physics.js  BoardSim; sign conventions at its top
    buddy.js  a friend's riding brain
    friends.js  the two friends' boards, bodies, characters
    dims.js  board dimensions shared by physics and models
    board.js  board model + poseBoard()
    rider.js  pose solver
    stepoff.js  stepping off at a stop, the quick stop
    idle.js  riding-straight motion
    skin.js  rigged character driven by the solved joints
    ragdoll.js  Verlet ragdoll for wipe-outs
    merge.js  collapses rigid parts into few draw calls
    dust.js  tyre dust
tests/
  helpers.mjs  autopilot ride, shared helpers
  passersby-harness.mjs  player, friends, traffic
  bermjump-ride.mjs  rides a jump
  sections-world.mjs  world outside a section, hashed
  fixtures/  section-*.json
  pileup-crew.mjs  player and two friends, pile-ups
  tutorial.test.mjs  Learn to ride
  docs.test.mjs hud.test.mjs original-shader.test.mjs  FPS readout, Original's shader hash; rest in Features
tools/
  testsum.mjs  the tests, short
  where.mjs  a trail feature's count, positions
  shot.cjs shotset.cjs  headless screenshots (software GL)
  soundlevel.cjs cullcheck.cjs gpucost.cjs cpuframe.cjs imgdiff.mjs  measure
  swim.cjs  how much a painted style swims
  section_check.mjs  check an editor section, --ride rides it
  ship.mjs merge_branch.mjs wt-setup.sh  ship, merge, worktree
  make-artifact.mjs sw-manifest.mjs make_icons.mjs
  pack_ground.py pack_structures.mjs build_props.mjs bake_valley_cards.mjs  asset packs
  build_riders.mjs rider_kit.mjs  rider characters
  rider_rootbeer.mjs rider_bolt.mjs rider_ranger.mjs rider_pixie.mjs rider_howlau.mjs rootbeer_pads.py rider_howlau_blender.py
  voices.mjs voice_add.mjs voicelib.mjs voices_align_el.mjs voices_cut_gaps.mjs voice_levels.mjs  voices
  grades.mjs tailride.mjs  grades by kind; autopilot with tail drag
  sidewinder_profile.mjs  the Sidewinder GPX
  docs_diff.mjs  proves a reshuffle lost nothing
editor/
  README.md  the trail editor (/editor/)
.claude/
  settings.json  hooks
  hooks/  session-start.sh, check-edit.sh
  skills/  add-scanned-asset brief-helper merge-branch playtest publish tune-ride voices
docs/
  lessons.md voices.md measurements.md threejs.md rules.md gotchas.md
public/
  sw.js  the service worker
  manifest.webmanifest  web app manifest
  assets/  ground/ props/ rider/ structures/ styles/ voices/ grass_card.webp
```

## Rules that keep it working

**Headless-testable core** (tests and autopilot depend on it) must not import three.js or touch the DOM: `util.js`, `controls.js`, `adapt.js`, `ambulance.js`, `health.js`, `voiceslice.js`, `course.js`, `timeofday.js`, `boardstyle.js`, `styles.js`, `menuflow.js`, `riderload.js`, `padnav.js`, `rumble.js`, `segments.js`, `pileup.js`, `chatter.js`, `rider/{physics,buddy,idle,dims,ragdoll}.js`, `world/{land,fauna,passersby,lakeplan,paper,treemetrics,sidewinder,skillplan,brushplan,slowplan,bermjumps,burnplan,meadowcards,vistaplan,sections,sectioncheck,sectionload}.js`, `tutorial.js`.

**One world function.** Physics, meshing and placement all sample `land.js`; a mesh never has its own ground. Endless: per-cell, seeded, `CellCache`.

**Places** (`land.js` `placeAt`, `PLACE_ORDER`) arrive every 520 m: a record of numbers everything reads (deeper than `WADE_DEPTH`: a wipe-out, cause `water`). Rules (`docs/rules.md`):
- Shape wide things on `offTrail`, never `nearestTrail`; water sits in a basin and crosses on a bridge.
- **The riding surface must never step along the trail** (`_advance` treats a real step as a wall over `STEP_MAX`). No downloads.

**Things on the tread have two halves that must agree.** Rocks and root mats: `land.js` owns the list (`trailObstacles`), physics adds it, `groundcover.js` draws it. Change a shape in `land.js` only.

**Riding switch is just riding** (the owner: "you should be able to go just as fast backwards. That is just riding switch"). `BoardSim.step` mirrors its speed laws by `sw = travelSign`: same pushback, buzz and nosedive either way (`tests/physics.test.mjs`).

**Jumping** is specified in the header of `physics.js` and pinned by `tests/jump.test.mjs`. The
owner: "When i bonk, it should be, hold down jump to preload (the rider goes lower and lower) and then
release jump right as i hit the rock for maximum bonk. If i also push the stick forward right at that
moment I get an extra bonk boost." The RELEASE is the jump (`sim.preload`); a release from 0.14 s before
to 0.1 s after the wheel meets a rock or root is a bonk (held through: a knock, a speed wobble over 20 mph (saved by easing off or holding jump): "Spots like this over 18mph and not actually bonking these things should cause me to lose control.  Maybe not fall, but get squirrelly for sure."; "don't have me wobbling when on the trail at speed.  it is annoying.  It should only happen when I am off trail or running over rocks and logs and such"; "the wobble is to fast back and forth.  It is like a spaz" (`SW_HZ` 2.2); before it "I am also not having any issues with hitting rocks or logs when going over 20mph like we talked about"; then "and still, when I am going over 20mph and run over logs and rocks in the trail, I should loose balance and bail if I do not slow down or press jump to lower myself"; "And do roots cause wobble?  They should"); at a lip it adds the hop.  Landing crooked bails ("When i land at an angle i should bail. The faster i am going the less the angle needs to be"): air steering past the takeoff carve twists the nose; over `landAngle(speed)` is cause `sideways`. Details: `docs/features/controls.md`.

**Sign conventions** live in the header of `physics.js`; change one only with `tests/physics.test.mjs`.

**Shaders, LOD, foliage** (`docs/rules.md`): shared GLSL has one copy; foliage gives way to the rider (`PUSH_GLSL`); after a three.js upgrade read the console first (`installShaderPatches()`); a material patch needs a `customProgramCacheKey`; LODs cross-fade on one metric; plants never appear in a wave.

**Pop-in: never hard-cut what shows** (`docs/features/pop-in.md`; `tools/popmeter.cjs`).

**Sharpness is the last thing given up**: `adapt.js`'s ladder (`tests/adapt.test.mjs`).

**Stream, use, drop** (the owner, 2026-12-03: "Anything that can be loaded while we ride and then used when ready and then discarded from memory should always be a rule right?"): fetch during the ride, prepare just before use, drop after; preparing never blocks a frame. Characters still load before the title screen. Details: `memory-budget.md`, `docs/rules.md`.

**Presets need a reload** (`quality.js`).

**Game time vs wall time**: `simDt`, `tick()` / `present()` (`docs/rules.md`).

## Features

Each entry: request, code, test, rules that must not break, write-up. Owner quotes are binding.

### Mountains
(the owner: "How about adding in going up a mountain, a spot to enjoy the view and then coming back down. Maybe a switchback or two along the way?") `land.js` `mountain(k)` / `mountainAt`, `structures.js` `buildLookout`; `tests/mountain.test.mjs`.
Details: `docs/features/mountains.md`.

### Sidewinder
The Sierra Sidewinder downhill (the owner: recreate "the best onewheel trail" from its GPX; then "Build it as a separate ride from the menu as well as a spot you come to?"). `world/sidewinder.js`, `land.js`, `course.js`; `tests/sidewinder.test.mjs`, `tests/sidewinder-course.test.mjs`.
No menu pick now ("Remove the option for endless ride and sidewinder.  It is always endless trail"): `?course=sidewinder` is dev only.
Must not break: a mountain's zigzag with other numbers (`SW_G`); `setCourse` runs before anything samples the land.
Details: `docs/features/sidewinder.md`.

### Great lakes
(the owner, of the small lake: "I didn't feel like it was a lake. I thought it was just a river for a short stretch. Leave that as it is and add a new large lake to go around with the items".) `land.js` `greatLake(k)`, `world/lakeplan.js`, `world/greatlake.js`; `tests/greatlake.test.mjs`.
Details: `docs/features/great-lakes.md`.

### Warning signs and tutorial signs
("when there is a sharp corner add a trail sign so I know to slow down"; tutorial: "add signs at the start of the trail like that to intro the controls and then one by a rock to show how to bonk", "have the signs be much further apart", then "spread out some more"; look: "make the trail signs look like hiking trail signs. Brown and white"; then "And if the rider hits a sign and not just the sign post they should go down.") `land.js` `trailBends` / `trailSigns` / `tutorialSigns` / `signCollide` / `signPanel`, `world/signs.js`; `tests/signs.test.mjs`, `tests/signpanel.test.mjs`.
Must not break: `SIGN_RADIUS` 16.5 m follows the physics constants; a sign spot slides, never dropped.
Details: `docs/features/signs.md`.

### Landmarks
(the owner: "Some more things like a tv tower, etc as well".) `land.js` `trailLandmarks` / `landmarkAt` / `landmarkCollide`, `world/landmarks.js`; `tests/landmarks.test.mjs`.
Details: `docs/features/landmarks.md`.

### Berms, pump tracks and circuits
(the owner: "Add a pump track section and some berms to ride up on corners", then a closed circuit to lap; berms raised at "a little higher"; then "The berms still need to be a bit taller and they do not go through the curve far enough. You need to be able to ride the berm through and out of the corners": 0.75 to 1.21 m, full height from before the bend to after its exit.) `land.js` `trailBerms` / `trailPumps` / `pumpCircuitAt` / `dirtDistance`, `physics.js` bank and `PUMP`; `tests/berms.test.mjs`.
Details: `docs/features/berms-pump-tracks.md`.

### Berm jumps
(the owner: "There should be some spots where there is a boulder at the end of a berm that you can ride off of and get air"; then "you can make some work in the reverse.  I assume at some point i will turn around and run it in reverse.") `world/bermjumps.js`, `land.js`, `groundcover.js`; `tests/bermjump.test.mjs`.
Details: `docs/features/berm-jumps.md`.

### Flow sections
(the owner: "Another good couple of features would be for a section to have like 8-10 high berms alternating on either side of the trail so you can ride up one, turn, ride down and back up the other side.  It is very flowy."; then "Those 8 berms that we did need to be spaces closer. Want to be able to go right down one and up the other. So they need to overlap a bit.") Nine overlapping 1.4 m berms (`flowWall`), at z 522 and 44106. `land.js` "Flow sections" (`FLOW_LIST`); `tests/flow.test.mjs`.
Details: `docs/features/flow-section.md`.

### Steep drops
(the owner: "there should be some spots where the other riders come to a stop at and contemplate going forward because the drop is so steep. Always a fun time.") `land.js` `trailSteepDrops` / `steepAhead` / `trailSteepSigns`, `buddy.js` `_ponder`; `tests/steepdrop.test.mjs`.
Details: `docs/features/steep-drops.md`.

### Long steeps and rut sections
(the owner: "The steeps you have are ok, but i was thinking of much longer steeps. Like 25 meter long steeps with ruts. Leave the ones you have though. That first one is a good intro one."; then "The long steep is not steep at all. It needs to be really steep and long. The ruts were nice. I would actually add those in some more places and we need to slow through them and they can rock your board sideways if you don't pick the right lines."; then "The rutty section looks good, but that is where if I go into the rut that should cause me to fall.") `land.js`, `physics.js` "Ruts", `world/ruts.js`; tests `longsteep`, `ruts`.
Must not break: pickers read place records, `smoothBase`, curvature only; from 10.7 mph a wall climbed across a groove throws; over 15 mph in a groove, a fall (`rutRide`; "you should not be able to ride in a rut over 15mph.  You will wobble and hit the side and fall for sure."); friends never bail.
Details: `docs/features/long-steeps.md`.

### Tail drag
(the owner: "Now there is a down side of these hills and that is going down them. The tail drags and make a scraping sound and you loose control. The rider must commit and lean forward or go down hard! It is one of the hardest and most fun things to do, so we will spend some time to get it right."; then "So when heading down hill and pressing forward, the board should tilt down slightly so it is not scraping. That is why you need to commit and go! The riders should be saying something about that as well on these steeps. Most of my falls are going down these and also the most satisfying moments of riding one out.") Past about 37% down; stopped on it, a fall (cause 'tail'). `physics.js` "Tail drag", `health.js`, `audio.js` `_scrape`, `chatter.js` steep*; `tests/tailscrape.test.mjs`.
Must not break: the player only (`sim.tailDrag`; off, friends bit for bit); mirrored by `travelSign`.
Details: `docs/features/tail-drag.md`.

### Grand hills
(the owner: "And you still are not getting what i mean my a long steep hill.   Leave what you have, add two more spots though that are like THIS.", with two photos; then "the grand hill is actually a bit too long.  It still does not feel steep at the top.  It needs a drop into it I think.  I was not sure why HowLau stopped there.  maybe a few trees near the top to show the angle a bit more?  and the ruts are straght some and should be curvy, not criss crossing curve, but not just straing down.  Water does not take a path straight down.  There should be a clean line down though, even if it turns a bit."; then "grand hill ruts still just run down the sides along the trail.  They don't really force you to find a line.  and it still is not giving me a sense of steep.  Try a few more trees on the left at the top and then a couple near the edge further down to try and show depth?") `land.js` "Grand hills", `ruts.js`, `forest.js`; `tests/grandhill.test.mjs`.
Must not break: `HILL_LIST` bounds are numbers; displaced features stay counted; groove walls 0.8 m off the line; no traffic.
Details: `docs/features/grand-hills.md`.

### Trail skills features
(the owner: "Should add the occasional mountain bike obstacle near the side of the trail. Seesaw, balance beam, etc. they are fun on onewheels too."; then "Put the mountain bike skill things right in the middle of the path actually because they are hard to see.") `world/skillplan.js`, `world/skills.js`; `tests/skills.test.mjs`.
Must not break: each stands ON the centre line; its surface never steps; friends ride round it (`SKIRT`).
Details: `docs/features/skills.md`.

### Trail traffic
(the owner: "Add mountain bikers randomly on the trail both coming and going. And then have other onewheelers just sending it full throttle on the track and hooting and hollering as they go by us. Both coming at us and passing us sometimes."; "Add hikers as well"; "the hikers and what not should be right on the edge of the trail".) `world/passersby.js` (logic), `world/folk.js`, `world/traffic.js`; `tests/passersby.test.mjs`, `tests/chatter.test.mjs`.
Then "The hikers are a bit too quiet now, bump up their chances of saying something a little bit." and "The first Karin, Hiker, ranger, etc should all say something the first time. that way people playing for the first time know there are voices." (`PASSER_SPEAK_CHANCE`, `FIRST_KINDS`). Rangers, Karens always ("The rangers should always speak"; `SHOUT_WAIT`).
Must not break: never solid, never in the way; onewheelers hold `ONEWHEEL_SPEED` 32 mph.
Details: `docs/features/traffic.md`.

### Friends
Up to two riders on real `BoardSim`s (decision above; the owner: "the other riders match my speed too well. If I slow down they should not slow right down. Fine for them to get ahead of me and then realize it and slow a bit for me to catch up. Or get way ahead and pull over and wait for slow poke ... and have a comment about it", "the other riders should just slow a bit here and there to let me get in front", "Don't let riders clip through each other"). `rider/buddy.js`, `rider/friends.js`; `tests/buddy.test.mjs`.
Then (2026-12-01): "other riders are not able to get in front of me anymore.  they are always way back.": left behind at a slow place, a friend chases to the front (`LEFT_BEHIND`).
Then (2026-12-04): "I am riding with Michelle and Pixie and they are not keeping up with me at all.  Even if I taunt them they can't catch up.": a friend's ceiling is 1 mph under the nosedive (`topSpeed`, `V_FAR`).
Must not break: distances are metres of trail (`trailLength`), never `s`; riders up are solid (`separate`).
Details: `docs/features/friends.md`.

### Taunt
(the owner: "And I want a way to taunt the friends. L1 on the controller should give them a verbal taunt and then they will ride more aggressively and it will feel more like a race. Press it again to verbally move back to a friendly pattern.") L1 / LB or key G toggles the friends race / friendly; lines `TAUNT_LINES` in `tools/voices.mjs`. `buddy.js` race mode; `tests/taunt.test.mjs`.
Then (2026-12-03): "We also need to work on the other riders when we taunt. They just seem to match my speed. We were going 20 together and then I floored it and they just stayed right in front of me at the same distance. They need some racing logic if we can.", then "The race a little to hard now. They seem to just go at max speed now. it is better, but I could not catch them at all.": racing friends ride their own pace (`RACE_PACE`), never the player's speed.
Details: `docs/features/taunt.md`.

### Look behind
(the owner: "i want to press a button to have a look behind me camera. r1 on the controller."; R1 as in Sticks above) Hold RB / R1 or key B: a hard cut to the front of the board looking back ("for the reverse camera just have it swtich to reverse, not spin around"; `tests/lookback.test.mjs`).
Must not break: riding only, never in a fall; still third person; a held Look button on touch; RB is still next step in menus.
Details: `docs/features/controls.md`.

### Body collision
(the owner: "i think the collision with objects (rocks, boulders, trees, etc) is for the board only and not the rider. If either hit things you should fall.") Over `BODY_CRASH` 2.4 m/s a fall. `physics.js` `_bodyHit`, `collideAbove`; `tests/bodycollide.test.mjs`.
Then: "I was able to ride right through all these objects.   All objects like these should be collisions".
Details: `docs/features/body-collision.md`.

### Voices
Recorded speech, one mp3 sprite per speaker (decision above; the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer Float. Get it?'", "All the hikers and what not should have their lines recorded"; the Trooper and the Mannequin swapped voices: "I feel the mannequin voice and the trooper voices are reversed"; "Rootbeer is also known for singing a song in the ruts.  I forget how it goes but it is something about the rut itself."; "redo the rut song.  Cut out the whole last part from the Rootbeer part."; "Gent;s line that has Chin up needs to be redone, it does not sound like all his others"; "Record some conversations between the riders.  Do a trial with just Rootbeer, Howlau and Gent.  Rootbeer and Howlau are brother in laws.  Rootbeer married his sister.  Gent is visiting from England and they are showing him these trails."; then "Ok the conversations are great.  Can you make a bunch more between the different characters.  I don't have any other backgrounds or relationships for the rest so it is all up to your imagination."). `chatter.js`, `audio.js` `Sound.say`, `hud.say`, `tools/voices.mjs`, the `voices` skill; `tests/chatter.test.mjs`.
Lines decoded one at a time (the owner: "Can you load the lines while they are riding, play them when ready and then discard them?"): `voiceslice.js`. Must not break: `upcoming()` reads only; a line later than `VOICE_LATE` 0.2 s is skipped, never played late; a rebuilt sprite gets its `level`.
Must not break: lines change in `tools/voices.mjs` (or `SHOUTS` / `LINES` in `passersby.js`), never by hand in `voices.json`; one speaker at a time, sparse; no `voices.json` entry = silent; the rut song (`rutsong`) is only the PLAYER's Rootbeer, once per rut section and at most every 10 minutes ("Don't sing the rut song more than once every 10 minutes."), a fall cuts it off.
Bart Miller (the owner: "Do we have any dialog in the game about the most famous onewheeler and his nosedive, Bart Miller? Bart Miller is widely known in the Onewheel community for a high-speed nosedive crash captured on camera while riding alongside a vehicle."; "Oh that would be good to work it into when people take a nose dive. Be good to add a couple of conversations between the riders about it too."): `BART_LINES` now and then at a nosedive or pushback (`BART`, `?bart=1`; `tests/bart.test.mjs`); a real person: no jokes about his injuries, no drinking, nothing invented or insulting.
Conversations (`CONVOS`, 56): their rules in `voices.md`; new ones at the END, in character (nothing invented about Rootbeer or HowLau), appended to the sprites.
Details: `docs/features/voices.md`; recording log `docs/voices.md`.

### Pile-ups
(the owner: "Build it on the main game and it is if anyone falls and anyone else hits that player or board, they go down too. Anyone could hit anyone...it can be funny actually. Should have dialogs for it as well.") `src/pileup.js`, `buddy.js` `_avoid`, `chatter.js`; `tests/pileup.test.mjs`.
Must not break: decided in `pileup.js` only, from `sim.crashed`; health as a fall, never the ambulance alone.
Details: `docs/features/pileups.md`.

### Wildlife
(the owner: "Add some animals. Deer, a bear, squirrels, etc.") `world/fauna.js` (logic), `world/critters.js`, `world/wildlife.js`; `tests/fauna.test.mjs`.
Details: `docs/features/wildlife.md`.

### Pop-in
(the owner: "there is too much pop in, especially from shadows. Thoughts on how to fix that? Maybe a little less foilage/flowers and trees?") `forest.js`, `trees.js`, `env.js` `shadowPlan`; `tests/shadowcast.test.mjs`.
Details: `docs/features/pop-in.md`.

### Title screen steps
(the owner: "We need to rethink the selection process here. I am fine with it being the rider selection step, the friends selection step, the ride settings step and then Let's Ride!") `src/menuflow.js`, `index.html`, `main.js` `goStep`; `tests/menuflow.test.mjs`.
Must not break: no scrolling at 390 x 664, 844 x 390, 874 x 292; 44 px targets; returning players open on step 4; paused, Resume on every step.
Details: `docs/features/menu.md`.

### Start at (checkpoints)
(the owner: "I need a way to start at different checkpoints so i can test different areas. I did not even get to any ruts that time.") Settings step: Start, or ‹ kind › and Next; `?start=ruts:2`, `?z=`. `src/checkpoints.js`, `main.js` `pickStart` / `resetTo`; `tests/checkpoints.test.mjs`.
Must not break: places come from the pickers only (no ground sampling).
Details: `docs/features/checkpoints.md`.

### Brush runs
(the owner: "We should have a section of trail that runs through bushes that are chest high. This happens. A longish section too so we feel lost in it. Hard to tell what is coming up and not a lot of room for error. Can just be smooth sailing through it through, no logs or rocks.") `world/brushplan.js`, `forest.js` `_brushRun`, `physics.js` `BRUSH_*`; `tests/brush.test.mjs`.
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
Must not break: nothing drags.
Details: `docs/features/slowareas.md`.

### The ambulance
(the owner: "If you crash from a 30mph+ nosedive there should be an ambulance and the ride is over."; 2026-12-01: "make it so falling at max speed just does a lot of damage, not instant kill anymore") `src/ambulance.js`, `world/rescue.js`, `rideover.js`, `audio.js` `siren`, `main.js` state `'over'`; `tests/ambulance.test.mjs`.
Must not break: only a fall that empties the health meter sends it (`'health'`; never a nosedive alone; `?health=off`: nothing).
Then "When you are out of health and laying on the ground, you should be able to rotate the camera around.": drag or right stick, knocked out only.
Details: `docs/features/ambulance.md`.

### Health
(the owner: "And i think we have a "health" meter. The more you fall the more damage you take. Falls at different speeds take more damage. And then the ambulance carts you off when you run out.") `src/health.js`, `hud.js` meter, `main.js` `onCrash`; `tests/health.test.mjs`.
Must not break: damage only in `onCrash`, the player's; a 30 mph+ nosedive is never a knockout alone.
Details: `docs/features/health.md`.

### Art styles and the launch page
(the owner: "Ok, I just love all the art styles.  On the first start page that just had the Click to Float button, we can add in the different art styles to select to load up.  Can we load that screen real quick and then load the rest of the app after with the correct textures."; "sorry I meant this page.  I just want 1-6, not 7 and 8.") `src/styles.js`, `index.html` `#launch`, `tests/styles.test.mjs`.
Must not break: a look only; Original is the fallback, its shader text byte for byte.
Details: `docs/features/art-styles-plan.md`.

### Watercolour (art style)
(the owner: "another branch with an art style that is like water colors(?).  Like this image.  ... Same game, same layout, just different style."; then "water color is too trippy, it makes me sick ... I like water color, is just is too wavy"; then "It needs to feel a bit more like you are in the painting. Maybe try them around 6") The second launch tile, `?style=watercolor`; knobs in `timeofday.js`; `tests/timeofday.test.mjs`.
Must not break: every style line behind `STYLE ? … : ''` (Original's shader byte for byte); the wobble stays broad and small; the pick is `styles.js` only.
Details: `docs/features/style-watercolor.md`.

### Cartoon, Storybook, Pixar, Low-poly (art styles)
(Cartoon, the owner: "try a different art style that is a bit more cartoony.  Rounded and smooth.  Bright and colorful.  Same game, same layout, just different style."; "for cartoony i an thinking pixarish?". The other three: "Those are ok. Keep them. Make new branches though for 3 more. You used all the same objects. I was thinking you would make all new objects. That everything would look different and have different geometry. The trail and mechanics would be the same but all the objects would change. To look more like the reference images we had."; "It is a full re-imagine of the worlds look and feel."; Pixar: "Like for the pixar one, if the characters end up looking like this as an example of how radically different i am willing to let you go, i would not be surprised.") `src/storybook/`, `src/toon/`, `world/paper.js`, `lowpoly.js`, `treemetrics.js`; `tests/storybook.test.mjs`, `toon.test.mjs`, `paper.test.mjs`.
Must not break (all four): Original's shader text byte for byte; the same colliders as Original (the collider hash); one style knob set at a time (`STYLE` / `ART` / `PAPER_STYLE`, `timeofday.js`).
Details: `style-cartoon.md`, `style-storybook.md`, `style-pixar.md`, `style-lowpoly.md`.

### Headlight
(the owner: "How hard would it be to have the lights in the front of the onewheel actually cast light on the sunset setting? There are some points that are a bit dark and it would look cool to have the headlight showing light. But is that costly for the GPU?"; "Yes go ahead with both") Sunset, High and Ultra: one SpotLight, no shadows. `timeofday.js` `headlightWanted` / `headlightLevel`, `board.js` `addHeadlight`, `env.js` spot guard; `tests/headlight.test.mjs`.
Then: "The race a little to hard now. ... Also the light is great. I think it needs to light the ground less and light the distance more. I was riding into the the sunset and the ground was all lit up, seemed like I would not be able to see the light there in that situation. It is good, just some tweaks.": a narrow beam aimed far out.
Details: `docs/features/headlight.md`.

### Step off at a stop, quick stop
(the owner: "Is it possible that when a rider stops he steps off the board and the board drops to it's resting position. They can keep their rear foot on and take the other foot off and put their hands on their hips? Or maybe there is a button to do it, which would allow us to try to perform a quick stop. and then when I press forward he puts his front foot back on and goes.") By itself at a stop; X / Square or key X: the quick stop. `rider/stepoff.js`, `physics.js` `QS_*`, `rider.js`, `poseBoard(…, rest)`; `tests/stepoff.test.mjs`.
Must not break: a look only; the quick stop never falls or nosedives, mirrored by `travelSign`.
Then: "The foot off at a stop is great, but the rider steps off backwards and face forward, not foot forward.  Although if you want to leave that animation for Trooper and the Robot, it might be their signature moves?   Also, the stop button is good, but if I press that, it should be a hard slam of the back down to the ground and it will scrape like the downhill adjustments you are doing and it will stop faster because it has the motor and the drag stopping you.  Then the foot comes off right before it stops and you are so cool." A slammed tail (`QS_SCRAPE`, never `tailLoad`); foot forward but Trooper, Bolt (`OFF_STYLE`). Then "i meant left!   It is at the right distance though.  Just wrong side of the board.  And they should start in this position when the game starts.": heel side, goofy mirrored; rides start stepped off.
Details: `docs/features/step-off.md`.

### Time of day
(the owner: "The ride should be at sunset time too".) Day (default, unchanged, the easy level) or Sunset (the harder one: "We should mark that the Daytime level is easy and the Sunset level is harder. The visability is tougher....and it is awesome.", tagged on the picker). `src/timeofday.js`, `env.js`, `post.js`; `tests/timeofday.test.mjs`.
Must not break: the light is baked into shader text at boot, so a change reloads; judge the palette with post on.
Details: `docs/features/time-of-day.md`.

### Controller
(the owner: "Make sure you can use a controller from the opening menu all the way through the game with haptic feedback".) `padnav.js`, `padui.js`, `rumble.js`, `input.js`; `tests/padnav.test.mjs`, `tests/rumble.test.mjs`, `tests/input.test.mjs`.
Must not break: RB / R1 is look-back, never jump; riding sticks unchanged; `stop()` on pause, crash end, disconnect, a hidden page.
Details: `docs/features/controller.md`.

### Riding-straight motion
(the owner: "The riders need a bit of animation when they are riding straight. If they are turning it is ok, but when i have a straight line we are all so stiff. Just a little bending of the knees and raising and lowering a bit of the elbows would work. Maybe even a head turn back towards the camera as if they were checking what is behind them. Like i do.") `rider/idle.js`; `tests/idle.test.mjs`.
Must not break: visual only; hips only drop; off in turns, air, falls, preload.
Details: `docs/features/rider-motion.md`.

### Graphics pass
(the owner: "Try doing a graphics optimization pass like mentioned above.  And loosening the garden spacing still feels like it would help.  After that do another code review.  We have over night for you to work.  Could loosen the tree spacing away from the trail as well if it would help.") `post.js`, `env.js`, `forest.js` `THIN_CURVES`; `tools/gpucost.cjs`.
Then: "I think you could do a few less trees as well to help with performace.  Performance is fine on High, still unplayable on my iPad at Ultra.  But if we free up some head room then we can add more details to other things as they come up": `quality.js` `TOUCH`. "I still think you could cut the amount of the number grass objects in half and it would still look good and increase performance?": `groundcover.js` `GRASS_THIN`, `?grass=1` the old amount.
Then (2026-12-02, off the trail in a thick stretch): "I went off the trail and see all these trees close together and foliage.  This is where i think we could save triangles by thinning these areas out?  Also there are a bit too many branches that grow over the trail and block the vision.  It is good here and there but there are too many.": `forest.js` `CROWD` (`?crowd=0`), `OVERHANG` (`?overhang=0`).
Must not break: High's look; thinning drops a tree, never moves one.
Details: `docs/features/graphics-pass.md`.

### Long bridges
(the owner: "is there a really long bridge to go over?  Because that sound is so satisfying!!!!"; then "oh I can just go off the side of bridges.  THe railings do nothing.") `land.js` "Long bridges", `structures.js`, `water.js` (one sheet), `buddy.js` `deckHold`; `tests/longbridge.test.mjs`.
Must not break: the deck never steps (`onDeck`); rails are one geometry (`railCollide`).
Details: `docs/features/long-bridges.md`.

### Segment timing
(the owner: "Lets add in some timing of segments.  Different parts of the ride and how quickly do i make it through those segments.  Remember the best times etc.") `src/segments.js`, `src/times.js`; `tests/segments.test.mjs`.
Must not break: game time, the player only; a fall only costs time (`respawned`).
Details: `docs/features/segments.md`.

### Burnt forest
(the owner: "Dis you ever do a burnt forrest section?" then "Ok, if you just use the trees we have with no texture or leaves they look burnt.  Try that first.  Try 400m") `world/burnplan.js`; `tests/burn.test.mjs`.
Must not break: only pictures, checkpoints and segments import burnplan.js.
Then "Add just a couple of flowers in the burnt forrest as signs of hope.  Just a couple.": `hopeFlowers` (2 to 12 a burn, off the tread).
Details: `docs/features/burnt-forest.md`.

### Valley meadow cards
Flower cards: 28 Valley species, 20 to 30% the old daisies (the owner: "The new plants look great"; "and do what you want with the plants"). `tools/bake_valley_cards.mjs`, `meadowcards.js`, `groundcover.js`; `tests/meadowcards.test.mjs`.
Details: `docs/features/valley-cards.md`.

### Vistas
(the owner, with a photo: "I want to make a spot like this.  Where you can see the trail curving way off into the distance.  Would we need a bit less trees and such to increase the draw distance this far?") Every third mountain's way down: no forest, less haze. `world/vistaplan.js`; `tests/vista.test.mjs`.
Long views (then "it is great. 1. Try another one where you can see it going for a long distance in front of you curling and rolling over the hills like the photo I sent.").
Must not break: a look only (tested both ways).
Details: `docs/features/vista.md`.

### Trail editor sections
(the owner: "What about making a trail editor that i could actually make some of these sections myself?"; "I was thinking i could edit on a desktop with a mouse and keyboard to make it easier. It could be in the same repo i suppose and just live at /editor? I just consider this a prototype that we may not keep so i do not want to screw anything up on the main game.") `editor/` writes a section's JSON; `/?section=draft` (or `=<url>`) rides it. `world/sections.js`, `land.js` "Sections" (`setSection`, an overlay), `sectioncheck.js`, `sectionload.js`; `tests/sections.test.mjs`.
Must not break: the game never imports `editor/`; no section = the base world; no step.
Then (2026-12-03): "I think you are underestimating how steep a hill a onewheel can climb. I just got up this steep! It took some side to side slow turns, but that is what we do in real life. Make 16 the max height before giving a warning and know that for yourself. When I had said STEEP, I meant this!"; then "Check that, make it 18!  I just got up an 18 with enough speed!": `SECTION_GRADE_WARN` 1.07 (18 m over 30 m), `MAX` 1.5.
Trees (the owner: "Can I place trees as well?"): `sectionTreesIn`, cap 200. Test ride is off while anything is dropped (the owner: "I should not be able to do a test run"), Ride anyway overrides. Must not break: placed trees are added after the forest's crowding; outside the zone the forest is bit for bit the same.
Details: `docs/features/editor.md`.

### Learn to ride (tutorial)
(the owner: "Should we make a tutorial level to teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a bit funny about having a friend help you get on the board to get started?  Could take place in an empty area with just a few rocks to bonk?"; then "Use Michelle and Pixie.  For the Pushback we would just need them to go forward as fast as they can until the feel the vibration, pause the game and explain it to them, then have them continue until they bail?  Could teach them to look behind and taunt as well.") Seven voiced steps, Skyline, no health. `src/tutorial.js`; `tests/tutorial.test.mjs`.
Then "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.  She should be to the right of the board and holding both her hands to get her started.": step 1, hands held (`Rider.hold`).
Then "The tutorial was suppose to take place in a big empty area with just a few rocks to learn to bonk.  No trail.  A whole new area just for the tutorial": its own field (`setTutorialField`).
Then "for the bonk tutorial don't do the two quick rocks in a row, I had no idea what i was doing wrong.  Just do one rock at the first pole and one at the second pole to repeat.  On the explaination of nosedive, make the nosedive word in all caps.  Maybe less text in the explaination as that is a bit much.  I would start them facing away from the sun as it is a bit hard to see.  When they say ride the trail you should still be Pixie and michelle and then add rootbeer as a friend.  and that first ride should be in the daytime not sunset.  Add another part of the tutorial to explain how hitting a rock, log etc at speed will cause a wobble and how to stop it.": `TUT`, `TUTORIAL_RIDE`.
Then "I would just do the tutorial with the day time settings." and "At the end of the Tutorial Have Michelle tell Pixie she is ready to hit the trails but to take it SLOW to start.  And then maybe ask it she wants Redwood or Skyline mode before heading to the trail": Day; the finish card rides in the mode picked (saved).
Then, of the playground: "start pixie after the skill items so she can warm up more.  remove every other pole so they are spaced more.  And make the whole middle just dirt, no flowers or grass with some rocks, logs, skill items, etc.  For this tip, make the bold text just be: Play around in the skill park to get the hang of the controls.  Go ahead and record that line that is there for Michelle as well.": `PLAY` (tutorial.md "The playground").
Must not break: no field = the world; no records; never forced.
Also on the art style page ("Put the tutorial on the art style screen"; "It always takes place in default art style"): `#launchLearn`. Add-to-Home-Screen hint on the launch page (`#launchA2hs`; "It is impossible to play in landscape in browser").
Details: `docs/features/tutorial.md`.

## Gotchas learned the hard way

- **Stale builds.** Commit before building; quote the title screen's `build <short commit>` with each link (`docs/gotchas.md`).
- **Load order is a feature.** Tree photos, ground textures and **the characters** block the title screen (the owner: "the characters need to all
  be loaded before it starts. It is weird without them"); a switch shows a stand-in at once (the owner: "The characters take to long to load when
  switching. Need to have a placeholder that goes there or something else"). `docs/features/rider-loading.md`, `docs/gotchas.md`.
- **The service worker keeps the files on the phone** (`?nosw` turns it off). **Publishing the artifact must always send `sw-manifest.json`** (and `sw.js` when changed). `docs/gotchas.md`.
- **Never put a time limit on a download** (`docs/gotchas.md`).
- three r187: use `PCFShadowMap` (not `PCFSoftShadowMap`) and `THREE.Timer` (not `Clock`).
- More: `docs/gotchas.md`, `tools/cullcheck.cjs`.
- Title-screen picks bind by their data attribute only (`button[data-q]`, ...): `docs/gotchas.md`.
