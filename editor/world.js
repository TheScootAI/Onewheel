// PURE (no DOM, no three.js): thin wrappers that READ the real world from ../src/world/land.js.
// The editor never keeps its own idea of the ground (CLAUDE.md "One world function").
// Do not call setCourse() or setFlowSections() here: use the default endless trail.
//
// Convention: `s` (the trail parameter) equals world z. Metres "along the trail" must go through
// trailAhead(s, dist) / trailLength(a, b), never s + dist.

import {
  TRAIL_HALF_WIDTH,
  trailX,
  trailDX,
  trailHeading,
  trailHeight,
  trailCurvature,
  groundHeight,
  surfaceHeight,
  nearestTrail,
  trailAhead,
  trailLength,
  placeAt,
  trailPlaces,
  waterAt,
  trailBerms,
  trailPumps,
  circuitPoint,
  CIRCUIT_LAP,
  CIRCUIT_SHAPE,
  trailFlows,
  trailSteepDrops,
  trailLongSteeps,
  trailGrandHills,
  trailRutSections,
  trailDrops,
  trailObstacles,
  trailBridges,
  trailLongBridges,
  trailCabins,
  trailSigns,
  trailBends,
  trailLandmarks,
  trailGreatLakes,
  sectionBlockers,
  SECTION_BUILDS,
  SECTION_UNBUILT,
  setSection,
  getSection,
  grandHillPreview,
  grandHillDelta,
  grandHillDefaults,
  HILL_PARAM_CODE,
} from '../src/world/land.js';
import { SECTION_FORMAT, SECTION_VERSION, SECTION_START } from '../src/world/sections.js';
import { trailSkills, trailBeams } from '../src/world/skillplan.js';
import { trailBrush } from '../src/world/brushplan.js';
import { trailBoulders, trailSplits, trailFords } from '../src/world/slowplan.js';
import { trailBermJumps } from '../src/world/bermjumps.js';
import { trailBurns } from '../src/world/burnplan.js';
import { trailVistas } from '../src/world/vistaplan.js';

// Re-export read-only world samplers so viewport, validate and UI share one entry point.
export {
  TRAIL_HALF_WIDTH,
  trailX,
  trailDX,
  trailHeading,
  trailHeight,
  trailCurvature,
  groundHeight,
  surfaceHeight,
  nearestTrail,
  trailAhead,
  trailLength,
  placeAt,
  trailPlaces,
  waterAt,
  sectionBlockers,
  SECTION_BUILDS,
  SECTION_UNBUILT,
  CIRCUIT_LAP,
  CIRCUIT_SHAPE,
  grandHillPreview,
  grandHillDelta,
  grandHillDefaults,
  HILL_PARAM_CODE,
};

/**
 * Which way is "left" relative to travel in +z:
 * returns +1 because +x is LEFT of +z in the game's right-handed frame
 * (src/rider/physics.js header: +Z nose, +Y up, +X left of nose;
 *  src/world/land.js makeSignChunk: "seen from behind +x is on the LEFT").
 */
export function leftSign() {
  return 1;
}

/** Convert 'left' | 'right' to a signed lateral multiplier (+1 left / +x, -1 right / -x). */
export function sideToSign(side) {
  return side === 'right' ? -leftSign() : leftSign();
}

/**
 * World point on or offset laterally from the trail centre line at parameter `s`.
 * `lateral` is in metres: positive = left (+x side), negative = right (-x side),
 * perpendicular to the trail tangent, matching src/world/land.js makeObstacle.
 */
export function trailPoint(s, lateral = 0) {
  const cx = trailX(s);
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const x = cx + inv * lateral * leftSign();
  const z = s - dx * inv * lateral * leftSign();
  const y = surfaceHeight(x, z);
  return { s, x, y, z, dx, yaw: Math.atan(dx) };
}

/**
 * Centre line samples [{ z, x, h, dx }] every `step` m of z from z0 to z1 (inclusive).
 * Strictly monotone in z; matches trailX(z) and trailHeight(z).
 */
export function centreLine(z0, z1, step = 2) {
  if (!(step > 0) || !Number.isFinite(step)) throw new Error(`centreLine: step must be > 0 (got ${step})`);
  if (!Number.isFinite(z0) || !Number.isFinite(z1)) throw new Error('centreLine: z0 and z1 must be finite');
  const a = Math.min(z0, z1);
  const b = Math.max(z0, z1);
  const out = [];
  for (let z = a; z < b; z += step) {
    out.push({ z, x: trailX(z), h: trailHeight(z), dx: trailDX(z) });
  }
  if (out.length === 0 || out[out.length - 1].z < b) {
    out.push({ z: b, x: trailX(b), h: trailHeight(b), dx: trailDX(b) });
  }
  return out;
}

