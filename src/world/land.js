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
  if (Math.abs(dx0) > 60) {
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

// --- Height field ---------------------------------------------------------------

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
const rollerGate = (s) => smoothstep(0.35, 0.6, nB(s / 140, 77.7));
const kickerGate = (s) => smoothstep(0.38, 0.52, nC(s / 95, 12.3)) * (1 - rollerGate(s));
// the gate is read at the lip, so one whole climb + ledge shares a single height
const dropGate = (s) => {
  const lip = Math.floor(s / DROP_PERIOD) * DROP_PERIOD + DROP_LIP;
  const size = 0.62 + 0.38 * (hash2i(Math.floor(s / DROP_PERIOD), 77, SEED) / 4294967296); // ledges of 0.5 to 0.8 m
  return size * smoothstep(-0.05, 0.2, nD(lip / 120, 17.9)) * (1 - smoothstep(0, 0.3, kickerGate(lip) + rollerGate(lip)));
};

function rawProfile(s) {
  // 9-tap smoothing window along the trail (+-40 m): the tread is graded like a built
  // path, cutting through rises and filling dips instead of following every bump.
  let h = 0;
  for (let i = -4; i <= 4; i++) {
    const q = s + i * 10;
    h += PROFILE_W[i + 4] * baseHeight(trailX(q), q);
  }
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
    const tread = th - 0.05 * (1 - smoothstep(0.0, TRAIL_HALF_WIDTH, ad)) + 0.035 * nD(x / 0.9, z / 0.9) * smoothstep(0.5, 1.4, ad);
    if (ad <= TRAIL_HALF_WIDTH + 0.15) {
      h = tread;
    } else {
      const w = smoothstep(TRAIL_HALF_WIDTH + 0.15, TRAIL_BLEND, ad);
      h = tread + (baseHeight(x, z) + detailHeight(x, z) - tread) * w;
    }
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
  return 1 - smoothstep(0.42, 0.72, v);
}
/** 0..1 how open (meadow-like) a spot is; drives grass + flowers. */
export function openness(x, z) {
  return 1 - treeDensity(x, z);
}
