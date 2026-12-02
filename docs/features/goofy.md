# Goofy riders

The full text, moved verbatim from CLAUDE.md ("How the owner works"). The owner's decision and quotes also stay in CLAUDE.md, which wins if the two ever disagree. Paths are from the repository root.

- **Goofy riders** (the owner: "have Trooper and Ranger ride goofy"): right foot forward, chest facing the left of travel. `GOOFY` in `rider/rider.js` lists them; `Rider.goofy` is set from it by `main.js` (`setRider`) and `friends.js`. The pose solver only knows regular stance (left foot forward), so goofy is that stance seen in a mirror: `_pose` solves it for the mirrored board state (lean, steer and yaw rate negated, the board's tilt reflected), reflects every joint across the board's long plane and swaps left and right (and the two feet and their orientations), so a skinned character keeps its own anatomy. Ragdolls and getting up read the same joints, so nothing else changes. To make another rider goofy add the id to `GOOFY`.

The riding-straight motion (`idle.js`, `docs/features/rider-motion.md`) is stepped from the real sim before the mirror, and its head check is a facing angle signed by `travelSign` only, so a goofy rider looks back over the left (trailing) shoulder with nothing extra.

### As CLAUDE.md had it (moved 2026-12-02, verbatim)

- **Goofy riders** (the owner: "have Trooper and Ranger ride goofy"): right foot forward. `GOOFY` in `rider/rider.js` lists them; the pose solver mirrors the board state and reflects the joints. Add an id to `GOOFY` to make a rider goofy. Details: `docs/features/goofy.md`.
