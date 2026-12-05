// Keeping the frame rate up on a GPU that cannot hold the chosen preset.
//
// What is given up, in order, is a ladder of rungs. Sharpness goes LAST: the first
// version only lowered the resolution, and on the owner's phone the High preset ended up
// at 60 fps on a 524 x 175 picture, which looked far worse than losing the effects would.
//   rung 0      everything the preset has, full resolution
//   then        the speed edge blur (cosmetic, and the costliest per pixel of the grade pass on a weak GPU),
//               and with it the sunset headlight (main.js, timeofday.js headlightLevel: off whenever shed > 0)
//   then        a little resolution (to 85%)
//   then        light shafts, bloom, anti-aliasing (whichever the preset has), one at a time
//   then        resolution again, down to a floor of 70%
// No three.js and no DOM here, so tests/adapt.test.mjs can drive it.

/** Post effects that can be switched off at run time, in the order they are given up. */
export const SHED = ['blur', 'rays', 'bloom', 'msaa'];

/** @returns the rungs for a preset: [{ scale (of the preset's pixel ratio), shed (how many of SHED are off) }] */
export function makeLadder(quality) {
  const has = { blur: true, rays: quality.rays > 0, bloom: !!quality.bloom, msaa: quality.msaa > 0 };
  const rungs = [{ scale: 1, shed: 0 }, { scale: 1, shed: 1 }, { scale: 0.92, shed: 1 }, { scale: 0.85, shed: 1 }];
  SHED.forEach((effect, i) => {
    if (i > 0 && has[effect]) rungs.push({ scale: 0.85, shed: i + 1 });
  });
  const shed = rungs[rungs.length - 1].shed;
  rungs.push({ scale: 0.77, shed }, { scale: 0.7, shed });
  return rungs;
}

const SLOW_DT = 1 / 42; // a frame slower than this counts against the current rung
const FAST_DT = 1 / 57; // frames must be faster than this to try the rung above
const SLOW_FOR = 1.5; // seconds of slow frames before stepping down
const PROBE_MIN = 5; // seconds of fast frames before stepping up ...
const PROBE_MAX = 40; // ... which doubles, up to this, each time a step up does not hold
const SETTLED = 12; // seconds a rung must hold before the back-off is forgotten

export class Adaptive {
  /** @param rungs from makeLadder   @param start rung to begin on (remembered from last time) */
  constructor(rungs, start = 0) {
    this.rungs = rungs;
    this.rung = Math.max(0, Math.min(rungs.length - 1, start | 0));
    this.slow = 0;
    this.fast = 0;
    this.held = 0; // seconds on this rung
    this.probeWait = PROBE_MIN;
    this.probed = false; // the last change was a step up that has not proved itself yet
    this.ignore = 0;
  }
  get level() {
    return this.rungs[this.rung];
  }
  /** Do not judge the next `seconds`: loading, a respawn fade and a resize all stutter. */
  hold(seconds) {
    this.ignore = Math.max(this.ignore, seconds);
    this.slow = this.fast = 0;
  }
  /** Feed one frame time. @returns true if the rung changed (apply `level`). */
  update(dt) {
    if (this.ignore > 0) {
      this.ignore -= dt;
      return false;
    }
    this.held += dt;
    if (dt > SLOW_DT) this.slow += dt;
    else this.slow = Math.max(0, this.slow - dt * 0.5);
    if (dt < FAST_DT) this.fast += dt;
    else this.fast = 0;
    if (this.probed && this.held > SETTLED) {
      // the step up held: stop being cautious
      this.probed = false;
      this.probeWait = PROBE_MIN;
    }
    if (this.slow > SLOW_FOR && this.rung < this.rungs.length - 1) {
      if (this.probed) this.probeWait = Math.min(PROBE_MAX, this.probeWait * 2); // that step up was too much
      this.probed = false;
      return this._go(this.rung + 1);
    }
    if (this.fast > this.probeWait && this.rung > 0) {
      this.probed = true;
      return this._go(this.rung - 1);
    }
    return false;
  }
  _go(rung) {
    this.rung = rung;
    this.slow = this.fast = this.held = 0;
    this.ignore = 0.5; // changing buffers costs a frame or two
    return true;
  }
}

// ---- The low frame rate warning ----
// When the ladder above has nothing left to give and the game is still slow, the player is told
// once to pick a lower Detail (a reload: quality.js). Pure: tests/lowfps.test.mjs drives it.
export const LOWFPS_FPS = 32; // the average over a window below this is "low" (32, not 30: a device that caps rAF at 30, such as iOS Low Power Mode, averages just under 30.0 and must be caught)
export const LOWFPS_WINDOW = 6; // seconds of riding on the last rung, held back by nothing, that are averaged
export const LOWFPS_HITCH = 0.25; // a frame longer than this (a tab in the background, a stall) is not counted at all
export const LOWFPS_MS = 8000; // how long the note stays up

/** The Detail to suggest instead of `name`: the next one down, or null (Low has none, and Ultra Lite is gone). */
export function lowerDetail(name) {
  return { ultra: 'High', high: 'Medium', medium: 'Low' }[name] || null;
}
export function lowFpsText(name) {
  const to = lowerDetail(name);
  return to ? `Low frame rate. Try Detail: ${to} (title screen, ride settings), or turn off Low Power Mode` : '';
}

export class LowFps {
  /** @param quality the preset's name   @param shownFor the preset the warning was last shown for ('' = never this session) */
  constructor(quality, shownFor = '') {
    this.quality = quality;
    this.armed = !!lowerDetail(quality) && shownFor !== quality; // shown once per session, again only after a quality change
    this.t = 0;
    this.frames = 0;
  }
  /** Feed one frame. @param atLast the ladder is on its last rung @param held adaptive.ignore > 0: loading, a fade, a resize
   *  @returns true once, when the warning should be shown */
  update(dt, atLast, held = false) {
    if (!this.armed) return false;
    if (!atLast || held) {
      this.t = this.frames = 0;
      return false;
    }
    if (dt > LOWFPS_HITCH) return false;
    this.t += dt;
    this.frames++;
    if (this.t < LOWFPS_WINDOW) return false;
    const slow = this.frames / this.t < LOWFPS_FPS;
    this.t = this.frames = 0;
    if (slow) this.armed = false;
    return slow;
  }
  /** A fall, a ride over or a pause: start the window afresh. */
  reset() {
    this.t = this.frames = 0;
  }
}
