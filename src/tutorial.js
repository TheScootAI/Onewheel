// Learn to ride: the tutorial (docs/features/tutorial.md). The owner: "Should we make a tutorial level to
// teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a
// bit funny about having a friend help you get on the board to get started?  Could take place in an empty
// area with just a few rocks to bonk?"; then "Use Michelle and Pixie.  For the Pushback we would just need
// them to go forward as fast as they can until the feel the vibration, pause the game and explain it to
// them, then have them continue until they bail?  Could teach them to look behind and taunt as well."
//
// This file is the lesson and nothing else: where it is ridden (TUT, tutorialField), who comes along
// (tutorialFriends), what each control is called on the device in use (controlNames), and the beats, a
// state machine fed once a frame with what the ride did (Tutorial.step). No three.js, no DOM
// (tests/tutorial.test.mjs). main.js draws the prompt strip and the cards, resets the board where this
// says, and opens a card when this asks (Tutorial.take()).
//
// Where (the owner: "The tutorial was suppose to take place in a big empty area with just a few rocks to learn to
// bonk.  No trail.  A whole new area just for the tutorial"): a field of its own, far off to the side of the trail
// (TUT.FIELD: land.js setTutorialField, laid at boot by main.js for ?tutorial=1 only). A level floor 440 m across with
// the land rising round it as a basin, no trees, short grass, and the lesson's two rocks and its log. The lesson runs along a
// straight line across it, in -z at x = FIELD.x (the owner: "I would start them facing away from the sun as it is a bit
// hard to see": the sun is toward +z, env.js sunDir, azimuth 25 to 28 degrees): positions are metres along that line
// from TUT.T0 (world z), counted toward -z.

import { label } from './padnav.js';

/** The tutorial's field and its line, in metres along the line from T0 (world z, counted toward -z) at x = FIELD.x. */
export const TUT = {
  T0: 5925, // world z where the line's metres start (the field's middle is 175 m on)
  YAW: Math.PI, // the way the line runs: -z, away from the sun (yaw 0 faces +z, into it)
  START: 4, // the ride starts here, stood beside the board (beats 1 to 3 begin here again after a fall)
  MARK: 44, // beat 2: ride on this far (MARK - START metres, any way you like)
  ROCKS: [80, 101], // beats 4a and 4b: one rock at each marker post (land.js makeObstacle's dome, the trail's own kind)
  LOG: 160, // beat 5, the speed wobble: a root mat right across the line (the trail's "log", land.js SECTION_BUILDS.root)
  BONK_FROM: 65, // beat 4a starts (again) here: 15 m before the first rock
  BONK2_FROM: 86, // beat 4b starts (again) here: 15 m before the second
  WOBBLE_FROM: 132, // beat 5 starts here, stood still: 28 m to the log, flat out 24 mph by it (under the buzz)
  PUSH_FROM: 178, // beat 7 starts here: past the rocks, 172 m of level floor ahead (a full-throttle run nosedives about 115 m on)
  PUSH_END: 350, // ... and a rider who gets this far without bailing has run out of field: back to PUSH_FROM
  MARKERS: [80, 101, 160], // a trail-marker post beside each rock and the log: a look only (groundcover.js fieldMarkers)
  MARKER_SIDE: 1.5, // m to the line's left (Michelle rides on its right), clear of the bonk path
  LINE: 4, // m either side of the line that count as on it (the rocks' beats start there, facing the rocks)
  WANDER: 15, // m past the floor's edge (FIELD.flat from its middle): "back to the lesson", where the beat began
  /** The field (land.js setTutorialField): its middle, the level floor's radius, where the land is its own again, the trees. */
  FIELD: { x: -1429, z: 5750, flat: 220, out: 380, trees: [240, 330] },
};
const ROCK_SIZE = 0.6; // (the biggest of the kind, h 0.18 m and 0.76 m across: land.js SECTION_BUILDS.rock; seen from further off)
const DIR_X = Math.round(Math.sin(TUT.YAW)); // the line's way in world x, z: (0, -1). It stays on a world axis (rounded:
const DIR_Z = Math.round(Math.cos(TUT.YAW)); // exact positions), so the trail parameter out there is still z (land.js setTutorialField)

/** Where the board stands `m` metres along the line: { x, z, yaw } (yaw TUT.YAW: facing along the line). */
export function tutorialAt(m, out = {}) {
  out.x = TUT.FIELD.x + DIR_X * m;
  out.z = TUT.T0 + DIR_Z * m;
  out.yaw = TUT.YAW;
  return out;
}
/**
 * Where (x, z) is in the lesson: { m (metres along the line), lat (m off it, + to its left: board +X facing along it),
 * r (m from the field's middle) }, and with `yaw` (a board's) head: the cos of its angle to the line (1: facing along it).
 */
