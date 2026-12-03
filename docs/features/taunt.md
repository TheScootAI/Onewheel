# The taunt: race mode

The owner (2026-12-02): "And I want a way to taunt the friends. L1 on the controller should give them a verbal taunt and
then they will ride more aggressively and it will feel more like a race. Press it again to verbally move back to a friendly
pattern."

"Friends, not a race" stays the default: race mode is only ever on because the player pressed the taunt, every new ride
starts friendly, and no timer, positions or score are added.

## The button

- Gamepad **LB / L1** (standard index 4; L on a Nintendo pad) while riding: `padnav.js` ACTIONS.riding `lb: 'taunt'`. It is
  the press edge input.js already sends for every button (`pad:lb`, once per push; holding it does nothing more). The
  menus keep LB / RB for their steps; RB riding is the held look-behind (jump is A / R2). **G** on the keyboard (`input.js`). No touch
  button (the phone screen has no room).
- `main.js doTaunt()`: only while riding, never while the ambulance has the ride, and **Solo does nothing at all** (no
  toast, no sound, no rumble: `Taunt.press` in `buddy.js` returns null with no friend along). A second press within
  `TAUNT_DEBOUNCE` 0.5 s is ignored (a bouncing bumper, a double tap).
- Each toggle: `friends.setMode('race' | 'friendly')`, a toast "Game on! Friends are racing" / "Friends are friendly
  again" (1.8 s; a spoken line's subtitle replaces it, `hud.toast`), one short double-tap rumble (`rumble.js`
  EFFECTS.taunt, 70 + 50 + 60 ms, so it is short like every send), and the lines below.
- While racing the TOP / BEST line ends in `· RACE` (`hud.race`). Checked at 844 x 390 (Skyline, a two-line subtitle up:
  clear of it) and in Redwood with the speed picker (clear). At heights under 340 px in Redwood that line is hidden
  (`body.easy .meta .top`), so there it is the toast only.
- The mode lives in `friends.js` (every slot, riding or empty, so a friend picked later rides in it). `place()`, a
  respawn and Resume keep it. Friendly again on every new ride: Ride from the title screen,
  Ride again, a Start-at pick while paused (`resetTaunt()`), and when the friends are set to Solo. Never saved.
- `window.__tf.taunt()` presses it (debug).

## How racing friends ride (`rider/buddy.js`, "race mode")

`buddy.mode` is the switch and `buddy.race` (0..1) eases toward it, in over 1.25 s and out over 2 s (`RACE_RATE`), so
neither way is a lurch. Everything is blended by `race` or gated on `race > 0`; with the mode never toggled the friends
ride bit for bit as before (five rides, autopilot player, planned falls on, hashed at 575933e: `tests/taunt.test.mjs`).

**Racing, not pace-matching (2026-12-03).** The owner: "We also need to work on the other riders when we taunt. They just
seem to match my speed. We were going 20 together and then I floored it and they just stayed right in front of me at the
same distance. They need some racing logic if we can." The cause: the first race mode held the closest lead (4 / 5.1 m) at
`pv + clamp(-err * 0.55, -RACE_BACK, RACE_SURGE)`, the player's speed plus a spring to that spot, so whatever the player did
the friends did too. That is gone (`RACE_SURGE`, `RACE_BACK` removed). Now:

- **Flat out, whatever the player does.** Once eased in, the target speed is `_raceMax` (from `V_MAX` 12.2 m/s toward
  `V_RACE` 13.0, 29.1 mph, never within `NOSE_MARGIN` 1 mph of the nosedive speed here or up the climb in the next 20 m),
  then held by the trail only (`_raceSpeed`, below). No player's speed in it, so a friend in front pulls away from a slower
  player and a faster one reels it in; a friend behind comes by as soon as it can. No lead to hold, no `FOLLOW_GRACE`, no
  rubber band. Pinned: in front, the friends' ride is identical to the last bit whether the player holds 20 or floors it.
