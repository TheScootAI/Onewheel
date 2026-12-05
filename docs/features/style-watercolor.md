# Watercolour (art style 2, `?style=watercolor`)

The owner (2026-12-02): "I would like for you to make a branch and try a different art style ... another
branch with an art style that is like water colors(?).  Like this image.  ... Same game, same layout, just
different style." The image: a hand-painted storybook scene (a round stone pool with swirling blue-teal
water, spiky strokes of grass, rounded leafy bushes with painted edges, warm dappled gold light, soft
purple-blue shadows). Then (2026-12-03): "Ok, I just love all the art styles. On the first start page ... we
can add in the different art styles to select to load up."

Picked on the launch page (its tile), by `?style=watercolor`, or by the saved `tf-style`. **How a style is
chosen, saved and loaded, and the rules every style keeps, are in `art-styles-plan.md`** (the registry is
`src/styles.js`; the branch's own `pickStyle` / `STYLE_NAMES` were dropped in the merge). What is left in
`src/timeofday.js` is the knobs: `WATERCOLOR`, `STYLE` (= `WATERCOLOR` when `STYLE_NAME` is `watercolor`,
else null), `WASH` / `pickWash` (`?wash=`), `styled()`. Menu and HUD colours: `<style id="style-watercolor">`
in `index.html` (colours only, never a size).

## Merged into main (2026-12-03)

The first style merged (branch `wc-feel`, `7fc8d91`). Conflicts only in `src/timeofday.js` and
`tests/timeofday.test.mjs` (the headlight and the style both appended there: both kept). Everything else
merged by itself. Checked after the merge:

- **Original is unchanged**: `?style=default` against shots of the commit before the merge (day High,
  sunset High with the headlight, day Low, title, Workshop) and every compiled program's vertex and
  fragment source (hashed, `SHADER_NAME` lines left out) at z 700 day High (63 programs) and sunset High
  (64): identical sets.
- **The headlight** works in the watercolour: `styled()` keeps the sunset preset's `headlight`, and the
  spot light's diffuse goes through the same banded light as the sun (`owBandNL` is in the shared
  `RE_Direct` chunks).
- Looked at in the watercolour at 844 x 390 (SwiftShader, no console or shader errors in any): day High at
  z 120, 700 (Low), 1600; sunset High at z 120 and 1600 with the headlight (its pool shows, painted like the
  sun's light); 80 m before the first of each (`?start=<kind>:1`, 4 s ridden, so the feature itself is not
  always in frame): ruts, flow, ford, boulders, split, burn, skill, vista, lake, bridge, landmark, brush; at
  sunset lake, bridge, skill; look behind (`lookDbg.force`), the ambulance to Ride over, Times, pause, the
  Workshop. The launch page with Watercolour picked at 844 x 390, 390 x 664, 874 x 292 (no scrolling, every
  button inside); its tap and Let's Float! load the game with `__tf.style === 'watercolor'`, saved as
  `tf-style`. Title steps 1 to 4 at 844 x 390, 1 and 4 at 390 x 664, 1, 3 and 4 at 874 x 292: no scrolling,
  nothing outside the viewport (the style block changes colours only).
- Owner's call, not retuned: in a sunset forest (z 120) the tread is darker and more violet than in
  Original, and the headlight's pool reads as a pale patch with a firmer edge (the banded light).