export function tutorialPlace(x, z, out = {}, yaw = null) {
  const dx = x - TUT.FIELD.x;
  const dz = z - TUT.T0;
  out.m = dx * DIR_X + dz * DIR_Z;
  out.lat = dx * DIR_Z - dz * DIR_X; // (board +X is (cos, -sin) of its yaw)
  out.r = Math.hypot(x - TUT.FIELD.x, z - TUT.FIELD.z);
  if (yaw !== null) out.head = Math.cos(yaw - TUT.YAW);
  return out;
}
/** A point `m` along the line and `lat` to its left, in world { x, z }. */
const linePoint = (m, lat) => ({ x: TUT.FIELD.x + DIR_X * m + DIR_Z * lat, z: TUT.T0 + DIR_Z * m - DIR_X * lat });
/** The field to lay (land.js setTutorialField, which tutorialField() then reads back): TUT.FIELD and the rocks, on the line, and the playground. */
export function tutorialFieldDef() {
  return {
    ...TUT.FIELD,
    rocks: [...TUT.ROCKS.map((m, i) => ({ id: 'tut-rock' + (i + 1), ...linePoint(m, 0), size: ROCK_SIZE })), { id: 'tut-log', kind: 'root', ...linePoint(TUT.LOG, 0), yaw: TUT.YAW }],
    markers: TUT.MARKERS.map((m) => linePoint(m, TUT.MARKER_SIDE)),
    play: playgroundDef(),
  };
}

// --- The playground (the owner: "In the tutorial, after they finish everything have some pole to go around, put the signs
// with the instructions around for them to refresh, have some rocks to bonk, have some of the skills stuff around.  a small
// loop trail...  Just a little safe playground."). A loop of dirt on the field's floor, to the lesson line's left (world -x),
// clear of the line and its pushback run: a stadium of two straights joined by half circles, ridden anticlockwise seen from
// above (the rider's right is always the outside). On the -z straight (the sun behind) the skills timber: a seesaw, a balance
// beam (skinny) and a log ride, laid on the dead-level floor; on the +z straight slalom poles (the lesson's marker posts,
// no collider) and a rock; another rock on the far bend; the lesson's signs round the outside (and PUSHBACK and WOBBLE,
// drawn only here). Positions are metres round the loop (t) from the start of the -z straight. No water, no drop, no trees:
// the floor is level everywhere (land.js lays it; the loop is paint only, the ground under it does not change).
export const PLAY = {
  x: TUT.FIELD.x - 75, // the loop's middle: 75 m to the line's left (its nearest edge 49 m from the line)
  z: 5800,
  half: 35, // m: half the length of each straight
  R: 20, // m: the bends' radius (at the middle of the dirt)
  HALF_W: 1.1, // m: half the dirt's width
  START: 66, // t: where the playground starts (stood still, facing round it): past the timber, a straight and a bend to warm up on before the poles (the owner: "start pixie after the skill items so she can warm up more")
  SKILLS: [['seesaw', 10], ['skinny', 28], ['log', 50]], // [kind, t where its timber starts] on the -z straight
  POLES: [142, 158, 174], // t: slalom poles on the dirt's centre line (the +z straight), 16 m apart (the owner: "remove every other pole so they are spaced more")
  ROCKS: [190, 234], // t: one rock each, apart (the owner, of the lesson: "don't do the two quick rocks in a row")
  ROCK_MARK: 1.5, // m inside the loop: a marker post beside each rock (as the lesson's)
  SIGN_OUT: 6.5, // m outside the dirt's centre line: the signs' posts (Michelle rides 3 m outside the player)
  SIGNS: [['tut-lean', -2], ['skills', 20], ['tut-jump', 44], ['tut-push', 86], ['tut-look', 116], ['tut-steer', 134], ['tut-bonk', 180], ['tut-wobble', 212], ['tut-taunt', 244]],
  // The middle (the owner: "yes I want to add some things to bonk and ride over in the middle as well"): a spine of things
  // down the dirt pad's middle (x = the loop's middle, along z, either way), cut into from either bend or a straight, and
  // two more off it. Each [dx, dz] from the loop's middle; a root mat ([dx, dz, yaw]: lying across `yaw`'s way); timber
  // [kind, dx, dz where it starts], running +z. All 11 m and more inside the loop's centre line: a lap never meets them.
  MID_ROCKS: [[0, -28], [0, -14], [0, 22], [-9, -6], [9, 10]],
  MID_ROOTS: [[0, -21, 0], [0, 29, 0], [9, -20, 0]],
  MID_SKILLS: [['seesaw', 0, -8], ['beam', 0, 5]],
  SPOTS: [2, 66, 100, 134, 182, 224], // t: where a fall puts the board back (the nearest one at or behind where it happened): clear of timber, poles and rocks
};
PLAY.LENGTH = 4 * PLAY.half + 2 * Math.PI * PLAY.R;
/** The loop's centre line at `t` metres round it: { x, z, yaw (the way round it) }. */
export function playgroundAt(t, out = {}) {
  const { x: cx, z: cz, half: h, R } = PLAY;
  const L = PLAY.LENGTH;
  t = ((t % L) + L) % L;
  const arc = Math.PI * R;
  if (t < 2 * h) Object.assign(out, { x: cx + R, z: cz + h - t, yaw: Math.PI });
  else if (t < 2 * h + arc) {
    const p = (t - 2 * h) / R;
    Object.assign(out, { x: cx + R * Math.cos(p), z: cz - h - R * Math.sin(p), yaw: Math.atan2(-Math.sin(p), -Math.cos(p)) });
  } else if (t < 4 * h + arc) Object.assign(out, { x: cx - R, z: cz - h + (t - 2 * h - arc), yaw: 0 });
  else {
    const p = (t - 4 * h - arc) / R;
    Object.assign(out, { x: cx - R * Math.cos(p), z: cz + h + R * Math.sin(p), yaw: p });
  }
  return out;
}
/** Where (x, z) is on the loop: { t (metres round it, of the nearest point), d (m off its centre line, + outside) }. */
export function playgroundPlace(x, z, out = {}) {
  const { x: cx, z: cz, half: h, R } = PLAY;
  const qz = Math.max(cz - h, Math.min(cz + h, z)); // (the nearest point of the segment between the bends' middles)
  const ex = x - cx;
  const ez = z - qz;
  out.d = Math.hypot(ex, ez) - R;
  const arc = Math.PI * R;
  if (z > cz - h && z < cz + h) out.t = ex >= 0 ? cz + h - z : 2 * h + arc + (z - (cz - h));
  else if (z <= cz - h) out.t = 2 * h + Math.atan2(qz - z, ex) * R; // (angle from +x toward -z: 0 to pi)
  else out.t = 4 * h + arc + Math.atan2(ez, -ex) * R;
  out.t = ((out.t % PLAY.LENGTH) + PLAY.LENGTH) % PLAY.LENGTH;
  return out;
}
/** A point `t` round the loop and `d` off its centre line (+ outside: the rider's right), in world { x, z }. */
function playPoint(t, d) {
  const p = playgroundAt(t);
  return { x: p.x - Math.cos(p.yaw) * d, z: p.z + Math.sin(p.yaw) * d, yaw: p.yaw }; // (board -X, the right: (-cos, sin))
}
/** Where a fall at (x, z) puts the board back: the spot (PLAY.SPOTS) at or just behind the nearest point of the loop. */
export function playgroundSpot(x, z, out = {}) {
  const t = playgroundPlace(x, z).t;
  let best = PLAY.SPOTS[PLAY.SPOTS.length - 1];
  for (const s of PLAY.SPOTS) if (s <= t + 1) best = s;
  return playgroundAt(best, out);
}
/** The playground as land.js setTutorialField lays it (tutorialFieldDef().play). */
export function playgroundDef() {
  const along = (t) => playgroundAt(t);
  const skills = PLAY.SKILLS.map(([kind, t]) => {
    const p = along(t);
    return { id: 'play-' + kind, kind, x0: p.x, z0: p.z, ux: Math.sin(p.yaw), uz: Math.cos(p.yaw) };
  });
  const rocks = PLAY.ROCKS.map((t, i) => ({ id: 'play-rock' + (i + 1), ...playPoint(t, 0), size: ROCK_SIZE }));
  // the middle's (PLAY.MID_*): rocks and root mats laid as the loop's are (land.js setTutorialField: obstacleAt, trailObstacles), timber as its
  for (const [i, [dx, dz]] of PLAY.MID_ROCKS.entries()) rocks.push({ id: 'play-mid-rock' + (i + 1), x: PLAY.x + dx, z: PLAY.z + dz, size: ROCK_SIZE, mid: true });
  for (const [i, [dx, dz, yaw]] of PLAY.MID_ROOTS.entries()) rocks.push({ id: 'play-mid-root' + (i + 1), kind: 'root', x: PLAY.x + dx, z: PLAY.z + dz, yaw, mid: true });
  for (const [kind, dx, dz] of PLAY.MID_SKILLS) skills.push({ id: 'play-mid-' + kind, kind, x0: PLAY.x + dx, z0: PLAY.z + dz, ux: 0, uz: 1, mid: true });
  const poles = [...PLAY.POLES.map((t) => playPoint(t, 0)), ...PLAY.ROCKS.map((t) => playPoint(t, -PLAY.ROCK_MARK))].map(({ x, z }) => ({ x, z, toward: Math.sign(PLAY.x - x) || 1 }));
  const signs = PLAY.SIGNS.map(([kind, t]) => {
    const p = playPoint(t, PLAY.SIGN_OUT);
    return { kind, x: p.x, z: p.z, s: p.z, yaw: p.yaw + Math.PI, play: true }; // (its face looks back down the loop, at whoever comes)
  });
  return { ...PLAY, rocks, skills, poles, signs };
}

