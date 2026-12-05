# The Workshop and board colours

The full text, moved verbatim from CLAUDE.md ("How the owner works", Decisions already made). The owner's decision and quotes also stay in CLAUDE.md, which wins if the two ever disagree. Paths are from the repository root.

  - **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS` (now in `boardstyle.js`, re-exported by `rider/board.js`) / `setGuardColor(board, name)` (own `guardMat`, applied by `friends.js` `set`; the player's board goes through the Workshop style below). Not checked close up: from the chase camera the rails are a thin strip.
  - **The Workshop** (the owner: "Add a workshop from main menu where you can customize your board
    by picking the color of your railguards and bumpers for now. It should be it's own screen with
    the board up on a workbench in the resting position"). A **Workshop** button (title screen header) opens
    its own screen (`src/workshop.js`, state `'workshop'` in `main.js`, also reachable from pause;
    Back, Esc, P or gamepad B / Start return to where it came from; Enter / Space do nothing there;
    a controller moves a focus ring over the swatches, Reset and Back with the D-pad or left stick, A picks,
    the right stick looks round and LT / RT zoom: `docs/features/controller.md`).
    Its own scene and camera on the same renderer, drawn straight to the canvas (no post, no
    MSAA: edges are a little jagged): a plank-top bench on a steel frame, pegboard with hung
    tools, a hanging shop lamp (the only shadow-casting light, a spot, so the globally patched
    directional-shadow chunk is not involved), all built in code and merged by material
    (`mergeStatic`): 49 draw calls and 18k triangles a frame with its shadow pass (41 and 25k since the board model, `board-model.md`). While it is
    open the ride is neither stepped nor drawn; the scene is built at idle while the title screen is up (or at the latest on first open) and kept.
    The board is a separate high-detail `makeBoard({ detail: 'hero' })` (the owner: "I think for the board couldn't you have one with more triangle in the workshop than what we see when riding?"; see `board-model.md`, The hero board), built at idle while the title screen is up (`prebuildStep()`), resting **tail down**: `restAngle()` tips it about the
    axle (the round tyre stays on the bench) until the frame first touches; it is the bumper that
    touches, at 0.357 rad (20 degrees; 0.313 before the board model of `board-model.md`). The view swings slowly until the player drags it (yaw
    within +-1.2 rad of the front, the wall is behind). Pinch (two fingers) or a mouse wheel zooms in to
    40% of the standing-back distance (`ZOOM_MIN`; about 0.56 m: the wheel fills the view), reset on each open. The panel sits on the right and
    the camera's view offset centres the board in what is left.
    Choices: rail guards **Rider** (the character's own colour, follows a rider change) or one
    of 12 palette colours; bumpers one of the same 12, black by default. `src/boardstyle.js` (no
    three.js, no DOM; `tests/boardstyle.test.mjs`) holds the palette, defaults, parsing and
    `railColor(style, rider)` / `bumperColor(style)`; the style is saved as JSON in `tf-board`
    (anything unknown falls back part by part). Only the player's board takes it
    (`applyBoardStyle()` in `main.js`, called by `setRider`); friends keep their character
    colours and black bumpers. The bumpers are their own mesh and material (`bumperMat`,
    `setBoardColors(board, rail, bumper)` (the bumper colour covers the end caps AND the housing under each footpad)): +1 draw call per board, +1 more for the player's
    in the shadow pass (+4 with two friends, measured). Touch dragging and phone frame rate in
    the workshop were not checked (software GL only).

## CLAUDE.md's short version before the controller (kept verbatim)

    Back, Esc, P or gamepad Start return to where it came from; Enter / Space do nothing there).
    Its own scene and camera on the same renderer; while it is open the ride is neither stepped
    nor drawn. The board rests **tail down** on the bench.
    three.js, no DOM; `tests/boardstyle.test.mjs`); the style is saved as JSON in `tf-board`.
    Only the player's board takes it; friends keep their character colours and black bumpers.

## Board tuning (2026-12-04)

The owner: "I think in workshop we could have some board tuning settings and turning off pushback warning could be one of them." A small **Board tuning** card in the Workshop (`#wsTuneBox` in `workshop.js`): one switch, **Pushback warning** On (default) / Off. Saved as JSON in `tf-board-tune` (`boardstyle.js`: `TUNE_KEY`, `DEFAULT_TUNE`, `normaliseTune`, `parseTune`, `serialiseTune`; unknown keys are dropped, so more settings can be added; `tests/boardstyle.test.mjs`). `main.js` reads it at boot (`boardTune`, storage in try / catch), `Workshop.setTune` shows it, `onTune` saves it. It changes sound and rumble only (`sound.md`, "The buzz ramp, quieter, and an off switch"); the sim never reads it. Reset in the panel is still the colours only.

Layout (the colour panel is full at 844 x 390 and 874 x 292, so the card is outside it): landscape, bottom left above the help line; a phone held upright, a pill top right beside Back. The switch is a 44 px `role="switch"` button; the controller reaches it like any button (`padui` ring over every visible `button` in the Workshop, A toggles). Screenshots at 844 x 390, 874 x 292 and 390 x 664 show everything in view with no panel scroll. Touch, gamepad and the saved value across a reload were not exercised by hand (headless only: a click toggled it and wrote `{"pushbackWarning":false}`).

## Riders collide switch (2026-12-05)

The owner: "Then have a setting to make it so riders can collide with other riders to make passing harder." A second
switch on the Board tuning card, **Riders collide**, Off by default (`#wsCo`, same 44 px `role="switch"` look as
`#wsPb`). Saved in the same `tf-board-tune` JSON as `ridersCollide` (`boardstyle.js`: only an explicit `true` turns it
on, so a tuning saved before the switch reads Off). Unlike the pushback warning it changes the ride: `main.js` sets
`pileup.collide` from it each step (`?collide=1` / `0` override it; never in the tutorial), and `friends.js` hands it to
each buddy (`_noRam`). What it does: `pileups.md`, "Riders collide". Portrait: the card is now a column (two rows) top
right instead of a one-row pill. Headless screenshots at 844 x 390, 874 x 292 and 390 x 664 show both switches in
view beside the panel; a click toggled it and wrote `{"pushbackWarning":true,"ridersCollide":true}`. Touch, gamepad and
the saved value across a reload were not exercised by hand.

