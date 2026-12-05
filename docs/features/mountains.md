# Mountains

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

A ridge across the route, climbed in switchbacks to a lookout and descended the same way; one every sixth slot unless a Sidewinder has it (seven in z 0 to 31200).
Code: `land.js` `mountain(k)` / `mountainAt`, `structures.js` `buildLookout`; `tests/mountain.test.mjs`.

**Mountains** (`land.js` `mountain(k)`, `structures.js` `buildLookout`, pinned by
`tests/mountain.test.mjs`) are a ridge lying across the route. The trail climbs it in
switchbacks (two hairpins), runs along the level crest to a lookout at the hairpin on the
end of the crest, and descends the other side the same way. The zone is `s0 ± 250`
(`MTN_HALF`) with `s0 = k * 520` exactly: no jitter, it fills its slot. Rise is 29 to 45 m
depending on the mountain (the first is 38 m), about 1 km of trail in 500 m of z. The place
record has `s0, k, side, half, top` (metres climbed), `level` (crest height), `xc`, and
`lx, lz` (the lookout, the apex of the crest hairpin). Things to know:
- **A metre of `s` is not a metre of trail.** The trail is `x = f(z)` and `s` is world z, so
  it cannot double back; a switchback is a leg up to about 76 degrees off the z axis
  (`|trailDX|` up to about 4.2), and a metre of `s` can be four metres of trail. Anything
  that means "so many metres along the trail" MUST use `trailAhead(s, dist)` and
  `trailLength(a, b)`, never `s + dist`. `trailCurvature(s)` is exported too.
- Hairpins are at `s0` (the lookout), about `s0 ± 91` and about `s0 ± 168`. The inner ones
  and the lookout are about 8.8 m radius, the outer ones 6.1 to 7.8 m; ordinary trail never
  turns tighter than about 15 m. Inside a zone `x = line(z) + side * A * cos(W (z - s0))`
  replaces the wander's short wiggles; the line it swings about is the wander's two long
  sine terms (`sweepX`).
- **The ridge is terraced to suit the trail.** Across the width the trail uses, the height
  depends on z alone and rises by exactly the design grade per metre of trail (`MTN_GRADE`
  0.115, balanced between climb and descent so the far foot lands on the terrain; worst
  measured over 20 mountains 14.3%). So the tread lies on the hillside with no cut along its
  centre line: gentle benches along the rows of hairpins, steep faces between. The table is
  `m.H`, built once per mountain.
- Under the ridge the rolling hills are pressed flat to the level of the foot (`mtnGround`),
  or a tread climbing at a set grade could not lie on the ground. The tread's profile adds
  the face after the usual low-pass along the trail.
