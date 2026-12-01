# Vistas, and how far the trail can be seen

The full write-up (CLAUDE.md's "Vistas" entry keeps the rules that must not break). Paths are from the repository root.

The owner (2026-12-01), with a photo: a rider on the tread at the edge of a grassy slope, open green
meadow hills falling away, a pale tan trail winding in S-curves far down and across the valley, a few
tall pines near the camera, long grass in front, far ridgelines in blue haze behind: "I want to make a
spot like this.  Where you can see the trail curving way off into the distance.  Would we need a bit
less trees and such to increase the draw distance this far?"

## The answer: what limits how far the trail can be seen (measured 2026-12-01, High, 844 x 390)

Short version: **not the draw distance, and not "too many trees" in general.** The ground is drawn
520 m out and the camera sees 1600 m; trees only matter where they stand between you and the trail.
Four things hid the trail, in this order of distance:

1. **The ground shader lost the tread on far terrain tiles (fixed, everywhere).** The terrain is a
   quadtree: a vertex every 0.5 m within 30 m of the camera, 1 m to 70 m, 2 m to 160 m, 4 m to 330 m,
   8 m to 520 m (`terrain.js` `SPLIT`, `VIEW`). Each vertex carried *how far* it is from the tread,
   unsigned, and the shader drew the tread where that was under about 0.9 m. Two vertices 4 m apart
   either side of the trail both read 2 m, and so did everything between them: on 2 m tiles the tread
   was already broken into dashes, and past about 160 m it was simply gone (telephoto shots of the
   first mountain's valley at 200 to 500 m: only odd dashes where a vertex happened to fall on the
   trail). Now each vertex also carries the distance *signed* across the trail (`aLand.w`, where it
   is the plain trail's; a split's paths and a pump circuit keep the unsigned one), which interpolates
   through zero on the tread whatever the spacing: the tread is continuous to the end of the terrain.
   Where the nearest point on the trail jumps (the inside of a bend, between a mountain's legs) the
   signed value flips too, but there the unsigned one is 6 m and more and wins (`smoothstep(4.5, 6.5)`
   in the shader). Checked old against new from above at a mountain's hairpins (near and 250 m), a
   Sidewinder hairpin, a trail split and a pump circuit: no stray lines; outside a vista the split
   and the Sidewinder views changed by 0.02 to 0.5 of 255 (`tools/imgdiff.mjs`), the far ones
   because the far tread now shows. Cost: one more float per vertex, no draw call, no texture.
2. **The haze.** Exponential-squared fog, density 0.0062 on High: the ground is 58% fog at 150 m,
   79% at 200 m, 91% at 250 m and 97% at 300 m. On a mountain top it thins (`HAZE_LIFT` 0.42): 40%
   at 200 m, 69% at 300 m, 87% at 400 m. That is what hides where the trees stop (below). It costs
   nothing to change: it is one uniform.
3. **Trees, but only those on the sight line.** From 30 to 40 m up, the trail 300 m off is seen
   about 6 degrees down: over the last 200 m before it, the sight line is lower than a tree, so any
   tree within a few metres of the line there hides it. With the forest at its usual density (and
   every tree within 22 m of the tread kept: `forest.js` `THIN`) a trail through forest cannot be
   seen from above at all, whatever the draw distance. Trees far from the sight lines do not matter,
   and far trees are cheap: past 72 m they are impostors (one quad each), past 340 m (`treeRange` on
   High, 220 on Low) they are not drawn at all, which the haze hides. **So: fewer trees only where the
   view goes (the valley you look down into), not fewer trees everywhere.** Opening up the valley
   made those views cheaper, not dearer (below).
4. **The land itself and pixels.** The trail must be *below* you and the slope between must not
   hide it (a convex brow does: the mountain's terraced face hides its own legs just below the crest).
   And 1.6 m of tread is 1.9 CSS px wide at 300 m, 1.1 px at 500 m (the lens is 352 px per radian
   here): past about 450 m it is a thread whatever else is done.

Also checked and not a limit: the camera's far plane (1600 m); the three far ranges of hills (drawn
in the sky dome, behind everything, for nothing); the shadow map (48 m radius, casters to 180 m
up-sun: irrelevant to far ground, which gets the cheap canopy dapple).

**The cost of simply seeing further.** Raising the terrain's `VIEW` from 520 to 800 m would add about
18 root tiles (8 m vertices, about 2,500 triangles each: one draw call each in the colour pass, none
in the shadow pass), so very roughly +18 calls and +45k triangles, and the land past 340 m would be
bare (no trees drawn there), which is why the haze has to stay thick enough to hide it. It was not
done: the brief said not to raise the global view distance, and in a vista the haze reaches 88% at
520 m anyway.

## Where the trail can already be seen far off: every mountain's way down

A scan of the height field alone (no trees; `groundHeight` sight lines from 2.5 m above the tread to
points of the trail 100 to 650 m ahead) along z 0 to 31200: the best places to see the trail far
ahead are a mountain's first legs down (and the first grand hill's crest). From s0 + 30 to s0 + 140
every mountain sees 20 to 39 of 56 such points, 30 to 40 m above the valley it looks down into; the
first is about 1.4 km of trail in. What hid them was the forest on the lower face and on the valley
floor, and the haze. So a vista **builds no new trail**: the owner's mountain is the hill, its
switchbacks and the valley trail beyond are what you look down on.

## A vista

- **Where** (`src/world/vistaplan.js`): the mountain in every third round of the place rotation, slot
  2 and then every `VISTA_EVERY` 18 slots, unless a Sidewinder took that slot (`isVistaSlot`). In z 0
  to 31200: 3, at slots 2, 20 and 38 (lookouts at z 1040, 10400, 19760; 1.4, 13.7 and 27.4 km of trail
  in), on both courses but the first: **on the Sidewinder course the first vista is slot 20 (z 10400),
  not within 6 km** (its own Sidewinder takes slots 1 and 2). `?start=vista` or `vista:2` (Start at:
  80 m of trail before the lookout, on the crest). `node tools/where.mjs vista`.
- **The record** (`vistaAt(k)`, `trailVistas(s0, s1)`): `{ kind: 'vista', k, s (the lookout, the
  place's s0), a / b (the corridor along z: s - 40 to s + 620), foot (s + 250, the mountain's foot),
  side, top, level, lx / lz, trees }`. It reads the place record and the trail's line only (`placeAt`,
  `trailX`, `trailDX`, `nearestTrail`, `sweepLine`): never the ground, a landmark or a sign.