/**
 * Who is on the lesson (the owner: "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there
 * to hold pixies hand to get her started."): the player rides Pixie, whatever the Rider step says (main.js, never
 * saved), and Michelle is the one friend who comes along.
 */
export const TUTORIAL_RIDER = 'pixie';
export function tutorialFriends() {
  return ['michelle'];
}
/**
 * The finish card's Ride the trail (the owner: "When they say ride the trail you should still be Pixie and michelle and then
 * add rootbeer as a friend.  and that first ride should be in the daytime not sunset."): that one ride's picks, carried over
 * the reload (main.js leaveTutorial, timeofday.js autoRide) and never saved: the next page has the saved picks again.
 */
export const TUTORIAL_RIDE = { rider: TUTORIAL_RIDER, friends: ['michelle', 'rootbeer'], time: 'day' };
/**
 * The finish card's two rides (the owner: "At the end of the Tutorial Have Michelle tell Pixie she is ready to hit the trails
 * but to take it SLOW to start.  And then maybe ask it she wants Redwood or Skyline mode before heading to the trail"):
 * TUTORIAL_RIDE in the control mode picked there, 'redwood' or 'skyline' (anything else: Redwood, a new game's default).
 * The mode is the player's own choice, so main.js also saves it as their control mode (tf-controls); the rest is that one ride.
 */
