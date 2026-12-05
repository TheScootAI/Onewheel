# Body varial: a tap of jump spins the rider to switch stance

The owner, 2026-12-05: "A quick tap of jump should do a body varial.  Body Varial: Jump flat-footed and spin your body 180
degrees in the air while the board stays put, landing in your switch stance. But to make it harder i say since you are now in
switch position the left stick should be reversed.  So you would have to press jump, while in the air reverse the left stick
to keep momentum, otherwise you go down.  Easy when standing still, harder at speed."

This settles the question `controls.md` left open ("whether a tap on plain ground should hop"): in Skyline a tap is a
varial; a hold is the preload, and its release the stand-up, the bonk or the lip hop, as before.

## What happens

1. **The tap.** The jump button (Space, gamepad A / Cross or R2, the touch Jump button; nothing new) let go on the ground
   within `VARIAL_TAP` 0.18 s of the press (wall clock: `BoardSim.clock`) is a varial, at any speed, a standstill too. Held
   longer, the preload's charge decides as before (`PRELOAD_TAP` 0.12 s is shorter: a release between 0.12 and 0.18 s with a
   sliver of charge is still a varial, the charge dropped).
2. **The spin.** For `VARIAL_TIME` 0.42 s the rider is off the deck (`sim.varial` 0..1). The board never leaves the ground and
   never turns: its heading, speed and way of travel carry on. With nobody on the deck the lean and the steer ease to nothing
   (the board coasts, straight). A release during the spin does nothing. `rider.js` `_varial` turns the whole body half a turn
   about the wheel's upright, eased, and lifts it `VARIAL_LIFT` 0.22 m at the top (a look only).
3. **The landing.** `sim.stance` flips: +1 the rider faces the nose (as ever), -1 the tail. The rider is drawn in the other
   stance's mirror (facing the tail on the same board is exactly the goofy pose for a regular rider, and the regular pose for a
   goofy one): `goofy XOR switch`. Half way round the pose already changes to the landing stance, turned back by the half
   turn still to go, so the body comes down in it with no snap at the landing. The next varial flips it back.
4. **The stick.** Physics reads the throttle stick (`input.thr`, `input.kick`) through the stance: + is toward the rider's
   own front, so the board's lean is `stance * stick`. One law: every speed rule (pushback, buzz, nosedive, tail drag, the
   wobble's saves, the boost and the pull-back, the quick stop's cancel in `stepoff.js`) reads that lean and stays mirrored
   by `travelSign` as before. After a varial at speed, the stick that drove now leans the rider back against the way of
   travel: keeping momentum means holding it the other way (stick down = forward drive, in switch stance).
5. **The grace and the fall.** For `VARIAL_GRACE` 0.35 s after the landing a lean against the way of travel is held at
   nothing (it neither drives nor brakes). Then, if the stick still leans against the way of travel past `VARIAL_WRONG` 0.3
   of full and the board goes faster than `VARIAL_SAFE_V` 0.9 m/s (2 mph), the rider goes down: `crash('varial')`, the
   ordinary ragdoll (`rider.js startFall`: the board shoots on from under the feet and the body sits down behind it), health
   `CAUSE_FACTOR.varial` 0.8 of the speed table (3 mph about 3 points, 10 mph 8, 15 mph 14, 20 mph 19), "a body varial" on
   the Ride over screen, the HUD's "Switch stance — reverse the stick after a varial". Reversed in the air, or within the
   grace: the ride goes on at the held speed. Neutral (or a lean under 0.3 the old way) is no fall: the board just coasts.
6. **Easy standing still, harder at speed.** Under 2 mph a wrong lean is never a fall: the board simply rolls off the way
   the rider now faces (riding switch). From walking pace up the same mistake throws the rider, the fall costing more the
   faster it is; and at speed the 0.42 s spin is 0.42 s without drive or steering, so a bend comes up while the body is
   still in the air. The window itself (0.35 s) is the same at every speed.
7. **A respawn** (`reset`) stands the rider regular again; so does choosing Redwood in the menu (`main.js setControls`).

## Who does it

- `sim.bodyVarial` (false by default) is set every tick by `main.js` from `controls.js` `varialOn(mode, { tutorial, riding })`:
  the player, Skyline (Advanced), riding, never in Learn to ride (`?tutorial=1`). Redwood (Easy) keeps its old tap (a hop).