- **The player's speed still counts in four local places**, none of them a pace: coming by the player round a bend within
  `RACE_NEAR` (6 m ahead to `follow` + 4 behind) at the player's speed plus `RACE_PASS` 2 m/s at the least, or as fast as
  `A_CATCH_RACE` 4.2 m/s^2 allows (friendly `A_CATCH` 3, plus 1); the single file rules (a brush run, a deck, a boulder
  garden, `roomToPass`: nobody passes there); far out of sight in front (`RACE_AWAY` 250 to 400 m: it eases to no more than
  the player's speed, so it does not ride out of the world; it is never brought back); and `RACE_BLOCK` below.
- **Defends without boxing in.** Just in front (1.5 to 8 m) of a player who is closing, it moves up to `RACE_BLOCK` 0.35 m
  toward their line, never more than `RACE_BLOCK_MAX` 0.5 m across the centre: the other half of the tread stays open.
  Measured (one racing friend set 5 m ahead, 30 s): a 29 mph player from z 3000 is past it 61% of the time with the block,
  62% without; nearest 1.25 m (`RIDER_SPACE`), no hits, no falls. So it boxes nobody in, and it is a gesture more than a
  defence: what holds a faster player off is the friend's own speed.
- **Its own corner law.** Flat out, physics.js `bendSpeed` (which only slows for bends under 15 m) let a friend run wide
  off a bridge's side and into a brush run's bushes. `raceBend`: every bend in the next `RACE_SEARCH` 45 m at
  `RACE_GRIP` 4.6 m/s^2 of sideways pull at most, braked for at `RACE_BRAKE` 2 m/s^2; over a short bridge it comes in to
  the middle (`spanHold`, within 0.3 m) at no more than `V_SPAN` 9.8 m/s (22 mph). Berms: a bermed bend's limit is
  `RACE_BERM` 10% higher per metre of wall.
- **Nobody is waited for.** No pulling over (`wait`), no easing off for a slow player, no yields, no standing at a steep
  drop's lip (they roll it at `V_ROLL`, `steepSpeed`).
- **Left far behind** (`TOO_FAR`): put `RACE_LOST` 300 m back, still chasing, never handed the front (friendly: put in front).
- **Toggled back**, a friend way up the trail does what friendly does that far ahead: pulls over and waits. Its target
  falls at `RACE_COOL` 2 m/s^2 at most (`coolV`), so it rolls to a stop, it does not stand on the brake (5.4 m/s^2
  without it). Only more than `RACE_NEAR` in front of the player, never over its own speed nor `trailSpeed`, and cleared
  when the player falls: next to the player every friendly rule has its way at once.
- **What does not change:** slow places (ford, boulder garden, split, ruts, steep drops and grand hills: `steepSpeed`,
  `rutSpeed`, `slowSpeed`), single file, decks, brush runs, water, riding round anyone down (`_avoid`), riders solid
  (`separate`, `RIDER_SPACE`), the pile-up rules (`pileups.md`), the friends' "never bail" switches, the planned falls' timer.
  Pushback and the buzz are the board's: `overload` is cleared every step, so they never nosedive; the cap keeps them out
  of nosedive territory.
- **Pauses** while the player is down (`player.crashed`: they come back to check on you, `return`, as always) and while
  the ambulance has the ride (`friends.raceHold`, set every tick in `main.js`), easing back in after.

### Numbers (headless, `tests/pileup-crew.mjs`: autopilot player, two friends, from z 420, no planned falls)

The owner's report replayed: the player at 20 mph for 20 s, then flat out (25 mph, Redwood's cap; the autopilot averages
about 23 with the bends). Gaps in metres of trail, friend 0 / friend 1.

| | 4 s | 20 s (at 20 mph) | 30 s | 44 s (floored) |
| --- | --- | --- | --- | --- |
| friendly (unchanged) | 10.4 / 13.1 | 5.0 / 4.7 | 1.0 / 4.3 | 3.3 / 4.3 |
| race, before | 3.8 / 5.3 | 3.3 / 4.4 | 2.4 / 4.3 | 3.3 / 4.4 |
| race, after | 20.9 / 24.0 | 65.3 / 71.8 | 68.0 / 76.5 | 82.0 / 94.0 |

Before, the racing friends sat 3 to 4 m ahead at whatever speed the player rode (exactly the report). After, they are at
28 mph within 4 s and keep pulling away from a floored player (27 to 28 mph on the straights against the player's 23 to 25;
they lose some in the bends, which they take at `RACE_GRIP`). From 30 to 34 m behind a 25 mph player on open trail (z 3000,
17000) they come by within about 25 s and are 20 m and more ahead by 48 s, never through the player, nobody down. From
z 420 they meet the flow section (z 522 to 774) as they close: its 1.4 m walls leave no room beside the tread
(`roomToPass`), so they ride behind through it; at 48 s one is 21 m ahead, the other level. Passing on the other side
when its own has no room was tried and dropped: from z 17000 it helped (+56 m against +29), from z 420 it hurt (+9 against +21).

### Planned falls in a race

A racing friend is usually well clear of the player, so `_fallFair` (`pileups.md`) lets its planned falls happen as in
friendly riding; one that falls up the trail is then a body in the player's way like any other (a pile-up if ridden into).
Only while it is within `FALL_CLEAR_MIN` of the player's speed (just passing, or being passed) is a due fall deferred. Measured over
4 minutes from z 420 (falls on): 13 mph, racing 2 friend falls (friendly 0); 20 mph, racing 1 (friendly 1); no pile-ups.

## What is said (`chatter.js` "the taunt", text in `tools/voices.mjs` TAUNT_LINES)

On each toggle the PLAYER's character says `tauntOn` (to race) or `tauntOff` (back to friendly), then each friend on the
ride answers once (`tauntOnReply` / `tauntOffReply`), the first 0.6 s and the second 1.4 s after the toggle, each waiting
its turn (one speaker at a time). Priority `P_TAUNT` 1.2: above the chat (it cuts a conversation off), under a steep
drop's talk, a trick, water and a fall. A new toggle replaces any taunt lines still waiting. The player's character
speaking these is one more exception to "the player only makes noises" (with the catch phrase, the rut song and
conversations).

**Recorded (2026-12-03).** Three variants per character per event for all nine riders: `TAUNT_LINES` in `tools/voices.mjs`
(also appended to each rider's `SCRIPTS` after the Bart conversations, in the sprites, in `voices.json`; batch log in
`docs/voices.md`). A bank without them (a rider with no entry) queues nothing at all: no line, no subtitle, no
conversation cut off, no random draw (`_taunt` checks the bank first). The toast and the marker show the state meanwhile.
Lines are written for any pairing and one or two friends (no names, no "you two"), in each character's voice from
`voices.md`'s Cast; Trooper "insists it is not a race".

## Unverified

How it feels (whether racing friends now feel like a race, or simply vanish up the trail at 13 to 20 mph); a real pad's L1 (any standard-mapping pad has it at index 4); the rumble; how the recorded lines sound (nobody has heard them on a device).