export const RIDE_MODES = ['redwood', 'skyline'];
export function tutorialRide(controls) {
  return { ...TUTORIAL_RIDE, controls: RIDE_MODES.includes(controls) ? controls : 'redwood' };
}

/**
 * Step 1, getting on (the owner: "She should be to the right of the board and holding both her hands to get her
 * started."): where Michelle stands and where the four hands meet, in the player's base frame (rider.js: +Z the nose,
 * +X the heel side, the LEFT of the board seen from behind; a regular rider's chest faces -X, the right). Michelle's
 * board is on the right (-X), turned round (yaw + PI) so that she, regular too, faces the player across the gap. The
 * hands meet half way, at chest height less a little: the player's left hand (toward the nose) in Michelle's right.
 */
export const HELP = {
  x: -0.62, // m: Michelle's board, to the right of the player's ...
  z: -0.06, // ... and level with it
  hx: -0.31, // m: the hands meet here across ...
  hy: 1.1, // ... this high over the ground under the board ...
  hz: 0.17, // ... this far to either side of the middle (+: toward the nose)
  MOVED: 0.3, // m the player's board may roll from where it stood before the hands let go
  LET_GO: 0.3, // s the hands take to let go (and to take hold)
  TURN: 0.9, // s Michelle takes to turn her board round once they have let go
};
/** World x, z of a point (x, z) in the base frame of a board at (p.x, p.z) facing p.yaw (board +X is (cos, -sin) in world x, z). */
const toWorld = (p, x, z, out) => {
  const sn = Math.sin(p.yaw);
  const cs = Math.cos(p.yaw);
  out.x = p.x + cs * x + sn * z;
  out.z = p.z - sn * x + cs * z;
  return out;
};
/** Michelle's board while she holds on: { x, z, yaw } from the player's board { x, z, yaw }. */
export function helperSpot(p, out = {}) {
  toWorld(p, HELP.x, HELP.z, out);
  out.yaw = p.yaw + Math.PI;
  return out;
}
/**
 * Where the hands meet, from the player's board { x, y, z, yaw }: { L, R } for the player's own left and right hands
 * ({ x, y, z } each, world). Michelle's right hand goes to L and her left to R (they face each other).
 */
export function holdPoints(p, out = { L: {}, R: {} }) {
  toWorld(p, HELP.hx, HELP.hz, out.L).y = p.y + HELP.hy;
  toWorld(p, HELP.hx, -HELP.hz, out.R).y = p.y + HELP.hy;
  return out;
}

/**
 * What each control the lesson asks for is called on the device in use: 'pad' (this family's button names,
 * padnav.js label), 'keys' or 'touch'. The same controls as the Controls screen (padnav.js controlsHelp;
 * tests/tutorial.test.mjs holds the two together).
 */
export function controlNames(device = 'keys', fam = 'xbox') {
  const L = (b) => label(fam, b);
  if (device === 'pad')
    return { go: 'left stick up', brake: 'left stick down', steer: 'the right stick', jump: `${L('a')} (or ${L('rt')})`, stop: L('x'), look: L('rb'), taunt: L('lb'), pause: L('start') };
  if (device === 'touch')
    return { go: 'left thumb up', brake: 'left thumb down', steer: 'right thumb left and right', jump: 'the Jump button', stop: 'the Stop button', look: 'the Look button', taunt: 'the Taunt button', pause: 'the pause button' };
  return { go: 'W (or ↑)', brake: 'S (or ↓)', steer: 'A and D (or ← →)', jump: 'Space', stop: 'X', look: 'B', taunt: 'G', pause: 'P' };
}

/** The beats in order; `group` is the step number the strip shows (1 to STEPS). */
export const BEATS = ['on', 'go', 'brake', 'quick', 'back', 'bonk1', 'bonk2', 'wobble', 'look', 'taunt', 'friendly', 'push', 'bail', 'debrief', 'play', 'finish'];
const GROUP = { on: 1, go: 2, brake: 3, quick: 3, back: 3, bonk1: 4, bonk2: 4, wobble: 5, look: 6, taunt: 6, friendly: 6, push: 7, bail: 7, debrief: 7, play: 7, finish: 7 };
export const GROUP_TITLES = ['', 'Getting on', 'Go and steer', 'Stopping', 'Jump and bonk', 'Speed wobble', 'Look and taunt', 'Pushback'];
export const STEPS = GROUP_TITLES.length - 1;
/** Where a fall (or a miss) puts the board back, in metres along the line; a beat not listed: abreast of where it began. */
// ('play': the playground's start, PLAY.START; a fall there goes back to the nearest spot round the loop instead: onRespawn 'spot')
const FROM = { on: TUT.START, go: TUT.START, brake: TUT.START, quick: TUT.START, back: TUT.START, bonk1: TUT.BONK_FROM, bonk2: TUT.BONK2_FROM, wobble: TUT.WOBBLE_FROM, push: TUT.PUSH_FROM, bail: TUT.PUSH_FROM, play: 'play' };

