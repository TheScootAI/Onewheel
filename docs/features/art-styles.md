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
- Checked: `?style=default` against shots taken before the branch (five views): mean difference 1.1 to 5.5
  of 255, the same as two shots of one build (4.2 to 6.3: the wind and the clouds move).

## Watercolour

The same world, drawn with other light, flat washes on the ground, and a paper grade. Works on Low, Medium,
High and Ultra, by day and at sunset. All knobs are in `WATERCOLOR` in `src/timeofday.js`.

### What it does, and where

**Light** (`env.js`, the global chunk patches in `installShaderPatches`; one edit covers every built-in material):
- `bands`, `bandEdge`: the direct light on solid things (trunks, rocks, riders, boards, timber) settles into
  three flat values with soft edges. The Lambert and Standard light chunks call `owBandNL`. The **terrain**
  keeps plain Lambert (`owWash = 0`): level ground under the day's 35 degree sun sits on a step, and a
  hillside would band.
- `leafSteps`: foliage has its own light (`LEAF_LIGHT_GLSL` in `trees.js`, the one copy for crowns, impostors
  and ground cover, so near and far trees still agree); its front light is stepped there.
- `shadowEdge`, `dapple`: a cast shadow is a painted shape, not a gradient (the shadow term is steepened
  after the shadow map is read: no extra reads), low on the ramp, so half-shade counts as sun and dappled
  forest light stays light. The canopy dapple beyond the shadow map likewise, by day (a sunset keeps its own).
- `time.day` / `time.sunset`: the palette, merged over the time of day's preset (`styled()`): a warmer sun,
  a violet-blue hemisphere (so shade is purple-blue), a pale horizon that far things fade into, blue-violet
  far ranges, less glint on water (the default's white glare on the stream is gone), a quieter sun disc,
  more exposure. `TIME_PRESETS` itself is never touched.

**Washes** (cheaper than the default, not dearer):
- `groundMip`, `groundNormal`: the terrain reads its four ground photos three times coarser (the gradients
  it already hands to `textureGrad`, scaled), and its normal maps **not at all** (up to four texture reads
  fewer per ground pixel). Parallax is off (up to four more within 16 m on Medium and above).
- `mottle`: pigment granulation fixed in the **world** (it does not crawl as the camera moves): a noise of
  the world position in the fog chunk for bark, props, riders, timber and water; on the terrain from the
  noise texture it already reads; none on foliage (`OW_NO_MOTTLE`, a define: a branch would still be worked out).
- `water`: marbled washes of blue and teal from the ripple noise already read (`water.js`), the mirror capped.
- `skyRise`, `cloud`: the sky turns blue sooner above the horizon, with less cloud over it.

**The grade** (`post.js`; no pass and no buffer added, and eleven removed):
- `rays: false`, `bloom: false`: no light shafts and no bloom (paper does not glow). A sunset's sun fans stay.
- No wobble. The scene was once read a little off its place by a slow noise fixed to the paper (a hand's
  line): every edge then swam over the screen while riding, and the owner felt sick (below, "Calm in motion").
- `pool`, `smear`: four more scene reads on the diagonals. Colour is dragged along the calmer diagonal
  (along an edge, never across it), and pigment pools dark where colour changes. Their reach is a share of
  the screen's height but at most 2.5 buffer pixels (`POOL_PX`: on an iPad's 1230 px it would be 4 px out),
  and both fade out where the speed edge blur is (`owCalm`: the four reads are not blurred).
- `steps`: after tone mapping, values settle into a few washes, by the pixel's own value alone (the edges
  once wandered with the paper's cloudiness, so they slid over the picture as the camera moved); half of
  each step is a soft ramp, so a sky does not band into contour lines.
- `shadowTint`, `shade`, `lift`, `lightTint`, `saturation`: purple-blue shade, warm lights, no black.
- `grain`, `paper`, `edge`, `vignette`: paper tooth, the paper's own colour, bare paper toward the corners
  in place of most of the dark vignette.
- The paper is one 256 px tiling texture (`makeNoiseTexture(256, spec)`), read twice. It is fixed to the
  screen and sized in screen heights, never pixels: the phone draws at ratio 1.5 and `adapt.js` changes the
  ratio as it goes.

