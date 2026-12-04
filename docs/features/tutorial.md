# Learn to ride (the tutorial)

**Also on the art style page** (the owner: "Put the tutorial on the art style screen"; "It always takes place in default art style"): a
second, smaller button, **Learn to ride** (`#launchLearn`, under Let's Float!). It picks Original whatever tile is lit, saves no
style, and adds `?tutorial=1` to the address (`history.replaceState`) before the game loads. `pickStyle` returns Original for any
`?tutorial=1` address, so the Ride step's row is Original too. `tests/styles.test.mjs`.

The owner: "Should we make a tutorial level to teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a bit funny about having a friend help you get on the board to get started?  Could take place in an empty area with just a few rocks to bonk?"

Then: "Use Michelle and Pixie.  For the Pushback we would just need them to go forward as fast as they can until the feel the vibration, pause the game and explain it to them, then have them continue until they bail?  Could teach them to look behind and taunt as well."

Then (2026-12-03): "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.  She should be to the right of the board and holding both her hands to get her started."

Then (2026-12-03): "The tutorial was suppose to take place in a big empty area with just a few rocks to learn to bonk.  No trail.  A whole new area just for the tutorial"

A short lesson in six steps. The player rides Pixie and Michelle teaches. Text only: Michelle speaks through a
strip at the bottom of the screen and the cards (Pixie, the player, has one line of her own: "For science!").
No voice lines were recorded for it (see "Not done").

## How you get there

- The **Tutorial · Learn to ride** row on the Ride step's summary (`#learnBtn`, `index.html`). It reloads
  the page with `?tutorial=1`, and the ride starts at once: there is no title screen first.
- `?tutorial=1` by hand. It is ignored with `?course=sidewinder` or `?section=`.
- Nobody is ever sent there. A new player opens on the title screen as before.

The prompt strip is in the TOP LEFT, under the battery / TOP readout, with one **Skip** button and no Exit (the owner, of the strip across the bottom covering the field: "The text is in the way.  Try putting it in the top left corner instep and no need for the exit button, just have a skip button."). Leaving is the pause card's **Exit tutorial** (Pause button, P, Esc, Start). Leaving, by the pause card's **Exit tutorial** or the finish card's **Ride the trail** /
**Back to the menu**, reloads without `?tutorial` (`leaveTutorial` in `main.js`):

- **Ride the trail** sets `tf-autoride` in sessionStorage. It is read once at boot, and that boot starts a ride
  straight away.
- **Do it again** restarts the lesson without a reload.

## The place: a field of its own

The owner first asked for "an empty area with just a few rocks to bonk", and the first version ran on the first
great lake's shore, on the endless trail, with trees round its start. Then: "The tutorial was suppose to take place
in a big empty area with just a few rocks to learn to bonk.  No trail.  A whole new area just for the tutorial".

So the tutorial has a field of its own, `TUT.FIELD` (`src/tutorial.js`), laid only for `?tutorial=1` by `land.js`
`setTutorialField` (`main.js` at boot, before anything samples the world, as a section is):

- **Where.** Centred at world x -1429, z 5750, about 1.4 km to the side of the trail (1 km from it at the field's
  nearest edge, 380 m out). Past 130 m from the trail `nearestTrail` reads `s = z`, so everything keyed on the trail
  parameter is read at the field's z: the spot was picked (at 1 m steps) where no brush run, slow area, split, rut,
  berm, deck or mountain is at any of those z, and `tests/tutorial.test.mjs` pins it.
- **The floor.** Dead level out to `flat` (220 m from the middle): 1 m under the lowest of the land within `out`
  (380 m). From 220 m the ground rises back into the land's own as a basin (`smoothstep` from 220 to 380 m), at most a
  30% grade where a rider can go, and no step anywhere. The floor rides as firm as the tread (`surfaceHeight`'s `t`):
  on grass a full lean tops out at 22 mph, under the buzz, and the pushback step could not be done.
- **Nothing on it.** No trees out to `trees[0]` (240 m; the forest whole again by 330 m: `treeDensity`, and
  `forest.js` plants no understory there either, `tutorialFieldCover`). `groundcover.js` lays only short grass cards
  (`FIELD_GRASS`: 0.45 of the meadow's height) and flowers on it: no stones, stumps, logs, branches, ferns or big
  grass clumps, so nothing to trip on, and bare ground within 6 m of each lesson rock so the rocks read. Traffic, sign
  posts and wildlife are switched off as before; there is no trail, so no signs, berms or ruts to see.
- **The rocks.** Three, the trail's own kind (`makeObstacle`'s dome, `SECTION_BUILDS.rock` at its biggest, size 0.6: 0.18 m high, 0.76 m across),
  on the line at m 80, 98 and 104. They are in `obstacleAt` and `trailObstacles` (their `s` is their z, the trail
  parameter's meaning out there) and drawn by `groundcover.js` as every rock on the tread is.
- **Marker posts** (a look only): the rocks are small, so beside rock 1 and beside the pair (m 80 and 101,
  `TUT.MARKERS`) stands a trail-marker post 1.5 m to the line's left (Michelle rides on its right): orange and white
  stripes, 1.8 m tall, 0.08 m wide, a small orange flag. One merged mesh built once by `groundcover.js` `fieldMarkers`
  (one draw call, nothing in any other ride), no collider. From `BONK_FROM` (25 m short) its flag shows above Pixie's
  head in the chase camera; from `PAIR_FROM` the post and the dark rock by it read clearly; from `START` (76 m) it is a dot.
- **The world outside it is the world.** With no field every `land.js` export is the section's (and so the base
  world's) own, byte for byte; with it, outside `out` too. The `base*` exports the pickers read never see it.
  Tested both ways, and `tests/sections.test.mjs`'s world hashes are unchanged.

**The lesson's line** runs straight across the field in +z at x = -1429: positions are metres along it from
`TUT.T0` (world z 5575), `tutorialAt(m)` stands a board there facing along it (`BoardSim.reset(s, at)`: a world
stand, for a field with no trail), and `tutorialPlace(x, z)` reads back `m`, `lat` (off the line) and `r` (from the
field's middle). The riders steer freely; the lesson's checks need no path:

| | m | what |
| --- | --- | --- |
| `START` | 4 | stood beside the board; steps 1 to 3 start again here after a fall |
| `MARK` | 44 | beat 2 ends after `MARK - START` metres ridden (any way: `sim.distance`), steered both ways |
| `BONK_FROM` | 55 | beat 4a starts (again) here |
| `ROCKS` | 80, 98, 104 | one rock, then a pair |
| `PAIR_FROM` | 86 | beat 4b starts (again) here |
| `PUSH_FROM` | 118 | the pushback run starts here, stood still |
| `PUSH_END` | 340 | got this far without bailing: "Out of field", back to `PUSH_FROM` (still 45 m short of the floor's edge) |

- **The rocks' beats start on the line** (within `LINE`, 4 m, facing along it, short of the rocks): anywhere else
  the board is put at `BONK_FROM` / `PAIR_FROM`. Steering wider than 12 m past the rocks is a miss.
- **Back to the lesson.** Riding more than `WANDER` (15 m) off the floor puts the board back where the beat began
  ("Back to the lesson."); a beat with no place of its own (look, taunt) goes back abreast of where it began.
- **Michelle on the field** (`buddy.js` `_fieldStep`, `friends.field`): there is no trail to lead along, so once she
  lets go of Pixie's hands she rides 3 m to Pixie's right and 1.5 m ahead (in the chase camera's view), at Pixie's pace
  plus what closes the gap; with Pixie stopped she pulls up where she is (or creeps up to her spot if it is ahead);
  racing (the taunt beat), 14 m ahead. Her spot is never within 2.5 m of a lesson rock. No planned falls; down in a
  pile-up, she gets up beside Pixie; `friends.place` (every reset) stands her beside Pixie. `separate` keeps them
  apart as ever. With no field (every other ride) none of this runs.
- Measured headless (`tests/tutorial.test.mjs`): an autopilot along the line at 10 mph over the three rocks without a
  fall; flat out from `PUSH_FROM` the buzz comes at m 148 and the nosedive at about m 220, the board at rest on the floor.
  Pixie down, Michelle stands by on her own side, clear of the body; down herself, she gets up where she fell.

## Who and how

- **The rider is Pixie** (`TUTORIAL_RIDER`), whatever the Rider step or `?rider=` says. `main.js` sets
  `firstRider` at boot, before the characters load, so the title screen's rule (every character on the ride
  loaded before it starts) holds as for any pick. Only a tap on a rider writes `tf-rider-pick`, so the
  player's own pick is kept, and leaving the tutorial (a reload without `?tutorial`) rides it again.
- **The one friend is Michelle** (`tutorialFriends()`: `['michelle']`), whatever the Friends step says. No
  Rootbeer, no HowLau. The saved Friends pick (`tf-friends`) is not changed.
- **Quiet:** friends' chatter is cleared every tick and `speak()` returns early. The friends talk only through the strip.
- **Controls:** Skyline, whatever the saved pick (`setControls('skyline', false)`: not saved). Redwood's
  25 mph cap would make the pushback step impossible.
- **Health and the ambulance are off** (`health.enabled = false`). A fall resets the board to the start of
  the current beat (`Tutorial.onRespawn`, the `FROM` table).
- **No records:** no segment timer, and `hud.update` is told it is not riding, so TOP / BEST are not saved.
  `tf-top-speed` and `tf-segment-bests` stay as they were (checked in the drive below).
- **Prompts name the controls of the device in use** (`controlNames(device, family)`: keys, touch, or the
  controller's own button names through `padnav.js` `label`). They agree with the Controls screen
  (`controlsHelp`; a test checks this).

## The beats

`src/tutorial.js` `Tutorial` is a pure state machine with no three.js and no DOM. `main.js` feeds it once
a frame (`tutFeed`): metres into the lesson, speed, steer, crashed and cause, stepped off, quick stops started,
bonks, looking back, the friends' mode, and `sim.haptic`. It answers with resets and cards through `take()`.

| Step | Beat | Who says | Done when |
| --- | --- | --- | --- |
| 1 Getting on | `on` | Michelle: "Hold my hands, I've got you. Nobody falls on day one. Well… almost nobody." | rolling (stepped on) |
| 2 Go and steer | `go` | Michelle | at `MARK`, having steered left and right for 0.25 s each (`STEER_SEEN`) |
| 3 Stopping | `brake` | Michelle: "Brakes? There are no brakes. You lean back." | stopped |
| | `quick` | Michelle: "Now the cool way to stop." | a quick stop started (X / Square / the Stop button), stepped off |
| | `back` | Michelle | stepped back on and rolling |
| 4 Jump and bonk | `bonk1` | Michelle: "See that rock? Don't go round it. Go over it." | one real bonk at rock 1 |
| | `bonk2` | Michelle: "Show-off. Two more, back to back." | a real bonk at each rock of the pair |
| 5 Look and taunt | `look` | Michelle | Look held for 1 s (`LOOK_HOLD`) |
| | `taunt` | Michelle: "Go on, say something. I can take it." | Michelle is racing |
| | `friendly` | Michelle: "Oh, it's ON now!" | Michelle is friendly again |
| 6 Pushback | `push` | Michelle: "Last one. The board has a speed limit, and it tells you." | the first buzz (`sim.haptic > 0`): the game pauses on the **pushback card** |
| | `bail` | Pixie (the player): "For science!" | the nosedive; after the fall's reset, the **debrief card** |
| | `debrief`, `finish` | | "Got it" on the debrief, then the **finish card** |

- **A real bonk** is one the HUD's "Bonk" toast would count: `sim.onPop` with bonk quality over 0.3 (`tutBonks`
  in `main.js`). Bonk quality grows with speed. At 6.7 mph a perfectly timed release only reaches 0.20, at
  9 mph 0.5 to 0.6, at 10 to 11 mph 0.7 to 0.8. So the strip asks for "about 10 mph" (16 km/h with metric units),
  and a test checks that both kinds of rock bonk at 10 mph and only knock at 5.6 mph. No physics changed.
- **A miss** (8 m past the rock, or past the pair's second rock, without the bonks) resets to the beat's
  start with "Missed it. A bit faster, and let go right at the rock!".
- **Bonk 1** is entered at the rock already (a skip from step 3, say). That asks for a reset to `BONK_FROM`.
- **The pushback card** ("Feel that?") explains pushback, the buzz and the nosedive speeds (30 flat, 32 down,
  28 up) and ends "for science: Michelle says keep it pinned and find out". **Got it** resumes. The card comes once,
  at the first buzz of beat 6 only.
- **The debrief card** ("That was a nosedive") begins: "That is what pushback is for: ease off when you feel it."
- **The finish card** ("You can ride", "… Michelle will see you on the trail.") offers Ride the trail (primary), Do it again, Back to the menu.
- **Pause** (P, Esc, Start, the pause button) in the tutorial opens the tutorial's own pause card instead of
  the title screen: Resume, Skip this step, Exit tutorial.
- **Skip** (on the strip, always there) moves on one beat. From beat 6 it goes to the finish.

## Step 1: Michelle holds Pixie's hands

The owner: "Michelle just is there to hold pixies hand to get her started.  She should be to the right of the board and holding both her hands to get her started."

- **Where.** Michelle's board stands 0.62 m to the right of Pixie's (`HELP.x`, the -X side of the board's frame:
  the right seen from the chase camera), level with it, turned round (yaw + pi), so she, regular too, faces Pixie
  across the gap. Both are stepped off (one foot on the ground, one on the tipped tail), as every ride starts.
  `tutorial.js` `helperSpot(sim)` (pure; `tests/tutorial.test.mjs` checks the side, the facing, the hands).
- **Hands.** The four hands meet at two points 0.31 m to the right of Pixie's board, 1.1 m up, 0.17 m either side
  of the middle (`holdPoints(sim)`): Pixie's left hand (toward the nose) in Michelle's right, Pixie's right in
  Michelle's left. The points come from Pixie's board only, never from either rider's solved hands, so nothing
  feeds back. Measured in the game: the hands of each pair meet within 1 to 2 cm (`__tf.tutorial.hands()`).
- **The pose hook** is `Rider.hold` (`rider.js`): `{ w, L, R }`, the weight 0 to 1 and the world points for the
  rider's own left and right hands. `_holdHands` runs after the pose (after the goofy mirror, so either stance
  works) and before a rise: each hand eased to its point by `w`, the elbow solved again (down and a little out,
  not the akimbo of hands on hips) and blended by `w`, the forearm kept its length. `w` also squares the hips,
  chest and head to face across the board (`HOLD_FACE`). `startFall` zeroes it. Every character kind (the rigged
  ones, the storybook doll, the Pixar figures) reads the same joints through `skin.apply`, so it needs nothing
  per style; the tutorial is always the Original look.
- **Pinned.** While she holds on, Michelle's slot has a `pin` (`friends.js`): her buddy is not ridden and
  `separate` does not push her (riders keep `RIDER_SPACE`, 1.25 m, apart; she is 0.62 m away). Her board is
  stood on the ground at the pin every physics step.
- **Letting go** (`main.js` `tutHelp`, once a frame before the physics steps). The hands are joined at once
  when step 1 begins (at boot, or behind Do it again's fade). They let go over `HELP.LET_GO` (0.3 s) as soon as Pixie is not stood off (any riding input) or her board has rolled `HELP.MOVED` (0.3 m).
  (stood still and off again, they take hold again over the same time). Once they have let go and step 1 is done, Michelle turns round where she stands: her board's yaw eases back to
  the way Pixie faced over `HELP.TURN` (0.9 s), turning about her hips. When the turn is done and Pixie is more
  than `RIDER_SPACE` + 0.15 m from her, the pin goes and the buddy rides on from that very spot, on the field's
  rule (`_fieldStep`: beside Pixie, on her right, see "The place"). No `place()`, no jump.
- **Never ridden through.** Pinned, she is out of `separate`, so `tutHelp` keeps Pixie from coming any closer
  than she was (0.62 m at first, ratcheting up to `RIDER_SPACE` as Pixie rides off): a Pixie who steers right
  at once rides at her and she steps away, at 3 m/s at most (`HELP_DODGE`). Measured: full right steer from the
  push-off, never under 0.60 m, her board never more than 2.6 cm a frame.
- **Taking hold only behind a fade.** The hands join only from phase `''`: at boot, and after `tutJump` or the
  tutorial's respawn (both behind the fade) set it back. A Pixie who creeps off and stops again, or taps jump and
  pauses, never sees Michelle snap back beside her: the turn starts once step 1 is over or the board has rolled
  `HELP.MOVED`, and until then the hands only let go and take hold again where she stands.
- **After a fall.** Steps 1 to 3 start again at `START`, but only step 1 holds hands: a fall in steps 2 or 3
  puts Michelle back beside her (`friends.place`, on the field: 3 m to her right). Do it again goes back to step 1, and the hands again.
- **A look only.** No physics, health or beat logic changed: the player's board rides exactly as before, and the
  beat still ends on "rolling, stepped on".

## The screen

- **The strip** (`#tut`, `index.html`) is at the bottom centre. It shows only while riding (`body.tutorial.riding`)
  and hides the key hint. It has three lines (step, the friend's line in italics, what to do in bold) and the
  a **Skip** button (the strip's Exit was removed), at least 40 px.
  - It is `pointer-events: none` except for its buttons, so a thumb on it still reaches the touch sticks.
  - Measured: 490 x 84 at 844 x 390, 359 x 118 at 390 x 664, 507 x 74 at 874 x 292.
- **The cards** reuse the Times screen's panel (`#times`, `times.js` `showCard`). The pause plumbing is the
  same as `openTimes`: state `'paused'`, simDt 0, `navScreen` 'times', so a controller's B / Start / Esc / P close
  it as on the Times screen.
  - A card's own buttons replace Back, and the primary is listed first and gets the controller's focus.
  - Closing a card that has no "close" (the finish card) picks its first button.
  - Every card fits 390 x 664, 844 x 390 and 874 x 292 without scrolling (finish buttons 44 to 48 px tall).

## Files

- `src/tutorial.js`: `TUT` (and `TUT.FIELD`), `tutorialAt`, `tutorialPlace`, `tutorialFieldDef`, `TUTORIAL_RIDER`, `tutorialFriends`, `HELP`,
  `helperSpot`, `holdPoints`, `controlNames`, `BEATS`, `Tutorial`, `tutorialCard`.
- `src/world/land.js` "The tutorial field": `setTutorialField`, `tutorialField`, `tutorialFieldCover` and the wrappers
  of `groundHeight`, `surfaceHeight`, `treeDensity`, `openness`, `obstacleAt`, `trailObstacles`; `groundcover.js` and
  `forest.js` read `tutorialFieldCover`; `physics.js` `reset(s, at)`.
- `src/rider/rider.js` `hold`, `_holdHands`, `HOLD_FACE`; `src/rider/friends.js` `pin` (`pinned`), `field`;
  `src/rider/buddy.js` `_fieldStep`, `_fieldSpot`, `_fieldPlace` (`FIELD_*`).
- `src/main.js`:
  - `TUTORIAL` at boot; the ride settings above.
  - `tutFeed`, `tutWants`, `tutJump`, `openCard`, `pickCard`, `leaveTutorial`, `tutPrompt`, `tutHelp` (step 1's hands).
  - `window.__tf.tutorial`: `tut`, `on`, `m()`, `card`, `state`, `pick(id)`, `skip()`, `run(seconds, input)`, `help`,
    `hands()` (m between each pair of hands, the phase, how far apart the two boards are).
- `src/times.js` `showCard`; `index.html` `#learnBtn`, `#tut` and the card CSS.
- `tests/tutorial.test.mjs` (19 tests); `tests/helpers.mjs` `hitObstacle` starts a field rock's run on the field. `.claude/hooks/check-edit.sh` maps `tutorial.js` to it.

## Rules that must not break

- **The world is untouched.** The field is laid only for `?tutorial=1` (`setTutorialField`); with none, every
  export is the world's own, and outside the field too. Never add tutorial things to `land.js`'s own lists or the
  `base*` exports. Friends without a field ride exactly as before (`buddy.field` null).
- **The field stays clear of the trail's things.** Past 130 m off the trail everything keyed on `s` reads the
  field's z: moving `TUT.FIELD` needs a z range with no brush run, slow area, split, rut, berm, deck or mountain
  (the test checks).
- **`tutorial.js` stays headless** (a test reads its imports).
- **Nothing pushes the player:** no score, timer, records, health or ambulance in the tutorial, and it is never forced.
- **The pushback pause is at the first buzz** of beat 6, once, and the run goes on to the bail. The bail is the
  lesson, so it must not be prevented.
- **The prompts name the device in use.** A new control in the lesson goes through `controlNames`.

## Verified

- `node tools/testsum.mjs tutorial menuflow hud stepoff padnav sections input times taunt segments health`:
  all passing.
- Headless Chromium, `?tutorial=1` at 844 x 390 (keys) and at 390 x 664 and 874 x 292 (touch), driven through
  `window.__tf`, with screenshots:
  - beats 1 to 3 with real inputs: steer both ways, ride to the mark, ease back to a stop, quick stop, step on;
  - beat 4: real bonks at 10 mph, one rock then the pair; a release at 6.4 mph was only a knock, and the miss reset worked;
  - beat 5: the look-back hook and the taunt hook;
  - beat 6: a full-lean run buzzes at m 148 (25.1 mph), the game pauses on the pushback card, Got it, the
    nosedive at about m 232 (30 mph), the reset to `PUSH_FROM`, the debrief card, the finish card;
  - Do it again, Ride the trail (a ride starts without the tutorial), Back to the menu, and the menu's
    Learn to ride row (into `?tutorial=1`).
  - the pause button's card, then Exit tutorial (back to the title screen);
  - a controller's ring (driven by the arrow keys, the same path) reaches every button of the pause and
    finish cards at all three sizes; on each card `#tmList` does not scroll and the page does not scroll;
  - the Ride step with six tiles fits 844 x 390, 390 x 664 and 874 x 292, paused, with the longest Settings
    label and with the iPhone add-to-home-screen line, and the ring reaches every button.
- Step 1's hands (2026-12-03), headless Chromium at 844 x 390, `?tutorial=1`: Pixie is the rider (also with
  `?rider=bolt`), Michelle the only friend, `tf-rider-pick` untouched. Close-ups from behind, from the front and
  from straight above: Michelle on the right of the board, facing Pixie, both pairs of hands joined (1 cm and 2 cm
  apart by `hands()`), the arms not crossed. Driven through step 1 with the stick forward: the hands let go within
  0.3 s, step 2 begins at 0.6 s, Michelle turns round by 1.5 s and rides from there (20 mph by 7 s), never more
  than 1.2 cm a frame beyond her own speed, and at least 1.59 m from Pixie once free. Do it again: the hands
  again. Steering right at once, steering left, creeping, jump then stand: no snap, never ridden through. No
  console errors. The goofy mirror checked headless (the hands reach their points). The hands are measured at
  the wrist joints: the two hand meshes overlap there rather than clasp finger by finger.
- The field (2026-12-04), headless Chromium at 844 x 390, `?tutorial=1`: screenshots at the start (Pixie and Michelle
  holding hands on an open meadow, no trail, no tree in view down the line; hills in the haze), looking across toward
  the trail's side (the forest only as a far line of trees past the rim), and at the rock pair (two dark rocks on bare
  patches in the short grass). **The rocks are small:** a rock 0.18 m high reads clearly from about 15 m; from
  `BONK_FROM` (25 m short of it) the chase camera has Pixie's body over the line and the rock is not yet seen.
  Driven through every beat with real inputs (`__tf.tutorial.run`): the hands let go and Michelle is free by 4 s, rides
  beside Pixie (never under 1.98 m) through beats 2 to 5; real bonks at 10 mph at rock 1 and the pair; look and taunt;
  the pushback run buzzes at m 149 (the card), the nosedive at m 220, 45 m from the field's middle; debrief, finish.
  Ridden off at an angle at 16 mph: no fall on the rim, "Back to the lesson." at 235 m from the middle, the board back
  at `START` with Michelle 3 m beside it. Beat 4 begun 10 m off the line: the board put at `BONK_FROM`, on the line.
  No console errors. No collider (forest, cover, structures, signs, landmarks...) within 0.6 m of the line from m -10 to 350.
- Not verified: frame rate, sound, real touch and gamepad input, and how it feels to a new rider.

## Not done

- **Voices.** The friends' lines are text only. Recording them is a `voices` skill job: add the lines to
  `tools/voices.mjs`, then have `chatter.js` say them where `tutPrompt` shows them.
- **Michelle walking.** She is stood beside Pixie from the start and turns round where she stands; there is no
  walking pose, and no both-feet-on-the-ground pose (she stands stepped off her own board, as everyone does at a
  stop).

Original CLAUDE.md text, before step 1's hands (2026-12-03):

```
(the owner: "Should we make a tutorial level to teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a bit funny about having a friend help you get on the board to get started?  Could take place in an empty area with just a few rocks to bonk?"; then "Use Michelle and Pixie.  For the Pushback we would just need them to go forward as fast as they can until the feel the vibration, pause the game and explain it to them, then have them continue until they bail?  Could teach them to look behind and taunt as well.") Six text-only steps on the first great lake's shore with three section rocks; Michelle and Pixie, Skyline, no health; a pause at the first buzz. Ride step row, `?tutorial=1`. `src/tutorial.js`; `tests/tutorial.test.mjs`.
```

Original CLAUDE.md text, before the field (2026-12-04; the quick facts and the headless list were shortened to make room):

```
**Headless-testable core** (tests and autopilot depend on it) must not import three.js or touch the DOM: `util.js`, `controls.js`, `adapt.js`, `ambulance.js`, `health.js`, `voiceslice.js`, `course.js`, `timeofday.js`, `boardstyle.js`, `styles.js`, `menuflow.js`, `riderload.js`, `padnav.js`, `rumble.js`, `segments.js`, `pileup.js`, `chatter.js`, `rider/{physics,buddy,idle,dims,ragdoll}.js`, `world/{land,fauna,passersby,lakeplan,paper,treemetrics,sidewinder,skillplan,brushplan,slowplan,bermjumps,burnplan,meadowcards,vistaplan,sections,sectioncheck,sectionload}.js`.
Also headless: `tutorial.js`.
(the owner: "Should we make a tutorial level to teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a bit funny about having a friend help you get on the board to get started?  Could take place in an empty area with just a few rocks to bonk?"; then "Use Michelle and Pixie.  For the Pushback we would just need them to go forward as fast as they can until the feel the vibration, pause the game and explain it to them, then have them continue until they bail?  Could teach them to look behind and taunt as well.") Six text-only steps on a lake shore, Skyline, no health; a pause at the first buzz. `src/tutorial.js`; `tests/tutorial.test.mjs`.
Then "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.  She should be to the right of the board and holding both her hands to get her started.": the player is Pixie, Michelle the one friend; step 1 they hold hands (`Rider.hold`, friends.js `pin`).
Must not break: the base world (a `setSection` overlay); no records; never forced.
- Run: `npm run dev` (:5173; `tools/wt-setup.sh` in a worktree) · ship: `publish` skill · rules: `docs/rules.md`.
- Where: `tools/where.mjs <kind>` (trail features), `src/world/land.js` (the world), `src/rider/physics.js` (the board; sign conventions in its header), `src/main.js` (loop, `window.__tf`).
```