export const STEER_SEEN = 0.25; // s of steering held each way (|steer| over 0.3) that beat 2 asks for
export const LOOK_HOLD = 1; // s of looking behind that beat 5 asks for
const V_ON = 0.6; // m/s: rolling, on the board (stepoff.js V_GO)
const V_STOPPED = 0.3; // m/s: stopped (stepoff.js V_STOP)
const ROCK_LATE = 8; // m past a rock (or the log) with no bonk (no wobble): a miss

/**
 * The lesson's state machine. Fed once a frame while riding (step), it moves on only when the player did
 * the thing; a fall or a miss asks main.js to put the board back where the beat began (take() -> { reset: m });
 * the pushback explanation, the debrief and the finish ask for a card (take() -> { card: id }).
 */
export class Tutorial {
  constructor() {
    this.restart();
  }

  /** From the very start (a fresh tutorial, or Do it again). */
  restart() {
    this.beat = 'on';
    this.wants = [];
    this.explained = false; // the pushback card has been shown (once a run: the first buzz in the pushback step)
    this.down = false; // the player is down (a fall seen, its reset not yet done)
    this.cause = '';
    this.note = ''; // a short line over the prompt: 'missed', 'room', 'field', 'again', 'slow', 'bonked', 'wobbled'
    this._enter('on', { m: TUT.START });
  }

  _enter(beat, f) {
    this.beat = beat;
    this.from = FROM[beat] ?? Math.min(TUT.PUSH_FROM, Math.max(TUT.START, f.m ?? TUT.START)); // (on the line, abreast of where the board was)
    this.stops0 = f.stops ?? 0;
    this.bonks0 = f.bonks ?? 0;
    this.left = 0; // s steered left / right (beat 2)
    this.right = 0;
    this.looked = 0; // s looked behind (beat 5)
    this.sawRace = false;
    this.dist0 = f.dist ?? 0; // (beat 2: metres ridden since it began)
    this.wobbled = this.saved = false; // (beat 5: a speed wobble began, and was saved)
    // the rocks' beats begin on the line, facing the rocks, short of them: anywhere else, the board is put there
    const lined = Math.abs(f.lat ?? 0) < TUT.LINE && (f.head ?? 1) > 0.7;
    if (beat === 'bonk1' && (f.m > TUT.ROCKS[0] - 10 || !lined)) this.wants.push({ reset: TUT.BONK_FROM });
    else if (beat === 'bonk2' && (f.m > TUT.ROCKS[1] - 6 || !lined)) this.wants.push({ reset: TUT.BONK2_FROM });
    else if (beat === 'wobble') this.wants.push({ reset: TUT.WOBBLE_FROM }, { card: 'wobble' }); // (stood still, a run-up to the log; the card once there)
    else if (beat === 'push') this.wants.push({ reset: TUT.PUSH_FROM }); // (the run always starts at PUSH_FROM, stood still)
    else if (beat === 'play') this.wants.push({ reset: 'play' }); // (the playground: stood at its start, behind the fade)
    else if (beat === 'debrief' || beat === 'finish') this.wants.push({ card: beat });
  }

  _next(f) {
    this.note = '';
    this._enter(BEATS[BEATS.indexOf(this.beat) + 1], f);
  }

  /**
   * What main.js should do now: { reset: m } (put the board back m metres in, stood off; 'play': the playground's start,
   * PLAY.START; 'spot': the playground spot nearest where the board is, playgroundSpot), { card: id }, or null.
   */
  take() {
    return this.wants.shift() || null;
  }

  /** Metres ridden since this beat began (beat 2 asks for MARK - START of them, any way). */
  ridden(f) {
    return Math.max(0, (f.dist ?? 0) - this.dist0);
  }

  /** Is this beat one of the cards (nothing to ride)? */
  get carded() {
    return this.beat === 'debrief' || this.beat === 'finish';
  }

