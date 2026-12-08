// The mushroom trip: where a field of mushrooms is, how far into it a point is, and how big its mushrooms grow.
//
// The owner (2026-12-08): "can you add a mushroom field for them to ride through?  I am thinking that they ride
// through the mushroom field and the art style changes to the low poly one as they ride through and then they are
// in the low poly world for the next couple of miles and are all talking about the trip they are on." and "the
// mushrooms should be normal size as they enter it and then as it switches to the low poly version they are HUGE
// mushrooms all around them." Design: docs/handoff/mushroom-trip-design.md; built: docs/features/mushroom-trip.md.
//
// A trip, in trail parameter (= z), along the way it is ridden:
//   a0 ......... g ......... b ............................ e ......... e0
//   small mushrooms from a0, more and bigger toward the gate g (FIELD m of trail); the entry band f0..f1 (FRONT m
//   of trail, centred on g) is where the look will change; the grove to b (GROVE); the trip whole to x0; the exit
//   band x0..x1 centred on e (TRIP_LEN m of trail past g); the field mirrored from e to e0, shrinking.
//
// Phase 1 (built): the field in the launch style, its small mushrooms growing toward the gate by `mushroomScale`
// (groundcover.js draws them, mushrooms.js shapes them). The look change, the giants and the talk are later phases.
//
// How it fits the world (as burnplan.js):
//   * NOTHING in the world reads this file: only the pictures (groundcover.js), the Start at stepper
//     (checkpoints.js), segment timing (segments.js) and tools/where.mjs. No feature, collider or ground moves.
//   * The picker reads records only: place records, the other pickers (brush runs, burns, vistas) and the grand
//     hills' bounds; never the ground. Its numbers are by z (the trail parameter), so a point's share is the same
//     from anywhere and ridden either way.
//   * Never in the tutorial's field or with an editor section laid (asked at query time: the cached layout is the
//     base world's), nor with ?trip=0 (setTripDebug).
// (the base* names: a picker reads the world with no editor section laid over it, land.js "Sections")
import { placeAt, PLACE_PERIOD, baseNearestTrail as nearestTrail, baseDirtDistance as dirtDistance, TRAIL_HALF_WIDTH, grandHillZones, baseTrailAhead as trailAhead, baseTrailLength as trailLength, baseTrailX as trailX, baseTrailDX as trailDX, tutorialField, getSection } from './land.js';
import { trailBrush } from './brushplan.js';
import { trailBurns, burnAt, BURN_SPAN } from './burnplan.js';
import { trailVistas, trailRollVistas } from './vistaplan.js';
import { hash2i, makeNoise2D, makeRng, smoothstep } from '../util.js';

