# Trail Float

A third-person onewheel ride on endless singletrack through a procedurally grown forest.
three.js r187 + Vite, plain ES modules, no game engine and no physics library.
`README.md` has the player-facing overview; this file is for whoever changes the code.

**Keep this file and `README.md` current.** When a change adds a module, a tool, an
asset pipeline, a control, a convention or a gotcha, update both in the same change.
The owner asked for this explicitly.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on :5173 |
| `npm test` | Headless tests (physics, jumping, world, ragdoll, input mapping). About a second. |
| `npm run build` | Production build into `dist/` (what GitHub Pages serves) |
| `npm run build:artifact` | Build for the claude.ai artifact: body-only `dist/artifact.html` + `dist/artifact-files.json` |
| `node tools/shot.cjs <url> <out.png> [waitMs] [w] [h] [js]` | Headless screenshot with software GL |
| `node tools/cullcheck.cjs [preset] [z]` | With the dev server running: nothing on screen is missing from the culled instance buffers, and none is full |

Skills in `.claude/skills/`: `playtest` (verify a change), `publish` (ship a build and
give the owner a link), `add-scanned-asset` (Poly Haven ground / props / rider
characters), `tune-ride` (physics feel).

Hooks in `.claude/settings.json`: `session-start.sh` installs npm packages in cloud
sessions; `check-edit.sh` syntax-checks every edited JS file and runs `npm test` after
edits to code the tests cover. A hook failure message is real: fix it, don't work around it.

## How the owner works

- **Give a try-it link after every user-visible change**, with a short list of what
  changed. Use the `publish` skill. Don't batch several changes into one link.
- **Push every change to `main` as well as the working branch** (the owner said so on
  2026-11-28), so the GitHub Pages site always matches the artifact. Fast-forward only.
