// Learn to ride: the tutorial (docs/features/tutorial.md). The owner: "Should we make a tutorial level to
// teach people about the Onewheel and the controls and pushback and how to bonk?  Could even have it be a
// bit funny about having a friend help you get on the board to get started?  Could take place in an empty
// area with just a few rocks to bonk?"; then "Use Michelle and Pixie.  For the Pushback we would just need
// them to go forward as fast as they can until the feel the vibration, pause the game and explain it to
// them, then have them continue until they bail?  Could teach them to look behind and taunt as well."
//
// This file is the lesson and nothing else: where it is ridden (TUT, tutorialSection), who comes along
// (tutorialFriends), what each control is called on the device in use (controlNames), and the beats, a
// state machine fed once a frame with what the ride did (Tutorial.step). No three.js, no DOM
// (tests/tutorial.test.mjs). main.js draws the prompt strip and the cards, resets the board where this
// says, and opens a card when this asks (Tutorial.take()).
//
// Where: the first great lake's shore (z 3525, land.js greatLake: 331 m of dead-level tread with no
// bend, sign, drop, obstacle or berm on it, the lake on one side). The base world is not changed: the
// three rocks to bonk are an editor section (land.js setSection, the overlay the trail editor's rides
// use), laid at boot by main.js for ?tutorial=1 only. Positions are metres of trail from TUT.T0.

import { trailAhead } from './world/land.js';
import { SECTION_FORMAT, SECTION_VERSION } from './world/sections.js';
import { label } from './padnav.js';

/** The tutorial's stretch, in metres of trail from T0 (world z, the trail parameter, where the level shore begins). */
export const TUT = {
  T0: 3525, // z: the first great lake's (s0 3640) level shore starts here and runs 331 m of trail
  START: 4, // the ride starts here, stood beside the board (beats 1 to 3 begin here again after a fall)
  MARK: 44, // beat 2: ride on to here
  ROCKS: [80, 98, 104], // beat 4: one rock, then two (section rocks: land.js makeObstacle, the trail's own kind)
  BONK_FROM: 55, // beat 4a starts (again) here: 25 m before the first rock
  PAIR_FROM: 86, // beat 4b starts (again) here: between the first rock and the pair
  PUSH_FROM: 118, // beat 6 starts here: past the rocks, 200 m of level shore ahead (a full-throttle run nosedives about 110 m on)
  PUSH_END: 318, // ... and a rider who gets this far without bailing has run out of shore: back to PUSH_FROM
  LEVEL_END: 331, // where the level shore ends (a gentle descent and bends follow)
};
/** World z of the point `m` metres of trail into the tutorial. */
export const tutorialS = (m) => trailAhead(TUT.T0, m);

/**
 * The section that lays the tutorial's rocks over the world (sections.js format, land.js setSection). Only
 * rocks: the shore cannot be sculpted (a curve there would move the lake's water: setSection drops it).
 */
export function tutorialSection() {
  const at = (m) => Math.round(tutorialS(m) * 100) / 100;
  return {
    format: SECTION_FORMAT,
    version: SECTION_VERSION,
    name: 'Learn to ride',
    author: 'Trail Float',
    zone: { a: TUT.T0 - 35, b: TUT.T0 + 265 },
    features: TUT.ROCKS.map((m, i) => ({ id: 'tut-rock' + (i + 1), kind: 'rock', s: at(m), offset: 0, size: 0.4 })),
  };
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
    return { go: 'left stick up', brake: 'left stick down', steer: 'the right stick', jump: `${L('a')} (or ${L('rt')})`, stop: L('x'), look: L('rb'), taunt: L('lb') };
  if (device === 'touch')
    return { go: 'left thumb up', brake: 'left thumb down', steer: 'right thumb left and right', jump: 'the Jump button', stop: 'the Stop button', look: 'the Look button', taunt: 'the Taunt button' };
  return { go: 'W (or ↑)', brake: 'S (or ↓)', steer: 'A and D (or ← →)', jump: 'Space', stop: 'X', look: 'B', taunt: 'G' };
}

