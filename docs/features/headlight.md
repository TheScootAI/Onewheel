# Headlight

The owner (2026-12-03): "How hard would it be to have the lights in the front of the onewheel
actually cast light on the sunset setting? There are some points that are a bit dark and it would
look cool to have the headlight showing light. But is that costly for the GPU?", then "Yes go
ahead with both" (the other half, Easy / Harder labels on the Time picker, is not this feature).

At a sunset, on High and Ultra, the player's board lights the ground ahead of it: one real
three.js `SpotLight`, no shadows, warm white. Friends' boards, the Workshop's bench board and day
have none.

## Code

- `src/timeofday.js`: the `headlight` field of each time preset (`null` by day; the sunset's spec:
  colour, intensity in candela, distance, half-angle, penumbra, decay, where the lamp sits and
  where it aims), `headlightWanted(time, qualityName, params)` (decided once at boot),
  `headlightLevel(state, shed)` (0 or 1 each frame), `HEADLIGHT_QUALITIES`. No three.js, no DOM:
  `tests/timeofday.test.mjs` pins both functions and that day has `headlight: null`.
- `src/rider/board.js`: `addHeadlight(board, spec)` puts the light and its target in the deck's
  frame (`tilt`), so it pitches, rolls, flies and tumbles with the board; `aimHeadlight(h, sign,
  level)` turns it to the end the board travels toward (`sim.travelSign`) and sets its intensity.
- `src/main.js`: `HEADLIGHT` (after `pickQuality`), `installShaderPatches(quality, { headlight })`,
  the light made after `makeBoard()` for the player's board only, `aimHeadlight` every frame in
  `present()` from `state`, the wipe-out and `adaptive.level.shed`; `__tf.headlight`.
- `tests/headlight.test.mjs`: the beam points the way of travel at any heading, forward and switch,
  from the leading end, down; off is intensity 0 with the light still in place.
- `tools/gpucost.cjs --js '...'`: run a line in the page before the ride (how the shed case below
  was measured: `--js '__tf.adaptive.rung = 1'`).
- `src/world/env.js` (`installShaderPatches`): with the headlight only, the spot loop in
  `lights_fragment_begin` calls `RE_Direct` only `if ( directLight.visible )`. three shades every
  spot on every lit pixel even where it adds nothing; `getSpotLightInfo` already knows (outside the
  cone, past `distance`, or intensity 0 all leave `visible` false), so the BRDF is skipped there.
  When the light is off the branch is the same for the whole screen. Warns if the chunk changed.

## Rules that must not break

- **A light is baked into every shader program** (`NUM_SPOT_LIGHTS`), so whether there is one is
  decided at boot, like the time of day and the preset, and never changes mid-ride. Off is
  intensity 0 (a light with intensity 0 still counts; `visible = false` would not and would
  recompile everything). `renderer.info.programs.length` stays the same when it is switched.
- **Day is untouched**: no light, and the chunk patch is not applied (its text is not in any
  program). Proved below by every program's source.
- **Only High and Ultra**, and it is the **first thing shed**: off whenever the adapt ladder is
  below rung 0 (`shed > 0`, the rung that drops the speed edge blur), and then **off for the rest
  of the ride** (`headlightShed` in `main.js`, cleared by a fresh ride): a GPU on the edge would
  otherwise fade it in and out each time the ladder probes back up. So a phone whose readout shows
  `high -1` or lower has no headlight. No rung of its own, so
  `tests/adapt.test.mjs` is unchanged. Low and Medium never have it (`?headlight=1` forces it on
  any preset at a sunset, `?headlight=0` off).
- **On while riding and paused, off on the title screen, the Ride over screen and the Workshop,
  and off in a wipe-out** (`headlightLevel`; `sim.crashed`, the ragdoll or the respawn fade): left
  on, the lamp lay against the fallen rider and lit the body into a white blob with a bloom halo.
  `present()` eases it over about a fifth of a second (a sync frame snaps), so a fall or a respawn
  does not switch it like a lamp. The ease runs on game time: paused, it holds where it was.
- **It follows the way of travel** (`sim.travelSign`, which has its own hysteresis: -1 under
  -0.8 m/s, +1 over -0.3): riding switch, it moves to the tail and points back (a real
  Onewheel swaps its white and red lights). The board's light-bar meshes do not swap colour (the
  white bar stays on the nose): an owner decision if it matters.
- Look only: no physics, nothing reads it.

## The beam

The lamp sits 0.3 m above the axle (0.44 m above the ground; the real light bar is at about
0.16 m) and 0.42 m out at the leading end, aimed at the ground 12 m ahead; half-angle 40 degrees,
penumbra 1 (the light falls off smoothly from the axis), 90 cd, reach 20 m, decay 2.

What was tried (sunset, High, 844 x 390, chase camera):
- A 34 degree cone aimed 7 m ahead, 40 cd: a faint pool, hard to see. At 400 cd: a hot white
  blob at the nose with a bloom halo. A low lamp with decay 2 puts most of its light on the first
  metre or two (ground irradiance falls as height / distance cubed: at 1 m it is about 50 times
  what it is at 4 m).
