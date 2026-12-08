// Burnt forest: a stretch of trail through a forest a fire went through.
//
// The owner: "Dis you ever do a burnt forrest section?" then "Ok, if you just use the trees we have
// with no texture or leaves they look burnt.  Try that first.  Try 400m"
//
// A burn is BURN_LEN metres of trail (whole) with BURN_RAMP more at each end over which it fades in
// and out, and reaches BURN_WIDE m either side of the centre line (fading out by BURN_EDGE, with a
// wobble so its edge is ragged). It is only a look: forest.js draws the trees in it as charred
// snags (the same prototypes, bark only, no leaves, no bark photo), groundcover.js leaves out the
// grass, flowers and ferns, and terrain.js tints the forest floor to char and ash (the tread keeps
// its own dirt). Nothing in the ground, the profile, the physics or anybody's behaviour changes.
//
// How it fits the world:
//   * NOTHING in the world reads this file: only the pictures (forest.js, groundcover.js, ruts.js,
//     terrain.js), the Start at stepper (checkpoints.js) and segment timing (segments.js). So no
//     other feature can move because of it (tests/burn.test.mjs checks no world file imports it).
//   * The picker reads records only: place records (placeAt), the brush runs, the slow areas, the
//     steep drops, long steeps, rut sections and berm jumps (each a picker that never samples the
//     ground) and the grand hills' bounds. It never samples the ground, never calls a landmark,
//     sign, bridge, skills or berm function.
//   * Where (docs/features/burnt-forest.md): one burn at most in each group of BURN_GROUP place
//     slots, its footprint inside the group (so a group is laid out on its own: the order groups
//     are asked for cannot matter). Never on open land or where the trees are cleared for
//     something else (HARD): a meadow, a mountain's zone and its pump-track gap, a great lake, a
//     Sidewinder, a cabin, a long bridge, the power line's cut in the gap after a stream, the
//     turbines' hillside in the gap after a cabin, a brush run, a grand hill. The tread's own
//     features (SOFT: steep drops, long steeps, rut sections, berm jumps, splits, boulder gardens,
//     fords) are kept out when the group has room for that, and the site that overlaps the
//     fewest of them wins: the trail is too full for a 520 m stretch clear of all of them more
//     than once in 90 km (measured 2026-12-01). A lake, a stream, a river's short bridge, a fire
//     lookout or a water tower may stand in a burn (their own clearings and pads are kept by
//     forest.js as everywhere). Skills features are not read (their picker samples the ground):
//     one may stand in a burn.

// (the base* names: a picker reads the world with no editor section laid over it, land.js "Sections")
import { pickPlaceAt as placeAt, inMushroomField, PLACE_PERIOD, baseNearestTrail as nearestTrail, baseDirtDistance as dirtDistance, TRAIL_HALF_WIDTH, pickSteepDrops as trailSteepDrops, pickLongSteeps as trailLongSteeps, pickRutSections as trailRutSections, grandHillZones, flowZones, baseTrailAhead as trailAhead, baseTrailLength as trailLength, baseTrailX as trailX, baseTrailDX as trailDX } from './land.js';
import { pickBrush } from './brushplan.js';
import { pickBoulders, pickSplits, trailFords } from './slowplan.js';
import { pickBermJumps } from './bermjumps.js';
import { hash2i, makeNoise2D, smoothstep } from '../util.js';

const SEED = 52111;
export const BURN_LEN = 400; // m of trail the burn is whole along (the owner: "Try 400m")
export const BURN_RAMP = 60; // m of trail at each end over which it fades in (and out at the other)
export const BURN_WIDE = 55; // m from the centre line the burn is whole to ...
export const BURN_EDGE = 95; // ... and gone by (both moved by up to BURN_WOBBLE)
const BURN_WOBBLE = 15; // m the side edges wander in and out (over about 60 m of trail)
const ALONG_WOBBLE = 18; // m the ends wander along the trail (over about 50 m across it)
export const BURN_START = 600; // no burn before this (m of trail parameter): the tutorial stretch is untouched
const BURN_GROUP = 12; // place slots per group: at most one burn in each
export const BURN_SPAN = BURN_GROUP * 520; // m of trail parameter per group (no top-level value may be computed from land.js: the imports are a cycle; tests/burn.test.mjs holds the two equal)
const EDGE_ROOM = 40; // m of trail parameter a footprint keeps from its group's edges (ALONG_WOBBLE and the ramps' fade stay in the group)
const STEP = 6; // m of trail parameter between the sites the picker tries

const noise = makeNoise2D(SEED);
// land.js PLACE_ORDER (not exported): the gap after a slot holds that slot's landmark even where a
// Sidewinder or a great lake has taken the place itself (tests/burn.test.mjs checks the landmarks)
const ROTATION = ['meadow', 'mountain', 'stream', 'lake', 'cabin', 'river'];

