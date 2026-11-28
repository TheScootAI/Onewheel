// Analytic description of the land: the trail centreline, the height field and the
// "biome" fields that drive vegetation. Everything here is a pure function of world
// position so physics, meshing and object placement all agree and the world is endless.

import { makeNoise2D, makeRng, hash2i, smoothstep } from '../util.js';

const SEED = 20261;
const nA = makeNoise2D(SEED + 1);
const nB = makeNoise2D(SEED + 2);
const nC = makeNoise2D(SEED + 3);
const nD = makeNoise2D(SEED + 4);
const nBiome = makeNoise2D(SEED + 5);
const nDens = makeNoise2D(SEED + 6);

export const TRAIL_HALF_WIDTH = 0.8; // packed dirt half width (m)
const TREAD_DISH = 0.05; // the tread is this much lower along its centre line
const TRAIL_BLEND = 8; // distance over which the bench cut blends back to natural ground

// --- Trail centreline: x = trailX(z). Sum of incommensurate sines gives an endless,
// never-repeating singletrack that wanders but always makes forward progress in +z.
const TA = [38, 18, 6, 1.6];
const TK = [0.0117, 0.0271, 0.0613, 0.131];
const TP = [0.5, 2.1, 4.0, 1.0];

export function trailX(z) {
  return (
    TA[0] * Math.sin(z * TK[0] + TP[0]) +
    TA[1] * Math.sin(z * TK[1] + TP[1]) +
    TA[2] * Math.sin(z * TK[2] + TP[2]) +
    TA[3] * Math.sin(z * TK[3] + TP[3])
  );
}
export function trailDX(z) {
  return (
    TA[0] * TK[0] * Math.cos(z * TK[0] + TP[0]) +
    TA[1] * TK[1] * Math.cos(z * TK[1] + TP[1]) +
    TA[2] * TK[2] * Math.cos(z * TK[2] + TP[2]) +
    TA[3] * TK[3] * Math.cos(z * TK[3] + TP[3])
  );
}
/** Heading (radians, 0 = +z, positive toward +x) of the trail at parameter z. */
export function trailHeading(z) {
  return Math.atan(trailDX(z));
}

/**
 * Closest point on the trail to (x, z). Writes s (the trail parameter = z of the
 * closest centreline point) and d (signed lateral distance, + to the +x side).
 */
export function nearestTrail(x, z, out) {
  let s = z;
  const dx0 = x - trailX(z);
  if (Math.abs(dx0) > 130) {
    out.s = z;
    out.d = dx0 * 0.6;
    return out;
  }
  for (let i = 0; i < 3; i++) {
    const f = trailX(s);
    const fp = trailDX(s);
    s -= (s - z + fp * (f - x)) / (1 + fp * fp);
  }
  const ex = x - trailX(s);
  const ez = z - s;
  const dist = Math.sqrt(ex * ex + ez * ez);
  out.s = s;
  out.d = ex >= 0 ? dist : -dist;
  return out;
}

// --- Places -----------------------------------------------------------------------
// Somewhere to arrive at, every PLACE_PERIOD metres of trail, in a fixed rotation: a
// meadow to ride out into, a lake the trail skirts, ... Each is a small record of numbers;
// the height field, the vegetation fields, the water mesh and the physics all read the
// same record, so they agree (see "One world function" in CLAUDE.md).
export const PLACE_PERIOD = 520; // must exceed twice the reach of the largest place (lake half length + WATER_REACH)
const PLACE_ORDER = ['meadow', 'stream', 'lake', 'cabin', 'river'];
const places = new Map();
const win = (s, s0, half, ramp) => 1 - smoothstep(half, half + ramp, Math.abs(s - s0));

