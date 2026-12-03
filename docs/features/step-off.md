# Stepping off at a stop, and the quick stop

The owner (2026-12-03): "Is it possible that when a rider stops he steps off the board and the board drops to it's
resting position. They can keep their rear foot on and take the other foot off and put their hands on their hips? Or
maybe there is a button to do it, which would allow us to try to perform a quick stop. and then when I press forward he
puts his front foot back on and goes."

Both, for the player; the step-off alone (a look) for the friends. Redwood and Skyline alike.

## What happens

- **By itself**: stood still (under `V_STOP` 0.3 m/s, on the ground, no stick past 0.15, no steering past 0.3, jump not
  held, not down, getting up, respawning or with the ambulance) for `DWELL` 0.8 s, the rider takes the **front foot**
  off (the nose foot: the left for a regular rider, the right for a goofy one, by the pose solver's mirror) and puts it
  on the ground beside the raised nose on the toe side, puts **both hands on the hips** (elbows out), and the board
  settles **onto its tail** at the Workshop's resting angle (`workshop.js` `restAngle`, computed once for the riding
  board: the rear foot stays on the tail pad and goes down with it). Eased over `OFF_T` 0.45 s (the foot goes across
  first, then down, with a 13 cm lift, so it clears the deck).
- **Back on**: any riding input (stick either way, steering, jump), the button, rolling off faster than `V_GO`
  0.6 m/s or leaving the ground. The board gets the input the same step as ever (the step-off never touches what the
  physics is given); only the foot is still on its way back, over `ON_T` 0.3 s.
- **The button** (gamepad X / Square, key X; no touch button: on a touch screen it is automatic only):
  - moving, on the ground: a **quick stop**. The board brakes hard to a standstill (below), then the rider steps
    off at once (no dwell). The button again, or a fresh push of the stick toward the way of travel past 0.5, calls the
    stop off and rides on; leaning back keeps braking;
  - stopped: off at once; off: back on;
  - in the air: nothing.
  A stick already held when the button is pressed (W held on a keyboard while tapping X) does not count as a push
  until it has been back to the middle once (`armed`), so the stop still happens.

## The quick stop's numbers (physics.js `QS_*`)

While `sim.quickStop` is set (main.js copies `stepOff.braking` every tick, before the physics steps) and the wheel is
on the ground, the lean's traction demand is replaced by a brake of `quickBrake(sa)`: `QS_BRAKE` 4.4 m/s^2 (the motor's
`A_PEAK`) from `QS_FULL_V` 8 m/s (18 mph) up, tapering (smoothstep from 0.5 m/s) to `QS_SOFT` 2.0 near a standstill.
Rolling resistance and drag come on top as always. Measured on the trailhead (`tests/stepoff.test.mjs`):

| From | To a stop | Peak deceleration |
| --- | --- | --- |
| 25 mph (Skyline) | 2.88 s | 6.27 m/s^2 (the first moment: 4.4 + drag + rolling) |
| 22.8 mph, in pushback | under 3.2 s | (it just brakes: pushback eases off) |
| 24 mph (Redwood) | 2 to 3.2 s | |
| 12 mph | 1 to 2.4 s | |
| 18 mph in the game (`__tf.run`, autopilot line) | 2.38 s | |