const SEED = 77137;
export const FIELD = 160; // m of trail from the first small mushrooms (a0) to the gate (g)
export const FRONT = 120; // m of trail: the entry band, centred on the gate (and the exit band on e)
export const GROVE = 300; // m of trail past the gate: the giant grove (a later phase; here the field stays whole)
export const TRIP_LEN = 3200; // m of trail from the gate to the exit (the owner: "the next couple of miles": 2 miles)
const TAIL = 60; // m of trail over which the field thins from the grove to TRACE
export const TRACE = 0.12; // the field's share between the grove and the exit band: a scatter, so the zone keeps its mark
export const FIELD_WIDE = 38; // m from the centre line the field is whole to ...
export const FIELD_EDGE = 72; // ... and gone by (both moved by up to WOBBLE)
const WOBBLE = 14;
const TRIP_GROUP = 24; // place slots per group: at most one trip in each (about 17 km of trail)
export const TRIP_SPAN = 12480; // = TRIP_GROUP * PLACE_PERIOD (a literal: land.js is an import cycle; tests/trip.test.mjs holds them equal)
// The first field is looked for from here on (the owner approved "about 4.5 km of trail in"): past the river of the
// first round of places and before the first great lake, so a first ride meets it (docs/features/mushroom-trip.md).
export const TRIP_FIRST = 3000;
const EDGE_ROOM = 60; // m of trail parameter a trip keeps from its group's edges
const STEP = 6; // m of trail parameter between the sites the picker tries
// The mushrooms' sizes (groundcover.js): MUSH_H metres tall where the field begins, growing by mushroomScale up to
// TRIP_GROW times that at the gate: 8 to 40 cm, decor with no collider (as flowers and ferns), "normal size" on the
// way in. The HUGE ones stand on the trees' own colliders in a later phase; ?tripscale=<n> previews a bigger ramp.
export const MUSH_H = [0.08, 0.2];
export const TRIP_GROW = 2;
export const MUSH_KINDS = 3; // red spotted, tan, violet glowing (mushrooms.js)
export const MUSH_CAP = [0.42, 0.5, 0.32]; // a kind's cap radius per metre of its height (mushrooms.js holds its shapes to these)
export const MUSH_CLEAR = 0.1; // m: a cap's edge stays this far off the tread (the meadow cards' rule)
const MUSH_CELL = 30; // clumps tried in a cell of the cover's (12 m) where the field is whole
const VERGE = 0.4; // that share of them is moved into the band beside the tread, where the camera sees them pass

const noise = makeNoise2D(SEED);

let DEBUG = null; // setTripDebug: null (the world's trips), 'off', or { trip } (one laid where asked)

/** b such that trailLength(a, b) is len: in pieces of 40 m (trailLength takes at most 48 samples a call; trailAhead strides). */
function ahead(a, len) {
  let s = a;
  let left = len;
  while (left > 0.25) {
    const step = Math.min(left, 40);
    let b = trailAhead(s, step);
    for (let i = 0; i < 3; i++) {
      const err = step - trailLength(s, b);
      if (Math.abs(err) < 0.05) break;
      b = trailAhead(b, err);
    }
    left -= trailLength(s, b);
    s = b;
  }
  return s;
}

/** [from, to] in trail parameter that a field and its gate may not touch: open land, water, cleared or charred forest. */
function hardList(lo, hi) {
  const hard = [];
  for (let k = Math.max(0, Math.floor(lo / PLACE_PERIOD) - 1); k <= Math.ceil(hi / PLACE_PERIOD) + 1; k++) {
    const p = placeAt(k);
    if (!p) continue;
    if (p.type === 'mountain') hard.push([p.s0 - 280, p.s0 + 250 + 8 + 170 + 14 + 34]); // its zone and its pump track (burnplan.js)
    else if (p.type === 'greatlake') hard.push([p.s0 - 280, p.s0 + 280]);
    else if (p.type === 'sidewinder') hard.push([p.s0 - p.half - 40, p.s0 + p.half + 40]);
    else if (p.type === 'meadow') hard.push([p.s0 - p.half, p.s0 + p.half]);
    else if (p.type === 'cabin') hard.push([p.s0 - 60, p.s0 + 60]);
    else if (p.type === 'stream' || p.type === 'lake' || p.type === 'river') hard.push([p.s0 - (p.half || 0) - 10, p.s0 + (p.half || 0) + 10]); // water and its bridge
    if (p.long) hard.push([p.s0 - (p.w || 0) - 60, p.s0 + (p.w || 0) + 60]); // a long bridge
  }
  for (const z of trailBrush(lo - PLACE_PERIOD * 2, hi + PLACE_PERIOD)) hard.push([z.a0 - 30, z.b0 + 30]);
  // a burn stays inside its own group (burnplan.js): ask only the groups [lo, hi] touches, never the next one's (a cold scan)
  for (let bg = Math.floor(lo / BURN_SPAN); bg <= Math.floor(hi / BURN_SPAN); bg++) for (const z of trailBurns(bg * BURN_SPAN, (bg + 1) * BURN_SPAN)) hard.push([z.a0 - 30, z.b0 + 30]);
  for (const h of grandHillZones()) hard.push([h.a - 40, h.b + 40]);
  for (const v of trailVistas(lo - PLACE_PERIOD, hi + PLACE_PERIOD)) hard.push([v.s - 40, (v.foot ?? v.s) + 40]);
  for (const v of trailRollVistas(lo - PLACE_PERIOD, hi + PLACE_PERIOD)) hard.push([v.s - 40, (v.b ?? v.s) + 40]);
  return hard;
}

