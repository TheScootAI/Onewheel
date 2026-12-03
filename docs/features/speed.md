# Board speed, pushback numbers and the top-speed readout

The full text, moved verbatim from CLAUDE.md ("How the owner works", Decisions already made). The owner's decision and quotes also stay in CLAUDE.md, which wins if the two ever disagree. Paths are from the repository root.

## Speed numbers (Onewheel GT-S)

  - Board is tuned to a Onewheel **GT-S**, with the owner's own speed numbers (2026-11-29: "Pushback
    beep at 22, haptic starts at 25, nosedive at 30, unless going down hill where it could get to
    32. Uphill maybe 28"): pushback and its one beep from 22 mph (`V_PUSHBACK`), the haptic buzz
    from 25 (`V_BUZZ`), the nosedive past 30 mph on the flat, 32 down a 10% descent, 28 up a 10%
    climb (`noseSpeed(grade)` in `physics.js`: linear in the grade along the way of travel, 4 m
    baseline, smoothed; full beyond 10%; riding switch the same). Full lean reaches 25 mph in 4 to
    5 s, and from 25 to 30 on level going (a great lake's shore, six of them) takes 5.5 to 6.5 s; a
    climb on the way stretches that (from s 4800 it took 30 s, mostly a 9 to 19% climb). The nose
    drops about 1 s after passing the nosedive speed while still leaning forward (easing off to
    neutral or back drains it). Measured: 0 to 22 mph at full lean 3.5 to
    3.8 s. Under about half charge the flat tops out at 28 to 29.6 mph (only a descent dives).
    Friends' `V_MAX` stays 12.2 m/s (27 mph): a player holding more than that leaves them.

## TOP / BEST on the HUD

  - **Superseded layout (owner, 2026-12-03: "The speed should be in the top center of the screen.  And then move the timer to where the speed is now"):** the big speed number and unit are now top centre (`.speed`, size `--spd`), the segment timer is top left in the speed's old slot and battery, distance, health and TOP / BEST sit under it (`.tl`: `#seg` then `.meta`). `#warn` and `#air` start below the speed (`calc(var(--spd) * 0.9 + 26px / 70px)`; held upright `120px` / `164px`, under the left stack). The text below says "top left" for the speed: read it as the stats.
  - **Speed, battery and distance are in the top left corner.** On a phone the left thumb
    covers the bottom left. The frame-rate readout moved to the top right to make room.
    Under them, `#top`: "TOP 26.0 mph · BEST 27.4" (the owner: "we should record your
    top speed in the upper left"): this ride's top (the largest |v| while riding, on the ground
    and not crashed; it starts again when Ride is tapped on the title screen, not on a respawn,
    `hud.newRide()`) and the best ever, kept in `tf-top-speed` (m/s). A new best is saved and
    toasted ("New top speed 26.0 mph") once the peak is over (1 mph under it, or a crash); never
    on the very first ride on a device (no saved best when the ride began), and a later toast in
    the same ride needs half a mph more than the last one. It is a line of its own under the battery and the
    distance (`.meta` wraps): beside them, a subtitle (`#air`, centred at 92 px down) ran into it.
    Checked at 844 x 390 and 874 x 292: clear of subtitles, and in Redwood at 844 x 390 just clear
    of the speed picker (1 px); at heights under 340 px it is hidden in Redwood, where the picker
    reaches up to it (there the picker's top button already covers the battery icon: so before).
    (2026-12-03: the speed picker is gone, and with it the rule hiding TOP in Redwood under 340 px: TOP shows in both modes.)

## Battery range

The owner: "Just want to make it that on average we would get about 20 miles of range." `BATTERY_DRIVE` /
`BATTERY_IDLE` / `BATTERY_REGEN` in `physics.js`; drain is per metre of traction along the WAY OF TRAVEL (riding
switch drains the same; it once used the nose's sign, so switch regenerated). Measured with
`node tools/battery_range.mjs <m/s> 0 31200 [var]` (autopilot over the whole 25.5 mi of trail, 100% to the 3% floor):
before the tune 5 m/s 15 mi, 7 11, 8 9.3, 9 7.9, 11 6.0; after 5 m/s 32.5 mi, 7 23.5, 8 19.9, 9 16.9, 11 13.0, and
a ridden-with-speed-variation 8 m/s 19.1. Regeneration is about 2% of the drain (the trail is gently graded; 0.001
of a battery per mile). Pinned by `tests/physics.test.mjs` (17 to 23 mi at 8 m/s over a 6 km stretch).

### As CLAUDE.md had it (moved 2026-12-02, verbatim)

- Decisions already made, don't revisit without being asked:
  - Camera is third person only.
  - Board is tuned to a Onewheel **GT-S**, with the owner's own speed numbers (2026-11-29: "Pushback
    beep at 22, haptic starts at 25, nosedive at 30, unless going down hill where it could get to
    32. Uphill maybe 28"): `V_PUSHBACK`, `V_BUZZ`, `noseSpeed(grade)` in `physics.js` (riding switch the same).
    Friends' `V_MAX` stays 12.2 m/s (27 mph): a player holding more than that leaves them.
    Timings: `docs/features/speed.md`.
  - Default rider is **Rootbeer**, HowLau second (the owner: "Make rootbeer the first and default character.  Make howlau the second"; `DEFAULT_RIDER`). Shoe soles on the mannequin are dark, not white.
  - The rider **Rootbeer** is the owner (their name for it; it was first labelled
    "You"), dressed from their photo ("Use this photo as reference and try the new technique",
    "Replace the old Rootbeer with this look"): `docs/features/rootbeer.md`. Change the look in
    `tools/rider_rootbeer.mjs`, not in the `.glb`. Race plate "51" on his **left** thigh.
  - **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) are made
    the same way, each by its own `tools/rider_<name>.mjs` restyle step with the helpers in
    `tools/rider_kit.mjs`. Pixie has her own hair ("Pixie is just a clone of
    Michelle. She needs a different hair style": a spiky violet pixie cut). No voices until
    `voices.json` has an entry: a character without one is silent. Recipes: `docs/features/characters.md`.
  - **HowLau** (display name exactly "HowLau"; id and file `howlau`) is a friend of the owner's,
    dressed from a photo the owner sent ("Make a character called HowLau for him") (`tools/rider_howlau.mjs`;
    race plate "59" on the **left** thigh). Ids whose label is not the id with a capital first letter go
    in `RIDER_NAMES` in `main.js`. Recipe: `docs/features/characters.md`.
  - **Redwood (Easy) steers from anywhere on the touch screen** (the owner: "When in redwood mode there should only be the right stick for turning no matter where i touch. On the phone i tend to grab in the middle and sometimes it is the left stick and i can't turn"): `Input.steerOnly`, every touch steers (Skyline splits the screen); `tests/input.test.mjs`.
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    Pinned by `tests/input.test.mjs`. Jump is Space, gamepad A, RB or the right trigger ("make right trigger be jump"), and an on-screen
    button on touch screens (right edge, centred a little below mid-screen: the owner
    asked for it there). Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".
  - **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS`, `setGuardColor` (`boardstyle.js`).
  - **The Workshop** (the owner: "Add a workshop from main menu where you can customize your board
    by picking the color of your railguards and bumpers for now. It should be it's own screen with
    the board up on a workbench in the resting position"). `src/workshop.js` (state `'workshop'`), `src/boardstyle.js` (`tf-board`).
    Details: `docs/features/workshop.md`.
  - Wipe-outs use the full-body ragdoll, never a canned animation.
  - **Other people on the trail** (hikers, mountain bikers, kids on bikes, other onewheelers both
    ways; rangers and a "Karen" hiker who tell you off): sparse, random, never solid, never in the
    way ("Trail traffic"). Their lines are one table (`SHOUTS` in `passersby.js`), the recordings made from that text.
  - **A mountain to climb** ("How about adding in going up a mountain, a spot to enjoy the
    view and then coming back down. Maybe a switchback or two along the way?"): second place in
    the rotation (about 800 m in), two switchbacks each side, a lookout with a bench at the crest.
  - **The camera stays calm in a wipe-out** ("when I fall the camera does a lot of jiggling.
    It should not"): no shake while `sim.crashed`, and the arm hangs from a point that drifts
    after the body (`FALL_FOLLOW` in `camera.js`; `docs/measurements.md`).
  - **Speed, battery and distance are in the top left corner** (the left thumb covers the
    bottom left); the frame-rate readout is top right.
    Under them, `#top`: "TOP 26.0 mph · BEST 27.4" (the owner: "we should record your
    top speed in the upper left"): this ride's top (the largest |v| while riding, on the ground
    and not crashed; reset by Ride on the title screen, not by a respawn,
    `hud.newRide()`) and the best ever, kept in `tf-top-speed` (m/s); a new best is toasted ("New top speed 26.0 mph"). Toast rules
    and layout checks: `docs/features/speed.md`.
  - **Friends, not a race.** Up to two riders come along ("we are friends on an adventure
    ride together"): they lead a little ahead but let you pass ("if I send it and get in front for a bit that is fine"), follow a few metres behind for ten seconds, then drift back in front; they wait when you stop, come back when you fall, fall off now and then, and if you do not wait they catch up and take the front again ("the closest to a race we get"). No timer, positions or score. Picked on the Friends step (Solo = none); "friends should default to Howlau and Gent".

## Origin (moved from CLAUDE.md)

- Top-left HUD: the frame-rate readout is top right; `#top` reads "TOP 26.0 mph · BEST 27.4"; a new best is toasted ("New top speed 26.0 mph").
