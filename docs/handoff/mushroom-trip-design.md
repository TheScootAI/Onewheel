# Mushroom trip: design (not built)

A design only: no game code was changed. Written 2026-12-08 on `gamefeel` (1650355). Paths are from the
repository root; `file:line` is that commit. Everything marked **unverified** could not be checked here (no GPU,
no phone, nothing was built).

## The owner's words (2026-12-08, verbatim)

1. "can you add a mushroom field for them to ride through?  I am thinking that they ride through the mushroom
   field and the art style changes to the low poly one as they ride through and then they are in the low poly
   world for the next couple of miles and are all talking about the trip they are on."
2. "You were doing it with the Journey art style before"
3. "the mushrooms should be normal size as they enter it and then as it switches to the low poly version they
   are HUGE mushrooms all around them."
4. "And yes the dialog never mentions they did drugs, just they are finding it trippy and such."

## Recommendation in one paragraph

Build it **live, no reload, the Journey's way: the look is a function of world position.** A pure, three-free
`world/tripplan.js` says where a trip is (a mushroom field, a gate, about 3.2 km of trail, an exit). Every
OBJECT wears the look of its own z, fixed for good: beyond the gate the forest's own trees are drawn with the
Low-poly prototypes (or, near the gate, as giant paper mushrooms on the same trunk colliders), the ground
tiles with the paper ground, the plants and rocks with the paper props. The paper materials carry the
Low-poly light themselves, so only the sky dome follows the player's place in the 120 m band. Nothing is saved,
`tf-style` is never read or written by it, and every style rule holds because **Original's materials are not
edited: the paper ones are additional programs**. A hidden reload (B) is the fallback only; a flat-shading
trick on Original (C) is rejected as the goal but is what a few minor object classes get in version 1.

## 0. What the Journey did, and what it means here

Read from `style-front` (`git show style-front:docs/features/art-styles.md`, lines 44 to 582; commits 4a36510,
e16927f, 865285a, 242584a, 2539aca, f427040). Not merged, not on main.