/**
 * Each pump track's circuit (the stadium loop beside its run-in) whose footprint overlaps [z0, z1],
 * read from land.js's own record (`trailPumps(...).circuit`) and `circuitPoint`: no copy of its maths.
 * [{ k, a, b (the pump zone), side (+1 left / -1 right), level, lap, sJ (where the spur leaves the trail),
 *    centre {x, z}, line [{ t, x, z, yaw, nx, nz }] every `step` m round the lap (nx, nz: unit normal
 *    pointing out of the loop), turns [{ t0, t1 }], rollers [t of each crest], spur [{x, z}, {x, z}],
 *    far (m from the trail's centre line to the lap's furthest point), bounds { x0, x1, z0, z1 } (with the pad) }].
 */
export function pumpCircuits(z0, z1, step = 1) {
  const lo = Math.min(z0, z1);
  const hi = Math.max(z0, z1);
  const S = CIRCUIT_SHAPE;
  const edge = S.pad + S.blend; // the circuit's ground is blended back to the land by here
  const out = [];
  // (trailPumps lists zones that BEGIN in the range: start early enough to catch one already under way)
  for (const p of trailPumps(Math.max(0, lo - 400), hi, [])) {
    const c = p.circuit;
    if (!c) continue;
    const line = [];
    const pt = {};
    let x0 = Infinity;
    let x1 = -Infinity;
    let zl = Infinity;
    let zh = -Infinity;
    let far = 0;
    const nt = {};
    // (every number from the record: an editor section's world edit gives every circuit its own: land.js circuitDims)
    const n = Math.max(8, Math.round(c.lap / step));
    for (let i = 0; i < n; i++) {
      const t = (i * c.lap) / n;
      circuitPoint(c, t, pt);
      let nx = Math.cos(pt.yaw);
      let nz = -Math.sin(pt.yaw);
      if (nx * (pt.x - c.x) + nz * (pt.z - c.z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      line.push({ t, x: pt.x, z: pt.z, yaw: pt.yaw, nx, nz });
      x0 = Math.min(x0, pt.x);
      x1 = Math.max(x1, pt.x);
      zl = Math.min(zl, pt.z);
      zh = Math.max(zh, pt.z);
      far = Math.max(far, Math.abs(nearestTrail(pt.x, pt.z, nt).d));
    }
    const bounds = { x0: x0 - edge, x1: x1 + edge, z0: zl - edge, z1: zh + edge };
    if (bounds.z1 < lo || bounds.z0 > hi) continue;
    const L = c.straight / c.rollers;
    const rollers = [];
    for (let i = 0; i < c.rollers; i++) rollers.push(L / 2 + i * L, c.straight + c.span1 + L / 2 + i * L);
    rollers.sort((u, v) => u - v);
    out.push({
      k: p.k,
      a: p.a,
      b: p.b,
      side: c.side,
      level: c.level,
      lap: c.lap,
      R: c.R,
      R2: c.R2,
      straight: c.straight,
      edited: !!c.edited,
      sJ: c.sJ,
      centre: { x: c.x, z: c.z },
      line,
      turns: [
        { t0: c.straight, t1: c.straight + c.span1 },
        { t0: 2 * c.straight + c.span1, t1: c.lap },
      ],
      rollers,
      spur: [
        { x: c.xJ, z: c.zJ },
        { x: c.qx, z: c.qz },
      ],
      far,
      bounds,
    });
  }
  return out;
}

/**
 * The editor's own document's world edits (`doc.world`), laid over the world for everything the editor reads
 * from land.js (the ground, the circuits, the blockers): an otherwise empty section (one with nothing in its
 * zone leaves the world bit for bit as it is), so the views show the edited circuits the game would lay. The
 * placement probes and the verdict lay their own documents and put this one back. Returns setSection's report,
 * or null with no edits.
 */
export function layWorldEdits(world) {
  if (!Array.isArray(world) || !world.length) {
    if (getSection()) setSection(null);
    return null;
  }
  return setSection({
    format: SECTION_FORMAT,
    version: SECTION_VERSION,
    name: 'editor world edits',
    zone: { a: SECTION_START, b: SECTION_START + 60 },
    features: [],
    world,
  });
}

// Each entry normalizes one real game feature list into { kind, s, s0, s1, label, side?, data }.
// Mirrors tools/where.mjs KINDS for the feature lists relevant to editing and placement.
const REAL_SOURCES = [
  {
    kind: 'berm',
    fn: trailBerms,
    map: (b) => ({
      s: b.apex,
      s0: b.w0 ?? b.s0,
      s1: b.w1 ?? b.s1,
      side: b.outside > 0 ? 'left' : 'right',
      label: `Berm ${b.height.toFixed(2)}m (${b.outside > 0 ? 'L' : 'R'})`,
    }),
  },
  {
    kind: 'pump',
    fn: trailPumps,
    map: (p) => ({ s: p.a, s0: p.a, s1: p.b, label: `Pump track (${Math.round(p.b - p.a)}m)` }),
  },
  {
    kind: 'circuit',
    fn: (a, b) => pumpCircuits(a, b, 4),
    map: (c) => ({ s: c.sJ, s0: c.bounds.z0, s1: c.bounds.z1, side: c.side > 0 ? 'left' : 'right', label: `Pump circuit (${Math.round(c.lap)} m lap)` }),
  },
  {
    kind: 'flow',
    fn: trailFlows,
    map: (f) => ({ s: f.a, s0: f.a, s1: f.b, label: `Flow section (${f.count ?? ''} berms)` }),
  },
  {
    kind: 'steep',
    fn: trailSteepDrops,
    map: (d) => ({ s: d.s, s0: d.s - 8, s1: d.end ?? d.s + (d.len ?? 10), label: `Steep drop ${d.h.toFixed(1)}m` }),
  },
  {
    kind: 'long',
    fn: trailLongSteeps,
    map: (d) => ({ s: d.s, s0: d.a ?? d.s, s1: d.b ?? d.end ?? d.s + d.len, label: `Long steep ${d.h.toFixed(1)}m` }),
  },
  {
    kind: 'hill',
    fn: trailGrandHills,
    map: (d) => ({ s: d.s, s0: d.a, s1: d.b, label: `Grand hill (${d.h.toFixed(0)} m drop, ${Math.round(d.grade * 100)}% face)` }),
  },
  {
    kind: 'ruts',
    fn: trailRutSections,
    map: (r) => ({ s: r.s, s0: r.a ?? r.s, s1: r.b ?? r.end ?? r.s + r.len, label: `Ruts (${r.pattern}, ${Math.round(r.len)}m)` }),
  },
  {
    kind: 'drop',
    fn: trailDrops,
    map: (d) => ({ s: d.s, s0: d.s - 6, s1: d.s + 4, label: `Drop ${d.h.toFixed(2)}m` }),
  },
  {
    kind: 'obstacle',
    fn: trailObstacles,
    map: (o) => ({ s: o.s, s0: o.s - o.a, s1: o.s + o.a, label: o.type === 'root' ? 'Root mat' : `Rock ${o.h.toFixed(2)}m` }),
  },
  {
    kind: 'bridge',
    fn: trailBridges,
    map: (b) => ({ s: (b.sA + b.sB) * 0.5, s0: b.sA, s1: b.sB, label: b.long ? 'Long bridge' : 'Bridge' }),
  },
  {
    kind: 'longbridge',
    fn: trailLongBridges,
    map: (b) => ({ s: (b.sA + b.sB) * 0.5, s0: b.sA, s1: b.sB, label: 'Long bridge' }),
  },
  {
    kind: 'cabin',
    fn: trailCabins,
    map: (c) => ({ s: c.s0, s0: c.s0 - (c.half ?? 20), s1: c.s0 + (c.half ?? 20), side: c.side > 0 ? 'left' : 'right', label: 'Cabin' }),
  },
  {
    kind: 'sign',
    fn: trailSigns,
    map: (g) => ({ s: g.s, s0: g.s - 1, s1: g.s + 1, side: g.side > 0 ? 'left' : 'right', label: `Sign (${g.severity} ${g.dir})` }),
  },
  {
    kind: 'bend',
    fn: trailBends,
    map: (b) => ({ s: b.apex, s0: b.s0, s1: b.s1, side: b.dir, label: `Sharp bend R=${b.radius.toFixed(1)}m (${b.dir})` }),
  },
  {
    kind: 'landmark',
    fn: trailLandmarks,
    map: (l) => {
      const r = Array.isArray(l.pad) && Number.isFinite(l.pad[1]) ? l.pad[1] : 10;
      return { s: l.s, s0: l.s - r, s1: l.s + r, side: l.side > 0 ? 'left' : 'right', label: `Landmark (${l.type})` };
    },
  },
  {
    kind: 'lake',
    fn: trailGreatLakes,
    map: (l) => ({ s: l.s0, s0: l.s0 - l.half, s1: l.s0 + l.half, side: l.side > 0 ? 'left' : 'right', label: 'Great lake' }),
  },
  {
    kind: 'skill',
    fn: trailSkills,
    map: (k) => ({ s: k.s, s0: k.s - k.L * 0.5 - 2, s1: k.s + k.L * 0.5 + 2, label: `Skill: ${k.kind} (${k.L}m)` }),
  },
  {
    kind: 'beam',
    fn: trailBeams,
    map: (k) => ({ s: k.s, s0: k.s - k.L * 0.5 - 1, s1: k.s + k.L * 0.5 + 1, label: `Beam (${k.L}m)` }),
  },
  {
    kind: 'brush',
    fn: trailBrush,
    map: (b) => ({ s: b.a, s0: b.a0 ?? b.a, s1: b.b0 ?? b.b, label: `Brush run (${Math.round(b.len)}m)` }),
  },
  {
    kind: 'boulders',
    fn: trailBoulders,
    map: (b) => ({ s: b.a, s0: b.a0 ?? b.a, s1: b.b0 ?? b.b, label: 'Boulder garden' }),
  },
  {
    kind: 'split',
    fn: trailSplits,
    map: (b) => ({ s: b.a, s0: b.a0 ?? b.a, s1: b.b0 ?? b.b, label: 'Trail split' }),
  },
  {
    kind: 'ford',
    fn: trailFords,
    map: (f) => ({ s: f.s0, s0: f.s0 - (f.half ?? 15), s1: f.s0 + (f.half ?? 15), label: 'Ford' }),
  },
  {
    kind: 'bermjump',
    fn: trailBermJumps,
    map: (j) => ({ s: j.lip, s0: j.lo ?? Math.min(j.start, j.end), s1: j.hi ?? Math.max(j.start, j.end), side: j.side > 0 ? 'left' : 'right', label: `Berm jump ${j.H.toFixed(2)}m` }),
  },
  {
    kind: 'burn',
    fn: trailBurns,
    map: (b) => ({ s: b.a, s0: b.a0 ?? b.a, s1: b.b0 ?? b.b, label: `Burnt forest (${Math.round(b.len)}m)` }),
  },
  {
    kind: 'vista',
    fn: trailVistas,
    map: (v) => ({ s: v.s, s0: v.a ?? v.s - 10, s1: v.b ?? v.s + 10, side: v.side > 0 ? 'left' : 'right', label: 'Vista' }),
  },
];

/**
 * The real features in a z range as one flat list:
 * [{ kind, s, s0, s1, label, side?, data }] built from land.js and the six planners.
 */
export function realFeatures(z0, z1) {
  const a = Math.min(z0, z1);
  const b = Math.max(z0, z1);
  const out = [];
  for (const src of REAL_SOURCES) {
    const list = src.fn(a, b, []);
    for (const item of list) {
      const m = src.map(item);
      const lo = Number.isFinite(m.s0) ? m.s0 : m.s;
      const hi = Number.isFinite(m.s1) ? m.s1 : m.s;
      const entry = {
        kind: src.kind,
        s: m.s,
        s0: Math.min(lo, hi),
        s1: Math.max(lo, hi),
        label: m.label,
        data: item,
      };
      if (m.side) entry.side = m.side;
      out.push(entry);
    }
  }
  out.sort((p, q) => p.s - q.s);
  return out;
}

/** Count of each real feature kind in [z0, z1]. */
export function featureCounts(z0, z1) {
  const a = Math.min(z0, z1);
  const b = Math.max(z0, z1);
  const counts = {};
  for (const src of REAL_SOURCES) {
    counts[src.kind] = src.fn(a, b, []).length;
  }
  return counts;
}

/**
 * Return a one-line human summary of z0..z1: trail length and counts of each real feature list
 * in that range, e.g. "z 0-600 (722 m trail): 4 berms, 1 flow, 1 steep, 0 drops, 0 bridges, ...".
 */
export function describeRange(z0, z1) {
  const a = Math.min(z0, z1);
  const b = Math.max(z0, z1);
  const len = Math.round(trailLength(a, b));
  const counts = featureCounts(a, b);
  const alwaysShow = ['berm', 'drop', 'steep', 'bridge', 'sign', 'obstacle', 'skill'];
  const parts = [];
  for (const k of alwaysShow) {
    parts.push(`${counts[k]} ${k}${counts[k] === 1 ? '' : 's'}`);
  }
  for (const [k, n] of Object.entries(counts)) {
    if (!alwaysShow.includes(k) && n > 0) {
      parts.push(`${n} ${k}`);
    }
  }
  return `z ${a}-${b} (${len} m trail): ${parts.join(', ')}`;
}
