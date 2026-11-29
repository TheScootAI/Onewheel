# Controls: sticks, Redwood (Easy) and Skyline (Advanced), the speed picker, pause

The full text, moved verbatim from CLAUDE.md ("How the owner works"). The owner's decision and quotes also stay in CLAUDE.md, which wins if the two ever disagree. Paths are from the repository root.

## Sticks and touch

  - **Redwood (Easy) steers from anywhere on the touch screen** (the owner: "When in redwood mode there should only be the right stick for turning no matter where i touch. On the phone i tend to grab in the middle and sometimes it is the left stick and i can't turn"): `Input.steerOnly` (set by `setControls`) makes every touch the steering stick; Skyline still splits the screen at the middle. Pinned by `tests/input.test.mjs`.
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    Pinned by `tests/input.test.mjs`. Jump is Space, gamepad A or RB, and an on-screen
    button on touch screens (right edge, centred a little below mid-screen: the owner
    asked for it there). Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".

## Control modes and the speed picker

- **Control modes** (the owner: "add a simple control mode. You just go 13 mph and all you do is turn and jump. It is called Redwood (Easy) Mode. Current controls are Skyline (Advanced) mode"). `src/controls.js`: `redwoodThrottle(v)` is a proportional lean that holds 13 mph (`REDWOOD_SPEED`); `main.js` `drive()` gives the board the player's steer and jump with that throttle in place of the sticks / keys' own (Skyline, the default, passes `input` through untouched). The title screen's **Controls** row (`#controlsPick`, `data-c`) picks it, remembered in `tf-controls` (`?controls=redwood` forces it); `body.easy` hides the lean instructions (`.adv`) and a toast says so on starting. Friends keep their own pace (8 m/s, so they ride off and wait: see Friends). **Speed picker** (the owner: "For redwood mode have a speed selection on the left. 10.15.20 mph speeds to select"): `#speedPick`, (Bug once shipped: `Number(null)` is 0, which is Stop, so a fresh Redwood ride stood still and jump, which needs 1.2 m/s, did nothing: only parse a saved or `?mph=` value that exists.) four buttons on the left edge while riding in Redwood (`body.easy.riding`, all devices): 20 on top, 15, 10 at the bottom, then STOP (holds a standstill, not remembered; the owner: "10 mph in bottom and 20 on top and stop button at bottom"); keys 1 2 3 and 0, `REDWOOD_CHOICES` in `controls.js`, `redwoodThrottle(v, target)`; the pick is kept in `tf-redwood-mph` (`?mph=` forces it); 13 mph until one is picked. Pinned by `tests/redwood.test.mjs`. The LEAN tutorial sign still stands (it is the same trail for both).

## Pause / back to the menu

- **Pause / back to the menu** (the owner: "how can I get back to home screen/settings?": a phone had no way). Keyboard P or Esc, gamepad Start (button 9), and on touch screens `#pauseBtn` (top right, 48 px, `(pointer: coarse)` and riding only; the frame-rate readout moves left of it). It calls `pause()`: the title screen comes back with Ride to continue, and the rider / friends / detail rows work there (a detail change reloads).
