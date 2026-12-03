# Storybook (art style 3, `?style=storybook`)

Merged into main from `sb-feel` (2026-12-03); the launch page's third tile. How styles are picked and the rules
every style keeps: `docs/features/art-styles-plan.md`. The Pixar style (the other "new objects" style) has its own
write-up, `docs/features/style-pixar.md`. The history below is the branch's, kept as written; where it says
`OBJECTS`, `pickStyle` in `timeofday.js` or `art-styles2.md`, read "Merged into main" first.


The owner (2026-12-02), of the first three style branches (cartoon, watercolour, ink: `docs/features/art-styles.md`):
"Those are ok. Keep them. Make new branches though for 3 more. You used all the same objects. I was thinking you
would make all new objects. That everything would look different and have different geometry. The trail and
mechanics would be the same but all the objects would change. To look more like the reference images we had."
Then: "It is a full re-imagine of the worlds look and feel."

So a style of this kind draws **other objects**, not the same ones under another light. Each lives on its own
branch and is that branch's default. This file has one section per style (sibling branches carry the others; the
files are merged by hand).

## The rule every such style keeps

**The trail, the physics, the pickers, the colliders and the placement are the default game's, to the number.**
`land.js` and `physics.js` are not touched. What a style may change is what is drawn where a thing stands.