### Tried and dropped
- **Colour maps read down their mip chain** (bark, leaves, props, the impostor atlas: "washes for photographs").
  As `texture2D(map, uv, bias)` the whole scene pass was 25 to 50% slower on SwiftShader, even at a bias of 0
  (forest, High: 2040 to 2420 ms against 1640), and leaf cut-outs were fuller (leaf fragments 0.69 to 0.81 a
  pixel). As `textureGrad` with scaled gradients it was three times slower (6460 ms). Without it the picture
  is nearly the same (the grade's smear and the stepped light carry the look) and the scene pass costs what
  the default's does, so it is gone. A real GPU probably reads a biased sample for nothing; that could not
  be measured here.
- **A Kuwahara filter** and a depth-based outline: dozens of full-size reads, or an MSAA depth resolve by day.
- **A brighter-than-white horizon** as bare paper: ACES bleached every hue out of the sky (everything pale
  came out the same cream). Sky and fog stay well under 1.
- **Pigment noise on foliage**: the largest share of the overdraw; its instance tints vary it already.

### Rules that must not break
- A style is a picture: never a collider, a height, a place or a number the tests read.
- `?style=default` must stay the game's picture: keep every style line behind `STYLE ?`.
- Leaf light changes go through `LEAF_LIGHT_GLSL` (crowns, impostors and ground cover share it).
- The tread must read at a glance at 844 x 390: check the phone shots after changing `steps`, `lift` or the palette.
- Sky and fog values stay well under 1 (linear).
- The paper is fixed to the screen and the mottle to the world; do not put either on the other.
- **Nothing in the grade moves the picture, and nothing on the paper is a threshold.** The scene is read at
  the pixel's own place; the paper may only tint, faintly. Anything new in the grade is run through
  `tools/swim.cjs` first: its `swim` number must stay near the default style's (`tests/timeofday.test.mjs` holds the text).
- No `texture2D` bias and no new `textureGrad` in a material without measuring it (above).

### Calm in motion
The owner (2026-12-02): "water color is too trippy, it makes me sick and I don't really like ink and wash. I
like water color, is just is too wavy." The look stays; what moved by itself went.

`tools/swim.cjs` (needs the dev server) counts it. From the chase camera, speed blur off, it shifts the
**lens** 12 px sideways (`camera.setViewOffset`): the scene moves by exactly 12 px with no parallax, the
second frame is shifted back and compared. What is left is fixed to the screen and not to the picture
(`swim`). It also prints `shimmer` (half a pixel of shift: thresholds on a buffer with no antialiasing),
`time` (the same camera 1/30 s later) and `step` (0.3 m forward, parallax and all), to read against the
default style's. Mean |difference| of 255 on edge pixels / on flat pixels, High, 844 x 390, SwiftShader:

| | swim, day (z 120, 496, 1558, 2700) | swim, sunset (z 120, 1558) | shimmer, day | time, day | step, day |
| --- | --- | --- | --- | --- | --- |
| default style | 1.25 / 0.58 | 2.53 / 1.07 | 10.16 / 2.35 | 2.33 / 0.55 | 28.81 / 18.21 |
| watercolour before | **11.07 / 3.32** | **9.96 / 2.77** | 8.31 / 1.25 | 1.93 / 0.30 | 26.25 / 13.11 |
| watercolour now | **2.37 / 1.43** | **2.70 / 1.34** | 9.12 / 1.27 | 2.18 / 0.32 | 26.77 / 12.84 |

One knob at a time (z 120 and 1558, day; before 10.35 / 3.09):

| change | swim |
| --- | --- |
| no wobble | 3.07 / 2.35 |
| no wash steps | 10.19 / 2.61 |
| no grain | 10.16 / 2.42 |
| no corner fade, no vignette | 10.36 / 3.10 |
| no smear, no pooling | 12.04 / 3.29 (they follow the picture; without them edges are sharper) |
| no wobble, no steps | 2.51 / 1.76 |
| those and no grain, corners, vignette | 1.16 / 0.19 (what the scene itself leaves: the LOD dither) |
| **as shipped**: no wobble, steps by the pixel's value, grain 0.03 / 0.01 | 2.15 / 1.35 |

So the wobble was nearly all of it, the paper-following wash steps the rest. What was done:
- the wobble is gone (`WC_UV` only reads the paper; `WATERCOLOR.wobble` no longer exists);
- the wash steps no longer read the paper (`steps[2]` is where a step's soft edge starts);
- the grain is fainter (`grain` 0.04 / 0.025 to 0.03 / 0.01): it is fixed to the screen, so it only tints;
- the water's marbling is calmer (`water`: 16 bands at 0.7 to 10 at 0.55): the bands drift with the ripples.
  The meter's `time` number did not single the water out (lake, 1/30 s: 1.72 / 0.10 against the default's
  1.92 / 0.28); this one is by eye, on the owner's "too wavy".

What still does not move with the world: the paper's grain and cloudiness and the pale corners (a faint
tint, about 1.4 of 255 on flat colour), as the default's vignette does not. What moves with it, as in the
default: the banded light, the stepped leaf light, painted shadow edges, the world's mottle, smear and
pooling (they follow the picture's own edges). `shimmer`, `time` and `step` are at or under the default's.

### Cost
The rule set for it: no more GPU than the default High. **This is counted and timed on a CPU rasteriser, not
measured on a GPU** (there is none here).

Texture reads per pixel, High, against the default:

| | default | watercolour |
| --- | --- | --- |
| grade pass (full size) | 1 scene (+1 shafts, +1 bloom) | 1 scene + 4 scene (pool, smear) + 2 paper (256 px, tiling) |
| light shafts (half size each way, only facing the sun) | 28 reads a pixel there (7 a screen pixel) | none: no pass, no buffer |
| bloom (quarter size and down) | bright pass 4 reads, 8 blur draws, 1 composite: 10 buffers | none |
| terrain (35 to 55% of the screen) | up to 4 colour + 4 normal, and the colour again within 16 m (parallax) | up to 4 colour, coarser mips |
| noise arithmetic | none | one 4-hash value noise per fragment of bark, props, riders, timber, water (not terrain, not foliage) |

Low has no shafts, bloom or parallax to give up: there the grade gains its six reads and the terrain loses
its normal reads.

`tools/gpucost.cjs --views 120,496,1558` (forest, meadow, stream; 844 x 390 at ratio 1), `--extra
style=default` then `style=watercolor`, back to back at the final code:

| High | default | watercolour |
| --- | --- | --- |
| post chain draws a frame | 12 | 1 |
| post buffers besides the scene | 11 (shafts 422 x 195, ten bloom levels) | 0 |
| colour-pass draw calls, day | 174 / 149 / 156 | 179 / 154 / 156 |
| fragments written (x screen), day | 1.61 / 1.43 / 1.58 | 1.62 / 1.43 / 1.58 |
| SwiftShader scene ms, day | 1935 / 638 / 511 | 1626 / 488 / 392 |
| SwiftShader frame ms, day | 2030 / 832 / 802 | 1927 / 690 / 523 |
| SwiftShader scene ms, sunset | 1708 / 913 / 838 | 1925 / 821 / 689 |
| SwiftShader frame ms, sunset | 2066 / 1222 / 1240 | 1777 / 1044 / 663 |

| Low, day (forest / meadow) | default | watercolour |
| --- | --- | --- |
| fragments written (x screen) | 1.65 / 1.19 | 1.70 / 1.19 |
| SwiftShader scene ms | 810 / 476 | 676 / 340 |
| SwiftShader frame ms | 805 / 454 | 784 / 305 |

Read it like this: the shadow pass is untouched; draw calls and triangles differ by a few (the style changes
no geometry; what had streamed in differs between runs); overdraw is the same; the post chain goes from 12
draws and 11 buffers to 1 draw and none. The frame is 5 to 47% quicker on this rasteriser in every view; the
scene pass alone is slower in one (forest at sunset, +13%) and quicker in the rest. The milliseconds are a
CPU's, a median of three, on a machine other jobs were using (the same default view read 1526 to 1935 across
runs): they say the style is not dearer here and prove nothing about a phone. A great lake and the mountain
lookout were measured only on an earlier version of the style (which still had the map blur).

