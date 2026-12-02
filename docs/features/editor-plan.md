# Trail editor: plan (parked, not started)

Status: **an idea, not built.** The owner (2026-12-02): "What about making a trail editor that i could
actually make some of these sections myself?"; then "I was thinking i could edit on a desktop with a
mouse and keyboard to make it easier. It could be in the same repo i suppose and just live at /editor?
I just consider this a prototype that we may not keep so i do not want to screw anything up on the main
game. Just thoughts right now. Maybe put together the plan and save it for when we have the art style
changes all locked in."

**Do not start until the owner has picked the art style(s)** (`docs/features/art-styles*.md` on the style
branches). The editor must draw with whichever look survives, and the style work changes the modules
it would reuse.

## Decisions so far

- Desktop, mouse and keyboard. Not a phone tool. (A phone only needs to PLAY a made section.)
- Same repo, served at `/editor`. A prototype that may be dropped, so it is **additive**:
  - its own entry (`editor/index.html`, `src/editor/`), its own Vite input, nothing in `main.js`'s
    boot path imports it;
  - the game's only change is a small, optional loader for authored sections (below), which does
    nothing when no section file is present;
  - deleting `editor/` and `src/editor/` must leave the game byte for byte as before (a test holds it).
- Separate repo was considered and parked: the editor has to run the REAL `land.js` and `physics.js`,
  and sharing them across repos costs more than it buys for a prototype.

## Why it is not a drawing tool

The trail is not a stored map. `land.js` generates it from a seed and every picker (berms, drops,
ruts, bridges, signs, traffic, wildlife) reads the same records. An editor that keeps its own idea of
the ground breaks "one world function". So:

1. The editor imports `land.js` and `physics.js` unchanged and previews the real ground.
2. A made section is **data**, like `FLOW_LIST` (numbers, not a picker; `setFlowSections`): outside its
   zone the world is byte for byte as without it.

## The section file (v1, to be designed with the owner)

A JSON record per section: where it sits (a slot or z range), length, a centre line as a few control
points (read back as a cubic, as flow lines are), a height profile, and features placed by distance
along the trail and side: berms, drops, steeps, ruts, rocks and roots, boulders, a ford or bridge,
skills features (seesaw, beam), a split, signs. Each feature is the game's own kind with the game's own
numbers, so it rides and looks like the real thing.

## Rules the validator must enforce (from the game's own rules)

- The riding surface never steps along the trail; decks and drops ease in.
- Nothing solid within a few metres of the centre line (landmark clear, jump-in distance).
- A bend no tighter than `FLOW_RADIUS` style limits; a berm wall grows over 9 m or more and no faster
  than `BERM_RATE`; grade within `MTN_GRADE` where it climbs.
- Ride it headlessly with the autopilot (`tests/helpers.mjs`) before it can be saved as "valid".
- Features that make friends wait (`ponder`, skirt) keep the friends' rules.

## Build order (each step shippable alone)

1. Section file format and a loader in the game, off unless a file is present. Test: no file, same world.
2. A read-only viewer at `/editor`: fly over the real ground, list features (`tools/where.mjs` logic).
3. Feature placement along a FIXED line (drop a berm, a rock, a drop; move, delete, undo).
4. Ride it: a button that opens the real game on the section (`?start=` and a section param).
5. Drawing the centre line and the height profile, with the validator live.
6. Export and import, and a way to promote a section into the main game's manifest.

Smallest useful first cut: steps 1 to 4.

## Open questions for the owner

- Where do made sections sit in the endless trail: replace a place slot, or splice between slots?
- Do friends and traffic ride made sections (they need lanes and `trailLane`)?
- Should a made section be a start-at checkpoint and a timed segment?
- Which art style(s) does the editor show (decided when the style work is locked in)?

## Cost and honesty notes

- Nothing here can be verified for feel in the container: no GPU, no mouse and keyboard session. Use
  `tools/shot.cjs` for pictures and the autopilot for ridability, and say so.
- Use fable for the design and the validator, opus for the editor UI, per CLAUDE.md.

## The three.js editor (https://threejs.org/editor/), checked 2026-12-02

The owner asked whether to use it. threejs.org is reachable again (CLAUDE.md's "not reachable" note is
out of date as of this date; recheck before relying on it either way). Read from its served source:

- It is a general scene editor: `Editor.js` holds a `THREE.Scene`, a signals-based event bus, a
  `History` of commands (`SetPositionCommand` and so on: undo and redo) and saves `scene.toJSON()`.
  `Viewport.js` uses `TransformControls` and its own `EditorControls`.
- It edits meshes, not our world. The trail is generated by `land.js`; physics never sees a scene
  object, so a bridge placed there would look right and not be rideable. It also has none of the
  game's rules (no steps in the riding surface, slope or clearance limits).
- So: do NOT use it as the trail editor. DO reuse its ideas and, where it saves time, its pieces:
  `TransformControls` (an addon already in `node_modules/three`), the command-object undo pattern
  (`History` + commands: one class per edit, each with execute and undo), and its `ViewHelper`.
- It is also a fine tool for previewing a new prop or character model before the asset pipeline.