Placement reads numbers off the default game's art: a tree's crown radius, trunk radius, height and low reach
(`forest.js`: which trees stand, the crowding and overhang rules, the trunk colliders), a scanned rock's or log's
size (`groundcover.js`: how a rock is stretched to the height the wheel feels, where a log's collider circles lie).
A style with other shapes must not measure its own: the numbers are **frozen** in `src/storybook/metrics.js`
(`TREE_METRICS`, `PROP_SIZES`), dumped from the running default game, and every new mesh is authored into the old
one's box (a rock: bottom at 0, top at the scan's height, the scan's width and length; the log along +x).

The check (a browser one: in Node there is no style, so the headless suite cannot see it): a hash of
`forest.cells.get(..)` (`solids`, `xs`, `zs`, `pi`, `mats`) over 195 forest cells and of `cover.cells.get(..)`
(`solids`, and the matrices of every rock, log, stump and root) over 819 ground-cover cells, at thirteen places
(z 100 to 9000: forest, meadow, mountain, stream, lake, cabin, river, great lake, Sidewinder, a burn), under
`?style=default` and under the style. They must be equal. Storybook: **3664195248 both** (2,302 trees, 1,388
trunk colliders, 3,209 props and colliders). Run it again after any change to a prototype or a prop.
`tests/storybook.test.mjs` pins the frozen numbers to the species list and to `props.json`.

## The switch

`src/styles.js` is the one registry and pick (the launch page, `tf-style`, `?style=storybook`); Original is the
default and the fallback. The storybook's light is `timeofday.js` `STORYBOOK`, set as `STYLE` (the watercolour
family's knob) when `STYLE_NAME === 'storybook'`. Its own objects switch on `styles.js` `KIT === 'storybook'`
(every hook in the game's own modules is one line behind it, so Original runs the code it always ran). In Node
there is no page: `KIT` and `STYLE` are null.

Checked: the default style at this branch's tip against the commit it started from, five fixed cameras (forest,
meadow, cabin, bridge, a sunset stream): mean difference 0.2 to 2.1 of 255, where two runs of ONE build differ by
0.1 to 2.6 (the wind's phase moves leaf edges; the difference pictures are leaf-edge speckle, the ground and every
trunk black). So: the same picture within run-to-run noise. It is not a byte-for-byte proof, and cannot be while
the wind runs on wall time.

**The style's modules are imported statically** (`main.js`). A dynamic `import()` was tried first and worked on
the dev server; in a production build it made a second chunk that asked for `app.js` without the entry's `?v=`
query, so the browser ran the whole game twice (three.js warned "Multiple instances", and a GL error followed).
Check a style in `npx vite build` + `npx vite preview`, not only on the dev server.

## Merged into main (2026-12-03)

- **Conflicts** (after Watercolour and Cartoon were in): `main.js`, `post.js`, `timeofday.js`, `env.js`,
  `forest.js`, `groundcover.js`, `tests/timeofday.test.mjs`, `README.md`, and the branch's `art-styles.md`
  (its copy of the watercolour write-up: dropped, `style-watercolor.md` is the one). Both sides kept: the
  cartoon's `ART` and the watercolour's `STYLE` lines stand next to the storybook's hooks; `env.js` picks the
  storybook's painted clouds by `KIT`, else the shared clouds with both knobs.
- **`OBJECTS` is gone.** Its about 20 world files test `KIT === 'storybook'` (imported from `styles.js`), and
  `timeofday.js` no longer exports `OBJECTS` or `pickStyle` (pinned by `tests/timeofday.test.mjs`); a missed use
  fails at import. The branch's default (storybook in a browser) and its test are gone.
- **Menus**: the branch's skin moved to `<style id="style-storybook">` (`index.html`), keyed on
  `html[data-style='storybook']`: colours, shadows and corner shapes (`border-radius`), never a size, font or
  spacing.
- **Original is unchanged**: every compiled program's source hashed (`gl.getShaderSource`) at z 700 day and sunset
  High, z 1558 day and a great lake at sunset: the same sets before and after (63, 64, 62, 73 programs); the
  watercolour's too (56, 57, 55). Shots of Original against the build before (mean |d| of 255): day High 1.06, day
  Low 0.38, sunset High 0.11, Workshop 0.00, title 2.99 (its moving background); two runs of one build differ by 4 to 6.
- **Colliders are the default's**: forest `_genCell` (solids, positions, prototype picks) and cover `_genCell`
  (solids and their `tops`, which body collision reads) hashed over 12 places: equal between `?style=default` and
  `?style=storybook` (2840 trees, 1510 trunk colliders, 1035 cover colliders).
- **Looked at** (software GL, High, 844 x 390): day and sunset at the start and z 700 with the headlight;
  `?start=<kind>:1` for every kind (bridge, burn, lake and skill at sunset too); look behind, Ride over, Times,
  pause, the Workshop; the title's steps at 844 x 390, 390 x 664 and 874 x 292 (no scrolling); the launch page
  (tap the tile, Let's Float!, `__tf.style` is `storybook`, saved as `tf-style`). The tile picture is re-shot from
  the merged code.

## Storybook watercolour

A painted illustration: simplified hand-drawn shapes in flat washes, a pooled line round every form, paper tooth,
a pale washed distance. It is built on the watercolour branch's light and grade (banded light, painted shadow
edges, marbled water, the paper grade: all of `art-styles.md` applies) and replaces every object.

### The kit (`src/storybook/paint.js`)
- Geometry: `blob` (a lumpy icosphere: crowns, bushes, stones, smoke, clouds of leaves), `tube` (a tapering tube
  along a line: trunks, limbs, logs, beams, the dolls' limbs), `crate` (a box out of true), `wobble`, `tint`
  (colour into the vertices), `merge`; `unitBox` / `unitLog` / `unitRound`, the unit shapes the builders stretch
  into planks, posts, logs and masts, drawn by hand (same sizes and axes as the plain three.js ones).
- Paint: `paintPatch` adds two things to a Lambert material: the **pooled edge** (the colour darkens where the
  surface turns away from the eye: no outline pass) and **dabs** (two noise reads settle the colour into flat
  tones in blotches fixed in the world). `paintMaterial` makes one; `painted(mat)` adds the paint to a material
  another module made. No texture is read by any of them. `INK` is the palette.

### What was rebuilt, and where

| Thing | Now | Module, hook |
| --- | --- | --- |
| Every tree species (4 pines, 2 oaks, 2 ashes, 3 aspens, 3 bushes, the brush) | pines: a red-brown bent trunk under ragged drooping tiers; oaks and ashes: a trunk, limbs, a crown of lumpy masses; aspens: a pale banded stem under a tall yellow column; bushes: two to four masses on the ground. Leaves are drawn in scalloped rows in the shader. Three levels of detail each, impostors baked from them | `storybook/trees.js`; `main.js` picks the builder; `forest.js` bakes a `painted` prototype from its vertex colours and sizes its tile by `drawRadius` |
| Grass | tufts of pointed strokes (8 triangles and a few bent ones), not alpha cards | `storybook/props.js` `tuftGeometry`; `groundcover.js` constructor |
| Flowers | three stems with a five-petal dab each, tinted by the cell's palette (the Valley atlas is not loaded) | `flowerGeometry` |
| Ferns, grass clumps | arching fronds; clumps of strokes | `storybookProps` |
| Rocks, boulders, ford slabs, berm-jump boulders | faceted lumps, cool in the hollows, warm on top, a mossy cap on some (the six scans' boxes) | `storybookProps`; `groundcover.js` `addProps` takes `{ paint }` materials |
| Logs, stumps, stakes, windfall, roots | painted forms with pale sawn ends | same |
| Ground and trail | flat washes from one noise texture: rust forest floor, ochre litter, three greens, a pale sand tread with a drawn line along each edge, darker rims where washes meet; Lambert, not Standard | `storybook/ground.js`; `terrain.js` `makeTerrainMaterial` |
| Sky | painted puffs with a crisp lumpy outline and a band of shade along each foot; a bluer rise | `env.js` `STORYBOOK_CLOUDS`; `timeofday.js` `STORYBOOK` |
| Light, shadows, fog, water, grade | the watercolour's, with its own knobs (`STORYBOOK`) | `timeofday.js` |
| Cabins (and the great lake's) | a cottage: stone foot, plaster in a timber frame, a steep sagging roof flaring at the eaves (red or slate blue), arched door, round lit window, flower box, a leaning stone chimney with smoke, firewood; one draw call | `storybook/build.js` `storybookCabin`; `structures.js`, `greatlake.js` |
| Bridges, the lookout, skills features, the dock, boats, lily pads | their own builders (their decks, rails and posts are what physics rides and runs into) on hand-drawn unit shapes, in painted timber | `structures.js`, `skills.js`, `greatlake.js`: `BOX` / `LOG` / `DISC` |
| Landmarks (TV tower, fire tower, water tower, barn, pylons, turbines) | the same builders on hand-drawn unit shapes, painted | `landmarks.js` |
| Riders (all nine, friends too) | painted dolls: big head, chunky limbs, mittens, fat shoes on dark soles; told apart by hat or hair, colours and pack. Rootbeer: black skate helmet, black tee, grey shorts, knee pads, white socks, grey beard, plate **51** on the left thigh. HowLau: white helmet, charcoal pullover with a red crest, navy shorts, plate **59** on the left thigh. Pixie: her own spiky violet crop, mint headphones and glasses, pink trousers. Ranger: campaign hat, red check, ochre pack, blue bedroll. Gent: bowler, tweed, bow tie, moustache. Trooper: olive, helmet. Bolt: white with a blue visor. Michelle: two puffs. Nothing downloaded (8.4 MB of characters are not fetched) | `storybook/figure.js` `Doll` (a skin in `rider.js`'s sense); `main.js` `riderFile` / `skinFor` |
| Boards | a fat tyre with blocks of tread, two pads, coloured guards and bumpers (the Workshop's colours work), a light bar each end; 6 draw calls | `figure.js` `storybookBoard`; `board.js` `makeBoard` |
| Animals, hikers, bikers, kids, other onewheelers, the ranger's truck, medics | their own lofted models drawn 22% plumper, painted | `critters.js` `PLUMP`; `wildlife.js`, `traffic.js` |
| Ambulance | painted (its own geometry) | `rescue.js` |
| Dust | a pale dab with an edge, not a soft glow | `dust.js` |
| HUD, menus | colours, shadows and corner shapes only (`html[data-style='storybook']`): cream ink with a plum outline, plum washes, a paper loading screen, corners that are not quite round. No size, font, border width or spacing changes, so the layout is the default's (looked at: the title's Rider step at 844 x 390 and 874 x 292, the riding HUD, the Workshop's panel; the other steps, Times and Ride over were not shot in this style) | `index.html`, `main.js` |

### Left as it is (say so to the owner)
- **Trail signs' faces**: the brown and white hiking signs the owner asked for ("make the trail signs look like
  hiking trail signs. Brown and white"). Only the post is painted.
- **The Workshop's room** (bench, pegboard, tools): it has its own scene, drawn straight to the canvas without the
  grade. The board on the bench is the storybook board; the room is the old one.
- **Bridges and the lookout keep their construction** (planks, stringers, posts, rails): a deck cannot arch and a
  rail cannot move, they are collider geometry. They read as hand-drawn timber, not as the reference's arched bridge.
- **Animals and passers-by keep their own models**, plumper and painted: not rebuilt from nothing. **Not looked
  at close up in this style** (no shot caught one near the camera): the plumping is a factor on every lofted
  radius, and a thin part (a bike's frame, a leg) may read too thick.
- **Great lake water, ruts, light shafts' fans at sunset, landmark lights, wires**: the default's, under the style's light.
- **Sound, voices**: untouched.
- The **ez-tree module and its photographs still download** (a static import in `world/trees.js`); nothing reads
  them in this style. Making that import lazy would save the download.

### What CLAUDE.md needs (it was not edited on the branch)
`tests/docs.test.mjs` fails until the Layout tree names the new modules ("every src module is in the Layout
tree": the one failing test of the suite, 578 passed). These lines pass its `layoutPaths` check (tried against a
copy). **CLAUDE.md has 8 bytes of room under its 60 KB ceiling**, so about 1.5 KB must move out to a feature doc
first (the Layout lines are 0.45 KB, the Features entry 1 KB).

Under `src/`, before `world/`:
```
  storybook/  the storybook art style's own objects (styles.js KIT; docs/features/style-storybook.md)
    paint.js  its kit: shapes (blob, tube, unit shapes), palette, paint materials
    metrics.js  the default art's placement numbers, frozen (no three.js; tested)
    trees.js props.js ground.js  its trees, ground cover, painted ground
    build.js figure.js  its cottage and timber; rider dolls and board
```
Under `tests/`: `storybook.test.mjs`. In the read-first table: `the Storybook art style | style-storybook.md (then art-styles-plan.md)`.
A Features entry:
```
### Art styles (experiment branches)
(the owner: "Those are ok. Keep them. Make new branches though for 3 more. You used all the same objects. I was thinking you would make all new objects. That everything would look different and have different geometry. The trail and mechanics would be the same but all the objects would change. To look more like the reference images we had."; then "It is a full re-imagine of the worlds look and feel.") The third launch tile, `?style=storybook`. `timeofday.js` `STORYBOOK` (as `STYLE`), `styles.js` `KIT`, `src/storybook/`; `tests/storybook.test.mjs`, `tests/timeofday.test.mjs`.
Must not break: a style is a picture (never a collider, a height, a place); placement reads the frozen numbers in `storybook/metrics.js`, never the new meshes (run the parity hash); `?style=default` is the game's own picture and code path; the owner's character decisions hold in every style.
Details: `docs/features/style-storybook.md`.
```
`tools/shotset.cjs` gained `SHOT_RESULT=N` (a longer script result than 600 characters).

### Rules that must not break
- A style is a picture: never a collider, a height, a place or a number the tests read. Run the parity hash.
- New tree or prop shapes stay inside the frozen box; never measure `crownRadius`, `lowReach` or a prop's `size`
  from the new mesh.
- The shared timber material has no vertex colours (other modules hand it geometry without a `color` attribute,
  which would draw black); a module that wants them asks for `timberMaterial(true)`.
- `?style=default` must stay the game's picture and its code path: every hook behind `KIT === 'storybook'`.
- Sky and fog values stay well under 1 (linear).
- The tread must read at a glance at 844 x 390: check the phone shots after changing the ground's washes.
- The owner's character decisions hold in every style: the plates and their thigh, Pixie's hair, dark soles,
  guard colours, the goofy riders (the pose solver mirrors a doll like any skin).

### Calm in motion
The owner found the watercolour "too trippy ... too wavy" (`art-styles.md`, "Calm in motion"); the storybook
shares its grade, so it had the same swim, and has the same cure (no wobble, wash steps by the pixel's own
value, fainter grain, calmer water). `tools/swim.cjs`, High, 844 x 390, mean |difference| of 255 on edge /
flat pixels, day (z 120, 496, 1558, 2700) and sunset (z 120, 1558):

| | swim, day | swim, sunset | shimmer, day | time, day | step, day |
| --- | --- | --- | --- | --- | --- |
| default style | 1.25 / 0.58 | 2.53 / 1.07 | 10.16 / 2.35 | 2.33 / 0.55 | 28.81 / 18.21 |
| storybook before | **11.14 / 2.99** | **10.02 / 2.56** | 7.97 / 0.75 | 3.38 / 0.35 | 26.10 / 10.50 |
| storybook now | **2.30 / 1.44** | **2.25 / 1.28** | 8.64 / 0.72 | 3.61 / 0.33 | 26.33 / 10.52 |

**Back in the painting: `?wash=`.** The owner, next: "Ok, so I like our original and all the other ones except
Journey and Ink and wash. Can you adjust these values a little higher for watercolor? It needs to feel a bit
more like you are in the painting. Maybe try them around 6". The storybook shares the grade, so it shares the
answer (`art-styles.md`, "In the painting"): a BROAD wobble (5.2 cycles a screen height, at most 0.0034 screen
heights, `WATERCOLOR.wobble`, inherited by `STORYBOOK`) times `?wash=N` (uniform `uWash`, 0 to 2, default 1;
`__tf.post.grade.material.uniforms.uWash.value` live). It lands on 6 for the storybook too, so it has no
reach of its own:

| storybook | swim, day | swim, sunset | swim at pan 3 px, day (z 120, 1558) | shimmer, day | time, day | step, day |
| --- | --- | --- | --- | --- | --- | --- |
| `?wash=0` (the calm version) | 2.27 / 1.44 | 2.28 / 1.28 | 2.37 / 1.30 | 8.70 / 0.73 | 3.64 / 0.33 | 26.59 / 10.45 |
| **`?wash=1` (default)** | **6.00 / 1.70** | **5.58 / 1.47** | 2.81 / 1.32 | 8.16 / 0.74 | 3.48 / 0.34 | 26.26 / 10.33 |
| `?wash=0.5` | 3.88 / 1.54 | | | 8.10 / 0.74 | 3.45 / 0.34 | 26.27 / 10.33 |
| `?wash=1.5` | 8.03 / 1.87 | | | 8.11 / 0.73 | 3.45 / 0.34 | 26.03 / 10.39 |
| `?wash=2` (the most) | 9.75 / 2.05 | 9.01 / 1.76 | | 8.10 / 0.74 | 3.47 / 0.34 | 26.24 / 10.29 |

The rule stays: never let anything fixed to the screen move the picture at a high frequency. With the wobble,
what does not move with the world is the outline of grass, bushes and the rider, bent by a few pixels over a
75 px wave, never a fine shimmer; 0 is the calm version exactly. At a 48 px shift (z 120, 1558, day) it reads
2.65 / 1.62 at `?wash=0`, 8.41 / 1.96 at 0.5 and **13.42 / 2.49** at 1: over large moves as big as the first
version's fine wobble (about 11 at any shift), but broad and slow. If it feels wavy, try `?wash=0.5` first.

What is fixed to what, in the storybook's own drawing:
- **To the world** (moves with the picture): the ground's washes, rims, tread edge and grass dashes
  (`ground.js`: noise of the world position), every object's shape, the kit's out-of-true geometry
  (`paint.js` `wobble` bends the MODEL once, when it is built: it is not the grade's wobble and does not move).
- **To the camera's distance**: the ground's drawn lines and rims fade out from 35 to 80 m (`owNear`), and
  the tread's edge softens there. A smooth fade, as the game's own distance fades are.
- **To the screen**: the paper's grain and pale corners (a faint tint), the broad wobble (`?wash=`, above:
  the one thing on the paper that moves the picture), and the LOD cross-fade's dither on trees
  (`gl_FragCoord`, the game's own rule).
- **By itself**: leaves, bushes and grass sway in the game's own wind (`uTime`, `uWind`: the same sway as
  the default style). Flat colours with a pooled line make an edge that moves read stronger: `time` is 3.6
  on edges against the default's 2.3 (flat colour: 0.33 against 0.55). If the owner finds THAT wavy, the
  plants' `sway` in `storybook/props.js` (`plantMaterial`) is a knob (the trees sway by the forest's own vertex
  work, `world/trees.js`); it was left alone.

### Cost
**Counted and timed on a CPU rasteriser (SwiftShader); there is no GPU here.** `tools/gpucost.cjs --time day
--views 120,496,1558` (forest, meadow, stream; High, 844 x 390 at ratio 1, two friends), `--extra style=default`
against `style=storybook`, the same build:

| High, day (forest / meadow / stream) | default | storybook |
| --- | --- | --- |
| triangles, colour pass | 1.316M / 0.797M / 0.712M | **0.247M / 0.362M / 0.360M** |
| triangles, shadow pass | 0.452M / 0.200M / 0.200M | **0.073M / 0.035M / 0.026M** |
| draw calls, colour pass | 175 / 152 / 156 | 183 / 154 / 161 |
| draw calls, shadow pass | 78 / 62 / 57 | 83 / 67 / 62 |
| post chain draws | 12 | 1 |
| fragments written (x screen) | 1.61 / 1.44 / 1.58 | **1.37 / 1.24 / 1.38** |
| of which leaves | 0.70 / 0.06 / 0.24 | 0.51 / 0.11 / 0.15 |
| of which grass, flowers, ferns (cards + plants) | 0.17 / 0.61 / 0.27 | 0.12 / 0.25 / 0.12 |
| SwiftShader scene ms | 2060 / 1041 / 570 | 220 / 180 / 160 |
| SwiftShader frame ms | 2040 / 706 / 739 | 222 / 227 / 282 |

| High, sunset | default | storybook |
| --- | --- | --- |
| triangles, colour pass | 1.318M / 0.799M / 0.713M | **0.247M / 0.362M / 0.360M** |
| triangles, shadow pass | 0.586M / 0.342M / 0.265M | **0.091M / 0.055M / 0.033M** |
| draw calls, colour pass | 175 / 153 / 157 | 184 / 155 / 162 |
| draw calls, shadow pass | 78 / 78 / 61 | 83 / 83 / 66 |
| fragments written (x screen) | 1.61 / 1.43 / 1.58 | **1.36 / 1.24 / 1.38** |
| SwiftShader scene ms | 2257 / 979 / 895 | 179 / 187 / 150 |
| SwiftShader frame ms | 2188 / 1425 / 862 | 268 / 334 / 196 |

(Both styles measured back to back at the branch's tip, `50b1218`; `gpu_default_head.txt` and
`gpu_storybook_head.txt` beside the shots.)

Read it like this. Triangles fall to between a fifth and a half, the shadow pass to a sixth and less. Overdraw
falls 13 to 15%: opaque masses and strokes in place of alpha-cut cards (a discarded card fragment is shaded and
not counted, so the real saving on cards is larger than the count shows). Texture reads fall hardest: no ground
photographs (the default terrain reads up to 8, and 4 more for its environment light as a Standard material;
this one reads one noise texture three or four times as a Lambert material), no bark, leaf or prop photographs,
no normal maps anywhere. **Draw calls are 2 to 9 higher in the colour pass and 5 higher in the shadow pass**, not lower: a doll is 13 meshes (one per limb
segment), a board 6, where a downloaded character was fewer, bigger meshes. That is the one number that went the
wrong way; a doll skinned on the GPU as one mesh would bring it under the default's. The milliseconds are a
CPU's and prove nothing about a phone.

Downloads, measured (`performance.getEntriesByType('resource')`, the production build under `vite preview`, a
ride from z 496): the storybook fetches the app and ez-tree's ten tree photographs (2.1 MB, unused: see "Left as
it is") and none of `ground/`, `props/` or `rider/`; the default fetched 10.9 MB of ground photographs, 4 MB of
props and 8.5 MB of characters in the same ride. The service worker stores only what the game fetches
(`public/sw.js`: nothing is fetched ahead), so a shipped build does not pull them in either. Voices are fetched
in both.

### What it looks like, and what falls short of the reference
Shots (SwiftShader): `<scratchpad>/style2_storybook/`, each as `_default` and `_storybook`: start, forest,
meadow, stream, lake, lookout, bridge, cabin (phone 844 x 390, day and sunset; wide 1600 x 740 by day for six of
them) and the Workshop.

- **Reads as an illustration**: the cottage, the lookout, meadows under the painted sky, the pine forest's red
  trunks and teal tiers, the aspen wood, every sunset view, the riders.
- **Falls short**:
  - The reference's stonework and dense, layered small leaves are richer than lumpy masses with rows drawn on
    them. Crowns still read as low-poly lumps close up, and the leaf rows repeat.
  - Pines far off are plain cones.
  - Grass strokes are large and pale in full sun in a meadow; the reference's grass is small dark spikes.
  - The ground's washes are broad and even; the reference has drawn detail (paving, cracks, tufts) everywhere.
  - Faces are two dots: fine from the chase camera, plain on the title screen.
  - A doll's joints are separate tubes (elbows and knees show a seam when bent far).
  - No arched bridge, no stone ruins: nothing in the trail's design has them.
  - The tread and a berm's wall go grey-lilac in shade (the shade is violet by design): at the start, under the
    trees, the ribbon reads by its edge lines more than by its colour. A berm wall is a broad plain surface.
  - A burnt forest's floor is one violet-grey wash; the lake inside the first burn sits in it.

### Not verified
No GPU and no phone here: frame rate, the look on a real screen, the feel in motion (`tools/swim.cjs`
measures still frames a lens shift apart at ratio 1 on a CPU rasteriser, nothing more), touch, sound.
- **Pop-in was not measured** (`tools/popmeter.cjs` was not run): every tree's levels of detail and impostor are
  new, the impostors are baked unlit from vertex colours while the meshes carry dabs and leaf layers, and the
  hand-over between them was only seen in still shots.
- Drawn without a console error or warning, one phone shot each: every Start-at kind (ruts, long steep, grand
  hill, steep drop, berm, berm jump, pump track, flow, ford, boulders, split, brush, burn, skill, mountain, vista,
  long view, Sidewinder, lake, bridge, landmark), the ambulance on its way, a fall, Low at two places, a great
  lake, the production build. A checkpoint starts 80 m before its feature: several of those shots show the
  approach, not the feature (ruts, a seesaw, a long bridge's rails were not seen close).
- Medium and Ultra were not shot. A rider switch on the title screen, and the arrival glow, were not exercised.