/** The beats in order; `group` is the step number the strip shows (1 to 6). */
export const BEATS = ['on', 'go', 'brake', 'quick', 'back', 'bonk1', 'bonk2', 'look', 'taunt', 'friendly', 'push', 'bail', 'debrief', 'finish'];
const GROUP = { on: 1, go: 2, brake: 3, quick: 3, back: 3, bonk1: 4, bonk2: 4, look: 5, taunt: 5, friendly: 5, push: 6, bail: 6, debrief: 6, finish: 6 };
export const GROUP_TITLES = ['', 'Getting on', 'Go and steer', 'Stopping', 'Jump and bonk', 'Look and taunt', 'Pushback'];
/** Where a fall (or a miss) puts the board back, in metres of trail; a beat not listed: where it began. */
const FROM = { on: TUT.START, go: TUT.START, brake: TUT.START, quick: TUT.START, back: TUT.START, bonk1: TUT.BONK_FROM, bonk2: TUT.PAIR_FROM, push: TUT.PUSH_FROM, bail: TUT.PUSH_FROM };

export const STEER_SEEN = 0.25; // s of steering held each way (|steer| over 0.3) that beat 2 asks for
export const LOOK_HOLD = 1; // s of looking behind that beat 5 asks for
const V_ON = 0.6; // m/s: rolling, on the board (stepoff.js V_GO)
const V_STOPPED = 0.3; // m/s: stopped (stepoff.js V_STOP)
const ROCK_LATE = 8; // m past a rock (or the pair's second) with no bonk: a miss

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
    this.explained = false; // the pushback card has been shown (once a run: the first buzz in beat 6)
    this.down = false; // the player is down (a fall seen, its reset not yet done)
    this.cause = '';
    this.note = ''; // a short line over the prompt: 'missed', 'room', 'again'
    this._enter('on', { m: TUT.START });
  }

  _enter(beat, f) {
    this.beat = beat;
    this.from = FROM[beat] ?? f.m ?? TUT.START;
    this.stops0 = f.stops ?? 0;
    this.bonks0 = f.bonks ?? 0;
    this.left = 0; // s steered left / right (beat 2)
    this.right = 0;
    this.looked = 0; // s looked behind (beat 5)
    this.sawRace = false;
    if (beat === 'bonk1' && f.m > TUT.ROCKS[0] - 10) this.wants.push({ reset: TUT.BONK_FROM });
    else if (beat === 'push') this.wants.push({ reset: TUT.PUSH_FROM }); // (the run always starts at PUSH_FROM, stood still)
    else if (beat === 'debrief' || beat === 'finish') this.wants.push({ card: beat });
  }

  _next(f) {
    this.note = '';
    this._enter(BEATS[BEATS.indexOf(this.beat) + 1], f);
  }

  /** What main.js should do now: { reset: m } (put the board back m metres in, stood off), { card: id }, or null. */
  take() {
    return this.wants.shift() || null;
  }

  /** Is this beat one of the cards (nothing to ride)? */
  get carded() {
    return this.beat === 'debrief' || this.beat === 'finish';
  }

  /**
   * One frame of the ride. `f`: { m (metres of trail from T0 where the board is), v (m/s, signed), steer
   * (-1..1, the player's), crashed, cause (sim.crashCause), off (stepoff.js state 'off'), stops (stepoff.js
   * quick stops started), bonks (bonks so far: main.js counts sim.onPop's bonk quality over 0.3), look
   * (looking behind now), mode (friends.js 'friendly' | 'race'), haptic (sim.haptic 0..1) }.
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
    const speed = Math.abs(f.v || 0);
    switch (this.beat) {
      case 'on':
        if (!f.off && speed > V_ON) this._next(f);
        break;
      case 'go':
        if ((f.steer || 0) < -0.3) this.left += dt; // (steer > 0 is a carve right: input.js, physics.js)
        if ((f.steer || 0) > 0.3) this.right += dt;
        if (f.m >= TUT.MARK && this.left >= STEER_SEEN && this.right >= STEER_SEEN) this._next(f);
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
        const [a, b, need] = this.beat === 'bonk1' ? [TUT.ROCKS[0], TUT.ROCKS[0], 1] : [TUT.ROCKS[1], TUT.ROCKS[2], 2]; // (bonk2: both rocks)
        if (f.bonks >= this.bonks0 + need && f.m > a - 6 && f.m < b + ROCK_LATE) this._next(f);
        else if (f.m > b + ROCK_LATE) {
          this.note = 'missed';
          this.bonks0 = f.bonks;
          this.wants.push({ reset: this.from });
        } else if (f.bonks > this.bonks0 && !(f.m > a - 6 && f.m < b + ROCK_LATE)) this.bonks0 = f.bonks; // (a bonk somewhere else does not count)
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
        // the first buzz of the run: stop the game and explain (once); a rider who runs out of shore goes again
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
   * The fall is over and main.js is about to put the board back: returns where (metres of trail). A nosedive in
   * beat 6 is what the lesson was waiting for: the debrief card follows.
   */
  onRespawn() {
    const bailed = this.beat === 'bail' && this.cause === 'nosedive';
    this.down = false;
    this.cause = '';
    if (bailed) {
      this._enter('debrief', { m: TUT.PUSH_FROM });
      return TUT.PUSH_FROM;
    }
    this.note = 'again';
    return this.from;
  }

  /** A card's button was pressed: 'pushback' (Got it: ride on), 'debrief' (Got it: the finish card). */
  closeCard(id) {
    if (id === 'debrief' && this.beat === 'debrief') this._enter('finish', {});
  }

  /** Skip this beat (the strip's Skip, the pause card's Skip). Beat 6 skips to the finish. */
  skip(f = {}) {
    this.down = false;
    this.note = '';
    if (this.beat === 'push' || this.beat === 'bail' || this.beat === 'debrief') return this._enter('finish', f);
    if (this.beat === 'finish') return;
    this._enter(BEATS[BEATS.indexOf(this.beat) + 1], f);
  }

  /** The beat's step number (1 to 6). */
  get group() {
    return GROUP[this.beat];
  }

  /**
   * The strip's words: { step: 'Step 4 of 6 · Jump and bonk', who, line (what is said), text (what to do) }.
   * `names` is controlNames(); `who` [the friend who teaches, the player's own rider] as shown (Michelle teaches; Pixie,
   * the player, says only her own line); `f` the frame's ride (m, for beat 2's distance; metric: speeds in km/h).
   */
  prompt(names, who = ['Michelle', 'Pixie'], f = {}) {
    const [a, b] = who;
    const left = Math.max(0, Math.ceil(TUT.MARK - (f.m ?? 0)));
    const spd = (mph) => (f.metric ? `${Math.round(mph * 1.609344)} km/h` : `${mph} mph`); // (a bonk needs speed: under about 7 mph it is only a knock)
    const say = {
      on: [a, 'Hold my hands, I’ve got you. Nobody falls on day one. Well… almost nobody.', `Push ${names.go} to step on and roll.`],
      go: [a, 'Lean forward to go, lean back to slow. Look where you want to go, not at the lake.', `${names.go} to go, ${names.steer} to steer: try both ways. ${left > 0 ? `${left} m to go.` : 'Now steer both ways.'}${this.left >= STEER_SEEN ? ' Left ✓' : ''}${this.right >= STEER_SEEN ? ' Right ✓' : ''}`],
      brake: [a, 'Brakes? There are no brakes. You lean back.', `${names.brake} to slow down, and come to a stop.`],
      quick: [a, 'Now the cool way to stop.', `Get rolling, then press ${names.stop}: the quick stop. Tail down, foot off.`],
      back: [a, 'Smooth. Back on.', `Push ${names.go} to step back on and ride on.`],
      bonk1: [a, 'See that rock? Don’t go round it. Go over it.', `At about ${spd(10)}, hold ${names.jump} to crouch and let go just as the wheel meets the rock: a bonk.`],
      bonk2: [a, 'Show-off. Two more, back to back.', `Bonk the next two rocks: about ${spd(10)}, hold ${names.jump}, let go at the rock.`],
      look: [a, 'There’s always somebody behind you on a trail.', `Hold ${names.look} to look behind you.`],
      taunt: [a, 'Go on, say something. I can take it.', `Press ${names.taunt} to taunt ${a}: she races you.`],
      friendly: [a, 'Oh, it’s ON now!', `Press ${names.taunt} again to call it off and ride friendly.`],
      push: [a, 'Last one. The board has a speed limit, and it tells you.', `Lean all the way forward with ${names.go} and go as fast as you can. Feel for the buzz.`],
      bail: [b, 'For science!', 'Keep it pinned, all the way, until you bail.'],
      debrief: [a, 'And that is why we wear helmets.', ''],
      finish: [a, 'You’re a natural. Mostly.', ''],
    }[this.beat];
    const pre = { missed: 'Missed it. A bit faster, and let go right at the rock! ', room: 'Out of shore. Again, and keep it pinned! ', again: '' }[this.note] || '';
    const text = say[2].charAt(0).toUpperCase() + say[2].slice(1);
    return { step: `Step ${this.group} of 6 · ${GROUP_TITLES[this.group]}`, who: say[0], line: say[1], text: pre + text };
  }
}

