# Measured costs, by feature

Moved out of `CLAUDE.md` (each feature there points here). All measured in software GL
(SwiftShader) in the cloud container, on the dates the features were built, not on a phone or a GPU;
the early whole-frame budget and the latest figures are in `CLAUDE.md`, "Performance budgets".
To measure: hide the feature's group, draw the same frame again, compare `renderer.info`.

## Sidewinder

- **Cost** (Low, software GL, at 844 x 390). With two friends: trailhead 209 draw calls and
  1.12M triangles, mid-switchbacks 197 and 1.02M, a bermed hairpin 203 and 0.96M, a chute 194 and
  0.94M, the bottom 204 and 0.92M. Solo: 152 and 0.97M, 157 and 0.90M (a mountain: 139 to 176 and
  0.60 to 0.92M). `groundHeight` in Node: 2.6 microseconds in the zone, 1.4 on ordinary trail.

## Warning signs and tutorial signs

- Cost: nothing where no sign is near (a mesh with no instances is not drawn). A sharp
  sign is 4 triangles and a hairpin's 8, plus a 12-triangle post that also goes in the
  shadow map; faces cast no shadow. Measured on Low with three signs about (a mountain):
  5 draw calls more. Hitting a post is a crash (`kind = 'sign'`).

## Landmarks

- **Cost**, measured on Low (software GL, solo) with and without the group: riding past the TV
  compound +5 draw calls and +10.9k triangles (140 calls, 0.54M in all); the tower at 300 m +5
  and +2.0k; a power line +4 and +6.0k; the fire lookout +7 and +4.0k; the water tower with the
  barn and the far tower also in range +9 and +7.2k; the barn +4 and +1.0k; turbines +3 and
  under 1k. `treeDensity` costs 0.36 microseconds a call in Node, up from 0.29 (two record
  lookups); `groundHeight` is unchanged within noise (about 1.0).

## Long steeps

- **Cost** (software GL, at the long steep at s 18335): the strip is 1 draw call and 24k triangles (Low, solo: 170
  calls and 0.74M on the face against 169 and 0.72M with it hidden; High 199 and 1.91M; Low with two
  friends standing at the lip 215 and 0.87M), receives
  shadows and casts none; built within 650 m of z, dropped beyond 800. Building it samples
  `surfaceHeight` 12k times (once per long steep). In Node: `surfaceHeight` in a footprint 3.0 microseconds
  a call against 2.0 (the ruts), `groundHeight` unchanged within noise (1.6 to 2.2 either way); each
  new slot sites its long steep on first touch, about 4 ms. A wipe-out on the face lies on the ruts
  (`ragdoll.js` adds `rutHeight` to its floor).

## Trail traffic

- **Cost** (Low, software GL, measured by hiding `traffic.group` and drawing the same frame): 13
  people and a truck in view at once (hikers 3, kids 5, bikers 2, onewheelers 2, a ranger and his
  truck: more than the director ever puts out) +8 draw calls and +30.7k triangles, half of them
  shadows (15.3k drawn). The logic costs about 60 microseconds a frame in Node with two encounters
  about (`tests/passersby` long ride).

## Wildlife

- **Cost** (Low, software GL, two friends, shadow pass included; measured by hiding
  `wildlife.group` and drawing the same frame again): the first meadow with four animals of
  four species in view, 7 draw calls and 5k triangles; twelve animals of all seven species at
  once (put there by hand: it never happens by itself), 13 draw calls and 24k triangles.
  Nothing when nobody is in view.

## Time of day

- **Cost**: the same draw calls and triangles (179 calls and 0.60M at z 420 on Low, either time);
  the sky shader has one more mix and the water one more. The low sun's long shadows come from
  the same casters (trees within the near LOD ring, 72 m on High); trees further toward the sun
  cast nothing, so the forest floor is sunnier than a real one at dusk, and with shadows about
  7 times as long as a tree is tall a whole stripe of shadow probably appears as a tree enters
  the ring (stills cannot show it). No acne seen at 8.5 degrees with the sunset's bias (-0.0004,
  normal 0.09), checked on flat forest ground on High only: not on a mountain slope, not close
  up on Low.