function makePlace(k) {
  if (k < 1) return null; // nothing before the first slot: the start is plain forest
  const rng = makeRng(hash2i(k, 4517, SEED));
  const type = PLACE_ORDER[(k - 1) % PLACE_ORDER.length];
  const s0 = k * PLACE_PERIOD + (rng() - 0.5) * 60;
  const p = { k, type, s0, side: rng() < 0.5 ? -1 : 1, level: smoothBase(s0), seed: rng() * 100 };
  if (type === 'meadow') {
    p.half = 85 + rng() * 35; // along the trail
    p.radius = 55 + rng() * 30; // either side of it
  } else if (type === 'lake') {
    p.half = 75 + rng() * 25;
    p.width = 32 + rng() * 12; // at its widest
    p.gap = 5.5; // trail centre to the water's edge
    p.flat = [p.half, 70]; // the trail runs level along the shore: [half length, ramp]
    p.water = p.level - 0.8; // water surface
    p.depth = 1.6;
  } else if (type === 'stream' || type === 'river') {
    // Running water crosses the trail, which goes over on a bridge. Its course is a wavy
    // line in world space, z = s0 + amp * sin((x - x0) / wave): it crosses at (x0, s0).
    const river = type === 'river';
    p.x0 = trailX(s0);
    p.w = river ? 4.5 + rng() * 2 : 0.9 + rng() * 0.5; // half width
    p.amp = river ? 9 + rng() * 6 : 3 + rng() * 3;
    p.wave = river ? 65 + rng() * 25 : 24 + rng() * 10;
    p.flat = [river ? 16 : 9, 45];
    p.half = p.flat[0];
    p.water = p.level - (river ? 1.3 : 0.7); // at the crossing; further off it follows the lie of the land
    p.depth = river ? 1.4 : 0.45;
  } else if (type === 'cabin') {
    // A log cabin in a clearing, set back from the trail and facing it, on a levelled pad.
    const dx = trailDX(s0);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const off = p.side * (12 + rng() * 3);
    p.cx = trailX(s0) + inv * off;
    p.cz = s0 - dx * inv * off;
    p.yaw = Math.atan2(-p.side * inv, p.side * dx * inv); // its front (+z of the cabin) looks at the trail
    p.w = 6.2; // along the front
    p.d = 4.6; // front to back
    p.flat = [14, 40];
    p.half = 14;
  }
  return p;
}
/** The place in slot k (see PLACE_PERIOD), or null. Read-only. */
export function placeAt(k) {
  let p = places.get(k);
  if (p === undefined) {
    p = makePlace(k);
    places.set(k, p);
    if (places.size > 64) places.delete(places.keys().next().value);
  }
  return p;
}
/** The place whose slot covers trail parameter s (or world z: near the trail they agree to a few metres). */
const placeNear = (s) => placeAt(Math.round(s / PLACE_PERIOD));
/** Every place with its centre in [s0, s1). */
export function trailPlaces(s0, s1, out = []) {
  for (let k = Math.ceil(s0 / PLACE_PERIOD - 0.5); ; k++) {
    const p = placeAt(k);
    if (p && p.s0 >= s1) break;
    if (k * PLACE_PERIOD - 40 >= s1) break;
    if (p && p.s0 >= s0) out.push(p);
  }
  return out;
}
/**
 * 1 on ordinary trail, 0 where the tread has been levelled for a place (beside water):
 * no rollers, kickers, drops, rocks or roots there. A meadow keeps them all.
 */
function ordinary(s) {
  const p = placeNear(s);
  return p && p.flat ? 1 - win(s, p.s0, p.flat[0] + 10, 30) : 1;
}

/**
 * Offset of (x, z) from the trail, measured at the same z and scaled to metres across the
 * trail. Unlike nearestTrail it is single-valued and continuous everywhere (the nearest
 * point jumps on the inside of a bend), so shapes tens of metres wide are built on it.
 */