/** The whole record of a trip whose small mushrooms begin at a0 (group k). */
function makeTrip(k, a0) {
  const f0 = ahead(a0, FIELD - FRONT / 2);
  const g = ahead(f0, FRONT / 2);
  const f1 = ahead(g, FRONT / 2);
  const b = ahead(g, GROVE);
  const b1 = ahead(b, TAIL);
  const c0 = ahead(g, TRIP_LEN - FRONT / 2 - GROVE - TAIL); // the exit grove (the entry's mirrored): giants c0..c up to whole, whole to x0
  const c = ahead(g, TRIP_LEN - FRONT / 2 - GROVE);
  const x0 = ahead(g, TRIP_LEN - FRONT / 2);
  const e = ahead(x0, FRONT / 2);
  const x1 = ahead(e, FRONT / 2);
  const e0 = ahead(e, FIELD);
  return { k, a0, f0, g, f1, b, b1, c0, c, x0, e, x1, e0, s: a0, len: TRIP_LEN };
}

function makeGroup(k) {
  const G0 = k * TRIP_SPAN;
  // a0 is looked for in the first half of the group only (the burns' group there, BURN_SPAN, is the one the forest needs
  // as the rider reaches it: asking the pickers about it then costs little), so the whole trip ends inside the group
  const lo = Math.max(G0 + EDGE_ROOM, k === 0 ? TRIP_FIRST : 0);
  const hi = G0 + TRIP_SPAN / 2 - 1000; // (so a chunk's list never reaches the next burn group: TRIP_SPAN / 2 is BURN_SPAN)
  if (hi <= lo) return null;
  const chunks = new Map(); // the hard list per 520 m chunk of trail parameter, asked for lazily (the pickers' cold scans are dear)
  const hardAt = (c) => chunks.get(c) || (chunks.set(c, hardList(c * PLACE_PERIOD - 300, (c + 1) * PLACE_PERIOD + 300)), chunks.get(c));
  // the first group's trip is the earliest site from TRIP_FIRST (a first ride meets it); any other group's the first
  // site from a seeded place in its window, wrapping round
  const n = Math.floor((hi - lo) / STEP);
  const start = k === 0 ? 0 : Math.floor((hash2i(k, 3, SEED) / 4294967296) * n);
  for (let j = 0; j < n; j++) {
    const a0 = lo + ((start + j) % n) * STEP;
    const g60 = ahead(a0, FIELD + FRONT / 2); // the field and the entry band: what must stand in green forest
    const hard = [];
    for (let c = Math.floor(a0 / PLACE_PERIOD); c <= Math.floor(g60 / PLACE_PERIOD); c++) hard.push(...hardAt(c));
    if (hard.some(([x, y]) => g60 > x && a0 < y)) continue;
    const t = makeTrip(k, a0);
    return t.e0 <= G0 + TRIP_SPAN - EDGE_ROOM ? t : null;
  }
  return null;
}

const groups = new Map();
function groupAt(k) {
  if (k < 0) return null;
  if (!groups.has(k)) groups.set(k, makeGroup(k));
  return groups.get(k);
}

/** Is there any trip on this page? Not in the tutorial's field, not with an editor section, not with ?trip=0. */
const tripsOn = () => DEBUG !== 'off' && tutorialField() === null && getSection() === null;

