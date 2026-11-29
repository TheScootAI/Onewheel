# Trail Float

A third-person onewheel ride on endless singletrack through a procedurally grown forest.
three.js r187 + Vite, plain ES modules, no game engine and no physics library.
`README.md` has the player-facing overview; this file is for whoever changes the code.

**Keep this file and `README.md` current.** When a change adds a module, a tool, an
asset pipeline, a control, a convention or a gotcha, update both in the same change.
The owner asked for this explicitly.

## Working with subagents

The owner's rule for every session and every repo: use subagents as much as possible. Act as the orchestrator. Split the work into jobs, give each to a subagent, run independent jobs in parallel, and choose each subagent's model by the job (the Agent tool's `model` option):

- `fable`: architecture, design, creative work, hard debugging, review that needs judgment.
- `opus`: substantial implementation of an agreed design, multi-file refactors, careful code review.
- `sonnet`: simple adjustments to existing logic, tuning numbers, small fixes, tests, docs, routine publishing.
- `haiku`: purely mechanical lookups (grep, listing files, formatting).

Brief each subagent fully, because it knows nothing else. Keep the conversation, the decisions and the final report in the orchestrating session, and say in the report which jobs went to which model. Do not use fable for everything: the owner wants cheaper models for simple work.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on :5173 |
| `npm test` | Headless tests (physics, jumping, places, world, mountains, landmarks, berms and pump tracks, the Sidewinder, steep drops, long steeps, great lakes, wildlife, trail traffic, ragdoll, friends, voices, warning signs, input mapping, load shedding, board style, skills features, time of day, the dev tools, the docs). About 2 minutes (measured 2026-11-29: 132 s; it was 15 s once). |
| `npm run build` | Production build into `dist/` (what GitHub Pages serves) |
| `npm run build:artifact` | Build for the claude.ai artifact: body-only `dist/artifact.html` + `dist/artifact-files.json` |
| `node tools/shot.cjs <url> <out.png> [waitMs] [w] [h] [js]` | Headless screenshot with software GL |
| `node tools/soundlevel.cjs [url]` | With the dev server running: loudness, brightness, peak and crackle of the mix at five speeds, then each of the wildlife's sounds and the trail traffic's cues (`passers`) over the mix at 7 m/s. The only check on sound there is here |
| `node tools/sidewinder_profile.mjs [--table]` | What the Sierra Sidewinder GPX says (length, grades, turns); `--table` prints the elevation table `src/world/sidewinder.js` carries |
| `node tools/cullcheck.cjs [preset] [z]` | With the dev server running: nothing on screen is missing from the culled instance buffers, and none is full |
| `node tools/testsum.mjs [pattern]` | The tests, a few lines out: failing files, test names, first error line (full log saved). Use it instead of reading `npm test` output |
| `node tools/shotset.cjs '<views json>' --out DIR` | Many screenshots with one Vite + browser of its own (`playtest`) |
| `node tools/where.mjs <kind>` | Count, spacing and first positions of a trail feature (`steep`, `pump`, `landmark`, `berm`, `skill`, any `trail*` export) |
| `bash tools/wt-setup.sh` | In a new worktree: link the main checkout's `node_modules` (none or an empty one otherwise) and print a free dev-server port |
| `node tools/ship.mjs` / `--mark-published` / `--push` | Test, build and print the Artifact `files` map of what changed (`publish`) |
| `node tools/merge_branch.mjs <branch>` | Merge a helper's branch, conflict line ranges, test summary (`merge-branch`) |
| `node tools/voice_add.mjs prompt\|fetch\|build <id>` | New recorded lines from the table in `tools/voices.mjs` (`voices`) |

Skills in `.claude/skills/`: `playtest` (verify a change), `publish` (ship a build and
give the owner a link), `add-scanned-asset` (Poly Haven ground / props / rider
characters), `tune-ride` (physics feel), `voices` (record new lines), `merge-branch`
(merge a helper's work), `brief-helper` (the brief and follow-ups for a subagent). When a
job is done by hand a third time, script it and point a skill at the script.

Hooks in `.claude/settings.json`: `session-start.sh` installs npm packages in cloud
sessions; `check-edit.sh` syntax-checks every edited JS file and runs `npm test` after
edits to code the tests cover. A hook failure message is real: fix it, don't work around it.

## How the owner works

- **Give a try-it link after every user-visible change**, with a short list of what
  changed. Use the `publish` skill. Don't batch several changes into one link.
- **Push every change to `main` as well as the working branch** (the owner said so on
  2026-11-28), so the GitHub Pages site always matches the artifact. Fast-forward only.
- The owner plays the build and reports by feel ("controls are opposite", "the fall is
  lame"). Treat those as bug reports about behaviour, reproduce with a test or a
  screenshot, then fix.
- Decisions already made, don't revisit without being asked:
  - Camera is third person only.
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
  - Default rider is **Michelle**. Shoe soles on the mannequin are dark, not white.
  - The rider **Rootbeer** is the owner (their name for it; it was first labelled
    "You"), built from a photo they sent (dark brimmed helmet,
    sunglasses, greying moustache, black hoodie with a red roundel, olive trousers, black
    knee pads, fingerless wrist guards with a red strap, blue shoes with white soles).
    It is generated by `tools/rider_rootbeer.mjs`; change the look there, not in the `.glb`.
  - **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) are made
    the same way, each by its own `tools/rider_<name>.mjs` restyle step, with the helpers they
    share (`kit(doc)`: prefix-tolerant joint lookup, joint positions from the inverse bind
    matrices, `jointBox`, `addRigid` gear; `paintThrough`, `neutral`, `blob`, `grid`) in
    `tools/rider_kit.mjs`. **Bolt** is Mixamo's X Bot (`Xbot.glb`): simplified from 49k to 20k
    triangles, white shell, emissive blue joints, a glowing visor that follows the shell.
    **Ranger** is the Ready Player Me model (like Gent and Rootbeer): campaign hat with a
    pinched crown, red buffalo-check flannel painted through the mesh (symmetric in x, since
    the coat's halves share texture space), khaki trousers, brown boots, painted brown hair,
    no moustache, an ochre day pack and a blue bedroll rigid on `Spine2`. **Pixie** is
    Michelle recoloured texel by texel (classified by colour and by where on the body the
    texel shows): hot pink trousers, white top, violet hair, mint glasses and headphones,
    white knee pads rigid on the shins. Her hair is her own ("Pixie is just a clone of
    Michelle. She needs a different hair style"): a spiky violet **pixie cut**, not Michelle's
    two puffs. The puffs are pulled in just under the scalp (Michelle's hair surface is also
    the back of her skull, so it is collapsed, not cut, and stays closed), and one mesh of
    about 120 tapered, ridged locks (1.5k triangles, vertex coloured dark violet to lilac) is
    laid over it, rigid on `Head`: combed out from a crown whorl, short at the back and sides,
    choppy on top, a fringe swept to her left, wisps at the nape. The headphone band is lifted
    2.4 cm to sit over it. Her crown is lower than Michelle's puffs, so `skin.js` (which scales
    by full height) draws her about 3% larger. Each was chosen to read differently from behind (what
    the chase camera sees). They have no voices until `voices.json` has an entry for them: a
    character without one is silent (`useVoices` skips it, `Chatter._can` returns false).
  - **HowLau** (display name exactly "HowLau"; id and file `howlau`) is a friend of the owner's,
    dressed from a photo the owner sent ("Make a character called HowLau for him"). Only the
    outfit comes from the photo: face, skin tone and proportions are the Ready Player Me base's.
    `tools/rider_howlau.mjs`: a round blue skate helmet (shell with a lip, six vents, a small
    red three-dot emblem, a red chin strap laid on the head with `surfaceOf` + `ribbon`), a
    blue-grey heather quarter-zip (dark collar and zip, black elbow-pad sleeves painted round
    both elbows, hard caps rigid on the forearms), a red roundel on the left chest (a flat
    textured patch placed with `rayHit` and skinned with `addLike`: the coat's halves share
    texture space and its chest is a few big triangles), navy cargo shorts with a yellow and
    black checkered race plate "59" painted on the **left** thigh (the photo has it on the
    same side as his watch; the trouser legs have their own texture space), black hard-cap
    knee pads, a black watch on the left cuff, black crew socks, navy shoes with pale soles,
    short black hair, no moustache. The base has no legs under its trousers, so below the
    shorts the trouser legs are narrowed to a calf and repainted as pad sleeve, skin (the
    body texture's own colour, normal map flattened there) and sock. The "59" and the roundel
    are SVG paths rendered by sharp (no fonts). Ids whose label is not the id with a capital
    first letter go in `RIDER_NAMES` in `main.js` (`riderLabel`: toasts and subtitles).
  - **Redwood (Easy) steers from anywhere on the touch screen** (the owner: "When in redwood mode there should only be the right stick for turning no matter where i touch. On the phone i tend to grab in the middle and sometimes it is the left stick and i can't turn"): `Input.steerOnly` (set by `setControls`) makes every touch the steering stick; Skyline still splits the screen at the middle. Pinned by `tests/input.test.mjs`.
  - Sticks (gamepad AND the two on-screen touch sticks, one mapping in
    `Input._sticks()`): left stick up/down = speed, right stick left/right = steer,
    and **nothing else**. Sticks moving the camera was tried and rejected ("nuts").
    Pinned by `tests/input.test.mjs`. Jump is Space, gamepad A or RB, and an on-screen
    button on touch screens (right edge, centred a little below mid-screen: the owner
    asked for it there). Stick steering is curved (`STEER_EXPO`) because the linear
    stick was "a tad too sensitive".
  - **Rail guards are coloured per character** (the owner: "have the different riders have different coloured rail guards"): `GUARD_COLORS` (now in `boardstyle.js`, re-exported by `rider/board.js`) / `setGuardColor(board, name)` (own `guardMat`, applied by `friends.js` `set`; the player's board goes through the Workshop style below). Not checked close up: from the chase camera the rails are a thin strip.
  - **The Workshop** (the owner: "Add a workshop from main menu where you can customize your board
    by picking the color of your railguards and bumpers for now. It should be it's own screen with
    the board up on a workbench in the resting position"). A **Workshop** button beside Ride opens
    its own screen (`src/workshop.js`, state `'workshop'` in `main.js`, also reachable from pause;
    Back, Esc, P or gamepad Start return to where it came from; Enter / Space do nothing there).
    Its own scene and camera on the same renderer, drawn straight to the canvas (no post, no
    MSAA: edges are a little jagged): a plank-top bench on a steel frame, pegboard with hung
    tools, a hanging shop lamp (the only shadow-casting light, a spot, so the globally patched
    directional-shadow chunk is not involved), all built in code and merged by material
    (`mergeStatic`): 49 draw calls and 18k triangles a frame with its shadow pass. While it is
    open the ride is neither stepped nor drawn; the scene is built on first open and kept.
    The board is a separate `makeBoard()` resting **tail down**: `restAngle()` tips it about the
    axle (the round tyre stays on the bench) until the frame first touches; it is the bumper that
    touches, at 0.313 rad (18 degrees). The view swings slowly until the player drags it (yaw
    within +-1.2 rad of the front, the wall is behind; no zoom). The panel sits on the right and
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
  - Wipe-outs use the full-body ragdoll, never a canned animation.
  - **Other people on the trail** (hikers, mountain bikers, kids on bikes, other onewheelers both
    ways; rangers and a "Karen" hiker who tell you off): sparse, random, never solid, never in the
    way. See "Trail traffic". Their spoken lines are one table (`SHOUTS` in `passersby.js`), and the
    recordings of the ranger's and the Karen's shouts are made from that exact text (see Voices).
  - **A mountain to climb** ("How about adding in going up a mountain, a spot to enjoy the
    view and then coming back down. Maybe a switchback or two along the way?"). It is the
    second place in the rotation so it is reached early (about 800 m in), the trail has two
    switchbacks on each side, and the crest ends at a lookout with a bench.
  - **The camera stays calm in a wipe-out** ("when I fall the camera does a lot of jiggling.
    It should not"). While `sim.crashed` there is no shake at all and the arm hangs from a
    point that drifts after the tumbling body (`FALL_FOLLOW` in `camera.js`), not from the
    ragdoll's pelvis itself. Measured over 3 s of a fall: the camera's frame-to-frame jerk
    went from 8 mm (173 mm worst) to under 1 mm, its aim from 1.15 degrees worst to 0.08.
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
  - **Friends, not a race.** Up to two riders come along ("we are friends on an adventure
    ride together"): they lead a little ahead by preference but let you pass ("if I send it and get in front for a bit that is fine"), follow you a few metres behind for about ten seconds, then drift gently back in front; they wait when you stop, come back to
    you when you fall, fall off now and then themselves, and if you do not wait they get
    up, catch up and take the front again ("the closest to a race we get"). No timer, no
    positions, no score. Picked on the title screen (the "With" row; none = solo).
- The owner plays on a phone held sideways (about 844 x 390 CSS px). The game now defaults to **High** everywhere, a phone included
  ("default to high quality not low", 2026-11-29): `pickQuality` falls back to High, and the saved
  preset key is `tf-quality-v2` so an older save of Low is dropped (a pick made from now on is
  kept); `adapt.js` sheds load on a phone that cannot hold it. The
  whole title screen must fit that height (`@media (max-height: 480px)` in `index.html`),
  and the FPS button there is how they can report real frame rates (the readout always starts off, by the owner's request, and is not remembered): ask for the readout
  (`60 fps  low  844x390  1.06M tris  155 calls`) when performance comes up. Their first
  readout was `60 fps  high  524x175  2.48M tris  194 calls`: they had picked High.
- **Sound has to be heard on the phone's own speaker** ("I am not hearing sound"). Three
  things stood in the way and none can be checked in the cloud container, so keep all three
  (the header of `audio.js` has the detail): sound may only start inside a tap, and iOS
  parks it again whenever the page is hidden, so `sound.unlock()` runs on every gesture;
  the iPhone ring/silent switch silences a web page unless it declares media playback
  (`navigator.audioSession.type = 'playback'`, or a looping silent `<audio>` on older iOS);
  and the mix was far too quiet (-28 dBFS riding, -47 standing still). `LEVEL` in
  `audio.js` (2.4) then put it near -19 dBFS at 15 mph and -29 at rest (measured when `LEVEL` was
  set; the grit has been turned down since, see below: not re-measured as a whole). The owner then
  said "the voices need to be louder": `VOICE_RMS` 0.11 / `VOICE_PEAK` 0.41, and the riding bed
  (tyre, grit, wind, motor, birds) ducks to `DUCK` 0.4 under a spoken line. **There is no sound on / off
  control** (the owner asked for it removed, 2026-11-29: the Sound button and the M key are
  gone, and an old saved `tf-mute` is ignored). If the owner still hears nothing, ask where
  they are playing (Claude app, Safari, home-screen icon) and about the phone's volume and
  ring/silent switch.
- **The tyre on dirt is the sound the owner cares about** ("the sound of the tire going
  over dirt when you are on a trail that is VERY ASMR"). It is `gritBuffer` in `audio.js`:
  not filtered hiss but separate grains, each a few milliseconds of ringing noise at its own
  pitch and place between the ears, with the odd pebble. Two looping layers (single grains
  at walking pace, a dense crunch at speed), louder leant into a carve, dull and quiet off
  the tread, silent in the air. What makes it crackle is the spread of grain loudness (a few
  loud, most quiet): `tools/soundlevel.cjs` shows that as `crest_dB`, 19 at walking pace
  against 11 for the old hiss. It has since been made sandier on request (very short, soft, closely matched grains, loose resonance,
  almost no pebbles): "less gravel and more sandy"; the gravel was "annoying, not ASMR" (10 dB down), "a smidge lower" (2 dB); then "still hard on the ears": `GRIT_LEVEL` 0.12 (4 dB more, and rounder), the grit's low-pass 800 to 2700 Hz, the tyre roll and the wind about 3 dB lower. At 7 m/s the mix went from -16.3 to -17.9 dBFS and its part above 2 kHz from -26 to -30. Tune it by the owner's ear; the tool only says it did not
  clip or vanish.
- **Bridge planks** (the owner: "a sound effect for going over bridges that sounds like going over wood planks. Thump Thump Thump Thump Thump real fast"): `Sound._planks()` in `audio.js`: one synthesised thump (band-passed noise knock + falling sine) per plank joint, `PLANK_PITCH` 0.42 m, so about 14 a second at 13 mph; only while grounded on a deck (`onDeck(x, z)` in `land.js`: the deck proper, not the ramps), at most 3 per frame. A bridge deck is about 6.8 m long, so about a second of it. Nobody has heard it; `soundlevel.cjs` does not play it.
- **Pushback beep and haptic buzz** (the owner: "When I hit pushback there should be a slight
  beep, then haptic feedback as it approaches nosedive territory. That is what the real onewheel
  does"). The board decides, `BoardSim` writes two fields every step and everything reads them:
  `sim.beep` goes true as the speed passes 22 mph (or deep duty pushback on a climb) and false 1 mph
  under it; `sim.haptic` (0..1) is 0 under 25 mph, rising linearly to 1 at the nosedive speed for
  the grade (or with overload as it builds). `Sound._warn()`: one soft 1.76 kHz beep (one pip,
  quiet: the owner asked for "just one beep", twice "a bit quieter") on the rising edge of
  `sim.beep`, then a pulsing band-passed square-wave buzz at `sim.haptic`, pulsing 5 to 14 times a
  second as it climbs. `haptics()` in `main.js` vibrates the phone (`navigator.vibrate`, Android
  only: iOS Safari has none) and rumbles a gamepad (`vibrationActuator`) at the same level. The
  HUD says Pushback over 22 mph and "Ease off — nosedive risk" once `sim.haptic` passes 0.5.
  Pinned by `tests/physics.test.mjs`.
  Neither audio nor vibration can be checked in the cloud container.
- **Voices** (the owner: "dialog voices for things like when people fall to make comments and
  such, or fun noises when people bonk etc. Use all the onewheel lingo"). Friends comment
  ("Yard sale!", "Send it!", "Feel that pushback? Ease off!") and everyone makes noises (ouch at
  a wipe-out, hup on a bonk, whoo after big air). **Who has a voice** (`public/assets/voices/voices.json`,
  checked 2026-11-29): the nine riders `michelle trooper gent rootbeer bolt ranger pixie howlau mannequin`
  (28 lines each, Rootbeer 29 with his catch phrase), the strangers `parkranger` (6) and `karen` (7), and
  the trail traffic `hikerf` `hikerm` (17 entries each), `biker` (10), `kidgirl` `kidboy` (15) and
  `wheeler` (10). **ElevenLabs budget** (account usage read 2026-11-29): creator tier, 6,958 of 128,620
  characters used this month, 121,662 left, next refill 2026-12-29; the running figures quoted below are
  as each batch was recorded. The first 22 lines of each rider are Suno speech takes, cut by
  `tools/voices.mjs` into one mono mp3 sprite per character, `public/assets/voices/<id>.mp3`,
  indexed by `voices.json`: `{ id: { file: 'voices/<id>.mp3', lines: { event: [{ t, d, text }] } } }`
  (`t`, `d` seconds into the sprite; `d` is also how long the speaker is busy). The Trooper and the Mannequin swapped voices on request ("I feel the mannequin voice and the trooper voices are reversed"): `TAKES` in `tools/voices.mjs` builds the Trooper from the deadpan-robot takes and the Mannequin from the skater-dude takes. Change a line in
  `tools/voices.mjs`, not by hand (one line can be redone alone with a `<id>.patch<i>.mp3` + `.align.json` beside the takes: line i of the script is replaced; Gent's "Chin up, old sport! Float on!" is such a patch, tightened to a natural flow). `chatter.js` decides, `Sound.say()` plays a segment through
  the same graph as everything else (so mute, pause, `unlock()` and the silent switch apply), panned
  to where the speaker is and quieter with distance, and `hud.say()` shows `Name: "line"` as a
  subtitle that the "Bonk!" / "X is down" notes cannot overwrite while it lasts. Rules, all for
  sparseness (the grit must not be buried): one speaker at a time; priority falls > water >
  bonk / air > passed / chase / pushback / start, a higher one drops pending lower ones (steep-drop talk sits between bonk / air and the chat: see below); quiet
  gaps and per-event cooldowns (a bonk is commented on about one time in three or four, never
  within 8 s of the last); never the same variant twice running; a friend further than 40 m, or
  lying down, says nothing; the player's own character only makes noises (and Rootbeer's catch phrase,
  below); solo rides only have those; nothing in the menu or paused. Who speaks is decided when the line is due, not
  when the event happened. Pinned by `tests/chatter.test.mjs`. Sprites load after the title
  screen, only for the characters on this ride (again when the pick changes), decode once the
  Ride tap has made the audio context, and a failure is a warning and a silent ride. Each sprite
  is normalised on decode (`VOICE_RMS`, `VOICE_PEAK` in `audio.js`): with `LEVEL` a line sits
  about 1 dB over the riding mix at the compressor, peaks 0.84 to 0.91. Nobody has heard them on
  a phone yet. `__tf.say(who, event, variant)` plays a line and shows its subtitle; `__tf.chatter`
  is the decider. In headless screenshots CSS transitions do not advance: set
  `style.transition = 'none'` on `#air` to see a subtitle.
  **Slow poke and steep drops** (recorded 2026-11-29): six more lines a character, lines 22 to 27
  of the script (`MORE` in `tools/voices.mjs`): `slowpoke` x2 (a friend who pulled over a long way
  ahead, when the player arrives), `dropWait` x2 (a friend standing at the lip: one as they stop,
  the other variant 5 s after it ends if they are still there, checked through `ctx.ponder`),
  `dropGo` x1 (rolling in alone), `dropCheer` x1 (the player dropped in first; any friend).
  Priority `P_DROP` 1.5: above the chat, below a trick or a fall. `main.js` `listen()` raises the
  drop events from `buddy.ponder`. They are a **continuation take** per character, appended after
  the 22 lines so none of those moved in the sprite (`<take>.2.mp3`; the Trooper's is
  `mannequin.3`, the Mannequin's `trooper.2`, because of `TAKES`). ElevenLabs `eleven_v4`, one
  generation each with a direction tag per line, voices in `EL_VOICES`: Pixie, Ranger and HowLau
  keep their own voice (Candy, Steven, Mike Deez); the other six were Suno takes and now speak
  these lines in a different, similar voice (Michelle: Lana; Trooper: Sigma Centauri; Gent:
  Timothy Pemberton Smythe; Rootbeer: Mason Reed; Bolt: Retro Robot; Mannequin: Jerry B. surfer
  dude). Nobody has listened to whether the change of voice jars. **The cuts:** the "transcript"
  the ElevenLabs connector returns for an eleven_v4 take is the prompt aligned to the audio (the
  direction tags come back as words), so it times words but proves nothing about what was said,
  and its times were 0.1 to 0.3 s out (clipped first and last sounds). `tools/voices_align_el.mjs
  <id> <words.json> <out> 22 <take.mp3>` drops the tags and snaps each cut to the quietest moment
  of the gap, then each line to its first and last sound (without the first-line argument it
  expects the whole 28-line script). For a real transcription attach the take's mp3 to the flow as
  a plain asset (`creative_attach_reference_file`) and transcribe that node (about 70 to 80
  characters a take): done for all nine, every take said its six lines word for word, no
  direction tag was spoken, and every word lies inside its line's cut. Rootbeer's "You first,
  buddy." and the Mannequin's "Bro, I grew a beard waiting!" carry the [chuckles] / [laughing]
  sound with them. Cost 2,053 characters for the takes and 661 for the checks; 125,906 of the
  month's 128,620 were left, next refill about 2026-12-29.
  **The strangers' shouts** (recorded 2026-11-29): two more sprites, `parkranger.mp3` (6 lines, event
  `ranger`) and `karen.mp3` (7 lines, event `karen`), line i = variant i of `SHOUTS` in
  `passersby.js`, which `tools/voices.mjs` imports as their script (`STRANGERS`), so subtitle and
  recording cannot differ. One eleven_v4 take each with a direction tag per line: the park ranger is
  "Declan Sage - Wise, Deliberate, Captivating" (deep, raspy American; [shouting sternly] etc.), the
  Karen "Jen Frankie - Entitled & Spoiled" ([shrill, indignant shouting] etc.). Real transcriptions
  (attached asset, `creative_transcribe_audio`): both said every line word for word, no tag spoken;
  cut with `voices_align_el.mjs <id> <words.json> <out> 0 <take.mp3>` (no quiet-gap warnings) and
  built with `node tools/voices.mjs <dir> parkranger karen`, which builds only the named speakers
  and merges them into the voices.json there (the nine riders' entries were compared: identical).
  A full run without names writes voices.json from scratch and drops any speaker whose take is not
  in `<dir>` (the takes are not in the repo), so rebuild by name. Per-line loudness in the sprites:
  ranger -15.6 to -17.2 dB, Karen -15.7 to -18.6 ("This is a hiking trail!" the quietest).
  Sprites are normalised like the rest (`VOICE_RMS` / `VOICE_PEAK`, about -18 to -19 dB mean like
  the riders' files): they read as shouts by delivery, not by level. They load on every ride, solo
  included: `rideVoices()` in `chatter.js` adds the `STRANGER_VOICE` ids to what `main.js
  syncVoices()` asks for; until a sprite has decoded (or if it fails: a warning) the shout falls back
  to the synthesised stand-in. 672 characters for the takes, 153 for the transcriptions; 125,081 of
  128,620 left. Nobody has heard them.
  **Rootbeer's catch phrase** (the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer
  Float. Get it?'"; recorded 2026-11-29). Chatter event `catchphrase`, ONE line, Rootbeer only:
  `SIGNATURE` in `tools/voices.mjs` (line 28 of his script, its event list is `SCRIPTS.rootbeer.events`).
  It is not in `EVENTS` (`SIGNATURE_EVENTS` in `chatter.js`), so the "every character has every event"
  test does not ask it of anyone else, and a character without the line is silent. One eleven_v4 take
  (Mason Reed, as his other ElevenLabs lines; `[warm, laid-back, proudly] I am Rootbeer... [short pause]
  Rootbeer Float. [with a proud little grin] Get it?`), the take `rootbeer.3.mp3` appended after the 28
  lines so none moved (voices.json diff: only the new entry; built with `node tools/voices.mjs <dir>
  rootbeer`, and a rebuild from the old takes first came out byte for byte the same). The joke is the
  beat after the first "Rootbeer" (about 0.5 s): `tighten()` would cut it to 0.22 s, so `SIGNATURE.keep`
  (0.6 s) is that line's longest kept pause. Real transcription of the attached take: "I am Root Beer
  Root Beer Float. Get it?", no tag spoken; cut first to last sound (0.20 to 4.06 s, `d` 4.08); cut and
  words in `tools/data/voice_takes/rootbeer.3.*`; the take (87 kB) was only in the session scratchpad
  and stays on the ElevenLabs flow `FNu11xqmAEMkZcs8HO6C`: put it back as `rootbeer.3.mp3` beside the
  old takes to rebuild. rootbeer.mp3 341 to 371 kB. 108 credits for the take,
  24 for the transcription (121,662 of 128,620 left). **Who says it, when** (`Chatter._catchphrase`, driven by `update()` from
  riding time, `CATCH`; nothing raises it): as the PLAYER's character (the one exception to "noises
  only", `_can`), once 4 to 7 s after the board first goes over 2 m/s on this ride (a `start` event is a
  new ride; a respawn is not; never while `crashed`), then again after 6 to 10 minutes of riding; as a
  FRIEND, when he first catches up (was over 2 m behind, now level or ahead within 15 m) or 20 to 40 s
  into the ride, whichever is first (catching up says it early only before his first time that ride:
  friends drop behind and catch up all the time), then every 5 to 8 minutes, within `HEAR_DIST` and not
  lying down.
  Priority `P_CHAT` with the usual quiet; anything higher (a stranger's shout, a fall) drops it, and one
  not said is tried again 10 s later (`CATCH.retry`); `COOLDOWN.catchphrase` 90 s. `main.js` gives
  chatter `speed`, `crashed` and per-friend `gap`. Checked in the real loop (headless, `__tf.run`, the
  indexed lines copied into `sound.voiceLines` by hand since nothing decodes without a tap): Rootbeer
  as the player with two friends said it at 10.8 s (it waits for the quiet after the friends' hello, so
  with friends along it lands nearer 11 s than 4 to 7), subtitle "Rootbeer: ..."; as a friend at
  67.8 s, the moment he was back within earshot (he had ridden ahead out of hearing from about 20 s).
  Nobody has heard it, nor its loudness beside his other lines. `tests/chatter.test.mjs` pins the rules.
  `tests/chatter.test.mjs` requires every
  event of every character in the real `voices.json`.
  **The trail traffic's greetings and hoots** (recorded 2026-11-29; the owner: "All the hikers and
  what not should have their lines recorded", plus lines they have heard people say: "Are you from the
  future?", "That looks so fun!", "How are you controlling that?"). Six more sprites, one voice id per
  voice (`PASSER_VOICE` in `chatter.js`: kind -> its voices; `PASSERS` in `tools/voices.mjs`: voice ->
  kind): hikers `hikerf` "Juliet - Natural Conversations" and `hikerm` "Mike Mathison - Friendly,
  Conversational & Engaged" (14 lines each), bikers `biker` "Alex - Young American Male" (10), kids
  `kidgirl` "Fena" (a young sassy girl: the library's child voices are Indian English, so these are
  the youngest-sounding American ones) and `kidboy` "Teddy Twinkle - Cute Cartoon Boy" (11 each),
  other onewheelers `wheeler` "Jeffery S - Cool, Expressive & Excited" (6: Whooo!, Yeehaw!, Send it!,
  Woo hoo!, Nice board!, Float on!). A voice's script is `passerScript(kind)`, every line of
  `LINES[kind]` once in order of first appearance; its voices.json entry has one list per mode
  (`oncoming`, `ahead`, `overtake`) in which item i is `LINES[kind][mode][i]` (a line in two modes points
  at the same segment twice). One eleven_v4 take each, a direction tag per line ([cheerfully],
  [curious, amazed], [excited, childlike voice], [excited whoop], [calling out] ...) and `[long pause]`
  between lines. **Cut on silence, not words**: `tools/voices_cut_gaps.mjs <id> <take.mp3> <out.align.json>
  [words.json]` takes the N-1 longest pauses as the cuts (and stops unless they stand out from the
  pauses inside a line: shortest cut 0.53 to 1.09 s against at most 0.26 s inside), because a hoot does
  not transcribe as the script's words (word counting slips a line). The real transcription (attached
  asset, scribe) is printed beside each cut: every line of the five talking voices was heard word for
  word inside its own cut; the onewheeler's "Whooo!" is heard as "Woo!", the other five hoots match. No
  tag was spoken. Built with `node tools/voices.mjs <dir> hikerf hikerm biker kidgirl kidboy wheeler`
  (the eleven earlier entries compared identical). Sizes: hikerf 146 kB, hikerm 133, kidboy 127,
  kidgirl 126, biker 95, wheeler 61: 688 kB more on every ride, loaded like the strangers'
  (`rideVoices()`). The takes (200 to 500 kB each, too big to commit) were in the session scratchpad
  (`stranger_takes2/`, gone after a reboot) and stay on the ElevenLabs flow `9Z0o3itDNA9uFCvFZF2w`;
  the cuts and transcriptions are committed in `tools/data/voice_takes/` (`<id>.align.json`,
  `<id>.words.json`), so a rebuild needs only the mp3s put back beside them. 2,564 characters for the
  takes, 723 for the transcriptions; 121,794 of 128,620 left. Nobody has heard them.
- **Control modes** (the owner: "add a simple control mode. You just go 13 mph and all you do is turn and jump. It is called Redwood (Easy) Mode. Current controls are Skyline (Advanced) mode"). `src/controls.js`: `redwoodThrottle(v)` is a proportional lean that holds 13 mph (`REDWOOD_SPEED`); `main.js` `drive()` gives the board the player's steer and jump with that throttle in place of the sticks / keys' own (Skyline, the default, passes `input` through untouched). The title screen's **Controls** row (`#controlsPick`, `data-c`) picks it, remembered in `tf-controls` (`?controls=redwood` forces it); `body.easy` hides the lean instructions (`.adv`) and a toast says so on starting. Friends keep their own pace (8 m/s, so they ride off and wait: see Friends). **Speed picker** (the owner: "For redwood mode have a speed selection on the left. 10.15.20 mph speeds to select"): `#speedPick`, (Bug once shipped: `Number(null)` is 0, which is Stop, so a fresh Redwood ride stood still and jump, which needs 1.2 m/s, did nothing: only parse a saved or `?mph=` value that exists.) four buttons on the left edge while riding in Redwood (`body.easy.riding`, all devices): 20 on top, 15, 10 at the bottom, then STOP (holds a standstill, not remembered; the owner: "10 mph in bottom and 20 on top and stop button at bottom"); keys 1 2 3 and 0, `REDWOOD_CHOICES` in `controls.js`, `redwoodThrottle(v, target)`; the pick is kept in `tf-redwood-mph` (`?mph=` forces it); 13 mph until one is picked. Pinned by `tests/redwood.test.mjs`. The LEAN tutorial sign still stands (it is the same trail for both).
- **Pause / back to the menu** (the owner: "how can I get back to home screen/settings?": a phone had no way). Keyboard P or Esc, gamepad Start (button 9), and on touch screens `#pauseBtn` (top right, 48 px, `(pointer: coarse)` and riding only; the frame-rate readout moves left of it). It calls `pause()`: the title screen comes back with Ride to continue, and the rider / friends / detail rows work there (a detail change reloads).
- **Goofy riders** (the owner: "have Trooper and Ranger ride goofy"): right foot forward, chest facing the left of travel. `GOOFY` in `rider/rider.js` lists them; `Rider.goofy` is set from it by `main.js` (`setRider`) and `friends.js`. The pose solver only knows regular stance (left foot forward), so goofy is that stance seen in a mirror: `_pose` solves it for the mirrored board state (lean, steer and yaw rate negated, the board's tilt reflected), reflects every joint across the board's long plane and swaps left and right (and the two feet and their orientations), so a skinned character keeps its own anatomy. Ragdolls and getting up read the same joints, so nothing else changes. To make another rider goofy add the id to `GOOFY`.
- **Full screen.** iPhone Safari has no fullscreen API, and in landscape its bars leave a
  viewport only about 874 x 292 CSS px. The page is an installable web app
  (`public/manifest.webmanifest`, `apple-*` meta tags, icons from `tools/make_icons.mjs`):
  opened from the home screen it has no browser bars. The title screen shows a hint for
  that on iPhone and a Full screen button where the API exists, and must fit 292 px of
  height (`@media (max-height: 340px)` drops the control help).
- **The trail has to read at a glance.** The owner could not see it when the tread was
  only slightly paler than the forest floor. It is now a pale dirt ribbon with a darker
  shoulder (`terrain.js`), grass keeps 0.4 m clear of the edge (`groundcover.js`) and
  the camera sits high enough to see the trail past the rider (`camera.js` `rise`).
  Check the four-place phone-preset screenshot before changing ground colours.
- "Much better graphics" is a standing goal. Real scanned assets beat procedural
  stand-ins; see `add-scanned-asset`.

## Verifying changes (read this before claiming something works)

1. `npm test` covers the headless core (physics, land and every trail feature, ragdoll, util,
   friends, wildlife and traffic logic, chatter, presets) and the stick mapping in `input.js`
   (with faked browser globals); about 2 minutes. `node tools/testsum.mjs [pattern]` is the
   cheap way to read it. It cannot see anything visual.
2. Anything visual needs a screenshot you actually look at. This container has no GPU:
   Chromium renders with SwiftShader at well under 1 fps, so
   - always add `?frames=3` (the render loop stops after N frames) and drive the game
     through `window.__tf` (see `playtest`);
   - a continuously running loop makes `page.screenshot` time out;
   - **frame rate, audio, touch and gamepad cannot be verified here.** Say so.
3. Check the console output `shot.cjs` prints: shader compile errors show up there and
   otherwise just render black or pink.
4. `renderer.info.autoReset` is off and `frame()` resets it once per frame, so the
   frame-rate readout (F, or the FPS button on the title screen) counts the whole frame.
   In `__tf` scripts call `info.reset()` yourself before the frame you measure.

## Layout

Every module, test, tool and skill is listed here; `tests/docs.test.mjs` fails when a file named
in this tree is gone or a `src/` module is missing from it. **A new module goes into this tree in
the same change.**

```
src/
  main.js            boot, game state (menu | riding | paused | workshop), tick() / present(), debug hooks (window.__tf)
  offline.js         registers the service worker (public/sw.js); ?nosw turns it off
  quality.js         detail presets; everything expensive scales from these
  input.js           keys, mouse, touch sticks, gamepad: one stick mapping (Input._sticks)
  controls.js        Redwood (Easy) mode: the throttle that holds a picked speed (no three.js; tested)
  camera.js          chase camera (third person only), calm in a wipe-out
  hud.js             speed, battery, distance, TOP / BEST, toasts, subtitles
  audio.js           all sound: synthesised mix, grit, planks, warnings, animals, passers-by; voice sprites
  post.js            light shafts, bloom, grade (MSAA scene target only)
  chatter.js         who says what: friends' comments and everyone's noises (no three.js; tested)
  course.js          which ride: the endless trail, or the Sidewinder downhill first (tf-course; land.js setCourse)
  timeofday.js       day or sunset: the light presets (TIME_PRESETS) and the remembered pick (tf-time); read once at boot by env.js (no three.js; tested)
  boardstyle.js      the Workshop's colour choices: palette, defaults, saved JSON, rail / bumper colours (no three.js; tested)
  workshop.js        the Workshop screen: its own scene (bench, pegboard, lamp, the board at rest) and the colour panel
  downloads.js       watches three's default loading manager: file counter, failed URLs
  adapt.js           load shedding when the GPU cannot hold the preset (no three.js; tested)
  util.js            math, seeded noise, CellCache, deepestOverlap (no three.js)
  world/
    land.js          THE world: trail curve, height field, biome fields, places, berms, pump tracks and their circuits, steeps, signs, landmarks. Pure functions.
    sidewinder.js    the Sierra Sidewinder's real elevation profile (from its GPX) and the numbers its zone is laid out with (no imports; land.js builds the ground)
    env.js           sun, sky (with three far ranges of hills), fog, shadow rig, global shader-chunk patches, shared GLSL
    terrain.js       quadtree ground tiles + 4-layer scanned ground material (terrainVariant for the ruts)
    trees.js         tree prototypes (ez-tree) + shared foliage GLSL
    forest.js        tree placement, 3 LODs, impostor atlas, trunk collision
    groundcover.js   scanned props + grass / flower cards, per 12 m cell; rocks and logs on the tread
    water.js         water surfaces laid over what land.js carves, per 32 m cell
    structures.js    what people built at the places: bridges, log cabins, a mountain's lookout (instanced boxes and logs)
    lakeplan.js      what stands, floats and paddles at a great lake, where, and where each moving thing is at time t (no three.js; tested)
    greatlake.js     draws a great lake: one sheet of water, the sand, dock, boats, sails, birds, reeds, its cabin
    ruts.js          a long steep's ruts: a fine strip sampled from surfaceHeight over the tread, in the ground's own material
    signs.js         trail signs: warnings, STEEP DROP, LONG STEEP, trailhead, tutorial, PUMP TRACK, SKILLS (canvas-painted atlas, no downloads)
    skillplan.js     trail skills features beside the trail (seesaw, skinny, drop, log ride, wooden wave): where, shape, what the wheel rides on (no three.js; tested)
    skills.js        draws them: timber boxes and logs per feature, a seesaw's plank tipped by skillplan's own function
    landmarks.js     what shows from far off: TV tower, barn, power line, fire lookout, wind turbines, water tower (baked boxes and cylinders, a far-draw fog of their own)
    fauna.js         wildlife logic: who lives in each 40 m of trail, and each animal's state machine (no three.js; tested)
    critters.js      the animals' models (lofted tubes, vertex colours, a few bones) and their poses
    wildlife.js      draws them: an instanced mesh per species, bones in a texture, view culling
    passersby.js     trail traffic: the encounter director, rangers placed by position, lanes, passing, shouts and greetings (no three.js; tested)
    folk.js          the hiker, the bike (a kid's is the same, smaller), another onewheeler, a ranger's truck: lofted tubes, a few bones
    traffic.js       draws them: four instanced meshes, bones and four clothes colours per person in a texture
    blank.jpg        stand-in for unused ez-tree photos (vite.config.js alias)
  rider/
    physics.js       BoardSim. Sign conventions are defined at the top of this file.
    buddy.js         a friend's riding brain: lead, pace, wait, yield, return to a fallen player, fall, chase, stop and think at a steep drop (no three.js; tested)
    friends.js       the two friends' boards, bodies and characters around buddy.js
    dims.js          board dimensions shared by physics and models
    board.js         board model + poseBoard(); rail guard and bumper colours
    rider.js         pose solver (IK), mannequin, goofy stance, hands joints to skin / ragdoll
    skin.js          rigged character driven by the solved joints
    ragdoll.js       Verlet ragdoll for wipe-outs
    merge.js         collapses rigid parts into few draw calls
    dust.js          tyre dust
tests/
  helpers.mjs                 autopilot ride and shared helpers (plain Node)
  passersby-harness.mjs       player, two friends and the trail traffic, headless
  adapt.test.mjs berms.test.mjs boardstyle.test.mjs buddy.test.mjs chatter.test.mjs
  docs.test.mjs fauna.test.mjs greatlake.test.mjs input.test.mjs jump.test.mjs
  landmarks.test.mjs longsteep.test.mjs mountain.test.mjs passersby.test.mjs physics.test.mjs
  places.test.mjs ragdoll.test.mjs redwood.test.mjs sidewinder-course.test.mjs sidewinder.test.mjs
  signs.test.mjs skills.test.mjs steepdrop.test.mjs timeofday.test.mjs tools.test.mjs world.test.mjs
tools/
  testsum.mjs                 the tests, a few lines out (failing files, names, first error)
  where.mjs                   count, spacing and first positions of a trail feature
  shot.cjs                    one headless screenshot (software GL)
  shotset.cjs                 many screenshots with one Vite + browser of its own
  soundlevel.cjs              loudness, brightness, peaks and crackle of the mix (dev server running)
  cullcheck.cjs               nothing on screen missing from the culled instance buffers
  ship.mjs                    test, build and list what to publish (publish skill)
  merge_branch.mjs            merge a helper's branch, conflict ranges, test summary
  wt-setup.sh                 ready a git worktree (node_modules link, free port)
  make-artifact.mjs           the claude.ai artifact build (npm run build:artifact)
  sw-manifest.mjs             the service worker's file list (path -> hash, bytes)
  make_icons.mjs              home-screen icons
  pack_ground.py              Poly Haven ground layers -> public/assets/ground
  pack_structures.mjs         timber texture for bridges and cabins
  build_props.mjs             scanned props to a triangle budget
  build_riders.mjs            rider characters (strip animations, cap textures)
  rider_kit.mjs               helpers shared by the rider restyle steps
  rider_rootbeer.mjs rider_bolt.mjs rider_ranger.mjs rider_pixie.mjs rider_howlau.mjs
  voices.mjs                  every spoken line's script; builds the voice sprites and voices.json
  voice_add.mjs               new or redone lines for a speaker (voices skill)
  voicelib.mjs                pure helpers for voice_add.mjs (tested)
  voices_align_el.mjs         cut an ElevenLabs take by its aligned words
  voices_cut_gaps.mjs         cut a take on its silences (hoots)
  sidewinder_profile.mjs      what the Sierra Sidewinder GPX says
  data/                       sidewinder.json (the GPX points), voice_takes/ (cuts and transcriptions)
.claude/
  settings.json               the two hooks
  hooks/                      session-start.sh, check-edit.sh
  skills/                     add-scanned-asset brief-helper merge-branch playtest publish tune-ride voices
docs/
  lessons.md                  lessons learned building each feature (history; the binding rules stay here)
public/
  sw.js                       the service worker
  manifest.webmanifest        installable web app
  assets/                     ground/ props/ rider/ structures/ voices/ grass_card.webp (generated; see tools/)
```
src/
  main.js            boot, game state (menu | riding | paused), tick() / present(), debug hooks
  offline.js         registers the service worker (public/sw.js); ?nosw turns it off
  quality.js         detail presets; everything expensive scales from these
  input.js camera.js hud.js audio.js post.js
  chatter.js         who says what: friends' comments and everyone's noises (no three.js; tested)
  course.js          which ride: the endless trail, or the Sidewinder downhill first (tf-course; land.js setCourse)
  timeofday.js       day or sunset: the light presets (TIME_PRESETS) and the remembered pick (tf-time); read once at boot by env.js (no three.js; tested)
  boardstyle.js      the Workshop's colour choices: palette, defaults, saved JSON, rail / bumper colours (no three.js; tested)
  workshop.js        the Workshop screen: its own scene (bench, pegboard, lamp, the board at rest) and the colour panel
  downloads.js       watches three's default loading manager: file counter, failed URLs
  adapt.js           load shedding when the GPU cannot hold the preset (no three.js; tested)
  util.js            math, seeded noise, CellCache, deepestOverlap (no three.js)
  world/
    land.js          THE world: trail curve, height field, biome fields, berms, pump tracks and their circuits. Pure functions.
    sidewinder.js    the Sierra Sidewinder's real elevation profile (from its GPX) and the numbers its zone is laid out with (no imports; land.js builds the ground)
    env.js           sun, sky (with three far ranges of hills), fog, shadow rig, global shader-chunk patches, shared GLSL
    terrain.js       quadtree ground tiles + 4-layer scanned ground material
    trees.js         tree prototypes (ez-tree) + shared foliage GLSL
    forest.js        tree placement, 3 LODs, impostor atlas, trunk collision
    groundcover.js   scanned props + grass / flower cards, per 12 m cell
    water.js         water surfaces laid over what land.js carves, per 32 m cell
    structures.js    what people built at the places: bridges, log cabins, a mountain's lookout (instanced boxes and logs)
    lakeplan.js      what stands, floats and paddles at a great lake, where, and where each moving thing is at time t (no three.js; tested)
    greatlake.js     draws a great lake: one sheet of water, the sand, dock, boats, sails, birds, reeds, its cabin
    ruts.js          a long steep's ruts: a fine strip sampled from surfaceHeight over the tread, in the ground's own material (terrain.js terrainVariant)
    signs.js         trail signs: the warnings before sharp bends, STEEP DROP before each steep drop, LONG STEEP before each long steep and the tutorial signs at the start and a pump track's (land.js trailSigns / trailSteepSigns / trailLongSigns / tutorialSigns / pumpSigns; canvas-painted faces, no downloads)
    skillplan.js     trail skills features beside the trail (seesaw, skinny, drop, log ride, wooden wave): where they stand, their shape, what the wheel rides on (no three.js; tested)
    skills.js        draws them: timber boxes and logs per feature, a seesaw's plank on a pivot tipped by skillplan's own function
    landmarks.js     what shows from far off: TV tower, barn, power line, fire lookout, wind turbines, water tower (land.js trailLandmarks; baked boxes and cylinders, a far-draw fog of their own, no downloads)
    fauna.js         wildlife logic: who lives in each 40 m of trail, and each animal's state machine (no three.js; tested)
    critters.js      the animals' models (lofted tubes, vertex colours, a few bones) and their poses
    wildlife.js      draws them: an instanced mesh per species, bones in a texture, view culling
    passersby.js     trail traffic: the encounter director, rangers placed by position, lanes, passing, shouts (no three.js; tested)
    folk.js          the hiker, the bike (a kid's is the same, smaller), another onewheeler, a ranger's truck: lofted tubes, a few bones
    traffic.js       draws them: four instanced meshes, bones and four clothes colours per person in a texture
  rider/
    physics.js       BoardSim. Sign conventions are defined at the top of this file.
    buddy.js         a friend's riding brain: lead, wait, return to a fallen player, fall, chase, stop and think at a steep drop (no three.js; tested)
    friends.js       the two friends' boards, bodies and characters around buddy.js
    dims.js          board dimensions shared by physics and models
    board.js         board model + poseBoard()
    rider.js         pose solver (IK), mannequin, hands joints to skin / ragdoll
    skin.js          rigged character driven by the solved joints
    ragdoll.js       Verlet ragdoll for wipe-outs
    merge.js dust.js
tools/               asset pipelines, artifact build, screenshot helper
tests/               node:test suites + helpers (autopilot ride)
public/assets/       ground/ props/ rider/ structures/ grass_card.webp  (generated; see tools/)
```

## Rules that keep it working

**Headless-testable core.** `util.js`, `world/land.js`, `world/fauna.js`, `world/passersby.js`, `rider/physics.js`, `rider/buddy.js`,
`rider/dims.js`, `rider/ragdoll.js`, `world/lakeplan.js`, `world/sidewinder.js`, `world/skillplan.js`, `course.js`, `timeofday.js`, `boardstyle.js` and `chatter.js` must not import three.js or touch the DOM. The
tests and the autopilot depend on that.

**One world function.** Physics, meshing and placement all sample `land.js`. Never give
a mesh its own idea of the ground. The world is endless: no global arrays of objects,
everything is generated per cell from a seeded RNG and cached in a `CellCache`.

**Places** (`land.js`: `placeAt`, `trailPlaces`, `PLACE_PERIOD`) are somewhere to arrive at
every 520 m of trail, in a fixed rotation: meadow, mountain, stream, lake, cabin, river
(`PLACE_ORDER`); every second meadow (slot 7, 19, ...) is a great lake instead (see "Great lakes"), and every fourth mountain with the stream after it (slots 8 and 9, 32 and 33, ...) is a Sidewinder, a downhill two slots long (see "Sidewinder"). A place is a small record of numbers that everything reads: the trail
profile levels itself beside water (`flat`), a mountain's record carries its ridge and
lookout, `groundHeight` cuts and fills the bed and
builds the rim, `treeDensity` opens the meadow and clears the shore, `waterAt` gives the
signed distance to the shore for the water mesh, the plants and the physics (riding in
deeper than `WADE_DEPTH` is a wipe-out, cause `water`). Rules learned building them:
- Shape wide things on `offTrail(x, z)` (offset from the trail at the same z), never on
  `nearestTrail`: the nearest point jumps on the inside of a bend, which tore 5 m steps
  into the lake bed.
- A place's influence must end inside its slot (`PLACE_PERIOD` > twice its reach) and must
  fade to nothing before it ends, or the ground steps at the boundary.
- Water must sit in a basin: the bed is cut *or filled* to one profile, and ground that
  would lie below the surface nearby is built up into a rim that falls away gently.
- Running water is a wavy line in world space crossing the trail, level where it crosses
  and following the big shapes of the land further off. The trail goes over on a bridge:
  `trailBridges` finds the span (wherever the water cut the ground from under the deck's
  full width), `surfaceHeight` is what a wheel rides on (ground, or deck), and
  `structures.js` builds what you see. Physics uses `surfaceHeight`; meshes use
  `groundHeight`.
- **The riding surface must never step along the trail.** The board follows the surface
  with a free-falling body, so a step up reads as the ground rising at 100 m/s: a bridge
  5 cm proud of the tread threw riders, and climbing back onto a deck from its side
  launched the board 150 m. Decks ease into the ground at both ends, and `_advance` treats
  any real step as a wall (over `STEP_MAX`) or a kerb.
- A cabin is a place too: a levelled pad, a clearing, and a footprint nothing grows in
  (`cabinDistance`). `structures.js` builds it from instanced boxes and logs and is a
  physics collider (`kind = 'cabin'`).
- Places need no downloads: the world's shape is maths, water is a shader on the shared
  noise texture. Anything that does need files must load after the title screen and swap
  in (see "Load order is a feature"): the timber for bridges and cabins does exactly that.
  The material starts with one-pixel stand-ins of the texture's average colour and
  `Structures.loadTextures` replaces their images, so there is no recompile and no pop.

**Mountains** (`land.js` `mountain(k)`, `structures.js` `buildLookout`, pinned by
`tests/mountain.test.mjs`) are a ridge lying across the route. The trail climbs it in
switchbacks (two hairpins), runs along the level crest to a lookout at the hairpin on the
end of the crest, and descends the other side the same way. The zone is `s0 ± 250`
(`MTN_HALF`) with `s0 = k * 520` exactly: no jitter, it fills its slot. Rise is 29 to 45 m
depending on the mountain (the first is 38 m), about 1 km of trail in 500 m of z. The place
record has `s0, k, side, half, top` (metres climbed), `level` (crest height), `xc`, and
`lx, lz` (the lookout, the apex of the crest hairpin). Things to know:
- **A metre of `s` is not a metre of trail.** The trail is `x = f(z)` and `s` is world z, so
  it cannot double back; a switchback is a leg up to about 76 degrees off the z axis
  (`|trailDX|` up to about 4.2), and a metre of `s` can be four metres of trail. Anything
  that means "so many metres along the trail" MUST use `trailAhead(s, dist)` and
  `trailLength(a, b)`, never `s + dist`. `trailCurvature(s)` is exported too.
- Hairpins are at `s0` (the lookout), about `s0 ± 91` and about `s0 ± 168`. The inner ones
  and the lookout are about 8.8 m radius, the outer ones 6.1 to 7.8 m; ordinary trail never
  turns tighter than about 15 m. Inside a zone `x = line(z) + side * A * cos(W (z - s0))`
  replaces the wander's short wiggles; the line it swings about is the wander's two long
  sine terms (`sweepX`).
- **The ridge is terraced to suit the trail.** Across the width the trail uses, the height
  depends on z alone and rises by exactly the design grade per metre of trail (`MTN_GRADE`
  0.115, balanced between climb and descent so the far foot lands on the terrain; worst
  measured over 20 mountains 14.3%). So the tread lies on the hillside with no cut along its
  centre line: gentle benches along the rows of hairpins, steep faces between. The table is
  `m.H`, built once per mountain.
- Under the ridge the rolling hills are pressed flat to the level of the foot (`mtnGround`),
  or a tread climbing at a set grade could not lie on the ground. The tread's profile adds
  the face after the usual low-pass along the trail.
- `nearestTrail` has a mountain path (`nearestOnMountain`): Newton started from the point at
  the same z lands on whichever leg that happens to be, so it finds the legs passing above
  and below the point directly (where the zigzag crosses the point's x) and refines each.
  Error at most 0.07 m within 8 m of the trail.
- Hairpin radius (about 8.8 m) is deliberately larger than `TRAIL_BLEND` (8 m, how far the
  tread shapes the ground): the place where the nearest leg changes inside a bend then lies
  beyond the tread's influence, so the ground has no crease there.
- The band (`mtnBand`) is 1 across the width the trail uses and falls away steeply from 9 m
  outside the hairpins (`MTN_SHOULDER`), easing out at the bottom over 85 m. It is measured
  from the line the zigzag swings about, not from a fixed x.
- `relief(x, z)` is how far the ground has been raised above the lie of the land (0 off a
  mountain). `treeDensity` thins the forest with it (open from a third of the way up, the
  crest all but bare) and clears the lookout and its outlook. `env.js` thins the haze with it
  too (`HAZE_LIFT`: 0.42 of it gone at the top, eased over time, snapped for test views with
  `env.update(camera, dt, snap)`); not by more, because trees are only drawn out to
  `quality.treeRange` and haze is what hides where they stop. The sky draws three far ranges
  of hills beyond anything drawn: that is what there is to look at from the top.
- No rocks, roots, kickers or drops on a mountain (`ordinary(s)` is 0 there).
- The lookout (`buildLookout(place, material)`): a log bench facing out, a log rail fence in
  an arc along the outside edge, a signpost and a stone cairn. 43 instances in two instanced
  meshes, no colliders, nothing nearer than 2.6 m to the centre line; streamed like cabins
  under key `'m' + k`. `trailMountains(s0, s1)` lists them. `main.js` shows a toast at the
  lookout, once per mountain ("Summit · 124 ft up", metres when the HUD is in km/h).
- Lessons from building it:
  1. Low-passing the mountain's height along z with the rest of the profile gave 21% at the
     hairpins: the terraces smear into one ramp. The face is added after the smoothing.
  2. Leaving the rolling hills under the ridge gave the same problem from the other side
     (their slope across a leg is a grade along the next hairpin): flatten them under the band.
  3. Pulling the whole wander straight toward a centre line made a bend under 5 m radius at
     the foot wherever the wander stood far off to one side, and a band measured from a fixed
     x left the outer hairpins hanging off its edge (25% grades on the mountains at 7 and
     13 km, found only by scanning twenty). **Check every change against many mountains, not
     the first: the wander differs under each.**
  4. A broad round shoulder beyond the lookout left nothing to look down on: the fall has to
     start just outside the rail.
  5. The first mountain is not enough of a test: `tests/mountain.test.mjs` checks the
     geometric rules on every mountain in the first 30 km.

**Sidewinder** (the owner: recreate "the best onewheel trail", the Sierra Sidewinder Trail near
South Lake Tahoe, from its GPX; then "Build it as a separate ride from the menu as well as a spot
you come to?"; `world/sidewinder.js`, `land.js` "Sidewinder", `course.js`, pinned by
`tests/sidewinder.test.mjs` and `tests/sidewinder-course.test.mjs`). A downhill: a zone of
switchbacks that only goes down, every one a berm.
- **What the GPX says** (`tools/data/sidewinder.json`, 79 points; `node tools/sidewinder_profile.mjs`
  prints this): 1416 m of track, 2149.4 m down to 2058.5 m (90.9 m; the high point is 2153.9 m,
  241 m in), mean grade 6.4%, running north-west (455 m north, 449 m west). Grade per 100 m of
  track: +3.4, +0.5, -0.5, -8.6, -4.7, -4.9, -12.0, -6.7, -8.2, -11.6, -3.1, -3.4, -13.4, -14.5 (%):
  all but level for 300 m, then down, a chute at 600 to 700 m and at 950 to 1000 m (16% over 50 m),
  a level bench at 1050 to 1150 m, and 12 to 20% from 1200 m to the end. 28 turns of 90 degrees
  or more in 11 groups (the points are 18 m apart, so a tight left-right-left is several
  "turns"): one group every 118 m from the first at 143 m to the last at 1363 m. 5393 degrees of
  heading change in all.
- **What was copied and what was not.** The trail is `x = f(z)` and cannot double back, so the
  plan is NOT the real one turn for turn, and it runs along +z, not north-west. Copied: the
  elevation against distance along the track (`REAL` in `sidewinder.js`, every 20 m; `--table`
  prints it), the length and how often it turns. Built (the first, s0 4420; three in 31 km):
  1403 m of descent trail (1403 to 1424 over the three; the test holds it within 5% of 1416),
  exactly 90.9 m of drop, 11 hairpins (11 to 14) one every 135 m of trail (94 to 192), radius
  7.2 to 10.0 m at the apex (a real bermed switchback is nearer 4 to 6 m), legs up to 73
  degrees off the z axis. Built grade per 100 m against the real figures above: +2.6, +0.6,
  -0.7, -8.9, -5.0, -5.8, -12.1, -7.3, -8.7, -12.2, -3.5, -3.8, -14.1, -12.5: within 0.9 except the
  last 100 m, where the built tread eases out to level over `SW_OUT` 70 m and the track ends on
  a chute. The steepest metre is 20.4% (146 of 1404 m are over 15%); `SW_GRADE_MAX` 0.22 caps it
  and is not reached (the 30 m smoothing of the GPX already tops out near 20%). **The real
  grades were kept**, not eased: measured, the autopilot and two friends ride all of it at 3, 4,
  7 and 10.5 m/s with no overload and at most 0.6 m off the centre line (friends 1.2 m), so
  nothing needed lengthening. Where a hairpin falls on the profile is the geometry's doing, not
  the track's: the real turns come in clusters, the built ones are evenly spaced.
- **It is a mountain's zigzag with other numbers.** `mtnTrail`, `mtnLine`, `mtnBand`,
  `nearestOnMountain` read their numbers from the record's `g` (`MTN_G` for a mountain, `SW_G`:
  `SW_A` 58 m half width, `SW_P` 142 m a zig and a zag so hairpins are 71 m of z apart and
  P^2 / (4 pi^2 A) = 8.8 m radius, whole inside +-300 m, gone by +-420 `SW_HALF`); `mountainAt(z)`
  returns either kind of zone (`m.sw` marks a Sidewinder), so everything that already knew about
  switchbacks (`wanderOnly`, `trailSpeed`, the hairpin signs, landmark siting, `relief`) works
  unchanged. The zone is two slots of the place rotation long, its middle on the boundary
  between them (`s0 = (k + 0.5) * 520`), and the descent is inside +-360 (`SW_CORE`); the ring
  beyond is the level run-in and run-out. First tried at a mountain's own pitch stretched over
  +-510: 1803 m of trail, so grades scaled to 0.79 of the real ones. Shortening the zone until
  the trail was the real length was the better fit on every count.
- **The face** is `m.H`: at each z, the real elevation at the same fraction of the way down
  (`sidewinderProfile(length)`: the real grade smoothed over 30 m, eased in over 30 m of trail at
  the top and out over 70 m at the bottom, capped, the rest scaled so the drop is exactly 90.9).
  As on a mountain the ground across the band is the tread's own height at that z (`swGround`),
  so the tread lies on the hillside: gentle benches along the rows of hairpins, steep faces
  between.
- **The land does not come back up** (`datum(z)`, part of `baseHeight`). Everything beyond a
  Sidewinder lies lower by its `fall`: the drop, less what the hills do between its two ends
  (-82.3, -99.0, -76.1 m for the first three). It is a function of z alone, constant outside
  the zones, so every later place, pad and water level is simply built that much lower and
  nothing else had to know; inside the zone, off the band, it is the tread's height low-passed
  over 140 m of z, so the valley is one smooth hillside and the terraces are the trail's. A
  seamless loop back to the top is not possible (it would be a step), which is why the
  Sidewinder ride carries on into the endless trail instead of repeating. Nothing in the
  renderer assumes a height near zero (checked: sky, fog, water, culling are all relative).
- **Where.** On the endless trail: slots 8 and 9 (z 4000 to 4840; the trailhead 5.2 km of
  trail in, straight after the first great lake), then 32 and 33, 56 and 57 (`SW_FIRST`,
  `SW_EVERY` 24): it takes every fourth mountain and the stream after it. Slots 1 to 7 are
  what they were. In z 0 to 31200 (measured 2026-11-29 with `tools/where.mjs`): 7 mountains (10
  before), 7 pump tracks (10), 52 landmarks (60; 3 fewer TV towers), 83 warning signs, 26 short
  steep drops (28). The other sections' counts have been brought up to date. **The Sidewinder ride** (`setCourse('sidewinder')`) is the
  same world with one more in slots 1 and 2 (z 360 to 1200) and the rider started at its
  trailhead (`place.head`, z 380); after its bottom the ordinary rotation carries on (stream,
  lake, cabin, river, great lake, the endless trail's own Sidewinder at slot 8).
- **The course** (`src/course.js`): the title screen's **Ride** pick (`#coursePick`,
  `data-course`: Endless trail | Sidewinder (Downhill)), remembered in `tf-course`,
  `?course=sidewinder` forces it. The world is laid out from it, so `main.js` calls
  `setCourse` before anything samples the land and a change reloads the page, like a preset;
  `setCourse` throws once the world has been sampled. The Ride and Controls picks share one
  row (each in a `display: contents` span so `main.js` finds its own buttons): a row more did
  not fit 844 x 390.
- **The place record**: `type: 'sidewinder'`, `k` (the first slot; `placeAt(k + 1)` is the same
  object and `trailPlaces` lists it once), `s0, half, side, xc, head` (the start line), `top` /
  `bottom` (trail parameters of the descent's ends), `level` (tread at the top), `drop` 90.9,
  `length` (m of trail, top to bottom), `fall`, `hairpins: [{ s, x, turn, radius, banked }]`.
- **Berms**: every switchback has one (`bermHeightFor` returns `SW_BERM` 0.6 m inside a
  Sidewinder's core, `bermAllowed` 1), the ordinary berm table and bank physics, nothing new: 11
  walls on the first, 33 on the three. A mountain's hairpins still have none. **Lower than a
  pump track's 0.85 m on purpose**: the hillside falls away beyond a hairpin, and a rider who
  overshot one at 8 m/s (half a radian off the line, nobody steering) was thrown 1.6 m up off a
  0.85 m crest and wiped out landing at 5 hairpins of 33; at 0.7 m 2 of 33; at 0.6 m none, 1.0 m
  of air at most (a mountain's bermless hairpin: 0.13 m). Measured 1.8 m up the wall at 9 m/s:
  6.5 to 12.2 m/s^2 against the flat tread's 6. The autopilot and friends keep to the centre
  line and still slow to about 4.5 m/s for each hairpin (`trailSpeed` knows nothing of banks);
  a player riding wide has the wall. The fastest a person can carry a hairpin on its wall was
  not measured. `berms.test.mjs` sets a Sidewinder's zone aside like a mountain's (its own
  rides assume level ground beyond the wall); `sidewinder.test.mjs` rides these.
- **Signs**: the hairpin warning signs as on a mountain (11 on the first, the way the autopilot
  turns: tested), and a trailhead sign `TRAILHEAD_LEAD` 25 m past `head` (`trailheadSigns`,
  kind `trailhead`, a tutorial-sized brown panel: a switchback pictogram, SIERRA SIDEWINDER,
  "DOWNHILL · 300 FT", "BERM SWITCHBACKS"; the sixth column of the atlas's top row, `ATLAS_W` is
  seven cells, with the LONG STEEP sign in the seventh; solid through `signCollide`). `main.js` toasts at the trailhead ("Sierra
  Sidewinder · 298 ft down in 0.9 mi · 11 switchbacks") and at the bottom.
- **Look: Tahoe.** `granite(x, z)` is 1 on a Sidewinder's hillside. `biome` goes to
  `GRANITE_BIOME` -3 there (all pines; `terrain.js` reads a biome that low as granite and paints
  the ground pale grey, leaving the tread its warm dirt a fifth brighter: with the first tint
  the tread vanished into the grit), `treeDensity` is 0.4 of the forest's, `openness` stays low
  (grit, not meadow grass), `groundcover.js` drops most ferns and grass and adds two rocks a
  cell, nearly half of them boulders. No new assets. `relief` is the height above the bottom,
  so the haze thins at the top as on a mountain. No lake at the bottom (not built).
- **Nothing else on it**: no rocks, roots, kickers, drops (`ordinary`), steep drops (`makeSteep`),
  pump track or landmark inside it. Wildlife needs nothing new (habitat `mountain` by `relief`).
- **Cost** (Low, software GL, at 844 x 390). With two friends: trailhead 209 draw calls and
  1.12M triangles, mid-switchbacks 197 and 1.02M, a bermed hairpin 203 and 0.96M, a chute 194 and
  0.94M, the bottom 204 and 0.92M. Solo: 152 and 0.97M, 157 and 0.90M (a mountain: 139 to 176 and
  0.60 to 0.92M). `groundHeight` in Node: 2.6 microseconds in the zone, 1.4 on ordinary trail.
- In scripts with `?course=sidewinder` use `__tf.placeAt(1)` (and `__tf.course`): after an edit
  the dev server can hand `import('/src/world/land.js')` a second copy of the module that is
  still on the endless course.
- Not checked: frame rate, feel and sound on a phone; a person riding the chutes (only the
  autopilot has); whether a 20% chute into an 8 m hairpin is fun or cruel in Skyline mode.
  Redwood riders, who only steer, were measured headless with the autopilot's steering and no
  slowing for bends: the whole descent within 0.08 m of the centre line at 10 and 13 mph, 0.14 m
  at 15, and at 20 mph 1.4 m off at the worst (on a wall; off the tread 2% of the time), no
  wipe-out at any of them.

**Great lakes** (the owner, of the small lake: "I didn't feel like it was a lake. I thought it
was just a river for a short stretch. Leave that as it is and add a new large lake to go around
with the items"; `land.js` `greatLake(k)` / `trailGreatLakes`, `world/lakeplan.js`,
`world/greatlake.js`, pinned by `tests/greatlake.test.mjs`). The small `lake` place is untouched.
- **The honest limit.** The trail is `x = f(z)`: it cannot circle anything. What it does is
  what a shore path does at the END of a lake. The lake lies ACROSS the route (7.5 to 8.1 ha:
  about 390 m across the route by 200 to 250 m along it, so it fits one 520 m slot); the trail
  swings out to one side along the near shore (a leg 57 to 62 degrees off the z axis by design,
  under 70 measured), sweeps round the lake's end in one wide arc and comes back along the far
  shore. Measured on the 13 lakes of the first 80 km, on the composed trail, not the design:
  the arc (the stretch that keeps turning one way) turns 113 to 122 degrees and is 171 to 257 m
  of trail; its tightest point is 43 to 65 m radius depending on the lake (74 to 86 m by design;
  the line it is added to bends too); the tread follows the shore 7 to 12 m from the water for
  223 to 300 m with the lake on the inside all the way. The first (s0 3640): 115 degrees, 249 m,
  60 m radius at the tightest, 223 m along the shore, 7.7 ha, swinging out 135 m to the -x side;
  625 m of trail in its 500 m of z. (The test's bounds are a little wider than these.) It reads
  as riding round the end of a big lake, not as a lap of it.
- **Where.** Slot 7 and every twelfth after (`GL_FIRST`, `GL_EVERY`): `s0` = 3640, 9880,
  16120... exactly (no jitter), one every 6.24 km. It takes every second meadow's slot; slots
  1 to 6 are what they were, and the slot after a great lake is always a mountain.
- **The trail in the zone** (`s0 ± 250`, `GL_HALF`): the wander's two long swings give way to a
  cubic joining them at both ends (position and slope), its short wiggles are ironed out inside
  ±150 as on a mountain, and the detour is a bulge added to that line: a table (`g.X`, `g.D`,
  0.5 m) made by integrating a curvature profile along the trail (entry bend, leg, main arc,
  leg, exit bend, each eased into the next over `GL_RAMP` 30 m), read with a cubic so `trailDX`
  is the exact slope of `trailX`. Per lake (seeded): side, arc radius, leg angle and length,
  lake length and width, island. Plain `nearestTrail` holds there (worst 0.1 m within 8 m).
  No bend is sharp enough for a sign; `wanderOnly` still calls it wander, which the minimum
  radius test keeps true, so riders do not slow.
- **The shore** is laid out in world space about `(xc, s0)` (`u` across the route, + toward the
  bulge; `v` along it): the trail's own line moved `GL_GAP` 7 m (to 11.5, wavering) to the
  inside, a wavering bank either side, a round far end, corners rounded (`rmax`), minus an
  island 60 to 115 m from the arc's apex. **The distance to the trail is a search along it, far
  too slow for `groundHeight`**: the signed distance is worked out once per lake on a 4 m grid
  (`glGrid`, about 46 ms in Node, once, when the lake first comes within range of the terrain;
  at 2 m it was 106 ms) and read bilinearly (`glWater`). `groundHeight` in the zone costs 1.0
  microseconds a call against 0.7 to 0.8 outside. Because the shore is built from the trail's
  line plus a gap, the tread can never be in the water.
- The tread is level along the shore, 0.8 m over the water (`flat` = [120, 128]); the level is
  midway between the land at the two ends of the zone, or a ramp was 22%. The place record has
  `side, xc, bulge, len, level, water, depth, island {x, z, r}, beach {x, z, r}, dock {s, x, z,
  ux, uz}, cabin {cx, cz, yaw, w, d, level}, fire {x, z}`. `waterAt` also writes `out.shelf`
  (the beach: bank and bed shelve at about 0.1 instead of 0.6 / 0.45, so a board can ride the
  wet edge), `out.isle` (the island is a mound whatever the land was) and `out.great`.
  `cabinDistance` covers the lake's cabin and its fire ring; `treeDensity` puts trees on the
  island and none on the sand or through the dock. The cabin is not in `trailCabins`.
- **The far-range rule for water.** `water.js` is a mesh per 32 m cell at 1 m a vertex: eighty
  draws and 160k triangles for a lake this size. A great lake is ONE sheet (`buildSheet`): 8 m
  blocks of two triangles where it is deep on every side, 2 m quads only in blocks the shore
  runs through. `Water.buildCell` skips cells where `out.great` is set.
  The two must never overlap (the material is transparent with no depth write). The sheet uses
  `makeWaterMaterial(true)`: calmer normals, a thin dark bank line instead of a broad one, sun
  glitter. **Fog decides what is seen**: on Low the haze has 80% of anything at 150 m, so the
  island and the opposite bay shore are kept inside about 115 and 180 m and the lake's length
  is left to vanish. `env.js` thins the haze by `LAKE_LIFT` 0.36 where `lakeOpen(x, z)` says
  open water is near (as `HAZE_LIFT` up a mountain, and no more, for the same reason).
- **The items** (`lakePlan(place)`, drawn by `GreatLakes`): a 17 m dock with a T head on posts
  to the bed and a lifebuoy at its foot, on the way in (58 m of trail before the apex); three
  rowboats (tied alongside, adrift, pulled up on the sand), a canoe adrift and two on a rack,
  a fishing boat at anchor with an angler, a sailboat going round the island; ducks and geese
  (19: four flocks paddling, three geese on the sand; they swim off or take to the water when
  the rider comes within 11 to 15 m, a nudge, nothing simulated); reeds and lily pads in the
  shallows away from the beach; a sand patch on the beach; a log cabin 13 to 15 m back on the
  outside of the trail on the way out, facing the water, with a fire ring, log benches and the
  canoe rack. `boatAt(b, t)` / `birdAt(f, i, t)` are pure functions of game time. Solids
  (`plan.solids`: dock posts and its landward end, the buoy post, the beached boat, benches,
  the fire ring, rack posts; plus the cabin's walls) are in `lakeCollide`, crash cause `cabin`;
  nothing solid is within 2 m of the centre line. Nobody rides the dock (no riding surface).
- **Drawing**: per lake the sheet, the sand, timber boxes and logs (the shared timber material),
  painted boxes, lily discs, hulls, sails, birds, and the cabin's meshes,
  each with a bounding sphere, built within 520 m of z and dropped beyond 600; what moves is
  about 60 matrices a frame, only within 330 m. One hull shape is stretched into every boat.
  Measured on Low (software GL, solo, shadow pass included) by hiding `greatLakes.group` and
  drawing the same frame again, coming up to the beach with the dock behind: +14 draw calls and
  +21k triangles (166 calls and 0.80M with, 152 and 0.77M without). Whole frames: mid-arc solo
  160 and 0.69M; with two friends arriving 217 and 1.10M; High with friends 256 and 2.07M.
- Lessons: (1) adding the bulge to the whole wander gave arcs of 32 m radius where 80 was
  designed, and a bridge cubic fitted to the wander WITH its wiggles took their slope (up to
  1.5) into the zone: bridge the long swings only, iron the wiggles. **Scan every lake, not the
  first.** (2) `offTrail` is no distance inside a bulge (the same-z point of a 60 degree leg is
  far along it): the shore uses the true distance to the trail, baked. (3) The record cache
  evicts: compare records by `k`, not identity. (4) A patch drawn proud of the ground
  (polygon offset) also draws over anything lying within a few cm of it: the beached boat sits
  10 cm up. (5) A pale boat on sand is a ring of gunwale. (6) Fixed offsets for things afloat
  landed one boat on a shore on the lake at 34.8 km: `afloat()` finds the nearest deep water.
- Not verified here: frame rate on a phone; how the glitter and the haze read on a real screen.
  The chase camera looks along the trail, so the open water is to one side of the picture; the
  widest views are from the beach at the apex and on the way out past the cabin.

**Warning signs** ("when there is a sharp corner add a trail sign so I know to slow down";
`land.js` `trailBends` / `trailSigns` / `signCollide`, drawn by `world/signs.js`, pinned by
`tests/signs.test.mjs`). One shape, in `land.js`: where the bends are, where each sign stands,
which way its arrow points and the post the board can hit all come from there; `signs.js`
only draws the ones within 170 m.
- **A sharp bend** is one the tyre cannot hold at the board's own limit: 6 m/s^2 of grip
  (`A_LAT_TRAIL`) at pushback speed (22 mph) is a 16.1 m circle, so `SIGN_RADIUS = 16.5` m,
  measured as the mean over 6 m of trail. Under `HAIRPIN_RADIUS = 12` m it is a hairpin: a
  U-turn arrow and a board of chevrons instead of a curved arrow. The test holds
  `SIGN_RADIUS` to the two physics constants.
- **Where they are.** Every mountain hairpin (five or six a mountain), every Sidewinder
  switchback, and only the very tightest bends of the ordinary trail, whose bends are 15 m and
  wider. In z 0 to 31200 (measured 2026-11-29): 83 signs, 38 on seven mountains, 35 on three
  Sidewinders (33 hairpins, 2 sharp) and 10 on everything else (8 on ordinary trail at s 645,
  5977, 8397, 14077, 15709, 18129, 25251, 28947, and 2 in the one pump track whose bends the
  wander left under 16.5 m, s 23138); the first at 645 m, then 790 m at the foot of the first
  mountain. Measured:
  the autopilot holds every ordinary bend flat out within 0.7 m of the centre line. `trailSpeed` (what the autopilot and friends slow for) was not
  used as the definition: it is infinite on all ordinary trail and has braking distance
  folded in. To sign more of the ordinary trail raise `SIGN_RADIUS` (20.8 m is what cannot
  be held at 25 mph, the old flat-out speed: the board now reaches 30; an estimate from the spread of bend radii is one sign every
  250 m or so, not measured).
- One sign a corner, `SIGN_LEAD` = 30 m of trail before it begins (bends closer together
  than 35 m share one), `SIGN_OFFSET` = 1.8 m from the centre line on the outside of the
  bend, facing back down the trail. A spot in water, on a bridge, in a cabin's yard or on a
  lookout slides along the trail, then across it (`signSpot`); it is never dropped.
  Trees, bushes and ground cover keep clear of the post (`signDistance` in `forest.js` and
  `groundcover.js`).
- **Left and right were tested, not reasoned**: the test rides the autopilot through each
  signed bend and requires `dir === 'right'` exactly where its steering input is positive.
  (Heading +z, +x is on the rider's LEFT.) The painted arrow was checked in screenshots.
- Bends are found a 520 m chunk at a time on a fixed grid of the trail parameter and a bend
  belongs to the chunk it begins in, so a list never depends on how it was asked for.
- **Tutorial signs** (the owner: "add signs at the start of the trail like that to intro the
  controls and then one by a rock to show how to bonk"; they replaced four showcase signs).
  `TUTORIAL_SIGNS` / `tutorialSigns()` / `tutorialRock()` in `land.js`: LEAN ("UP = GO",
  "DOWN = BRAKE", "L STICK · W S"), STEER ("LEFT / RIGHT", "R STICK · A D"), JUMP ("TAP TO HOP",
  "BUTTON · SPACE") and BONK ("PRESS JUMP", "AS YOU HIT", "A ROCK OR ROOT"), alternating sides
  (LEAN on the rider's right). Each is placed by metres of trail *before the fourth rock on the
  tread* (`TUTORIAL_ROCK`; `before` 109.5, 77.5, 45.5, 13.5: 32 m apart. The owner: "have the signs
  be much further apart", then "spread out some more": the first version was 6.5 m apart, then
  18 m), so they follow the obstacles if those change: today that rock is at s 114.9 (12 cm; the
  root mat at 25.8 is not a rock, and rocks at 36, 61 and 74 come first) and the signs stand at
  s 9.7, 41.0, 71.3 and 101.7. Placed through `signSpot` like the warnings, 1.8 m off the centre line; not in
  `trailSigns` / `trailBends`; posts are hittable (`signCollide`) and plants keep clear
  (`signDistance`), both behind a cheap `z < tutorialReach` test. Drawn from the second row of
  the same atlas (never mirrored) on a panel `TUT_SCALE` 1.2 times the warning signs' (1.2 x
  1.68 m, 1.0 to 2.68 m up) so the lettering reads; title in an 800-weight system sans,
  captions shrunk to fit. Legibility at 844 x 390 (software GL, Low): the title word reads from
  about 10 m, the caption lines only from about 5 to 6 m (as the chase camera passes). Keep
  captions to about 12 characters. `tests/signs.test.mjs` checks order, spots, posts and that
  BONK stands 8 to 16 m of trail before the real rock on the tread and the signs are over 28 m apart.
- **Look** ("make the trail signs look like hiking trail signs. Brown and white"): a US
  park-service panel, 1.0 x 1.4 m portrait (first 0.75 x 1.05, enlarged because brown is hard to see at 28 m), chocolate brown (`BROWN` #633f20) with a bold
  white (`WHITE` #f4f1e8) rounded border, a white rounded-square frame and a fat white arrow in
  it (hairpin: U-turn arrow plus three white chevrons in the lower panel instead of lettering).
  No yellow, no black. One atlas cell per kind (256 x 358 units at `SCALE` 2, the same aspect as
  the quad, so nothing stretches); left is the right drawn mirrored. Panel centre `CENTRE`
  2.0 m, top 2.7 m, post top 2.55 m. It glows a little (`emissive` 0.45). Seen at 844 x 390 (Low,
  software GL): about 12 x 17 px with the white glyph clear at 18 to 20 m; at 27 to 33 m it is a
  hazy 8 px brown rectangle and the arrow does not read. Brown on dark forest is less visible
  at a distance than the yellow diamond was (the haze takes it); the arrow reads from about 15 m.
  The friends riding ahead and low boughs can also hide it. `PANEL_W/H`, `CENTRE`, `BROWN` and
  `SIGN_OFFSET` are the knobs.
- Cost: nothing where no sign is near (a mesh with no instances is not drawn). A sharp
  sign is 4 triangles and a hairpin's 8, plus a 12-triangle post that also goes in the
  shadow map; faces cast no shadow. Measured on Low with three signs about (a mountain):
  5 draw calls more. Hitting a post is a crash (`kind = 'sign'`).

**Landmarks** (the owner: "Some more things like a tv tower, etc as well"; `land.js`
`trailLandmarks` / `landmarkAt` / `landmarkCollide`, drawn by `world/landmarks.js`, pinned by
`tests/landmarks.test.mjs`). Six kinds, one in every half slot of the place rotation that has
room (`LANDMARK_PERIOD` = 260 m; even slots are the place itself, odd ones the gap after it):

| Where | What | How far from the tread |
| --- | --- | --- |
| a mountain's crest | **TV tower** (the showpiece): a 140 m guyed lattice mast in orange and white bands with a 14 m antenna, panel antennas, microwave drums, red lights; a fenced gravel compound with a gate and an equipment hut | 17 to 19 m (the fence 9 m) |
| a meadow (every second meadow is a great lake now, so about half as many barns: five in 31 km) | red gambrel **barn** with white trim, a silo and a rail paddock | 28 to 34 m |
| gap after a stream | **power line**: four lattice pylons 125 m apart, five sagging wires, a cut through the forest | the pylon ahead 21 to 26 m |
| gap after a lake | **fire lookout**: a glazed cab with a green roof on timber legs, stairs zigzagging up inside | 19 to 23 m |
| gap after a cabin | three **wind turbines** (46 m hub, 22 m blades, turning) on an open hillside | 46 to 84 m |
| gap after a river, and at 260 m | old timber **water tower** on six stilts | 19 to 23 m |

The two gaps beside a mountain have no landmark (its zone fills its slot); the one after it
holds the pump track. In z 0 to 31200 (43.4 km of trail; measured 2026-11-29, after the
Sidewinder took two slots): 52 landmarks (10 water towers, 5 barns, 7 TV towers, 10 power lines,
10 fire lookouts, 10 turbine groups), one every 834 m of trail on average (249 m at the least,
2543 m at the most). The first of each: water tower s 269, barn 508, TV tower 1003 (its
compound; `?z=985`), power line 1835, fire lookout 2336, turbines 2850.
- **A landmark is a record like a place.** `groundHeight` levels its pad (`lm.pad` = [level
  inside, gone beyond]; the pad ends before the tread, so the riding surface is untouched),
  `treeDensity` clears its yard (`lm.clear`), a power line's cut (`lm.cut`) and the open ground
  toward a tower or the turbines (`lm.field`); `landmarkDistance` keeps trees and ground cover
  off pads and out of walls (`forest.js`, `groundcover.js`); `lm.solids` (circles and turned
  boxes: walls, fences, legs, masts, guy anchors) is what `landmarkCollide` hits, crash cause
  `landmark`. Nothing solid is nearer the centre line than `LANDMARK_CLEAR` (3 m), nothing stands
  in water, a cabin's yard, a lookout or before `LANDMARK_START` (z 150: the tutorial stretch is
  untouched, and `landmarkOpen` is 1 there).
- **Siting samples the ground, and the ground reads the landmarks.** While one is being sited
  no other is (`siting` in `land.js`), or each would site the next for ever; its own entry is
  `null` meanwhile, so it is sited on the ground without it. No sited point comes within 180 m of another landmark's pad,
  so the order they are built in cannot matter: the test builds the list backwards in a fresh
  copy of the module and compares.
- **The far-draw rule.** Scene fog has everything by 300 m, so tall steel has its own
  (`farFog` in `landmarks.js`, a `fog_fragment` replacement with a `customProgramCacheKey`): the
  usual haze up to 4 m above the camera's height, easing by 42 m above it to a far thinner one
  (`1 - exp(-(1.25 d / range)^4)`: clear, then gone, nine tenths at `quality.landmarkRange`,
  which is 800 m on Low, 900, 1000, 1100 on Ultra). A mast rises out of the haze over the
  treetops; its foot and anything short fade as the forest does. TV towers and turbines are
  kept to that range, a power line to 600 m, the rest to 330 m. Only the TV tower really shows
  from far: the turbines are white and slim and are seen from their own hillside (the furthest
  of the three, 240 m off, is already pale).
- **Levels of detail.** Lattice member by member inside 95 m (`LOD_LATTICE`: at 150 m a 24 cm
  angle is half a pixel and the white bands vanished against the sky); fences, huts, dishes,
  stairs and guy wires inside 240 m; beyond 95 m solid boxes of the same outline. Beyond 170 m
  (`FAT`) the far mast is drawn wider in proportion to distance, so it holds about 4 px at
  844 x 390 all the way out: a real 2.8 m mast is one pixel at 500 m, which is no landmark.
  Its far white bands are grey (`FAR_WHITE`): lit white is the colour of the haze and the mast
  read as dashes. Wires are GL lines (a pixel wide at any distance).
- **Lights** are points that never shrink below 6 px (1/65 of the picture's height), never
  quite go out (so a still frame shows them) and dim with distance by themselves. The beacon on
  the antenna flashes every 2.4 s; the pairs down the mast are nearly steady.
- **Where the tower is seen from.** It stands 17 m off the tread near the crest of every
  mountain. From the meadow before (the first: s 400 to 600, 620 to 470 m away) it stands over
  the treetops dead ahead; in the forest between there are only glimpses up the trail; on the
  climb it shows over the open hillside from about 120 m, guys and all. **The forest hides
  anything beside the trail until you are under it**: a 19 m tower 12 m off the tread was legs
  only, the cab out of the top of the picture. That is why the fire lookout and the water tower
  stand 20 m back in open ground running 60 m up and down the trail (`lm.field`), the turbines
  on a cleared hillside, and the power line crosses at a slant (the line is laid through the
  crossing and a pylon standing beside the trail 40 m further on).
- **Drawing.** `Kit` collects stretched unit shapes; `bake` turns them into one mesh per
  material and level of detail (they were instanced meshes per shape first: a water tower was
  seven draws, fourteen with shadows). Timber is a copy of the Structures' material with vertex
  colours (same texture objects, so the planks arrive in both); steel is one Lambert material
  with the far fog, and the short landmarks' roofs, glass and paint use the same without it
  (`paint`), or a lookout's roof would outlast its legs in the haze. Lattices cast no shadows. The rotors are one instanced
  mesh of three, the only thing updated per frame (three matrices).
- **Cost**, measured on Low (software GL, solo) with and without the group: riding past the TV
  compound +5 draw calls and +10.9k triangles (140 calls, 0.54M in all); the tower at 300 m +5
  and +2.0k; a power line +4 and +6.0k; the fire lookout +7 and +4.0k; the water tower with the
  barn and the far tower also in range +9 and +7.2k; the barn +4 and +1.0k; turbines +3 and
  under 1k. `treeDensity` costs 0.36 microseconds a call in Node, up from 0.29 (two record
  lookups); `groundHeight` is unchanged within noise (about 1.0).
- Checked in screenshots, not on a phone: `t.landmarks.near` is what is drawn,
  `t.landmarks.group.visible = false` gives the before picture, and `t.sim.reset(s);
  t.chase.snap(t.sim)` moves the rider (see `playtest`).

**Berms and the pump track** (the owner: "Add a pump track section and some berms to ride up
on corners", then: a real BMX pump track is a closed circuit you lap over and over, pumping for
speed; `land.js` `trailBerms` / `bermStrength` / `trailPumps` / `pumpCircuitAt` / `dirtDistance`,
`physics.js` the bank and `PUMP`, pinned by `tests/berms.test.mjs`).
- **A berm** is a banked wall of packed dirt on the outside of a bend. Along the trail its
  height is a table of the trail parameter, signed by the side the wall stands on, built a
  256 m chunk at a time on a fixed 0.5 m grid from the trail's own curvature (a bend is a run
  tighter than 45 m; like sign chunks, a list never depends on how it was asked for). Across
  the trail it is one profile of `nearestTrail`'s `d` (on the outside of a bend the nearest
  point is unique): nothing 0.3 m inside the centre line, a parabola up to the crest 2.7 m out
  (`BERM_W`; the 0.97 m tallest is 26 degrees at the lip: the profile is 0.75 parabola + 0.25 smoothstep, so the crest is eased a little and a rider riding over it is not thrown; the pure parabola gave 1.2 to 1.8 m of air at 8 m/s at these heights (raised from 0.85 / 29.5 degrees at the owner's "a little higher")), 2.6 m down the back. `groundHeight` adds
  it, so the mesh, the physics and the plants have one shape; it also writes `out.q` (0 none,
  0..1 up the wall, 1..2 down the back) and `out.b` (its height here).
- **Which bends** (`bermHeightFor`): on the ordinary trail a real corner (25 degrees and more,
  tighter than 32 m): four in five of those under 24 m, a third of the wider ones, 0.6 to
  0.97 m high by tightness. In z 0 to 31200 (measured 2026-11-29): 180 berms, 121 on the
  ordinary trail (52 on bends under 20 m, 39 at 20 to 24 m, 30 wider; 55 left, 66 right), about
  one every 250 m of ordinary trail, the first at s 481, 582, 674; 26 in the seven pump tracks and
  33 on the three Sidewinders. (131 before the Sidewinder took two slots, 156 before the great
  lakes ironed five zones and the steep drops took their footprints: the one at s 320 is now a
  steep drop's run-up.) Every bend of a pump track has one (up to 0.98 m). None before `BERM_START` (130 m: the tutorial stretch is as it was), beside water,
  on a bridge, in a cabin's yard or in a steep drop's footprint (`bermAllowed`, from the place records: never call
  `bridgeOf` or anything else that samples the ground while a table is being built).
- **A mountain's hairpins have none.** Its tread is level across by rule
  (`tests/mountain.test.mjs` holds the tilt across the tread under 2 cm), and they are ridden
  at 4.5 m/s. A lower wall starting outside the tread would fit; not built.
- **The bank in the physics** (`BoardSim.cross`, `.bank`): the cross slope under the wheel
  (0.3 m either side, tangent, + where the ground rises toward board +X, clamped to
  `BANK_MAX` 0.7 = 35 degrees, with a dead band of 0.05 so the tread's own 5 cm dish does
  nothing). Grip on the flat tread is still `A_LAT_TRAIL` 6 m/s^2. On a bank of tangent t (less
  the dead band) behind the turn the surface holds `g (mu + t) / (1 - mu t)` with mu = grip / g,
  the banked-turn law: g * t more for a small bank, 10 m/s^2 half way up a full wall, about
  18 at a 30 degree lip. (The first version added g * t only: a 7 m circuit turn could not hold
  the 9 m/s a little lean gives.) Turning up a slope the tyre has less (never under half).
  A rider who is not steering is drawn downhill at `SIDE_PULL` 0.25 of it (under 1.5 m/s^2).
  Carving scrub counts only the part of the turn the tyre makes. A wall is tread
  (`onTrail` 1 up to its crest), and the board is drawn rolled with the surface (`board.js`).
  `sim.lean` (rider pose, camera roll) is unchanged: it is still atan(latAccel / g), clamped.
- **The sign decision.** `SIGN_RADIUS` is defined on the flat tread and stays: a sign warns of
  a bend, and the centre line of a bermed bend has no bank to speak of (the wall begins there),
  so the sign does not lie; the berm is the reward for riding wide. 7 of the 10 signed bends
  off the mountains have berms (counted on the earlier layout). Measured on five bermed bends of 16 to 18 m with the speed held
  at 11 m/s (as fast as the board went then; it now reaches 13.4 before the nose drops): the autopilot on the centre line turns at 5.3 to
  5.9 m/s^2 and runs 0.5 to 0.7 m wide (the tread's edge is at 0.8); a rider steering for a
  line 1.5 m up the wall turns at 9.1 to 10.4 and holds 1.7 to 2.1 m out, under the crest.
  At 12 m/s the centre line is off the tread (0.8 to 1.2 m) and the wall still holds on three
  of the five. The autopilot's own worst over 20 km flat out is unchanged: 0.72 m.
- **Pump tracks** fill the gap after each mountain (the half slot landmarks leave empty): the
  zone runs from 8 m past the mountain's zone for up to 170 m of z (`makePump` reads the next
  place's reach; under 130 m of room there is none). The first is at s 1298 to 1468, 1.9 km of
  trail in, then every 3120 m of z (about 4 km of trail) except where a Sidewinder has taken the
  mountain (a 6240 m gap): seven in z 0 to 31200 (s 1298, 7538, 10658, 13778, 20018, 23138, 26258;
  ten before the Sidewinder), 182 to 201 m of trail each. Inside, the wander's short wiggles give way to an S,
  `x = sweep + (1 - e) wiggle + e * amp * sin(W (z - zc))`, whose period (52 to 72 m) and hand
  are searched for per zone, in a seeded order, so that no bend is tighter than 17.6 m
  (`PUMP_RADIUS`): no warning signs, and `trailSpeed` stays Infinity, so friends and
  autopilots ride it like ordinary trail. Five of the seven keep it and six keep 17.3 m (radii
  18.4, 17.6, 18.5, 18.2, 17.4, 15.4, 17.6); where the
  wander itself turns tighter under the zone's ramps (the one at s 23138: 15.4 m) the gentlest
  candidate is taken and its two sharp bends get their ordinary signs. Where the long sweep is itself a bend one way, the berm
  turns are all that way.
- **What is on the tread** is laid out in metres of trail (`p.U`, an arc-length table), not in
  s: a run-in of 36 m (the sign at 23 m, the circuit's spur at 30), 14 to 18 rollers 7.4 to
  9.3 m apart and 0.36 to 0.44 m high (seeded), a table-top 0.5 m high in the middle (3.5 m
  up, 4 m across, 3.5 m down) where the S runs straight, 12 m of run-out. A roller's crest
  lifts a board off at 8.5 to 10.5 m/s (v^2 * curvature = g): none at 7 m/s, hops of under
  0.2 s at 10. Rollers are in the trail profile (the mesh's 0.5 m vertices near the camera
  resolve an 8 m wave; rocks need the two-halves approach, these do not), but only across the
  tread: beyond 1.2 m from the centre line the ground eases back to where it would lie without
  them (`ROLLER_SIDE`), so each stands up as a mound of dirt. No rocks, roots, kickers or drops
  (`ordinary` is 0), trees cleared 7 to 18 m either side (`pumpOpen`).
- **The zone's grade.** A mountain's foot is anything but level (12% in places) and rollers on
  a climb stop a rider dead, so in a zone the profile is the lie of the land evened over about
  +-66 m (`PUMP_EVEN`; ordinary trail +-40 m): 0.7 to 7.3% end to end over the seven zones. One
  straight line from end to end was tried: it left the tread in cuttings with banks over 1 in 1.
- **Pumping** (`PUMP` 2.4 in `physics.js`, `sim.pumping = false` turns it off for measuring).
  Coasting gravity is symmetric, so rollers alone give nothing. On the down face of a
  roller-sized bump the rider drives the board down it: `PUMP * g * face` more, where `face` is
  the slope over 1.2 m either way (a kicker's short back hardly registers) less the grade over
  4 m either way, capped at 0.16; only on tread, not while leaning back, not on grades over
  13%, fading from 6.8 m/s to nothing at pushback speed (it never pumps anyone into the beep).
  The ordinary trail's roller stretches (0.26 m) get it too: a steady 0.3 lean over 1.5 km
  averaged 7.65 m/s against 7.46, pumping 9% of the time. It works riding switch (tested).
  Measured: through the first pump track a 0.25 lean averages 7.9 m/s against 6.5 without
  pumping; a neutral rider entering at 6 m/s is carried through (3.2 to 7.5 m/s) where one who
  does not pump stops after 50 m. Eight of the ten zones of the earlier layout carried a neutral
  rider through; the two that climb (5.4 and 7.3%, s 26258 and 13778, both still there) stop them
  on the run-in, before the rollers begin. Not re-measured on the seven.
- **The circuit** (`circuitOf`, `CIRCUIT_LAP` 86 m): beside each run-in, a stadium of two 21 m
  straights with three 0.4 m rollers each and two 7 m radius turns with 1.0 m walls (34
  degrees at the lip), joined to the trail by a spur. Its centre line keeps 9.5 m from the
  trail's; of 24 ways it could lie (either side, three distances, four along) the one that
  moves least earth is taken (cut 2 to 5 m against the lie of the land over ten). Its
  ground is level (a pad tilted with the trail's grade was tried: a neutral rider stalled on
  the uphill straight), at the height of the tread where the spur leaves it, so the spur is
  level too. The spur slants forward into the near straight, which is lapped the way the trail
  runs (so circuits on the two sides of the trail turn opposite ways), and meets it in the
  trough after the first roller. `groundHeight` blends it
  in everywhere beyond 2 m from the trail's centre line (the trail's own tread is untouched:
  tested), and `out.d` is the distance to the nearest tread of either, so the terrain shader
  paints it and the physics rides it as tread with no other change. Laps, measured with a
  steerer that aims a little way round the centre line: a neutral rider settles at 18.1 s
  (4.8 m/s) on pumping alone, and without pumping stops inside the first lap; lean 0.2 laps
  in 11.7 s (7.4 m/s) riding 1.7 m up the walls at 24 degrees and 13 m/s^2, against 15.5 s
  (5.6 m/s) without pumping; lean 0.3 in 10.8 s (7.9 m/s); lean 0.4 in 10.6 s (8.1 m/s, 2.5 m
  up the walls, hopping the rollers). From lean 0.5 (9.7 m/s on the straights) the rider goes
  over the top of a turn most laps, lands on the grass and carries on; at full lean that ends
  in a wipe-out within three laps. All ten spurs of the earlier layout were ridden in at 5 m/s: no air, on tread.
- **Beside the rest.** A steep drop never stands in a pump track (`makeSteep` treats the zone
  as taken): the ten that stood in the gap after a mountain moved on (the first from s 1345 to
  1712) and two found no room, 28 in 31 km instead of 30 at the time; since the Sidewinder took
  two slots it is 26 in z 0 to 31200, the longest gap 2616 m. Great lakes
  come before a mountain, pump tracks after: never the same gap. Wildlife's `blocked` has the
  circuits (8 m round the oval, the infield, the spur) and the berm walls, `noGo` the circuits.
  `forest.js` plants nothing in a circuit or on its spur. Pinned at the end of
  `tests/berms.test.mjs`.
- **Friends wait** (`buddy.js` state `pit`): while the player is off the trail inside a circuit
  (`pumpCircuitAt`) each rides to the trail by the spur (`c.wait`) and stops; they never enter.
  A wipe-out inside respawns the player on the trail (`respawn` is the nearest trail point).
- **Look.** `terrain.js` has an `aBerm` attribute (q, height): a wall is the tread's dirt a
  shade darker with a pale lip along the crest, and a roller's sides are the same dirt. Grass,
  props and trees keep off through one predicate, `dirtDistance(x, z, nt)` (distance to the
  nearest tread, 0 on a wall or a roller's side), used by `groundcover.js` and `forest.js`.
  The brown PUMP TRACK sign is the fifth column of the sign atlas's second row (`pumpSigns`,
  its post hittable through `signCollide`); it is not in `trailSigns`.
- **Cost.** Low, solo, software GL: 166 to 181 draw calls and 0.72 to 0.84M triangles along the
  first pump track, against 125 to 170 and 0.54 to 1.12M at three ordinary spots: no new
  meshes but the sign. `groundHeight` in Node: 1.4 microseconds on ordinary trail (1.2 before:
  a zone lookup in `trailX`, a table lookup), 3.1 in a pump zone. A physics step samples the
  ground twice more for the bank, and four more times on a slope on tread for the pump.
- Lessons:
  1. A wall that rose with the curvature itself rose in 5 m where a bend tightens fast, and at
     10 m/s that is a kicker: boards flew off it. It now grows over `BERM_RAMP` 9 m of trail,
     starting 3 m before the bend; the circuit's walls likewise.
  2. The shoulder's 3.5 cm lumps (`nD` at 0.9 m) are a washboard at 9 m/s: on a wall they threw
     the board into the air every metre. They are smoothed away under a berm.
  3. Tests of the wall must pick bends whose tread has no kicker, drop or rollers
     (`smoothTread`): the first "the berm launches riders" was a kicker in the bend.
  4. The first pump gate ("only on level going") was added for a wrong diagnosis: the boost
     came from kickers' backs, not from hairpins. Measure the face over 1.2 m and it goes away.
  5. Check every zone, not the first: the grade, the S and the circuit's site differ under each
     (`trailPumps(0, 31200)` and the list in `tests/berms.test.mjs`).
  6. The spur first came in square across the end of a straight: over the foot of the turn's
     wall (a 0.3 m bank) and the shoulder's lumps, a hop each. It now slants into a roller's
     trough, and the lumps are swept off it.
  7. `mountain.test.mjs` now measures "ran away" on the climb itself (the zone less its last
     45 m at either end, which are ordinary trail whose rollers are pumped).
- Not checked on a phone: how the bank and the pump feel, frame rate. Not built: a start gate
  or bench at the circuit, berms on hairpins, a control for pumping (it is automatic).

**Trail traffic** (the owner: "Add mountain bikers randomly on the trail both coming and going.
And then have other onewheelers just sending it full throttle on the track and hooting and hollering
as they go by us. Both coming at us and passing us sometimes." / "Add hikers as well", then kids on
bikes, park rangers and a "Karen" hiker; `world/passersby.js` decides, `world/folk.js` is the models
and poses, `world/traffic.js` draws; pinned by `tests/passersby.test.mjs` with
`tests/passersby-harness.mjs`, and the shouts and greetings by `tests/chatter.test.mjs`). Nothing is
downloaded but their voices (eight sprites, about 0.9 MB, after the title screen: see Voices).
- **Who** (`KINDS`): hikers (1.15 to 1.5 m/s, 1 to 3, packs, three hats, a pole sometimes; a
  quarter of the groups led by a **Karen**, `P_KAREN`: visor or sun hat, fanny pack, arms crossed,
  scolds instead of greeting), mountain bikers (5.5 to 8.5 m/s, 1 or 2), **kids on bikes** (3.2 to
  5.5 m/s, 3 to 5 in a loose bunch with one lagging, drawn at 0.6 to 0.7 the size), other
  **onewheelers** (11.2 to 12.4 m/s, 1 or 2, flat out), and **rangers** standing by the trail.
  Director weights: hikers 0.3, bikers 0.3, onewheelers 0.25, kids 0.15.
- **The director**: every `ENCOUNTER_EVERY` 20 to 70 s of riding (seeded: the same ride gives the
  same traffic), at most `MAX_ALIVE` 2 at once, and its clock only runs once the player is past `START`
  400 m of z. `oncoming` starts 140 m of trail up the trail, `ahead` (a group going your way, only
  if you are 2 m/s faster than it) the same, `overtake` (only if you are 1.5 m/s slower) 85 m
  behind; walked further while within 75 m on the ground of any rider (a switchback's other leg);
  refused if the next 260 m of its way has a bridge or water within 2.6 m of the centre line.
  Removed 150 m of trail past the player and 70 m away on the ground, or 320 m away whatever.
  A jump of the player of more than 40 m (respawn, teleport) clears everybody.
- **Standing by the trail** (`postAt(k)`, pure, one per `POST_CELL` 600 m of z at most): a ranger
  (`P_RANGER`, a park truck beside one about half the time, where there is room) or a hiker waiting
  to tell you off (`P_WAITING_KAREN`). 3.5 to 3.8 m off the centre line, facing the trail; never
  before 420, within 25 m of trail of a bridge, within 6 m of water, 20 m of a cabin, 8 m of a
  landmark or in its cut, 2 m of a sign post, 40 m of a lookout, on a slope over 0.5, or where the
  trail bends tighter than 18 m within 25 m, from 45 m before a steep drop to 25 m after it, within 20 m of a pump track or 6 m of its circuit. The owner asked for a third fewer rangers: `P_RANGER` 0.37
  (was 0.55; the code comment says one per 3.8 km); waiting Karens keep their old roll band,
  `KAREN_FROM`. Counted 2026-11-29 with `postsBetween`: in z 0 to 31200 (43.4 km of trail) 10
  rangers (one every 4.3 km, 4 with a truck) and 11 waiting hikers; in z 0 to 100000 (151 km)
  51 rangers, one every 3.0 km. (The earlier "22 rangers in 44 km" was before the cut.) Set up 50 to 210 m ahead, out of sight, and not where a trunk is.
- **Lanes and passing**: everyone is a point (s, d) on the trail moving `dir * v` metres of trail
  (`trailAhead`). Oncoming and overtaking traffic keeps to the player's LEFT (oncoming people keep
  to their own right; overtakers pass on the left), a group being caught to the right; lanes right on the edge of the
  tread (the owner: "the hikers and what not should be right on the edge of the trail"): hikers
  1.25 m (the tread's half width is 0.8), bikers, kids and onewheelers 1.35 to 1.4, overtakers
  1.9 so they clear the player, rangers and waiting hikers 1.9 to 2.3 (`POST_LANE`) (the friends ride at 0.55 +- 0.2). A sideways solver (`_solve`, every
  0.06 s) takes the free d nearest the lane: free of everyone it will meet within 3 s by `CLEAR`
  1.5 m, of water, sign posts, cabins, landmarks, lookout rails and (in the game) trunks, looked
  up 2 + 1.2 v metres ahead. It brakes if nothing is free; the last word is a sideways push to
  `RIDER_SPACE` (buddy.js). Passers-by met earlier have the way (later ones dodge them, never the
  reverse, so nobody dodges in circles). Kids follow their leader's line loosely and close up when
  anyone is within 45 m. On a busy trail one may go round on the other side (measured: a few per
  cent of passes); never closer.
- **Bridges are one at a time**: within 1.5 m of a deck only |d| <= 0.95 is free; anyone moving
  brakes to a stop short of a bridge while any rider is within 70 m (`bridgeAhead`), then crosses
  in the middle. **Bends**: `bendLimit(s, dir, grip, brake)` looks 36 m of trail the way it is
  going (physics.js `trailSpeed` only looks toward +s); a bike is under 6 m/s at every hairpin
  apex, kids slower, onewheelers about 6. **Steep drops** (`steepLimit`): everyone on wheels rolls the face at 3.2 m/s, down it or up it, braking in time (`steepAhead`). Bikes slow uphill (to 0.45) and ease to 0.8 passing people.
- **Reactions**: a hiker steps out to 2.5 m and stops, facing you, when a rider is within 26 m and
  closing, waves, and walks on when everyone is 8 m past (or 7 s). Greetings at 14 to 22 m (one
  subtitle per encounter, the leader's), a bike bell at 26 m behind you before "On your left!",
  whoops from onewheelers at 22 m. A ranger shouts once within 25 m, a Karen within 16 m (re-armed
  45 m away), points and jabs at you, and turns to watch you go by; nobody chases.
- **Shouts go through chatter.js** (`{ type: 'shout', event: 'ranger' | 'karen', variant, text,
  label, from, dist }`, `STRANGER_EVENTS`, speaker `'stranger'`): one speaker at a time with the
  friends, heard only within `HEAR_DIST` (measured when due), cooldowns 20 s (ranger) and 12 s
  (karen). **Every spoken line is in `SHOUTS` in passersby.js**: the recording step reads those
  exact words. A recording is looked up under its own voice id, `STRANGER_VOICE` (`parkranger.ranger[variant]`,
  `karen.karen[variant]`: not `ranger`, which is a rider character). **They are recorded**
  (`parkranger.mp3`, `karen.mp3`, loaded on every ride: see Voices) and `main.js shout()` plays them
  with `Sound.say` under the subtitle `Park ranger: "..."` / `Hiker: "..."`; while a sprite is not
  decoded (or failed) the line returns `synth: true` and `Sound.passer('shout' | 'scold')` stands in.
  Change a line in `SHOUTS` and its take must be recorded again (`tests/chatter.test.mjs` compares the texts).
  **The greetings and hoots are recorded too** (`LINES` in passersby.js, who says what below; the
  voices in Voices). One line an encounter, the leader's: the `cue` event carries `voice` (one of
  `PASSER_VOICE[kind]`, picked by the leader's `look0`, so no extra rng draw and one voice for the
  group: hikers a woman or a man, kids a girl or a boy), `mode` (the list it came from: a mode with no
  list of its own reads `oncoming`) and `variant`. They cannot wait their turn (gone in a second), so
  they are not queued: `chatter.greet(cue)` returns the recording if that voice has decoded, the
  variant's text matches and nobody is talking, and marks the speaker busy (friends wait, then the
  usual quiet gap); `main.js` plays it with `Sound.say` (within `HEAR_DIST`) under `Hiker: "..."`.
  Otherwise, as before: the synthesised cue and a subtitle only if none is showing. Followers' noises
  and the biker's bell stay synthesised. Who says what: hikers (oncoming: Morning!, Hi there!, Nice
  ride!, Have a good one!, Cool board!, Are you from the future?, That looks so fun!, How are you
  controlling that?, What is that thing?, Is that electric?; being passed: Go for it!, Have fun!, Nice
  one!, Enjoy!, That looks so fun!, How are you controlling that?, Is that electric?); bikers (Hey!,
  Nice!, Howdy!, Rad board!, That looks so fun! / All yours!, Go get it!, How fast does that go? / On
  your left!, On your left, thanks!); kids (Hi!, Wheee!, Cool board!, Hiii!, Are you from the future?,
  That looks so fun!, I want one! / Wheee!, Whoa, cool board!, That looks so fun!, How fast does that
  go?, I want one! / Look out!, Wheee!, Coming through!); onewheelers hoot only (Whooo!, Yeehaw!, Send
  it!, Woo hoo!, Nice board! / overtaking: Float on! instead of Nice board!). Change a line in `LINES`
  and both of its kind's voices must be recorded again (`tests/chatter.test.mjs` compares every list).
  The synthesised stand-ins: `Sound.passer` (`whoop`, `yeehaw`, `hey`, `call`, `kid`, `bell`): a
  sawtooth through two vowel band-passes with a rise-fall contour and vibrato, a Doppler ratio from
  the closing speed, panned, low-passed with distance, through `duckBus`, `PASSER_GAP` 1.1 s apart.
  `tools/soundlevel.cjs` (`passers`): from 8 m at 7 m/s every cue lifts the mix from -18.0 to at
  most -17.0 dBFS, peaks 0.42 to 0.52 (the mix alone 0.44); a bell lifts the part over 2 kHz by
  about 4 dB for a moment (`soundlevel.cjs` does not play the recorded shouts). **Nobody has heard any of it.**
- **Models** (`folk.js`, a `FolkKit` on critters.js `Kit` that also records a part per vertex):
  hiker 876 triangles, 19 bones (three hats, a visor, pack, fanny pack, clipboard, pole: scaled
  to nothing when not worn), walk cycle by distance walked (1.45 m a stride), wave, point, arms
  crossed; bike 1416 triangles, wheels and cranks turning by distance, legs solved onto the pedals
  (two-bone IK in the bike's plane, `legTo`); onewheeler 828 triangles: board and a rider in a low
  regular stance, arms out (the friends' full rider is 28 meshes, 7k triangles and 67 draw calls
  with board and shadows: tried first, far too heavy); truck 268 (flat-shaded boxes). Clothes are
  four colours per person written after the bones in the texture row (`aPart` 1 to 4: shirt,
  trousers, hat or helmet, pack or frame). Rangers khaki and green; Karens pastel.
- **Cost** (Low, software GL, measured by hiding `traffic.group` and drawing the same frame): 13
  people and a truck in view at once (hikers 3, kids 5, bikers 2, onewheelers 2, a ranger and his
  truck: more than the director ever puts out) +8 draw calls and +30.7k triangles, half of them
  shadows (15.3k drawn). The logic costs about 60 microseconds a frame in Node with two encounters
  about (`tests/passersby` long ride).
- Lessons:
  1. Before the first `render` after `t.run(..., { render: false })` the camera's `matrixWorld` is
     the last drawn one: `traffic.update` calls `camera.updateMatrixWorld()` before culling or a
     person 10 m ahead was culled by the frustum of a camera 40 m back.
  2. A wide lane beside a bridge is not wet until well after the deck starts (the stream crosses at
     an angle): "free" on and near a deck has to be the deck's width, not the water test.
  3. A bike planning its braking for a hairpin with its full brake arrived too fast: `bendLimit`
     plans at 0.6 of it, and a forced spawn starts no faster than the limit where it stands.
  4. Kids each solving their own line split round an obstacle (2 m spread): followers solve
     toward the leader's d, not the lane.
  5. A post at 2.6 to 3.4 m left no room between it and the riders for traffic on its side: posts
     stand 3.5 to 3.8 m out.
- Not verified: anything heard, frame rate on a phone. Screenshots: hikers, bikers and kids both
  ways, onewheelers both ways at the moment of passing, a biker below a mountain hairpin, a ranger
  with his truck, a Karen (see the playtest skill, "Trail traffic").

**Things on the tread have two halves that must agree.** Rocks and root mats are too small
for the terrain mesh (1 m vertices), so they are *not* in `groundHeight()`. `land.js`
owns the list (`trailObstacles`, `obstacleAt`), physics adds `obstacleAt()` on top of the
ground, and `groundcover.js` stretches a scanned rock or root mat over each one. Drops are
part of the trail profile (`rawProfile`, listed by `trailDrops`) and get a log on the lip.
Change a shape in one place only: `land.js`.

**Riding switch is just riding** (the owner: "you should be able to go just as fast backwards. That is just riding switch"). The board has no front, so `BoardSim.step` writes its speed laws for "the way I am travelling" (`sw = travelSign`, `sa = sw * v`, lean toward the way of travel drives, the other way brakes) and mirrors them: the same pushback (from 22 mph), buzz (from 25) and nosedive (30 mph, 32 downhill, 28 uphill, the grade taken along the way of travel) in either direction. The old `V_REVERSE_MAX` of 3.2 m/s is gone. Pinned by `tests/physics.test.mjs` (a steered switch ride against the forward one).

**Steep drops** (the owner: "there should be some spots where the other riders come to a stop at
and contemplate going forward because the drop is so steep. Always a fun time."; `land.js`
`trailSteepDrops` / `steepAhead` / `trailSteepSigns`, pinned by `tests/steepdrop.test.mjs`). A
chute / roll-in on the ordinary trail, part of the trail profile (`rawProfile` adds `steepProfile`):
- **Shape**, in metres of trail from the lip: a gentle 34 m climb (`STEEP_CLIMB`) of 45% of the
  fall, 4 m of level run-up (`STEEP_LEVEL`: where friends stand), a lip that rolls over in 1.2 m
  (`STEEP_LIP`), a face at `STEEP_GRADE` 0.6 (31 degrees), a 5.6 m transition (`STEEP_OUT`) easing
  to nothing, then a hollow the tread climbs out of over 36 m. Half up, half down, so the tread is
  never a causeway or a trench. The design fall `h` is 1.6 to 2.0 m over 6.1 to 6.7 m of trail;
  with the lie of the land the measured lip-to-bottom fall is 1.2 to 2.5 m and the steepest half
  metre 25 to 33 degrees. It is a smooth curve sampled into the 1 m profile, never a step (the
  test samples the riding surface every 5 cm).
- **Where**: one candidate per 520 m slot at a seeded spot (`makeSteep`), by arithmetic on the place
  records and `smoothBase` alone. **The picker must never sample the ground** (`groundHeight`
  reads the profile it shapes) nor call a landmark function (their siting samples the ground).
  Never before `STEEP_START` (300 m), in a mountain's zone, where the tread is levelled for water,
  a bridge or a cabin, within 70 m of a gap landmark's half-slot middle, within 56 m of a meadow's
  middle (the barn), within `STEEP_SPACING` (560 m) of the last one, where the trail bends, or
  where the land climbs beyond the lip (one on a 15% climb fell 1.1 m instead of 2). In the first
  31 km (z 0 to 31200, measured 2026-11-29): 26 of them, one every 1.7 km of trail, 561 to 2616 m
  of z apart (the long gaps have a mountain, a Sidewinder or a great lake in them), the first at
  s 353 (the far end of the first water tower's clearing, dropping toward the first meadow), then
  1712 (moved from 1345 by the first pump track), 2447, 3253, 5552. `ordinary(s)` is 0 in the footprint (`steepZone`): no rollers, kickers, ledges,
  rocks or roots there.
- **How it rides** (all of them, `tests/steepdrop.test.mjs`): at 3 and 6 m/s the wheel never leaves the
  ground; from about 8 m/s the lip throws 0.45 to 0.6 s of air that lands on the transition, 4.4 to
  5.2 m/s of impact at 10 m/s and at most 6.1 at 11.2 m/s, 25 mph (`CRASH_IMPACT` is 6.2: it was
  tuned to land, just, when that was flat out); since the board goes to 30 mph, faster is a gamble:
  held at 28 mph to the lip, 8 of 28 drops are wipe-outs, at 30 mph 7 (gently, with `cruise`; with
  full lean held over the lip 6 and 20, the rest of those nosedives on the face). Not retuned:
  the sign says to roll in slow; **a hop off the lip at 10 m/s is a wipe-out on about three in four** (0.8 to 0.9 s
  of air onto the flat).
- **Followers brake for it**: `steepSpeed(s)` in `physics.js` (folded into `trailSpeed`) is `V_ROLL`
  3.2 m/s from 1.5 m before the lip to the bottom, rising with distance at 1.6 m/s^2, Infinity
  beyond 60 m: both autopilots and the friends roll every steep drop and nothing else changes.
- **The sign**: `kind: 'steep'`, a tutorial-sized brown panel (a pictogram of the tread falling
  away, STEEP, "DROP AHEAD", "ROLL IN SLOW") `STEEP_SIGN_LEAD` 26 m of trail before the lip, placed
  by `signSpot`, the fifth column in the top row of the atlas (`ATLAS_W` is seven cells: see
  `signs.js` for the map of columns). Not in
  `trailSigns`; `signCollide` and `signDistance` include it. A log (`groundcover.js`) lies across
  the tread on the lip, a hand proud of it (looks only: a thin dark line from the run-up), and a
  stout stake stands either side of the lip 1.7 m off the centre line (solid, like a sign post,
  cause `rock`): the pair of stakes is what marks the edge from a distance.
- **What it looks like**: from above the tread simply ends at a horizon 8 to 10 m ahead (it reads
  as an edge, not obviously as "steep"); from the side and from below it is plainly a bank. No
  special ground texture.
- Checked in the browser with the real colliders (the headless friends have none): at nine drops
  both friends pulled up, stood, rolled in alone and waited 4 to 5 m past the bottom, nobody
  crashed, and no one stood further than 0.93 m from the centre line.
- Lessons: (1) grade and length are per metre of TRAIL (`d.w` = metres of trail per metre of `s`
  at the lip). (2) The landing decides whether speed is fun or lethal: impact is
  `(groundVy - fvy) cos(slope)`, so the transition must still be falling where a fast rider comes
  down (5 to 6.5 m out); 2.3 m of fall was a wipe-out flat out, 2.0 m is not. (3) Check all of
  them, not the first: the hills under each differ.

**Long steeps** (the owner: "The steeps you have are ok, but i was thinking of much longer steeps.
Like 25 meter long steeps with ruts. Leave the ones you have though. That first one is a good intro
one."; `land.js` `trailLongSteeps` / `trailLongSigns` / `rutHeight` / `inLongSteep`, `physics.js`
`RUT_PULL` / `RUT_ALIGN`, `world/ruts.js`, pinned by `tests/longsteep.test.mjs`). A second kind of
steep beside the short ones, which do not read it and did not move (26 in 31 km since the Sidewinder took two slots: 353, 1712, 2447,
3253...: the test pins them).
- **Shape**, in metres of trail from the lip (`t`, through an arc-length table in the record, `d.S`:
  the footprint is 40 + `len` + 60 m of trail, about 125 m, and not quite straight): 32 m of gentle
  climb (`LONG_CLIMB`), 8 m of level run-up (`LONG_LEVEL`: friends stand 2.6 and 6.2 m back), a lip
  rolling over in 3.5 m, a face held at `grade` for most of `len`, a 9 m transition, 10 m level, 50 m
  of climb back to the land (`LONG_CLIMB_OUT`). The seeded face is 24 to 30 m at 0.27 to 0.32; where
  the land will not take it the picker tries gentler faces (0.03 at a time, down to
  `LONG_GRADE_MIN` 0.2), shorter ones (4 m less, then 22 m) and another split of cut and fill
  (`fits` in `makeLong`). Inside the footprint the tread IS the design (an absolute height,
  `longProfile`), blended into the land over the two climbs: added to the land the way a short one
  is, 6 m would be a causeway and a trench. The run-up is raised `share` (0.4, else 0.25 or 0.55) of
  what the face falls beyond the land's own fall, the bottom dug the rest (`dig` at most `LONG_CUT`
  3.5 m). Measured over the first 65 km (19 of them): 22 to 29 m of face at 0.22 to 0.32 (12 to 18
  degrees), falls 3.2 to 6.9 m, nothing else in the footprint over 19 % per metre (`LONG_EASY` 0.16,
  checked on `smoothBase` every metre).
- **Ruts** (`rutAt`): two (at +-0.38 m) or three (-0.62, 0, 0.62) grooves, 0.28 to 0.38 m wide
  and 0.10 to 0.18 m deep, a cosine in section, wandering together (`ruts.sway`, 5 to 10 cm over
  11 to 19 m) and a little each, steadier on the face; they start 0.5 m over the lip and fade out
  18 m down the run-out. **They are in `surfaceHeight` (what a wheel rides on), not
  `groundHeight`**: the finest terrain tile has a vertex every 0.5 m, which would alias a 0.3 m
  groove. They are built UP: the grooves' floors lie at the tread and the ridges and the spoil
  either side (out to 0.4 m past the outer walls) stand proud, so `world/ruts.js` can lay a fine
  strip (0.06 m across, 0.2 m along, sampled from `surfaceHeight` itself, 2.5 cm proud) over a
  ground that stays whole at every level of detail; nothing is cut out of the terrain. The strip
  uses the ground's own material (`terrainVariant` in `terrain.js`: same shader patch and
  textures, `vertexColors` on) with the grooves darkened, the ridges paler and a scatter of grit.
  The shoulder's lumps are swept off the footprint (`groundHeight`).
- **The rut physics** (`BoardSim.step`, only where `_g.r > 0`, so nothing else rides
  differently): the bank (`cross`, measured over +-0.3 m) cannot see a 0.3 m groove, so the walls
  are measured +-`RUT_E` 0.07 m and turn a free wheel back down into the groove like `SIDE_PULL`
  (`RUT_PULL` 0.36 of g * wall slope), and the floor turns it to run along it (`RUT_ALIGN` 3.5/s, by
  how far down it is, `_g.g`). Both fade with the steer (`1 - |steer|`, squared for the floor).
  Measured at 4 m/s: a wheel left alone stays in its groove (8 cm off and 0.05 rad, or 0.15 rad of
  heading error, it settles back); steering 0.3 gets out in 4.8 to 5.0 m, 0.5 in 2.5 to 2.9 m; at
  7 m/s 0.5 in 3.2 to 4.6 m (the test asks 0.7 at 7 m/s, the worst site having taken 13.5 m with
  0.5 before the pull was raised). A 7 degree slant toward the outside climbs out of an outer rut
  over its spoil, and a wheel let go at the lip with some heading in it can drift across the
  shallow tops of the ruts for 10 m before one takes it.
- **How it rides** (all of them): held at 3 or 6 m/s the wheel never leaves the ground; let go at the
  lip it reaches 3.5 to 4.6 m/s at the bottom from 3, 5.2 to 5.8 from 6, and slows to 7.0 to 7.4
  from 9 (the rider's own `SLOPE_HOLD` and drag; nothing changed in the physics for it). The lip
  throws no air below about 10.7 m/s. A hop at 9 or 11 m/s flies 0.4 to 0.8 s and lands on the
  face (it falls away under you: no crash). The risk is leaning down it: held full lean from 9 m/s
  reaches about 12.7 m/s at the bottom, through pushback, and noses over on 5 of the 19
  (`noseSpeed`: 32 mph downhill). `CRASH_IMPACT`, `BANK_E`, `SIDE_PULL` and `SLOPE_HOLD` are untouched.
- **Where** (`makeLong`, by arithmetic on the place records and `smoothBase` alone, never the ground
  nor a landmark): one candidate per slot, searched every 2 m, never before `LONG_START` (1000),
  `LONG_SPACING` (800 m) after the last, its footprint `LONG_CLEAR` (100 m of ordinary trail) from
  every short steep drop's (which never move), never in a mountain's, Sidewinder's or great lake's
  zone, a pump track, where the tread is levelled for water, a bridge or a cabin (with the whole
  footprint clear), nor within the landmark margins the short ones use (the power line's with the
  whole footprint); the face no tighter than 20 m, the footprint than 16 m; the land falling -0.08
  to 0.22 across the face, near level before.
- **How many**: eight in the first 31 km of z (43 km of trail), 36 in 130 km, about one every 5 km of trail (gaps 1.9 to 10.6 km). The first ten
  lips: s 2702, 5828, 8932, 12601, 15222, 18335, 24573, 27914, 31292, 34462 (the first is about 3.4 km
  of trail in: `?z=2640`). The first version kept 300 m between lips and found one in 31 km: a short
  steep sits in almost every gap between the places (`STEEP_KEEP` is 1) and a +-300 m band was
  wider than the windows the places and landmarks leave. The orchestrator relaxed that one rule to
  footprints 100 m apart; every other rule stands. Several of the sites are the milder fallback
  (22 m at 0.2 to 0.23, about 3.5 m of fall: 2702, 8932, 12601).
- **Everybody else**: `steepAhead` returns a long steep too (same fields: `s`, `end`, `len`, `w`,
  `side`, `heading`; `kind: 'long'`), so `steepSpeed` (followers at `V_ROLL` from 1.5 m before the
  lip to the bottom), buddy.js `_ponder` (friends stop at the lip and say the dropWait / dropGo /
  dropCheer lines), passersby.js `steepLimit` (traffic at 3.2 m/s on the face) and main.js's chatter
  need nothing new. `trailSteepDrops` / `trailSteepSigns` list only the short ones (their tests key
  on them). No traffic post stands in one (`postSpotOk`), no skills feature or its sign is built
  within 20 m of its footprint (`skillplan.js`; four beyond 31 km moved for it), wildlife keeps 10 m off its tread
  (`blocked`, `inLongSteep`), no berms, rocks, roots, kickers or ledges in the footprint, and the
  log and stakes at its lip are the short ones'. The LONG STEEP sign (`kind: 'longsteep'`, seventh
  column of the sign atlas's top row, now 7 cells wide (`TOP` in signs.js): LONG / STEEP, RUTS, ROLL IN SLOW and a pictogram of
  a long face with two ruts) stands `LONG_SIGN_LEAD` 35 m of trail before the lip, its post solid.
- **Cost** (software GL, at the long steep at s 18335): the strip is 1 draw call and 24k triangles (Low, solo: 170
  calls and 0.74M on the face against 169 and 0.72M with it hidden; High 199 and 1.91M; Low with two
  friends standing at the lip 215 and 0.87M), receives
  shadows and casts none; built within 650 m of z, dropped beyond 800. Building it samples
  `surfaceHeight` 12k times (once per long steep). In Node: `surfaceHeight` in a footprint 3.0 microseconds
  a call against 2.0 (the ruts), `groundHeight` unchanged within noise (1.6 to 2.2 either way); each
  new slot sites its long steep on first touch, about 4 ms. A wipe-out on the face lies on the ruts
  (`ragdoll.js` adds `rutHeight` to its floor).
- **A bug fixed on the way**: `groundHeight` kept `nearestTrail`'s answer in a shared object that
  the first look at a not-yet-sited landmark overwrote (siting samples the ground again), so that
  one call returned another point's `out.s` / `out.d` (and `out.q` / `out.b`). It keeps its own
  copies now, and `surfaceHeight` has its own scratch object.
- Not checked on a phone: how the ruts feel with a thumb on the stick, frame rate. Not built: loose
  rocks you can hit, a separate sound for the ruts.

**Trail skills features** (the owner: "Should add the occasional mountain bike obstacle near the
side of the trail. Seesaw, balance beam, etc. they are fun on onewheels too."; `world/skillplan.js`
decides and is what the wheel rides, `world/skills.js` draws, pinned by `tests/skills.test.mjs`).
Timber obstacles standing BESIDE the trail, an optional line: stay on the tread and you never meet
one, steer off toward it and you roll up a ramp, along it and off the far end.
- **Five kinds**, coming round in turn (`SKILL_KINDS`; where the next one finds no ground to stand
  on, the slot takes the one after):

  | Kind | What | Long | Wheel's width | High |
  | --- | --- | --- | --- | --- |
  | `seesaw` | a plank on a pivot: up the low end, it tips as the wheel crosses the middle | 6 m | 0.88 m | pivot 0.45 m |
  | `skinny` | a balance beam on trestles, a ramp at each end | 13 m | 0.62 m (the beam is 0.44) | 0.5 m |
  | `drop` | a ladder ramp up to a level deck that just ends | 8.4 m | 1.16 m | 0.7 m of air off the end |
  | `log` | a log ride: a hewn log on cradles, a smaller log leaning on each end | 12 m | 0.52 m (the hewn strip is 0.4) | 0.52 m |
  | `wave` | a wooden roller coaster: boardwalk over two humps, pumped like dirt rollers | 13.6 m | 1.06 m | 0.56 m |

  Not built: a wall ride (the board rides a height field and the physics counts no bank over
  `BANK_MAX`, 35 degrees), a gap (at low speed it is a pit), a rock garden (the tread has those).
- **Where** (`makeSkill` / `trySite`): at most one per 520 m slot, the middle of each at a seeded
  spot, `SKILL_SPACING` 430 m of trail parameter apart at the least, never before `SKILL_START`
  (300 m). Its near edge stands `SKILL_OFFSET` 3.7 m off the centre line at its middle, running
  straight alongside; no timber is nearer the centre line than `SKILL_CLEAR` 3.4 m (the tread is
  0.8 m, a friend pulls over to 2.4, a sign post stands at 1.8). Never in a mountain's, a great
  lake's or a Sidewinder's zone, on the level tread beside water or a cabin, in a pump track, within a steep drop's
  footprint, at a bridge, under a power line, beside a berm, a warning sign, a ranger's post
  (`postsBetween`) or where an animal is spawned (`faunaBetween`; hawks excepted), within 8 m of
  water, 16 of a cabin, 10 of a landmark. **Unlike the steep drops' picker this one may sample
  the ground**, because nothing reads a feature back: a feature does not change `groundHeight`,
  the trail profile, `treeDensity` or any other record (checked by hashing them with and without: the ranger posts and the
  animals of the first 31 km are where they were). The ground must lie near a straight line
  between the feature's two ends (a hump of 0.2 m at most, a hollow of 0.35), within 0.12 m of it at
  the ends, under 9% along and 23% across. In z 0 to 31200 (43.4 km of trail; measured 2026-11-29,
  after the long steeps moved some): 35 of them, one every 1.24 km of trail (493 m at the least,
  2.6 km at the most, where a mountain, a great lake or a Sidewinder fills the slots between):
  11 seesaws, 5 skinnies, 7 drops, 8 logs, 4 waves. The first of each: seesaw s 421 (the first
  meadow, the barn behind it), skinny 1898, drop 5362, log 5948, wave 6576.
- **What the wheel rides** (`skillSurface`, asked by `land.js` `surfaceHeight` for anything
  further than `SKILL_NEAR` 2.5 m from the centre line; it also writes `out.deck`). The deck is
  `max(ground, line)`: the line is a straight baseline between the ground at the two ends plus the
  kind's profile `h(u)`, and it runs on `EXT` 1.25 m beyond each end, down under the ground. So
  along a feature the surface never steps (a ramp comes up out of the ground wherever the ground
  happens to be; the test samples every 3 cm), and across it the edge is an edge. A ramp is a
  straight grade (0.13 to 0.23) eased out over 1.3 to 1.6 m at the top: the top is the convex part,
  what would throw a fast board. **The one step is the end of a drop**, and it only goes down
  (a face of any length is climbed a kerb at a time by the step rule, from below).
- **The seesaw has no state.** The plank's slope is a function of where the wheel is along it
  (`seesawSlope`): +`SEESAW_T` 0.15 (near end down) before the pivot, turning over within
  `SEESAW_TURN` 0.9 m either side of it, -0.15 beyond. So what the wheel rides is one fixed curve
  (up to the pivot, over it, down), it works from either end and riding switch, and stopping on
  the pivot balances it level. `skills.js` turns the drawn plank by the same function of the
  player's position, so the plank is always under the board (the test holds the profile to
  `pivot + slope * (u - pivot)` within 4 mm). With nobody on it, it settles with the end nearer
  the player down, if they are lined up with it (within 2.2 m of its line, 14 m of its ends);
  that is the picture only. A friend's or a passer-by's board would ride the same curve without
  the plank moving for them; none ever goes there.
- **The physics on a deck** (`physics.js`: `sim.deck` is the feature under the wheel, `sim.under`
  the one under it at the last move):
  1. Timber rides as tread (`onTrail` 1). The slope along is the deck's own line as if it were
     wide (`skillWide`) and the slope across is none: a skinny is narrower than the 0.3 and 0.45 m
     the slopes are measured over, and measured past its edges it read as a 35 degree bank.
  2. Only the wave is pumped (`f.pump`); a ramp's down slope is not a roller.
  3. **Onto timber from beside it, any rise is its edge, however low**: over `STEP_MAX` a wall,
     under it a kerb. Without this the foot of a ramp met from the side (3 to 7 cm) was taken for
     a slope and threw the board a metre up (a few centimetres in one step is metres per second:
     the lesson of the bridge decks again). A board in the air that meets the edge below its top
     has hit it just the same (it was 40 m/s of launch), and one that crosses the edge above its
     top simply has the deck under it now.
  4. **A wall has a direction**: what counts is the speed into it (`skillWall`), as with a trunk.
     Over `CRASH_TREE` 3.2 m/s into it is a wipe-out (`rock`), under `GRAZE` 1.2 the board slides
     along and is turned away, between them it bounces. Before this, brushing the side of a
     skinny while running alongside it (having just fallen off it) was a wipe-out at any speed.
  The rest is the engine's own: off the side is a fall to the ground (under `MIN_AIR_SPEED`
  2.2 m/s the board is simply put down there, as off a bridge's side).
- **How they ride** (every feature of the 31 km as the test lists them, `tests/skills.test.mjs`): at 3, 5 and 7 m/s,
  on the line and 40% of the way to either edge, all are ridden on, over and off with no fall
  and no wipe-out, the wheel on the timber (at most 0.05 m of float at 5 m/s, 0.05 to 0.13 at 7 over the top of a
  ramp or a hump, 0.1 to 0.3 at 9; the test allows 0.1, 0.2 and, flat out, 0.45); the drop gives
  0.7 m of air and lands at 3.8 to 4.4 m/s (`CRASH_IMPACT` is 6.2; the test allows 5.4); flat out
  nothing is a wipe-out. A hop half way along lands. Coming on askew, or turning off the top,
  is a drop to the ground (under 5 m/s of landing). 2,520 boards sent at them from all round at
  2.5 to 10.5 m/s: none thrown. The wave: a neutral rider entering at 6 m/s leaves over 0.5 m/s
  faster pumping than not. The autopilot and two friends ride past every one at 8 m/s: nobody
  touches timber, no friend is ever more than 3.0 m from the centre line.
- **Everything else keeps off**, each through its own one line: `forest.js` (no trunk within
  1.2 m of the timber or of the lanes kept clear 7 m before and 8 m after it, `skillDistance`; no
  bush within 2), `groundcover.js` (nothing on them), `fauna.js` `noGo` (no fleeing step onto
  timber, `skillTimber`), `passersby.js` (nobody steps aside onto timber: their lanes reach
  4.2 m out; no post within 6 m, which `skillplan.js` already sees to by keeping 24 m from the
  posts). The sign: a brown SKILLS panel with a seesaw on it ("SIDE LINE", "RIDE OR PASS"),
  1.8 m off the centre line on the feature's own side, `SKILL_SIGN_LEAD` 15 m of trail before it:
  the sixth column of the sign atlas's second row (the last of `TUT_KINDS`; the Sidewinder's
  trailhead sign has the cell above it), listed by `skillSigns`,
  not in `trailSigns`; its post is the `Skills`' own collider (`skillCollide`, cause `sign`),
  not `signCollide`'s. `onDeck` is true on their planks (not a log), so the bridge thump sounds.
- **The search is cheap, what it asks of the rest is not.** A slot is laid out the first time
  anything asks about it (a forest cell, the surface under a wheel), in that frame. Every site is
  tested every 2 m first and every quarter metre after (the same tests in another order, so the
  same answer): a slot's whole search is under 10 ms in Node, where testing every quarter metre
  from the start was 60 for a slot with no room. What is left (20 to 60 ms for some slots,
  about 10 as a rule) is other records being made for the first time a little earlier than the
  game would have made them: a bridge's span two slots on (36 ms), a ranger's post (30 to 40).
  Not measured in a browser.
- **A wipe-out at one.** The friends come back along the trail and stand by on the tread; they do
  not go to a rider lying beyond the timber (tested at every feature: nobody crashes, nobody on
  timber, both stopped within 14 m). **The ragdoll falls through the timber**: `ragdoll.js`
  lands on `groundHeight` (as it does through a bridge's deck), so a rider who comes off on top
  of a skinny ends up lying under it. Seen in a screenshot; not fixed.
- **Module cycle.** `land.js` imports `skillplan.js`, which imports `land.js`, `passersby.js` and
  `fauna.js` (which import `land.js`): all used at call time only. A top-level `const` in any of
  them computed from another's export would fail on import, loudly, in every test.
- **Look.** Fresh-sawn timber, a good deal paler than the bridges (`TIMBER` in `skills.js`;
  the same material, tinted): a weathered plank under the trees was the colour of the forest
  floor. A short peg with an orange top stands either side of each way on (looks only). Cost on
  Low (software GL, solo, shadow pass included, with and without `skills.group`): seen from the trail 14 m before it, a seesaw +6 draw calls and +1.3k triangles, a skinny +4 and +1.9k, a drop +4 and +2.4k, a log ride +4 and +2.0k, a wave +4 and +4.3k (two instanced meshes, boxes and logs, each drawn again into the shadow map; a seesaw's plank is a third); its sign +3 or 4 calls and under 60 triangles. Nothing when none is within 230 m. Whole frames there: 126 to 194 calls, 0.54M to 0.95M triangles. `surfaceHeight` costs what it did (one comparison on the tread; beyond 2.5 m a slot lookup, 0.07 microseconds).
- Lessons:
  1. A `dip` under the baseline at each end of the profile (so the ramp starts under the ground)
     put a 0.34 slope and back within 0.8 m: a kicker at the foot of every ramp. The line now
     simply runs on past its ends at the grade it has.
  2. A ramp shaped as a smoothstep throws a board at 5 m/s (curvature 6h / r^2); a straight grade
     with only its top eased does not until 8.
  3. The first seesaw of the search tested fine and the tenth did not: where the ground stands
     high beside one, its side is a kerb, not a wall. Tests of "the side is a wall" must look at
     how tall the side is THERE.
  4. A test rider that steers at a point ahead drifts off a narrow line on a side slope, and one
     with too stiff a correction weaves off it at 7 m/s. `rideOver` heads along the feature and
     turns toward its line by `4.2 / v` radians per metre off it.
  5. A landing that the engine catches within 0.5 mm of the ground reports an impact of 0 (about
     one in sixty: `grounded` is tested before the body has sunk in). It was there before; a
     test must not ask for a least impact.
- Not checked on a phone: whether a 0.6 m line can be held with a thumb stick (the test rider
  holds it; the drop and the wave are wide for that reason), frame rate, the plank thump. Not
  built: a dirt spur painted from the tread to each (it needs `out.d` and the terrain shader;
  the sign, the pegs and the bare lanes are what there is), a toast for riding one clean, the
  friends or anybody else riding them, a ragdoll that lies on the timber.

**Jumping** is specified in the header of `physics.js` and pinned by `tests/jump.test.mjs`:
a press on plain ground is a small hop; a press from 0.14 s before to 0.1 s after the wheel
meets a rock or root is a bonk (more air for a taller obstacle and better timing); a press
at a kicker or drop lip adds the hop, up to 0.12 s late. `input.jump` is the button's held
state; the sim finds the press. Motor tests ride with `sim.obstacles = false`.

**Friends** (`rider/buddy.js`, pinned by `tests/buddy.test.mjs`). Each friend is a real
`BoardSim` on the same trail with rules for its throttle and steering, stepped in `tick()`
beside the player's; `rider/friends.js` gives it a board, a `Rider` and its own character
instance (a `Skin` drives one body, so `loadRiderSkin(name, who)` builds one per body from a
file downloaded once; friends' files start after the player's own). Things learned:
- **The chase camera hides anything straight ahead on the centre line** behind the player's
  own rider: measured over 6 km, a friend 8 m ahead was clear of them only a quarter of the
  time. So the friends ride close (5 m and 8.5 m), on opposite sides of the tread with a
  slow carve, and the camera rides 0.45 m higher while anyone is along (`chase.lift`,
  `FRIENDS_LIFT` in `main.js`) so they show over the rider's head. Check
  the four-place friends screenshot (`playtest`) before changing leads, sides or the lift.
- **A friend has a pace of its own** ("the other riders match my speed too well. If I slow down they should not slow right down. Fine for them to get ahead of me and then realize it and slow a bit for me to catch up. Or get way ahead and pull over and wait for slow poke ... and have a comment about it"). `PACE` (8.4 and 7.6 m/s, wandering by `PACE_SWING` 1 m/s) is what a leading friend rides at: `want = max(pace, pv - err * 0.55)`, so a slower player is ridden away from and a faster one is kept up with. Once a friend is `EASE_GAP` (34 to 56 m) ahead of a player slower than its pace it either realises and eases off (`easing`: `max(0.8, 0.45 pv)` until the player is within `EASE_UNTIL` 20 m) or, with `P_OBLIVIOUS` 0.4, does not notice; at `WAIT_GAP` (100 to 150 m) it pulls over (`wait` state: stops `WAIT_SIDE` 2.4 m off the centre line) until the player is within `WAIT_UNTIL` 16 m, and when the player gets within 34 m of it `main.js` raises the chatter event `slowpoke` ("slow poke!"), heard because it is inside `HEAR_DIST`. `TOO_FAR` is now 420 m. The old rule that stopped a friend 22 m ahead is gone; a stopped player (under 0.4 m/s) still stops them. The `slowpoke` lines (two variants per character) are recorded as an extra take with the other new events (see Voices). Pinned by `tests/buddy.test.mjs`; the tests about the centre line skip a friend that was pulled over in the last 8 s (`waitedAt`).
- **Friends ease off now and then** ("the other riders should just slow a bit here and there to let me get in front"). Every `YIELD_EVERY` (22 to 55 s of riding, seeded per buddy) a friend that is leading and ahead of a moving player (over 4 m/s) takes the `follow` behaviour on purpose for `YIELD_TIME` (3.2 to 4.8 s): it drops about 3 m/s behind and a few metres back, so you end up in front, and then stays behind and drifts forward after `FOLLOW_GRACE` as usual. About a fifth to a third of the time a friend is behind you. Pinned by `tests/buddy.test.mjs`; the tests that are about something else set `yieldIn = Infinity`.
- **Friends stop at a steep drop to think about it** (`Buddy._ponder`, state `ponder`,
  `buddy.ponder = { drop, phase: 'approach' | 'wait' | 'go', why, ... }`; pinned by
  `tests/steepdrop.test.mjs`). Only a friend who is leading with the player behind: from 70 m of
  `s` before the lip it gets up to `PONDER_AHEAD` 22 m further in front (at most 3 m/s faster, on
  the straights), brakes at 2.4 m/s^2, and stops `PONDER_HOLD` 2.6 m short of the lip at its own
  edge of the tread (`PONDER_SIDE` 0.9 m off the centre line: a solid rock can reach to 1.25 m from the line and a trunk to 1.35, and the headless tests have no colliders, so do not widen it); one who finds a friend already
  there queues `PONDER_QUEUE` 3.6 m behind, on the other side (the queue is by who is in front,
  not by index: the second friend leads by more and gets there first). Then: the player rides
  between them and over the lip, and they follow 0.9 s and 2.3 s later (`why: 'after'`); or nobody
  goes, and after `PONDER_TIME` 6 to 10 s (1.8 times that for the one in eight who loses their
  nerve) the first rolls in alone at `V_ROLL` and waits at the bottom, the second moves up and goes
  at least 2.2 s later (`why: 'alone'`). The player pulling up beside them changes nothing: everybody stands
  and looks. The standing-about is only timed once the player is within `PONDER_SEEN` 25 m (a friend
  with its own pace can be at the lip long before a slow player, and waits there for them); one
  that has pulled over to `wait` for a slow player stays pulled over. Riders are solid
  (`separate`, 1.25 m): riding between two standing friends nudges each about 0.35 m outward. A friend behind the player, chasing or returning never stops, it just rolls the drop.
  No planned falls and no easing off while pondering; its own rng (`prng`) so the fall and yield
  sequences did not move. A standing friend nods its head down the drop (`Rider.peer`). Measured:
  a player at 7 m/s finds them standing 2 to 4 s before arriving; at 10.5 m/s the player catches
  them still braking (they cannot get far enough ahead: `V_MAX`) and they simply follow. `buddy.thinks = false` switches it off
  (the other buddy tests do). `buddy.mates` (set by `friends.js`) is who to queue behind.
- **Behind has two reasons.** After the buddy's own fall (`mustChase`) it chases hard (`V_CHASE`)
  until back in front. If the player just passed it, it `follow`s 4 / 6 m behind at the
  player's speed and after `FOLLOW_GRACE` (10 s) creeps forward at most `V_DRIFT` (0.8 m/s)
  over the player's speed. `want = pv - err * 0.55` alone would give +5 m/s at 5 m behind.
- Measure distance to a person in metres on the ground. The trail parameter `s` is world z,
  which under-reads on a diagonal: friends "2 m away" by `s` stood 5 m off. On a mountain
  it is worse, so a friend's `gap`, `lead` and `TOO_FAR` are metres of trail (`trailLength`).
- Friends and both autopilots (`autopilot()` in `main.js`, `tests/helpers.mjs`) take bends
  through two pure helpers in `physics.js`: `trailAim(s, v)` (look-ahead in metres of trail,
  shortened in bends tighter than 15 m, because aiming further cuts across a hairpin) and
  `trailSpeed(s)` (speed limit from the bends in the next 40 m; Infinity on ordinary trail,
  so ordinary trail rides exactly as before). In tight bends a friend moves toward the
  centre line.
- **Riders are solid to each other** (the owner: "Don't let riders clip through each other"): `separate()` in `buddy.js`, called by `Friends.step` after the friends' steps, pushes a friend's board out to `RIDER_SPACE` (1.25 m on the ground) from the player and from the other friend, at most 0.2 m a step. The player is never moved. A friend pushed sideways is not steered round: it just slides clear. Anything new that rides the trail (trail traffic) must use it too. Not covered: ragdolls against other riders.
- A fallen rider is not where their board stopped. Friends go to `rider.root.position`
  (the `body` argument of `Buddy.step`) and pull up short of it; going to the board had
  them standing on the player.
- A friend gets `ASSIST` on top of its motor up to `V_MAX` (12.2 m/s, 27 mph) and its `overload` is
  cleared every step, or it could never get back in front of a rider who did not wait. The
  player's board goes to 30 mph before the nose drops, so a player holding over 27 mph leaves them.
  Friends ignore tread rocks and roots (`sim.obstacles = false`) and their planned falls
  are a timer (`FALL_EVERY`), never near water; they still hit trees and cabins.
- A friend gets up without a fade: `Rider.endFall(seconds)` eases every joint from where
  the body lay to the riding pose. The player's own reset keeps the fade.
- Steering at a point on the line ahead settles on a circle inside the bend (the heading error
  that holds a turn is smaller than the angle the chord makes): a friend cut a 16 m bend by
  0.9 m at walking pace. `aimOffset()` in `physics.js` moves the aim point outward by what the
  bend's curvature calls for; friends and both autopilots use it.
- Friends' boards cast no shadows (11 draws each saved). Two friends cost about 48 draw
  calls and 62k triangles on Low.

**Wildlife** (the owner: "Add some animals. Deer, a bear, squirrels, etc."; `world/fauna.js`
decides, `world/critters.js` is the models and poses, `world/wildlife.js` draws; pinned by
`tests/fauna.test.mjs`). Nothing is downloaded: every animal is made in code.
- **Who.** Deer (does, about three in ten encounters led by a buck: antlers are a bone scaled to
  nothing on a doe), a bear, squirrels, rabbits, foxes, wild turkeys, and a hawk circling.
- **Where they come from.** The trail is cut into `SPAWN_CELL` = 40 m of z; `faunaCell(k)` is a
  pure function of the cell (three seeded streams: the ordinary encounter, a bear, a hawk, so
  tuning one does not move the others). `habitat(z)` says what the land is like where the trail
  passes (`meadow | open | edge | forest | mountain`, from the place record, `relief` and
  `treeDensity` 12 m either side) and `WHO` weights the species by it: deer in meadows and at
  edges, squirrels among trees (and only where `treeDensity` >= 0.3), a bear 15 to 30 m off the
  trail on the most open or highest of six tries, a hawk only over meadow, open ground or a
  mountain, circling 9 to 15 m up. Meadows get 1.7 times the encounters (`MEADOW_MORE`).
- **Where nobody is put**: `blocked(x, z)`, ONE predicate: the first `START_CLEAR` = 140 m (the
  tutorial signs' stretch), within 3 m of water, 14 m of a cabin's middle, 16 m of a lookout.
  **Add a landmark's footprint there and nowhere else.** A spot must also be `minOff` from the
  centre line by `nearestTrail` (on a mountain another leg passes at the same z), no steeper
  than `SLOPE_MAX` 0.5, and off any sign post.
- **Density** (43 km of trail, the first 31 km of z): High / Ultra keep everything: a sighting
  every 155 m of trail, 20 bears (one in 2.2 km). Medium keeps the spawns with `rank` < 0.8:
  every 210 m, 16 bears. Low 0.6: every 277 m, 13 bears (one in 3.3 km). A lower preset's animals
  are a subset of a higher one's (`quality.fauna`: `density`, `range` 95 to 160 m of z in which
  they are awake and drawn, `shadows`). `SEED` was picked from 120 tried so the ride starts
  well on every preset: a buck at z 185 (the first thing after the tutorial signs), a squirrel
  at 232, a hawk, a fox and a rabbit coming into the first meadow, two deer in it (z 572), and
  a bear on the first mountain's climb (z 983). High adds three deer at z 392. Changing
  `ENCOUNTER`, `BEAR` or `HAWK` keeps who is where and only thins or thickens them; changing
  `SEED`, a species' `minOff` / `maxOff` or `WHO` moves everybody: look at the start again.
- **Behaviour** (`Fauna.step(dt, riders)`, riders = the player, then the friends; distances are
  to the PLAYER, see below): `idle` (the
  species' own loop: `IDLE`), `alert` inside `alert` metres (stop, head up, watch), `flee`
  inside `spook` metres (wider the faster the rider: x0.72 standing to x1.35 at 10 m/s) or when
  one of its group bolts, `settle` (look back; that spot is home now). Fleeing is away from the
  rider AND away from the trail, trying nine headings for one that is not `noGo` (water, cabin,
  lookout), not into the tread's corridor (`keep`), not nearer the rider, not into a trunk
  (`forest.collide`). A bear `alert`s (inside 37 m: wider than the 30 m it can stand from the trail, so every bear you pass does) by rearing up once (`up`), huffs, and ambles
  off at 2.3 m/s (5.5 only if you ride to within 10 m); it also stands up now and then by itself. A squirrel takes `forest.nearestTrunk` if it
  is on its own side and away from the rider: `flee` to it, `climb` (3.2 m/s up, spiralling),
  `perch`, `descend` head first when the rider is 16 m off. A rabbit may `cross` the tread
  ahead of you, only if every rider is over 6 m away and cannot arrive before it is over
  (`_mayCross`). A hawk just circles (`soar`).
- **Not colliders, never in the way.** Nothing in the physics knows about animals. The tests
  ride a point down the centre line for 12 km with a friend 7 m ahead and require: nobody
  within 1.5 m of a rider, nobody on the tread within 5 m of the player, no step into water or
  a cabin, no fleeing step that brings an animal nearer the rider, no NaN.
- **Animals mind the player, not whoever is nearest** (`_threat` reads `riders[0]`). The friends
  ride 5 and 8.5 m ahead: keyed on the nearest rider, a rabbit crossed 22 m from the player (8 px
  tall, behind two riders) and a bear stood up 60 m from the camera. Measured on High with two
  friends over 3 km (`__tf.run` unrendered, logging state changes): deer look up about 36 m from
  the camera and bolt at 20 to 27; a bear stands up at 38 to 40 (about 23 px tall standing);
  squirrels go at 13 to 16 (all seven found a tree to climb, once the forest was asked for the
  nearest trunk that SUITS, `nearestTrunk(..., accept)`, instead of the nearest: before, none of
  six did on this seed), foxes at 16, turkeys at 14 to 30, rabbits cross at 18 to 20. The
  friends still count where it is about getting out of the way (`_mayCross`), and nothing was
  ever stuck fleeing.
- **Size on screen is arithmetic**: pixels = 350 x metres / distance at 844 x 390 (fov 58). A
  deer (1.9 m to the ears as drawn) is 40 px at 15 m and 17 px at 35 m; a bear the same; a
  squirrel (drawn 1.7 times life size, tail up 0.65 m) is 15 px at 15 m and a smudge at 35 m.
  So: big animals read at 15 to 40 m by silhouette and by value contrast (white rump and
  throat on a deer, pale muzzle on a bear, white bib and tail tip on a fox, red head on a
  turkey), small ones live at the tread's edge (`minOff` 1.7 to 4.5 m) and are seen from 5 to
  15 m. Deer and bear are drawn 1.12 times life size, fox 1.25, rabbit 1.8, hawk 1.7.
- **Models** (`critters.js`): each species is one merged vertex-coloured mesh of lofted tubes
  (`Kit.tube`: sections of centre, half width, half depth, bone, colour; `belly` recolours the
  underside), 250 to 850 triangles, with 6 to 14 rigid bones (`aSkin` = bone a, bone b, weight:
  the ring at a joint is half and half). Bind pose has no rotations, so a skinning matrix is
  world x translate(-pivot). `quadruped()` is the shared gait: a four-beat walk blending into a
  bound as `a.gallop` rises, body bob, back flex, neck down to graze, head turned by `a.look`;
  each species adds its own (tail flag, rear up, sit up, ears, wattle, wing beats). Gait phase
  advances with distance covered, so feet do not slide. Rotation signs are at the top of the
  file: about +X a positive angle tips +Y toward +Z, so a leg swings FORWARD with a negative one.
- **Drawing** (`wildlife.js`): one `InstancedMesh` per species and one for the soft blob of
  shade under each animal; `count` is managed there (frustum test per animal), so a species
  with nobody in view costs nothing. Bones go to the GPU as a float texture, a row per animal
  on screen (`MAX_SLOTS` 48), written on the CPU each frame and read with `texelFetch`. The
  material is a patched `MeshLambertMaterial` (so the fog and shadow chunks apply) with the
  same patch on a `customDepthMaterial`; the patch warns if three's chunks change. A coat also
  keeps `SHADE_GLOW` (0.16) of its own colour unlit: under dense pines a deer at 25 m was a dark
  shape on dark ground.
  `Wildlife.update(camera)` runs in `present()`, so `t.view` shows animals; `step` in `tick()`.
- **Cost** (Low, software GL, two friends, shadow pass included; measured by hiding
  `wildlife.group` and drawing the same frame again): the first meadow with four animals of
  four species in view, 7 draw calls and 5k triangles; twelve animals of all seven species at
  once (put there by hand: it never happens by itself), 13 draw calls and 24k triangles.
  Nothing when nobody is in view.
- **Sounds** (`Sound.animal(type, pan, far)`, synthesised): `snort` (deer bolting), `chatter`
  (squirrel reaching its perch), `huff` (bear), `cry` (hawk, every 22 to 52 s when one is
  within 110 m), `gobble`, `thump` (rabbit). Through `duckBus` like the birds, low-passed,
  quieter and duller with distance, never two within 3 s and each kind with its own gap; only
  while riding. `tools/soundlevel.cjs` plays each over the mix at 7 m/s: none lifts it by more
  than 1 dB. Nobody has heard them.
- Lessons:
  1. Shade a tube's underside by the direction round the ring, not weighted by the radii: a
     flat wing's underside never passed the weighted test and the hawk was brown from below.
  2. A soaring bird seen from the ground a way off is a thin line with a kink, whatever its
     underside looks like. It is recognised by how it moves.
  3. Measuring a sound cue right after the 11 m/s row reads the mix still falling: the tool
     now lets the mix settle first. A short cue hardly moves a 0.34 s RMS window anyway; the
     levels were set beside `_bird()`'s (0.02 to 0.065 at the same bus).
  4. Test set-up by "22 m of `s` before the animal" was 29 m on the ground and never
     alerted it: bring the rider up until the real distance is right (`comeWithin`).
  5. A squirrel making for its tree must not treat that tree as an obstacle (`_bad` skips
     the collide test near `a.trunk`), or it circles it for ever.
  6. The first squirrel was orange above, white below, with pointed ears: at fifteen pixels it
     was the fox. It is now grizzled grey-brown above and rusty below with next to no ears and a
     pale tail (in dark pines a climbing squirrel is still easily lost against the bark, or
     behind the trunk it is going round).
     Species that share a world need different VALUE patterns, not only different shapes.
  7. The chase camera sees about 20 degrees above level: a hawk 13 to 22 m up was out of the
     top of the frame whenever it was near enough to matter. Low and wide is what gets seen.
  8. Every close-up of a placed, pinned animal looked right long before the ride did. Ride up
     to the world's own animals with the default friends (`playtest`, "Wildlife") and log how
     far from the camera each thing happens before believing a radius.

**Sign conventions live in one place**, the header of `physics.js`: heading =
`(sin yaw, 0, cos yaw)`, increasing yaw turns *left* as seen from behind, board +X is the
left of the nose, `steer > 0` means turn right relative to the direction of travel,
`travelSign` is -1 riding switch. Steering was shipped mirrored twice by reasoning about
this instead of testing it. Change a sign only together with the tests in
`tests/physics.test.mjs`.

**Shared GLSL has one copy.** Atmosphere (`ATMOSPHERE_GLSL`: noise, sun scatter, canopy
dapple) is in `env.js`; foliage (`SWAY_GLSL`, `PUSH_GLSL`, `LEAF_LIGHT_GLSL`,
`LOD_FADE_GLSL`, `patchLeafLighting`) is in `trees.js`. The tree impostor, the sky and the ground cover
include those, so a mesh and the billboard that replaces it stay identical. Do not paste
a tuned copy into another shader.

**Foliage gives way to the rider.** `PUSH_GLSL` shoves every leaf card, bush stem, fern
and grass blade within about 1.5 m of the board aside and along the direction of travel;
`shared.uRider` / `uWake` / `uRiderDir` (set in `tick()`) say where the rider is, and the
wake trailing behind keeps plants bent for a moment after. It is a vertex-shader effect:
nothing is simulated and solid things (trunks, rocks, logs, fallen branches) do not move.
Per-prototype `uBarkFlex` says how much a plant's woody parts bend (bushes a lot, trees
not at all).

**Global shader patches.** `installShaderPatches()` rewrites three's fog and light
chunks once, before any material compiles. Every built-in material therefore has a
`vWPos` varying, sun-tinted fog and the shadow-to-dapple fade. Each patch warns in the
console if three's chunk text no longer matches: after a three.js upgrade, read the
console first.

**Material patches use `onBeforeCompile` + a `customProgramCacheKey`.** Without the key
three may reuse a program compiled for a different patch.

**LOD cross-fade** uses one metric everywhere (horizontal distance from the camera to
the object's base) and complementary dither: meshes keep `hash <= fade`, impostors keep
the rest.

**Plants never appear in a wave.** Each plant instance has a rank and its own draw range
(half to all of its layer's): a few stand far away, small on screen, and the ground fills in
as you approach. `GroundCover.update` leaves out the plants a cell cannot show yet (a
cell's list order is the rank), so long ranges are cheap. A single shared range made them
sprout a few metres ahead, which the owner called disappointing. Rocks, stumps and logs
keep one range: they are drawn far enough out not to matter.

**Sharpness is the last thing given up.** When frames are slow, `adapt.js` walks down a
ladder: a little resolution (to 85%), then light shafts, bloom and anti-aliasing one at a
time (`Post.setShed`), then resolution to a floor of 70%; it climbs back when frames are
fast, and the rung is remembered per preset. The first version only lowered resolution,
to 60%, and backed off for up to two minutes: the owner's phone sat on High at 60 fps
drawing 524 x 175. The readout shows the rung (`high -5`). `tests/adapt.test.mjs` pins the
order.

**Presets need a reload.** `quality.js` values size instance buffers, render targets and
shader text at boot. Switching preset reloads the page by design.

**Game time vs wall time.** `update()` computes `simDt` (0 while paused) and passes it to
everything time-driven. `tick()` advances the sim; `present()` streams the world. The
debug hook `__tf.run()` calls the same two functions, so tests exercise the real loop.

**Time of day** (the owner: "The ride should be at sunset time too"; `src/timeofday.js`, pinned by
`tests/timeofday.test.mjs`). **Day** is the default and is exactly what it was: the `day` preset
holds the old numbers (the test writes them out), every sunset-only line of GLSL is left out of
the text rather than set to nothing, and a check of every compiled program's source and of the
lights, fog and exposure at four views (meadow and great lake on High, the TV tower, Low) found
day unchanged. **Sunset** is golden hour: the sun 8.5 degrees up at azimuth 35 (ahead and to the
LEFT of a rider heading +z, so the ride heads into the glow), orange light (`sun`), blue-violet
shade (`hemiSky`), a dusky mauve haze turning deep orange toward the sun (`fog`, `fogSun`, a
wider and stronger `scatter` lobe), a deep blue zenith, an orange-rose band above the horizon
(`band`), dark purple far ranges with the disc drawn behind them (`discBehindHills`: it sets
into the hills when they are high there; its glow is drawn in front), orange cloud tops.
- **Sky colours are dark on purpose.** The first palette (fog 0.4, 0.3, 0.42) came out pale
  lavender and bleached: these are linear values, and sRGB encoding plus ACES lifts and
  desaturates them. `?nopost` happens to show the sky shader's raw linear values (it has no
  tone mapping chunk), which is a quick preview of how much richer darker values look. Judge
  the palette with post on.
- **How.** The title screen's **Time** pick shares the Detail row (`#timePick`, `data-time`),
  is remembered in `tf-time`, and `?time=sunset` / `?time=day` force it. The light is baked into
  shader text at boot (`env.js` builds `sunDir`, `COLORS`, `SUN_INTENSITY`, `HEMI_INTENSITY` and
  `ATMOSPHERE_GLSL` from `TIME`), so a change reloads like a preset. `timeofday.js` decides
  `TIME` when the module loads (imports are evaluated before `main.js` runs a line), from
  `location` and `localStorage`; in Node it is day. Everything that already took its light from
  `env.js` follows by itself: fog, sky, the PMREM environment made from the sky, water and the
  great lake's glitter (`skyBandGlsl` is the one copy of the band, used by the sky and the
  water's reflection), the impostors' light uniforms (the atlas is baked unlit, so near and far
  trees still agree), landmarks' far fog, the sun shafts' direction. The rest reads `TIME`
  directly: exposure (`main.js`), bloom strength, shaft strength (`rays`: the whole low sky is
  bright, and at full strength the shafts washed the picture white; `rayLum` raises the threshold
so only the sun's own glow feeds them; `rayFade` fades them out before the march's reach ends,
which showed as a ring in the sky with the sun at the edge of the picture) and tint (`post.js`),
the water's glint (`glint`: lower, or the orange sun clipped to white on the lake), shadow
  bias (`env.js`), the board's light bars (`led`, `makeBoard`; the Workshop's bench board passes
  1, and the Workshop draws at exposure 1), and the share of their own colour wildlife and
  passers-by keep unlit (`shadeGlow`, so a deer against the low sun is not a black shape).
- **To add another time** (dawn, night): a preset in `TIME_PRESETS` with every field of `day`
  (the test checks), a button in `#timePick`. A night would need lights that do not exist.
- **Cost**: the same draw calls and triangles (179 calls and 0.60M at z 420 on Low, either time);
  the sky shader has one more mix and the water one more. The low sun's long shadows come from
  the same casters (trees within the near LOD ring, 72 m on High); trees further toward the sun
  cast nothing, so the forest floor is sunnier than a real one at dusk, and with shadows about
  7 times as long as a tree is tall a whole stripe of shadow probably appears as a tree enters
  the ring (stills cannot show it). No acne seen at 8.5 degrees with the sunset's bias (-0.0004,
  normal 0.09), checked on flat forest ground on High only: not on a mountain slope, not close
  up on Low.
- **Checked** in screenshots (software GL, 844 x 390, Low and High): the meadow with friends,
  forest, looking into the sun, the rider close up, the lookout, the great lake's beach, deer,
  fox and bear (passers-by not shot), the impostor band side-on to the sun and toward it (with
  the impostors hidden for comparison: no step in brightness seen), the title screen at 844 x 390 and 874 x 292 (the build id moves to the top right
  under 480 px of height, by day too: the Detail row reaches the bottom right corner), the
  Workshop. **Not checked**: colour on a phone's screen, how the haze balances at distance while
  riding, frame rate. Into the sun on High the bloom still makes a white glare round the disc;
  Low has no bloom and shows the orange disc on the hills.

## Performance budgets (measured in software, not on a GPU)

**These baseline figures are early measurements** (from before friends, wildlife, traffic,
landmarks and the later features; not re-measured as a set): per frame at `z=420` after 3 s of
riding (`renderer.info`, shadow pass included) Low was about 155 draw calls and 1.06M triangles
(0.32M of them shadows), High about 180 calls and 3.1M (1.0M shadows; about 0.85M is ferns, the
next thing to give a far LOD). The latest whole-frame figure at `z=420` is from the time-of-day
work: Low 179 calls and 0.60M, day or sunset. Each feature section carries its own measured cost
(with and without its group): mountains 139 to 176 calls and 0.60 to 0.92M (Low, solo),
Sidewinder 152 to 209 and 0.90 to 1.12M, great lake +14 calls, pump track 166 to 181, long steep
+1 call, two friends about +48 calls and +62k triangles, traffic at most +8, wildlife +7 to +13.
In Node `groundHeight` costs about 1.4 microseconds a call on ordinary trail, 2.6 in a mountain or
Sidewinder zone, 3.1 in a pump zone (the terrain mesher pays that). Before view culling of ground cover and the shadow-only tree
casters it was 1.42M and 4.44M. Things that blow the budget fastest: anything instanced
around the camera without view culling (ground cover once cost more than the trees, two
thirds of it off screen), drawing full meshes into the shadow map, alpha-tested foliage
overdraw, instancing a scanned mesh with more than ~1,500 triangles by the hundred, and
post passes on the multisampled target (only the scene itself renders with MSAA; see
`post.js`). Scanned props carry a triangle budget in `tools/build_props.mjs` for this
reason. To measure, set `info.autoReset = false`, render, read, then render again with
`renderer.shadowMap.autoUpdate = false` to split colour from shadow.

## What the three.js documentation says that matters here

threejs.org is not reachable from the cloud environment. The API docs are generated from
the JSDoc in `node_modules/three/src` and `examples/jsm` (exactly our version: read those),
and the manual is in the three.js GitHub repo (`manual/en/*.html` at tag r180 via
`raw.githubusercontent.com`). Findings from a review of r187, with what was done:

- **Shadows**: the shadow pass runs inside every `renderer.render(scene, camera)`.
  `renderer.shadowMap.autoUpdate = false` + `needsUpdate = true` renders the map on chosen
  frames only, and a stale map stays world-consistent because its matrix only changes when
  it renders. Not used: the rider's own shadow would lag at speed. PCF is a fixed five
  fetches. The shadow pass never culls a mesh with `frustumCulled = false`, so shadow
  cost is whatever you put in those meshes: hence the thinned shadow-only casters.
  `PCFSoftShadowMap` is deprecated since r186 (it warns and falls back to `PCFShadowMap`).
  A two-cascade `SunLight` addon exists (`examples/jsm/lights/SunLight.js`).
- **InstancedMesh** is frustum-tested as one sphere, never per instance; `count = 0` skips
  the draw. `needsUpdate` with no `updateRanges` uploads the whole capacity, so always
  `addUpdateRange`. **BatchedMesh** is not a win here: one shared material and attribute
  layout, a sub-draw per instance, and JS culling and sorting on every pass.
- **Programs are keyed on the bound render target.** `renderer.compileAsync(scene, camera)`
  only prevents first-use hitches if the scene target is bound when it is called, and it
  does not cover shadow depth materials.
- **MeshStandardMaterial without an environment map** still pays a `dfgLUT` fetch,
  multiscatter and indirect specular per fragment; Lambert's direct term is one dot
  product. Foliage and cards are already Lambert; terrain, bark and solid props are Standard.
- **`alphaToCoverage`** works on a multisampled `WebGLRenderTarget` (not only the canvas)
  and smooths `alphaTest` edges; changing it needs `material.needsUpdate`. On for tree
  leaves on presets with MSAA (smoother silhouettes); tried on grass cards and dropped,
  it thinned the blades.
- **UnrealBloomPass** ignores its `resolution` argument (always half the composer size) and
  costs 13 full-screen draws. **GTAOPass** re-renders the scene with a normal material unless
  given a G-buffer.
- **KTX2Loader**: transcoder in `examples/jsm/libs/basis/`, call `detectSupport(renderer)`
  before loading, dimensions must be multiples of four. Would cut GPU memory for the eight
  ground textures; needs an encoder in the asset pipeline. Not done.
- **WebGPURenderer** ignores `onBeforeCompile` and `ShaderChunk` edits: moving this project
  is a rewrite of every shader patch in TSL, not a switch.

## Publishing targets

- **claude.ai artifact** (what the owner plays while working):
  https://claude.ai/artifact/SiWtMoF7RhGQQYa3fYfs9R. It only serves certain file types:
  no `.glb` (rider characters ship as `.glb.wasm`), which is why geometry is JSON.
- **GitHub Pages**: `.github/workflows/pages.yml` builds and deploys on every push to
  `main`. Site: https://thescootai.github.io/Onewheel/ (Pages source must be "GitHub
  Actions"). With the source set to "Deploy from a branch" Pages serves the unbuilt
  repository: `/src/main.js` 404s and the page never leaves the loading screen. The inline
  script in `index.html` catches that and shows "Could not load the game" with the fix. Any
  other script that fails (a dropped connection, a page caught mid-deploy: the owner hit this
  on an iPhone right after a deploy that had succeeded) gets "did not download" and a Try
  again button instead: the Pages-settings advice was wrong for that case.

## Gotchas learned the hard way

- **Stale builds.** Output file names are stable (`assets/app.js`), and GitHub Pages lets a
  browser reuse a file for ten minutes, so after a deploy the owner kept getting the old
  game. `vite.config.js` appends `?v=<hash of the bundle>` to the entry script, and the
  title screen shows `build <short commit>` (`__BUILD__`). Commit before building, quote
  that id when you hand over a link, and ask for it when the owner reports that a change
  "is not there". Other assets keep plain names: without the service worker a
  regenerated texture can be stale for up to ten minutes (the worker revalidates misses).
- **Load order is a feature.** Tree photos, ground textures and **the characters** (the
  player's and the friends') block the title screen: the owner said "the characters need to all
  be loaded before it starts. It is weird without them", so `main.js` awaits `riderDone` and
  `friendsDone` (no time limit; a character that fails is a warning and the mannequin) before the
  first frame, and while a changed pick is downloading on the title screen the Ride button reads
  "Loading riders" and is disabled (`track()`, `pendingRiders`). The scanned props and the
  voices still arrive while the menu is up (`propsDone`; with `?frames=N` boot also waits for
  them so screenshots show the whole scene). Low and Medium load
  `ground/lite/` (1024 px, 2.9 MB) instead of `ground/` (10.8 MB); `quality.ground`
  picks. Unused ez-tree photos (willow bark, AO maps) are aliased to `src/world/blank.jpg`
  in `vite.config.js`. Measured at 4 Mbps on a phone-sized Low session: menu after 17 s
  and 6.4 MB, down from 50 s and 21 MB. Re-encoding the tree photos as WebP was tried and
  saved nothing (they are already tight JPEGs). Re-measure with a throttled connection before adding
  anything to the blocking set.
- **The service worker keeps the files on the phone** (`public/sw.js`, registered by
  `src/offline.js`). GitHub Pages sends `max-age=600` and iOS Safari drops its HTTP cache
  freely, so every visit after a publish fetched all ~15 MB again. Both builds write
  `dist/sw-manifest.json` (`tools/sw-manifest.mjs`: path -> [first 10 hex of SHA-1, bytes];
  from `closeBundle` in `vite.config.js`, and again in `make-artifact.mjs` after the `.glb`
  renames). Rules it keeps: a listed file is served from Cache Storage keyed by path + hash
  (query strings ignored), so only changed files download; a miss is fetched with
  `cache: 'no-cache'` (a 304 when unchanged), because the HTTP cache keeps the last build's
  copy for ten minutes after a publish, and its bytes are hashed before they are stored (a
  lagging CDN gets one `reload` retry, then the file is served unstored); the manifest is fetched
  (no-store) on **every page load**, in parallel with the page, and swapped in before the page
  is answered (sw.js itself rarely changes, so install/activate are not where updates
  happen); pages are network-first (a 304 when unchanged) with the stored copy offline;
  `app.js?v=<hash>` that disagrees with the manifest goes to the network (the `?v=` is the
  same hash); nothing is precached, files are stored as the game fetches them, and on the
  first visit the page hands the worker its resource-timing list (`swSeen()` when downloads
  go idle) so files fetched before it took control are stored from the HTTP cache
  (`only-if-cached`: the back-fill never downloads). Any Cache Storage error falls back to
  the network.
  Unknown files, Range requests and other origins are untouched; no fetch has a time limit.
  Registration is `import.meta.env.PROD` only, never awaited, and silent when refused (the
  artifact host may not allow workers: then nothing changes). Measured with a static server
  (gzip on .js/.json like Pages) and the HTTP cache cleared between loads: first visit 55
  requests / 15.7 MB, reload 2 requests / 14 kB (page + manifest), after a one-file change
  that file as well (also when reloading inside the ten minutes without clearing the cache:
  the page got the new bytes), offline the game still reaches the menu. Every committed publish still re-downloads `app.js` (0.86 MB):
  the build id is baked into it. **Debugging**: `?nosw` unregisters the worker and deletes
  its cache (that page passes straight through it; the next load has no worker). To test it,
  serve `dist` under `/Onewheel/` and clear the HTTP cache with CDP
  `Network.clearBrowserCache` between loads, or the numbers prove the HTTP cache instead.
  Publishing the artifact must always send `sw-manifest.json` (and `sw.js` when it changed):
  a stale manifest there would keep serving the old files.
- **Never put a time limit on a download.** A first visit used to fetch about 22 MB (ground
  11 MB, props 4.5 MB, rider 2.5 MB, tree photos 3 MB). The boot sequence once gave up on
  tree textures after 30 s and the GitHub page died on a phone with "timed out loading
  tree textures" while the artifact, already cached, was fine. `texturesReady()` now
  waits as long as files are arriving and fails only when `downloads.idle` is true and
  something is missing. Test loading changes with a throttled connection (CDP
  `Network.emulateNetworkConditions`), not just on localhost.
- three r187: `PCFSoftShadowMap` is deprecated (use `PCFShadowMap`); use `THREE.Timer`, not `THREE.Clock`.
- ez-tree is imported from its source through a Vite alias (`vite.config.js`) so its
  textures stay separate files. It shares bark textures between trees and stores tiling
  in `texture.repeat`; `trees.js` bakes that into UVs instead.
- ez-tree leaf PNGs are premultiplied: un-premultiply (`UNPREMULTIPLY_GLSL`) or cut-out
  edges go dark.
- Node's `fetch` ignores the session proxy. Download with `curl`.
- Asset hosts are allow-listed per cloud environment (`dl.polyhaven.org`,
  `api.polyhaven.com`, `raw.githubusercontent.com` on the "Onewheel" environment). A 403
  on CONNECT means the host is not on the list.
- `playwright` is preinstalled globally and only resolves with `require`, hence
  `tools/shot.cjs` is CommonJS.
- Instanced meshes here set `frustumCulled = false` and manage their own `count`.
  Only what the camera can see is in the visible buffers. Shadows come from separate
  instances whose `count` is 0 in the colour pass and raised in `onBeforeShadow`: every
  near tree has a thinned shadow-only caster (`p.shadow` in `forest.js`; the LOD meshes do
  not cast), and ground-cover casters are ordered [in view | out of view but in shadow
  range]. Neither the forest nor the ground cover rebuilds every frame: buffers are built
  with a margin and rebuilt when the camera has turned (roll and field of view count), or
  moved, past it (`_viewMoved`). Whatever rebuilds for another reason must record the view
  it used. `tools/cullcheck.cjs` proves nothing on screen is missing.
- The Detail row on the title screen also holds the Time pick, FPS and Full screen (the Sound
  button is gone, 2026-11-29). Its preset
  handler must select `button[data-q]` only: bound to every button, it saved the preset
  "undefined" and reloaded the page whenever FPS was tapped.
- Terrain tile attributes free their CPU arrays after upload (`onUpload`); don't read
  them back.
- `prune()` does not remove disposed animations' samplers and keyframe accessors:
  `tools/build_riders.mjs` disposes them itself (Michelle carried 1.4 MB of dead animation data
  and Trooper 0.24 MB until it did; the two files went from 2.57 to 1.11 MB and 1.10 to 0.76 MB).