- The tile's picture (`public/assets/styles/watercolor.webp`) re-shot from the merged branch with the
  recipe in `art-styles-plan.md`.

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
- `wobble`: the scene is read a little off its place by a BROAD noise on the paper (a hand's line: edges
  breathe), 5.2 cycles a screen height, at most 0.0034 screen heights (1.3 px at 390, 2 px on the phone's 585)
  times `?wash=` (the uniform `uWash`). The first version's was fine (34 cycles) and twice as far: every
  edge swam over the screen while riding and the owner felt sick; then there was none, and the owner asked
  for some back (below, "Calm in motion").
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
- **Only the one broad wobble moves the picture, and nothing on the paper is a threshold.** The scene is read
  at the pixel's own place plus the wobble times `uWash`; the paper otherwise only tints, faintly. **Never let
  anything fixed to the screen move the picture at a high frequency** (tens of cycles a screen height): that is
  the shimmer that made the owner sick. Anything new in the grade is run through `tools/swim.cjs` first, at
  `pan=3` as well as 12 (`tests/timeofday.test.mjs` holds the text, the wobble's caps and `?wash=`'s range).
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
- the wobble is gone (`WC_UV` only reads the paper; it came back broad and small, below, "In the painting");
- the wash steps no longer read the paper (`steps[2]` is where a step's soft edge starts);
- the grain is fainter (`grain` 0.04 / 0.025 to 0.03 / 0.01): it is fixed to the screen, so it only tints;
- the water's marbling is calmer (`water`: 16 bands at 0.7 to 10 at 0.55): the bands drift with the ripples.
  The meter's `time` number did not single the water out (lake, 1/30 s: 1.72 / 0.10 against the default's
  1.92 / 0.28); this one is by eye, on the owner's "too wavy".

What still does not move with the world: the paper's grain and cloudiness and the pale corners (a faint
tint, about 1.4 of 255 on flat colour), as the default's vignette does not. What moves with it, as in the
default: the banded light, the stepped leaf light, painted shadow edges, the world's mottle, smear and
pooling (they follow the picture's own edges). `shimmer`, `time` and `step` are at or under the default's.

#### In the painting: `?wash=`
The owner, next: "Ok, so I like our original and all the other ones except Journey and Ink and wash. Can you
adjust these values a little higher for watercolor? It needs to feel a bit more like you are in the painting.
Maybe try them around 6". So the wobble came back as ONE knob, aimed at a swim of about 6 (edges, day):

- `WATERCOLOR.wobble` = [5.2, 0.0034]: cycles per screen height (the paper's rg channels, period 4 in the
  256 px texture laid 1.3 times a screen height, with a fainter octave at 10.4), and the reach in screen
  heights at `?wash=1` (1.3 px at 390 px, 2 px at the phone's 585). The wash steps still do not follow the
  paper (tried: steps on the cloudiness at 0.8 add 0.7 on edges and 0.7 on FLAT colour, from a channel with a
  21 cycle octave: a screen-fixed threshold, the fine kind; dropped).
- `?wash=N` (`pickWash`, `WASH_RANGE` [0, 2]; none or nonsense is 1) multiplies the reach, through the uniform
  `uWash`: no recompile. `__tf.post.grade.material.uniforms.uWash.value = 1.5` changes it live (console;
  that route is not clamped, only the URL is).
  0 is the calm version exactly (the scene read at its own place), 1 the default.

Measured (`tools/swim.cjs`, High, 844 x 390, mean |difference| of 255 on edge / flat pixels; day z 120, 496,
1558, 2700; sunset z 120, 1558):

| watercolour | swim, day | swim, sunset | swim at pan 3 px, day (z 120, 1558) | shimmer, day | time, day | step, day |
| --- | --- | --- | --- | --- | --- | --- |
| default style (for reference) | 1.25 / 0.58 | 2.53 / 1.07 | | 10.16 / 2.35 | 2.33 / 0.55 | 28.81 / 18.21 |
| first version (fine wobble) | 11.07 / 3.32 | 9.96 / 2.77 | | 8.31 / 1.25 | 1.93 / 0.30 | 26.25 / 13.11 |
| `?wash=0` (the calm version) | 2.36 / 1.42 | 2.72 / 1.34 | 3.87 / 1.42 | 9.11 / 1.27 | 1.97 / 0.29 | 26.75 / 12.83 |
| **`?wash=1` (default)** | **6.05 / 1.77** | **5.83 / 1.54** | 4.19 / 1.41 | 8.53 / 1.20 | 2.04 / 0.30 | 26.42 / 12.68 |
| `?wash=0.5` | 3.98 / 1.55 | | | 8.48 / 1.20 | 1.61 / 0.23 | 26.34 / 12.70 |
| `?wash=1.5` | 7.92 / 2.00 | | | 8.54 / 1.20 | 2.10 / 0.31 | 26.39 / 12.69 |
| `?wash=2` (the most) | 9.51 / 2.22 | 8.90 / 1.87 | | 8.49 / 1.19 | 2.00 / 0.29 | 26.39 / 12.67 |

(The pan-3 floor is not 0 even with no wobble: the LOD dither and the grain do not line up at 3 px.)

**At a large shift it is as big as the first version's.** Swim at a 48 px lens shift (z 120, 1558, day):
`?wash=0` 2.29 / 1.55, `?wash=0.5` 7.82 / 2.01, `?wash=1` **12.07 / 2.64**. A fine wobble saturates (the
same at 12 and 48 px, table below), so the first version read about 11 at any shift: the shipped default is
6 on the 12 px meter but level with the first version over 48 px. The difference is how: broad and slow, not
fine and fast. If it feels wavy, `?wash=0.5` is the first thing to try.

**Broad, not fine.** Three wobbles tuned to the same swim at 12 px (z 120 and 1558, day; reach 0.0038 for
5.2 cycles here, trimmed to 0.0034 after, for 6 over all four day views), then read at a
3 px lens shift (about one frame of motion: the fast part) and at 48 px (the slow, broad bending):

| wobble | reach | swim, pan 3 | pan 12 | pan 48 |
| --- | --- | --- | --- | --- |
| none | | 3.89 / 1.41 | 2.14 / 1.35 | 2.28 / 1.55 |
| 2.6 cycles a screen height | 0.0099 (3.9 px) | 4.23 / 1.42 | 6.23 / 1.70 | 13.61 / 3.13 |
| **5.2 (chosen)** | 0.0038 (1.5 px) | 4.27 / 1.41 | 6.14 / 1.67 | 12.79 / 2.79 |
| 34 (the first version's kind) | 0.00105 (0.4 px) | 4.71 / 1.47 | 6.18 / 1.70 | 6.67 / 1.93 |

Over the no-wobble floor at pan 3 the fine one adds twice what a broad one does (0.82 against 0.38): it
jitters frame to frame. At any speed an edge crosses the broad one's 75 px waves about 6.5 times less often
than the fine one's 11 px waves (how often a second was not measured: the flow at the screen's edge is fast).
A broad one moves edges further but more slowly, like a picture seen through old glass, which is what "in the
painting" asks for. 2.6 cycles needs 4 to 6 px of reach on the phone for the
same number, enough to bend whole trunks: 5.2 is the middle. The x8 pictures of what does not move with the
world (`tools/swim.cjs out=`) show it: with the wobble, foliage, the rider's outline and the ground's dark
marks shimmer faintly where with `?wash=0` only the tread's edge and the sky through leaves did.

Safe range, by the numbers: 0 to 1.5. 2 is about 9.5, close to the first version's 11 but broad. Higher is
refused (clamped): never back to the first version. Feel in motion is NOT verified (below).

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
frames a lens shift apart on a CPU rasteriser at ratio 1, not what a moving picture does to a stomach. That
holds for `?wash=` too: 1 was chosen by the meter and by the reasoning that a broad, slow wobble is kinder than
a fine one; only the owner riding it can say (0 is always the calm version). The far tread seen down a vista's valley was not shot (the view
tried did not show the valley). With shafts and bloom gone, two rungs of the `adapt.js` ladder shed nothing
in this style (as on Low).

## Rules that must not break (moved from CLAUDE.md)

Original CLAUDE.md text, before the 2026-12-03 trim (`;the rest in the write-up` boilerplate dropped everywhere):

```
Must not break: every style line behind `STYLE ? … : ''` (Original's shader text byte for byte); the wobble stays broad and small (the test); the pick is `styles.js` only.
```

Original CLAUDE.md text, before the Learn to ride trim (2026-12-03):

```
(the owner: "another branch with an art style that is like water colors(?).  Like this image.  ... Same game, same layout, just different style."; then "water color is too trippy, it makes me sick ... I like water color, is just is too wavy"; then "It needs to feel a bit more like you are in the painting. Maybe try them around 6") The second launch tile, `?style=watercolor`: banded light, washes, a paper grade. Knobs `WATERCOLOR` / `STYLE` / `?wash=` in `timeofday.js`, the GLSL in `env.js`, `post.js`, `trees.js`, `terrain.js`, `water.js`; menu colours `<style id="style-watercolor">`; `tests/timeofday.test.mjs`, `tools/swim.cjs`.
```

## As CLAUDE.md had it before the docs review (2026-12-05, verbatim)

Lines shortened, regrouped or corrected in CLAUDE.md on 2026-12-05 (every owner quote stays there), as they stood.

From "Watercolour (art style)":

```text
(the owner: "another branch with an art style that is like water colors(?).  Like this image.  ... Same game, same layout, just different style."; then "water color is too trippy, it makes me sick ... I like water color, is just is too wavy"; then "It needs to feel a bit more like you are in the painting. Maybe try them around 6") The second launch tile, `?style=watercolor`; knobs in `timeofday.js`; `tests/timeofday.test.mjs`.
Details: `docs/features/style-watercolor.md`.
```
