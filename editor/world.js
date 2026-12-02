// PURE (no DOM, no three.js): thin wrappers that READ the real world from ../src/world/land.js.
// The editor never keeps its own idea of the ground (CLAUDE.md "One world function").
// Do not call setCourse() or setFlowSections() here: use the default endless trail.
// Verify every land.js export you use before relying on it (grep the file; line numbers drift).
//
// Convention: `s` (the trail parameter) equals world z. Metres "along the trail" must go through
// trailAhead(s, dist) / trailLength(a, b), never s + dist.

/**
 * TODO(step 1): import { trailX, groundHeight, trailBerms, ... } from '../src/world/land.js' and implement.
 * Return a one-line human summary of z0..z1: counts of each real feature list in that range
 * (see tools/where.mjs KINDS for how to call each list), e.g. "z 0-600: 3 berms, 1 drop, 0 bridges".
 */
export function describeRange(z0, z1) {
  throw new Error('describeRange not implemented yet (step 1)');
}

/** TODO(step 1): centre line samples [{ z, x, h }] every `step` m of z from z0 to z1 (trailX, trailHeight). */
export function centreLine(z0, z1, step = 2) {
  throw new Error('centreLine not implemented yet (step 1)');
}

/**
 * TODO(step 1/2): the real features in a z range as one flat list
 * [{ kind, s, label, side?, data }] built from land.js and the skill/brush/slow/bermjump/burn/vista planners.
 */
export function realFeatures(z0, z1) {
  throw new Error('realFeatures not implemented yet (step 1)');
}

/** TODO(step 1): which way is "left" (relative to travel in +z): returns +1 if left is increasing x, else -1. Test it against the real trailX and physics.js header. */
export function leftSign() {
  throw new Error('leftSign not implemented yet (step 1)');
}