function offTrail(x, z) {
  const dx = trailDX(z);
  return (x - trailX(z)) / Math.sqrt(1 + dx * dx);
}
const WATER_REACH = 90; // how far from a shore the ground is still shaped by the water
const BERM = 0.06; // the grade at which land starts to fall away from a shore
/**
 * Water. Returns the signed distance to the nearest shoreline in metres (negative in the
 * water, Infinity when there is none about); if `out` is given also writes out.level (the
 * water surface) and out.depth (the deepest the bed goes).
 */
export function waterAt(x, z, out) {
  const p = placeNear(z);
  if (!p || p.water === undefined) return Infinity;
  if (p.type === 'lake') {
    if (Math.abs(z - p.s0) > p.half + WATER_REACH) return Infinity;
    if (out) {
      out.level = p.water;
      out.depth = p.depth;
    }
    const a = (z - p.s0) / p.half;
    const dd = offTrail(x, z) * p.side;
    // beyond either end: the distance to the tip of the lens
    if (a <= -1 || a >= 1) return Math.hypot(Math.abs(z - p.s0) - p.half, dd - p.gap);
    // a lens along the trail: the near shore keeps `gap` from the tread, the far shore bulges out
    const far = p.gap + p.width * Math.sqrt(1 - a * a) * (0.8 + 0.2 * nC(z / 31, p.seed));
    return Math.max(p.gap - dd, dd - far);
  }
  // stream or river
  const zc = p.s0 + p.amp * Math.sin((x - p.x0) / p.wave);
  const sd = Math.abs(z - zc) - p.w;
  if (sd > WATER_REACH) return Infinity;
  if (out) {
    // level where the trail crosses, then following the big shapes of the land so the
    // water is never left in a trench or up on a dyke a long way from the trail
    const far = smoothstep(30, 110, Math.abs(x - p.x0));
    out.level = p.water + (far > 0 ? (bigHills(x, zc) - bigHills(p.x0, p.s0)) * far : 0);
    out.depth = p.depth;
  }
  return sd;
}

/** Distance from (x, z) to the middle of the cabin of the place here, or Infinity. */
export function cabinDistance(x, z) {
  const p = placeNear(z);
  return p && p.type === 'cabin' ? Math.hypot(x - p.cx, z - p.cz) : Infinity;
}
/** Each cabin whose place lies in [s0, s1): the place record (cx, cz, yaw, w, d, level). */
export function trailCabins(s0, s1, out = []) {
  for (const p of trailPlaces(s0, s1)) if (p.type === 'cabin') out.push(p);
  return out;
}

// A bridge carries the tread over running water: the span is wherever the water has cut
// the ground away from under the trail. The deck is the tread's own height.
export const BRIDGE_HALF_WIDTH = 1.25;
const BRIDGE_RAMP = 1;
function bridgeOf(p) {
  if (p.bridge === undefined) {
    p.bridge = null;
    if (p.type === 'stream' || p.type === 'river') {
      let a = Infinity;
      let b = -Infinity;
      // the water crosses at an angle, so look across the whole width of the deck
      for (let s = p.s0 - 60; s <= p.s0 + 60; s += 0.25) {
        const dx = trailDX(s);
        const inv = 1 / Math.sqrt(1 + dx * dx);
        for (let d = -BRIDGE_HALF_WIDTH; d <= BRIDGE_HALF_WIDTH; d += BRIDGE_HALF_WIDTH / 2) {
          if (groundHeight(trailX(s) + inv * d, s - dx * inv * d) < trailHeight(s) - 0.2) {
            a = Math.min(a, s);
            b = Math.max(b, s);
          }
        }
      }
      if (b > a) p.bridge = { place: p, sA: a - 0.5, sB: b + 0.5 };
    }
  }
  return p.bridge;
}
/** Each bridge whose place lies in [s0, s1): { place, sA, sB } (trail parameters of its two ends). */
export function trailBridges(s0, s1, out = []) {
  for (const p of trailPlaces(s0, s1)) if (bridgeOf(p)) out.push(p.bridge);
  return out;
}
const _snt = { s: 0, d: 0 };
/**
 * What a wheel rides on: the ground, or a bridge deck where there is one. Same contract
 * as groundHeight (out.h, out.d, out.s). Meshes use groundHeight; only things that
 * travel on the surface use this.
 */