/**
 * ?trip= (main.js, before anything samples the world): 'off' no trips at all; { at: s } the world's trips replaced by
 * one whose small mushrooms begin at trail parameter s (for testing: `?trip=1` lays it just ahead of the start); null
 * the world's own.
 */
export function setTripDebug(v) {
  DEBUG = v === 'off' ? 'off' : v && Number.isFinite(v.at) ? { trip: makeTrip(-1, Math.max(0, v.at)) } : null;
}

/** Every trip whose small mushrooms begin (a0) in [s0, s1), in order: { k (its group), a0, f0, g, f1, b, b1, x0, e, x1, e0, s, len }. */
export function trailTrips(s0, s1, out = []) {
  if (!tripsOn()) return out;
  if (DEBUG) {
    if (DEBUG.trip.a0 >= s0 && DEBUG.trip.a0 < s1) out.push(DEBUG.trip);
    return out;
  }
  for (let k = Math.max(0, Math.floor(s0 / TRIP_SPAN)); k * TRIP_SPAN < s1; k++) {
    const t = groupAt(k);
    if (t && t.a0 >= s0 && t.a0 < s1) out.push(t);
  }
  return out;
}

/** The trip whose stretch (a0 to e0), widened by `margin` m of trail parameter, holds s; or null. */
export function tripZone(s, margin = 0) {
  if (!tripsOn()) return null;
  const t = DEBUG ? DEBUG.trip : groupAt(Math.floor(s / TRIP_SPAN)); // (a trip keeps EDGE_ROOM inside its group)
  return t && s >= t.a0 - margin && s <= t.e0 + margin ? t : null;
}

/** 0..1 at trail parameter z: how far the look has turned (the entry band f0..f1 up, the exit band x0..x1 down). */
export function tripAt(z) {
  const t = tripZone(z);
  if (!t) return 0;
  return z < t.x0 ? smoothstep(t.f0, t.f1, z) : 1 - smoothstep(t.x0, t.x1, z);
}

/** 0..1 at trail parameter z: how grown the mushrooms are (a0 to the gate up, whole to e, down to e0). */
export function tripRamp(z) {
  const t = tripZone(z);
  if (!t) return 0;
  return z < t.g ? smoothstep(t.a0, t.g, z) : z <= t.e ? 1 : 1 - smoothstep(t.e, t.e0, z);
}

/** How many times its smallest size a mushroom standing at z is drawn: 1 where the field begins, `grow` from the gate. */
export const mushroomScale = (z, grow = TRIP_GROW) => 1 + (grow - 1) * tripRamp(z);

/** 0..1 along the trail at z: how thick the field is (up to the gate, whole through the grove, TRACE, up to the exit, gone by e0). */
function along(t, z) {
  if (z <= t.a0 || z >= t.e0) return 0;
  if (z < t.g) return smoothstep(t.a0, t.g, z);
  if (z <= t.b) return 1;
  if (z < t.b1) return 1 - (1 - TRACE) * smoothstep(t.b, t.b1, z);
  if (z < t.x0) return TRACE;
  if (z <= t.e) return TRACE + (1 - TRACE) * smoothstep(t.x0, t.e, z);
  return 1 - smoothstep(t.e, t.e0, z);
}
/** 0..1 at z (no wobble, on the centre line): for the spores and the talk. */
export function fieldAlong(z) {
  const t = tripZone(z);
  return t ? along(t, z) : 0;
}

/**
 * 0..1: how thick the mushrooms are at (x, z). Its sides wander in and out (FIELD_WIDE to FIELD_EDGE, by WOBBLE
 * over about 60 m); offsets are taken at the same z (the trail parameter), never from nearestTrail. None on a burn's
 * char (a burn may lie in the grove or the zone, never in the field: the hard list): its few hope flowers stand alone.
 */
