// Vistas: a mountain's far side opened up, so from the top of the descent you look down over open
// meadow slopes and see the trail itself winding away across the valley below.
//
// The owner (2026-12-01), with a photo of a rider at the edge of a grassy slope above a valley, a pale
// trail winding away in S-curves far below: "I want to make a spot like this.  Where you can see the
// trail curving way off into the distance.  Would we need a bit less trees and such to increase the
// draw distance this far?"
//
// Measured (docs/features/vista.md): from a mountain's first legs down, 30 to 40 m above the valley,
// the height field alone lets you see 20 to 39 of 56 points of the trail 100 to 650 m ahead, at every
// mountain; what hid them was the forest on the lower face and on the valley floor, the haze, and the
// ground shader losing the tread on far terrain tiles (terrain.js: fixed for everyone). So a vista
// changes no ground at all: it is a look, like a burnt forest.
//   * Where: the mountain in every third round of the place rotation (slot 2, then every VISTA_EVERY
//     slots: 2, 20, 38, ...), unless a Sidewinder took that slot. The first is about 1.3 km of trail in.
//   * What: no forest (treeDensity, land.js) over a corridor about the line the trail swings about
//     (sweepLine), from just before the lookout (`a`) to 620 m of z on (`b`): VISTA_FACE m either side
//     across the descent, VISTA_VALLEY over the valley floor, with ragged edges; the understory bare too
//     (hillBare). A few tall pines are planted (forest.js) just uphill of the first leg down, on the
//     side away from the view, so the valley is framed by them as in the photo. The haze thins while
//     the camera is on the crest, the face or at its foot (env.js VISTA_LIFT, vistaView).
//   * The record reads the place record (placeAt) and the trail's line only: it never samples the
//     ground or calls a landmark or sign function (forest.js keeps the pines off the landmarks' pads
//     and the signs, as it does every tree). Nothing on the tread moves: tests/vista.test.mjs.
// No three.js, no DOM (tests). land.js imports this file (treeDensity) and this file reads land.js at
// call time only: no top-level value may be computed from land.js.

// (the base* names: a picker reads the world with no editor section laid over it, land.js "Sections")
import { placeAt, slotType, baseTrailX as trailX, baseTrailDX as trailDX, baseNearestTrail as nearestTrail, sweepLine, PLACE_PERIOD, MTN_HALF } from './land.js';
import { hash2i, makeNoise2D, makeRng, smoothstep } from '../util.js';

export const VISTA_FIRST = 2; // the first vista's slot (the first mountain)
export const VISTA_EVERY = 18; // slots from one to the next: every third mountain (a mountain is every 6th slot)
export const VISTA_BEFORE = 40; // m of z before the lookout that the corridor begins (the crest's own clearing is before that)
export const VISTA_AFTER = 620; // m of z past the lookout that the corridor reaches (the valley floor, the pump track, on toward the stream)
export const VISTA_FADE = [30, 60]; // m of z over which it fades in before `a` and out after `b`
export const VISTA_FACE = 150; // m either side of the line that the descent's face is open (the zigzag swings 95 m either side)
export const VISTA_VALLEY = 120; // ... and the valley floor below it
const VISTA_EDGE = 45; // m over which the forest comes back beyond that (its edge wanders VISTA_WOBBLE m in and out)
const VISTA_WOBBLE = 15;
const VISTA_PINES = [0, 0]; // tall pines planted just uphill of the first leg down: NONE for now (6 to 9 popped: one relit 2% of the screen at once as the camera passed; docs/features/vista.md)
const PINE_OFF = [9, 22]; // m from the centre line (always on the side away from the valley)
const PINE_CLEAR = 7; // m from any leg of the trail, at the least
const LOOKOUT_CLEAR = 16; // m from the lookout's apex (its bench, fence and cairn are within 12)
const _nt = { s: 0, d: 0 };
const SEED = 61417;
const noise = makeNoise2D(SEED);

const recs = new Map();
let on = true;
/** Leave the vistas of both kinds out (tests/vista.test.mjs: the world without them), before anything has asked for one. */
export function setVistas(v) {
  if (recs.size || rolls.size) throw new Error('setVistas: a vista has already been laid out');
  on = !!v;
}