Pop-in (`tools/popmeter.cjs`, px changed per metre ridden): no worse than the default in any of the three
runs made. Day, High, z 180, 39 m: 519 (one LOD event of 8,538 px) against 32. Sunset, High, z 690, 4 s: 135
against 36. Sunset, Low, z 690, 4 s: 5219 against 2900 (Low's sunset is the default's known worst). The runs
are short, and the day one was made before the map blur was dropped. From above, 45 m ahead, the hand-over
from real shadows to the dapple shows no ring by day or at sunset, on High or Low
(`handover_*_watercolor.png`).

### What it looks like, and what falls short
Shots (SwiftShader, ratio 1; phone 844 x 390 and wide 1600 x 740, day and sunset, each as `_watercolor` and
`_default`): start, meadow, forest, stream, lake, lookout, vista, flow, title, Workshop; also the great
lake's water, Low, Medium and Ultra, the speed blur on, the shadow hand-over from above, and an iPad's size.

- **Reads as painted**: meadows, the lookout, the stream and lake (marbled water), boulders, an aspen wood
  from above, and every sunset view.
- **The tread reads at a glance** in every phone shot by day; it stays the palest ribbon. In the shade at the
  start it reads by its sunlit patches, a little less plainly than in the default.
- **Falls short of the reference**:
  - Shapes are still the game's: photo-scanned props and ez-tree leaf cards under a painted light. The
    reference's bold, simplified, hand-drawn shapes (rounded bushes with a painted edge, drawn stonework,
    grass as a few strokes) would need new textures or models, not a shader.
  - A sunset loses the default's glow round the sun (no shafts, no bloom): calmer and more violet, less dramatic.
  - Distant tree lines keep a stipple (the LOD cross-fade dither and small sky holes in crowns, which the
    pooling outlines); most visible in the wide shots.
  - The **Workshop** is drawn straight to the canvas without the grade: it gets the banded light and nothing
    else, so it looks nearly as before.
  - The small HUD text top left (battery, TOP / BEST) is a little fainter over the pale horizon wash than
    over the default sky, which is already low contrast there.
  - The rider is the darkest thing on screen by day (dark clothes, flat shade): readable against the pale
    tread, less so against dark forest shade.
  - Close to the camera at the wide size, the ground still shows the pebbles of the photographs.

### Not verified
No GPU and no phone here: frame rate, the look on a real screen (colour, how the grain reads
at ratio 1.5 on a 6 inch screen), and the feel in motion are unverified: `tools/swim.cjs` measures still
frames a lens shift apart on a CPU rasteriser at ratio 1, not what a moving picture does to a stomach. The far tread seen down a vista's valley was not shot (the view
tried did not show the valley). With shafts and bloom gone, two rungs of the `adapt.js` ladder shed nothing
in this style (as on Low).
