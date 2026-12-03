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
ride bit for bit as before (fingerprint of six rides, autopilot and `hold`, planned falls on, identical before and after).

- **They hold the front.** Their lead is the closest one whatever the speed (`leadAt(lead, 1)`: 4 and 5.1 m), and their
  speed is the player's plus what closes on that spot: `pv + clamp(-err * 0.55, -RACE_BACK 2.5, RACE_SURGE 2.2)`, in
  place of their own pace (which at 13 mph carries them 50 m off and makes them wait).
- **They re-pass.** Passed, there is no `FOLLOW_GRACE`: a `follow` heads straight back for its spot at up to
  `RACE_SURGE` over the player (friendly: `V_DRIFT` 1.5 after 10 s). `LEFT_BEHIND` chases are as before (`V_CHASE`).
- **Nobody is waited for.** No pulling over (`wait`), no easing off for a slow player, no oblivious, no yields
  (`YIELD_EVERY`), and no standing at a steep drop's lip (they roll it at `V_ROLL`, as a follower: `steepSpeed`).
- **Faster.** Their ceiling rises from `V_MAX` 12.2 m/s (27.3 mph) toward `V_RACE` 13.0 m/s (29.1 mph), never within
  `NOSE_MARGIN` 0.45 m/s (1 mph) of the nosedive speed of their own board here or on the steepest climb in the next 20 m
  (`noseSpeed`: 30 mph flat, 28 up a 10% climb, where `V_MAX` holds; 32 down, where `V_RACE` holds). Why 29: a friend at
  27 can never re-pass a player holding 27 to 29.9 (the last of the buzz before the nose drops), and 29 leaves a mile an
  hour under the flat nosedive. Pushback and the buzz are the board's: friends have `overload` cleared every step, as
  always, so they never nosedive; the cap is what keeps them out of nosedive territory.
- **Berms harder.** A bermed bend's speed limit (`bendSpeed`) is `RACE_BERM` 10% higher per metre of wall (the walls are
  0.75 to 1.4 m: 7 to 14%). There is no separate pump: the bend limit is what holds them back in a pump track.
- **What does not change:** slow places (ford, boulder garden, split, ruts, steep drops and grand hills: `steepSpeed`,
  `rutSpeed`, `slowSpeed`), single file, `roomToPass`, decks, brush runs, water, `A_CATCH` passing round a bend, riding
  round anyone down (`_avoid`), the pile-up rules (`pileups.md`), the friends' "never bail" switches (ruts, fords,
  wobble), and the planned falls' timer.
- **Pauses** while the player is down (`player.crashed`: they come back to check on you, `return`, as always) and while
  the ambulance has the ride (`friends.raceHold`, set every tick in `main.js`), easing back in after.

### Planned falls in a race

A racing friend rides 4 to 5 m in front, under `FALL_CLEAR_MIN` (1.5 s of the player's speed) at anything over 3 m/s, so
`_fallFair` (`pileups.md`) defers a due planned fall for as long as it holds the front: in the measurements below no
racing friend had a planned fall at all. That is the pile-up rule doing its job (a fall 4 m ahead is under anyone's
reaction time); the falls come back as soon as the player drops back, falls, or the race is called off. If the owner wants
racing friends to crash now and then, the lever is a race-only fall that waits for a gap (not in this change).

## What is said (`chatter.js` "the taunt", text in `tools/voices.mjs` PENDING_TAUNT)

On each toggle the PLAYER's character says `tauntOn` (to race) or `tauntOff` (back to friendly), then each friend on the
ride answers once (`tauntOnReply` / `tauntOffReply`), the first 0.6 s and the second 1.4 s after the toggle, each waiting
its turn (one speaker at a time). Priority `P_TAUNT` 1.2: above the chat (it cuts a conversation off), under a steep
drop's talk, a trick, water and a fall. A new toggle replaces any taunt lines still waiting. The player's character
speaking these is one more exception to "the player only makes noises" (with the catch phrase, the rut song and
conversations).

**Not recorded yet.** Three variants per character per event for all nine riders are written in `tools/voices.mjs`
`PENDING_TAUNT` (not in `SCRIPTS`, so a rebuild still matches the takes there are). Until they are recorded and appended
(the voices skill, `voice_add.mjs append`, then move them into the scripts after the tail of the day) a toggle queues
nothing at all: no line, no subtitle, no conversation cut off, no random draw (`_taunt` checks the bank first). The
toast and the marker show the state meanwhile. Lines are written for any pairing and one or two friends (no names, no
"you two"), in each character's voice from `voices.md`'s Cast; Trooper "insists it is not a race".

## Measured (headless; `tests/pileup-crew.mjs` autopilot, planned falls and pile-ups on)

8 starts (z 420, 4300, 8200, 12100, 16000, 19900, 23800, 27700) x 5 minutes per row, both friends, from 10 s in. Gap in
metres of trail, + ahead of the player.

| mph | mode | ahead | mean gap | mean abs gap | within 15 m | top speed | friend falls | pile-ups |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 13 | friendly | 90% | +46.0 | 47.5 | 19% | 26.5 mph | 5 (planned) | 1 |
| 13 | race | 100% | +4.1 | 4.1 | 100% | 15.3 mph | 0 | 0 |
| 20 | friendly | 65% | +0.1 | 5.5 | 95% | 26.5 mph | 12 (11 planned, 1 landing) | 0 |
| 20 | race | 100% | +3.6 | 3.6 | 100% | 21.9 mph | 0 | 0 |

The test (`tests/taunt.test.mjs`) asserts the mean ABSOLUTE gap is smaller racing and the share in front at least as big
(and over 75%), at 13 and 20 mph from two starts. The signed mean at 20 mph goes UP (+0.1 to +3.6 m): friendly friends
at 20 mph are already close but behind a third of the time; racing ones are never behind.

Over the cap: an autopilot does not push them there. The test that binds puts each friend 60 m behind a player holding
25 mph on three stretches (a mountain, rolling trail, z 21000): they surge past 27.3 mph, never over `V_RACE` and never
within `NOSE_MARGIN` of the nosedive speed, no falls.

Unplanned falls, the `hold` player (holding the speed except 12 mph in fords, ruts, gardens) over the whole trail, planned
falls off (`friends.md` "Left behind"):

HOLD_TABLE

## Unverified

How it feels; a real pad's L1 (any standard-mapping pad has it at index 4); the rumble; whether a racing friend 4 m ahead
at 25 mph and more reads well on the phone; the lines (not recorded).