/** True if slot k holds a vista (its mountain is still a mountain: a Sidewinder may have taken it). */
export function isVistaSlot(k) {
  return on && k >= VISTA_FIRST && (k - VISTA_FIRST) % VISTA_EVERY === 0 && slotType(k) === 'mountain';
}

/**
 * The vista of slot k, or null: { kind: 'vista', k, s (the lookout: the top of the way down), a / b
 * (the corridor's z range, whole between them), foot (where the descent ends), side, top (m climbed),
 * level (the crest's height), lx / lz (the lookout), trees: [{ x, z, scale, u }] }.
 */
export function vistaAt(k) {
  if (recs.has(k)) return recs.get(k);
  let v = null;
  if (isVistaSlot(k)) {
    const p = placeAt(k);
    v = { kind: 'vista', k, s: p.s0, a: p.s0 - VISTA_BEFORE, b: p.s0 + VISTA_AFTER, foot: p.s0 + MTN_HALF, side: p.side, top: p.top, level: p.level, lx: p.lx, lz: p.lz, trees: [] };
    // the pines: along the first leg down (the lookout to the first hairpin below it, about 91 m of z), each on the side of
    // the trail away from the valley (whose normal points to -z: uphill, back toward the crest), PINE_OFF m out
    const rng = makeRng(hash2i(k, 7211, SEED));
    const n = VISTA_PINES[0] + Math.floor(rng() * (VISTA_PINES[1] - VISTA_PINES[0] + 1));
    for (let i = 0; i < n; i++) {
      const z = p.s0 + 18 + (62 * (i + 0.15 + 0.7 * rng())) / n;
      const dx = trailDX(z);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const off = (dx >= 0 ? 1 : -1) * (PINE_OFF[0] + (PINE_OFF[1] - PINE_OFF[0]) * rng()); // (-dx * inv * off < 0: toward -z)
      const tr = { x: trailX(z) + inv * off, z: z - dx * inv * off, scale: 1.12 + 0.3 * rng(), u: rng() * 0.75 };
      // clear of every leg of the zigzag (the crest's is just uphill) and of the lookout's bench and fence
      if (Math.abs(nearestTrail(tr.x, tr.z, _nt).d) < PINE_CLEAR || Math.hypot(tr.x - p.lx, tr.z - p.lz) < LOOKOUT_CLEAR) continue;
      v.trees.push(tr);
    }
  }
  recs.set(k, v);
  if (recs.size > 64) recs.delete(recs.keys().next().value);
  return v;
}

/** The vista whose corridor (with `margin` m more either end, beyond its fades) covers z, or null. */
export function vistaNear(z, margin = 0) {
  const k0 = Math.floor((z - VISTA_AFTER - VISTA_FADE[1] - margin) / PLACE_PERIOD);
  const k1 = Math.ceil((z + VISTA_BEFORE + VISTA_FADE[0] + margin) / PLACE_PERIOD);
  for (let k = Math.max(VISTA_FIRST, k0); k <= k1; k++) {
    if ((k - VISTA_FIRST) % VISTA_EVERY !== 0) continue;
    const v = vistaAt(k);
    if (v && z > v.a - VISTA_FADE[0] - margin && z < v.b + VISTA_FADE[1] + margin) return v;
  }
  return null;
}

/** Each vista whose lookout `s` lies in [s0, s1), in order. */
export function trailVistas(s0, s1, out = []) {
  for (let k = Math.max(VISTA_FIRST, Math.ceil((s0 - 40) / PLACE_PERIOD)); k * PLACE_PERIOD - 40 < s1; k++) {
    if ((k - VISTA_FIRST) % VISTA_EVERY !== 0) continue;
    const v = vistaAt(k);
    if (v && v.s >= s0 && v.s < s1) out.push(v);
  }
  return out;
}

/** How far the corridor reaches either side of the line at z (m): the face's width, narrowing to the valley's past the foot. */
function halfWidth(v, z) {
  return VISTA_FACE + (VISTA_VALLEY - VISTA_FACE) * smoothstep(v.foot - 20, v.foot + 50, z);
}