/**
 * A card's words and buttons: { title (HTML: an <em> or two, nothing from outside), body: [paragraph], buttons:
 * [{ id, label, primary }] }, the primary first. `id`: 'pushback' (the first buzz), 'debrief' (after the
 * bail), 'finish', 'pause' (Start / P / the pause button in the tutorial). `metric`: speeds in km/h.
 */
export function tutorialCard(id, { friends = ['Michelle', 'Pixie'], metric = false } = {}) {
  const spd = (mph) => (metric ? `${Math.round(mph * 1.609344)} km/h` : `${mph} mph`);
  const [a] = friends; // (the friend who teaches; [1] is the player's own rider)
  if (id === 'pushback')
    return {
      title: 'Feel <em>that?</em>',
      body: [
        `That buzz is the board warning you. From ${spd(22)} it beeps once and lifts its nose a little to push you back: that is pushback. From ${spd(25)} it buzzes, harder and harder as you go faster.`,
        `It means the motor is running out. Past about ${spd(30)} on the flat (${spd(32)} downhill, ${spd(28)} uphill) it cannot hold the nose up: the nose drops into the dirt and you go over the front. That is a nosedive.`,
        `When you feel it, ease off. But today, for science: ${a} says keep it pinned and find out.`,
      ],
      buttons: [{ id: 'ok', label: 'Got it', primary: true }],
    };
  if (id === 'debrief')
    return {
      title: 'That was a <em>nosedive</em>',
      body: [`That is what pushback is for: ease off when you feel it.`, `${a}: “And that is why we wear helmets.”`],
      buttons: [{ id: 'ok', label: 'Got it', primary: true }],
    };
  if (id === 'finish')
    return {
      title: 'You can <em>ride</em>',
      body: [`Step on, go, steer, stop, bonk, look behind, taunt, and you know where the limit is. ${a} will see you on the trail.`],
      buttons: [
        { id: 'ride', label: 'Ride the trail', primary: true },
        { id: 'again', label: 'Do it again' },
        { id: 'menu', label: 'Back to the menu' },
      ],
    };
  return {
    title: 'Learn to <em>ride</em>',
    body: ['Paused.'],
    buttons: [
      { id: 'resume', label: 'Resume', primary: true },
      { id: 'skip', label: 'Skip this step' },
      { id: 'exit', label: 'Exit tutorial' },
    ],
  };
}