- It is the motor braking, so it is within `-A_PEAK` with the slope's hold: down a steep it stops more slowly, up one
  more quickly. It never falls by itself: the brake replaces the lean, overload drains (it counts as easing off), a
  speed wobble in progress counts as saved (`SW_EASE`'s rule), and nothing about it reaches `crash()`.
- The rider is seen leaning back (`QS_LEAN` 0.6 of full, fading out between 3 and 0.5 m/s so the standstill hold
  catches the board) and under `QS_END` 0.3 m/s the board is held still (no rolling back the other way).
- Riding switch it is mirrored like every other law (`sw = travelSign`); the switch stop is within 0.25 s of the
  forward one at 5 m/s.
- With `quickStop` false the step is arithmetically what it was (the friends' hashed rides in `tests/taunt.test.mjs`
  and `tests/buddy.test.mjs` are unchanged; `physics` and `jump` pass as before).

## Code

- `src/rider/stepoff.js` (no three.js, no DOM): `StepOff` (`state` 'on' / 'stopping' / 'off', `w` 0..1 eased,
  `braking`, `press()`, `reset()`, `enabled`) and `STEP` (the constants above). One per `Rider` (`rider.stepOff`).
- `src/main.js` `tick()`: steps the player's from the input it is about to hand the board (`inp`: the sticks, or the
  autopilot), with `enabled` only while riding (the title screen's backdrop never steps off) and `busy` for a fall,
  getting up, respawning and the ambulance; sets `sim.quickStop`; then `poseBoard(board, sim, rider.offW * REST)`.
  Paused, dt is 0: it stays as it was. `doStepOff()` is the button (`'stepoff'` action, `pad:x` riding). `REST` is
  `restAngle(board).angle` once at boot. Debug: `__tf.stepOff()` presses the button; `__tf.rider.offForce = 0..1`
  poses it without waiting.
- `src/rider/physics.js`: `quickStop`, `QS_BRAKE`, `QS_FULL_V`, `QS_SOFT`, `QS_LEAN`, `QS_END`, `quickBrake`.
- `src/rider/board.js` `poseBoard(board, sim, rest)`: `rest` rad more nose-up about the axle (0 riding).
- `src/rider/rider.js` `_solve` (all by `offW`, 0 riding, so the riding pose is bit for bit as before): the nose ankle
  and foot (`OFF_FOOT` x -0.2, z 0.36 in the base frame, 0.45 rad toward the nose, on the ground under it from
  `sim.slope` / `sim.cross`), the hips 3 cm lower, 6 cm toward the toes and 5 cm forward, the spine half as bent,
  then the whole body lowered if either leg would be stretched past `OFF_REACH` 98.5% of its length (any character's
  proportions), the hands to the sides of the pelvis (`rC` 0.17 m, 9 cm up the spine, 3 cm forward) with the elbow
  poles out and back, the riding-straight motion (`idle.js`) scaled by `1 - w`. A goofy rider's `_ms` copies
  `slope` and `-cross`. `startFall` and `endFall` reset it; `offW` is 0 in a fall.
- `src/rider/friends.js` `update()`: each friend's own `StepOff` from their board (`sim.thr`, `sim.steer`,
  `sim.jumpHeld`), never the button, never while peering down a steep drop (`peer`), only while riding
  (`stepOffOn`); `poseBoard(..., r.offW * this.rest)`. Read only: nothing goes back into `buddy.js`, so their
  riding and timing are exactly as without. A friend waiting for the player (lead, stopped) steps off about a second
  after stopping, and steps back on as soon as their own lean starts the board (the foot follows for 0.3 s while
  they already roll).
- Input: `input.js` key X -> `'stepoff'`; `padnav.js` `ACTIONS.riding.x`, `controlsHelp` (pad, keys, touch rows).
  `index.html`: the desktop hint (`X stop`), the Settings step's key and touch rows (folded into existing rows: the
  title screen's height is unchanged). `README.md` controls table.

## Tests

`tests/stepoff.test.mjs`: the dwell and the ease; nothing while moving, holding a stick, steering, jump held, in the
air, busy or disabled; any input steps back on at once and the board moves off as from any standstill; the button
off at once and back on; a stick held through the press waits for the middle; the quick stop's state machine
(braking, then off; a push forward or the button calls it off; riding switch forward on the stick is back: still
braking; never in the air; a fall ends it); the numbers on the real board (25 mph, pushback, Redwood, 12 mph,
switch: no fall, no overload, never rolls back, held still after); then through the real pose solver, regular and
goofy, three leg lengths: legs keep their length, the nose foot on the ground ahead on the toe side, the rear on the
tail pad, hands on the hips with the elbows out, standing; and riding (`offForce` 0) the pose is exactly as before.
`tests/padnav.test.mjs` (X riding is `stepoff`, listed in every Controls group), `tests/input.test.mjs` (key X).

## Not verified here

Feel, frame rate, a real controller and touch (no GPU, no pad, no phone here). Stills: Rootbeer (regular) side on,
from behind and from the chase camera; Ranger (goofy) side on and from the chase camera; after an 18 mph quick stop.
Every ride now begins stopped, so a player who does not touch anything sees their rider (and the friends, once they
stop ahead) step off at the start line after 0.8 s.

## Rules that must not break (moved from CLAUDE.md)

Must not break: a look only (the input reaches the board the same step; friends' rides unchanged); the quick stop never falls or nosedives, mirrored by `travelSign`, never in the air; no touch button; X while riding only.
