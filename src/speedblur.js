// Speed edge blur: how hard the edges of the picture are blurred at a given speed.
// The owner: "Could we add a little blurring at the edges of the screen when going over 20mph
// and it increases some the faster we go or is that gpu intensive?" The shader lives in the
// grade pass of post.js; this file only decides the strength (0..1). No three.js, no DOM
// (tests/speedblur.test.mjs). Every number that tunes it is here.

const MPH = 0.44704;
export const BLUR_ONSET = 16 * MPH; // m/s: nothing below this (Redwood's 10 and 15 mph stay clean)
export const BLUR_AT_20 = 8.94; // m/s (20 mph, Redwood's top) ...
export const BLUR_AT_20_STRENGTH = 0.25; // ... a light touch
export const BLUR_FULL = 13.4; // m/s (30 mph, the nosedive speed): full strength
export const BLUR_SMOOTH = 0.3; // s: time constant of the follow, so it never pops on or off
export const BLUR_CLEAR = 0.35; // of the half-diagonal from the centre: exactly no blur inside (post.js)
export const BLUR_REACH = 0.1; // at full strength in a corner, how far to the centre the taps reach (post.js)

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Strength 0..1 for a speed along the way of travel (m/s, sign ignored: riding switch is just riding). */
export function speedBlurTarget(v) {
  const s = Math.abs(v);
  if (s <= BLUR_ONSET) return 0;
  if (s < BLUR_AT_20) return BLUR_AT_20_STRENGTH * smooth(BLUR_ONSET, BLUR_AT_20, s);
  return BLUR_AT_20_STRENGTH + (1 - BLUR_AT_20_STRENGTH) * smooth(BLUR_AT_20, BLUR_FULL, s);
}

/** Follows a target with a time constant, so starting, stopping, a fall and a pause ease in and out. */
export class BlurFollower {
  constructor() {
    this.value = 0;
  }
  /** @returns the new strength after `dt` seconds heading for `target` */
  update(target, dt) {
    this.value += (target - this.value) * (1 - Math.exp(-Math.max(0, dt) / BLUR_SMOOTH));
    if (this.value < 0.002 && target === 0) this.value = 0; // (exactly 0 lets the shader skip its taps)
    return this.value;
  }
}