export function fieldAt(x, z) {
  const t = tripZone(z);
  if (!t) return 0;
  const a = along(t, z);
  if (a <= 0) return 0;
  const dx = trailDX(z);
  const off = Math.abs(x - trailX(z)) / Math.sqrt(1 + dx * dx);
  const w = WOBBLE * noise(z / 60, 3.5 + (x > trailX(z) ? 9 : 0));
  return a * (1 - smoothstep(FIELD_WIDE + w, FIELD_EDGE + w, off)) * (1 - burnAt(x, z));
}

/**
 * Where tripState says the player is: { trip (record or null), phase ('out' | 'field' | 'band' | 'grove' | 'zone' |
 * 'exit' | 'tail'), t (tripAt), ramp (tripRamp), field (fieldAlong) }. For main.js's chatter state in a later phase.
 */
export function tripState(z) {
  const trip = tripZone(z);
  if (!trip) return { trip: null, phase: 'out', t: 0, ramp: 0, field: 0 };
  const phase = z < trip.f0 ? 'field' : z < trip.f1 ? 'band' : z < trip.b ? 'grove' : z < trip.x0 ? 'zone' : z < trip.x1 ? 'exit' : 'tail';
  return { trip, phase, t: tripAt(z), ramp: tripRamp(z), field: along(trip, z) };
}

// --- phase 2: which look each tree wears (forest.js asks once, when its cell is made: fixed by where it stands) ------
// The giants (the owner: "as it switches to the low poly version they are HUGE mushrooms all around them"): a forest
// tree drawn as a mushroom on its own trunk's collider (forest.js keeps the tree's `pi`, so its solid is the tree's).
// Their shapes, for mushrooms.js and the clearance rule here (three-free):
export const GIANT_H = 0.85; // a canopy tree's giant: this much of the tree's height ...
export const GIANT_CAP = 0.75; // ... its cap this much of the crown's radius ...
export const GIANT_LOW = 0.62; // ... the cap's underside this far up it; the stalk is the trunk (trunkRadius)
export const BUSH_GIANT_H = 1.5; // a bush's: 1.5 times the bush (2 to 4 m), cap 0.45 of its crown, the stalk thicker (no collider: bushes are soft)
export const BUSH_GIANT_CAP = 0.45;
export const GIANT_TRACE = 1 / 12; // past the grove one tree in about twelve stays a giant, so the zone keeps its mark
export const CAP_FLOOR = 4.5; // m: a cap's underside over the tread (or within MUSH_CLEAR of it) is never lower: the camera (about 3 m) and a jump stay under it

/** 0..1 at z: the share of trees drawn as giants (up with the entry band, whole through the grove, a trace, the mirror at the exit). */
export function giantAt(z) {
  const t = tripZone(z);
  if (!t) return 0;
  if (z < t.f1) return smoothstep(t.f0, t.f1, z);
  if (z <= t.b) return 1;
  if (z < t.b1) return 1 - (1 - GIANT_TRACE) * smoothstep(t.b, t.b1, z);
  if (z < t.c0) return GIANT_TRACE;
  if (z < t.c) return GIANT_TRACE + (1 - GIANT_TRACE) * smoothstep(t.c0, t.c, z);
  if (z <= t.x0) return 1;
  return 1 - smoothstep(t.x0, t.x1, z);
}

/** A giant's numbers for a tree of metrics `m` (treemetrics.js row): { h (m tall at scale 1), cap (radius), low (underside), bush }. */
export function giantShape(m) {
  const bush = m.kind === 'bush';
  const h = m.height * (bush ? BUSH_GIANT_H : GIANT_H);
  return { h, cap: m.crownRadius * (bush ? BUSH_GIANT_CAP : GIANT_CAP), low: h * GIANT_LOW, bush };
}

/**
 * Can a tree of metrics `m` at `scale`, `ad` m from the tread's centre line (dirtDistance), be a giant? Its cap stays
 * MUSH_CLEAR off the tread, or (a canopy tree) its underside is CAP_FLOOR up. A brush run's bushes never are.
 */
