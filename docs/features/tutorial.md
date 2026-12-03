# Learn to ride (the tutorial)

**Also on the art style page** (the owner: "Put the tutorial on the art style screen"; "It always takes place in default art style"): a
second, smaller button, **Learn to ride** (`#launchLearn`, under Let's Float!). It picks Original whatever tile is lit, saves no
style, and adds `?tutorial=1` to the address (`history.replaceState`) before the game loads. `pickStyle` returns Original for any
`?tutorial=1` address, so the Ride step's row is Original too. `tests/styles.test.mjs`.

The owner: "Should we make a tutorial level to teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a bit funny about having a friend help you get on the board to get started?  Could take place in an empty area with just a few rocks to bonk?"

Then: "Use Michelle and Pixie.  For the Pushback we would just need them to go forward as fast as they can until the feel the vibration, pause the game and explain it to them, then have them continue until they bail?  Could teach them to look behind and taunt as well."

A short lesson in six steps. Text only: Michelle and Pixie speak through a strip at the bottom of the
screen and two cards. No voice lines were recorded for it (see "Not done").

## How you get there

- The **Tutorial · Learn to ride** row on the Ride step's summary (`#learnBtn`, `index.html`). It reloads
  the page with `?tutorial=1`, and the ride starts at once: there is no title screen first.
- `?tutorial=1` by hand. It is ignored with `?course=sidewinder` or `?section=`.
- Nobody is ever sent there. A new player opens on the title screen as before.

The strip's **Exit** opens the pause card (Resume, Skip this step, Exit tutorial): a thumb resting on it on a
phone must not end the lesson. Leaving, by the pause card's **Exit tutorial** or the finish card's **Ride the trail** /
**Back to the menu**, reloads without `?tutorial` (`leaveTutorial` in `main.js`):

- **Ride the trail** sets `tf-autoride` in sessionStorage. It is read once at boot, and that boot starts a ride
  straight away.
- **Do it again** restarts the lesson without a reload.

## The place

The first great lake's shore, from z 3525 (`TUT.T0`). It is 331 m of trail and dead level (height -0.15),
with the lake on one side. On it there is no bend, sign, drop, rock, root or berm, and the tightest radius
is 84 m. The cabin is at least 9.9 m off the tread, and the dock comes to about 2 m of it around m 180.
`tests/tutorial.test.mjs` pins all of that.

**It is not an empty field.** The base forest is left as it is, so the first 50 m or so (tree density 1.0
beside the start) run between trees with branches over the tread, and the tread sits on the basin's raised
rim. The shore opens out from about m 50 on: water on one side, meadow and scattered trees on the other.
Clearing trees for the tutorial would mean changing the forest (a base-world change), so that is left for
the owner to decide.

**The base world is not changed.** The three rocks are an editor section (`tutorialSection()`, `land.js`
`setSection`, the same overlay the trail editor's rides use). `main.js` lays it at boot for `?tutorial=1` only.

- `sectionRidable` builds all three rocks and drops none.
- The base exports (`baseTrailObstacles`, ...) are untouched, so the sections-world hashes, the collider hash
  and the taunt friendly-ride hash stay as they are.
- The shore cannot be sculpted: a curve would move the lake's water, and `setSection` drops such features.
  So beat 2 is "ride 40 m and steer both ways", not a marked bend.
- A section in play already stops `segments.js` from saving times.

The positions are metres of trail from `T0`, in `TUT` (`src/tutorial.js`):

| | m | what |
| --- | --- | --- |
| `START` | 4 | stood beside the board; steps 1 to 3 start again here after a fall |
| `MARK` | 44 | beat 2 ends here |
| `BONK_FROM` | 55 | beat 4a starts (again) here |
| `ROCKS` | 80, 98, 104 | one rock, then a pair (section rocks of size 0.4: h 0.135 m) |
| `PAIR_FROM` | 86 | beat 4b starts (again) here |
| `PUSH_FROM` | 118 | the pushback run starts here, stood still |
| `PUSH_END` | 318 | got this far without bailing: "Out of shore", back to `PUSH_FROM` |
| `LEVEL_END` | 331 | the level shore ends |

The beach is the same as on the endless trail, except:

- Trail traffic, sign posts and wildlife are switched off.
- Friends' chatter is cleared every tick and `speak()` returns early. The friends talk only through the strip.

## Who and how

- **Friends:** Michelle and Pixie (`tutorialFriends`), whatever the Friends step says. A player riding one of
  them gets the other and HowLau. The saved Friends pick (`tf-friends`) is not changed.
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
| 1 Getting on | `on` | Michelle: "Hold my hand, I've got you. Nobody falls on day one. Well… almost nobody." | rolling (stepped on) |
| 2 Go and steer | `go` | Pixie | at `MARK`, having steered left and right for 0.25 s each (`STEER_SEEN`) |
| 3 Stopping | `brake` | Michelle: "Brakes? There are no brakes. You lean back." | stopped |
| | `quick` | Pixie: "Now the cool way to stop." | a quick stop started (X / Square / the Stop button), stepped off |
| | `back` | Michelle | stepped back on and rolling |
| 4 Jump and bonk | `bonk1` | Pixie: "See that rock? Don't go round it. Go over it." | one real bonk at rock 1 |
| | `bonk2` | Michelle: "Show-off. Two more, back to back." | a real bonk at each rock of the pair |
| 5 Look and taunt | `look` | Pixie | Look held for 1 s (`LOOK_HOLD`) |
| | `taunt` | Michelle | the friends are racing |
| | `friendly` | Pixie: "Oh, it's ON now!" | the friends are friendly again |
| 6 Pushback | `push` | Michelle: "Last one. The board has a speed limit, and it tells you." | the first buzz (`sim.haptic > 0`): the game pauses on the **pushback card** |
| | `bail` | | the nosedive; after the fall's reset, the **debrief card** |
| | `debrief`, `finish` | | "Got it" on the debrief, then the **finish card** |

- **A real bonk** is one the HUD's "Bonk" toast would count: `sim.onPop` with bonk quality over 0.3 (`tutBonks`
  in `main.js`). Bonk quality grows with speed. At 6.7 mph a perfectly timed release only reaches 0.20, at
  9 mph 0.5 to 0.6, at 10 to 11 mph 0.7 to 0.8. So the strip asks for "about 10 mph" (16 km/h with metric units),
  and a test checks that both kinds of rock bonk at 10 mph and only knock at 5.6 mph. No physics changed.
- **A miss** (8 m past the rock, or past the pair's second rock, without the bonks) resets to the beat's
  start with "Missed it. A bit faster, and let go right at the rock!".
- **Bonk 1** is entered at the rock already (a skip from step 3, say). That asks for a reset to `BONK_FROM`.
- **The pushback card** ("Feel that?") explains pushback, the buzz and the nosedive speeds (30 flat, 32 down,
  28 up) and ends "for science: Pixie says keep it pinned and find out". **Got it** resumes. The card comes once,
  at the first buzz of beat 6 only.
- **The debrief card** ("That was a nosedive") begins: "That is what pushback is for: ease off when you feel it."
- **The finish card** ("You can ride") offers Ride the trail (primary), Do it again, Back to the menu.
- **Pause** (P, Esc, Start, the pause button) in the tutorial opens the tutorial's own pause card instead of
  the title screen: Resume, Skip this step, Exit tutorial.
- **Skip** (on the strip, always there) moves on one beat. From beat 6 it goes to the finish.

## The screen

- **The strip** (`#tut`, `index.html`) is at the bottom centre. It shows only while riding (`body.tutorial.riding`)
  and hides the key hint. It has three lines (step, the friend's line in italics, what to do in bold) and the
  **Skip** and **Exit** buttons, at least 44 px.
  - It is `pointer-events: none` except for its buttons, so a thumb on it still reaches the touch sticks.
  - Measured: 490 x 84 at 844 x 390, 359 x 118 at 390 x 664, 507 x 74 at 874 x 292.
- **The cards** reuse the Times screen's panel (`#times`, `times.js` `showCard`). The pause plumbing is the
  same as `openTimes`: state `'paused'`, simDt 0, `navScreen` 'times', so a controller's B / Start / Esc / P close
  it as on the Times screen.
  - A card's own buttons replace Back, and the primary is listed first and gets the controller's focus.
  - Closing a card that has no "close" (the finish card) picks its first button.
  - Every card fits 390 x 664, 844 x 390 and 874 x 292 without scrolling (finish buttons 44 to 48 px tall).

## Files

- `src/tutorial.js`: `TUT`, `tutorialS`, `tutorialSection`, `tutorialFriends`, `controlNames`, `BEATS`,
  `Tutorial`, `tutorialCard`.
- `src/main.js`:
  - `TUTORIAL` at boot; the ride settings above.
  - `tutFeed`, `tutWants`, `tutJump`, `openCard`, `pickCard`, `leaveTutorial`, `tutPrompt`.
  - `window.__tf.tutorial`: `tut`, `on`, `m()`, `card`, `state`, `pick(id)`, `skip()`, `run(seconds, input)`.
- `src/times.js` `showCard`; `index.html` `#learnBtn`, `#tut` and the card CSS.
- `tests/tutorial.test.mjs` (13 tests). `.claude/hooks/check-edit.sh` maps `tutorial.js` to it.

## Rules that must not break

- **The base world is untouched.** The rocks are a section laid only for `?tutorial=1`. Never add tutorial
  things to `land.js`'s own lists.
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
  - the strip's Exit by a real tap (opens the pause card), then Exit tutorial (back to the title screen);
  - a controller's ring (driven by the arrow keys, the same path) reaches every button of the pause and
    finish cards at all three sizes; on each card `#tmList` does not scroll and the page does not scroll;
  - the Ride step with six tiles fits 844 x 390, 390 x 664 and 874 x 292, paused, with the longest Settings
    label and with the iPhone add-to-home-screen line, and the ring reaches every button.
- Not verified: frame rate, sound, real touch and gamepad input, and how it feels to a new rider.

## Not done

- **Voices.** The friends' lines are text only. Recording them is a `voices` skill job: add the lines to
  `tools/voices.mjs`, then have `chatter.js` say them where `tutPrompt` shows them.
- **The friend helping you onto the board.** It is a line ("Hold my hand…"), not an animation: Michelle does
  not walk over or take a hand.