  /**
   * One frame of the ride. `f`: { m, lat, r (tutorialPlace: metres along the line, off it, from the field's middle),
   * head (cos of the board's yaw: 1 facing along the line), dist (metres ridden: sim.distance), v (m/s, signed), steer
   * (-1..1, the player's), crashed, cause (sim.crashCause), off (stepoff.js state 'off'), stops (stepoff.js
   * quick stops started), bonks (bonks so far: main.js counts sim.onPop's bonk quality over 0.3), look
   * (looking behind now), mode (friends.js 'friendly' | 'race'), haptic (sim.haptic 0..1), wob (the speed wobble:
   * 0 none, 1 swinging, 2 saved and dying away: physics.js swA, swSaved) }.
   */
  step(dt, f) {
    if (this.carded) return this;
    if (f.crashed) {
      if (!this.down) {
        this.down = true;
        this.cause = f.cause || '';
      }
      return this; // (main.js resets the board once the fall is over: onRespawn)
    }
    if (this.down) return this;
    if ((f.dist ?? 0) < this.dist0) this.dist0 = f.dist ?? 0; // (put back since: resetTo counts the metres ridden from 0 again)
    // ridden off the floor (the field has no trail to keep to): back where the beat began
    if ((f.r ?? 0) > TUT.FIELD.flat + TUT.WANDER) {
      this.note = this.beat === 'play' ? '' : 'field'; // (the playground: no lesson to go back to)
      this.bonks0 = f.bonks ?? this.bonks0;
      this.wants.push({ reset: this.from });
      return this;
    }
    const speed = Math.abs(f.v || 0);
    switch (this.beat) {
      case 'on':
        if (!f.off && speed > V_ON) this._next(f);
        break;
      case 'go':
        if ((f.steer || 0) < -0.3) this.left += dt; // (steer > 0 is a carve right: input.js, physics.js)
        if ((f.steer || 0) > 0.3) this.right += dt;
        if (this.ridden(f) >= TUT.MARK - TUT.START && this.left >= STEER_SEEN && this.right >= STEER_SEEN) this._next(f);
        break;
      case 'brake':
        if (speed < V_STOPPED) this._next(f);
        break;
      case 'quick':
        if (f.stops > this.stops0 && f.off) this._next(f);
        break;
      case 'back':
        if (!f.off && speed > V_ON) this._next(f);
        break;
      case 'bonk1':
      case 'bonk2': {
        const a = TUT.ROCKS[this.beat === 'bonk1' ? 0 : 1]; // (one rock at each marker post: the second the first again)
        const near = f.m > a - 6 && f.m < a + ROCK_LATE;
        if (f.bonks > this.bonks0 && near) this._next(f);
        else if (f.m > a + ROCK_LATE || Math.abs(f.lat ?? 0) > 3 * TUT.LINE) {
          this.note = 'missed';
          this.bonks0 = f.bonks;
          this.wants.push({ reset: this.from });
        } else if (f.bonks > this.bonks0) this.bonks0 = f.bonks; // (a bonk somewhere else does not count)
        break;
      }
      case 'wobble': {
        // over the log fast, no bonk: a speed wobble (physics.js); saved (eased off, or jump held) and died away, done.
        // Passed it with none (too slow, or bonked it clean): again. A fall to it: again (onRespawn).
        if (f.wob === 1) this.wobbled = true;
        if (this.wobbled && f.wob === 2) this.saved = true;
        if (this.saved && !f.wob) this._next(f);
        else if (!this.wobbled && (f.m > TUT.LOG + ROCK_LATE || Math.abs(f.lat ?? 0) > 3 * TUT.LINE)) {
          this.note = f.bonks > this.bonks0 ? 'bonked' : 'slow';
          this.bonks0 = f.bonks;
          this.wants.push({ reset: this.from });
        }
        break;
      }
      case 'look':
        if (f.look) this.looked += dt;
        if (this.looked >= LOOK_HOLD) this._next(f);
        break;
      case 'taunt':
        if (f.mode === 'race') this._next(f);
        break;
      case 'friendly':
        if (f.mode === 'friendly') this._next(f);
        break;
      case 'push':
      case 'bail':
        // the first buzz of the run: stop the game and explain (once); a rider who runs out of field goes again
        if (this.beat === 'push' && f.haptic > 0 && !this.explained) {
          this.explained = true;
          this._next(f); // -> 'bail'
          this.wants.push({ card: 'pushback' });
        } else if (f.m > TUT.PUSH_END) {
          this.note = 'room';
          this.wants.push({ reset: TUT.PUSH_FROM });
        }
        break;
    }
    return this;
  }

  /**
   * The fall is over and main.js is about to put the board back: returns where (metres along the line). A nosedive in
   * the pushback step is what the lesson was waiting for: the debrief card follows.
   */
  onRespawn() {
    if (this.beat === 'play') {
      // (the playground: no lesson to start again, just back on the loop near where it happened)
      this.down = false;
      this.cause = '';
      return 'spot';
    }
    const bailed = this.beat === 'bail' && this.cause === 'nosedive';
    const wobbled = this.beat === 'wobble' && this.cause === 'wobble';
    this.down = false;
    this.cause = '';
    if (bailed) {
      this._enter('debrief', { m: TUT.PUSH_FROM });
      return TUT.PUSH_FROM;
    }
    this.note = wobbled ? 'wobbled' : 'again';
    this.wobbled = this.saved = false;
    return this.from;
  }

  /** A card's button was pressed: 'pushback' (Got it: ride on), 'debrief' (Got it: the playground). */
  closeCard(id) {
    if (id === 'debrief' && this.beat === 'debrief') this._enter('play', {});
  }

  /** The finish card's Keep riding (or B / Esc on it): back to the playground where the board stands, no reset. */
  keepPlaying() {
    this.note = '';
    this.beat = 'play';
    this.from = FROM.play;
  }

  /**
   * Skip this beat (the strip's Skip, the pause card's Skip). The pushback step skips to the playground; in the playground
   * the strip's button (and the pause card's) is Ready for the trail: the finish card.
   */
  skip(f = {}) {
    this.down = false;
    this.note = '';
    if (this.beat === 'push' || this.beat === 'bail' || this.beat === 'debrief') return this._enter('play', f);
    if (this.beat === 'finish') return;
    this._enter(BEATS[BEATS.indexOf(this.beat) + 1], f);
  }

  /** The beat's step number (1 to STEPS). */
  get group() {
    return GROUP[this.beat];
  }

