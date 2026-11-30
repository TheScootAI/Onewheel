# The board model

The owner, after Rootbeer was redone from a photo: "Wonder if you should do the same with the
onewheel." They sent a studio side view of a real Onewheel GT. It was used for **shape and colour
only**. The model has no logos, wordmarks or lettering, and the photo is not in the repository.

Code: `src/rider/board.js` (`makeBoard`, `poseBoard`, `setGuardColor`, `setBoardColors`), built in
code at boot with no downloads. The same model is used for the player's board, each friend's board and
the Workshop's bench board.

## Parts

All positions are in the `tilt` frame, with the axle at the origin.

- **Tyre.** A lathed carcass with a flat crown and round shoulders. Its crown is `WHEEL_R - LUG`, and
  `LUG` is 4.5 mm. Over it run 28 herringbone pitches of real geometry: one lug each side of the
  centre line, slanted back and wrapping the shoulder onto the sidewall, with the two rows half a pitch
  apart. Each lug stands out along the carcass normal, so its top is exactly `WHEEL_R` on the crown and
  never beyond it. The rubber carries a small seeded noise bump.
- **Rim and motor.** A dark metal dish inside the bead, with a raised motor cap in the middle. Nine
  vents each side make the spin read.
- **Rails.** A coloured rail guard (`guardMat`) over a dark spar (`plastic`) whose lower edge shows
  under it. The side profile is deepest at the axle (7.7 cm). The underside rises toward rounded
  ends (5.6 cm deep there), as in the photo, though the taper is gentler than the photo's.
- **Housings and bumpers** (`bumperMat`). The owner wants the bumper colour to cover the end caps and
  "the underneath part as well", so both are in it. The housing under each pad follows the rails'
  underside. The bumper tip is rounded in plan like the pad's end, its underside dips to the lowest
  point of the tip, and it rises round the end.
- **Footpads** (grip tape: a seeded grit texture used as both colour and bump). Each is a rounded
  rectangle, built in rings from the centre so that the dish is geometry. The edges sit 2 mm above
  the centre line. The pad kicks up 2.6 degrees (`KICK`) toward its end, with a 5 mm lip at the
  end and a rounded top edge.
- **Details.** Two sensor buttons by the axle toward the nose, a charge port toward the tail and an
  axle cover on each rail, all in dark plastic. There is a pinline along each pad's side, and light
  bars sit in the bumper ends (white at the nose, red at the tail).

The photo's fixed blue accent is gone. The rail colour is the accent, and the pinline shares
`guardMat`, so the owner's Workshop pick (or the character's colour) colours every accent. Friends
keep their character colours and black bumpers, as before.

## Rules that must not break

- **The contact points.** `dims.js` is unchanged. The pad top over each foot (z = +-`PAD_Z`, centre
  line) is at 0.0527 m above the axle. It was 0.0547, and the pose solver puts the sole at 0.052, so
  the feet now sit on the grip instead of 2.7 mm inside it. The tyre's lug tops are `WHEEL_R`.
- **No mirrored meshes.** `mergeStatic` bakes transforms, and a scale of -1 would turn faces inside out.
  Parts on the -x side are built there, or turned half round (`rotation.y = PI`).
- **Every part geometry has `position`, `normal` and `uv`.** `mergeGeometries` needs the same
  attributes on all of them.
- **`userData` stays `{ tilt, wheel, guardMat, bumperMat }`.** `rider.js` reads `tilt.matrix`, the
  Workshop's `restAngle` reads the parts and `bumperMat`, and the colour setters use the two materials.
- **The bumper is what touches** when the board is tipped tail down. `restAngle` now finds 0.357 rad
  (20 degrees; it was 0.313).

## Budget (software GL, measured 2026-11-30)

| | before | after |
| --- | --- | --- |
| one board: meshes (draw calls) / triangles | 11 / 3,472 | 8 / 7,240 |
| chase frame, High, `z=300`, player + 2 friends (calls / triangles, with shadow pass) | 251 / 2.055M | 239 / 2.073M |
| chase frame, Low, same | 213 / 0.863M | 202 / 0.880M |
| the Workshop (calls / triangles, with its shadow pass) | 47 / 17.5k | 41 / 25.0k |

That is +3.8k triangles per board, which comes to +17.6k a frame with three boards in both passes
(+2% on Low). There are 3 fewer draw calls per board, because the wheel's materials fell from 4 to 2
and the fixed accent material is gone. Low draws the same board. The extra triangles were judged not
worth a separate Low path through `main.js`, `friends.js` and `workshop.js`.

Not verified: the frame rate on a real GPU, and how the lugs look in motion on Low (no MSAA). Look for
shimmer on the tread in the chase camera.
