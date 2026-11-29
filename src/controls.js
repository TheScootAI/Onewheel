// Control modes. Skyline (Advanced) is the full set: lean for speed, steer, jump. Redwood (Easy) holds
// 13 mph for you and leaves steering and jump (the owner: "you just go 13 mph and all you do is turn
// and jump"). No three.js, no DOM (tests/redwood.test.mjs rides it headless).

export const REDWOOD_MPH = 13;
export const REDWOOD_SPEED = REDWOOD_MPH * 0.44704; // m/s
/** The speeds the on-screen picker offers (the owner: "10, 15, 20 mph speeds to select"). */
export const REDWOOD_CHOICES = [10, 15, 20];
/** 0 is the Stop button: hold the board at a standstill. */
export const REDWOOD_STOP = 0;

/** The lean (-1..1) that holds a Redwood speed (default 13 mph): a plain proportional controller, easing off the throttle early. */
export function redwoodThrottle(v, target = REDWOOD_SPEED) {
  return Math.max(-1, Math.min(0.9, (target - v) * 0.9));
}

/**
 * What the board is given in Redwood: the player's steering and jump button as they are, the throttle
 * that holds `target`, and no forward push for the bonk boost (`kick` 0: Redwood has no throttle stick,
 * and its own throttle leans forward whenever the board is under the picked speed). Writes into `out`.
 */
export function redwoodInput(out, input, v, target = REDWOOD_SPEED) {
  out.steer = input.steer;
  out.jump = input.jump;
  out.thr = redwoodThrottle(v, target);
  out.kick = 0;
  return out;
}