- The friends (`buddy.js`), the trail traffic, the autopilot and every test that does not ask ride boards with it off:
  with `bodyVarial` false and `stance` 1 every expression is the old one, bit for bit (the suite's hashed rides prove it).
- `applyControls` never sets it (the suite rides Skyline boards as plain boards: `redwood.test.mjs`).
- The press that steps the rider back onto the board (stood off at a stop: `stepoff.js`) is never a varial: `main.js` sets
  `sim.varialBlock` when a press comes while the rider is off or stopping, and the release uses it up.

## Precedence

- **A bonk wins.** A release within `BONK_LATE` after the wheel met a rock or root is the bonk; a release with a rock or root
  within `JUMP_EARLY` ahead waits for it as ever and bonks (a wait that finds nothing, steered round it, ends in the varial).
- **A lip keeps its hop.** A release in the air (`LIP_LATE`, coyote) is the lip hop as ever; a tap let go just before the
  wheel rolls off a lip starts the varial, and if the wheel leaves a lip (`_isLip`) within `LIP_LATE` of it, the varial is
  called off and the lip hop given instead (`onVarial('lip')`). Berm jumps' boulders are lips too.
- **The jump buffer** (a tap made in the air, landing within `JUMP_BUFFER`): with varials on it is a varial on touchdown,
  not a hop.

## HUD, sound, voices

- The first three varials that start moving (over 2 mph) toast "Switch! Reverse the stick" (or "Back to regular! Reverse
  the stick" for the one that brings it back); a varial starts with a light `hop` rumble. No new recordings and no new
  chatter: a varial fall is an ordinary crash event (`chatter.js` comments on a fall as for any cause).
- The Controls screen (`padnav.js` `controlsHelp`, all three devices): "jump: tap to varial (Skyline); hold, let go on a
  rock to bonk".

## Code

`src/rider/physics.js` (the header's "body varial", Conventions' `stance`, `VARIAL_*`, `_varialGo`, `_varialStep`, the
release in `_jump`), `src/rider/rider.js` (`_varial`, `switchPose`, `startFall` 'varial', `VARIAL_LIFT`), `src/controls.js`
(`varialOn`), `src/main.js` (`bodyVarial`, `varialBlock`, `onVarial`, the stick through the stance for `stepoff.js`),
`src/health.js`, `src/hud.js`, `src/padnav.js`.

## Tests

`tests/bodyvarial.test.mjs`: the tap threshold (a hold is the stand-up); the heading and the way of travel unchanged through
the spin, no hop; the stance flips and flips back; at 10 mph the stick reversed in the air keeps the speed, held the old way
it is a fall (cause 'varial') at landing + grace with no braking before; reversing in the grace; walking pace, 10 and 20
mph fall, a standstill and 1 mph never do; the damage; a bonk on time and inside the early window wins, no rock ahead is
the varial; a lip's hop; off (a tap hops, `varialOn` for Redwood, the tutorial, the title screen, `applyControls`, a
friend's board); the step-on press; a respawn; a release in the spin; the Controls screen. Every jump, bonk, lip, berm
jump, game-feel and hashed-ride test is unchanged.

## Checked and not checked

Headless screenshots (software GL, z 300, 10 mph, Skyline; Rootbeer and Trooper): the board keeps its heading through the
spin (the board's yaw moved 0.02 to 0.1 rad over the 0.5 s, the trail's own bend, never half a turn), the body turns and
rises clear of the deck mid-spin and lands facing the other way (from the side: back to the camera before, chest after;
Trooper, goofy, the other way round), and a fall with the stick held the old way lies as a ragdoll on the trail with the
HUD's line. Not checked here (no GPU, phone or controller): the feel of the tap threshold by thumb, how hard reversing the
stick in 0.77 s is on a touch stick or a pad, the rumble, frame rate.

## As CLAUDE.md had it before the docs review (2026-12-05, verbatim)

Lines shortened, regrouped or corrected in CLAUDE.md on 2026-12-05 (every owner quote stays there), as they stood.

From "Body varial":

```text
(the owner, 2026-12-05: "A quick tap of jump should do a body varial.  Body Varial: Jump flat-footed and spin your body 180 degrees in the air while the board stays put, landing in your switch stance. But to make it harder i say since you are now in switch position the left stick should be reversed.  So you would have to press jump, while in the air reverse the left stick to keep momentum, otherwise you go down.  Easy when standing still, harder at speed.") Skyline, the player: a tap of jump (`VARIAL_TAP` 0.18 s) spins the body half a turn, the board stays put; lands switch stance (`sim.stance`), the left stick reversed. `physics.js` "body varial", `rider.js` `_varial`, `controls.js` `varialOn`; `tests/bodyvarial.test.mjs`.
```
