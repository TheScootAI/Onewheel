# Pile-ups

The owner (2026-12-02), having asked "when riders fall and another rider runs into them or their board, it should
cause a fall": "Build it on the main game and it is if anyone falls and anyone else hits that player or board, they
go down too. Anyone could hit anyone...it can be funny actually. Should have dialogs for it as well."

"Anyone" is the player and the friends (up to two), every pair, both ways: a friend into the fallen player, the
player into a fallen friend, a friend into the other. One who goes down in a pile-up is a hazard at once, so chains
happen. **Not the trail traffic** (hikers, bikers, other onewheelers, the ranger's truck): they stay "never solid,
never in the way" (`traffic.md`), and nobody trips over them.

## The rule (`src/pileup.js`, headless; `tests/pileup.test.mjs`)

- A rider is a hazard while its `BoardSim` is `crashed`, until it is back on the board (`respawn`, `place`, `reset`
  clear `crashed`, so a Start-at, a reset, the ambulance's end of ride and getting up all end it for free). Read
  from the sims every step, never from crash events.
- Its shapes on the ground: the riderless board, a capsule along its nose (`BOARD_HALF` 0.375 m either side of its
  centre: the pads' `PAD_Z` 0.245 plus 0.13 of bumper, from `rider/dims.js`; `BOARD_R` 0.14 m thick), and the body,
  a disc of `BODY_R` 0.45 m round where it lies. In the game the body is the ragdoll's pelvis (`rider.root.position`,
  passed in by `main.js pileUps()`); headless, and for the body's velocity always, a deterministic stand-in: it
  leaves the board `BODY_AHEAD` 0.35 m ahead at `BODY_CARRY` 0.75 of the board's velocity and slides to a stop at
  `BODY_DECEL` 7 m/s² (from 8 m/s: 4.6 m on). The ragdoll moves once a frame, after the fixed steps, so its
  position is never differenced for a speed.
- An upright rider is a capsule round its board (`BOARD_HALF`, `RIDER_R` 0.22 m: feet and shins over the rails).
  Overlapping either shape of anyone else who is down, **closing on it at `PILE_V` 3.0 m/s (6.7 mph) or more**
  (its velocity minus the shape's, along the line between the nearest points), it goes down:
  `sim.crash('pileup', its own speed)`, `sim.pileInto` = whom it hit (`'player'` or a friend's slot). Its board then
  keeps `KEEP_V` 0.4 of its speed (stopped short by what it hit); the body is thrown first, at the full speed, and
  goes over them (`rider.startFall` treats `pileup` like hitting something solid).
- Under `PILE_V` it is a nudge and nothing happens (a friend creeping past at `V_PAST` 2.4 m/s, pulling up beside you,
  a graze along a body). A wheel more than `CLEAR_H` 0.4 m above the fallen rider's ground hops over them.
- Only while riding (`main.js`: not on the title screen's autopilot backdrop, not while the ambulance has the ride);
  `?pileup=off` turns it off for comparing. Friends still steer round fallen riders either way.
- `PILE_V` was 4.0 at first (above `V_RETURN` 3.6, a friend coming back to you), but a friend following 3.5 m behind
  the player at 15 mph when they fell then braked and rode right through the body at 3.5 m/s with nothing happening.
  Returning friends reach the body slowly (they ease to their stand-off), so 3.0 is safe for them (the test rides it).

## What it costs (health, ambulance, segments)

- Health (`health.js`): `CAUSE_FACTOR.pileup` 0.8 (`DAMAGE_FACTOR` in `pileup.js`): slapstick, someone soft to land
  on, so a little less than an ordinary fall at that speed (20 mph: 19 points, against 24). The speed table is
  unchanged, so the 5 to 7 falls at 15 to 20 mph stay. On the Ride over screen it is "a pile-up"; the HUD says
  "Pile-up! Ran into a fallen rider" and toasts "Pile-up! Into HowLau" (the player) or "Gent piled into you".
- The ambulance comes only when a fall empties the meter (reason `'health'`), never for this cause alone.
- A pile-up is a fall like any other: segment timing counts the time (`respawned`), `respawn()` rules are unchanged.

## Friends (`rider/buddy.js`)

- `separate()` pushes apart riders who are up only. Someone down is neither pushed nor pushes: riding into them is
  a pile-up, not a slide past (before, a friend was slid round a fallen player's board).
- Riding round someone who is down (`Buddy._avoid`, `hazards` from `pileup.hazardsFor`, set by `Friends.step`): from
  `AVOID_LOOK` 30 m ahead a friend steers its side out past them (`PASS_CLEAR` 0.35 m beyond each shape, the far
  side of the line from where they lie) and from `AVOID_SLOW` 12 m it creeps by at `V_PAST`. Whether it sees them
  is decided once per fall, on its own seeded stream (`pileRng`, so the planned falls and easing off do not move):
  not when they were nearer than `REACT_T` 0.9 s of its speed (at least `REACT_MIN` 3 m) when first in view, and
  `P_MISS` 0.2 of the other times (not looking). One that did not see them rides its usual line and may go down
  on top of them. Coming back to a fallen player (`return`) always sees them unless too close, and slows by itself.
- Friends' own "never bail" rules (ruts, fords, wobble) are unchanged: this is one new cause that can drop a friend.

## Planned falls wait for the player (`Buddy._fallFair`)

A friend's scripted falls (`FALL_EVERY`, 80 to 210 s) were the main source of pile-ups, and unfairly: at 20 mph the
friends lead by 4 to 5 m (closer at speed), so a planned fall there was ridden into about 0.6 s later, under anyone's
reaction time (12 player pile-ups in 40 minutes at 20 mph, 60% of friend falls ahead). Now a due planned fall waits
(`nextFall` stays due) while the player is behind and would reach the spot in under `FALL_CLEAR` 2.5 s at their
speed (trail metres between them over the player's speed). It is never skipped: after `FALL_DEFER` 20 s of waiting
it goes as soon as the player is `FALL_CLEAR_MIN` 1.5 s back, never nearer. A friend behind or beside the player
falls at once. Time, not metres: 25 m is 6 s at 10 mph but 2.8 s at 20. Every other fall (a landing, a rut, any
pile-up) is as before, and a player who rides into someone they could see for a while still goes down.

## How often (measured headless, `tests/pileup-crew.mjs`)

Autopilot player and two friends with their planned falls, 5 minutes from eight starts along the trail (40 minutes
per speed). The autopilot never steers round anybody: an upper bound for a player who does. Pile-ups, and when the
player would arrive at each planned friend fall (trail gap over the player's speed at the moment it fell):

| mph | friend falls | pile-ups | player would arrive in | with a forced player fall a minute (40) |
| --- | --- | --- | --- | --- |
| 10 | 0 (they ride ahead and wait) | 0 | - | 0 (1 friend fall) |
| 13 | 9 | 0 | 5.0 to 23.4 s | 1 friend into the player |
| 15 | 12 | 1 player into a friend (reached 3.2 s after the fall) | 2.1 to 19.6 s (one with the player beside) | 2 friends into the player |
| 20 | 16 | 0 | all with the player beside or ahead (one unplanned 'landing' 0.1 s ahead) | 1 player into a friend, 1 friend into the player |

Before the rule, at 20 mph: 12 player-into-friend and 2 friend-into-friend from 19 friend falls, reached 0.01 to
1.6 s after (about 0.6). At 15 mph: 4 player-into-friend, reached 1.6 to 3.2 s after. Pinned by
`tests/pileup.test.mjs` (no planned fall under `FALL_CLEAR_MIN` s ahead of the player at 15 and 20 mph; the rule's
cases; a body seen 6 s ahead is still ridden into).

## Dialogs (`chatter.js`, recorded 2026-12-02)

Three roles, `PILEUP_EVENTS`, not in `EVENTS` (every character must have every `EVENTS` line recorded):

- `pileHit`: the one who rode in, lying on top of them (said while down, like `selfFall`);
- `pileHurt`: the one who was down and got hit (said while down);
- `pileLook`: a friend still up, neither of the two.

A friend rode in: they say `pileHit`, then (`P_PILE_TWO` 0.6) the one they hit says `pileHurt` if a friend, else the
other friend `pileLook`. The player rode in: the friend they hit says `pileHurt`, then the other friend `pileLook`
(else an ordinary `otherFall` about the player). The player's own character only makes its `ouch`, as for any fall.

The words are `PILEUP_LINES` in `chatter.js` (three per role for each of the nine riders with a voice; `pileupLines(c)`
gives them in recording order). **Recorded** (2026-12-02, one more eleven_v4 take per rider, each rider's own
ElevenLabs voice, appended to the sprites: `docs/voices.md`, "Pile-up lines"), so a pile-up now says these and not the
`alt` fallbacks. `tools/voices.mjs` puts them in each rider's `SCRIPTS` right after the first 53 conversations
(`CONVO_FIRST`), which is where they sit in the sprite; anything recorded later comes after them. Two lines changed
to what was said: Rootbeer's "Ugh! Ow! Little help here, buddy?" (a groan first) and Ranger's `pileLook` order (his
take said "Riders stacked like cordwood." first). A bank without them (a sprite that has not decoded yet, an old
`voices.json`) still falls back to the `alt` lines, never to an unrecorded one (`tests/pileup.test.mjs`).

## Not verified

The feel (no GPU here): how a ragdoll piling onto another looks, whether 0.6 s at 20 mph is funny or annoying, and
that the real ragdoll's resting place matches the stand-in closely enough for the friends' line round it.

Moved from CLAUDE.md 2026-12-03, full text: Must not break: decided in `pileup.js` only, from `sim.crashed` each step (`PILE_V` 3 m/s; friends creep past under it, `V_PAST`); health as a fall (x0.8), never the ambulance alone; planned falls wait (`FALL_CLEAR`); lines recorded (`PILEUP_LINES`).

## Rules that must not break (moved from CLAUDE.md)

Must not break: decided in `pileup.js` only, from `sim.crashed` (`PILE_V` 3 m/s; `V_PAST`); health as a fall (x0.8), never the ambulance alone; planned falls wait (`FALL_CLEAR`).

### As CLAUDE.md had it (shortened there 2026-12-04, verbatim)

(the owner: "Build it on the main game and it is if anyone falls and anyone else hits that player or board, they go down too. Anyone could hit anyone...it can be funny actually. Should have dialogs for it as well.") Not trail traffic. `src/pileup.js`, `buddy.js` `_avoid`, `chatter.js`; `tests/pileup.test.mjs`.
