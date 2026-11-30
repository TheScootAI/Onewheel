# three.js r187: what the documentation says that matters here

Moved out of `CLAUDE.md`. threejs.org is not reachable from the cloud environment. The API docs are generated from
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

## renderer.info (moved from CLAUDE.md "Verifying changes")

4. `renderer.info.autoReset` is off and `frame()` resets it once per frame, so the
   frame-rate readout (F, or the FPS button in the pause menu) counts the whole frame.
   In `__tf` scripts call `info.reset()` yourself before the frame you measure.

## Where to read (moved from CLAUDE.md)

threejs.org is not reachable here: read `node_modules/three` (our version) and `docs/threejs.md` before
touching shadows, instancing or materials.
