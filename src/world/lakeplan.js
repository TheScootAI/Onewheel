// What stands, floats and paddles at a great lake, and where: the dock, the boats, the ducks
// and geese, the lily pads and reeds, the canoe rack, the fire ring and its benches.
//
// land.js owns the lake and the anchors everything else is laid out from (place.dock, .beach,
// .cabin, .fire, .island); this turns one place record into a plan of positions, and says where
// each moving thing is at a given moment of game time. No three.js and no DOM: the tests read
// the same plan the drawing does (greatlake.js), and the physics collides with its `solids`.

import { groundHeight, nearestTrail, trailAhead, trailDX, trailX, waterAt } from './land.js';
import { hash2i, makeRng } from '../util.js';

export const CLEAR = 2.6; // nothing solid nearer the trail's centre line than this (the tread is 0.8 m, the rider leans over it)
export const DOCK_LENGTH = 17; // m from its foot on the bank to its end
export const DOCK_WIDTH = 1.8;
export const DOCK_HEAD = 5.2; // the T at its end, across
export const DECK = 0.5; // the deck stands this far above the water
const _nt = { s: 0, d: 0 };
const plans = new Map();

/** The point `d` metres to the lake's side of the trail at parameter s (negative: away from the water). */
function inward(p, s, d) {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  return [trailX(s) - p.side * inv * d, s + p.side * dx * inv * d];
}
/** How far inward of the trail at s the water begins (the shore is 7 to 12 m off all the way round). */
function shoreOff(p, s) {
  let d = 4;
  while (d < 30 && waterAt(...inward(p, s, d)) > 0) d += 0.2;
  return d;
}
const offTread = (x, z) => Math.abs(nearestTrail(x, z, _nt).d);
/** The nearest point to (x, z) with at least `need` metres of water all round (the island and the shores differ on every lake). */
function afloat(x, z, need) {
  for (let r = 0; r <= 40; r += 2) {
    for (let a = 0; a < 6.28; a += 0.785) {
      const px = x + Math.sin(a) * r;
      const pz = z + Math.cos(a) * r;
      if (waterAt(px, pz) < -need) return [px, pz];
      if (r === 0) break;
    }
  }
  return [x, z];
}

/**
 * The plan of a great lake (the place record from land.js trailGreatLakes / placeAt). Read-only:
 *   dock    { x, z (foot), ux, uz (the way it runs), yaw, len, posts: [{ x, z, bed }] }
 *   boats   [{ kind: 'rowboat' | 'canoe' | 'sailboat' | 'fishing', mode: 'moored' | 'drift' | 'sail' | 'anchored' | 'beached' | 'racked', x, z, yaw, ... }]
 *   flocks  [{ kind: 'duck' | 'goose', n, x, z (centre), ax, az (the way it wanders), r, ashore, seed }]
 *   lilies  [{ x, z, r, yaw }]      reeds [{ x, z, h, lean }]
 *   rack    { x, z, yaw }           fire { x, z }       benches [{ x, z, yaw }]       buoy { x, z }
 *   solids  [{ x, z, r, top }] circles (top: the world height of its top) a board or a tumbling rider runs into; the cabin's walls are place.cabin
 */
