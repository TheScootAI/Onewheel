# Art styles 2: new objects (experiment branches)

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

As in `art-styles.md`: `src/timeofday.js` `pickStyle`, URL only, decided once at boot, a change reloads.
`?style=storybook` (this branch's default), `?style=watercolor` (the earlier painted light on the default
objects, kept), `?style=default` (the game as it has always been). `OBJECTS` is true when the style draws its own
objects; never in Node. Every hook in the game's own modules is one line behind `OBJECTS ?`, so the default
style runs the code it always ran.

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
| HUD, menus | colours, shadows and corner shapes only (`html[data-style='storybook']`): cream ink with a plum outline, plum washes, a paper loading screen, corners that are not quite round. No size, font or spacing changes: every screen fits as it did (checked at 844 x 390 and 874 x 292) | `index.html`, `main.js` |

### Left as it is (say so to the owner)
- **Trail signs' faces**: the brown and white hiking signs the owner asked for ("make the trail signs look like
  hiking trail signs. Brown and white"). Only the post is painted.
- **The Workshop's room** (bench, pegboard, tools): it has its own scene, drawn straight to the canvas without the
  grade. The board on the bench is the storybook board; the room is the old one.
- **Bridges and the lookout keep their construction** (planks, stringers, posts, rails): a deck cannot arch and a
  rail cannot move, they are collider geometry. They read as hand-drawn timber, not as the reference's arched bridge.
- **Animals and passers-by keep their own models**, plumper and painted: not rebuilt from nothing.
- **Great lake water, ruts, light shafts' fans at sunset, landmark lights, wires**: the default's, under the style's light.
- **Sound, voices**: untouched.
- The **ez-tree module and its photographs still download** (a static import in `world/trees.js`); nothing reads
  them in this style. Making that import lazy would save the download.

### Rules that must not break
- A style is a picture: never a collider, a height, a place or a number the tests read. Run the parity hash.
- New tree or prop shapes stay inside the frozen box; never measure `crownRadius`, `lowReach` or a prop's `size`
  from the new mesh.
- The shared timber material has no vertex colours (other modules hand it geometry without a `color` attribute,
  which would draw black); a module that wants them asks for `timberMaterial(true)`.
- `?style=default` must stay the game's picture and its code path: every hook behind `OBJECTS ?`.
- Sky and fog values stay well under 1 (linear).
- The tread must read at a glance at 844 x 390: check the phone shots after changing the ground's washes.
- The owner's character decisions hold in every style: the plates and their thigh, Pixie's hair, dark soles,
  guard colours, the goofy riders (the pose solver mirrors a doll like any skin).

### Cost
**Counted and timed on a CPU rasteriser (SwiftShader); there is no GPU here.** `tools/gpucost.cjs --time day
--views 120,496,1558` (forest, meadow, stream; High, 844 x 390 at ratio 1, two friends), `--extra style=default`
against `style=storybook`, the same build:

| High, day | default | storybook |
| --- | --- | --- |
| triangles, colour pass (forest / meadow / stream) | 1.318M / 0.786M / 0.713M | **0.249M / 0.429M / 0.408M** |
| triangles, shadow pass | 0.452M / 0.200M / 0.200M | **0.074M / 0.034M / 0.026M** |
| draw calls, colour pass | 174 / 150 / 156 | 184 / 159 / 161 |
| draw calls, shadow pass | 78 / 62 / 57 | 83 / 67 / 62 |
| post chain draws | 12 | 1 |
| fragments written (x screen) | 1.61 / 1.44 / 1.58 | **1.33 / 1.28 / 1.43** |
| of which leaves | 0.69 / 0.06 / 0.24 | 0.50 / 0.11 / 0.19 |
| of which grass and flower cards + plants | 0.17 / 0.60 / 0.27 | 0.11 / 0.31 / 0.12 |
| SwiftShader scene ms | 2181 / 637 / 537 | 325 / 214 / 242 |
| SwiftShader frame ms | 2243 / 877 / 784 | 337 / 205 / 224 |

(Measured with eleven strokes a tuft; a tuft is now eight, so the meadow's and stream's triangle counts are
lower than the table says by about a fifth of their grass. Not re-measured.)

Read it like this. Triangles fall to between a fifth and a half, the shadow pass to a sixth and less. Overdraw
falls 10 to 17%: opaque masses and strokes in place of alpha-cut cards (a discarded card fragment is shaded and
not counted, so the real saving on cards is larger than the count shows). Texture reads fall hardest: no ground
photographs (the default terrain reads up to 8, and 4 more for its environment light as a Standard material;
this one reads one noise texture three or four times as a Lambert material), no bark, leaf or prop photographs,
no normal maps anywhere. **Draw calls are 5 to 10 higher**, not lower: a doll is 13 meshes (one per limb
segment), a board 6, where a downloaded character was fewer, bigger meshes. That is the one number that went the
wrong way; a doll skinned on the GPU as one mesh would bring it under the default's. The milliseconds are a
CPU's and prove nothing about a phone.

Downloads the style never makes: ground photographs (14 MB folder), scanned props (4.5 MB), characters (8.4 MB),
the grass card, the Valley flower atlas, the timber planks.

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

### Not verified
No GPU and no phone here: frame rate, the look on a real screen, motion (whether the dabs, rims and the paper's
wobble crawl as you ride), touch, sound. The Low, Medium and Ultra presets were not shot in this style (it reads
the same preset numbers as the default). Friends' and strangers' voices are unaffected but were not listened to.