export function surfaceHeight(x, z, out) {
  const o = out || _snt;
  const h = groundHeight(x, z, o);
  const p = placeNear(z);
  if (p && p.flat && p.type !== 'lake' && Math.abs(o.d) < BRIDGE_HALF_WIDTH) {
    const br = bridgeOf(p);
    if (br && o.s > br.sA - BRIDGE_RAMP && o.s < br.sB + BRIDGE_RAMP) {
      // The deck keeps the tread's slight dish and eases into the ground over the last
      // BRIDGE_RAMP metres at each end: the surface must never step along the trail (the
      // board treats a step up as a launch).
      const deck = trailHeight(o.s) - TREAD_DISH * (1 - smoothstep(0.0, TRAIL_HALF_WIDTH, Math.abs(o.d)));
      if (deck > h) {
        const on = smoothstep(0, BRIDGE_RAMP, Math.min(o.s - (br.sA - BRIDGE_RAMP), br.sB + BRIDGE_RAMP - o.s));
        const y = h + (deck - h) * on;
        if (out) out.h = y;
        return y;
      }
    }
  }
  return h;
}

// --- Height field ---------------------------------------------------------------

/** Only the biggest shapes of the land (what a river would follow). */
function bigHills(x, z) {
  return 12 * nA(x / 430, z / 430) + 4.2 * nB(x / 175, z / 175);
}
/** Large rolling hills. Smooth enough for the trail to follow. */
function baseHeight(x, z) {
  return 12 * nA(x / 430, z / 430) + 4.2 * nB(x / 175, z / 175) + 1.3 * nC(x / 62, z / 62);
}
/** Natural ground roughness that the trail bed is cut through. */
function detailHeight(x, z) {
  return 0.75 * nD(x / 23, z / 23) + 0.22 * nC(x / 6.3 + 40, z / 6.3) + 0.05 * nD(x / 1.7 + 9, z / 1.7);
}

// The trail's own elevation profile: the hills low-passed along the trail so the
// tread is graded like a built path, plus rollers / pump bumps in places.
const PROFILE_STEP = 1;
const PROFILE_BLOCK = 256;
const profileBlocks = new Map();

const PROFILE_W = [0.03, 0.07, 0.12, 0.17, 0.22, 0.17, 0.12, 0.07, 0.03];

// Where the profile features sit. One function each, shared by the profile itself and by
// the code that keeps rocks off the ramps and lays a log on each drop's lip.
const ROLLER_LENGTH = 8.5;
const KICKER_PERIOD = 31;
const KICKER_LENGTH = 4.6;
const DROP_PERIOD = 53; // one ledge per period in the stretches that have them
const DROP_CLIMB = 30; // metres of gentle climb up to the ledge
const DROP_LIP = 33; // offset of the lip within the period; the fall takes the next metre
const DROP_HEIGHT = 0.8;
const mod = (s, m) => ((s % m) + m) % m;
const rollerGate = (s) => smoothstep(0.35, 0.6, nB(s / 140, 77.7)) * ordinary(s);
const kickerGate = (s) => smoothstep(0.38, 0.52, nC(s / 95, 12.3)) * (1 - rollerGate(s)) * ordinary(s);
// the gate is read at the lip, so one whole climb + ledge shares a single height
const dropGate = (s) => {
  const lip = Math.floor(s / DROP_PERIOD) * DROP_PERIOD + DROP_LIP;
  const size = 0.62 + 0.38 * (hash2i(Math.floor(s / DROP_PERIOD), 77, SEED) / 4294967296); // ledges of 0.5 to 0.8 m
  return size * smoothstep(-0.05, 0.2, nD(lip / 120, 17.9)) * (1 - smoothstep(0, 0.3, kickerGate(lip) + rollerGate(lip))) * (ordinary(lip) === 1 && ordinary(lip - DROP_CLIMB) === 1 ? 1 : 0);
};

