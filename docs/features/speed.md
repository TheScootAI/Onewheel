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

## Battery range

The owner: "Just want to make it that on average we would get about 20 miles of range." `BATTERY_DRIVE` /
`BATTERY_IDLE` / `BATTERY_REGEN` in `physics.js`; drain is per metre of traction along the WAY OF TRAVEL (riding
switch drains the same; it once used the nose's sign, so switch regenerated). Measured with
`node tools/battery_range.mjs <m/s> 0 31200 [var]` (autopilot over the whole 25.5 mi of trail, 100% to the 3% floor):
before the tune 5 m/s 15 mi, 7 11, 8 9.3, 9 7.9, 11 6.0; after 5 m/s 32.5 mi, 7 23.5, 8 19.9, 9 16.9, 11 13.0, and
a ridden-with-speed-variation 8 m/s 19.1. Regeneration is about 2% of the drain (the trail is gently graded; 0.001
of a battery per mile). Pinned by `tests/physics.test.mjs` (17 to 23 mi at 8 m/s over a 6 km stretch).