- **The open valley** (`vistaOpen(x, z)`, multiplied into `land.js` `treeDensity`, and into
  `hillBare` so the understory is all but gone too): no forest from `a` to `b` across `VISTA_FACE` 150 m
  either side of the line the trail swings about (`sweepLine`: the zigzag swings 95 m either side of
  it), narrowing to `VISTA_VALLEY` 120 m past the foot, the edge wandering 15 m and the forest coming
  back over 45 m; it fades in over 30 m of z before `a` and out over 60 m after `b`. Worst change
  across a metre 0.096 to 0.110 (on the ragged edge; the burnt forest's is 0.115). Each corridor holds
  its mountain, the TV tower on the crest (its pad and yard as before), the pump track and circuit,
  **the stream after the mountain with its ford** (so that stream runs through open meadow: the
  stream reference view at z 1558, `tools/gpucost.cjs`, changed too), and a steep drop at its far end
  (s0 + 615 to 672); the second also a seesaw. No burn and no brush run (tested).
- **Pines framing the view: none for now** (`VISTA_PINES` [0, 0]; Pop-in below). The code is there:
  6 to 9 tall pines (scale 1.12 to 1.42) just uphill of the first leg down (the side away from the
  valley), 9 to 22 m off the centre line, at least 7 m from any leg and 16 m from the lookout,
  `forest.js` planting them like the grand hills' trees and skipping any by a landmark's pad or a sign.
  They framed the shot as in the photo, but one of them popped every time.
- **The ground** (`terrain.js`, `aBerm.w` = how much in a vista's corridor): off the tread the grass
  layer is greener and evener (`* (0.8, 1.05, 0.62)`, a large slow variation instead of the patchy
  one), and no canopy dapple is drawn on it past the shadow map (`owNoCanopy`, env.js: there are no
  trees to cast it; the dapple's blotches had been the same size and paleness as the far tread); the
  tread is 14% paler, and from 150 m to 450 m away its edge widens by up to 0.9 m either side (the worn
  verge reads as part of it far off), so it stays about 2.7 px wide at 450 m instead of 1.3. Nothing
  changes within 150 m.
- **The haze** (`env.js` `VISTA_LIFT` 0.55, `vistaView`): while the camera is on the crest, the face or
  just past the foot, the haze thins to 0.45 of itself: 27% at 200 m, 50% at 300 m, 71% at 400 m, 88% at
  the terrain's end (520 m), so the end of the ground and of the drawn forest (340 m) stay in the haze.
  Eased in and out over time like the mountain's, which it replaces there.
- **Sight lines** (`tests/vista.test.mjs`, from 2.5 m above the tread at s + 40 to s + 90, to the trail
  150 to 550 m ahead, inside the corridor): at best 35, 36 and 29 of 41 points in sight over the land,
  the farthest 532 to 553 m off, from 28 to 41 m above the valley; and wherever such a sight line is
  within 25 m of the ground, more than 30 m from the eye, `treeDensity` there is under 0.02.

## What it changes, and what it does not

- **Nothing in the world moves.** Every list `tools/where.mjs` knows (31 of them, signs included) and
  the ground along the trail and 20 m and 45 m off it every 7.3 m were dumped for z 0 to 31200 on both
  courses before and after: byte for byte the same. The test re-checks it in child processes with
  vistas on and off (`setVistas(false)`). Only `land.js` (`treeDensity`, `hillBare`), the pictures
  (`terrain.js`, `ruts.js`, `forest.js`, `env.js`), Start at and segments import `vistaplan.js`. What
  does change, as with any open land: the forest, the ground cover (grass and flowers where trees were),
  and which animals live there (`fauna.js` `habitat` reads `treeDensity`: deer and rabbits in the
  valley where there were squirrels).
- **Segment**: "Vista · km 1.0", from the lookout to the mountain's foot (`segments.js`), besides the
  slot's own "Mountain 1".
- **Cost** (`tools/gpucost.cjs`, High, day, two friends, after 3 s of autopilot; before / after; frags
  are shaded fragments per screen pixel, ms is SwiftShader's, a relative measure only):

  | view (z) | calls colour + shadow | triangles | frags | ms scene |
  | --- | --- | --- | --- | --- |
  | 1040 crest | 166 + 71 / 159 + 61 | 1.05M / 1.03M | 1.64 / 1.55 | 757 / 672 |
  | 1085 first leg down | 165 + 69 / 154 + 61 | 1.10M / 1.05M | 1.74 / 1.58 | 795 / 751 |
  | 1135 second leg | 160 + 78 / 133 + 59 | 1.10M / 0.96M | 1.61 / 1.29 | 1334 / 623 |
  | 1300 the foot, pump track | 201 + 78 / 158 + 54 | 1.56M / 0.92M | 1.77 / 1.42 | 2281 / 581 |
  | 1558 the stream | 190 + 79 / 156 + 57 | 1.60M / 1.00M | 2.25 / 1.60 | 2364 / 687 |
  | 7325, 7375 (a mountain that is not a vista) | 158 + 69, 175 + 74 / the same | the same | the same | the same |
  | 120, 496 (forest, meadow) | the same | the same | the same | the same |

  A vista is cheaper than the same mountain without one, by a fifth to a half: the forest it removes
  costs more than anything it adds. The terrain shader's vista branch is skipped outside a vista (the
  distance for the verge is only worked out inside one). Nothing is drawn or added outside the corridor.
- **Pop-in** (`tools/popmeter.cjs`, High, day, solo, 7 m/s). With the pines, the first leg down (z 1053
  to 1093) measured 202 changed px per metre against 75 on the same stretch of a mountain that is not a
  vista (z 7290, k 14), nearly all of it one event: at z 1088, 7121 px (2% of the screen) relit at once
  on and around a pine near the camera's right edge, in the forest stage and the caster stage alike
  (the trunk stays drawn; its light and a strip of ground beside it change: a shadow, not the tree
  vanishing). Planted 14 to 26 m out instead it came back at z 1096 (7702 px); a smaller scale did not
  help either. The grand hills' planted trees (the same `forest.js` path) show nothing of the kind over
  the first hill's crest (z 6683 to 6734: 53 px per metre, worst 348), so it is this placement, not
  the planting code; the cause was not found. So the pines are off: without them the stretch measures
  52 changed px per metre from z 1056 down to the hairpin (z 1139), worst single event 664 px: less than the
  plain mountain's 75. Sunset and vistas 2 and 3 were not run through the meter. Left to a follow-up (put the pines back once a pine standing there no longer pops).

## Screenshots (software GL, `?frames=3`, 844 x 390, High; solo)

The first leg down (`?z=1085`, `?z=1120`, 1.5 s at 5 m/s), from the eye on the brow (`t.view` from 2.5 m
above the tread at z 1080 toward the valley), from 75 m up over the first leg (`t.view([60, 75, 1075],
[-10, 2, 1400])`), by day and at sunset, the second leg, vistas 2 and 3. **Against the photo**: from 75 m
up it is the photo's picture: the trail winding away in S-curves down an open green valley between
forest edges into blue haze and far ridges. From the rider's view: the long grass at the edge, the
slope falling away to one side and the far ridges in haze are there; the pines near the camera were,
until they were taken out (Pop-in); the trail is seen
below as a pale thread winding across a green valley: the leg below crossing the slope on the
right-hand side of the shot on the second leg, and from the brow and the first legs the valley trail 160 to 540 m off, about 2 px
wide (vista 2 from its first leg shows it best: a pale thread winding down the middle of the valley). **What is missing**: the legs just below
the crest are hidden by the terrace brow; the far trail is a thin pale line, not the wide ribbon of the
photo (a real trail's worn verge is wider than ours), and fades into the haze by 450 to 500 m, where the
photo's runs to the horizon; the valley is one smooth green, without the photo's rolling folds; at
sunset the valley toward the sun is washed out by the glare in the haze. On the first leg down the
valley lies to the left, under the speed readout and Redwood's speed picker; on the second, to the right.
On Low (trees drawn to 220 m, thicker haze) the valley reads the same nearer in; the bare land beyond the
drawn trees shows faintly at the horizon (one shot). At sunset the valley toward the sun is glare.

## Not verified here

Frame rate (software GL only), the look on a phone's screen (a 2 px line on a real display), the Low
preset beyond one shot, whether this is the spot the owner pictured.
