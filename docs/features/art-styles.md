# Art styles (experiment branches)

The owner (2026-12-02): "I would like for you to make a branch and try a different art style ... another
branch with an art style that is like water colors(?).  Like this image.  ... Same game, same layout, just
different style." The image: a hand-painted storybook scene (a round stone pool with swirling blue-teal
water, spiky strokes of grass, rounded leafy bushes with painted edges, warm dappled gold light, soft
purple-blue shadows).

Each style lives on its own branch and is that branch's default. This file has one section per style
(a sibling branch has a cartoon style; the two files are merged by hand).

## The switch (shared by every style)

- `src/timeofday.js`: `pickStyle(params)`, `STYLE_NAME`, `STYLE` (the style's knobs, or `null`), `styled()`.
  `tests/timeofday.test.mjs` pins it.
- `?style=default` is the look the game has always had, on the same build, to compare. `?style=watercolor`
  asks for the painted one; no parameter gives the branch's own style. It is **URL only** (never stored):
  an experiment must not leak into a save.
- It is decided once when the module loads and **built into shader text at boot**, exactly like the time of
  day: every line of style GLSL is left out of the default style's text (`STYLE ? ... : ''`), so the
  default pays nothing. A change needs a reload.
- In Node there is no `location`: the style is always `default`, `STYLE` is `null`, `TIME` is the preset
  object itself. The headless tests and the autopilot see the game as it has always been.
- It changes pictures only: nothing in `land.js`, `physics.js`, the pickers, the audio or the UI reads it.

## Watercolour

The same world, drawn with other light, washes in place of photographs, and a paper grade. Works on Low,
Medium, High and Ultra, by day and at sunset. All knobs are in `WATERCOLOR` in `src/timeofday.js`.

### What it does, and where

**Light** (`env.js`, the global chunk patches in `installShaderPatches`; one edit covers every built-in material):
- `bands`, `bandEdge`: the direct light on solid things (trunks, rocks, riders, boards, timber) settles into
  three flat values with soft edges. The Lambert and Standard light chunks call `owBandNL`. The **terrain**
  keeps plain Lambert (`owWash = 0`): level ground under the day's 35 degree sun sits on a step, and a
  hillside would band.
- `leafSteps`: foliage has its own light (`LEAF_LIGHT_GLSL` in `trees.js`, the one copy for crowns, impostors
  and ground cover, so near and far trees still agree); its front light is stepped there.
- `shadowEdge`: a cast shadow is a painted shape, not a gradient (the shadow term is steepened after the
  shadow map is read; no extra reads), and the canopy dapple beyond the shadow map likewise.
- `time.day` / `time.sunset`: the palette, merged over the time of day's preset (`styled()`): a warmer sun,
  a violet-blue hemisphere (so shade is purple-blue), a pale horizon that far things fade into, blue-violet
  far ranges, less glint on water, a quieter sun disc. `TIME_PRESETS` itself is never touched.

**Washes instead of photographs** (cheaper than the default, not dearer):
- `mip`, `leafMip`: every colour map is read down its mip chain (`map_fragment` takes `OW_MIP`; a material
  may define its own). Leaf cards and the impostor atlas more, so crowns are clumps and the holes in them
  close. Grass and flower cards not at all (`OW_MIP 0.0`): blades stay spiky strokes.
- `groundMip`, `groundNormal`: the terrain reads its four ground photos three times coarser, and its normal
  maps **not at all** (up to four texture reads fewer per ground pixel). Parallax is off (up to four more
  within 16 m on Medium and above).
- `mottle`: pigment granulation fixed in the **world** (it does not crawl as the camera moves): a noise of
  the world position in the fog chunk; on the terrain from the noise texture it already reads.
- `water`: marbled washes of blue and teal from the ripple noise already read (`water.js`), the mirror capped.
- `skyRise`, `cloud`: the sky turns blue sooner above the horizon, with less cloud over it.

**The grade** (`post.js`; no pass and no buffer added, and two removed):
- `rays: false`, `bloom: false`: no light shafts and no bloom (paper does not glow). A sunset's sun fans stay.
- `wobble`: the scene is read a little off its place by a slow noise fixed to the paper (a hand's line). No extra scene read.
- `pool`, `smear`: four more scene reads on the diagonals. Colour is dragged along the calmer diagonal
  (along an edge, never across it), and pigment pools dark where colour changes.
- `steps`: after tone mapping, values settle into a few washes whose edges wander with the paper.
- `shadowTint`, `shade`, `lift`, `lightTint`, `saturation`: purple-blue shade, warm lights, no black.
- `grain`, `paper`, `edge`, `vignette`: paper tooth, the paper's own colour, bare paper toward the corners
  in place of most of the dark vignette.
- The paper is one 256 px tiling texture (`makeNoiseTexture(256, spec)`), read twice. Everything is sized in
  screen heights, never pixels: the phone draws at ratio 1.5 and `adapt.js` changes the ratio as it goes.

### Rules that must not break
- A style is a picture: never a collider, a height, a place or a number the tests read.
- `?style=default` must stay the game's picture: keep every style line behind `STYLE ?`.
- Leaf light changes go through `LEAF_LIGHT_GLSL` (crowns, impostors and ground cover share it).
- The tread must read at a glance at 844 x 390: check the phone shots after changing `steps`, `lift` or the palette.
- Sky and fog values stay well under 1 (linear): brighter, ACES bleaches every hue to cream.
- The paper is fixed to the screen and the mottle to the world; do not put either on the other.

### Cost
The rule set for it: no more GPU than the default High. It was built to be cheaper per pixel, but **this is
counted, not measured on a GPU** (there is none here).

Texture reads per pixel, High, against the default:

| | default | watercolour |
| --- | --- | --- |
| grade pass (full size) | 1 scene (+1 shafts, +1 bloom) | 1 scene + 4 scene (pool, smear) + 2 paper (256 px, tiling) |
| light shafts (half size each way, only facing the sun) | 28 reads a pixel there (7 a screen pixel) | none: no pass, no buffer |
| bloom (quarter size and down) | bright pass 4 reads, 8 blur draws, 1 composite: 10 buffers | none |
| terrain (35 to 55% of the screen) | up to 4 colour + 4 normal, and the colour again within 16 m (parallax) | up to 4 colour, coarser mips |
| every other colour map | full mip | 1.2 to 2 mips down (smaller footprint in the texture cache) |
| noise arithmetic | none | one 4-hash value noise per fragment of bark, props, riders, timber, water (not terrain, not foliage) |

`tools/gpucost.cjs --q high --time both --views 120,496,1040,1558,3560` (forest, meadow, mountain lookout /
vista, stream, great lake; 844 x 390 at ratio 1; `--extra style=default` against `style=watercolor`):

| | default | watercolour |
| --- | --- | --- |
| post chain draws a frame | 12 (11 away from the sun) | 1 |
| post buffers besides the scene | 11 (shafts 422 x 195, ten bloom levels) | 0 |
| colour-pass draw calls (forest / meadow / lookout / stream / lake, day) | 174 / 149 / 153 / 156 / 173 | 177 / 154 / 158 / 156 / 174 |
| triangles, colour pass (M) | 1.318 / 0.788 / 0.753 / 0.713 / 0.901 | 1.322 / 0.810 / 0.792 / 0.713 / 0.923 |
| fragments written (x screen) | 1.61 / 1.43 / 1.46 / 1.58 / 1.69 | 1.70 / 1.42 / 1.43 / 1.59 / 1.73 |
| SwiftShader frame ms, day | 3151 / 706 / 656 / 750 / 1325 | 2699 / 766 / 654 / 638 / 1367 |
| SwiftShader frame ms, sunset | 1901 / 1099 / 613 / 1079 / 1563 | 2358 / 1559 / 569 / 994 / 1604 |

Read it like this: the shadow pass is the same; draw calls and triangles differ only by what the streaming had
loaded (the style changes no geometry); **overdraw in forest is up about 5%** (a leaf's cut-out read from a
coarser mip is a little fuller); the post chain goes from 12 draws and 11 buffers to 1 draw and none. The
milliseconds are a CPU rasteriser's, taken while another job used the machine (the default's own forest view
reads 3151 by day and 1901 at sunset): they show no clear difference either way and prove nothing about a
phone. They were taken before the pigment noise was taken off foliage (the largest share of the overdraw).

`tools/popmeter.cjs q=high time=day z=180 seconds=6` (39 m ridden): default 519 px/m (one LOD event of 8,538 px),
watercolour 32 px/m: no worse. Sunset and Low were not run.

### What it looks like, and what falls short
Shots (SwiftShader, ratio 1; phone 844 x 390 and wide 1600 x 740, day and sunset, each as `_watercolor` and
`_default`): start, meadow, forest, stream, lake, lookout, vista, flow, title, Workshop; also the great
lake's water, and Low, Medium and Ultra.

- **Reads as painted**: meadows, the lookout, the stream and lake (marbled water), boulders, and every sunset
  view (the sunset is the strongest: violet shade, gold light, a wash of a sky).
- **The tread reads at a glance** in every phone shot by day; it stays the palest ribbon. In deep shade at a
  sunset (the start) it is as hard to see as in the default style there.
- **Falls short of the reference**:
  - Shapes are still the game's: photo-scanned props and ez-tree leaf cards, softened. The reference's bold,
    simplified, hand-drawn shapes (rounded bushes with a painted edge, drawn stonework) would need new
    textures or models, not a shader.
  - Distant tree lines keep a stipple (the LOD cross-fade dither and small sky holes in crowns, which the
    pooling outlines); most visible in the wide shots.
  - The **Workshop** is drawn straight to the canvas without the grade: it gets the banded light and the
    washes but no paper, so it looks nearly as before.
  - The small HUD text top left (battery, TOP / BEST) is a little fainter over the pale horizon wash than
    over the default sky, which is already low contrast there.
  - The rider is the darkest thing on screen by day (dark clothes, flat shade): readable against the pale
    tread, less so against dark forest shade.
  - Close to the camera at the wide size, the ground still shows the pebbles of the photographs.

### Not verified
No GPU and no phone here: frame rate, the look on a real screen (colour, how the grain and the wobble read
at ratio 1.5 on a 6 inch screen), and motion (whether wash edges crawl as you ride) are unverified. The
shots are SwiftShader stills at ratio 1.
