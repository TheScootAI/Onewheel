# Trail skills features

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

Timber obstacles beside the trail (seesaw, skinny, drop, log ride, wooden wave): an optional line, about one every 1.2 km of trail.
Code: `world/skillplan.js` (where, shape, what the wheel rides), `world/skills.js` (drawing); `tests/skills.test.mjs`.

**Trail skills features** (the owner: "Should add the occasional mountain bike obstacle near the
side of the trail. Seesaw, balance beam, etc. they are fun on onewheels too."; `world/skillplan.js`
decides and is what the wheel rides, `world/skills.js` draws, pinned by `tests/skills.test.mjs`).
Timber obstacles standing BESIDE the trail, an optional line: stay on the tread and you never meet
one, steer off toward it and you roll up a ramp, along it and off the far end.
- **Five kinds**, coming round in turn (`SKILL_KINDS`; where the next one finds no ground to stand
  on, the slot takes the one after):

  | Kind | What | Long | Wheel's width | High |
  | --- | --- | --- | --- | --- |
  | `seesaw` | a plank on a pivot: up the low end, it tips as the wheel crosses the middle | 6 m | 0.88 m | pivot 0.45 m |
  | `skinny` | a balance beam on trestles, a ramp at each end | 13 m | 0.62 m (the beam is 0.44) | 0.5 m |
  | `drop` | a ladder ramp up to a level deck that just ends | 8.4 m | 1.16 m | 0.7 m of air off the end |
  | `log` | a log ride: a hewn log on cradles, a smaller log leaning on each end | 12 m | 0.52 m (the hewn strip is 0.4) | 0.52 m |
  | `wave` | a wooden roller coaster: boardwalk over two humps, pumped like dirt rollers | 13.6 m | 1.06 m | 0.56 m |

  Not built: a wall ride (the board rides a height field and the physics counts no bank over
  `BANK_MAX`, 35 degrees), a gap (at low speed it is a pit), a rock garden (the tread has those).
- **Where** (`makeSkill` / `trySite`): at most one per 520 m slot, the middle of each at a seeded
  spot, `SKILL_SPACING` 430 m of trail parameter apart at the least, never before `SKILL_START`
  (300 m). Its near edge stands `SKILL_OFFSET` 3.7 m off the centre line at its middle, running
  straight alongside; no timber is nearer the centre line than `SKILL_CLEAR` 3.4 m (the tread is
  0.8 m, a friend pulls over to 2.4, a sign post stands at 1.8). Never in a mountain's, a great
  lake's or a Sidewinder's zone, on the level tread beside water or a cabin, in a pump track, within a steep drop's
  footprint, at a bridge, under a power line, beside a berm, a warning sign, a ranger's post
  (`postsBetween`) or where an animal is spawned (`faunaBetween`; hawks excepted), within 8 m of
  water, 16 of a cabin, 10 of a landmark. **Unlike the steep drops' picker this one may sample
  the ground**, because nothing reads a feature back: a feature does not change `groundHeight`,
  the trail profile, `treeDensity` or any other record (checked by hashing them with and without: the ranger posts and the
  animals of the first 31 km are where they were). The ground must lie near a straight line
  between the feature's two ends (a hump of 0.2 m at most, a hollow of 0.35), within 0.12 m of it at
  the ends, under 9% along and 23% across. In z 0 to 31200 (43.4 km of trail; measured 2026-11-29,
  after the long steeps moved some): 35 of them, one every 1.24 km of trail (493 m at the least,
  2.6 km at the most, where a mountain, a great lake or a Sidewinder fills the slots between):
  11 seesaws, 5 skinnies, 7 drops, 8 logs, 4 waves. The first of each: seesaw s 421 (the first
  meadow, the barn behind it), skinny 1898, drop 5362, log 5948, wave 6576.
- **What the wheel rides** (`skillSurface`, asked by `land.js` `surfaceHeight` for anything
  further than `SKILL_NEAR` 2.5 m from the centre line; it also writes `out.deck`). The deck is
  `max(ground, line)`: the line is a straight baseline between the ground at the two ends plus the
  kind's profile `h(u)`, and it runs on `EXT` 1.25 m beyond each end, down under the ground. So
  along a feature the surface never steps (a ramp comes up out of the ground wherever the ground
  happens to be; the test samples every 3 cm), and across it the edge is an edge. A ramp is a
  straight grade (0.13 to 0.23) eased out over 1.3 to 1.6 m at the top: the top is the convex part,
  what would throw a fast board. **The one step is the end of a drop**, and it only goes down
  (a face of any length is climbed a kerb at a time by the step rule, from below).
- **The seesaw has no state.** The plank's slope is a function of where the wheel is along it
  (`seesawSlope`): +`SEESAW_T` 0.15 (near end down) before the pivot, turning over within
  `SEESAW_TURN` 0.9 m either side of it, -0.15 beyond. So what the wheel rides is one fixed curve
  (up to the pivot, over it, down), it works from either end and riding switch, and stopping on
  the pivot balances it level. `skills.js` turns the drawn plank by the same function of the
  player's position, so the plank is always under the board (the test holds the profile to
  `pivot + slope * (u - pivot)` within 4 mm). With nobody on it, it settles with the end nearer
  the player down, if they are lined up with it (within 2.2 m of its line, 14 m of its ends);
  that is the picture only. A friend's or a passer-by's board would ride the same curve without
  the plank moving for them; none ever goes there.