- `nearestTrail` has a mountain path (`nearestOnMountain`): Newton started from the point at
  the same z lands on whichever leg that happens to be, so it finds the legs passing above
  and below the point directly (where the zigzag crosses the point's x) and refines each.
  Error at most 0.07 m within 8 m of the trail.
- Hairpin radius (about 8.8 m) is deliberately larger than `TRAIL_BLEND` (8 m, how far the
  tread shapes the ground): the place where the nearest leg changes inside a bend then lies
  beyond the tread's influence, so the ground has no crease there.
- The band (`mtnBand`) is 1 across the width the trail uses and falls away steeply from 9 m
  outside the hairpins (`MTN_SHOULDER`), easing out at the bottom over 85 m. It is measured
  from the line the zigzag swings about, not from a fixed x.
- `relief(x, z)` is how far the ground has been raised above the lie of the land (0 off a
  mountain). `treeDensity` thins the forest with it (open from a third of the way up, the
  crest all but bare) and clears the lookout and its outlook. `env.js` thins the haze with it
  too (`HAZE_LIFT`: 0.42 of it gone at the top, eased over time, snapped for test views with
  `env.update(camera, dt, snap)`); not by more, because trees are only drawn out to
  `quality.treeRange` and haze is what hides where they stop. The sky draws three far ranges
  of hills beyond anything drawn: that is what there is to look at from the top.
- No rocks, roots, kickers or drops on a mountain (`ordinary(s)` is 0 there).
- The lookout (`buildLookout(place, material)`): a log bench facing out, a log rail fence in
  an arc along the outside edge, a signpost and a stone cairn. 43 instances in two instanced
  meshes, drawn from `land.js lookoutPlan(p)`, whose `solids` are what a board and a leaning body run
  into (`LOOKOUTS`, cause `landmark`; the owner: "I was able to ride right through all these objects.
  All objects like these should be collisions": `body-collision.md`, "Audit"); nothing nearer than
  2.6 m to the centre line (a solid's edge: 3 m); streamed like cabins
  under key `'m' + k`. `trailMountains(s0, s1)` lists them. `main.js` shows a toast at the
  lookout, once per mountain ("Summit · 124 ft up", metres when the HUD is in km/h).
- **Check every change against many mountains, not the first: the wander differs under each.** Lessons from building it (history): `docs/lessons.md`, "Mountains".

## Origin (moved from CLAUDE.md)

- **A mountain to climb** ("How about adding in going up a mountain, a spot to enjoy the
  view and then coming back down. Maybe a switchback or two along the way?"): second place in
  the rotation (about 800 m in), two switchbacks each side, a lookout with a bench at the crest.

## Rules that must not break (moved from CLAUDE.md)

Must not break: anything "so many metres along the trail" uses `trailAhead(s, dist)` / `trailLength(a, b)`, never `s + dist`; the ridge is terraced so the tread lies level across at `MTN_GRADE` (worst 14.3%); no rocks, roots, kickers or drops (`ordinary(s)` 0); check every mountain, not the first.

Original CLAUDE.md text, before the 2026-12-03 trim (`;the rest in the write-up` boilerplate dropped everywhere):

```
**One world function.** Physics, meshing and placement all sample `land.js`; a mesh never has its own ground. The world is endless: no global arrays of objects, everything is generated per cell from a seeded RNG and cached in a `CellCache`.
```
```
are somewhere to arrive at every 520 m of trail, in the rotation `PLACE_ORDER` (meadow, mountain, stream, lake, cabin, river); a place is a record of numbers everything reads (`groundHeight`, `treeDensity`, `waterAt`; deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules (`docs/rules.md`):
```
```
- Water sits in a basin (bed cut *or filled* to one profile, a rim round it). Running water crosses on a bridge (`trailBridges`); physics uses `surfaceHeight` (ground or deck), meshes `groundHeight`.
```
```
a step up reads as the ground rising at 100 m/s. Decks ease into the ground at both ends; `_advance` treats any real step as a wall (over `STEP_MAX`) or a kerb.
```
```
Rocks and root mats are not in `groundHeight()`: `land.js` owns the list (`trailObstacles`, `obstacleAt`), physics adds it, `groundcover.js` draws it. Drops are in the trail profile (`rawProfile`, `trailDrops`). Change a shape in `land.js` only.
```
```
Must not break: "so many metres along the trail" uses `trailAhead` / `trailLength`, never `s + dist`; the tread lies level across at `MTN_GRADE`; no rocks, roots, kickers or drops; check every mountain.
```

Must not break (moved from CLAUDE.md): metres along the trail use `trailAhead` / `trailLength`, never `s + dist`; the tread lies level across at `MTN_GRADE`; no rocks, roots, kickers or drops.

## As CLAUDE.md had it before the docs review (2026-12-05, verbatim)

Lines shortened, regrouped or corrected in CLAUDE.md on 2026-12-05 (every owner quote stays there), as they stood.

From "Mountains":

```text
(the owner: "How about adding in going up a mountain, a spot to enjoy the view and then coming back down. Maybe a switchback or two along the way?") `land.js` `mountain(k)` / `mountainAt`, `structures.js` `buildLookout`; `tests/mountain.test.mjs`.
```
