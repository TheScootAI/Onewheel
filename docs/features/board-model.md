# The board model

The owner, after Rootbeer was redone from a photo: "Wonder if you should do the same with the
onewheel." They sent a studio side view of a real Onewheel GT. It was used for **shape and colour
only**. The model has no logos, wordmarks or lettering, and the photo is not in the repository.

Code: `src/rider/board.js` (`makeBoard`, `poseBoard`, `setGuardColor`, `setBoardColors`), built in
code at boot with no downloads. The same model is used for the player's board and each friend's board.
The Workshop's bench board is the **hero** version of it (`makeBoard({ detail: 'hero' })`, below).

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
- **Details.** Two sensor holes either side of the axle and a round charge port toward the tail on each
  rail (the owner, from a GT photo, 2026-11-30: "There is no one big bolt in the middle. There are two in the middle and then then charge port. And those other four bolts you have are not needed." so no axle cover, no rail screws), all in dark plastic. There is a pinline along each pad's side, and light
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

## The hero board (the Workshop only)

The owner: "I think for the board couldn't you have one with more triangle in the workshop than what we
see when riding?" The Workshop shows one board close up, the chase camera shows three far off, so the
bench board is `makeBoard({ led: 1, detail: 'hero' })`: the same function, the same outline, heights,
`userData` and colour materials (`guardMat`, `bumperMat`: `setBoardColors` / `setGuardColor` work on
both, the Workshop's panel recolours it live), with finer geometry and extra parts. `makeBoard()` with no
`detail` is the riding board, unchanged (pinned: 8 meshes, 7,240 triangles).

What it adds (all built in code, no downloads; the helpers are the `hero*` functions in `board.js`):

- **Tread.** The riding board's 28 herringbone pitches, but each lug is two blocks with chamfered top
  edges and a sipe between them, and a lower shoulder lug sits half a pitch on, between neighbouring
  lugs (168 blocks). Tops stay exactly `WHEEL_R` on the crown. The carcass is lathed with 128 segments
  and a thin rib moulded round each sidewall.
- **Dirt.** A little trail dust in the grooves and on the shoulders and scuffed grey lug tops, as vertex
  colour (`tyreColor`; `mergeStatic(wheel, [], { colors: true })` keeps a `color` attribute for a
  material whose meshes all have one). Kept subtle on purpose: the photo's tyre is black, and a first
  try read brown.
- **Rim and motor.** A finer rim with a lip standing proud of the tyre's bead, a stepped motor cap with 18
  cooling fins round it, six bolts, a washer and the axle nut; the nine vents are pockets (a dark slot with
  a raised frame).
- **Frame.** Rounder bevels and smoother curves on the same rail, spar, housing and bumper profiles;
  a steel ring round each sensor hole and the charge port (no screws, no axle cover); the pinline is a
  rounded bead. Fasteners are a brushed steel material (dark metal read as holes).
- **Pads.** The same dished pad with more rings and a rounder top edge, and a raised **diamond grip
  pattern** as a 512 px normal map made on a canvas (`gripNormalTex`; mipmapped, which should keep it from crawling; not checked in motion).
- **Bumpers** get a rubber grain (bump map on `bumperMat`, so it follows the colour pick); the **light
  bars** are twelve LED cells in a bezel behind a clear lens (from the bench views the bar still reads as
  one bright strip). The rim is a shade lighter than the riding board's. Most of the hub (fins, bolts, vent
  pockets) sits behind the rail guards: it shows only through the gap under the rail and at low angles.

**When it is built.** `Workshop.prebuildStep()` builds one stage per call (the shop, the hero board, its
resting pose); `main.js` calls it from idle callbacks (a 500 ms timer where `requestIdleCallback` is
missing, which may include iPhone Safari; not checked) once the props, voices and timber have arrived, and only while the title
screen or the pause menu is up (riding holds it; the next pause resumes it). Opening the Workshop builds
whatever is left at once. It is kept once built, like the shop. `restAngle` no longer computes a `Box3`
per bisection step: it reads every frame vertex's (y, z) once and turns those (the hero has some 150k
vertices; both boards rest in about 50 ms together in Node).

**Rules.** Same as above, plus: the hero's frame box agrees with the riding board's within 2 mm on
every side, no wheel vertex is past `WHEEL_R`, and both rest tail down on the bumper at the same angle
(0.3567 rad riding, 0.3553 hero): all in `tests/boardstyle.test.mjs`. A new hero part on the wheel must
carry a `color` attribute if it uses the tyre's material, or none of that bucket keeps its colours.

| (software GL, 2026-11-30) | riding board | hero board |
| --- | --- | --- |
| meshes / triangles | 8 / 7,240 | 12 / 49,484 |
| the Workshop frame at 844 x 390, front (calls / triangles, with its shadow pass) | 41 / 25.0k | 48 / 109.5k |
| build time | 33 to 100 ms (Node) | 210 to 375 ms in Node; 150 to 1,250 ms in headless Chromium on a shared, loaded machine |

Low uses the hero board in the Workshop too: one 50k board and about 50 draw calls is far below a riding
frame on Low (about 200 calls, 0.8M triangles), and the Workshop draws nothing else. The ride is not
affected: friends and the player keep the riding board.

Not verified: frame rate and memory on a phone (the hero's geometry is about 6 MB of vertex data on the
CPU plus its GPU copy), how long the idle stages take on a phone (a stage could show as one dropped
frame on the title screen), and shimmer of the fine tread and screws while the view swings (the Workshop
has no MSAA; single frames cannot show it).