export function lakePlan(p) {
  let plan = plans.get(p.k);
  if (plan) return plan;
  const rng = makeRng(hash2i(p.k, 6151, 20261));
  const solids = [];
  // top: the world height of its top, as greatlake.js draws it (physics.js holds a leaning body only against what stands above it)
  const solid = (x, z, r, top) => solids.push({ x, z, r, top });

  // --- the dock: out from the bank square to the trail, a T at its end
  const d = p.dock;
  const yaw = Math.atan2(d.ux, d.uz); // the way it runs is (sin yaw, cos yaw)
  const px = d.uz; // across it
  const pz = -d.ux;
  const dock = { x: d.x, z: d.z, ux: d.ux, uz: d.uz, yaw, len: DOCK_LENGTH, posts: [] };
  const post = (along, across) => {
    const x = d.x + d.ux * along + px * across;
    const z = d.z + d.uz * along + pz * across;
    dock.posts.push({ x, z, bed: groundHeight(x, z) });
    if (waterAt(x, z) > -2.5) solid(x, z, 0.12, p.water + DECK + 0.52); // the ones a board can reach before it is swimming
  };
  for (let a = 0.3; a < DOCK_LENGTH - 1; a += 3.3) for (const e of [-1, 1]) post(a, e * (DOCK_WIDTH / 2 - 0.05));
  for (const e of [-1, 1]) for (const f of [-1, 1]) post(DOCK_LENGTH - 0.9 + f * 0.7, e * (DOCK_HEAD / 2 - 0.1));
  // the landward end of the deck is a thing to run into, not to ride under
  for (let a = 0.4; a < 3.2; a += 0.7) if (waterAt(d.x + d.ux * a, d.z + d.uz * a) > -2.5) solid(d.x + d.ux * a, d.z + d.uz * a, 0.85, p.water + DECK);
  // a lifebuoy on a post at its foot
  const buoy = { x: d.x - d.ux * 0.6 + px * 1.9, z: d.z - d.uz * 0.6 + pz * 1.9, yaw };
  solid(buoy.x, buoy.z, 0.1, groundHeight(buoy.x, buoy.z) + 1.65);

  // --- boats
  const boats = [];
  const end = [d.x + d.ux * DOCK_LENGTH, d.z + d.uz * DOCK_LENGTH];
  // a rowboat tied alongside, near the end
  boats.push({ kind: 'rowboat', mode: 'moored', x: d.x + d.ux * (DOCK_LENGTH - 5.2) + px * 1.75, z: d.z + d.uz * (DOCK_LENGTH - 5.2) + pz * 1.75, yaw: yaw + 0.06, seed: rng() * 10 });
  // another adrift further out, turning slowly on the spot
  const adrift = afloat(end[0] + d.ux * 21 - px * 9, end[1] + d.uz * 21 - pz * 9, 9);
  boats.push({ kind: 'rowboat', mode: 'drift', x: adrift[0], z: adrift[1], yaw: rng() * 6.28, r: 3.5, period: 150 + rng() * 60, seed: rng() * 10 });
  // a third pulled up on the beach, a little to one side of where the arc comes nearest
  {
    const s = trailAhead(p.s0, 9);
    const off = shoreOff(p, s);
    const [x, z] = inward(p, s, off - 1.3);
    const dx = trailDX(s);
    boats.push({ kind: 'rowboat', mode: 'beached', x, z, yaw: Math.atan(dx) + p.side * 1.15, seed: rng() * 10 });
    // (bow up the sand, stern at the water's edge)
    for (const a of [-1.1, 0, 1.1]) solid(x + Math.sin(Math.atan(dx) + p.side * 1.15) * a, z + Math.cos(Math.atan(dx) + p.side * 1.15) * a, 0.62, groundHeight(x, z) + 0.7); // (a rowboat's hull is 0.52 deep, its bow up the sand)
  }
  // a canoe out from the far shore, paddled nowhere in particular
  {
    const s = trailAhead(p.s0, 62);
    const [x, z] = afloat(...inward(p, s, shoreOff(p, s) + 17), 11);
    boats.push({ kind: 'canoe', mode: 'drift', x, z, yaw: rng() * 6.28, r: 6, period: 110 + rng() * 50, seed: rng() * 10 });
  }
  // a small fishing boat at anchor off the near shore, with somebody in it
  {
    const s = trailAhead(p.s0, -112);
    const [x, z] = afloat(...inward(p, s, shoreOff(p, s) + 26), 8);
    boats.push({ kind: 'fishing', mode: 'anchored', x, z, yaw: Math.atan2(p.island.x - x, p.island.z - z) + 0.7, seed: rng() * 10 });
  }
  // a sailboat going round the island, as far out as the water allows
  {
    let r = p.island.r + 30;
    const clear = (rr) => {
      for (let a = 0; a < 6.283; a += 0.1) if (waterAt(p.island.x + Math.sin(a) * rr, p.island.z + Math.cos(a) * rr) > -7) return false;
      return true;
    };
    while (r > p.island.r + 12 && !clear(r)) r -= 2;
    boats.push({ kind: 'sailboat', mode: 'sail', x: p.island.x, z: p.island.z, r, speed: 1.5, dir: rng() < 0.5 ? -1 : 1, yaw: 0, seed: rng() * 6.28 });
  }

  // --- by the cabin: a rack with two canoes on it, the fire ring and three log benches round it
  const c = p.cabin;
  const cs = Math.sin(c.yaw);
  const cc = Math.cos(c.yaw);
  // (the cabin's frame: +z out of its front, +x to its right; the wood pile is on the right, so the rack goes left of the chimney... the far end)
  const rack = { x: c.cx + cc * -6.4 + cs * 2.2, z: c.cz - cs * -6.4 + cc * 2.2, yaw: c.yaw };
  for (const e of [-1.5, 1.5]) solid(rack.x + cs * e, rack.z + cc * e, 0.14, groundHeight(rack.x + cs * e, rack.z + cc * e) + 1.6);
  for (const [i, y] of [[0, 0.62], [1, 1.25]]) boats.push({ kind: 'canoe', mode: 'racked', x: rack.x, z: rack.z, yaw: c.yaw, y, seed: i });
  const fire = { x: p.fire.x, z: p.fire.z };
  solid(fire.x, fire.z, 0.7, groundHeight(fire.x, fire.z) + 0.3);
  const benches = [];
  for (const a of [c.yaw + Math.PI - 0.95, c.yaw + Math.PI + 0.95, c.yaw + 1.2, c.yaw - 1.2]) {
    const x = fire.x + Math.sin(a) * 2.0;
    const z = fire.z + Math.cos(a) * 2.0;
    if (offTread(x, z) < CLEAR + 1.1) continue; // (a bench is 1.6 m long: none where the trail comes close)
    benches.push({ x, z, yaw: a + Math.PI / 2 });
    for (const e of [-0.55, 0, 0.55]) solid(x + Math.sin(a + Math.PI / 2) * e, z + Math.cos(a + Math.PI / 2) * e, 0.3, groundHeight(x, z) + 0.49);
  }

  // --- birds: ducks off the beach and by the reeds, geese on the sand and further out
  const flocks = [];
  const flock = (kind, n, s, out, r, ashore = false) => {
    const off = shoreOff(p, s);
    const [x, z] = ashore ? inward(p, s, off + out) : afloat(...inward(p, s, off + out), Math.min(out - 1, r + 4));
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    flocks.push({ kind, n, x, z, ax: dx * inv, az: inv, r, ashore, seed: rng() * 100 }); // (they wander along the shore: the trail's own direction there)
  };
  flock('duck', 5, trailAhead(p.s0, -24), 9, 2.6);
  flock('duck', 4, trailAhead(p.s0, 44), 7, 2.2);
  flock('goose', 4, trailAhead(p.s0, -8), 24, 3.4);
  flock('goose', 3, trailAhead(p.s0, -9), -1.6, 1.5, true);
  flock('duck', 3, trailAhead(p.s0, -96), 6, 2.0);

  // --- lily pads and reeds in the shallows, away from the beach and the dock
  const lilies = [];
  const reeds = [];
  const dockS = d.s;
  for (const [at, pads, stems] of [[-104, 16, 46], [-84, 10, 30], [34, 0, 26], [78, 14, 34], [108, 16, 46]]) {
    const s = trailAhead(p.s0, at);
    if (Math.abs(s - dockS) < 9) continue;
    const off = shoreOff(p, s);
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const put = (along, out) => {
      const [x, z] = inward(p, s, off + out);
      return [x + dx * inv * along, z + inv * along];
    };
    for (let i = 0; i < pads; i++) {
      const [x, z] = put((rng() - 0.5) * 11, 2.2 + rng() * 5.5);
      if (waterAt(x, z) < -1.2) lilies.push({ x, z, r: 0.17 + rng() * 0.16, yaw: rng() * 6.28, flower: rng() < 0.16 });
    }
    for (let i = 0; i < stems; i++) {
      const [x, z] = put((rng() - 0.5) * 9 + (rng() - 0.5) * 3, -0.4 + rng() * 2.4);
      const sd = waterAt(x, z);
      if (sd < 0.5 && sd > -2.6) reeds.push({ x, z, h: 1.1 + rng() * 0.9, lean: (rng() - 0.5) * 0.24, yaw: rng() * 6.28, head: rng() < 0.45 });
    }
  }

  plan = { place: p, dock, buoy, boats, flocks, lilies, reeds, rack, fire, benches, solids };
  plans.set(p.k, plan);
  if (plans.size > 4) plans.delete(plans.keys().next().value);
  return plan;
}

