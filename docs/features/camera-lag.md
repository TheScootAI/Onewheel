# Camera lag

The owner (2026-12-05): "When all these changes are done and live. I want to make a new branch to try something. Right
now when you turn the camera turns with the rider. Isn't a technique to have the camera to lag behind a bit? Because for
things like going through the boulders it is real herky jerky at low speed"

Branch `camlag` (an experiment, off `gamefeel`).

## What it does

The chase camera's heading (`ChaseCamera.yaw`, `src/camera.js`) used to ease straight onto the way of travel
(`sim.moveYaw ?? sim.yaw`, turned half round riding switch) at `2.4 + min(2.5, speed * 0.3)` per second. Weaving through
a boulder garden at walking pace, every flick of the nose came through to the view.

Now `followYaw(st, travelYaw, travelSign, speed, crashed, dt, lag)` runs two first-order stages in a row:

1. `aim` eases onto the way of travel at `(CAMLAG_BASE + speed * CAMLAG_GAIN) / lag` per second: slow at a standstill
   (1.6/s), quick at speed (10.4/s at 11 m/s).
2. The camera's yaw eases onto `aim` at the old rate.

Both stages are `x += wrapAngle(target - x) * (1 - exp(-rate * dt))`, so the result does not depend on the frame rate
beyond the stepping of a moving target that the old camera had too. The look-at point's lead also follows `aim` (not
the raw nose), so it does not twitch either.

| Constant | Default | Meaning |
| --- | --- | --- |
| `CAMLAG` | 1 | the amount; the first stage's rates are divided by it; 0: off |
| `CAMLAG_BASE` | 1.6 /s | first stage at a standstill |
| `CAMLAG_GAIN` | 0.8 /s per m/s | how much quicker with speed |
| `CAMLAG_KEY` | `tf-camlag` | where `?camlag=<n>` is kept |

Measured with `followYaw` alone (tests/camlag.test.mjs), at amount 1 against the old camera:

- nose zigzag of ±0.35 rad at 1.5 m/s: camera swing 0.31 / 0.12 / 0.06 rad at 0.5 / 1 / 1.5 Hz, old 0.47 / 0.29 / 0.20;
- held turn, steady lag behind the way of travel: 0.43 rad at 3 m/s turning 0.8 rad/s (old 0.24), 0.23 at 6 m/s
  turning 0.6 (old 0.14), 0.11 at 11 m/s turning 0.4 (old 0.08).

## The knob

`?camlag=<n>` (0 to 4) is kept on the device like `?speedscale` (main.js); `?camlag=default` forgets it; the build line
shows `camlag <n>` when it is not `CAMLAG`. `?camlag=0` is the old camera bit for bit (tested).

## Must not break

- `?camlag=0`: the old single stage, the same floating-point result every frame.
- A fall: the first stage stands aside (`aim` is the way of travel), so the fall camera (0.6/s, `FALL_FOLLOW`) is the old one.
- Riding switch: when `travelSign` flips, `aim` turns the same half turn at once, so the swing round is no slower than before.
- Look-back: its pose still uses the raw way of travel; the cut is unchanged.
- `snap()` (a new ride, a respawn) resets `aim` with the yaw.

## Not verifiable here

No GPU in the build sessions: how the lag feels on the phone, and whether 1 is the right amount, is for the owner to say
(`?camlag=0.5`, `?camlag=2` to compare).
