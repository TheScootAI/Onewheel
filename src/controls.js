// Control modes. Skyline (Advanced) is the full set: lean for speed, steer, jump. Redwood (Easy) is the
// same controls with a top speed (the owner: "Let's change redwood mode to not have the speed selections on
// the left.  It controls the same as Skyline, except the max speed is 25 so there is no worry of nosedive.").
// It began as a held 13 mph ("You just go 13 mph and all you do is turn and jump"), then a 10 / 15 / 20 mph
// picker; both are gone. The cap itself is in the board (physics.js REDWOOD_MAX, `vCap`). No three.js, no DOM
// (tests/redwood.test.mjs rides it headless).
import { REDWOOD_MAX } from './rider/physics.js';

/** Redwood's share of Skyline's steer response near the stick's centre, rising to all of it at full lock (physics.js steerShape: a gentle line for a new rider, the sharpest bend still there; the owner: "maybe redwood should not only top out the speed but also make the turning less sensative so people don't go flying into the first tree"). */
export const REDWOOD_STEER = 1; // was 0.65: "That steering change to redwood makes it to hard to turn.  Revert it"

// Board sensitivity (the Workshop; the owner: "We could add a board sensitivity setting in the workshop that would really be the
// right stick sensitivity."): how much steer a right-stick deflection gives, gamepad and on-screen stick alike (input.js
// _sticks). A response curve `min(1, x ^ expo * gain)`, never the left stick, keyboard or physics. Normal is the old fixed
// STEER_EXPO 1.6, gain 1, bit for bit. Every step but Gentle reaches full lock; Gentle tops out at its gain, 0.55 of the board's turn (the owner: "Controls are just to loose even on gentle").
export const STEER_KEY = 'tf-steer-sens';
export const STEER_STEPS = Object.freeze([
  { id: 'gentle', label: 'Gentle', expo: 2, gain: 0.55 },
  { id: 'normal', label: 'Normal', expo: 1.6, gain: 1 },
  { id: 'quick', label: 'Quick', expo: 1.3, gain: 1.15 },
  { id: 'sharp', label: 'Sharp', expo: 1, gain: 1.3 },
]);
export const DEFAULT_STEER = 'normal';
export const normaliseSteer = (id) => (STEER_STEPS.some((s) => s.id === id) ? id : DEFAULT_STEER);
/** One stick deflection `x` (-1..1) to a steer (-1..1) at a sensitivity step. Normal is exactly sign(x) * |x| ^ 1.6. */
export function steerStick(x, id = DEFAULT_STEER) {
  const st = STEER_STEPS.find((s) => s.id === id) || STEER_STEPS[1];
  let v = Math.pow(Math.abs(x), st.expo);
  if (st.gain !== 1) v = Math.min(1, v * st.gain);
  return Math.sign(x) * v;
}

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
 * May the player's Trick button do a body varial (physics.js `bodyVarial`, trick(); docs/features/body-varial.md)? Skyline
 * only (Redwood: no Trick, its touch button hidden), never in the Learn-to-ride tutorial, and only while riding (main.js passes its state). The friends never.
 */
export function varialOn(mode, { tutorial = false, riding = true } = {}) {
  return mode === 'skyline' && !tutorial && riding;
}

/** A rider holding `target` m/s: a plain proportional lean, easing off early (the autopilot's tools and the tests' steady riders; the old Redwood's 13 mph hold). */
export const STEADY_SPEED = 13 * 0.44704; // m/s (13 mph)
export function holdThrottle(v, target = STEADY_SPEED) {
  return Math.max(-1, Math.min(0.9, (target - v) * 0.9));
}