/** The hills low-passed along the trail (+-40 m): what the tread would be with nothing built on it. */
function smoothBase(s) {
  let h = 0;
  for (let i = -4; i <= 4; i++) {
    const q = s + i * 10;
    h += PROFILE_W[i + 4] * baseHeight(trailX(q), q);
  }
  return h;
}

function rawProfile(s) {
  // 9-tap smoothing window along the trail: the tread is graded like a built path,
  // cutting through rises and filling dips instead of following every bump.
  let h = smoothBase(s);
  // beside water the tread runs level
  const place = placeNear(s);
  if (place && place.flat) h += (place.level - h) * win(s, place.s0, place.flat[0], place.flat[1]);
  // Rollers: sections of rhythmic bumps you can pump or pop off at speed.
  const gate = rollerGate(s);
  h += gate * 0.26 * (0.5 - 0.5 * Math.cos((s * Math.PI * 2) / ROLLER_LENGTH));
  // Kickers: a ramp with a real lip every ~31 m in some stretches. Carry speed and you fly.
  const kg = kickerGate(s);
  const kp = mod(s, KICKER_PERIOD);
  if (kg > 0 && kp < KICKER_LENGTH) h += kg * 0.44 * (kp < 3.4 ? Math.pow(kp / 3.4, 1.6) : 1 - (kp - 3.4) / 1.2);
  // Drops: the tread climbs gently for 30 m, runs level, then falls off a ledge within a
  // metre. Roll off it with speed and the ground is gone from under the wheel.
  const dg = dropGate(s);
  if (dg > 0) {
    const dp = mod(s, DROP_PERIOD);
    h += dg * DROP_HEIGHT * (dp < DROP_CLIMB ? smoothstep(0, DROP_CLIMB, dp) : dp <= DROP_LIP ? 1 : Math.max(0, 1 - (dp - DROP_LIP)));
  }
  return h;
}
function profileBlock(bi) {
  let b = profileBlocks.get(bi);
  if (!b) {
    b = new Float32Array(PROFILE_BLOCK + 3);
    const s0 = bi * PROFILE_BLOCK * PROFILE_STEP;
    for (let i = 0; i < PROFILE_BLOCK + 3; i++) b[i] = rawProfile(s0 + (i - 1) * PROFILE_STEP);
    profileBlocks.set(bi, b);
    if (profileBlocks.size > 64) profileBlocks.delete(profileBlocks.keys().next().value);
  }
  return b;
}
/** Trail tread elevation at trail parameter s (Catmull-Rom through cached samples). */
export function trailHeight(s) {
  const u = s / PROFILE_STEP;
  const iu = Math.floor(u);
  const bi = Math.floor(iu / PROFILE_BLOCK);
  const b = profileBlock(bi);
  const i = iu - bi * PROFILE_BLOCK + 1;
  const t = u - iu;
  const p0 = b[i - 1];
  const p1 = b[i];
  const p2 = b[i + 1];
  const p3 = b[i + 2];
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

const _s = { s: 0, d: 0 };
const _wat = { level: 0, depth: 0 };
/**
 * Sample the ground. Returns height; if `out` is given also writes
 * out.h, out.d (signed distance to trail centre), out.s (trail parameter).
 */
export function groundHeight(x, z, out) {
  const nt = nearestTrail(x, z, _s);
  const ad = Math.abs(nt.d);
  let h;
  if (ad >= TRAIL_BLEND) {
    h = baseHeight(x, z) + detailHeight(x, z);
  } else {
    const th = trailHeight(nt.s);
    // slightly dished tread with a soft shoulder
    const tread = th - TREAD_DISH * (1 - smoothstep(0.0, TRAIL_HALF_WIDTH, ad)) + 0.035 * nD(x / 0.9, z / 0.9) * smoothstep(0.5, 1.4, ad);
    if (ad <= TRAIL_HALF_WIDTH + 0.15) {
      h = tread;
    } else {
      const w = smoothstep(TRAIL_HALF_WIDTH + 0.15, TRAIL_BLEND, ad);
      h = tread + (baseHeight(x, z) + detailHeight(x, z) - tread) * w;
    }
  }
  // water: the bed slopes down from the shore, the bank slopes up from it, and low ground
  // around it is raised to a lip so the surface never floats above its surroundings
  // a cabin stands on a level pad at the height of the tread
  const cd = cabinDistance(x, z);
  if (cd < 11) h += (placeNear(z).level - h) * (1 - smoothstep(5.5, 11, cd));
  // water: the bed slopes down from the shore and the bank up from it; ground that would
  // lie below the surface nearby is built up into a rim the land falls away from gently,
  // so the water always sits in a basin
  const sd = waterAt(x, z, _wat);
  if (sd < WATER_REACH) {
    const rim = _wat.level + 0.15;
    if (sd <= 0) h = Math.max(rim + 0.45 * sd, _wat.level - _wat.depth); // the bed, cut or filled
    else h = Math.min(h, rim + 0.6 * sd);
    // (the land falls away from the rim gently at first, then faster: by WATER_REACH the
    // support is far below any real ground, so nothing steps where it ends)
    if (sd > 1.5) h = Math.max(h, rim - BERM * (sd - 1.5) - 0.004 * (sd - 1.5) * (sd - 1.5));
    else if (sd > 0) h = Math.max(h, rim);
  }
  if (out) {
    out.h = h;
    out.d = nt.d;
    out.s = nt.s;
  }
  return h;
}

// --- Things on the tread ------------------------------------------------------------
// Rocks and root mats lying on the trail. They are far too small for the terrain mesh
// (1 m vertices) so they are NOT part of groundHeight(): physics adds obstacleAt() on top
// of it and groundcover.js places a scanned rock or root mat on each one. Both read the
// same list, so what you see is what the wheel hits.

const OB_SEG = 7; // at most one obstacle per 7 m of trail
const obstacles = new Map();

function makeObstacle(k) {
  const rng = makeRng(hash2i(k, 911, SEED));
  const s = (k + 0.15 + 0.7 * rng()) * OB_SEG;
  // rock gardens: long stretches where nearly every slot is filled, sparse elsewhere
  const rocky = smoothstep(0.15, 0.45, nC(s / 170, 55.5));
  if (rng() > 0.2 + 0.6 * rocky) return null;
  if (s > -12 && s < 14) return null; // a clean start
  if (ordinary(s) < 1) return null; // and nothing to trip over at a place
  // keep the ramps, lips and landings clear
  if (kickerGate(s) > 0 && mod(s + 3, KICKER_PERIOD) < KICKER_LENGTH + 9) return null;
  if (dropGate(s) > 0 && mod(s - (DROP_LIP - 7), DROP_PERIOD) < 18) return null;
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const root = rng() < 0.42;
  // a = half length along the trail, b = half width across it, d = offset from the centre line
  const h = root ? 0.06 + rng() * 0.04 : 0.09 + rng() * 0.09;
  const a = root ? 0.36 + rng() * 0.1 : 0.22 + rng() * 0.12;
  const b = root ? 0.95 : 0.24 + rng() * 0.14;
  const d = root ? (rng() - 0.5) * 0.3 : (rng() * 2 - 1) * 0.5;
  const yaw = Math.atan(dx) + (root ? (rng() - 0.5) * 0.6 : rng() * Math.PI);
  return { k, type: root ? 'root' : 'rock', s, x: trailX(s) + inv * d, z: s - dx * inv * d, yaw, sin: Math.sin(yaw), cos: Math.cos(yaw), h, a, b, variant: rng() };
}
function obstacle(k) {
  let o = obstacles.get(k);
  if (o === undefined) {
    o = makeObstacle(k);
    obstacles.set(k, o);
    if (obstacles.size > 600) obstacles.delete(obstacles.keys().next().value);
  }
  return o;
}

/** Every rock / root mat whose trail parameter lies in [s0, s1). Read-only objects. */
export function trailObstacles(s0, s1, out = []) {
  for (let k = Math.floor(s0 / OB_SEG); k * OB_SEG < s1; k++) {
    const o = obstacle(k);
    if (o && o.s >= s0 && o.s < s1) out.push(o);
  }
  return out;
}

/**
 * Height of the rock or root under (x, z) above the ground, 0 almost everywhere.
 * If `out` is given and something is there, out.ob is the obstacle.
 */
export function obstacleAt(x, z, out) {
  let best = 0;
  for (let k = Math.floor((z - 1.5) / OB_SEG), k1 = Math.floor((z + 1.5) / OB_SEG); k <= k1; k++) {
    const o = obstacle(k);
    if (!o) continue;
    const ex = x - o.x;
    const ez = z - o.z;
    const u = (ex * o.sin + ez * o.cos) / o.a; // along the obstacle
    const w = (ex * o.cos - ez * o.sin) / o.b; // across it
    if (u <= -1 || u >= 1 || w <= -1 || w >= 1) continue;
    // rocks are domes; root mats are a flat-topped strip right across the tread
    const y = o.h * (1 - u * u) * (o.type === 'root' ? 1 - w * w * w * w : 1 - w * w);
    if (y > best) {
      best = y;
      if (out) out.ob = o;
    }
  }
  return best;
}

/** Each drop whose lip lies in [s0, s1): { s (the lip), h (how far the tread falls) }. */
export function trailDrops(s0, s1, out = []) {
  for (let k = Math.floor((s0 - DROP_LIP) / DROP_PERIOD); ; k++) {
    const s = k * DROP_PERIOD + DROP_LIP;
    if (s >= s1) break;
    const h = dropGate(s) * DROP_HEIGHT;
    if (s >= s0 && h > 0.05) out.push({ s, h });
  }
  return out;
}

// --- Vegetation fields ------------------------------------------------------------

/** -1..1: negative = conifer stands, positive = broadleaf / aspen groves. */
export function biome(x, z) {
  return nBiome(x / 310, z / 310) + 0.25 * nBiome(x / 90 + 50, z / 90);
}
/** 0..1 tree density; low values are sunny clearings / meadows. */
export function treeDensity(x, z) {
  const v = nDens(x / 120, z / 120) * 0.8 + nDens(x / 37 + 11, z / 37) * 0.2;
  let dens = 1 - smoothstep(0.42, 0.72, v);
  const p = placeNear(z);
  if (!p) return dens;
  if (p.type === 'meadow') {
    if (Math.abs(z - p.s0) > p.half + 50) return dens;
    // an open field: no trees for `radius` either side of the trail, with a ragged edge
    const edge = p.radius + 14 * nC(x / 23, z / 23 + p.seed);
    dens *= 1 - win(z, p.s0, p.half, 45) * (1 - smoothstep(edge, edge + 22, Math.abs(offTrail(x, z))));
  } else if (p.water !== undefined) {
    const sd = waterAt(x, z);
    if (sd < 14) dens *= smoothstep(2, 14, sd); // nothing grows in the water, little on the shore
  } else if (p.type === 'cabin') {
    dens *= smoothstep(13, 26, Math.hypot(x - p.cx, z - p.cz)); // the cabin's clearing
  }
  return dens;
}
/** 0..1 how open (meadow-like) a spot is; drives grass + flowers. */
export function openness(x, z) {
  return 1 - treeDensity(x, z);
}