  /**
   * The strip's words: { step: 'Step 4 of 7 · Jump and bonk', who, line (what is said), text (what to do) }.
   * `names` is controlNames(); `who` [the friend who teaches, the player's own rider] as shown (Michelle teaches; Pixie,
   * the player, says only her own line); `f` the frame's ride (dist, for beat 2's distance; metric: speeds in km/h).
   */
  prompt(names, who = ['Michelle', 'Pixie'], f = {}) {
    const [a, b] = who;
    const left = Math.max(0, Math.ceil(TUT.MARK - TUT.START - this.ridden(f)));
    const spd = (mph) => (f.metric ? `${Math.round(mph * 1.609344)} km/h` : `${mph} mph`); // (a bonk needs speed: under about 7 mph it is only a knock)
    const say = {
      on: [a, 'Hold my hands, I’ve got you. Nobody falls on day one. Well… almost nobody.', `Push ${names.go} to step on and roll.`],
      go: [a, 'Lean forward to go, lean back to slow. Look where you want to go, not at your feet.', `${names.go} to go, ${names.steer} to steer: try both ways. ${left > 0 ? `${left} m to go.` : 'Now steer both ways.'}${this.left >= STEER_SEEN ? ' Left ✓' : ''}${this.right >= STEER_SEEN ? ' Right ✓' : ''}`],
      brake: [a, 'Brakes? There are no brakes. You lean back.', `${names.brake} to slow down, and come to a stop.`],
      quick: [a, 'Now the cool way to stop.', `Get rolling, then press ${names.stop}: the quick stop. Tail down, foot off.`],
      back: [a, 'Smooth. Back on.', `Push ${names.go} to step back on and ride on.`],
      bonk1: [a, 'See that rock? Don’t go around it. Go over it.', `At about ${spd(10)}, hold ${names.jump} to crouch and let go just as the wheel meets the rock: a bonk.`],
      bonk2: [a, 'Nice! Again, at the next pole.', `Bonk the rock by the next pole: about ${spd(10)}, hold ${names.jump}, let go at the rock.`],
      wobble: [a, 'Logs are sneaky. Hit one fast and the board gets the wobbles.', `Lean all the way forward and hit the log (${spd(20)} or more), no jump. When it wobbles, ease off or hold ${names.jump}.`],
      look: [a, 'There’s always somebody behind you on a trail.', `Hold ${names.look} to look behind you.`],
      taunt: [a, 'Go on, say something. I can take it.', `Press ${names.taunt} to taunt ${a}: she races you.`],
      friendly: [a, 'Oh, it’s ON now!', `Press ${names.taunt} again to call it off and ride friendly.`],
      push: [a, 'Last one. The board has a speed limit, and it tells you.', `Lean all the way forward with ${names.go} and go as fast as you can. Feel for the buzz.`],
      bail: [b, 'For science!', 'Keep it pinned, all the way, until you bail.'],
      debrief: [a, 'And that is why we wear helmets.', ''],
      play: [a, 'Now play! Lap it as long as you like.', 'Play around in the skill park to get the hang of the controls.'], // (the owner: "make the bold text just be: ...")
      finish: [a, 'You’re a natural. Mostly. Now: Redwood or Skyline?', ''],
    }[this.beat];
    const pre = { missed: 'Missed it. A bit faster, and let go right at the rock! ', room: 'Out of field. Again, and keep it pinned! ', field: 'Back to the lesson. ', again: '', slow: `No wobble: faster, over ${spd(20)}! `, bonked: 'That was a bonk: this time no jump! ', wobbled: 'It threw you. Ease off as soon as it wobbles! ' }[this.note] || '';
    const text = say[2].charAt(0).toUpperCase() + say[2].slice(1);
    const step = this.beat === 'play' || this.beat === 'finish' ? 'Playground · ride free' : `Step ${this.group} of ${STEPS} · ${GROUP_TITLES[this.group]}`;
    return { step, who: say[0], line: say[1], text: pre + text };
  }
}

/**
 * A card's words and buttons: { title (HTML: an <em> or two, nothing from outside), body: [paragraph], buttons:
 * [{ id, label, primary, ride (a second button to ride with, not dimmed) }] }, the primary first. `id`: 'wobble' (the speed wobble step begins), 'pushback' (the
 * first buzz), 'debrief' (after the bail), 'finish', 'pause' (Start / P / the pause button in the tutorial). `metric`: speeds in km/h. `play`: the pause card in the playground (its Skip is Ready for the trail).
 */