- **The physics on a deck** (`physics.js`: `sim.deck` is the feature under the wheel, `sim.under`
  the one under it at the last move):
  1. Timber rides as tread (`onTrail` 1). The slope along is the deck's own line as if it were
     wide (`skillWide`) and the slope across is none: a skinny is narrower than the 0.3 and 0.45 m
     the slopes are measured over, and measured past its edges it read as a 35 degree bank.
  2. Only the wave is pumped (`f.pump`); a ramp's down slope is not a roller.
  3. **Onto timber from beside it, any rise is its edge, however low**: over `STEP_MAX` a wall,
     under it a kerb. Without this the foot of a ramp met from the side (3 to 7 cm) was taken for
     a slope and threw the board a metre up (a few centimetres in one step is metres per second:
     the lesson of the bridge decks again). A board in the air that meets the edge below its top
     has hit it just the same (it was 40 m/s of launch), and one that crosses the edge above its
     top simply has the deck under it now.
  4. **A wall has a direction**: what counts is the speed into it (`skillWall`), as with a trunk.
     Over `CRASH_TREE` 3.2 m/s into it is a wipe-out (`rock`), under `GRAZE` 1.2 the board slides
     along and is turned away, between them it bounces. Before this, brushing the side of a
     skinny while running alongside it (having just fallen off it) was a wipe-out at any speed.
  The rest is the engine's own: off the side is a fall to the ground (under `MIN_AIR_SPEED`
  2.2 m/s the board is simply put down there, as off a bridge's side).
- **How they ride** (`tests/skills.test.mjs`, every feature at 3, 5 and 7 m/s on and off the line; figures in `docs/measurements.md`, "Skills features: how they ride"): no fall, no wipe-out, the drop lands under `CRASH_IMPACT`, nothing sent at them from any side is thrown, and the autopilot and friends never touch timber.
- **Everything else keeps off**, each through its own one line: `forest.js` (no trunk within
  1.2 m of the timber or of the lanes kept clear 7 m before and 8 m after it, `skillDistance`; no
  bush within 2), `groundcover.js` (nothing on them), `fauna.js` `noGo` (no fleeing step onto
  timber, `skillTimber`), `passersby.js` (nobody steps aside onto timber: their lanes reach
  4.2 m out; no post within 6 m, which `skillplan.js` already sees to by keeping 24 m from the
  posts). The sign: a brown SKILLS panel with a seesaw on it ("SIDE LINE", "RIDE OR PASS"),
  1.8 m off the centre line on the feature's own side, `SKILL_SIGN_LEAD` 15 m of trail before it:
  the sixth column of the sign atlas's second row (the last of `TUT_KINDS`; the Sidewinder's
  trailhead sign has the cell above it), listed by `skillSigns`,
  not in `trailSigns`; its post is the `Skills`' own collider (`skillCollide`, cause `sign`),
  not `signCollide`'s. `onDeck` is true on their planks (not a log), so the bridge thump sounds.
- **The search is cheap, what it asks of the rest is not.** A slot is laid out the first time
  anything asks about it (a forest cell, the surface under a wheel), in that frame. Every site is
  tested every 2 m first and every quarter metre after (the same tests in another order, so the
  same answer): a slot's whole search is under 10 ms in Node, where testing every quarter metre
  from the start was 60 for a slot with no room. What is left (20 to 60 ms for some slots,
  about 10 as a rule) is other records being made for the first time a little earlier than the
  game would have made them: a bridge's span two slots on (36 ms), a ranger's post (30 to 40).
  Not measured in a browser.
- **A wipe-out at one.** The friends come back along the trail and stand by on the tread; they do
  not go to a rider lying beyond the timber (tested at every feature: nobody crashes, nobody on
  timber, both stopped within 14 m). **The ragdoll falls through the timber**: `ragdoll.js`
  lands on `groundHeight` (as it does through a bridge's deck), so a rider who comes off on top
  of a skinny ends up lying under it. Seen in a screenshot; not fixed.
- **Module cycle.** `land.js` imports `skillplan.js`, which imports `land.js`, `passersby.js` and
  `fauna.js` (which import `land.js`): all used at call time only. A top-level `const` in any of
  them computed from another's export would fail on import, loudly, in every test.
- **Look.** Fresh-sawn timber, a good deal paler than the bridges (`TIMBER` in `skills.js`;
  the same material, tinted): a weathered plank under the trees was the colour of the forest
  floor. A short peg with an orange top stands either side of each way on (looks only). Cost on
  Low (software GL, solo, shadow pass included, with and without `skills.group`): seen from the trail 14 m before it, a seesaw +6 draw calls and +1.3k triangles, a skinny +4 and +1.9k, a drop +4 and +2.4k, a log ride +4 and +2.0k, a wave +4 and +4.3k (two instanced meshes, boxes and logs, each drawn again into the shadow map; a seesaw's plank is a third); its sign +3 or 4 calls and under 60 triangles. Nothing when none is within 230 m. Whole frames there: 126 to 194 calls, 0.54M to 0.95M triangles. `surfaceHeight` costs what it did (one comparison on the tread; beyond 2.5 m a slot lookup, 0.07 microseconds).
- Tests of "the side is a wall" must look at how tall the side is THERE; a test must not ask for a least landing impact. Lessons from building it (history): `docs/lessons.md`, "Trail skills features".
- Not checked on a phone: whether a 0.6 m line can be held with a thumb stick (the test rider
  holds it; the drop and the wave are wide for that reason), frame rate, the plank thump. Not
  built: a dirt spur painted from the tread to each (it needs `out.d` and the terrain shader;
  the sign, the pegs and the bare lanes are what there is), a toast for riding one clean, the
  friends or anybody else riding them, a ragdoll that lies on the timber.