/** [from, to] in trail parameter that a burn's footprint may not touch (hard) or would rather not (soft). */
function records(lo, hi) {
  const hard = [];
  const soft = [];
  for (let k = Math.max(0, Math.floor(lo / PLACE_PERIOD) - 1); k <= Math.ceil(hi / PLACE_PERIOD) + 1; k++) {
    const p = placeAt(k);
    if (!p) continue;
    if (p.type === 'mountain') hard.push([p.s0 - 280, p.s0 + 250 + 8 + 170 + 14 + 34]); // its zone, and the gap after it: the pump track, its circuit and sign
    else if (p.type === 'greatlake') hard.push([p.s0 - 280, p.s0 + 280]);
    else if (p.type === 'sidewinder') hard.push([p.s0 - p.half - 40, p.s0 + p.half + 40]);
    else if (p.type === 'meadow') hard.push([p.s0 - p.half, p.s0 + p.half]); // open land (and its barn)
    else if (p.type === 'cabin') hard.push([p.s0 - 60, p.s0 + 60]); // a cabin and its yard
    if (p.long) hard.push([p.s0 - (p.w || 0) - 60, p.s0 + (p.w || 0) + 60]); // a long bridge
    // the gap after a cabin's slot: the turbines' open hillside; after a stream's: the power line's cut
    const gap = (2 * k + 1) * (PLACE_PERIOD / 2);
    const turn = k >= 1 ? ROTATION[(k - 1) % ROTATION.length] : null;
    if (turn === 'cabin') hard.push([gap - 150, gap + 150]);
    else if (turn === 'stream') hard.push([gap - 110, gap + 110]);
  }
  for (const z of pickBrush(lo - PLACE_PERIOD * 2, hi + PLACE_PERIOD)) hard.push([z.a0 - 30, z.b0 + 30]);
  for (const h of grandHillZones()) hard.push([h.a - 40, h.b + 40]);
  for (const f of flowZones()) hard.push([f.a - 40, f.b + 40]); // (a flow section's berms want green round them)
  const r0 = lo - PLACE_PERIOD;
  const r1 = hi + PLACE_PERIOD;
  for (const d of trailSteepDrops(r0, r1)) soft.push([d.s - 54, d.s + 60]);
  for (const d of trailLongSteeps(r0, r1)) soft.push([d.a - 12, d.b + 12]);
  for (const d of trailRutSections(r0, r1)) soft.push([d.a - 20, d.b + 20]);
  for (const d of pickBermJumps(r0, r1)) soft.push([d.lo0 - 20, d.hi0 + 20]);
  for (const d of pickSplits(r0, r1)) soft.push([d.a0 - 20, d.b0 + 20]);
  for (const d of pickBoulders(r0, r1)) soft.push([d.a0 - 20, d.b0 + 20]);
  for (const d of trailFords(r0, r1)) soft.push([d.s0 - d.half - 20, d.s0 + d.half + 20]);
  return { hard, soft };
}

/** b such that trailLength(a, b) is len (trailAhead walks long distances in eight strides: correct it). */
function ahead(a, len) {
  let b = trailAhead(a, len);
  for (let i = 0; i < 3; i++) {
    const err = len - trailLength(a, b);
    if (Math.abs(err) < 0.5) break;
    b = trailAhead(b, err);
  }
  return b;
}

function makeGroup(g) {
  const G0 = g * BURN_SPAN;
  const lo = Math.max(G0 + EDGE_ROOM, BURN_START);
  const hi = G0 + BURN_SPAN - EDGE_ROOM;
  if (hi <= lo) return null;
  const { hard, soft } = records(lo, hi);
  let best = null;
  for (let i = 0; lo + i * STEP < hi; i++) {
    const a0 = lo + i * STEP;
    const a = ahead(a0, BURN_RAMP);
    const b = ahead(a, BURN_LEN);
    const b0 = ahead(b, BURN_RAMP);
    if (b0 > hi) break;
    if (hard.some(([x, y]) => b0 > x && a0 < y)) continue;
    let n = 0;
    let over = 0;
    for (const [x, y] of soft) {
      if (b0 > x && a0 < y) {
        n++;
        over += Math.min(b0, y) - Math.max(a0, x);
      }
    }
    // the fewest of the tread's own features in it, then the least of them; a seeded nudge among ties
    const score = -10 * n - over / 100 + 0.5 * (hash2i(i, g, SEED) / 4294967296);
    if (!best || score > best.score) best = { a0, a, b, b0, n, score };
  }
  if (!best) return null;
  const { a0, a, b, b0, n } = best;
  return { g, a0, a, b, b0, s: (a + b) / 2, len: trailLength(a, b), soft: n };
}

const groups = new Map();
function groupAt(g) {
  if (g < 0) return null;
  if (!groups.has(g)) {
    const z = makeGroup(g);
    groups.set(g, z && inMushroomField(z.a, z.b, 0) ? null : z); // (none burnt in a mushroom field: land.js pickPlaceAt; nothing reads one back)
  }
  return groups.get(g);
}

/**
 * Every burn whose middle is in [s0, s1), in order: { g (its group), a0, a, b, b0, s, len, soft }.
 * Trail parameters: it fades in from a0 to a, is whole from a to b (len metres of trail, BURN_LEN)
 * and fades out to b0; `soft` is how many of the tread's own features it holds (see the header).
 */
