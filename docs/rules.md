# Rules that keep it working: the long versions

Moved verbatim from CLAUDE.md, which keeps a tight version of each rule. Paths are from the repository root.

- The rules that bite most: one world function (`land.js`); headless core; pickers never sample
  the ground; the riding surface never steps; check every instance, not the first; think about
  load order before any download (Rules, Gotchas below; `docs/rules.md`).

## Places

**Places** (`land.js`: `placeAt`, `trailPlaces`, `PLACE_PERIOD`) are somewhere to arrive at
every 520 m of trail, in a fixed rotation: meadow, mountain, stream, lake, cabin, river
(`PLACE_ORDER`); every second meadow (slot 7, 19, ...) is a great lake instead (see "Great lakes"), and every fourth mountain with the stream after it (slots 8 and 9, 32 and 33, ...) is a Sidewinder, a downhill two slots long (see "Sidewinder"). A place is a small record of numbers that everything reads: the trail
profile levels itself beside water (`flat`), a mountain's record carries its ridge and
lookout, `groundHeight` cuts and fills the bed and
builds the rim, `treeDensity` opens the meadow and clears the shore, `waterAt` gives the
signed distance to the shore for the water mesh, the plants and the physics (riding in
deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules learned building them:
- Shape wide things on `offTrail(x, z)` (offset from the trail at the same z), never on
  `nearestTrail`: the nearest point jumps on the inside of a bend, which tore 5 m steps
  into the lake bed.
- A place's influence must end inside its slot (`PLACE_PERIOD` > twice its reach) and must
  fade to nothing before it ends, or the ground steps at the boundary.
- Water must sit in a basin: the bed is cut *or filled* to one profile, and ground that
  would lie below the surface nearby is built up into a rim that falls away gently.
- Running water is a wavy line in world space crossing the trail, level where it crosses
  and following the big shapes of the land further off. The trail goes over on a bridge:
  `trailBridges` finds the span (wherever the water cut the ground from under the deck's
  full width), `surfaceHeight` is what a wheel rides on (ground, or deck), and
  `structures.js` builds what you see. Physics uses `surfaceHeight`; meshes use
  `groundHeight`.
- **The riding surface must never step along the trail.** The board follows the surface
  with a free-falling body, so a step up reads as the ground rising at 100 m/s: a bridge
  5 cm proud of the tread threw riders, and climbing back onto a deck from its side
  launched the board 150 m. Decks ease into the ground at both ends, and `_advance` treats
  any real step as a wall (over `STEP_MAX`) or a kerb.
- A cabin is a place too: a levelled pad, a clearing, and a footprint nothing grows in
  (`cabinDistance`). `structures.js` builds it from instanced boxes and logs and is a
  physics collider (`kind = 'cabin'`).
- Places need no downloads: the world's shape is maths, water is a shader on the shared
  noise texture. Anything that does need files must load after the title screen and swap
  in (see "Load order is a feature"): the timber for bridges and cabins does exactly that.
  The material starts with one-pixel stand-ins of the texture's average colour and
  `Structures.loadTextures` replaces their images, so there is no recompile and no pop.

## Sharpness is the last thing given up

**Sharpness is the last thing given up.** When frames are slow, `adapt.js` walks down a
ladder: the speed edge blur first (cosmetic, per-pixel cost on a weak GPU; the sunset headlight
goes on the same rung, `headlightLevel` in `timeofday.js`: no rung of its own), then a little
resolution (to 85%), then light shafts, bloom and anti-aliasing one at a
time (`Post.setShed`), then resolution to a floor of 70%; it climbs back when frames are
fast, and the rung is remembered per preset. The first version only lowered resolution,
to 60%, and backed off for up to two minutes: the owner's phone sat on High at 60 fps
drawing 524 x 175. The readout shows the rung (`high -5`). `tests/adapt.test.mjs` pins the
order.

## Performance budgets (measured in software, not on a GPU)

**These baseline figures are early measurements** (from before friends, wildlife, traffic,
landmarks and the later features; not re-measured as a set): per frame at `z=420` after 3 s of
riding (`renderer.info`, shadow pass included) Low was about 155 draw calls and 1.06M triangles
(0.32M of them shadows), High about 180 calls and 3.1M (1.0M shadows; about 0.85M is ferns, the
next thing to give a far LOD). The latest whole-frame figure at `z=420` is from the time-of-day
work: Low 179 calls and 0.60M, day or sunset. The per-feature costs (with and without each group) are in `docs/measurements.md`; in short: mountains 139 to 176 calls and 0.60 to 0.92M (Low, solo),
Sidewinder 152 to 209 and 0.90 to 1.12M, great lake +14 calls, pump track 166 to 181, long steep
+1 call, two friends about +48 calls and +62k triangles, traffic at most +8, wildlife +7 to +13.
In Node `groundHeight` costs about 1.4 microseconds a call on ordinary trail, 2.6 in a mountain or
Sidewinder zone, 3.1 in a pump zone (the terrain mesher pays that). Before view culling of ground cover and the shadow-only tree
casters it was 1.42M and 4.44M. Things that blow the budget fastest: anything instanced
around the camera without view culling (ground cover once cost more than the trees, two
thirds of it off screen), drawing full meshes into the shadow map, alpha-tested foliage
overdraw, instancing a scanned mesh with more than ~1,500 triangles by the hundred, and
post passes on the multisampled target (only the scene itself renders with MSAA; see
`post.js`). Scanned props carry a triangle budget in `tools/build_props.mjs` for this
reason. To measure, set `info.autoReset = false`, render, read, then render again with
`renderer.shadowMap.autoUpdate = false` to split colour from shadow.

**The graphics pass (2026-12-01)** measured fill as well (`tools/gpucost.cjs`: fragments per kind of
surface by stencil, near and far of the shadow fade, and the post chain's buffers; the whole method and
the before / after tables in `docs/features/graphics-pass.md`). On a phone the limit is pixels shaded,
not triangles. What it found and keeps: foliage is the largest overdraw (leaves 1.1 fragments a pixel in
the forest, cards 0.55 in a meadow), so foliage reads the shadow map once (`OW_FOLIAGE_SHADOW`); no
full-size post pass but the grade (the bloom from a quarter size); nothing reads the shadow map past the
shadow fade; and an `InstancedMesh` in the shadow pass draws every instance, so a caster set is picked
by where its shadow can be seen (the forest's rule, now the rocks' too: they were 43% to 74% of the shadow
pass). High at the phone views: estimated texture reads a pixel -32% to -41%, shadow triangles -18% to
-43%, post draws 16 -> 12.

## Quick facts: the six rules that bite most

- The six rules that bite most:
  1. **One world function**: physics, meshes and placement all sample `land.js`; nothing has its own idea of the ground.
  2. **Headless core**: the modules marked "no three.js" import neither three.js nor the DOM (tests and autopilot run in Node).
  3. **Pickers never sample the ground**: steep / long-steep / berm pickers work on place records and `smoothBase` only (`groundHeight` reads what they shape; landmark siting samples the ground). The skills picker is the one exception: nothing reads a feature back.
  4. **The riding surface must never step along the trail**: a few cm in one step is metres per second of launch.
  5. **Check every instance, not the first**: every mountain, lake, pump zone, drop, feature (`where.mjs` lists them); a metre of `s` is not a metre of trail (`trailAhead`, `trailLength`).
  6. **No download without thinking about load order**: what blocks the title screen is chosen (characters do; props and voices do not); never put a time limit on a download.

## Places (the record)

**Places** (`land.js`: `placeAt`, `trailPlaces`, `PLACE_PERIOD`) are somewhere to arrive at
every 520 m of trail, in a fixed rotation: meadow, mountain, stream, lake, cabin, river
(`PLACE_ORDER`); every second meadow (slot 7, 19, ...) is a great lake instead (see "Great lakes"), and every fourth mountain with the stream after it (slots 8 and 9, 32 and 33, ...) is a Sidewinder, a downhill two slots long (see "Sidewinder"). A place is a small record of numbers that everything reads: the trail
profile levels itself beside water (`flat`), a mountain's record carries its ridge and
lookout, `groundHeight` cuts and fills the bed and
builds the rim, `treeDensity` opens the meadow and clears the shore, `waterAt` gives the
signed distance to the shore for the water mesh, the plants and the physics (riding in
deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules learned building them:

## Riding switch

**Riding switch is just riding** (the owner: "you should be able to go just as fast backwards. That is just riding switch"). The board has no front, so `BoardSim.step` writes its speed laws for "the way I am travelling" (`sw = travelSign`, `sa = sw * v`, lean toward the way of travel drives, the other way brakes) and mirrors them: the same pushback (from 22 mph), buzz (from 25) and nosedive (30 mph, 32 downhill, 28 uphill, the grade taken along the way of travel) in either direction. The old `V_REVERSE_MAX` of 3.2 m/s is gone. Pinned by `tests/physics.test.mjs` (a steered switch ride against the forward one).

## Foliage gives way to the rider

**Foliage gives way to the rider.** `PUSH_GLSL` shoves every leaf card, bush stem, fern
and grass blade within about 1.5 m of the board aside and along the direction of travel;
`shared.uRider` / `uWake` / `uRiderDir` (set in `tick()`) say where the rider is, and the
wake trailing behind keeps plants bent for a moment after. It is a vertex-shader effect:
nothing is simulated and solid things (trunks, rocks, logs, fallen branches) do not move.
Per-prototype `uBarkFlex` says how much a plant's woody parts bend (bushes a lot, trees
not at all).

## Plants never appear in a wave

**Plants never appear in a wave.** Each plant instance has a rank and its own draw range
(half to all of its layer's): a few stand far away, small on screen, and the ground fills in
as you approach. `GroundCover.update` leaves out the plants a cell cannot show yet (a
cell's list order is the rank), so long ranges are cheap. A single shared range made them
sprout a few metres ahead, which the owner called disappointing. Rocks, stumps and logs
keep one range: they are drawn far enough out not to matter.

## LOD cross-fade and the adapt ladder (moved from CLAUDE.md, 2026-11-30)

**LOD cross-fade** uses one metric everywhere (horizontal distance from the camera to
the object's base) and complementary dither: meshes keep `hash <= fade`, impostors keep
the rest. Between the full tree mesh (LOD0) and the mid LOD (LOD1) the same: LOD0 fades out
across `p.band0` ending `CULL_MOVE` inside `p.lod0` (`uniforms0.uFade`), LOD1 keeps the
complementary pixels there (`uFadeIn`), and the CPU puts a tree in both meshes across that
band. The two LODs share a program but not uniforms (`barkMat0`/`leafMat0` are LOD0's).

**Sharpness is the last thing given up.** When frames are slow, `adapt.js` walks down a
ladder: a little resolution (to 85%), then light shafts, bloom and anti-aliasing one at a
time (`Post.setShed`), then resolution to a floor of 70%; it climbs back when frames are
fast, and the rung is remembered per preset. The readout shows the rung (`high -5`).
`tests/adapt.test.mjs` pins the order. History: `docs/rules.md`.

## Two rules moved from CLAUDE.md (2026-12-01, verbatim)

**Foliage gives way to the rider.** `PUSH_GLSL` shoves leaf cards, stems, ferns and grass
within about 1.5 m of the board aside (`shared.uRider` / `uWake` / `uRiderDir`, set in `tick()`);
a vertex-shader effect, nothing simulated, solid things do not move.

**Game time vs wall time.** `update()` computes `simDt` (0 while paused) and passes it to
everything time-driven. `tick()` advances the sim; `present()` streams the world. The
debug hook `__tf.run()` calls the same two functions, so tests exercise the real loop.

**Global shader patches.** `installShaderPatches()` rewrites three's fog and light
chunks once, before any material compiles. Every built-in material therefore has a
`vWPos` varying, sun-tinted fog and the shadow-to-dapple fade. Each patch warns in the
console if three's chunk text no longer matches: after a three.js upgrade, read the
console first.

**Presets need a reload.** `quality.js` values size instance buffers, render targets and
shader text at boot. Switching preset reloads the page by design.

**Material patches use `onBeforeCompile` + a `customProgramCacheKey`.** Without the key
three may reuse a program compiled for a different patch.

## The trail has to read at a glance (moved from CLAUDE.md, 2026-12-01)

- **The trail has to read at a glance** (the owner could not see it when the tread was only slightly
  paler than the forest floor): a pale dirt ribbon with a darker shoulder (`terrain.js`), grass 0.4 m
  clear of the edge (`groundcover.js`), the camera high enough to see it (`camera.js` `rise`).
  Check the four-place phone-preset screenshot before changing ground colours.

(The main branch wording, 2026-12-01:) Check the phone-preset screenshot before changing ground colours.

## Two more paragraphs moved from CLAUDE.md (2026-12-01, verbatim)

**LOD cross-fade** uses one metric everywhere (horizontal distance from the camera to the object's
base) and complementary dither, LOD0 into LOD1 as LOD1 into the impostor: `docs/rules.md`.

**Sharpness is the last thing given up.** When frames are slow, `adapt.js` walks down a
ladder: the speed edge blur, a little resolution (85%), then shafts, bloom and anti-aliasing
(`Post.setShed`), then resolution to a floor of 70%; it climbs back when frames are fast, and
the rung is remembered per preset (the readout shows it, `high -5`). `tests/adapt.test.mjs`
pins the order. History: `docs/rules.md`.

## Long versions of rules tightened in CLAUDE.md (2026-12-01, verbatim)

- **The riding surface must never step along the trail.** The board follows the surface with a free-falling body, so a step up reads as the ground rising at 100 m/s: a bridge 5 cm proud of the tread threw riders, and climbing back onto a deck from its side launched the board 150 m. Decks ease into the ground at both ends, and `_advance` treats any real step as a wall (over `STEP_MAX`) or a kerb.
- Water sits in a basin (bed cut *or filled* to one profile, a rim built up round it). Running water crosses on a bridge (`trailBridges`); `surfaceHeight` is what a wheel rides on (ground, or deck). Physics uses `surfaceHeight`; meshes use `groundHeight`.
- **Things on the tread have two halves that must agree.** Rocks and root mats are too small for the terrain mesh (1 m vertices), so they are *not* in `groundHeight()`. `land.js` owns the list (`trailObstacles`, `obstacleAt`), physics adds `obstacleAt()` on top of the ground, and `groundcover.js` draws a scanned rock or bark roots on each one. Drops are part of the trail profile (`rawProfile`, listed by `trailDrops`) and get a log on the lip. Change a shape in one place only: `land.js`.
- **Shared GLSL has one copy.** Atmosphere (`ATMOSPHERE_GLSL`: noise, sun scatter, canopy dapple) is in `env.js`; foliage (`SWAY_GLSL`, `PUSH_GLSL`, `LEAF_LIGHT_GLSL`, `LOD_FADE_GLSL`, `patchLeafLighting`) is in `trees.js`. The tree impostor, the sky and the ground cover include those, so a mesh and the billboard that replaces it stay identical. Do not paste a tuned copy into another shader.
  The CLAUDE.md line it was shortened from:
  **Shared GLSL has one copy**: atmosphere (`ATMOSPHERE_GLSL`) in `env.js`, foliage (`SWAY_GLSL`, `PUSH_GLSL`, `LEAF_LIGHT_GLSL`, `LOD_FADE_GLSL`, `patchLeafLighting`) in `trees.js`; the impostor, sky and ground cover include them. Never paste a tuned copy.

**Plants never appear in a wave.** Each plant instance has a rank and its own draw range,
so the ground fills in as you approach; a single shared range made
them sprout a few metres ahead, which the owner called disappointing.

## Prose moved from CLAUDE.md (2026-12-01, graphics pass; the lines as they were)

(Decisions shortened in CLAUDE.md to make room for the graphics pass entry; the owner's quotes stayed there.)

`tools/rider_kit.mjs`: Bolt (Mixamo X Bot, white shell, glowing visor), Ranger (campaign hat,
red flannel, day pack), Pixie (Michelle recoloured; her own hair: "Pixie is just a clone of
Michelle. She needs a different hair style", so a spiky violet pixie cut). No voices until
dressed from a photo the owner sent ("Make a character called HowLau for him"): outfit, gear and
build from the photo, the base's face; Blender-made top and gear (`tools/rider_howlau.mjs`;
- **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS` (in `boardstyle.js`) / `setGuardColor(board, name)` (friends' boards; the player's goes through the Workshop style below).
the board up on a workbench in the resting position"). A **Workshop** button (title screen header,
also from pause) opens its own screen (`src/workshop.js`, state `'workshop'`; Back, Esc, P, Start or
B return; Enter / Space do nothing there): its own scene, the ride neither stepped nor drawn, the
board **tail down** on the bench. Rail guards **Rider** or one of 12 colours, bumpers one of the 12
(black by default); `src/boardstyle.js`, saved in `tf-board`; friends keep theirs.

## Moved from CLAUDE.md's Places rules (2026-12-01, verbatim)

- A cabin is a place too (levelled pad, clearing, `cabinDistance` footprint, collider `kind = 'cabin'`).

## Moved from CLAUDE.md (2026-12-01, Valley cards; verbatim)

### Verifying changes (read this before claiming something works)

1. `npm test`: the headless core and the stick mapping; read it with `node tools/testsum.mjs`. It cannot see anything visual.
2. Anything visual needs a screenshot you actually look at. No GPU here (SwiftShader, under 1 fps), so
   - always add `?frames=3` (the render loop stops after N frames) and drive the game
     through `window.__tf` (see `playtest`);
   - a continuously running loop makes `page.screenshot` time out;
   - **frame rate, audio, touch and gamepad cannot be verified here.** Say so.
3. Check the console output `shot.cjs` prints: shader compile errors show up there and
   otherwise just render black or pink.

### Publishing targets

- **claude.ai artifact** (what the owner plays while working):
  https://claude.ai/artifact/SiWtMoF7RhGQQYa3fYfs9R. It only serves certain file types:
  no `.glb` (rider characters ship as `.glb.wasm`), which is why geometry is JSON.
- **GitHub Pages**: `.github/workflows/pages.yml` deploys every push to `main`:
  https://thescootai.github.io/Onewheel/ (Pages source "GitHub Actions"; the load-failure screens: `docs/gotchas.md`).

## Moved from CLAUDE.md (2026-12-02, verbatim)

- Places need no downloads; anything that does needs files loads after the title screen and swaps
  in (the timber starts as one-pixel stand-ins, so there is no recompile and no pop).
- Sticks: left up/down = speed, right left/right = steer, nothing else. Camera third person only. Speeds: beep 22 mph, buzz 25, nosedive 30 (32 down, 28 up).
- Push to `main` and the working branch (fast-forward only); a try-it link after every user-visible change.


## Moved from CLAUDE.md (2026-12-03, verbatim)

- Shape wide things on `offTrail(x, z)` (offset at the same z), never on
  `nearestTrail` (its nearest point jumps on the inside of a bend).
- A place's influence must end inside its slot (`PLACE_PERIOD` > twice its reach) and fade to
  nothing before it ends, or the ground steps at the boundary.


The owner's rule for every session and every repo: use subagents as much as possible. Act as the orchestrator. Split the work into jobs, give each to a subagent, run independent jobs in parallel, and choose each subagent's model by the job (the Agent tool's `model` option):

- `fable`: architecture, design, creative work, hard debugging, review that needs judgment.
- `opus`: substantial implementation of an agreed design, multi-file refactors, careful code review.
- `sonnet`: simple adjustments to existing logic, tuning numbers, small fixes, tests, docs, routine publishing.
- `haiku`: purely mechanical lookups (grep, listing files, formatting).

Brief each subagent fully: it knows nothing else. Keep decisions and the final report in the orchestrating session, and say which jobs went to which model. The owner wants cheaper models for simple work.



the header of `physics.js`: heading =
`(sin yaw, 0, cos yaw)`, increasing yaw turns *left* as seen from behind, board +X is the
left of the nose, `steer > 0` means turn right relative to the direction of travel,
`travelSign` is -1 riding switch. Steering was shipped mirrored twice by reasoning about
this instead of testing it. Change a sign only together with the tests in
`tests/physics.test.mjs`.

## Origin (moved from CLAUDE.md)

Older wording of lines CLAUDE.md now says shorter:

    Hooks in `.claude/settings.json`: `session-start.sh` installs npm packages in cloud
    - "Much better graphics" is a standing goal. Real scanned assets beat procedural
        water.js         water surfaces laid over what land.js carves, per 32 m cell
        friends.js       the two friends' boards, bodies and characters around buddy.js
      helpers.mjs                 autopilot ride and shared helpers (plain Node)
    **One world function.** Physics, meshing and placement all sample `land.js`. Never give
    a mesh its own idea of the ground. The world is endless: no global arrays of objects,

    **Places** (`land.js`: `placeAt`, `trailPlaces`, `PLACE_PERIOD`) are somewhere to arrive at
    every 520 m of trail, in a fixed rotation: meadow, mountain, stream, lake, cabin, river
    (`PLACE_ORDER`); every second meadow is a great lake, every fourth mountain with the stream after
    it a Sidewinder. A place is a small record of numbers everything reads (`groundHeight`,
    `treeDensity`, `waterAt`; deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules (`docs/rules.md`):

    **Things on the tread have two halves that must agree.** Rocks and root mats are not in `groundHeight()` (the mesh is too coarse): `land.js` owns the list (`trailObstacles`, `obstacleAt`), physics adds it on the ground, `groundcover.js` draws each. Drops are in the trail profile (`rawProfile`, `trailDrops`). Change a shape in `land.js` only.

    **Sign conventions live in one place**, the header of `physics.js` (yaw turns *left*, `steer > 0` turns right, `travelSign` -1 riding switch). Steering shipped mirrored twice by reasoning: change a sign only together with `tests/physics.test.mjs`.

    The owner's rule for every session and repo: use subagents as much as possible; orchestrate, split, run independent jobs in parallel, pick each one's model by the job (Agent tool `model`): `fable` architecture, design, creative work, hard debugging, judgment reviews; `opus` substantial implementation, multi-file refactors, careful review; `sonnet` simple adjustments, tuning, small fixes, tests, docs, publishing; `haiku` mechanical lookups. Cheap models for simple work.

      adapt.test.mjs ambulance.test.mjs audio.test.mjs berms.test.mjs health.test.mjs boardstyle.test.mjs brush.test.mjs buddy.test.mjs chatter.test.mjs idle.test.mjs
      docs.test.mjs fauna.test.mjs greatlake.test.mjs input.test.mjs jump.test.mjs
      landmarks.test.mjs longsteep.test.mjs menuflow.test.mjs checkpoints.test.mjs mountain.test.mjs padnav.test.mjs passersby.test.mjs physics.test.mjs riderload.test.mjs rumble.test.mjs
      places.test.mjs segments.test.mjs ragdoll.test.mjs redwood.test.mjs ruts.test.mjs sidewinder-course.test.mjs sidewinder.test.mjs grandhill.test.mjs meadowcards.test.mjs
      signs.test.mjs skills.test.mjs slowareas.test.mjs longbridge.test.mjs speedblur.test.mjs steepdrop.test.mjs timeofday.test.mjs headlight.test.mjs tools.test.mjs world.test.mjs
      bermjump.test.mjs burn.test.mjs vista.test.mjs crowd.test.mjs pileup.test.mjs bart.test.mjs sections.test.mjs
      lookback.test.mjs bodycollide.test.mjs taunt.test.mjs flow.test.mjs

    Each entry: the owner's request, code, test, the rules that must not break, and where the full write-up is. Owner quotes are binding.

    file it names is gone. Counts of trail features go stale when a feature takes slots: re-measure
    with `node tools/where.mjs <kind>` and say which range (this file uses z 0 to 31200, 43.4 km of trail).

    must not import three.js or touch the DOM. The
    tests and the autopilot depend on it. So must

      data/  sidewinder.json voice_takes/ rootbeer_pads.glb howlau_parts.json

      features/  one write-up per feature

    Kinds built, what blocks a sculpt: `docs/features/editor.md`.

## Stream, use, drop (the owner, 2026-12-03)

The owner: "Anything that can be loaded while we ride and then used when ready and then discarded from memory should always be a rule right?"

**The rule.** Hold in memory only what is needed soon. What can wait is fetched during the ride, prepared just before it is needed, used, then dropped. A new asset or feature asks first: when is it needed, and could it arrive later and leave again?

**Why.** A phone has little memory and the browser kills a tab that grows past it; a ride is endless, so anything kept "just in case" only grows. Fetching during the ride also keeps the title screen short.

**Preparing never blocks a frame.** Fetching, decoding, uploading to the GPU and building geometry or textures are spread out or done off the frame. If a thing is not ready when it is wanted, it is skipped quietly and the ride goes on. Voices are the model: a line is fetched ahead, and if its sprite is not there in time nothing is said and nothing waits (no voices entry = silent).

**What stays loaded.** What is needed every frame, or is too slow to rebuild at the moment of use: shaders (compiled once; compiling mid-ride is a stutter), the ground and tree textures near the rider, the riders (characters load before the title screen), and the nearby terrain. Dropping and re-making these costs more than keeping them.

**The phone-stutter caveat.** Dropping is not free: freeing a texture or geometry and making it again can hitch a phone. Prepare early and in small steps, and drop in the same quiet way. Measure before moving something from "kept" to "streamed" (`docs/measurements.md`; ask for the pause menu's FPS readout on the phone).

**Never a time limit on a download** (`docs/gotchas.md`): a slow connection is slow, not failed.

**How to count memory.** Count what is alive at one moment, not what the ride has touched in total: textures at their decoded size (width x height x 4 bytes, a third more with mipmaps), geometry buffers, audio buffers decoded. Check `renderer.info.memory` (`geometries`, `textures`) at the start and after a few minutes riding: a count that keeps climbing is a leak against this rule.

## Moved from CLAUDE.md (2026-12-05, verbatim, to make room)

**Shaders, LOD, foliage** (`docs/rules.md`): shared GLSL has one copy; foliage gives way to the rider (`PUSH_GLSL`); after a three.js upgrade read the console first (`installShaderPatches()`); a material patch needs a `customProgramCacheKey`; LODs cross-fade on one metric; plants never appear in a wave.

**Stream, use, drop**: Characters still load before the title screen.

Tests layout line: `docs.test.mjs hud.test.mjs original-shader.test.mjs`: FPS readout, Original's shader hash.

## Moved from CLAUDE.md (2026-12-05, to keep it under 60 KB)

As they stood there (CLAUDE.md now has short forms):

**Headless-testable core** (tests and autopilot depend on it) must not import three.js or touch the DOM: `util.js`, `controls.js`, `adapt.js`, `ambulance.js`, `health.js`, `voiceslice.js`, `course.js`, `timeofday.js`, `boardstyle.js`, `styles.js`, `menuflow.js`, `riderload.js`, `padnav.js`, `rumble.js`, `segments.js`, `pileup.js`, `chatter.js`, `rider/{physics,buddy,idle,dims,ragdoll}.js`, `world/{land,fauna,passersby,lakeplan,paper,treemetrics,sidewinder,skillplan,brushplan,slowplan,bermjumps,burnplan,meadowcards,vistaplan,sections,sectioncheck,sectionload}.js`, `tutorial.js`.

**Shaders, LOD, foliage** (`docs/rules.md`): shared GLSL has one copy; foliage gives way to the rider (`PUSH_GLSL`); after a three.js upgrade read the console first (`installShaderPatches()`); a material patch needs a `customProgramCacheKey`; LODs cross-fade on one metric; plants never appear in a wave.

**Things on the tread have two halves that must agree.** Rocks and root mats: `land.js` owns the list (`trailObstacles`), physics adds it, `groundcover.js` draws it. Change a shape in `land.js` only.

**Places** (`land.js` `placeAt`, `PLACE_ORDER`) arrive every 520 m: a record of numbers everything reads (deeper than `WADE_DEPTH`: a wipe-out, cause `water`). Rules (`docs/rules.md`):

`node tools/testsum.mjs [pattern]` prints failing tests and the first error line (full log saved): use it, not raw `npm test` (about 5 minutes). Other tools: `docs/measurements.md`.

**One world function.** Physics, meshing and placement all sample `land.js`; a mesh never has its own ground. Endless: per-cell, seeded, `CellCache`.

Skills: `.claude/skills/`. Hooks (`.claude/settings.json`): `session-start.sh` installs packages; `check-edit.sh` syntax-checks edited JS and runs the matching tests; a failure is real.

| speed numbers, pushback, TOP / BEST / sound / controls / goofy / stepping off, the quick stop (`stepoff.js`) / the ambulance / health |

| the Watercolour / Cartoon / Storybook / Pixar / Low-poly art style |

- Where: `tools/where.mjs <kind>` (trail features), `src/world/land.js` (the world), `src/rider/physics.js` (the board), `src/main.js` (loop, `window.__tf`).

**Sign conventions** live in the header of `physics.js`; change one only with `tests/physics.test.mjs`.

Must not break (all four): Original's shader text byte for byte; the same colliders as Original (the collider hash); one style knob set at a time (`STYLE` / `ART` / `PAPER_STYLE`, `timeofday.js`).

- **The service worker keeps the files on the phone** (`?nosw` turns it off). **Publishing the artifact must always send `sw-manifest.json`** (and `sw.js` when changed). `docs/gotchas.md`.

- **Stale builds.** Commit before building; quote the title screen's `build <short commit>` with each link (`docs/gotchas.md`).

Elsewhere in `docs/`: `rules.md`, `gotchas.md`, `measurements.md`, `threejs.md` (before shadows, instancing, materials; read `node_modules/three`), `lessons.md`.


Tool lines moved from the CLAUDE.md Layout tree (2026-12-05, verbatim, to make room):

```
  swim.cjs  how much a painted style swims
  grades.mjs tailride.mjs  grades by kind; autopilot with tail drag
  sidewinder_profile.mjs  the Sidewinder GPX
  make-artifact.mjs sw-manifest.mjs make_icons.mjs
  rider_rootbeer.mjs rider_bolt.mjs rider_ranger.mjs rider_pixie.mjs rider_howlau.mjs rootbeer_pads.py rider_howlau_blender.py
  voices.mjs voice_add.mjs voicelib.mjs voices_align_el.mjs voices_cut_gaps.mjs voice_levels.mjs  voices
  pack_ground.py pack_structures.mjs build_props.mjs bake_valley_cards.mjs  asset packs
```

More tool lines moved from the CLAUDE.md Layout tree (2026-12-05, verbatim, to make room for the Taunt entry's "all out" quote):

```
  soundlevel.cjs cullcheck.cjs gpucost.cjs cpuframe.cjs imgdiff.mjs  measure
  section_check.mjs  check an editor section (--ride)
  build_riders.mjs rider_kit.mjs  rider characters
```

Gotcha lines moved from CLAUDE.md (2026-12-05, verbatim, to make room for the Bigfoot entry; their detail is in `docs/gotchas.md`):

```
- **Never put a time limit on a download** (`docs/gotchas.md`).
- three r187: use `PCFShadowMap` (not `PCFSoftShadowMap`) and `THREE.Timer` (not `Clock`).
- More: `docs/gotchas.md`, `tools/cullcheck.cjs`.
- Title picks bind by data attribute only (`button[data-q]`, ...): `docs/gotchas.md`.
```

Layout tree lines moved from CLAUDE.md (2026-12-05, verbatim, to make room for the Body varial entry; tests/ keeps its last line there):

```
  helpers.mjs  autopilot ride, shared helpers
  passersby-harness.mjs  player, friends, traffic
  bermjump-ride.mjs  rides a jump
  sections-world.mjs  world outside a section, hashed
  fixtures/  section-*.json
  pileup-crew.mjs  player and two friends, pile-ups
  tutorial.test.mjs  Learn to ride
tools/
  testsum.mjs  the tests, short
  where.mjs  a trail feature's count, positions
  shot.cjs shotset.cjs  headless screenshots (software GL)
  ship.mjs merge_branch.mjs wt-setup.sh  ship, merge, worktree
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
