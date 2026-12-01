# Long bridges

The owner (2026-12-01), of the plank thump on the river bridges (`Sound._planks`, which they had asked
to be made louder twice): "is there a really long bridge to go over?  Because that sound is so satisfying!!!!"

Code: `src/world/land.js` ("Long bridges": `LB_FIRST`, `LB_EVERY`, `longRiver`, `lbTrail`, the river
branch of `makePlace`, `waterAt`, `bridgeOf`, `trailLongBridges`, `longDeckNear`, `trailBridgeSigns`),
`src/world/structures.js` (`buildBridge`: the trestle and rails), `src/world/water.js` (one sheet per
long river), `src/world/signs.js` (the LONG BRIDGE sign), `src/rider/buddy.js` (`deckHold`),
`src/checkpoints.js` (Start at "Long bridge"), `tools/where.mjs` (`longbridge`, `bridgesign`);
`tests/longbridge.test.mjs`.

## What it is

Every `LB_EVERY` (24) place slots from `LB_FIRST` (36) the river is a broad one, `2 * w` across where the
trail meets it (w 80 to 108 m), and the trail crosses it on a timber trestle: a plank deck 2.5 m wide
(`BRIDGE_HALF_WIDTH`, as every bridge), stringers and kerbs, a pair of posts every 4 m down into the
bed with a cap beam and a tie across under the deck, and a hand rail along each side (a top rail and a
mid rail, a short post in each bay). The water lies `LB_DROP` 1.6 m under the deck. The trail over it
keeps only the wander's long sweeps (`lbTrail`: the short wiggles are ironed out as on a mountain's line,
eased back over `LB_EASE` 60 m), so the deck swings in long S-curves, never tighter than about 38 m.

| z (place s0) | deck, trail parameter | trail length | over |
| --- | --- | --- | --- |
| 18720 | 18613 to 18827 | 240 m | a river 206 m wide, the trail swinging 49 m across it |
| 31200 | 31107 to 31293 | 199 m | a river 180 m wide |
| 43680, 56160, 68640 ... | | 167 to 300 m | (every 12.5 km of z) |

`node tools/where.mjs longbridge --to 80000` lists them (from the place records: no ground sampled);
`node tools/where.mjs bridge` has the exact deck ends.

Why not earlier: every river before slot 36 has a short steep drop (the owner: "Leave the ones you have
though"), a brush run or a rut section within 200 m of it, and a long bridge's zone pushes those away
(it took the rut section at 9.5 km and moved the brush run before it 3 km on, which broke the ruts' count
and the brush tests; at slots 12, 24, 30, 42, 48 and 54 it took a short steep drop). At 36 and 60 nothing
moved but a skills feature by 2 m and two brush runs by 6 and 28 m. The checkpoint (Start at: Long bridge)
is how to get there quickly.

## How it is built: a river place with other numbers

A long bridge is a `river` place (`makePlace`) with `p.long`, no jitter (`s0 = k * PLACE_PERIOD`), a wide
level run (`flat = [w + LB_BANK, LB_RAMP]`: 16 m of level tread beyond the water, then 90 m back to the lie
of the land), its level the mean of the land at the two ends of the ramps, and `p.xr`, how far the trail
strays across the river from `x0` while over it. Everything that keeps clear of a place's level tread
(`ordinary`, steep drops, long steeps, rut sections, skills, brush runs, slow areas, berms, obstacles,
drops) reads `p.flat`, so they keep clear of it with no code of their own. Its reach stays inside the slot
(`w + amp + WATER_REACH` at most 202 m, `flat[0] + flat[1]` at most 214 m, both under 260).

`waterAt`: the river is its full width out to `p.xr + LB_WIDE` from `x0` and narrows to an ordinary river's
`LB_NARROW` 6 m over the next `LB_TAPER` 200 m; its level is held flat out to `p.xr + 30` (an ordinary
river's follows the land from 30 m off its crossing). `bridgeOf` finds the deck as for any river, scanning
`p.half + 20` either side (about 120 ms once per long bridge, against 55 ms for a short one; it runs when
something first asks for the bridge, about 1 km before it). `surfaceHeight` and `onDeck` are unchanged:
the deck is the tread's own height, eased into the ground over `BRIDGE_RAMP` at each end.

## The water

A river 200 m wide in 32 m cells (`water.js`) would be 100 and more meshes in view. Instead the block of
whole cells about the broad water (`sheetRect`: the river's width in z, `p.xr + LB_WIDE + LB_TAPER` either
side of `x0`) is ONE mesh at 2 m (`SHEET_STEP`): about 20 x 8 cells, 34k to 42k triangles, one draw,
built in about 13 ms when the first of its cells comes into range and dropped when all are out of range.
Beyond the block the river is narrow and in ordinary cells.

## The sound

Nothing in `audio.js` changed: `_planks` plays a thump per `PLANK_PITCH` 0.42 m while `onDeck`, which is
true along the whole deck (tested every 0.5 m at 0, ±0.6 and ±1.1 m). At 5 m/s that is 12 a second, at
13 m/s 31 a second, for 20 to 45 s; at most 3 a frame, so it never bursts. Each thump is five short-lived
nodes (a noise source, its filter and gain, an oscillator and its gain), so the bridge costs nothing that stays. Not heard here (no audio in the container): whether 30 to
40 s of it is still "satisfying" or wants thinning is the owner's call.

## Friends, traffic, animals

- Friends ride it single file down the middle (`deckHold` in `buddy.js`, from 20 m before the deck to 8 m
  after: the side offset clamped to `BRUSH_LANE` like a brush run), and nobody passes on it: a friend just
  ahead of a quicker player keeps ahead, one behind stays behind. Before this, a friend shoved aside by
  `separate` as the player passed went over the edge (cause `landing`, then `water`). They never pull over
  on it (`dryAhead`), and going back to a player who fell in they ride back along the deck.
- Trail traffic never starts an encounter whose way crosses a bridge (`passersby.js` `PATH_CHECK`), so
  nobody is met on the deck; tested riding the first one with the director busy.
- Animals: `fauna.js` `blocked` refuses water, so none stands on the deck or beside it over the river.

## The sign

LONG BRIDGE (`kind: 'bridge'`), `LB_SIGN_LEAD` 30 m of trail before the deck on dry ground, on a side of its
own seed, its post solid (`signCollide`, `signDistance`). Painted in the LAST cell of the atlas's third row
(`BRIDGE_COL` 6, so the slow areas' row can grow from the left): a trestle over wavy water, LONG over BRIDGE,
then STAY ON THE DECK and THUMP THUMP THUMP.

## Riding

Nothing forces a speed: ride it at anything. Off the side is the river: cause `water` (tested both sides on
every bridge, no throw). The autopilot crosses at 5 and 12 m/s within 0.85 m of the centre line.

## Measured (High, 844 x 390, chase camera; `renderer.info` after `info.reset()`)

See `docs/measurements.md` ("Long bridges").