/**
 * Where a boat is at game time t: writes out.x, out.z, out.yaw, out.bob (m above its waterline),
 * out.roll and out.pitch (radians). Boats on the water bob and turn a little; the sailboat goes
 * round the island; the beached and racked ones never move.
 */
export function boatAt(b, t, out) {
  out.x = b.x;
  out.z = b.z;
  out.yaw = b.yaw;
  out.bob = out.roll = out.pitch = 0;
  if (b.mode === 'beached' || b.mode === 'racked') {
    if (b.mode === 'beached') out.roll = 0.2;
    return out;
  }
  const ph = b.seed;
  out.bob = 0.025 * Math.sin(t * 1.3 + ph) + 0.015 * Math.sin(t * 2.1 + ph * 2);
  out.roll = 0.045 * Math.sin(t * 1.1 + ph * 3);
  out.pitch = 0.02 * Math.sin(t * 0.9 + ph);
  if (b.mode === 'moored') {
    out.x += 0.1 * Math.sin(t * 0.31 + ph);
    out.z += 0.1 * Math.cos(t * 0.27 + ph);
    out.yaw += 0.05 * Math.sin(t * 0.23 + ph);
  } else if (b.mode === 'anchored') {
    out.yaw += 0.35 * Math.sin(t * 0.07 + ph);
  } else if (b.mode === 'drift') {
    const a = ph + (t * 6.283) / b.period;
    out.x += Math.sin(a) * b.r;
    out.z += Math.cos(a) * b.r;
    out.yaw = a + Math.PI / 2 + 0.5 * Math.sin(t * 0.05 + ph);
  } else if (b.mode === 'sail') {
    const a = ph + (b.dir * t * b.speed) / b.r;
    out.x += Math.sin(a) * b.r;
    out.z += Math.cos(a) * b.r;
    out.yaw = a + (b.dir * Math.PI) / 2;
    out.roll = 0.13 * b.dir + 0.03 * Math.sin(t * 0.7); // heeled away from the island
  }
  return out;
}