export function tutorialCard(id, { friends = ['Michelle', 'Pixie'], metric = false, play = false } = {}) {
  const spd = (mph) => (metric ? `${Math.round(mph * 1.609344)} km/h` : `${mph} mph`);
  const [a, b] = friends; // (the friend who teaches, and the player's own rider)
  if (id === 'wobble')
    // (the owner: "Add another part of the tutorial to explain how hitting a rock, log etc at speed will cause a wobble and how to stop it.")
    return {
      title: 'Speed <em>wobble</em>',
      body: [`Hit a rock, root or log over ${spd(20)} without a bonk and the board wobbles. Keep leaning on it and it throws you.`, 'To save it: ease off, or hold Jump to crouch.'],
      buttons: [{ id: 'ok', label: 'Got it', primary: true }],
    };
  if (id === 'pushback')
    // (the owner: "On the explaination of nosedive, make the nosedive word in all caps.  Maybe less text in the explaination as that is a bit much.")
    return {
      title: 'Feel <em>that?</em>',
      body: [`That buzz (from ${spd(28)}) is pushback: the motor is near its limit. Ease off.`, `Push on and the nose drops: a NOSEDIVE. Today, for science, ${a} says keep it pinned.`],
      buttons: [{ id: 'ok', label: 'Got it', primary: true }],
    };
  if (id === 'debrief')
    return {
      title: 'That was a <em>NOSEDIVE</em>',
      body: [`That is what pushback is for: ease off when you feel it.`, `${a}: “And that is why we wear helmets.”`],
      buttons: [{ id: 'ok', label: 'Got it', primary: true }],
    };
  if (id === 'finish')
    // (the owner: "At the end of the Tutorial Have Michelle tell Pixie she is ready to hit the trails but to take it SLOW to
    // start.  And then maybe ask it she wants Redwood or Skyline mode before heading to the trail"): either button rides
    // the trail at once in that mode (main.js leaveTutorial, tutorialRide)
    return {
      title: 'Ready for the <em>trail</em>',
      body: [`${a}: “You’re ready to hit the trails, ${b}. Just take it SLOW to start.”`, `${a}: “Redwood or Skyline? Redwood tops out at ${spd(25)}, so no NOSEDIVE to worry about. Skyline is full speed.”`],
      buttons: [
        { id: 'redwood', label: 'Redwood (Easy)', primary: true },
        { id: 'skyline', label: 'Skyline (Advanced)', ride: true },
        { id: 'keep', label: 'Keep riding' }, // (back to the playground: B / Esc too, main.js)
        { id: 'again', label: 'Do it again' },
        { id: 'menu', label: 'Back to the menu' },
      ],
    };
  return {
    title: 'Learn to <em>ride</em>',
    body: ['Paused.'],
    buttons: [
      { id: 'resume', label: 'Resume', primary: true },
      play ? { id: 'skip', label: 'Ready for the trail' } : { id: 'skip', label: 'Skip this step' }, // (in the playground: the finish card)
      { id: 'exit', label: 'Exit tutorial' },
    ],
  };
}

/**
 * The lesson's spoken lines (recorded: tools/voices.mjs appends them to each speaker's script, docs/voices.md). The owner:
 * "you can also start recording the lines". Key: a beat (said once as it begins, while riding), 'card:<id>' (said as that
 * card opens: the game is stopped then, the line is not), or 'note:<note>' (the "again" line after a miss or a fall, once a
 * beat). Value: [who (0: the friend who teaches, Michelle; 1: the player's own rider, Pixie), event (its voices.json key),
 * what is said]. A strip line is said word for word; a card's is a short spoken version of it (no speeds: the units vary).
 * A key with no recording for its speaker says nothing. New lines go at the END (each speaker's take order).
 */
export const TUTORIAL_VOICE = {
  on: [0, 'tutOn', "Hold my hands, I've got you. Nobody falls on day one. Well... almost nobody."],
  go: [0, 'tutGo', 'Lean forward to go, lean back to slow. Look where you want to go, not at your feet.'],
  brake: [0, 'tutBrake', 'Brakes? There are no brakes. You lean back.'],
  quick: [0, 'tutQuick', 'Now the cool way to stop.'],
  back: [0, 'tutBack', 'Smooth. Back on.'],
  bonk1: [0, 'tutBonk1', "See that rock? Don't go around it. Go over it."],
  bonk2: [0, 'tutBonk2', 'Nice! Again, at the next pole.'],
  'card:wobble': [0, 'tutWobble', 'Logs are sneaky. Hit one fast without a bonk and the board gets the wobbles. Ease off, or crouch, and it settles.'],
  look: [0, 'tutLook', "There's always somebody behind you on a trail."],
  taunt: [0, 'tutTaunt', 'Go on, say something. I can take it.'],
  friendly: [0, 'tutFriendly', "Oh, it's ON now!"],
  push: [0, 'tutPush', 'Last one. The board has a speed limit, and it tells you.'],
  'card:pushback': [0, 'tutPushback', "Feel that buzz? That's pushback. Push past it and the nose drops. NOSEDIVE! But today, for science, keep it pinned."],
  'card:debrief': [0, 'tutDebrief', "That was a NOSEDIVE! That's what pushback is for. And that is why we wear helmets."],
  'note:missed': [0, 'tutMissed', 'Missed it. A bit faster, and let go right at the rock!'],
  'note:slow': [0, 'tutSlow', 'No wobble. Faster this time!'],
  'note:bonked': [0, 'tutBonked', 'That was a bonk. This time, no jump!'],
  'note:wobbled': [0, 'tutWobbled', 'It threw you! Ease off as soon as it wobbles.'],
  'note:again': [0, 'tutAgain', "You're okay! Let's go again."],
  bail: [1, 'tutBail', 'For science!'],
  'card:finish': [0, 'tutFinish', "You're ready to hit the trails, Pixie. Just take it SLOW to start. So... Redwood or Skyline? Redwood keeps your speed down, so no NOSEDIVE to worry about. Skyline is full speed."],
  play: [0, 'tutPlay', 'Now play! Lap it as long as you like.'], // (the playground; the owner: "Go ahead and record that line that is there for Michelle as well")
};
/** The spoken line for `key` (TUTORIAL_VOICE) by the riders [the friend who teaches, the player's rider] as ids: { character, event, text } or null. */
export function tutorialVoice(key, ids) {
  const v = TUTORIAL_VOICE[key];
  return v && ids[v[0]] ? { character: ids[v[0]], event: v[1], text: v[2] } : null;
}