/** 0..1 how much forest a vista of either kind leaves at (x, z): 0 across its corridor, 1 away from it (land.js treeDensity multiplies by it). */
export function vistaOpen(x, z) {
  return valleyOpen(x, z) * rollOpen(x, z);
}
function valleyOpen(x, z) {
  const v = vistaNear(z);
  if (!v) return 1;
  const along = smoothstep(v.a - VISTA_FADE[0], v.a, z) * (1 - smoothstep(v.b, v.b + VISTA_FADE[1], z));
  if (along <= 0) return 1;
  const edge = halfWidth(v, z) + VISTA_WOBBLE * noise(x / 41, z / 41 + 3.7);
  return 1 - along * (1 - smoothstep(edge, edge + VISTA_EDGE, Math.abs(x - sweepLine(z))));
}

/** 0..1 how much (x, z) is up where the view is: the crest, the face and its foot (env.js thins the haze there). */
export function vistaView(x, z) {
  const v = vistaNear(z);
  if (!v) return 0;
  const along = smoothstep(v.s - 70, v.s - 20, z) * (1 - smoothstep(v.foot + 30, v.foot + 130, z));
  return along > 0 ? along * (1 - smoothstep(VISTA_FACE + 10, VISTA_FACE + 90, Math.abs(x - sweepLine(z)))) : 0;
}

/** The pines vistas plant (forest.js) with x in [x0, x1) and z in [z0, z1): { x, z, scale, u }. */
export function vistaTreesIn(x0, z0, x1, z1, out = []) {
  const v = vistaNear((z0 + z1) / 2, 200);
  if (v) for (const tr of v.trees) if (tr.x >= x0 && tr.x < x1 && tr.z >= z0 && tr.z < z1) out.push(tr);
  return out;
}

// --- Long views: the second kind of vista ------------------------------------------------------
// The owner (2026-12-01), after the first: "it is great. 1. Try another one where you can see it going for a long distance in
// front of you curling and rolling over the hills like the photo I sent." (the photo: a wide pale trail curving away over rolling
// green hills to the horizon, blue haze, a few pines). docs/features/vista.md, "Long views".
// Measured first (docs/features/vista.md): the land already rolls along the trail (its lie climbs and falls 8 to 15 m within a few
// hundred metres); what lets you see the trail rise and fall over it for a kilometre and more is being high above it: from a
// mountain's first legs down the land alone shows the trail at 16 to 42 of 53 points 100 to 1400 m ahead, in runs (the faces
// toward you; the dips behind crests hidden). Reshaping the land in the dry stretches there are (a few hundred metres between
// water, pump tracks and the next mountain) moved that by a point or two. So a long view, like the first kind, changes no ground:
//   * Where: the mountain of slot ROLL_FIRST and every ROLL_EVERY slots after (26, 44, 62, ...: never a first-kind vista's slot,
//     2, 20, 38, ...), unless a Sidewinder took it.
//   * What: no forest over a corridor ROLL_AFTER m long past the lookout, ROLL_FACE m either side of the line down the face and
//     ROLL_WIDE m across the land beyond (so from the way down no edge of the drawn forest, 340 m on High, is in the picture: the
//     open land runs into the haze); the haze thins further than on the first kind (env.js ROLL_LIFT) and the ground is drawn out
//     to 1500 m instead of 520 (terrain.js, rollFar) while the camera is in it; far off, the tread widens with distance
//     (terrain.js) so the trail reads as a ribbon a kilometre away.
// The record reads the place record and the trail's line only, like the first kind.

export const ROLL_FIRST = 26; // the first long view's slot (a mountain: three after the second vista's)
export const ROLL_EVERY = 18; // slots from one to the next (every third mountain, between the first kind's)
export const ROLL_BEFORE = 40; // m of z before the lookout that the corridor begins
export const ROLL_AFTER = 1450; // m of z past the lookout that it reaches (the haze is thin only to ROLL_HAZE_END before that)
export const ROLL_FADE = [30, 80]; // m of z over which it fades in before `a` and out after `b`
export const ROLL_FACE = 540; // m either side of the line that the face is open (the zigzag swings 95: from anywhere on it no tree within 340 m, where trees stop being drawn, so none pops in in thin haze) ...
export const ROLL_WIDE = 540; // ... and the land beyond its foot
export const ROLL_HAZE_END = [520, 400]; // m of z before `b` over which the haze comes back (more than Ultra's 400 m tree range: the forest ahead enters it in the haze)
const ROLL_EDGE = 60; // m over which the forest comes back beyond that (its edge wanders ROLL_WOBBLE m in and out)
const ROLL_WOBBLE = 25;