/**
 * Where bird i of a flock is at game time t: out.x, out.z, out.yaw, out.bob. On the water the
 * flock drifts back and forth along the shore and each bird keeps its own slow way round its
 * place in it; ashore they stand where they are and look about.
 */
export function birdAt(f, i, t, out) {
  const ph = f.seed + i * 2.399;
  if (f.ashore) {
    out.x = f.x + Math.sin(ph) * f.r * (0.4 + 0.6 * ((i * 0.37) % 1));
    out.z = f.z + Math.cos(ph) * f.r * (0.4 + 0.6 * ((i * 0.37) % 1));
    out.yaw = ph * 3 + 0.5 * Math.sin(t * 0.3 + ph);
    out.bob = 0;
    return out;
  }
  const at = (tt, o) => {
    const w = Math.sin(tt * 0.045 + f.seed) * 5; // the flock, along the shore
    const a = ph + tt * (0.16 + 0.05 * Math.sin(ph * 5));
    const r = f.r * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(ph * 7)));
    o.x = f.x + f.ax * w + Math.sin(a) * r;
    o.z = f.z + f.az * w + Math.cos(a) * r * 0.7;
    return o;
  };
  at(t + 0.5, _ahead);
  at(t, out);
  out.yaw = Math.atan2(_ahead.x - out.x, _ahead.z - out.z); // facing the way it is going
  out.bob = 0.012 * Math.sin(t * 2.3 + ph);
  return out;
}
const _ahead = { x: 0, z: 0 };

/**
 * The solid things as something to run into: same contract as Forest.collide (null, or `out`
 * filled with the outward normal and depth of the deepest hit for a circle at (x, z)).
 */
export function lakeCollide(plan, x, z, radius, out, y = -Infinity) {
  let hit = null;
  for (const s of plan.solids) {
    if (s.top <= y) continue; // (a body part above it: lakeCollideAbove)
    const ex = x - s.x;
    const ez = z - s.z;
    const rr = radius + s.r;
    const d2 = ex * ex + ez * ez;
    if (d2 >= rr * rr) continue;
    const dd = Math.sqrt(d2) || 1e-6;
    if (hit && rr - dd <= out.depth) continue;
    out.nx = ex / dd;
    out.nz = ez / dd;
    out.depth = rr - dd;
    hit = out;
  }
  // the cabin's walls (as Structures.collide has them)
  const c = plan.place.cabin;
  if (Math.abs(x - c.cx) < 8 && Math.abs(z - c.cz) < 8) {
    const sn = Math.sin(c.yaw);
    const cs = Math.cos(c.yaw);
    const lx = (x - c.cx) * cs - (z - c.cz) * sn;
    const lz = (x - c.cx) * sn + (z - c.cz) * cs;
    const hx = c.w / 2 + 0.25 + radius;
    const hz = c.d / 2 + 0.25 + radius;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
      const ox = hx - Math.abs(lx);
      const oz = hz - Math.abs(lz);
      const depth = Math.min(ox, oz);
      if (!hit || depth > out.depth) {
        const nxl = ox < oz ? Math.sign(lx) || 1 : 0;
        const nzl = ox < oz ? 0 : Math.sign(lz) || 1;
        out.nx = nxl * cs + nzl * sn;
        out.nz = -nxl * sn + nzl * cs;
        out.depth = depth;
        hit = out;
      }
    }
  }
  return hit;
}
/** lakeCollide for a body part at world height y (physics.js "Body"): only what stands above y (the cabin's walls are tall). */
export function lakeCollideAbove(plan, x, z, radius, y, out) {
  return lakeCollide(plan, x, z, radius, out, y);
}