- The owner plays the build and reports by feel ("controls are opposite", "the fall is
  lame"). Treat those as bug reports about behaviour, reproduce with a test or a
  screenshot, then fix.
- Decisions already made, don't revisit without being asked:
  - Camera is third person only.
  - Board is tuned to a Onewheel **GT-S**: pushback at 22 mph, ~25 mph flat out.
  - Default rider is **Michelle**. Shoe soles on the mannequin are dark, not white.
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    Pinned by `tests/input.test.mjs`. Jump is Space, gamepad A or RB, and an on-screen
    button on touch screens. Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".
  - Wipe-outs use the full-body ragdoll, never a canned animation.
- The owner plays on a phone held sideways (about 844 x 390 CSS px, the Low preset). The
  whole title screen must fit that height (`@media (max-height: 480px)` in `index.html`),
  and the FPS button there is how they can report real frame rates: ask for the readout
  (`60 fps  low  844x390  1.06M tris  155 calls`) when performance comes up.
- **The trail has to read at a glance.** The owner could not see it when the tread was
  only slightly paler than the forest floor. It is now a pale dirt ribbon with a darker
  shoulder (`terrain.js`), grass keeps 0.4 m clear of the edge (`groundcover.js`) and
  the camera sits high enough to see the trail past the rider (`camera.js` `rise`).
  Check the four-place phone-preset screenshot before changing ground colours.
- "Much better graphics" is a standing goal. Real scanned assets beat procedural
  stand-ins; see `add-scanned-asset`.

## Verifying changes (read this before claiming something works)

1. `npm test` covers physics, land, ragdoll, util and the stick mapping in `input.js`
   (with faked browser globals). It cannot see anything visual.
2. Anything visual needs a screenshot you actually look at. This container has no GPU:
   Chromium renders with SwiftShader at well under 1 fps, so
   - always add `?frames=3` (the render loop stops after N frames) and drive the game
     through `window.__tf` (see `playtest`);
   - a continuously running loop makes `page.screenshot` time out;
   - **frame rate, audio, touch and gamepad cannot be verified here.** Say so.
3. Check the console output `shot.cjs` prints: shader compile errors show up there and
   otherwise just render black or pink.
4. `renderer.info.autoReset` is off and `frame()` resets it once per frame, so the
   frame-rate readout (F, or the FPS button on the title screen) counts the whole frame.
   In `__tf` scripts call `info.reset()` yourself before the frame you measure.

## Layout

```
src/
  main.js            boot, game state (menu | riding | paused), tick() / present(), debug hooks
  quality.js         detail presets; everything expensive scales from these
  input.js camera.js hud.js audio.js post.js
  downloads.js       watches three's default loading manager: file counter, failed URLs
  util.js            math, seeded noise, CellCache, deepestOverlap (no three.js)
  world/
    land.js          THE world: trail curve, height field, biome fields. Pure functions.
    env.js           sun, sky, fog, shadow rig, global shader-chunk patches, shared GLSL
    terrain.js       quadtree ground tiles + 4-layer scanned ground material
    trees.js         tree prototypes (ez-tree) + shared foliage GLSL
    forest.js        tree placement, 3 LODs, impostor atlas, trunk collision
    groundcover.js   scanned props + grass / flower cards, per 12 m cell
  rider/
    physics.js       BoardSim. Sign conventions are defined at the top of this file.
    dims.js          board dimensions shared by physics and models
    board.js         board model + poseBoard()
    rider.js         pose solver (IK), mannequin, hands joints to skin / ragdoll
    skin.js          rigged character driven by the solved joints
    ragdoll.js       Verlet ragdoll for wipe-outs
    merge.js dust.js
tools/               asset pipelines, artifact build, screenshot helper
tests/               node:test suites + helpers (autopilot ride)
public/assets/       ground/ props/ rider/ grass_card.webp  (generated; see tools/)
```

## Rules that keep it working

**Headless-testable core.** `util.js`, `world/land.js`, `rider/physics.js`,
`rider/dims.js` and `rider/ragdoll.js` must not import three.js or touch the DOM. The
tests and the autopilot depend on that.

**One world function.** Physics, meshing and placement all sample `land.js`. Never give
a mesh its own idea of the ground. The world is endless: no global arrays of objects,
everything is generated per cell from a seeded RNG and cached in a `CellCache`.

**Things on the tread have two halves that must agree.** Rocks and root mats are too small
for the terrain mesh (1 m vertices), so they are *not* in `groundHeight()`. `land.js`
owns the list (`trailObstacles`, `obstacleAt`), physics adds `obstacleAt()` on top of the
ground, and `groundcover.js` stretches a scanned rock or root mat over each one. Drops are
part of the trail profile (`rawProfile`, listed by `trailDrops`) and get a log on the lip.
Change a shape in one place only: `land.js`.

**Jumping** is specified in the header of `physics.js` and pinned by `tests/jump.test.mjs`:
a press on plain ground is a small hop; a press from 0.14 s before to 0.1 s after the wheel
meets a rock or root is a bonk (more air for a taller obstacle and better timing); a press
at a kicker or drop lip adds the hop, up to 0.12 s late. `input.jump` is the button's held
state; the sim finds the press. Motor tests ride with `sim.obstacles = false`.

**Sign conventions live in one place**, the header of `physics.js`: heading =
`(sin yaw, 0, cos yaw)`, increasing yaw turns *left* as seen from behind, board +X is the
left of the nose, `steer > 0` means turn right relative to the direction of travel,
`travelSign` is -1 riding switch. Steering was shipped mirrored twice by reasoning about
this instead of testing it. Change a sign only together with the tests in
`tests/physics.test.mjs`.

**Shared GLSL has one copy.** Atmosphere (`ATMOSPHERE_GLSL`: noise, sun scatter, canopy
dapple) is in `env.js`; foliage (`SWAY_GLSL`, `LEAF_LIGHT_GLSL`, `LOD_FADE_GLSL`,
`patchLeafLighting`) is in `trees.js`. The tree impostor, the sky and the ground cover
include those, so a mesh and the billboard that replaces it stay identical. Do not paste
a tuned copy into another shader.

**Global shader patches.** `installShaderPatches()` rewrites three's fog and light
chunks once, before any material compiles. Every built-in material therefore has a
`vWPos` varying, sun-tinted fog and the shadow-to-dapple fade. Each patch warns in the
console if three's chunk text no longer matches: after a three.js upgrade, read the
console first.

**Material patches use `onBeforeCompile` + a `customProgramCacheKey`.** Without the key
three may reuse a program compiled for a different patch.

**LOD cross-fade** uses one metric everywhere (horizontal distance from the camera to
the object's base) and complementary dither: meshes keep `hash <= fade`, impostors keep
the rest.

**Plants never appear in a wave.** Each plant instance has a rank and its own draw range
(half to all of its layer's): a few stand far away, small on screen, and the ground fills in
as you approach. `GroundCover.update` leaves out the plants a cell cannot show yet (a
cell's list order is the rank), so long ranges are cheap. A single shared range made them
sprout a few metres ahead, which the owner called disappointing. Rocks, stumps and logs
keep one range: they are drawn far enough out not to matter.

**Presets need a reload.** `quality.js` values size instance buffers, render targets and
shader text at boot. Switching preset reloads the page by design.

**Game time vs wall time.** `update()` computes `simDt` (0 while paused) and passes it to
everything time-driven. `tick()` advances the sim; `present()` streams the world. The
debug hook `__tf.run()` calls the same two functions, so tests exercise the real loop.

## Performance budgets (measured in software, not on a GPU)

Per frame at `z=420` after 3 s of riding (`renderer.info`, shadow pass included):
Low about 155 draw calls and 1.06M triangles (0.32M of them shadows), High about 180 calls
and 3.1M (1.0M shadows; about 0.85M is ferns, the next thing to give a far LOD). Before view culling of ground cover and the shadow-only tree
casters it was 1.42M and 4.44M. Things that blow the budget fastest: anything instanced
around the camera without view culling (ground cover once cost more than the trees, two
thirds of it off screen), drawing full meshes into the shadow map, alpha-tested foliage
overdraw, instancing a scanned mesh with more than ~1,500 triangles by the hundred, and
post passes on the multisampled target (only the scene itself renders with MSAA; see
`post.js`). Scanned props carry a triangle budget in `tools/build_props.mjs` for this
reason. To measure, set `info.autoReset = false`, render, read, then render again with
`renderer.shadowMap.autoUpdate = false` to split colour from shadow.

## What the three.js documentation says that matters here

threejs.org is not reachable from the cloud environment. The API docs are generated from
the JSDoc in `node_modules/three/src` and `examples/jsm` (exactly our version: read those),
and the manual is in the three.js GitHub repo (`manual/en/*.html` at tag r180 via
`raw.githubusercontent.com`). Findings from a review of r187, with what was done:

- **Shadows**: the shadow pass runs inside every `renderer.render(scene, camera)`.
  `renderer.shadowMap.autoUpdate = false` + `needsUpdate = true` renders the map on chosen
  frames only, and a stale map stays world-consistent because its matrix only changes when
  it renders. Not used: the rider's own shadow would lag at speed. PCF is a fixed five
  fetches. The shadow pass never culls a mesh with `frustumCulled = false`, so shadow
  cost is whatever you put in those meshes: hence the thinned shadow-only casters.
  `PCFSoftShadowMap` is deprecated since r186 (it warns and falls back to `PCFShadowMap`).
  A two-cascade `SunLight` addon exists (`examples/jsm/lights/SunLight.js`).
- **InstancedMesh** is frustum-tested as one sphere, never per instance; `count = 0` skips
  the draw. `needsUpdate` with no `updateRanges` uploads the whole capacity, so always
  `addUpdateRange`. **BatchedMesh** is not a win here: one shared material and attribute
  layout, a sub-draw per instance, and JS culling and sorting on every pass.
- **Programs are keyed on the bound render target.** `renderer.compileAsync(scene, camera)`
  only prevents first-use hitches if the scene target is bound when it is called, and it
  does not cover shadow depth materials.
- **MeshStandardMaterial without an environment map** still pays a `dfgLUT` fetch,
  multiscatter and indirect specular per fragment; Lambert's direct term is one dot
  product. Foliage and cards are already Lambert; terrain, bark and solid props are Standard.
- **`alphaToCoverage`** works on a multisampled `WebGLRenderTarget` (not only the canvas)
  and smooths `alphaTest` edges; changing it needs `material.needsUpdate`. On for tree
  leaves on presets with MSAA (smoother silhouettes); tried on grass cards and dropped,
  it thinned the blades.
- **UnrealBloomPass** ignores its `resolution` argument (always half the composer size) and
  costs 13 full-screen draws. **GTAOPass** re-renders the scene with a normal material unless
  given a G-buffer.
- **KTX2Loader**: transcoder in `examples/jsm/libs/basis/`, call `detectSupport(renderer)`
  before loading, dimensions must be multiples of four. Would cut GPU memory for the eight
  ground textures; needs an encoder in the asset pipeline. Not done.
- **WebGPURenderer** ignores `onBeforeCompile` and `ShaderChunk` edits: moving this project
  is a rewrite of every shader patch in TSL, not a switch.

## Publishing targets

- **claude.ai artifact** (what the owner plays while working):
  https://claude.ai/artifact/SiWtMoF7RhGQQYa3fYfs9R. It only serves certain file types:
  no `.glb` (rider characters ship as `.glb.wasm`), which is why geometry is JSON.
- **GitHub Pages**: `.github/workflows/pages.yml` builds and deploys on every push to
  `main`. Site: https://thescootai.github.io/Onewheel/ (Pages source must be "GitHub
  Actions"). With the source set to "Deploy from a branch" Pages serves the unbuilt
  repository: `/src/main.js` 404s and the page never leaves the loading screen. The inline
  script in `index.html` catches that and shows "Could not load the game" with the fix.

## Gotchas learned the hard way

- **Stale builds.** Output file names are stable (`assets/app.js`), and GitHub Pages lets a
  browser reuse a file for ten minutes, so after a deploy the owner kept getting the old
  game. `vite.config.js` appends `?v=<hash of the bundle>` to the entry script, and the
  title screen shows `build <short commit>` (`__BUILD__`). Commit before building, quote
  that id when you hand over a link, and ask for it when the owner reports that a change
  "is not there". Other assets keep plain names: a regenerated texture can be stale for up
  to ten minutes.
- **Load order is a feature.** Only tree photos and ground textures block the title
  screen; the rider character and the scanned props start downloading after those and
  arrive while the menu is up (`propsDone` / `riderDone` in `main.js`; with `?frames=N`
  boot waits for them so screenshots show the whole scene). Low and Medium load
  `ground/lite/` (1024 px, 2.9 MB) instead of `ground/` (10.8 MB); `quality.ground`
  picks. Unused ez-tree photos (willow bark, AO maps) are aliased to `src/world/blank.jpg`
  in `vite.config.js`. Measured at 4 Mbps on a phone-sized Low session: menu after 17 s
  and 6.4 MB, down from 50 s and 21 MB. Re-encoding the tree photos as WebP was tried and
  saved nothing (they are already tight JPEGs). Re-measure with a throttled connection before adding
  anything to the blocking set.
- **Never put a time limit on a download.** A first visit used to fetch about 22 MB (ground
  11 MB, props 4.5 MB, rider 2.5 MB, tree photos 3 MB). The boot sequence once gave up on
  tree textures after 30 s and the GitHub page died on a phone with "timed out loading
  tree textures" while the artifact, already cached, was fine. `texturesReady()` now
  waits as long as files are arriving and fails only when `downloads.idle` is true and
  something is missing. Test loading changes with a throttled connection (CDP
  `Network.emulateNetworkConditions`), not just on localhost.
- three r187: `PCFSoftShadowMap` is deprecated (use `PCFShadowMap`); use `THREE.Timer`, not `THREE.Clock`.
- ez-tree is imported from its source through a Vite alias (`vite.config.js`) so its
  textures stay separate files. It shares bark textures between trees and stores tiling
  in `texture.repeat`; `trees.js` bakes that into UVs instead.
- ez-tree leaf PNGs are premultiplied: un-premultiply (`UNPREMULTIPLY_GLSL`) or cut-out
  edges go dark.
- Node's `fetch` ignores the session proxy. Download with `curl`.
- Asset hosts are allow-listed per cloud environment (`dl.polyhaven.org`,
  `api.polyhaven.com`, `raw.githubusercontent.com` on the "Onewheel" environment). A 403
  on CONNECT means the host is not on the list.
- `playwright` is preinstalled globally and only resolves with `require`, hence
  `tools/shot.cjs` is CommonJS.
- Instanced meshes here set `frustumCulled = false` and manage their own `count`.
  Only what the camera can see is in the visible buffers. Shadows come from separate
  instances whose `count` is 0 in the colour pass and raised in `onBeforeShadow`: every
  near tree has a thinned shadow-only caster (`p.shadow` in `forest.js`; the LOD meshes do
  not cast), and ground-cover casters are ordered [in view | out of view but in shadow
  range]. Neither the forest nor the ground cover rebuilds every frame: buffers are built
  with a margin and rebuilt when the camera has turned (roll and field of view count), or
  moved, past it (`_viewMoved`). Whatever rebuilds for another reason must record the view
  it used. `tools/cullcheck.cjs` proves nothing on screen is missing.
- Terrain tile attributes free their CPU arrays after upload (`onUpload`); don't read
  them back.