- A narrow beam (7 degrees, aimed 20 m out, 600 to 1000 cd), so the near ground is outside the
  cone: from above it is a clean streak 3 to 8 m ahead, but **from the chase camera it is entirely
  behind the rider** (a 1 m wide pool 4 to 8 m past the rider is inside the rider's silhouette).
- What was kept: a wide soft cone. The pool spreads round the rider's legs on the ground ahead,
  and ferns, grass and trunks either side catch it, which is what shows from behind.

## Which materials take it

Every `MeshStandardMaterial` and `MeshLambertMaterial` in the scene takes the spot from three's
own light loop, with no change: the terrain and the tread (`terrain.js`; the sunset's `groundLift`
and `rim` are only in the sun's loop and do not apply to the spot), tree bark and crowns
(`trees.js`, LOD0 and LOD1, instanced; crowns and ground cover use the leaf lighting,
`patchLeafLighting`, which replaces Lambert's `RE_Direct` for every light, so lit grass and ferns
glow a little through), ground cover cards and props, roots, structures (bridges, cabins), signs,
landmarks, skills, rocks and boulders, riders and boards, folk and critters (Lambert, skinned).
**Not lit by it** (custom `ShaderMaterial` or `MeshBasicMaterial`): water (`water.js`) and the great
lake, tree impostors (far beyond its reach anyway), the sky, motes and sun fans, the ambulance's
unlit parts and lights, cabin window glass, wildlife's blob shadows. None is patched: water is
the one that might show (riding into a ford at a sunset), and a spot term there would be a new
copy of three's lighting in the water shader.

## Cost (software GL, a proxy: no GPU here)

`node tools/gpucost.cjs --q high --time sunset --views 150,700,1040`, 844 x 390, three ways: no light
(`--extra headlight=0`), the light on, the light there but shed (`--js '__tf.adaptive.rung = 1'`).

| view | draw calls (colour + shadow + post), triangles | SwiftShader scene ms: none / on / shed |
| --- | --- | --- |
| z 150 (pine forest) | 175 + 74 + 12, 1.197M + 0.528M: the same all three ways | 2568 / 2318 / 2464 |
| z 700 (aspens) | 173 + 76 + 12, 1.011M + 0.859M: the same | 2600 / 2567 / 2510 |
| z 1040 (mountain) | 157 + 61 + 12, 0.783M + 0.222M: the same | 654 / 783 / 661 |

No draw call, triangle, render target or shadow map is added (no shadows: a shadowed spot would be
a second shadow pass). Fragments and cover are unchanged too (it adds no geometry). The time is
within the run-to-run spread (the machine was shared with other sessions): SwiftShader cannot see
the difference. What it costs on a GPU is arithmetic in the fragment shader of every lit material:
one more iteration of three's spot loop (a normalize, a dot, a smoothstep) on every pixel, and the
BRDF (GGX on Standard, the leaf lighting on foliage) only on pixels inside the cone and its 20 m
reach (the patched `if ( directLight.visible )`). Measured (`?nopost`, the spot at decay 0 and
10,000 cd so every pixel it reaches saturates, against it at 0): 9.8% of the screen in the pine
forest (z 150), 4.5% in the aspens (z 700); with a 12 m reach it would be 5.8% at z 150 (not taken:
the pool's far end dims). No texture reads. The guard is in all 33 lit programs of 64 at z 700. Shed (or on the title screen, or in a wipe-out) the BRDF
is skipped on every pixel with a branch that is the same across the screen. Program count with the
light: 64 against 64 without at z 700 on High (the spot is a define, not new programs), and switching
it off and on mid-ride compiles nothing (`renderer.info.programs.length` 64, 64, 64). So the cheap
fake (a glow decal) was not needed. Not timed on a phone.

## Day is unchanged

- Every compiled program's vertex and fragment source, the lights in the scene (hemisphere and sun)
  and the program count, base commit against this one: day High z 496 identical (63 programs);
  day High z 700 and Low z 1558 identical apart from one program's `SHADER_NAME` line (which
  character material compiled a shared program first: it changes between two runs of the base
  too). Sunset on Low (no headlight): identical, 57 programs.
- Screenshots (`tools/shotset.cjs`, 844 x 390), base against base (the noise floor) and base
  against this: day High z 150 4.16 / 1.99 mean difference, z 496 0.22 / 0.05, Low z 1558 0.10 /
  0.01, sunset Low z 150 3.03 / 0.48: all within the base's own run-to-run noise.

## Checked / not checked

- **Checked** in screenshots (sunset, High, 844 x 390, with and without): the pine forest in shade
  (z 150), the aspens (z 700), a brush run (z 2800), the mountain climb (z 930), a wipe-out (z 150:
  the blob that made it go off), the title screen (intensity 0), Low (no light), the look-back
  camera (R1: the pool is the bright patch at the bottom edge, the rider's front softly lit). The trail still
  reads at a glance in each; the pool is a warm patch round the rider's legs and on the tread just
  ahead, ferns and bushes beside it catch some. A friend 5 to 10 m ahead is at the edge of the
  cone and was not seen lit up. No console errors.
- **Not checked**: anything on a phone's screen or GPU, the frame rate, how it looks while riding
  (the pool moving over the ground), a friend right in front of the lamp (decay 2 at 1 to 2 m would
  light them brightly), riding switch on screen (only by the test), fords and the great lake (water
  does not take it), Ultra and Medium shots, the pause menu over it.