- **What switched at run time: uniform values only.** One uniform (`shared.uJF`, the six gates nearest the
  camera) and arithmetic in the shaders (`owJShare(z)`); every style's numbers were constants in the shader
  text. In the front: sun and hemisphere light, haze colour, exposure and split tone, the sky dome, the
  ground's washes, water colours, the cartoon's plant, bark and rock colours. Per fragment on ground and
  water, **per instance origin for anything instanced ("one look per object")**, per vertex for riders and
  buildings. Screen-wide, from the look where the PLAYER is in the band: the watercolour paper, shafts, bloom,
  vignette (staggered so no frame drew two looks' passes: 865285a).
- **How the front was driven**: `frontStep` / `frontWeights` (a smoothstep in z, `FRONT_WIDTH` 80 m, centred
  on a gate), sections from place records. Nothing eased in time: no fade to wait for, right in both riding
  directions, right after a respawn or `?start=`. Sky and far haze showed the next look `FRONT_SKY` ahead.
- **Its rule**: "Never a define, a `needsUpdate`, a light's colour, a render target made or resized, a
  texture or geometry swapped." So **no geometry changed.** Its own shortfall list says so: "The cartoon
  sections are not the full cartoon (no rounded leaf clumps, thinned crowns ...)", far impostors kept the
  default's picture, the Workshop and title did not change.
- **Measured cost** (SwiftShader, a CPU rasteriser, which overstates arithmetic): +6% forest, +14% grass
  meadow, +1 to 3% lake inside a section; a band costs about the dearer of its two looks; draws and triangles
  unchanged; no program compiled at a gate. Real GPU: never measured.
- **Why it cannot be copied as it was**: (a) its lines lived inside the shared shader text behind `JOURNEY ?`,
  its own style; the trip happens in the Original game, whose shader text must stay byte for byte
  (`tests/original-shader.test.mjs`); (b) the Low-poly IS geometry: trees of 46 to 192 triangles against
  13,000 to 22,000, tuft grass, paper rocks, folded riders (`docs/features/style-lowpoly.md` table), and a
  ground with no photos.
- **What carries over, and it is the important part**: the principle and the machinery of position. Low-poly
  plants the classic world from the classic numbers (`treemetrics.js`; the forest and cover collider hashes
  are equal between the two styles, `style-lowpoly.md` "Merged into main"). So "which look" can be decided
  **per object, at its own origin, when its cell is generated**, exactly as a charred tree is today
  (`forest.js:475`, `burnAt` in `tryPlace`; a charred tree is the same instance drawn from another buffer
  range and another impostor tile, `burnt-forest.md` "The picture"). No object ever transforms in view, which
  is what the owner asked of the Journey ("I don't expect a tree in front of me to transform").

## 1. The style change: three options, re-ranked

Sizes: the style is read at boot in about 110 places over 22 files (`grep -cE "KIT ===|KIT !==|PAPER_STYLE"`:
`env.js` 16, `trees.js` 12, `groundcover.js` 12, `main.js` 10, `terrain.js` 9, `structures.js` 8, `water.js` 7,
`dust.js` 6 ...). `STYLE_NAME` is a module constant (`styles.js:97`), `PAPER_STYLE` and `TIME` likewise
(`timeofday.js:293`, `:303`).

### A. Live, per object by position (RECOMMENDED)

Both looks' objects exist while a trip is near; each thing picks by `tripAt` of its own origin.

| Thing | How it switches | New cost |
| --- | --- | --- |
| Trees, impostors | 15 paper prototypes (`trees.js:439` `buildPaperPrototype`, no ez-tree, no photo) added as prototypes 15 to 29; `_genCell` gives a tree in the zone index + 15, as charring does. A second small impostor atlas baked from them | up to +60 draw calls **only where both sets are in view** (the band); far fewer triangles beyond it. Buffers about +6 MB |
| Ground | a tile wholly beyond the band takes `paperTerrainMaterial`; a tile touching the band takes a third, own-program material that blends the two per fragment by the gate's z (the Journey's `OW_J_PIXEL`); Original's material is not touched | one more program; band tiles pay both looks' fragments |
| Grass, flowers, ferns, rocks, logs, stumps | per instance by origin into the paper meshes (`lowpoly.js` `bladeTuft`, `flowerClump`, `lowPolyProps`); colliders and tops already the scans' (`PROP_METRICS`) | about +12 draw calls in the band |
| Sun, fill, haze colour (the style's `TIME_OVERLAY`) | **inside the paper materials**, as a ratio to Original's on three's own lights and fog, which stay Original's all ride (the Journey's method). Not a global change: the sun and fill are three lights (`env.js:518`, `:520`) and the fog a `FogExp2` (`env.js:490`), but scatter, haze-toward-the-sun, rim and ground lift are constants baked into every material (`env.js:128` to `:163`), and a global change would re-light Original's objects on the near side of the gate. So a point looks the same from anywhere | a few multiply-adds per paper fragment |
| Sky bands, clouds, far ranges | the one screen-wide thing: a second, paper dome material faded by the player's share in the band (the Journey looked `FRONT_SKY` ahead; do that if the fade reads as a morph) | the dome drawn twice for 120 m of riding |
| Stepped haze, cut-paper dapple, flat facets | inside the paper materials' own patches (today they are global chunk edits under `PAPER_STYLE`, `env.js:203`, `:237`); built-in materials of riders, boards, cabins get a flat-shaded twin, pre-compiled | the main refactor in `env.js` |
| Riders, friends, boards | version 1: the same models with the flat-shaded twin material, swapped when THAT rider's z passes the gate (hidden by a spore puff). Later: the real folded models (`skin.js:201` `papercraft`), built in idle frames before the field | v1: nothing downloaded; later: a build of unknown length per rider (**unverified**) |
| Water, cabins, bridges, animals, traffic, dust, signs | version 1: flat-shaded twins only (what Low-poly itself does for landmarks, signs and docks: `style-lowpoly.md` "Shortfalls"); real paper versions per object in a later phase | none in v1 |
| Menus, HUD skin, Workshop | never (they hang on `html[data-style]`, `main.js:13`, which the trip does not touch) | none |

- **Memory**: Low-poly is the light style (no ground, grass, prop or meadow-card textures, about 0.2 M
  triangles: `style-lowpoly.md` "Cost"). The paper kit adds a few MB of geometry, instance buffers and an
  impostor atlas (est. 10 to 20 MB, **unverified**). Original's 112 + 73 + 81 MB of textures
  (`memory-budget.md` rows 1, 3, 4) stay resident through the trip: no saving, no new peak. Stream, use, drop:
  build the kit from about 1.5 km of trail before a field, drop it 1 km past the exit.
- **The stutter risk is shader compilation**, not memory: the paper programs must exist before they are first
  drawn. Build the materials early and `renderer.compileAsync` them in idle frames (the Journey drew its
  passes once on the first frame for the same reason, "warm"). Whether iOS Safari compiles them off the frame
  is **unverified**; the fallback is compiling them behind the loading screen (longer boot for everyone).
- **Honest limits**: in the band the picture is two looks side by side for about 9 s at 20 mph, costing up
  to both forests' draw calls; a rider is one look or the other, changed at one instant; far impostors of the
  two looks differ in tone at the front. Frame rate on the phone: **unverified**, ask for the FPS readout.
- **Cost**: large. Phases 2 and 3 below, about 5 to 7 `opus` sessions with `fable` review.

### B. A masked reload into Low-poly (fallback only)

White-out in post, save the ride to sessionStorage, reload with a session-only style override, restore, fade
in. The pieces exist (`AUTORIDE_KEY`, `timeofday.js:126`; `START_KEY`, `main.js:182`; `tf-catch`,
`main.js:764`), but:

- **Sound**: a reload destroys the `AudioContext`, and nobody taps. `sound.md` lines 24 to 28 record exactly
  this ("the launch tap is often skipped ... so the context is built outside a gesture"); on an iPhone the
  trip would arrive silent until the next touch, with a controller possibly for the whole stretch.
- **Hitch**: the whole boot again (the characters block the title screen by rule; three riders folded by
  `papercraft`), seconds on a phone, **unmeasured**. Held touches, keys and maybe the gamepad are lost.
- **State**: `resetTo` wipes health, distance, battery, segments (`main.js:1207`); a resume must carry the
  sim (s, v, lean, switch, air), health and falls, `rideTime`, `sim.distance`, battery, the running segment,
  `hud.top`, taunt mode, friends (who, where, speed), traffic, chatter (played conversations, cooldowns).
  None of these has a serialiser today.
- **Lifecycle traps**: a one-shot key is lost by a Detail or Time reload inside the zone; `?style=` would
  stick; `freshRide`, `pickStart` and the Workshop do not reload, so they would stay Low-poly with the paper
  menu skin. Each needs a rule and a test.
- It also contradicts what the owner asked of the Journey (cross a front; nothing morphs) and message 2.

### C. A Low-poly look on Original (rejected as the goal)

Flat shading plus a palette snap in post is cheap (one grade program, a define on materials) but it is not
"the low poly one": the trees stay 20,000-triangle photo trees with faceted light. Kept only as the version 1
treatment of minor objects in A (cabins, animals, signs), which is honest because the real style does the same
for several of them.

### Rules for the change, whichever phase

- **`tf-style` is never read, written or shadowed by the trip.** `pickStyle` is not changed. The trip is not a
  style: `__tf.style` stays the launch pick.
- **Ending**: the trip is a zone with an exit front, the same mechanism mirrored (the mushrooms shrink again
  over the last 120 m). "The next couple of miles" = `TRIP_LEN` 3200 m of trail (2 miles; about 2.3 km of z).
  Recommended: it ends by place, not "until the ride ends", because a place-fixed look cannot depend on how
  the ride went; ridden backwards it is right for free.
- **Respawn, Start at, reverse, pause, a Detail reload**: the LOOK is free, because it is `tripAt(z)` and
  nothing else. `?start=trip:1` starts 80 m before the field (`checkpoints.js` `LEAD`). The KIT is not free:
  a boot, a `pickStart` or a respawn that lands within 1.5 km of a zone must build and compile the paper kit
  behind the loading screen or the fade (`FADE_MS`, `main.js:178`, held until ready) before the first frame
  is shown; a test asserts no frame is presented in a zone without it.
- **Launch pick is Low-poly**: the world is already paper. Version 1: the field, the giant mushrooms and the
  talk about the mushrooms, no change of look (turning Original would mean downloading the 265 MB the style
  exists to skip). Later, if wanted: a second, candy-coloured paper palette inside the zone (vertex colours,
  cheap). **Pixar and Cartoon**: version 1 the same as Low-poly (field, giants, talk); the live switch from
  them is a later phase (Cartoon is Original's objects re-lit, so it is close; Pixar has its own trees).
- **Tutorial**: never (`tripAt` is 0 when `setTutorialField` is laid; the tutorial is Original, `styles.js:61`).
  **Workshop, menus, launch page**: never. **Editor `?section=`**: no trip on a page with a section (the
  picker reads the `base*` world like `burnplan.js:36`, and a section ride must look as the editor promised).
  **`?course=sidewinder`**: the picker runs as the burn's does; not a goal.

## 2. The mushroom field

### Where (`src/world/tripplan.js`, pure, a copy of the burn's pattern)

- A record `{ a0, g, b, e, e0 }` in trail parameter: small mushrooms from `a0`; the gate `g` (the centre of
  the entry band `FRONT` 120 m); the giant grove to `g + 300` m of trail; the trip whole to `e - 60`; the
  exit band centred on `e`; `tripAt(x, z)` 0..1 (by z, as the Journey; `fieldAt(x, z)` 0..1 for how deep in
  mushrooms). `trailTrips(s0, s1)` for tools.
- **Nothing in the world reads it** (only pictures, checkpoints, segments, chatter's state in `main.js`), and
  it reads place records and the other pickers only, never the ground (`burnplan.js:13` to `:20`). A new
  `PLACE_ORDER` type is rejected: it would move every feature and every measured count.
- **Spacing**: one trip at most per group of 24 place slots (12.5 km of parameter, about 17 km of trail), so
  about 2 in the first 43.4 km. The first is forced early so a first ride meets it: the scan should land its
  small mushrooms at about **z 3110** and its gate near z 3230, between the river (slot 6, s 3092) and the
  great lake's zone (from 3360). Measured there today (`node tools/where.mjs <kind> --from 2400 --to 7200`):
  one steep drop at 3253, a skills feature at 3337, a landmark at 3394; no burn, brush run, split, ford or
  boulder garden. The trip then covers the great lake (z 3640) and the Sidewinder downhill (z 4020 to 4780)
  in Low-poly and ends near z 5500. These z are a target for the scan, not a result: the picker is not written.
  Hard exclusions apply to `a0` to `g + 60` only (about 220 m of trail: the small mushrooms and the band): a
  burn, a brush run, a meadow, a mountain's zone, water, a cabin, a long bridge, a grand hill, a vista. The
  grove and the trip zone are looks on whatever forest is there and run over everything; at this site the
  300 m grove reaches the lake's clearing, where there are simply fewer trees to be giants (shorten `GROVE`
  if that reads thin).
- `tools/where.mjs trip` (`KINDS`, `where.mjs:17`), checkpoint `{ id: 'trip', label: 'Mushroom trip', list:
  trailTrips, at: (t) => t.a0 }` (`checkpoints.js:26`), a segment `trip` (`segments.js`), and the count named
  in CLAUDE.md's range line after measuring.

### What it is: the scale ramp without one new collider

The owner's body-collision rule ("All objects like these should be collisions") and the collider hash rule
cut the same way: **a mushroom is either too small to hit, or it is drawn on a collider the world already
has.** So nothing in `land.js`, `physics.js`, a friend's avoidance or the autopilot changes, in any style.

| Stage (by the mushroom's own z) | What is drawn | Collider |
| --- | --- | --- |
| `a0` to the band: "normal size" | carpets and clusters of 8 to 40 cm mushrooms off the tread, replacing grass, ferns and flowers with the chance `fieldAt` (a hash of where, no draw from the cell's random numbers: `groundcover.js` `put`, as the burn suppresses plants); red caps with pale spots, a few glowing ones | none (as flowers and ferns have none) |
| through the band | the share rises: rocks and stumps are drawn as squat 0.5 to 1.5 m mushrooms fitted to the same footprint and top (as Low-poly fits its rocks, `PROP_METRICS`); understory bushes and saplings as 2 to 4 m mushrooms; then canopy trees, by a hash against the share | the rock's, the stump's, the trunk's: unchanged |
| the gate to `g + 300`: "HUGE" | every canopy tree is a giant paper mushroom: the stalk its trunk (`trunkRadius`), the cap its crown (`crownRadius`), 0.8 to 1.1 of its height (12 to 30 m: towering) | the trunk's, unchanged |
| the rest of the trip | paper trees; one tree in about 12 stays a giant mushroom, so the trip world has its own mark | unchanged |
| the exit band | the entry mirrored | unchanged |

- Each object has ONE size for good (fixed to the world): riding in, the mushrooms ahead are visibly larger
  and larger, and the giants show over the tree line from about 150 m, as the Journey's next look did.
- **Tread clearance**: mushrooms take the trees' own clear margin and overhang rule (`forest.js` `CROWD`,
  `OVERHANG`, by `lowReach`); a cap's underside over the tread is never below 4 m. Carpets never within 0.1 m
  of the tread (the meadow cards' rule). The tread itself is not touched: **nothing here can make a step.**
- **Camera**: caps overhead close the sky; undersides are pale gills with their own fill so the trail does not
  go dark, and the tread stays the brightest ribbon (check the phone shot, `shotset.cjs`).
- **Budget**: giants REPLACE tree instances, so instance counts do not rise. A giant is about 150 triangles
  full, 40 mid (also its shadow caster), then an impostor tile; 4 mushroom prototypes join the paper kit (+16
  draw calls at most). Carpets are one more instanced layer capped like the flowers (5,000). Glowing spores:
  one `Points` cloud of about 300 near the rider inside the field and grove, world-anchored, slow.
- **Nothing screen-fixed that moves**: no wobble, no hue cycling, no warped post. The owner on the
  watercolour: "too trippy, it makes me sick". The trip's strangeness is scale, shape and colour, in the world.
- **Per art style**: written for Original first (smooth caps, vertex colours, a procedural spot pattern, no
  download); the paper version is the same shapes at fewer sides, flat. Cartoon is lit by its own patches.
  Low-poly and Pixar draw the default mushrooms through the "kit lists it, else the default" rule
  (`art-styles-plan.md`, "New features and the styles") and are looked at in each before shipping.
- **No downloads** (the places rule): geometry in code, in `src/world/mushrooms.js`.

## 3. The talk

**Rule (owner, message 4)**: nobody mentions drugs, eating, taking, tasting, being high or tripping on
anything. They react to a world that has gone strange and wonderful. A test scans every new line, **by whole
word, case-insensitive**, for a banned list (`drug(s), high, stoned, shroom(s), eat, eating, ate, taste(d),
dose(d), trip, trippy, tripping, magic, hallucinate/-ing/-ion, sober, lick(ed), tea, brownie(s)`); "trip" is
banned in the lines themselves so no double meaning slips in. The drafts below pass it. Nothing about Rootbeer's or
HowLau's real lives; no real people.

### Lines (drafts; `TRIP_LINES` in `src/chatter.js`, like `BART_LINES`, `chatter.js:587`)

Events: `tripWhoa` (in the field, any art style), `tripHuge` (first giant passed, any style), `tripTalk`
(in the paper world, only when the look really changed), `tripOut` (in the exit band, likewise only when
the look changed).

| Who | tripWhoa | tripHuge | tripTalk | tripOut |
| --- | --- | --- | --- | --- |
| Rootbeer | "Huh. That is a lot of mushrooms, buddy." | "Okay, those are HUGE. Those were not huge a second ago." | "Everything got pointy. I kind of love it." / "Is the trail folding, or is that me?" | "Aw. The trees went back to normal." |
| HowLau | "Whoa, check out the mushrooms!" | "My man, that mushroom is bigger than my house!" | "Why does everything look like paper?" / "I am not saying a word. I am just enjoying this." | "And we are back. Nobody will believe us." |
| Gent | "I say, what a charming little fairy ring." | "Good heavens! One could hold a garden party under that!" | "I am quite sure the trees had leaves this morning." / "Everything has corners. How very modern." | "Ah. Curves again. I rather miss the corners." |
| Michelle | "Aww, look at all the little mushrooms!" | "Okay, WOW! They are giant! Are you seeing this?" | "The whole world looks folded! I love it!" / "Is it just me, or is everything made of triangles?" | "It is all smooth again! That was the best!" |
| Pixie | "Mushrooms! So many tiny mushrooms!" | "They are SO big! We are so tiny!" | "Everything is sparkly and pointy!" / "The trees look like party hats!" | "Bye, pointy trees! Bye!" |
| Trooper | "Fungal density. Increasing." | "Scale error. The mushrooms are enormous." | "Polygon count. Critically low." / "The world has fewer sides. I approve." | "Geometry restored. Disappointing." |
| Mannequin | "Mushrooms detected! So many!" | "Giant mushrooms! Recalibrating my sense of small!" | "The world got simpler! I feel very detailed!" / "Triangles! Triangles everywhere!" | "Normal trees again! Aww!" |
| Ranger | "Well now. Never seen that many in one spot." | "Those ain't regulation size, partner." | "Thirty years out here. Trees never looked like that." / "Reckon the whole forest got whittled." | "Back to normal. I ain't writing that up." |
| Bolt | "Dude. Mushroom city." | "Bro! That one is, like, a building!" | "Everything went low-res. So sick." / "Is the world doing that, or is it me?" | "Whoa. Full detail again." |

45 lines. Plus three conversations for the trio, appended at the END of `CONVOS` (their sprite indices count
turns in order, `chatter.js:86`), 12 turns:

1. Gent: "Tell me honestly. Are the trees triangles?" / Rootbeer: "Yep." / HowLau: "Every one of them, my
   man." / Gent: "Splendid. I feared it was only me."
2. HowLau: "Is the trail melting, or is it folding?" / Rootbeer: "Folding. Definitely folding." / Gent: "In
   England we would call this a Tuesday." / HowLau: "No, you would not."
3. Rootbeer: "Okay. Nobody tells my wife about the giant mushrooms." / HowLau: "She is my sister. She will
   know." / Gent: "I shall say only that it was most scenic." / Rootbeer: "Perfect."

(3 rests only on the owner's own given fact, "Rootbeer married his sister"; drop it if that is still too
personal: question 6.)

### Scheduling (`chatter.js`, three-free)

- `main.js` puts `trip: { field, look, giants, out }` into `chatState` (`main.js:949`) from `tripplan.js` at
  the PLAYER's z, and raises `chatter.event({ type: 'trip', phase })` on each edge, as `sim.onTail` does for
  steeps (`main.js:918`).
- `tripWhoa`: once per field, a friend within `HEAR_DIST`, 2 to 8 s after the first carpets, `P_CHAT`.
  `tripHuge`: once, 1 to 5 s after the gate, just above the chat so it is not lost. Both play before or at
  the switch; a conversation running into the field is not cut (they are chat priority), it just delays them
  and a late line is dropped as any other.
- `tripTalk`: in the zone, one line every 70 to 130 s of riding from a friend near the player, each
  character's two lines once per trip; shares the chat's quiet and cooldown rules; never while anything
  higher waits. About 4 to 6 lines and one conversation in a 3.2 km trip at 15 to 20 mph: sparse.
- Conversations: a table `CONVO_ZONE = { <index>: 'trip' }` beside `CONVOS` (the array's order and indexing
  untouched). A zoned conversation is eligible only with `s.trip.look`; inside the zone the zoned ones come
  first and the first is due 40 to 70 s in. Outside, they never play.
- **Solo**: the player's own character says `tripHuge` once (a new exception to "the player only makes
  noises", beside the catch phrase and the rut song, `chatter.js:1341`); nothing else. Question 5.
- A fall, water, a stranger, a steep drop's talk all outrank it as today. One speaker at a time.

### Recording (the `voices` skill; ElevenLabs only, `eleven_v4`, one take per speaker)

- Words live in `chatter.js` (`TRIP_LINES`, `CONVOS`); `tools/voices.mjs` appends them to each script as it
  does `BART_LINES` (`voices.mjs:192`); `node tools/voice_add.mjs prompt <who> --from <n>` then `append`:
  **appended at the END of each sprite**, never by hand in `voices.json`; each rebuilt sprite gets its `level`.
- Nine takes of 5 lines (Rootbeer, HowLau, Gent 9 lines with their turns), each checked by a transcription
  (`eleven_scribe_v1`). Cost by the log's history (`docs/voices.md`): nine takes of 6 lines cost 4,072 and
  4,969 credits, plus 1,120 and 1,482 for the checks (lines 349, 377). Estimate **5,500 to 6,500 credits**
  all in, of the 128,620 plan with 71,428 used (line 555). In money: about 5% of one month's plan, roughly
  the price of the earlier six-line batches (the plan's price is not in the repo, so no cents figure).
- Nobody has heard a take until the owner plays it: say so with the link.

## 4. Phases

Each phase ships by itself with a try-it link. Model per phase as CLAUDE.md "Working with subagents".

| # | What | Model | Files | Tests (headless unless said) |
| --- | --- | --- | --- | --- |
| 1 | **The field, in the launch style**: `tripplan.js`, small mushrooms, objects-as-mushrooms on existing colliders, giants in the grove, spores, `where` kind, checkpoint, segment. Already "ride through a mushroom field, they get HUGE" | `opus`; `fable` reviews the picker and the look | new `src/world/tripplan.js`, `src/world/mushrooms.js`; `forest.js`, `groundcover.js`, `trees.js`, `checkpoints.js`, `segments.js`, `main.js`, `tools/where.mjs` | `tests/trip.test.mjs`: placement deterministic and the same asked backwards in a fresh copy; reads records only and no world file imports it (source grep, as `burn.test.mjs`); every feature list and the riding surface byte for byte with and without it; **forest and cover collider hash equal** with the field on and off; no carpet within 0.1 m of the tread; none in the tutorial or with a section; Original's shader hashes at z 700 unchanged |
| 2 | **The live look, big four**: paper trees and impostors, paper ground with the band material, paper cover and props, the Low-poly light inside the paper materials, the sky dome by the player's share; flat twins for everything else; the kit streamed in and dropped; programs pre-compiled | `opus` x 3 to 4 sessions (trees, ground, cover, light), one after another; `fable` designs the env.js split first and reviews each | `forest.js`, `trees.js`, `terrain.js`, `groundcover.js`, `env.js`, `timeofday.js`, `world/paper.js`, `lowpoly.js`, `main.js`, `post.js` (none expected) | `tripAt` is a clamped smoothstep, 0 and 1 outside the bands; a point's look is the same from any camera place; per-object choice is deterministic per cell; collider hash equal in and out of the zone and against `?style=lowpoly`; Original's program set unchanged away from a trip; `tf-style` untouched after a ride through (a storage spy); in a browser (`shotset.cjs`): programs compiled while crossing the gate = 0 new after the warm-up, shots before, in the band, after, at 844 x 390 day and sunset |
| 3 | **The talk**: `TRIP_LINES`, `CONVO_ZONE`, events, the recording | `sonnet` wiring and recording; `fable` reviews the lines before a credit is spent | `chatter.js`, `main.js`, `tools/voices.mjs`, `public/assets/voices/*`, `docs/voices.md` | `tests/chatter.test.mjs` and `trip-talk.test.mjs`: banned-word scan of every new line; zoned conversations never outside the zone; indices of all older lines unchanged; at most one `tripWhoa` and one `tripHuge` a field; spacing of `tripTalk`; solo says one line; no `voices.json` entry = silent |
| 4 | **The rest in paper**: folded riders built off the frame, water, cabins and bridges, animals, traffic, dust; then the switch from Cartoon and Pixar and the Low-poly player's candy palette if the owner wants them | `opus`; `sonnet` for the small classes | `skin.js`, `friends.js`, `water.js`, `structures.js`, `critters.js`, `folk.js`, `dust.js` | per class: built once per z side, no frame blocked (a timing assert on the slice size); pile-ups, look-behind, ragdoll shots in the zone |
| B | Only if phase 2 fails on the phone: the masked reload | `fable` design, `opus` build | `main.js`, `styles.js` (a session source), serialisers | state restore across the change, field by field |

Docs in each phase: `docs/features/mushroom-trip.md`, CLAUDE.md, README, the Layout tree
(`tests/docs.test.mjs`), a "Read first" row, `tripplan.js` in the headless list.

### CLAUDE.md Features entry (draft, about 1,250 bytes)

```
### Mushroom trip
(the owner: "can you add a mushroom field for them to ride through?  I am thinking that they ride through the mushroom field and the art style changes to the low poly one as they ride through and then they are in the low poly world for the next couple of miles and are all talking about the trip they are on."; "You were doing it with the Journey art style before"; "the mushrooms should be normal size as they enter it and then as it switches to the low poly version they are HUGE mushrooms all around them."; "And yes the dialog never mentions they did drugs, just they are finding it trippy and such.") `world/tripplan.js`, `world/mushrooms.js`, `chatter.js` `TRIP_LINES`; `tests/trip.test.mjs`.
Must not break: the look is `tripAt(z)` only, per object, never time, never `tf-style`; no new collider (a mushroom is tiny or drawn on a tree's, rock's or stump's); Original's materials untouched; nothing screen-fixed moves; the lines never mention drugs.
Details: `docs/features/mushroom-trip.md`.
```

**Room**: the worktree's CLAUDE.md is 61,428 bytes against the 61,440 cap (`tests/docs.test.mjs:63`), and it
has already been trimmed hard (most entries are quote, modules, one rule line). About 1,450 bytes must move
first (entry, table row, two Layout lines, the headless list). What is left that is not an owner quote, in
the worktree's file, to move with `node tools/docs_diff.mjs` after and every quote left in place:

- "Learn to ride (tutorial)" (3,118 bytes, the largest entry): its trailing mechanism notes (": step 1, hands
  held (`Rider.hold`)", ": its own field (`setTutorialField`)", ": `TUT`, `TUTORIAL_RIDE`", ": Day; the finish
  card rides in the mode picked (saved)", ": `PLAY`", "Seven voiced steps, Skyline, no health.", and the
  `#launchLearn` / `#launchA2hs` names) to `docs/features/tutorial.md`: about 330 bytes.
- "Voices" (2,268): the catch phrase's mechanism ("once a session, at a random time (`CATCH`, `catchHeard`,
  sessionStorage `tf-catch`)") and the `voiceslice.js` line's tail to `docs/features/voices.md`: about 150.
- That is under 500 bytes: **not enough by trimming notes.** The entry's four quotes cannot be shortened
  (quotes stay), so the rest has to come from the owner agreeing to raise the cap or to move the two removed styles' entries ("Watercolour (art style,
  removed)" and the Storybook sentence, quotes included, about 900 bytes) to `art-styles-plan.md`, where their
  quotes already are verbatim (`art-styles-plan.md:22` to `:30`). That is a rule change ("Owner decisions and
  their quotes always stay here"), so it is question 8.

### `docs/features/mushroom-trip.md` outline

1. The owner's four messages, verbatim. 2. A trip: the record, the constants, where the first ones are
(measured, with the range). 3. The picker: records only, hard and soft lists, groups, cost of a layout.
4. The mushrooms: stages, sizes, which collider each is drawn on, clearance, per art style. 5. The look:
what is per object, what follows the player's share, what stays the launch style, the kit's life (stream,
use, drop), pre-compiling. 6. The talk: lines, events, schedule, the banned list, the recording log pointer.
7. Cost: draws, triangles, fragments in field, band and zone (`gpucost.cjs`), memory. 8. What was looked at,
in which styles. 9. Not verified. 10. Rules that must not break.

## 5. Open questions for the owner, ranked

1. **Live, object by object, is the plan: is the first live version allowed to be partial?** Trees, ground,
   plants, rocks, sky and light become the real Low-poly at the gate; riders, water, cabins and animals are
   only flat-shaded at first and become the real paper ones in a later link. (The alternative is one long
   build with nothing to try in between.)
2. **Giant mushrooms stand where the trees stood** (so they are solid exactly where a trunk was, and nothing
   new is in your way). Is a mushroom forest right, or did you picture an open field with mushrooms as new
   obstacles? The second changes the ride for friends and every style.
3. **Where and how often**: the first field about 4.5 km of trail in (z 3110, before the great lake, so the
   lake and the Sidewinder are ridden in paper), then one about every 17 km. Earlier? Rarer? Only once?
4. **The ending**: back to your own style through a second, shrinking mushroom field after about 2 miles of
   trail, or stay Low-poly until the ride ends?
5. **Riding solo**: one line from your own rider at the giants, or silence? And if you launched in Low-poly,
   Pixar or Cartoon: is "field, giants and talk, no change of look" fine for now?
6. **The lines**: is the third conversation ("Nobody tells my wife about the giant mushrooms" / "She is my
   sister") fine, since it uses the family fact you gave? About 6,000 ElevenLabs credits to record the set.
7. If the phone cannot hold its frame rate in the 120 m where both looks are in view: a shorter band (a
   harder edge), or the hidden reload (a pause of some seconds, and sound may need a tap on an iPhone)?

8. CLAUDE.md is 12 bytes under its cap. May the two REMOVED styles' entries (Watercolour, Storybook), quotes
   and all, live only in `art-styles-plan.md` to make room for this feature's entry, or should the cap rise?

## Not verified

Frame rate and any hitch on a real GPU; shader pre-compilation off the frame on iOS; the paper kit's memory;
how long folding a rider takes; the first field's exact z (the picker is not written); whether the scale ramp
reads as "normal, then HUGE" in motion; every voice. Low-poly's boot time for option B was not timed.
