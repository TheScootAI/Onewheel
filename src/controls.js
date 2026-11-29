// Control modes. Skyline (Advanced) is the full set: lean for speed, steer, jump. Redwood (Easy) holds
// 13 mph for you and leaves steering and jump (the owner: "you just go 13 mph and all you do is turn
// and jump"). No three.js, no DOM (tests/redwood.test.mjs rides it headless).

export const REDWOOD_MPH = 13;
export const REDWOOD_SPEED = REDWOOD_MPH * 0.44704; // m/s

/** The lean (-1..1) that holds Redwood's speed: a plain proportional controller, easing off the throttle early. */
export function redwoodThrottle(v) {
  return Math.max(-1, Math.min(0.9, (REDWOOD_SPEED - v) * 0.9));
}
