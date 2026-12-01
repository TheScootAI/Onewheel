# Valley meadow cards (prototype, 2026-12-01)

The owner showed the Valley plant catalog (https://valley.kogus.dev/catalog/: 28 British meadow
species, two generated individuals each, made with the generator "Kusabana") and said "sure" to baking
them into cheap cards so the meadows get more varied, realistic flowers and grasses at the same or
lower GPU cost.

**Status: a prototype on a branch, not shipped.** It is held for two reasons: the licence (below) and
the look (not clearly better; see "Verdict").

## Licence: no grant found

- No licence, copyright or credit text on the catalog page, the home page or in the site's script
  bundle; `/license`, `/LICENSE`, `/LICENSE.txt`, `/LICENSE.md`, `/credits/`, `/about/`, `/humans.txt`
  all 404. The catalog's only outside links (29) are botanical references (infoflora.ch per species,
  gobotany.nativeplanttrust.org for knapweed, brc.ac.uk for the Ellenberg values): no GitHub or other
  repository link. No `@license`, `Copyright` or `SPDX` comment in the script bundle. The apex domain
  `kogus.dev` could not be checked (this container's proxy refuses it).
- The GLBs' `asset` block is only `{ version: '2.0', generator: 'kusabana' }`: no `copyright`, no extras.
- `robots.txt` is Cloudflare's content-signals preamble with no signal set (neither grants nor restricts).
- The only hint is the catalog's note (Japanese): "草花は各参照種の形態をもとに、Kusabanaで種ごとに2個体を
  生成しています。全草像と花・穂の拡大像は、配布する立体から描画したものです。" = "Each species' two
  individuals were generated with Kusabana from the reference species' morphology. The whole-plant and
  close-up images are rendered from the 3D models we distribute." Saying the models are "distributed"
  (配布する) is **not a licence**.
- So: all rights reserved by default. The baked atlas is a derivative of those models. It must not be
  published (artifact or Pages) until the author grants a licence. The raw GLBs were never committed.

## Method

`tools/bake_valley_cards.mjs <dir of <name>-1.glb> public/assets [--tiles DIR]` (download with
`curl https://valley.kogus.dev/flora/<name>-1.glb`, into a scratch folder, never the repo):

- Headless Chromium + three.js from `node_modules` (a tiny local server, GLTFLoader). Only the full
  mesh is drawn (MSFT_lod's "LOD 1" is not in the scene). The material is replaced by a Lambert on the
  "Pigment" texture under mostly ambient light: albedo with soft form shading, since the card is lit
  again in the game.
- A tile is a **clump** of 2 to 7 copies of the plant (turned, on a flattened sunflower spiral,
  shrinking a little outward): one true-to-life stem vanished at chase distance.
- Orthographic side view, 4x supersampled, downsampled into a 256 x 128 tile (most clumps are wider
  than tall), plant fitted by its bounds with 3 clear texels round it.
- Alpha boosted 2.2x (thin stems survive the cut-out and the mips), colour bled 6 texels into the clear
  area (no dark fringes from filtering).
- **Flower heads grown** (`growHeads`): any texel that is not leaf green and is saturated or white
  becomes a disc of 2.2 texels. True to life a head is 1 to 3 cm, 2 or 3 texels, less than a pixel at
  10 m: without this the meadow read as plain green (the second round of screenshots).
- Output: `public/assets/valley_cards.webp` (1024 x 1024, 4 x 8 tiles, 28 used, **about 110 KB**;
  the grass card is 61 KB) and `valley_cards.json` (per tile: name, kind flower | grass, the plant's
  uv rect, its size in metres). All 28 species, individual 1.

## In the game

- `src/world/meadowcards.js` (no three.js; `tests/meadowcards.test.mjs`): the switch
  (`VALLEY_CARDS`, `?cards=old`), the manifest check, and the pick: a cell has three drift species
  (from its own seeded stream, `hash2i(cx, cz, 6161)`), 70% of its plants are one of them; a meadow
  or great lake place is 85% flowers, other open ground 40%.
- `groundcover.js`: the **existing flower layer** (same `InstancedMesh`, 2-plane cross card, same
  material and shader patches: shrink, wind, push, foliage light, one shadow tap, ranking) gets a
  per-instance `aTile` and a `uTiles[32]` uniform; the vertex shader maps the card's uv into the tile's
  rect. Before the atlas arrives every card is tile 0 = (0, 0, 1, 1), the procedural daisy texture, so
  nothing changes. **No new draw call, no new layer, no recompile on the swap** (the map changes on the
  same material). The card's size is the plant's baked size x `CARD_SCALE` 1.25 x 0.75 to 1.25.
- Placement: the same spots and the same draws from the cell's `rng` (yaw, the old scale and
  brightness are still drawn and ignored), so every rock, log and collider after the flowers stays where
  it was; only species and size come from the new stream. Instance counts are identical. Checked in the
  page: 650 cells round z 0 to 600 generated with and without the cards have the same `solids` and the
  same instances in every other layer.
- A clump is up to 2.7 m wide; a card is shrunk (uniformly) so it never reaches more than 0.1 m over
  the tread's edge, the most the old daisies did. Before that, 113 of 13,613 cards round z 0 to 600 hung
  over it, by up to 1.3 m; after it, none.
- `?cards=old` against the frozen before build: the close-up differs by 0.03 mean (0.06% of pixels),
  the chase view at z 540 by 1.5 (2.4%), within the run-to-run noise of `tools/imgdiff.mjs`.
- Loading: after the props, never waited for (not in the blocking set); `?frames` waits for it
  (`cardsDone` in `main.js`).

## Numbers (High, 844 x 390, `tools/gpucost.cjs --views 496,3700 --time both`)

| | before | after |
| --- | --- | --- |
| draw calls, colour pass | 152 / 163 / 157 / 168 | 153 / 163 / 156 / 168 (noise) |
| triangles, frame | 1.28M / 1.39M / 1.56M / 1.73M | same within 0.2% |
| flower instances | 1737 / 393 / 1702 / 393 | 1700 / 393 / 1737 / 393 (same) |
| card fragments written | 178k / 103k / 178k / 101k | 179k / 104k / 179k / 102k (+0.5 to 1.5%) |
| texture reads per card fragment | 1 photo + 1 shadow + 2 env | the same |

**The cost that is not in those numbers:** gpucost counts fragments that pass the alpha test. The new
cards are bigger quads with more clear space: mean quad area 1.0 m2 in a meadow (1.3 elsewhere)
against 0.26 m2 for the daisy card, about 4x. Every texel of a quad is shaded, kept or discarded, so the
flower layer's shaded area grows about 4x; with the grass cards (about 12k instances x 3 planes) that is
roughly **+17% of all card fragments shaded** in a meadow (an estimate from quad areas, not measured).
`CARD_SCALE` 1.0 would be about +10%, 0.6 about the same as before, but then the plants do not read.

Culling (`tools/cullcheck.cjs high 540`): missingOnScreen 0 before and after; the flower layer is
under half full in both (only grass3d is listed, 0.89 to 0.96, unchanged).

Atlas memory: 1024 x 1024 RGBA with mips, about 5.6 MB of GPU memory, against 0.35 MB for the 256 px
canvas it replaces. Added download: about 110 KB plus 4.5 KB of JSON.

Frame rate on the phone: not measurable here (no GPU).

## Verdict (from the before / after shots)

Shots: the meadow at z 496 and 540 by day, the great lake at 3700 and the meadow at 6820 at sunset,
two close-ups, Low at 540. The trail reads as before in all of them.

- Mid distance: more variety (pinks, purples, blues, yellows in small drifts) and a more natural
  mix; at the sunset meadow it looks more like a real meadow.
- Low close-ups among the plants (the side view at z 530, the right side at z 496): nicer, more
  natural, with yellow, purple and cream heads in drifts.
- From the chase camera, close to the trail: **less flower** than the old cards. The old daisy card is stylised (nine big
  white blossoms) and reads strongly; real plants are mostly stem and leaf, and among the 0.3 to 0.7 m
  grass cards they are half hidden. The near daisies' bright drifts are gone.
- At about the old cards' quad area (the first two rounds, `CARD_SCALE` 0.8 to 1.0, no grown heads)
  it was clearly worse: the meadows read as plain grass.
- Overall: a sidegrade, not clearly better, at a higher fill cost (estimated, not measured). Recommendation: do not ship as is.
  If the licence is cleared, worth trying: keep the old daisies as a third of the flower cards, more
  instances of the low colourful species (clovers, birdsfoot, selfheal) near the tread, and a short
  card scale for the tall grasses (their quads are the biggest and add the least colour).

## How to remove

`VALLEY_CARDS = false` in `src/world/meadowcards.js` (or `?cards=old` for one page): nothing is
downloaded and the flower cards are exactly the old daisies. **That does not stop distribution**: the
two files are still in `public/assets/`, so they go into `dist/`, the service worker's list and any
artifact publish. Deleting `valley_cards.webp` and `.json` alone is a clean removal (the loader warns
and keeps the daisies; `tests/meadowcards.test.mjs` skips). To remove it entirely: delete
`public/assets/valley_cards.webp` / `.json`, `src/world/meadowcards.js`,
`tests/meadowcards.test.mjs`, `tools/bake_valley_cards.mjs`, the `cardsDone` lines in `main.js`,
the `tiles` option of `cardMaterial` / `Layer` and `addMeadowCards` in `groundcover.js`, the README
lines and the Layout entries.