const rolls = new Map();
/** True if slot k holds a long view. */
export function isRollSlot(k) {
  return on && k >= ROLL_FIRST && (k - ROLL_FIRST) % ROLL_EVERY === 0 && slotType(k) === 'mountain';
}
/** The long view of slot k, or null: { kind: 'longview', k, s (the lookout), a / b (the corridor's z range), foot, side, top, level, lx / lz }. */
export function rollAt(k) {
  if (rolls.has(k)) return rolls.get(k);
  let v = null;
  if (isRollSlot(k)) {
    const p = placeAt(k);
    v = { kind: 'longview', k, s: p.s0, a: p.s0 - ROLL_BEFORE, b: p.s0 + ROLL_AFTER, foot: p.s0 + MTN_HALF, side: p.side, top: p.top, level: p.level, lx: p.lx, lz: p.lz };
  }
  rolls.set(k, v);
  if (rolls.size > 64) rolls.delete(rolls.keys().next().value);
  return v;
}
/** The long view whose corridor (with `margin` m more either end, beyond its fades) covers z, or null. */
export function rollNear(z, margin = 0) {
  const k0 = Math.floor((z - ROLL_AFTER - ROLL_FADE[1] - margin) / PLACE_PERIOD);
  const k1 = Math.ceil((z + ROLL_BEFORE + ROLL_FADE[0] + margin) / PLACE_PERIOD);
  for (let k = Math.max(ROLL_FIRST, k0); k <= k1; k++) {
    if ((k - ROLL_FIRST) % ROLL_EVERY !== 0) continue;
    const v = rollAt(k);
    if (v && z > v.a - ROLL_FADE[0] - margin && z < v.b + ROLL_FADE[1] + margin) return v;
  }
  return null;
}
/** Each long view whose lookout `s` lies in [s0, s1), in order. */
export function trailRollVistas(s0, s1, out = []) {
  for (let k = Math.max(ROLL_FIRST, Math.ceil((s0 - 40) / PLACE_PERIOD)); k * PLACE_PERIOD - 40 < s1; k++) {
    if ((k - ROLL_FIRST) % ROLL_EVERY !== 0) continue;
    const v = rollAt(k);
    if (v && v.s >= s0 && v.s < s1) out.push(v);
  }
  return out;
}
/** How far a long view's corridor reaches either side of the line at z (m): the face's width, widening to the land's past the foot. */
function rollWidth(v, z) {
  return ROLL_FACE + (ROLL_WIDE - ROLL_FACE) * smoothstep(v.foot - 20, v.foot + 150, z);
}
/** 0..1 how much forest a long view leaves at (x, z) (vistaOpen multiplies it in). */
function rollOpen(x, z) {
  const v = rollNear(z);
  if (!v) return 1;
  const along = smoothstep(v.a - ROLL_FADE[0], v.a, z) * (1 - smoothstep(v.b, v.b + ROLL_FADE[1], z));
  if (along <= 0) return 1;
  const edge = rollWidth(v, z) + ROLL_WOBBLE * noise(x / 67, z / 67 + 9.1);
  return 1 - along * (1 - smoothstep(edge, edge + ROLL_EDGE, Math.abs(x - sweepLine(z))));
}
/** 0..1 how much (x, z) is in a long view, for the haze (env.js): from the crest to the corridor's far end, inside it. */
export function rollView(x, z) {
  const v = rollNear(z);
  if (!v) return 0;
  const along = smoothstep(v.s - 40, v.s, z) * (1 - smoothstep(v.b - ROLL_HAZE_END[0], v.b - ROLL_HAZE_END[1], z));
  const w = rollWidth(v, z);
  return along > 0 ? along * (1 - smoothstep(w + 10, w + 90, Math.abs(x - sweepLine(z)))) : 0;
}
/**
 * 0..1 how far out the ground is drawn with the camera at z (terrain.js: 520 m at 0, its far view at 1). It grows over the climb
 * to the crest, before the haze thins (rollView), and shrinks only once the haze is back: the end of the ground stays in the haze.
 * (Grown a few tiles at a time: the terrain builds one a frame.)
 */
export function rollFar(z) {
  const v = rollNear(z, 300);
  if (!v) return 0;
  return smoothstep(v.s - 260, v.s - 60, z) * (1 - smoothstep(v.b - ROLL_HAZE_END[1] + 20, v.b - ROLL_HAZE_END[1] + 220, z));
}