export function trailBurns(s0, s1, out = []) {
  for (let g = Math.max(0, Math.floor(s0 / BURN_SPAN)); g * BURN_SPAN < s1; g++) {
    const z = groupAt(g);
    if (z && z.s >= s0 && z.s < s1) out.push(z);
  }
  return out;
}
/** The burn whose footprint, widened by `margin` metres of trail parameter, holds s; or null. */
export function burnZone(s, margin = 0) {
  const g = Math.floor(s / BURN_SPAN);
  const z = groupAt(g);
  return z && s >= z.a0 - margin && s <= z.b0 + margin ? z : null; // (a footprint stays EDGE_ROOM inside its group)
}
/** 0..1 along the trail: how whole the burn is at trail parameter s (0 outside, 1 from a to b). */
export function burnStrength(s) {
  const z = burnZone(s);
  if (!z) return 0;
  return s < z.a ? smoothstep(z.a0, z.a, s) : s > z.b ? 1 - smoothstep(z.b, z.b0, s) : 1;
}
/**
 * 0..1: how burnt the land at (x, z) is. The ends wander along the trail and the sides in and out,
 * smoothly (nothing shorter than about 50 m: the ground carries it per vertex, 8 m apart on a far
 * tile). Offsets are taken at the same z (the trail parameter), never from nearestTrail.
 */
export function burnAt(x, z) {
  const zone = burnZone(z, ALONG_WOBBLE + 1);
  if (!zone) return 0;
  const dx = trailDX(z);
  const off = Math.abs(x - trailX(z)) / Math.sqrt(1 + dx * dx);
  // (on and near the tread the ends are exactly a0..a and b..b0: the wobble grows in from 10 to 40 m out)
  const zz = z + ALONG_WOBBLE * noise(x / 50, 7.3) * smoothstep(10, 40, off);
  if (zz <= zone.a0 || zz >= zone.b0) return 0;
  const along = zz < zone.a ? smoothstep(zone.a0, zone.a, zz) : zz > zone.b ? 1 - smoothstep(zone.b, zone.b0, zz) : 1;
  const w = BURN_WOBBLE * noise(z / 60, 0.5 + (x > trailX(z) ? 11 : 0));
  return along * (1 - smoothstep(BURN_WIDE + w, BURN_EDGE + w, off));
}

// Signs of hope (the owner: "Add just a couple of flowers in the burnt forrest as signs of hope.  Just a couple.").
// A burn has a few small clusters of bright flowers back in it, standing just off the tread where the chase
// camera sees them: 2 to 4 clusters of 1 to 3 plants in its whole part, each HOPE_OFF metres off the centre
// line (the tread is TRAIL_HALF_WIDTH 0.8 m), chosen from the burn's own seed so the same ones show every
// ride. groundcover.js draws them (the brightest Valley species, or the old daisy cards in pink and purple);
// nothing else grows back. Pure: records only (trailX / trailDX), never the ground. tests/burn.test.mjs.
export const HOPE_OFF = [1.7, 3.2]; // m from the centre line: in the verge, never on the tread (cards up to 0.8 m wide)
const HOPE_FAR = 5.5; // m: as far out as one is slid
const _hnt = { s: 0, d: 0 };
export const HOPE_SPECIES = ['red-clover', 'knapweed', 'oxeye', 'scabious', 'campion'];
/** The hope flowers of burn `z` (from trailBurns): [{ x, z, s, side, species, size, seed }], deterministic. */
export function hopeFlowers(zone) {
  const out = [];
  const key = Math.round(zone.a);
  const h = (i, salt) => hash2i(key, i, salt) / 4294967296;
  const clusters = 2 + Math.floor(h(0, 811) * 3); // 2 to 4
  for (let c = 0; c < clusters; c++) {
    // spread along the whole part, one per share of it, never in the first or last 30 m
    const s = zone.a + 30 + ((c + 0.2 + 0.6 * h(c, 812)) / clusters) * (zone.b - zone.a - 60);
    const side = h(c, 813) < 0.5 ? -1 : 1;
    const species = HOPE_SPECIES[Math.floor(h(c, 814) * HOPE_SPECIES.length)];
    const n = 1 + Math.floor(h(c, 815) * 3); // 1 to 3 plants
    for (let i = 0; i < n; i++) {
      const si = s + (i - (n - 1) / 2) * 0.7 + (h(c * 8 + i, 816) - 0.5) * 0.3;
      const dx = trailDX(si);
      // out from HOPE_OFF until clear of built dirt (a berm's wall, a split's other path: dirtDistance, records only)
      for (let off = HOPE_OFF[0] + h(c * 8 + i, 817) * (HOPE_OFF[1] - HOPE_OFF[0]); off <= HOPE_FAR; off += 0.5) {
        const x = trailX(si) + side * off * Math.sqrt(1 + dx * dx);
        if (dirtDistance(x, si, nearestTrail(x, si, _hnt)) < TRAIL_HALF_WIDTH + 0.9) continue;
        out.push({ x, z: si, s: si, side, species, size: 0.8 + 0.3 * h(c * 8 + i, 818), seed: h(c * 8 + i, 819) });
        break;
      }
    }
  }
  return out;
}