export function giantFits(m, scale, ad) {
  if (m.name === 'brush') return false;
  const g = giantShape(m);
  if (g.cap * scale + MUSH_CLEAR < ad - TRAIL_HALF_WIDTH) return true;
  return !g.bush && g.low * scale >= CAP_FLOOR;
}

/**
 * How the tree at (x, z) is drawn: 0 as the launch style draws it, 1 in paper (Low-poly), 2 a giant mushroom. By a
 * hash of where it stands against the look's share (tripAt; only when `turn`: the launch look changes, Original) and
 * the giants' (giantAt): the same tree the same from anywhere, never by time. In the entry band one hash decides
 * both, so every tree that has turned there is a giant. A charred tree (`burnt`) is never a giant.
 */
export function treeLook(x, z, m, scale, ad, turn, burnt = false) {
  const look = turn ? tripAt(z) : 0;
  const giant = burnt ? 0 : giantAt(z);
  if (look <= 0 && giant <= 0) return 0;
  const u = hash2i(Math.floor(x * 16), Math.floor(z * 16), 6271) / 4294967296;
  if (u < giant && giantFits(m, scale, ad)) return 2;
  return u < look ? 1 : 0;
}

const _nt = { s: 0, d: 0 };
/**
 * The mushrooms of the cover's cell [x0, x0 + cell) x [z0, z0 + cell): [{ x, z, h (m tall), yaw, kind, tint }], from a
 * stream of the cell's own (nothing else in the cell moves). `density` the preset's cover density, `grow` the ramp's
 * top (TRIP_GROW, or ?tripscale). Each keeps its cap MUSH_CLEAR off the tread at its own size (fixed by where it
 * stands, never by time). groundcover.js then keeps them out of water, yards, landmarks and boulders (its `clear`).
 */
export function tripMushrooms(x0, z0, cell, { density = 1, grow = TRIP_GROW } = {}) {
  const out = [];
  const t = tripZone(z0 + cell / 2, cell);
  if (!t) return out;
  const peak = Math.max(along(t, z0), along(t, z0 + cell / 2), along(t, z0 + cell));
  if (peak <= 0) return out;
  const rng = makeRng(hash2i(Math.floor(x0 / cell), Math.floor(z0 / cell), SEED));
  const n = Math.round(MUSH_CELL * peak * density);
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    // they grow in clumps: two in three stand within a metre of the one before
    let x;
    let z;
    if (i > 0 && rng() < 0.66) {
      x = Math.min(x0 + cell - 0.01, Math.max(x0, cx + (rng() - 0.5) * 1.6));
      z = Math.min(z0 + cell - 0.01, Math.max(z0, cz + (rng() - 0.5) * 1.6));
    } else {
      x = x0 + rng() * cell;
      z = z0 + rng() * cell;
      if (rng() < VERGE) {
        const dx = trailDX(z);
        const xv = trailX(z) + (rng() < 0.5 ? -1 : 1) * (TRAIL_HALF_WIDTH + 0.25 + rng() * 2.2) * Math.sqrt(1 + dx * dx);
        if (xv >= x0 && xv < x0 + cell) x = xv;
      }
      cx = x;
      cz = z;
    }
    const keep = rng();
    const kind = Math.floor(rng() * MUSH_KINDS);
    const h0 = MUSH_H[0] + (MUSH_H[1] - MUSH_H[0]) * rng() ** 2;
    const yaw = rng() * Math.PI * 2;
    const tint = 0.85 + rng() * 0.3;
    if (keep >= fieldAt(x, z)) continue;
    const h = h0 * mushroomScale(z, grow);
    if (dirtDistance(x, z, nearestTrail(x, z, _nt)) - MUSH_CAP[kind] * h < TRAIL_HALF_WIDTH + MUSH_CLEAR) continue;
    out.push({ x, z, h, yaw, kind, tint });
  }
  return out;
}
