# Trail Float

Ride a onewheel in third person along endless singletrack through a procedurally
grown forest. Built with [three.js](https://threejs.org) and Vite; no game engine,
no physics library.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

### GitHub Pages

`.github/workflows/pages.yml` builds and publishes the game on every push to `main`.
Enable it once under Settings → Pages → Build and deployment → Source: **GitHub Actions**.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Lean forward: accelerate |
| `S` / `↓` | Lean back: brake, then ride switch |
| `A` `D` / `←` `→` | Carve left / right |
| `Shift` | Gentle lean |
| Mouse drag / wheel | Look around / zoom |
| `C` | Cycle camera distance |
| `R` | Reset onto the trail |
| `M` / `P` / `U` / `F` | Mute / pause / mph↔km/h / frame-rate readout |
| Touch | Left thumb leans and carves, right thumb looks around |
| Gamepad | Left stick: up/down speed, left/right look around. Right stick: left/right steer, up/down camera height. Triggers also accelerate / brake |

The Detail buttons on the title screen switch between four quality presets.

## How it works

**World** (`src/world`)

- `land.js` is the single source of truth: pure functions for the trail centreline,
  the height field and the vegetation fields. Physics, meshing and object placement
  all sample it, so the world is deterministic and endless. The trail's own elevation
  is the hills low-passed along its length, so it is graded like a built path, with
  rollers and kickers added in places.
- `terrain.js` meshes the ground as a quadtree of tiles (0.5 m cells under the rider,
  8 m cells at the horizon) and shades it by blending dirt, litter, moss and the
  packed tread.
- `trees.js` grows each species variant once with
  [ez-tree](https://github.com/dgreenheck/ez-tree) and gives it wind, backlit leaf
  translucency and baked crown occlusion. `forest.js` scatters them by biome and draws
  them at three levels of detail: full mesh, simplified mesh, and a billboard baked
  from the mesh at start-up, with dithered cross-fades.
- `groundcover.js` adds grass, ferns, wildflowers, mossy rocks and fallen logs near
  the camera.
- `env.js` owns the sun, sky, fog and shadow rig, and patches three.js shader chunks so
  every material fades from real shadows to a procedural canopy dapple at distance.

**Rider** (`src/rider`)

- `physics.js` models the board as an inverted pendulum on one driven wheel. Lean sets
  the traction the motor must supply; the motor is torque- and power-limited; pushback
  warns near the limit and leaning through it causes a nosedive. Side lean gives a
  coordinated turn limited by grip. The board leaves the ground when the trail falls
  away faster than gravity, and hard landings or trunks throw the rider.
- `rider.js` poses the figure every frame from the sim state: two-bone IK for the
  legs from the foot pads, a spine that angulates into carves, arms that balance.
- `ragdoll.js` takes over in a wipe-out: every joint becomes a Verlet particle held by
  bone, bracing and joint-limit constraints, colliding with terrain, trunks and rocks.
- `board.js` and `dust.js` build the board and the tyre dust; `dims.js` holds the
  board dimensions shared with the physics.

Sign conventions (which way yaw, lean and steering go) are defined once, at the top of
`physics.js`.

**Everything else**: `camera.js` (chase camera that avoids trunks and terrain),
`input.js`, `hud.js`, `audio.js` (all sound is synthesised), `post.js` (light shafts,
bloom, grade), `quality.js` (presets).

Shaders share one copy of the atmosphere (fog, sun scatter, canopy dapple in `env.js`)
and of the foliage code (wind sway, leaf lighting, LOD fade in `trees.js`), so tree
meshes and their distant billboards stay in step.

## Development helpers

- `node tools/shot.cjs <url> <out.png>` takes a headless screenshot. Add `?frames=3`
  to the URL so the render loop stops, and drive the sim through `window.__tf.run()`.
- `?auto` rides the trail on autopilot, `?z=1600` starts further along,
  `?q=low|medium|high|ultra` forces a preset.

## Credits

The ground materials and the undergrowth (ferns, grass clumps, mossy rocks, stumps, dead
trunk, branches, roots) are photoscans from [Poly Haven](https://polyhaven.com) (CC0),
prepared by `tools/pack_ground.py` and `tools/build_props.mjs`.

The rider characters are the sample characters from the
[three.js repository](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf)
(`Soldier.glb`, `Michelle.glb`, `readyplayer.me.glb`), prepared by `tools/build_riders.mjs`.
Check their original licences (Mixamo, Ready Player Me) before redistributing them.

Tree generation and the bark and leaf photographs come
from [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT). Its
bark textures are from TextureCan and Poly Haven; see
`node_modules/@dgreenheck/ez-tree/src/lib/assets/bark/README.md`.
