// Control modes. Skyline (Advanced) is the full set: lean for speed, steer, jump. Redwood (Easy) is the
// same controls with a top speed (the owner: "Let's change redwood mode to not have the speed selections on
// the left.  It controls the same as Skyline, except the max speed is 25 so there is no worry of nosedive.").
// It began as a held 13 mph ("You just go 13 mph and all you do is turn and jump"), then a 10 / 15 / 20 mph
// picker; both are gone. The cap itself is in the board (physics.js REDWOOD_MAX, `vCap`). No three.js, no DOM
// (tests/redwood.test.mjs rides it headless).
import { REDWOOD_MAX } from './rider/physics.js';

/** Redwood's share of Skyline's steer response near the stick's centre, rising to all of it at full lock (physics.js steerShape: a gentle line for a new rider, the sharpest bend still there; the owner: "maybe redwood should not only top out the speed but also make the turning less sensative so people don't go flying into the first tree"). */
export const REDWOOD_STEER = 1; // was 0.65: "That steering change to redwood makes it to hard to turn.  Revert it"

/**
 * Set a board up for a control mode: Redwood caps its speed at REDWOOD_MAX (25 mph) and never speed-wobbles
 * off a rock or root ("No rock wobble on redwood."); Skyline has neither. The input is the sticks' own in both.
 */
export function applyControls(sim, mode) {
  const redwood = mode === 'redwood';
  sim.vCap = redwood ? REDWOOD_MAX : null;
  sim.wobbleFalls = !redwood;
  sim.steerGain = redwood ? REDWOOD_STEER : 1;
  return redwood ? 'redwood' : 'skyline';
}

/**
 * May the player's tap of jump be a body varial (physics.js `bodyVarial`; docs/features/body-varial.md)? Skyline only (Redwood
 * keeps its tap), never in the Learn-to-ride tutorial, and only while riding (main.js passes its state). The friends never.
 */
export function varialOn(mode, { tutorial = false, riding = true } = {}) {
  return mode === 'skyline' && !tutorial && riding;
}

/** A rider holding `target` m/s: a plain proportional lean, easing off early (the autopilot's tools and the tests' steady riders; the old Redwood's 13 mph hold). */
export const STEADY_SPEED = 13 * 0.44704; // m/s (13 mph)
export function holdThrottle(v, target = STEADY_SPEED) {
  return Math.max(-1, Math.min(0.9, (target - v) * 0.9));
}
