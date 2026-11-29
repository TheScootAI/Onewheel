# Trail Float

Ride a onewheel in third person along endless singletrack through a procedurally
grown forest. Built with [three.js](https://threejs.org) and Vite; no game engine,
no physics library.

Play it: https://thescootai.github.io/Onewheel/ (once GitHub Pages is enabled, see below).

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # headless tests: ride feel, steering, jumps, steep drops, long steeps, ragdoll, friends, voices, world, mountains, the Sidewinder, landmarks, berms and pump tracks, warning signs, skills features, time of day (about 30 seconds)
npm run build    # static site in dist/
```

Node 22 or newer.

### GitHub Pages

`.github/workflows/pages.yml` builds and publishes the game on every push to `main`.
Enable it once under Settings → Pages → Build and deployment → Source: **GitHub Actions**.

The title screen shows the build id (short commit) so you can tell which version a page is
running. A first visit on a phone (Low detail) downloads about 6.5 MB before the title screen appears
and about 15 MB in all with two friends along; High and Ultra use the full-size ground
textures (about 23 MB in all). The loading screen counts the files as they arrive, the rider character and the
undergrowth props arrive after the menu is up. A service worker (`public/sw.js`) keeps every
file it has seen on the device, so a later visit downloads only the page and a small list of
file hashes (about 14 kB), a visit after a publish only the files that changed, and the game
also opens offline once it has been played. Add `?nosw` to the address to switch it off.

If the site shows "Could not load the game", Pages is set to "Deploy from a branch" and is
serving the source files instead of a build. Switch the source to **GitHub Actions**, then
re-run "Deploy to GitHub Pages" in the Actions tab.

### Sound on a phone

Sound starts when you tap **Ride** and plays even with an iPhone's ring/silent switch set
to silent. If you hear nothing, turn the volume up with the side buttons. There is no sound on / off
control in the game.

### Full screen on a phone

On an iPhone, Safari's bars cannot be hidden by a web page. Tap **Share**, then **Add to
Home Screen**, and open Trail Float from the new icon: it runs full screen in landscape
with no browser bars (the title screen reminds you). On Android, iPad and desktop the
title screen has a **Full screen** button instead.

### Places

About 3.6 km in (and every 6 km after) the trail comes to a **great lake**: eight hectares of
water lying across the route, with an island. The trail swings out along the shore and rides
round the lake's end in one long wide arc, the water on the inside the whole way: past a dock
with a rowboat tied to it, reeds and lily pads, ducks and geese that paddle off as you pass, a
sand beach with a boat pulled up, a sailboat going round the island, somebody fishing, and a
log cabin with a fire ring and a canoe rack. Ride into the water and you swim. (The trail
never doubles back, so it goes round the end of the lake, about a third of a circle, not all
the way round it.)

Every half a kilometre or so the trail arrives somewhere: an open meadow to ride out
into, a stream to cross on a plank bridge, a lake it skirts along the shore, a river
past a log cabin in its clearing, a river under a long wooden bridge. Ride into the water
and you go for a swim.

### Mountains

The first big place is a mountain, about 800 m in. The trail climbs it in switchbacks (two
hairpins on the way up), levels out along the crest and ends at a lookout with a bench, a
log rail, a signpost and a cairn. The trees thin out as you climb, the haze lifts a little
and ranges of far hills show beyond the forest. Then the trail goes down the other side
the same way. Take the hairpins slowly: they are tight.

### Landmarks

Things people built show along the way. A red-and-white **TV tower** stands on the crest of
every mountain, 150 m of guyed lattice mast with dishes and slow red warning lights: you first
see it over the treetops from the meadow before the mountain, half a kilometre off, and the
climb takes you past its fenced compound. A red **barn** with a silo sits out in each meadow.
Between the places there is a **power line** striding across the trail on lattice pylons through
a cut in the forest, a timber **fire lookout** with stairs up to its cab, three slowly turning
**wind turbines** on an open hillside, and an old **water tower** on stilts (the first of those
is 290 m from the start). They are solid: ride into a fence, a wall or a pylon's leg and you
are off.

### Sidewinder (a real downhill)

The Sierra Sidewinder Trail near South Lake Tahoe, rebuilt from its GPS track: 1.4 km of trail
falling the real 91 m (298 ft) through eleven bermed switchbacks, level at the top, with the
real benches and its 20% chutes, among tall pines and granite boulders. The elevation against
distance is the real trail's, 100 m by 100 m; the turns are not copied one for one (the game's
trail always makes headway, so it cannot double back the way the real one does), but there are
as many and they come as often. Every switchback has a berm to ride up on and a hairpin sign
before it; a brown SIERRA SIDEWINDER sign stands at the trailhead.

There are two ways to ride it. Pick **Ride: Sidewinder (Downhill)** on the title screen and you
start at its trailhead, and the endless trail carries on from the bottom (`?course=sidewinder`
does the same). Or stay on the **Endless trail** and you come to it about 5.2 km in, just after
the first great lake, in place of the second mountain. The land does not climb back up
afterwards: everything beyond lies that much lower.

### Berms and pump tracks

Many of the trail's real corners have a berm: a banked wall of packed dirt on the outside of
the bend, up to 0.97 m high. Ride up it. The wall carries part of the turn, so you hold a
line and a speed there that the flat tread cannot (the board and the rider bank with it), and
if you drift wide it catches you instead of the bushes. Signed sharp bends keep their signs.

After each mountain (the first about 1.9 km in) the trail runs through a pump track: a brown
PUMP TRACK sign, then 180 to 200 m of rollers, a table-top and an S of berm turns. Rollers are
for pumping: your rider drives the board down the back of each one, so a light lean comes out
far faster than on the flat and you can ride the whole section without leaning at all. Lean
back and it stops. Flat out the crests give a little air.

Beside the run-in, a short spur leads to the circuit: a closed oval, 86 m round, of two
straights of rollers and two tall berm turns. Ride in and lap it as long as you like.
Standing neutral, pumping alone settles you at about 11 mph (an 18 second lap); a little lean
takes you up the walls of the turns at 16 or 17 mph. Too much and you go over the top. Your
friends wait on the trail by the spur until you come back out.

### Warning signs

A brown park-style trail sign on a post (white border, white arrow in a white frame) stands
about 30 m before every sharp corner, its arrow pointing the way the bend goes. A curved arrow is a bend too tight to hold at full speed; a U-turn arrow
over a strip of three chevrons is a hairpin: slow right down. Every hairpin on a mountain has
one, and so do the few tightest bends of the ordinary trail. The post is solid.

Four signs in the same style by the start line teach the controls as you roll past them: LEAN
(up to go, down to brake), STEER, JUMP, and then BONK a few metres before the first rock on the
trail: press jump just as the wheel meets a rock or root to pop over it.

### Skills features

Every kilometre or so, beside the trail and never on it, stands a bit of bike-park timber: a
**seesaw** (ride up the low end and it tips under you as you cross the middle), a **skinny**
(a balance beam half a metre up, 0.44 m wide), a **ladder drop** (a ramp up to a deck that just
ends: 0.7 m of air), a **log ride** and a **wooden wave** (two humps of boardwalk you can pump).
A brown SKILLS sign stands 15 m before each one, on its side of the trail, and an orange-topped
peg marks each way on. They are an optional line: stay on the tread and you never meet one;
steer off toward it, line up, and roll on. Fall off the side and you just drop to the ground.
Ride into the side of one at speed and it is what riding into a beam is. The first is a seesaw
in the first meadow, about 420 m in, on the left.

### Steep drops

Every kilometre or so of ordinary trail (never on a mountain or beside water) the tread climbs
gently, runs level for a few metres and then falls away down a steep chute: about 2 m in 6 m,
30 degrees at its steepest, easing out into a hollow at the bottom. A brown STEEP DROP sign
stands about 26 m before the lip, and a stake stands either side of the lip itself. Roll in slowly and the wheel stays on the ground all the way
down. Carry speed and the lip throws you into the air: it lands, hard, even flat out, but hop
off the lip at speed and you will most likely eat it. The first is about 350 m in.

### Long steeps

Rarer, and much longer: a chute of 22 to 30 m at 20 to 32 % (12 to 18 degrees), falling
3 to 7 m, with two or three ruts worn down it. A brown LONG STEEP sign stands about 35 m before
the lip (LONG STEEP, RUTS, ROLL IN SLOW), with a stake either side of the lip. Roll in at walking
pace and hold it; let go and the board gathers a little speed (from 3 m/s it reaches about 4.5 at
the bottom, from 9 it slows to about 7.3). Lean hard down the face and the board runs into
pushback, and on some of them the nose drops. The ruts are real: a wheel in one is held along it and pulled back in
if it wanders, and only a firm steer (half a stick or more) climbs out of it. A long run-out
lets you scrub the speed off.

They are rarer than the short steep drops, about one every 5 km of trail, and some are the
milder kind (22 m at about 22 %). The first is about 3.4 km of trail in (`?z=2640` starts you 60 m
before its lip), the next at about 8, 11.8, 17 and 19.6 km.

Leaves, boughs, bushes, ferns and grass bend out of the way as you ride through them and
spring back behind you.

### Control modes

Pick **Controls** on the title screen. **Skyline (Advanced)** is the full set: lean for speed
(left stick, W/S), steer, jump. **Redwood (Easy)** holds 13 mph for you and all you do is
steer and jump; the speed controls go away. Your choice is remembered.

### Time of day

Pick **Time** on the title screen (in the Detail row): **Day**, or **Sunset**, golden hour with
a low orange sun ahead of you, long shadows, a pink and violet sky and the far hills turning
purple. The choice is remembered (the page reloads to change the light); `?time=sunset` forces it.

### Workshop

**Workshop**, beside Ride on the title screen (or from the pause screen), opens a garage with
your board up on the workbench, resting on its tail bumper the way a Onewheel sits when nobody
is on it. Drag to look round it. Pick the colour of the **rail guards** (Rider keeps your
character's own colour, and follows a change of rider) and of the **bumpers** (black by
default); the board changes as you tap, and the ride uses it. Reset puts both back. Only your
own board changes: friends keep theirs. The choice is remembered. Back (or Esc) returns.

### Stance

Most riders stand regular (left foot forward). **Trooper and Ranger ride goofy** (right foot
forward, chest facing the other way), as the player's rider and as friends.
### Wildlife

The forest is lived in. Every couple of hundred metres or so there is somebody about:

- **Deer** in the meadows and at the edge of the trees, alone or two or three together, the
  odd buck with antlers among the does. They graze, look up, and when you come close they
  bolt, white tails up, and settle again further off.
- **A bear**, rarely (one every few kilometres), well back from the trail or up on a
  hillside: ambling, nosing at the ground. If it notices you it stands up on its hind legs
  for a look, huffs, and ambles away. It never comes toward you.
- **Squirrels** working the edge of the tread, sitting up, scampering; ride up and they
  run for the nearest tree and spiral up the trunk, and scold you from there.
- **Rabbits** by the tread, which sometimes dash across in front of you (always with time
  to spare), **foxes** trotting along beside the trail, **wild turkeys** in twos, threes and
  fours, and a **hawk** circling over the meadows and the mountains, with a cry now and then.

They keep clear of the water, the cabins and the lookouts, and there are none before the
tutorial signs are behind you. You cannot hit one: they are never in your line when you
arrive and they are not solid. Lower detail presets have fewer of them. Nothing is
downloaded for them: the models, the movement and their few soft sounds are all made in code.

### Other people on the trail

You are not the only one out here. Every half minute to a minute or so of riding (never in the
first 400 m) you meet somebody, coming toward you or going your way:

- **Hikers**, alone or in twos and threes, packs and hats, sometimes a walking pole. They step
  off the tread as you come, wave and say hello ("Morning!", "Nice ride!").
- **Mountain bikers**, alone or in pairs, coming at you or catching you up when you are slow
  ("On your left!", a ring of the bell). They slow for the hairpins.
- **Kids on bikes**, a little bunch of three to five in bright helmets with one lagging, ringing
  their bells ("Wheee!", "Cool board!").
- **Other onewheelers** sending it flat out, whooping as they fly past, both ways ("Yeehaw!",
  "Send it!").
- **Park rangers** standing by the trail, sometimes with their green truck, who shout that you
  are not supposed to be riding here and point at you as you go by. They do not chase.
- And now and then **a hiker who has had enough of wheels on her trail**: visor, fanny pack,
  arms crossed, and a complaint for you ("This is a hiking trail!", "Do you have a permit for that?").

Oncoming people keep to their right, which is your left, and anyone overtaking passes you on the
left; people you catch up keep to the right. Nobody comes within a metre and a quarter of you or
your friends, and nobody is solid. What they say shows as a subtitle, and every line is recorded
(ElevenLabs takes in `public/assets/voices/`): the ranger's and the Karen's shouts, and everyone
else's greetings and hoots in a voice for their kind (hikers a woman or a man, a mountain biker, kids
a girl or a boy, other onewheelers whooping). Onlookers also say what real people say to onewheel
riders: "Are you from the future?", "That looks so fun!", "How are you controlling that?", "Is that
electric?", "I want one!". Until a recording has loaded, a little synthesised call stands in.

### Friends

Pick up to two riders to come along (the **With** row on the title screen; none selected is
a solo ride). It is not a race. They like to ride a little ahead of you, but if you pass them
they follow for a while and then drift back in front. They ride at a pace of their own: if you slow down they carry on, and when they notice they
have got ahead they ease off for you to catch up, or pull over beside the trail to wait for you
(and tease you for being a slow poke). Every half minute or so one of them
eases off by itself, a few metres, so you can get in front for a bit. They stop and wait when you
stop, and ride back to you when you wipe out. Now and then one of them comes off too: wait
for them, or carry on and they will get up, chase you hard and take the front again.

At a steep drop the friends in front pull up at the lip, one behind the other at the edges of
the trail, and stand there looking down it. Ride between them and drop in, and they follow
you down. Stop with them and everybody stands there; after six to ten seconds one of them
rolls in, then the other, and they wait for you at the bottom. They have something to say
about it ("Whoa. That's sketchy." "After you, partner." "Okay okay. Dropping in!"), and a cheer
if you send it first. They do the same at the top of a long steep, and roll it at walking pace.

They talk, too, in Onewheel lingo: a "Yard sale!" or "Snail bail!" when you come off, "Send it!"
after big air, "Nice bonk!" on a clean bonk, a warning when you are deep in pushback, and a
"Hey, wait up!" if you leave one behind. Everybody yelps when they crash, and you get a "hup!"
or a "woohoo!" of your own even riding solo. It stays sparse so the trail is still what you
hear; what was said shows as a subtitle under the top of the screen.
Rootbeer has a catch phrase: "I am Rootbeer... Rootbeer Float. Get it?" Ride as him and he says it
a few seconds after you get going, then again every six to ten minutes; bring him along as a friend
and he says it when he first catches up with you (or about half a minute in), then every five to
eight minutes. Nobody else says it.

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Lean forward: accelerate |
| `S` / `↓` | Lean back: brake, then ride switch |
| `A` `D` / `←` `→` | Carve left / right |
| `Shift` | Gentle lean |
| Mouse drag / wheel | Look around / zoom |
| `C` | Cycle camera distance |
| `Space` | Jump. Press it as the wheel meets a rock or root to bonk off it for real air; press it at the lip of a kicker or drop for more |
| `R` | Reset onto the trail |
| `P` / `Esc` / `U` / `F` | Pause and menu (a phone has a pause button, top right; a gamepad Start) / mph↔km/h / frame-rate readout (also the **FPS** button on the title screen, for phones; it always starts off) |
| Touch | Two on-screen sticks. Left thumb: up/down speed. Right thumb: left/right steer. A Jump button sits on the right edge |
| Gamepad | Left stick: up/down speed. Right stick: left/right steer. Triggers also accelerate / brake. A or RB jumps. Sticks never move the camera |

The title screen also picks the **rider** (Michelle by default, Rootbeer, Trooper, Gent, Bolt,
Ranger, Pixie, HowLau, or the built-in mannequin), the **friends** who ride with you, and the **detail** preset (Low, Medium, High, Ultra; High unless you pick another). The title screen waits until every character on the ride has loaded, so nobody starts as a mannequin. Low turns off
anti-aliasing, bloom, light shafts and ground parallax. If the device cannot hold the
chosen preset the game sheds load by itself, effects first and sharpness last, and
remembers what worked.

The board is tuned to a Onewheel GT-S: a short beep as pushback begins at 22 mph, then from
25 mph the haptic buzz, a pulsing motor buzz that gets quicker and stronger as you lean on, and
a nosedive past 30 mph on the flat (32 going downhill, 28 uphill). Full lean gets you to 25 mph in
a few seconds and on to 30 only with a long stretch of it. Ease off when it buzzes. Under the
speed, the battery and the distance in the top left corner is your top speed this ride and
your best ever on this device (TOP / BEST); a new best gets a note on screen. You hear it, and feel it on
an Android phone or through a gamepad's rumble (iPhone Safari lets no web page vibrate).

## How it works

**World** (`src/world`)

- `land.js` is the single source of truth: pure functions for the trail centreline,
  the height field and the vegetation fields. Physics, meshing and object placement
  all sample it, so the world is deterministic and endless. The trail's own elevation
  is the hills low-passed along its length, so it is graded like a built path, with
  rollers and kickers added in places. A mountain is part of the same functions: a
  ridge across the route, terraced so the zigzag trail climbs it at a steady grade, with
  distances along it measured in metres of trail (`trailAhead`, `trailLength`) because
  a switchback leg is much longer than the z it covers.
- `terrain.js` meshes the ground as a quadtree of tiles (0.5 m cells under the rider,
  8 m cells at the horizon). Its material blends four photoscanned layers (pine-needle
  floor, leaf litter, mossy grass, packed-dirt tread) by biome and distance to the
  trail, using their height maps so stones stand proud of the litter, with per-layer
  normals and roughness and parallax depth near the camera.
- `trees.js` grows each species variant once with
  [ez-tree](https://github.com/dgreenheck/ez-tree) and gives it wind, backlit leaf
  translucency and baked crown occlusion. `forest.js` scatters them by biome and draws
  them at three levels of detail: full mesh, simplified mesh, and a billboard baked
  from the mesh at start-up, with dithered cross-fades between each. Shadow casters are
  picked by where their shadow falls (up-sun of the camera, far up-sun at sunset), so
  shadows never pop in where you can see them.
- `groundcover.js` scatters photoscanned ferns, grass clumps, mossy rocks, stumps,
  dead trunks, dry branches and roots, plus light grass and wildflower cards that carry
  the meadows out to the draw distance. Rocks, stumps and logs are solid.
- `env.js` owns the sun, sky, fog and shadow rig, and patches three.js shader chunks so
  every material fades from real shadows to a procedural canopy dapple at distance. The
  sky draws three far ranges of hills, and the haze thins as you climb a mountain.
- `structures.js` builds what people made at the places from instanced boxes and logs:
  bridges, log cabins and a mountain's lookout (bench, rail fence, signpost, cairn).
- `landmarks.js` draws the landmarks (TV tower, barn, power line, fire lookout, wind turbines,
  water tower) from stretched boxes and cylinders baked into a few meshes each, with a fog of
  their own so a TV tower shows over the trees from half a kilometre and more. `land.js` decides where
  they stand and what is solid (`trailLandmarks`, `landmarkCollide`).
- `ruts.js` draws a long steep's ruts: a fine strip sampled from the riding surface, laid over
  the tread in the ground's own material (`terrainVariant`), the grooves darkened.
- `skillplan.js` decides where the skills features stand (seesaw, skinny, drop, log ride, wooden
  wave), their shape and what a wheel rides on (`trailSkills`, `skillSurface`: laid over
  `surfaceHeight` like a bridge deck, the ground itself untouched); `skills.js` draws them from
  the same timber as the bridges and tips each seesaw's plank under the board.
- `signs.js` draws the warning signs before sharp bends, the STEEP DROP sign before each steep
  drop (`trailSteepSigns`), the LONG STEEP sign before each long steep (`trailLongSigns`) and the four tutorial signs by the
  start line. `land.js` decides where they stand and which way they point (`trailSigns`,
  `tutorialSigns`); the faces are painted on a canvas.

**Rider** (`src/rider`)

- `physics.js` models the board as an inverted pendulum on one driven wheel. Lean sets
  the traction the motor must supply; the motor is torque- and power-limited; pushback
  warns near the limit and leaning through it causes a nosedive. Side lean gives a
  coordinated turn limited by grip. The board leaves the ground when the trail falls
  away faster than gravity, and hard landings or trunks throw the rider.
- `rider.js` solves the rider's joints every frame from the sim state: two-bone IK for
  the legs from the foot pads, a spine that angulates into carves, arms that balance.
- `skin.js` drives a rigged, textured character from those joints (any humanoid with
  Mixamo-style bone names), measuring the character's proportions so its feet stay on
  the pads.
- `buddy.js` is a friend's riding brain: a second `BoardSim` on the same trail whose
  throttle and steering follow simple rules (lead, wait, go back to a fallen rider, fall
  off now and then, chase and retake the front). `friends.js` gives each one a board, a
  body and a character.

**Workshop** (`src/workshop.js`, `src/boardstyle.js`)

- Its own three.js scene on the game's renderer, drawn only while it is open: a bench,
  pegboard, tools and a shop lamp built in code (nothing to download) around the player's
  board at rest. `boardstyle.js` is the data: palette, defaults, the saved JSON and the
  colours the board is given.
- `ragdoll.js` takes over in a wipe-out: every joint becomes a Verlet particle held by
  bone, bracing and joint-limit constraints, colliding with terrain, trunks and rocks.
- `board.js` and `dust.js` build the board and the tyre dust; `dims.js` holds the
  board dimensions shared with the physics; `merge.js` collapses rigid parts into few
  draw calls.

Sign conventions (which way yaw, lean and steering go) are defined once, at the top of
`physics.js`.

**Everything else**: `main.js` (boot, game state, the frame loop), `camera.js` (chase
camera that avoids trunks and terrain), `input.js`, `hud.js`, `audio.js` (all sound is
synthesised: motor, wind, birdsong, and the tyre's grit on the dirt made grain by grain;
the one recording is the voices: the riders' and the ranger's and Karen's shouts), `chatter.js` (who says what, and when: friends'
comments and everyone's noises, kept sparse; lines are Suno and ElevenLabs takes cut into one sprite per
character by `tools/voices.mjs`; the animals' few sounds are synthesised there too), `post.js` (light shafts, bloom, grade), `quality.js` (presets), `util.js`
(maths, seeded noise, the world-cell cache).

**Wildlife** (`src/world/fauna.js`, `critters.js`, `wildlife.js`). `fauna.js` is pure logic
with no three.js: which animals live in each 40 m of trail (a seeded choice by what the land
is like there) and a small state machine for each (idle, alert, flee, settle; a squirrel's
tree, a rabbit's dash across, a bear's look round). `critters.js` builds each species as one
vertex-coloured mesh of lofted tubes with a few bones, and poses it: walk, bound, graze,
rear up, climb, soar. `wildlife.js` draws one instanced mesh per species, the bones of each
animal in view written to a small texture that the vertex shader reads.

**Trail traffic** (`src/world/passersby.js`, `folk.js`, `traffic.js`). `passersby.js` is pure
logic: a seeded director that starts sparse encounters out of sight, people standing by the
trail placed by position, and for everyone a point on the trail with a lane, a speed that slows
for bends and hills, and a sideways solver that keeps them clear of the riders. `folk.js` builds
a hiker, a bike (a kid's is the same, smaller), another onewheeler and a ranger's truck from
lofted tubes; `traffic.js` draws them as four instanced meshes, each person with colours of
their own. Shouts go through `chatter.js` like the friends' lines.

Shaders share one copy of the atmosphere (fog, sun scatter, canopy dapple in `env.js`)
and of the foliage code (wind sway, leaf lighting, LOD fade in `trees.js`), so tree
meshes and their distant billboards stay in step.

## Working on it

- `npm test` runs the headless suite in `tests/`. The physics, the world functions and
  the ragdoll import neither three.js nor the DOM, so they run in plain Node. The ride
  numbers in `tests/physics.test.mjs` are the agreed tune: change them together with
  the constants.
- `node tools/shot.cjs <url> <out.png>` takes a headless screenshot. Add `?frames=3` to
  the URL so the render loop stops, and drive the game through `window.__tf`
  (`run(seconds, opts)`, `view(from, to)`).
- `node tools/popmeter.cjs q=high time=sunset z=660` measures pop-in: it rides the autopilot
  and draws each frame once with the streamed sets as they were and again after each update,
  so whatever changes in between is pop (see "Pop-in" in `CLAUDE.md`).
- URL parameters: `?play` skips the menu, `?z=1600` starts further along, `?auto` rides on
  autopilot, `?q=low|medium|high|ultra` forces a preset, `?rider=<name>` forces a rider,
  `?friends=trooper,gent` picks who rides along (`?friends=` for nobody),
  `?nopost` bypasses post-processing, `?nosw` unregisters the service worker and deletes
  its cache (built pages only; the dev server never registers it).

### Assets

Everything under `public/assets/` is generated; edit the script's table and re-run it.

| Script | Output |
| --- | --- |
| `python3 -I tools/pack_ground.py <downloads> public/assets/ground` | Ground layers: albedo + height, normal + roughness |
| `node tools/pack_structures.mjs <downloads> public/assets/structures` | Timber texture for bridges and cabins |
| `node tools/build_props.mjs <models> public/assets/props` | Scanned props simplified to a triangle budget, as quantised JSON + textures |
| `node tools/build_riders.mjs <glbs> public/assets/rider` | Rider characters with animations stripped and textures capped |
| `npm run build:artifact` | A build for hosts that wrap the page and serve only some file types |

### Working with Claude Code

`CLAUDE.md` is the developer guide (conventions, verification rules, gotchas).
`.claude/skills/` has step-by-step skills: `playtest`, `publish`, `add-scanned-asset`
and `tune-ride`. `.claude/settings.json` registers two hooks: one installs dependencies
when a cloud session starts, the other syntax-checks each edited file and runs the tests
after edits to code they cover.

## Credits

The ground materials and the undergrowth (ferns, grass clumps, mossy rocks, stumps, dead
trunk, branches, roots) are photoscans from [Poly Haven](https://polyhaven.com) (CC0),
prepared by `tools/pack_ground.py` and `tools/build_props.mjs`. The timber of the bridges
and cabins is Poly Haven's `weathered_brown_planks` (CC0), packed by
`tools/pack_structures.mjs`.

The rider characters are the sample characters from the
[three.js repository](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf)
(`Soldier.glb`, `Michelle.glb`, `readyplayer.me.glb`, `Xbot.glb`), prepared by `tools/build_riders.mjs`.
Check their original licences (Mixamo, Ready Player Me) before redistributing them: the three.js
examples credit `Xbot.glb` (Mixamo's X Bot) as "model from mixamo.com", like Soldier and Michelle.
**Rootbeer** is the Ready Player Me character re-dressed by `tools/rider_rootbeer.mjs` in the
owner's riding kit, from a photo: brimmed helmet, sunglasses, black hoodie, olive trousers
with knee pads, wrist guards and blue shoes.
Three more are made the same way (`tools/rider_<name>.mjs`, shared helpers in `tools/rider_kit.mjs`):
**Bolt** is Mixamo's X Bot cut to two fifths of its triangles, a white shell, glowing blue joints and a
visor; **Ranger** is the Ready Player Me character in a campaign hat, a red buffalo-check flannel
shirt, khaki trousers and boots, with a day pack and bedroll; **Pixie** is Michelle with a spiky violet
pixie cut in place of her puffs (swept fringe, lilac tips), a white top, hot pink trousers, mint glasses
and headphones, and white knee pads.
**HowLau** (`tools/rider_howlau.mjs`) is the Ready Player Me character in a friend's riding kit, from a
photo: a blue skate helmet, a grey quarter-zip with a red roundel, navy cargo shorts with a race plate
"59", knee and elbow pads, a watch, black socks and navy shoes.

The animals are made in code (`src/world/critters.js`): no model or sound of them is
downloaded or borrowed. So are the hikers, bikers, rangers and other riders on the trail
(`src/world/folk.js`) and their voices (synthesised in `src/audio.js`), except the ranger's and
the Karen's shouts, which are recorded.

Tree generation and the bark and leaf photographs come
from [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT). Its
bark textures are from TextureCan and Poly Haven; see
`node_modules/@dgreenheck/ez-tree/src/lib/assets/bark/README.md`.

In Redwood (Easy) mode, buttons on the left edge pick 10, 15 or 20 mph while riding (keys 1, 2, 3) and a STOP button.
