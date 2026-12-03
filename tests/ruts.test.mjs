// Rut sections (land.js trailRutSections) and the rut physics (physics.js "Ruts"). The owner, of
// the long steeps: "The ruts were nice. I would actually add those in some more places and we need
// to slow through them and they can rock your board sideways if you don't pick the right lines."
// Every section in the first 65 km is checked, not the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, RUT_BAIL, RUT_CROSS_CLIMB, RUT_CROSS_SIN, RUT_CROSS_V, RUT_HARD, RUT_KICK_MIN, RUT_RIDE_V, RUT_SAFE, V_RUT, rutSpeed, trailSpeed } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { holdThrottle } from '../src/controls.js';
import {
  RUT_START, nearestTrail, rutAhead, rutHeight, surfaceHeight, trailAhead, trailBridges, trailCurvature, trailDX, trailDrops, trailLength,
  trailLongSteeps, trailObstacles, trailPlaces, trailPumps, trailRutSections, trailSteepDrops, trailX,
} from '../src/world/land.js';
import { trailSkills } from '../src/world/skillplan.js';
import { autopilotSteer, cruise, DT } from './helpers.mjs';

const END = 31200;
const FAR = 65000;
const MPH = 0.44704;
const DEG = Math.PI / 180;
const near = trailRutSections(0, END);
const secs = trailRutSections(0, FAR);
const key = (list) => list.map((d) => `${d.s}:${d.len.toFixed(2)}:${d.pattern}:${d.ruts.length}`).join(' ');

/** The point `t` metres of trail from a section's start and `q` m across (+ toward +x), with its riding surface. */
function at(d, t, q = 0) {
  const s = trailAhead(d.s, t);
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const x = trailX(s) + inv * q;
  const z = s - dx * inv * q;
  return { s, x, z, y: surfaceHeight(x, z) };
}

test('one every 1.5 to 3 km of trail, every kind of line, none before RUT_START, spaced', () => {
  assert.ok(near.length >= 12 && near.length <= 24, `${near.length} rut sections in 31 km`);
  assert.equal(near[0].s, 5373);
  assert.ok(secs.length >= 30, `${secs.length} in 65 km`);
  for (const p of ['wander', 'cross', 'fork']) assert.ok(near.some((d) => d.pattern === p), `no '${p}' section in 31 km`);
  for (let i = 0; i < secs.length; i++) {
    const d = secs[i];
    assert.equal(d.kind, 'ruts');
    assert.ok(d.s >= RUT_START);
    assert.ok(d.len >= 25 && d.len <= 60);
    if (i) assert.ok(d.s - secs[i - 1].end >= 450, `two rut sections ${(d.s - secs[i - 1].end).toFixed(0)} m apart at ${d.s}`);
  }
  // the same however it is asked for
  const whole = key(secs.filter((d) => d.s < 40000));
  for (const step of [520, 3333]) {
    const parts = [];
    for (let a = Math.floor(40000 / step) * step; a >= 0; a -= step) parts.unshift(...trailRutSections(a, Math.min(a + step, 40000)));
    assert.equal(key(parts), whole, `in ${step} m pieces`);
  }
});

test('on ordinary tread: no place, bridge, pump track, steep drop, long steep or skills feature, nothing else on the tread, no tight bend', () => {
  const bridges = trailBridges(0, FAR + 1000);
  const shorts = trailSteepDrops(0, FAR + 1000);
  const longs = trailLongSteeps(0, FAR + 1000);
  const skills = trailSkills(0, FAR + 1000);
  for (const d of secs) {
    for (const p of trailPlaces(d.s - 700, d.s + 700)) {
      const r = p.type === 'mountain' || p.type === 'greatlake' || p.type === 'sidewinder' ? p.half || 250 : p.flat ? p.flat[0] + p.flat[1] : 0;
      if (r) assert.ok(d.b < p.s0 - r || d.a > p.s0 + r, `rut section at ${d.s} is in the ${p.type} at ${p.s0.toFixed(0)}`);
    }
    for (const b of bridges) assert.ok(d.b < b.sA - 5 || d.a > b.sB + 5, `rut section at ${d.s} is at a bridge`);
    for (const p of trailPumps(d.s - 600, d.s + 600)) assert.ok(d.b < p.a - 10 || d.a > p.b + 10, `rut section at ${d.s} is in the pump track at ${p.a}`);
    for (const q of shorts) assert.ok(d.b < q.s - 42 - 10 || d.a > q.s + 48 + 10, `rut section at ${d.s} is at the steep drop at ${q.s}`);
    for (const q of longs) assert.ok(d.b < q.a - 10 || d.a > q.b + 10, `rut section at ${d.s} is in the long steep at ${q.s}`);
    for (const k of skills) assert.ok(k.s < d.a - 10 || k.s > d.b + 10, `the ${k.kind} at ${k.s.toFixed(0)} stands in the rut section at ${d.s}`);
    assert.equal(trailObstacles(d.a, d.b).length, 0, `a rock or root in the rut section at ${d.s}`);
    assert.equal(trailDrops(d.a, d.b).filter((o) => o.h > 0.05).length, 0, `a ledge in the rut section at ${d.s}`);
    for (let t = 0; t <= d.len; t += 1) assert.ok(trailCurvature(trailAhead(d.s, t)) < 1 / 17, `the rut section at ${d.s} is on a tight bend`);
  }
});

/** The grooves across the tread `t` m in: [{ c, depth }] measured off the ruts' own height. */
function grooves(d, t) {
  const p = [];
  for (let q = -1.5; q <= 1.5001; q += 0.01) {
    const a = at(d, t, q);
    p.push({ q, r: rutHeight(a.x, a.z) });
  }
  const out = [];
  for (let i = 1; i < p.length - 1; i++) {
    if (!(p[i].r <= p[i - 1].r && p[i].r < p[i + 1].r)) continue;
    let l = i;
    while (l > 0 && p[l - 1].r >= p[l].r) l--;
    let r = i;
    while (r < p.length - 1 && p[r + 1].r >= p[r].r) r++;
    const depth = Math.min(p[l].r, p[r].r) - p[i].r;
    if (depth >= 0.03) out.push({ c: p[i].q, depth });
  }
  return out;
}

test('the grooves: two or three on the tread, 6 to 16 cm deep, gone before the ends; a fork and a crossing move across; never a step', () => {
  for (const d of secs) {
    for (const f of [0.15, 0.5, 0.85]) {
      // (where two grooves cross they are one, with a ridge between too low to count: not there)
      if (d.pattern === 'cross' && Math.abs(d.len * f - (d.ruts[0].ta + d.ruts[0].tb) / 2) < 3) continue;
      const g = grooves(d, d.len * f);
      assert.ok(g.length >= 1 && g.length <= 3, `rut section at ${d.s}, ${(d.len * f).toFixed(0)} m in: ${g.length} grooves`);
      for (const r of g) {
        assert.ok(r.depth > 0.03 && r.depth < 0.17, `rut section at ${d.s}: a groove ${r.depth.toFixed(3)} m deep`);
        assert.ok(Math.abs(r.c) < 0.75, `rut section at ${d.s}: a groove ${r.c.toFixed(2)} m off the centre line`);
      }
    }
    // nothing beyond the strip ruts.js draws (1.45 m), nothing past the ends
    for (let t = 0; t < d.len; t += 2) for (const q of [-1.6, -1.47, 1.47, 1.6]) assert.equal(rutHeight(at(d, t, q).x, at(d, t, q).z), 0, `ruts ${q} m across at ${d.s}`);
    for (const t of [-3, -1, d.len + 1, d.len + 3]) for (let q = -1.4; q <= 1.4; q += 0.1) assert.equal(rutHeight(at(d, t, q).x, at(d, t, q).z), 0, `ruts ${t.toFixed(1)} m from the start of ${d.s}`);
    // the lines move: in a crossing the two grooves meet in the middle of the tread, in a fork one heads for the middle
    if (d.pattern === 'cross') {
      const r = d.ruts[0];
      assert.ok(r.c0 * r.c1 < 0 && d.ruts[1].c0 * d.ruts[1].c1 < 0, `rut section at ${d.s}: the grooves do not cross`);
      const mid = grooves(d, (r.ta + r.tb) / 2).map((g) => Math.abs(g.c));
      assert.ok(Math.min(...mid) < 0.15, `rut section at ${d.s}: where they cross, the nearest groove is ${Math.min(...mid).toFixed(2)} m off the middle`);
    } else if (d.pattern === 'fork') {
      const first = grooves(d, 3 + 1.5).map((r) => r.c);
      const last = grooves(d, d.len - 4.5).map((r) => r.c);
      assert.notDeepEqual(first.map((c) => Math.round(c * 4)), last.map((c) => Math.round(c * 4)), `rut section at ${d.s} (${d.pattern}): the grooves end where they began`);
    }
    // smooth along (every 3 cm, nine lines across) and across (every 2 cm, five places along)
    for (let q = -1.2; q <= 1.21; q += 0.3) {
      let prev = at(d, -3, q).y;
      for (let t = -3; t < d.len + 3; t += 0.03) {
        const y = at(d, t, q).y;
        assert.ok(Number.isFinite(y), 'NaN in the surface');
        assert.ok(Math.abs(y - prev) < 0.025, `rut section at ${d.s}, ${q.toFixed(1)} m across: a step of ${(y - prev).toFixed(3)} m at ${t.toFixed(2)} m`);
        prev = y;
      }
    }
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      let prev = at(d, d.len * f, -1.5).y;
      for (let q = -1.5; q <= 1.5; q += 0.02) {
        const y = at(d, d.len * f, q).y;
        assert.ok(Math.abs(y - prev) < 0.04, `rut section at ${d.s}: a step of ${(y - prev).toFixed(3)} m across at ${q.toFixed(2)}`);
        prev = y;
      }
    }
  }
});

// --- the physics ---------------------------------------------------------------------------------

const crossable = secs.filter((d) => d.pattern !== 'fork' && d.len > 30);
/**
 * A board `t0` m into section d, `q0` m to the side it comes from, heading `ang` rad across the trail
 * (toward +x for ang > 0) at v m/s (riding switch: sw -1), left alone: its kicks, its rock, and whether it bailed.
 */
function cross(d, v, ang, { q0 = -0.9, t0 = 12, sw = 1, dt = DT, sim = null } = {}) {
  sim = sim || new BoardSim([], d.s);
  sim.obstacles = false;
  const s = trailAhead(d.s, t0);
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const side = Math.sign(ang || 1);
  sim.x = trailX(s) + inv * q0 * side;
  sim.z = s - dx * inv * q0 * side;
  sim.y = sim.fy = sim.groundY = surfaceHeight(sim.x, sim.z);
  sim.yaw = Math.atan(dx) + ang + (sw < 0 ? Math.PI : 0);
  sim.moveYaw = sim.yaw;
  sim.v = v * sw;
  sim.travelSign = sw;
  sim.measureGrade();
  const r = { kicks: [], rock: 0, sim };
  sim.onRut = (k) => r.kicks.push(k);
  r.peak = 0;
  for (let t = 0; t < 1.2 && !sim.crashed && sim.z < d.end - 2; t += dt) {
    sim.step(dt, { thr: cruise(v * sw)(sim), steer: 0, jump: false });
    r.rock = Math.max(r.rock, Math.abs(sim.wobbleRoll));
    r.peak = Math.max(r.peak, Math.abs(sim.v));
  }
  r.max = Math.max(0, ...r.kicks);
  return r;
}

test('crossing ruts: nothing below 8 mph; above, a kick growing with the speed and the angle, a rock of the board; shallow lines rock, hard crossings bail', () => {
  assert.ok(RUT_SAFE > 7 * MPH && RUT_SAFE < 8 * MPH && RUT_HARD > 11.5 * MPH && RUT_HARD < 12.5 * MPH);
  const sum = (mph, deg, o) => {
    let bails = 0;
    let max = 0;
    let rock = 0;
    const kicks = [];
    for (const d of crossable) {
      const r = cross(d, mph * MPH, deg * DEG, o);
      if (r.sim.crashed) {
        assert.equal(r.sim.crashCause, 'rut');
        bails++;
      }
      max = Math.max(max, r.max);
      rock = Math.max(rock, r.rock);
      kicks.push(r.max);
    }
    return { bails, max, rock, mean: kicks.reduce((a, b) => a + b, 0) / kicks.length };
  };
  // slow: anywhere, any angle
  for (const deg of [15, 30, 45]) {
    const s = sum(7, deg);
    assert.equal(s.bails, 0, `7 mph at ${deg} deg`);
    assert.ok(s.max < RUT_KICK_MIN, `7 mph at ${deg} deg: a kick of ${s.max.toFixed(3)}`);
  }
  // moderate: a shallow line (under RUT_CROSS_SIN, 9.8 degrees across) is rocked, not thrown. (The owner: "if I go into
  // the rut that should cause me to fall": from 10 degrees across, 10 mph and up, it is a fall: the next test)
  const mod = sum(15, 2);
  assert.equal(mod.bails, 0, '15 mph at 2 deg');
  assert.ok(mod.rock > 0.8 * DEG, `15 mph at 2 deg rocks the rider only ${(mod.rock / DEG).toFixed(1)} deg`);
  // more speed, more angle: a harder kick
  const a = sum(10, 12);
  const b = sum(15, 12);
  const c = sum(15, 6);
  assert.ok(b.mean > a.mean * 1.3, `15 mph kicks ${b.mean.toFixed(3)}, 10 mph ${a.mean.toFixed(3)}`);
  assert.ok(b.mean > c.mean * 1.5, `12 deg kicks ${b.mean.toFixed(3)}, 6 deg ${c.mean.toFixed(3)}`);
  // hard: 25 degrees at 12 mph, 15 at 20 mph
  const hard = sum(12, 25);
  const fast = sum(20, 15);
  assert.ok(hard.bails >= crossable.length * 0.8, `12 mph at 25 deg: ${hard.bails} of ${crossable.length} bailed`);
  assert.ok(fast.bails >= crossable.length * 0.8, `20 mph at 15 deg: ${fast.bails} of ${crossable.length} bailed`);
  console.log(`  RUT_BAIL ${RUT_BAIL}: 15 mph 2 deg kicks up to ${mod.max.toFixed(2)} (rock ${(mod.rock / DEG).toFixed(1)} deg), 12 mph 25 deg bails ${hard.bails}/${crossable.length}, 20 mph 15 deg ${fast.bails}/${crossable.length}`);
});

test('going INTO a rut is a fall: from about 11 mph, a wheel across a groove wall (12 degrees and more) is thrown, whatever the kick; never at 10 mph or below, nor for a friend', () => {
  // (the owner: "The rutty section looks good, but that is where if I go into the rut that should cause me to fall.")
  // (then: "If that is the case than make 10mph be the limit before falling instead of 8mph?": Redwood's 10 mph changing lines was thrown 34 of 34)
  assert.ok(RUT_CROSS_V > 10 * MPH && RUT_CROSS_V < 11 * MPH, 'RUT_CROSS_V sits just over 10 mph');
  assert.ok(Math.asin(RUT_CROSS_SIN) / DEG < 11 && RUT_CROSS_CLIMB >= 0.05 && RUT_CROSS_CLIMB <= 0.08);
  // every crossable section, three starting lines across, two ways across, three places along: 54 crossings each
  const run = (v, deg, rest = {}) => {
    let n = 0;
    let thrown = 0;
    let fast = 0; // (a board on a downhill section can pick up speed: those are not slow crossings)
    for (const d of crossable) for (const q0 of [-0.9, -0.5, 0]) for (const t0 of [6, 10, 14]) for (const sg of [1, -1]) {
      const sim = new BoardSim([], d.s);
      const r = cross(d, v, sg * deg * DEG, { q0, t0, sim, ...rest });
      n++;
      if (r.sim.crashed) {
        assert.ok(['rut', 'landing', 'sideways'].includes(r.sim.crashCause), r.sim.crashCause); // (off a wall at 30 degrees a board may be flung over the grooves and land hard)
        thrown++;
        if (v < RUT_CROSS_V && r.peak > RUT_CROSS_V) fast++;
      }
    }
    return { n, thrown, fast };
  };
  const rows = [];
  for (const v of [5.4, 7, 11]) {
    for (const deg of [12, 15, 20, 30]) {
      const r = run(v, deg);
      rows.push(`${(v / MPH).toFixed(0)} mph ${deg} deg ${r.thrown}/${r.n}`);
      assert.ok(r.thrown >= 0.9 * r.n, `${(v / MPH).toFixed(1)} mph across a groove at ${deg} deg: only ${r.thrown} of ${r.n} thrown`);
    }
  }
  // slow: 10 mph and under, any angle: nobody thrown (a board that a downhill carried past RUT_CROSS_V on the way is not counted)
  for (const deg of [15, 30]) { // (a 45 degree line off a wall is flung across the grooves and lands hard: 13 % at 10 mph, not a crossing)
    for (const v of [3.1, 4.4]) {
      const r = run(v, deg);
      assert.ok(r.thrown - r.fast <= 0.03 * r.n, `${(v / MPH).toFixed(0)} mph at ${deg} deg: ${r.thrown - r.fast} of ${r.n} thrown`);
    }
  }
  // a friend crosses the same walls and is rocked, never thrown
  for (const d of crossable.slice(0, 5)) {
    const r = cross(d, 7, 25 * DEG, { sim: new Buddy(0).sim });
    assert.equal(r.sim.crashed, false, `a friend was thrown by the ruts at ${d.s}`);
  }
  console.log(`  crossing a wall (thrown): ${rows.join(', ')}`);
});

test('riding switch mirrors it, either way across, and the verdict does not hang on the time step', () => {
  for (const [mph, deg] of [[12, 15], [12, 25], [15, 10]]) {
    // (the grooves are not the same on both sides of a section: either way across is compared over all of them)
    const mean = (o, a = deg) => crossable.reduce((sum, d) => sum + cross(d, mph * MPH, a * DEG, o).max, 0) / crossable.length;
    const f = mean({});
    const o = mean({}, -deg);
    assert.ok(Math.abs(o - f) < 0.25 * f, `${mph} mph ${deg} deg: the other way across kicks ${o.toFixed(3)} on average, this way ${f.toFixed(3)}`);
  }
  for (const d of crossable.slice(0, 8)) {
    for (const [mph, deg] of [[12, 15], [12, 25], [15, 10]]) {
      const f = cross(d, mph * MPH, deg * DEG);
      const s = cross(d, mph * MPH, deg * DEG, { sw: -1 });
      const h = cross(d, mph * MPH, deg * DEG, { dt: 1 / 60 });
      assert.ok(Math.abs(s.max - f.max) < 0.25 * f.max + 0.02, `${d.s}, ${mph} mph ${deg} deg: switch kicks ${s.max.toFixed(3)}, forward ${f.max.toFixed(3)}`);
      assert.ok(Math.abs(h.max - f.max) < 0.25 * f.max + 0.02, `${d.s}, ${mph} mph ${deg} deg: at 60 Hz ${h.max.toFixed(3)}, at 120 ${f.max.toFixed(3)}`);
      if (f.max > RUT_BAIL * 1.25) assert.ok(s.sim.crashed && h.sim.crashed, `${d.s}, ${mph} mph ${deg} deg: forward bails, switch or 60 Hz does not`);
      if (f.max < RUT_BAIL * 0.75 && !f.sim.crashed) assert.ok(!s.sim.crashed && !h.sim.crashed, `${d.s}, ${mph} mph ${deg} deg: switch or 60 Hz bails, forward does not`);
    }
  }
});

test('a wheel left in its groove follows it at 6 m/s (13 mph; over 15 mph a groove throws: RUT_RIDE_V): a crossing\'s X may rock it, nothing throws it', () => {
  for (const d of secs) {
    for (const g of d.ruts.filter((r) => r.f[0] < 0 && r.f[2] > d.len)) {
      // ridden down the groove from its start at 6 m/s, nobody steering: no kick worth the name
      const sim = new BoardSim([], d.s);
      sim.obstacles = false;
      const s = trailAhead(d.s, 1.5);
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const q = g.c0 + g.w * Math.sin((1.5 * Math.PI * 2) / g.lam + g.ph);
      sim.x = trailX(s) + inv * q;
      sim.z = s - dx * inv * q;
      sim.y = sim.fy = sim.groundY = surfaceHeight(sim.x, sim.z);
      sim.yaw = Math.atan(dx) + Math.atan(((g.w * Math.PI * 2) / g.lam) * Math.cos((1.5 * Math.PI * 2) / g.lam + g.ph));
      sim.v = 6;
      sim.measureGrade();
      let max = 0;
      sim.onRut = (k) => (max = Math.max(max, k));
      while (sim.z < d.end - 2 && !sim.crashed) sim.step(DT, { thr: cruise(6)(sim), steer: 0, jump: false });
      assert.equal(sim.crashed, false, `rut section at ${d.s}: down a groove at 6 m/s, ${sim.crashCause}`);
      assert.ok(max < (d.pattern === 'cross' ? 0.18 : 0.06), `rut section at ${d.s} (${d.pattern}): down a groove at 6 m/s, a kick of ${max.toFixed(3)}`);
    }
  }
});

// (the owner: "you should not be able to ride in a rut over 15mph.  You will wobble and hit the side and fall for sure.")
const ease = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** Where across the tread a section's groove runs, t m in (land.js secRutC). */
const grooveC = (r, t) => r.c0 + (r.c1 - r.c0) * ease(r.ta, r.tb, t) + r.w * Math.sin((t * Math.PI * 2) / r.lam + r.ph);
/** A rider who rides groove g of section d on purpose (steering along it) at v m/s: whether it fell, how soon, how hard it wobbled. */
function inGroove(d, g, v, { dt = DT, sim = null, sw = 1 } = {}) {
  sim = sim || new BoardSim([], d.s);
  sim.obstacles = false;
  const p = at(d, 1.5, grooveC(g, 1.5));
  const p2 = at(d, 2, grooveC(g, 2));
  sim.x = p.x;
  sim.z = p.z;
  sim.y = sim.fy = sim.groundY = p.y;
  sim.yaw = sim.moveYaw = Math.atan2(p2.x - p.x, p2.z - p.z) + (sw < 0 ? Math.PI : 0);
  sim.v = v * sw;
  sim.travelSign = sw;
  sim.measureGrade();
  const nt = {};
  const r = { sim, t: 0, roll: 0, ride: 0, wobbles: 0 };
  sim.onRutWobble = () => r.wobbles++;
  while (sim.z < d.end - 2 && !sim.crashed && r.t < 6) {
    nearestTrail(sim.x, sim.z, nt);
    const tt = trailLength(d.s, nt.s) + 2.5;
    const a = at(d, tt, grooveC(g, tt));
    const ang = Math.atan2(a.x - sim.x, a.z - sim.z) - (sim.yaw + (sw < 0 ? Math.PI : 0));
    sim.step(dt, { thr: cruise(v * sw)(sim), steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(ang), Math.cos(ang)) * 2.6)), jump: false });
    r.t += dt;
    r.roll = Math.max(r.roll, Math.abs(sim.wobbleRoll));
    r.ride = Math.max(r.ride, sim.rutRide);
  }
  return r;
}

test('riding IN a groove: 14.5 mph is safe however long; over 15 mph it wobbles and throws the rider within 3 s, every groove of every section, either way, at 60 Hz too; a friend never falls', () => {
  assert.ok(Math.abs(RUT_RIDE_V - 15 * MPH) < 1e-9, 'RUT_RIDE_V is 15 mph');
  const rows = [];
  let n = 0;
  for (const d of secs) {
    for (const g of d.ruts.filter((r) => r.f[0] < 0 && r.f[2] > d.len)) {
      n++;
      const slow = inGroove(d, g, 6.5);
      assert.equal(slow.sim.crashed, false, `rut section at ${d.s}: in a groove at 6.5 m/s (14.5 mph), ${slow.sim.crashCause}`);
      assert.equal(slow.ride, 0, `rut section at ${d.s}: in a groove at 14.5 mph the wobble began`);
      for (const [v, o] of [[7.4, {}], [9, {}], [9, { sw: -1 }], [9, { dt: 1 / 60 }]]) {
        const r = inGroove(d, g, v, o);
        assert.ok(r.sim.crashed && r.sim.crashCause === 'rut' && r.sim.rutGroove, `rut section at ${d.s}: in a groove at ${v} m/s ${JSON.stringify(o)}: ${r.sim.crashed ? r.sim.crashCause : 'rode it out'}`);
        assert.ok(r.t < 3, `rut section at ${d.s}: in a groove at ${v} m/s it took ${r.t.toFixed(2)} s to fall`);
        assert.ok(r.wobbles >= 2 && r.roll > 0.5 * DEG && r.roll < 5 * DEG, `rut section at ${d.s}, ${v} m/s: ${r.wobbles} rocks, ${(r.roll / DEG).toFixed(1)} deg (a little wobble)`);
        if (!o.sw && !o.dt) rows.push(r.t);
      }
      const b = inGroove(d, g, 9, { sim: new Buddy(0).sim });
      assert.equal(b.sim.crashed, false, `a friend fell in a groove at 9 m/s at ${d.s}`);
    }
  }
  rows.sort((a, b) => a - b);
  console.log(`  in a groove (${n} grooves): 14.5 mph none fell; over 15 mph fell after ${rows[0].toFixed(2)} to ${rows.at(-1).toFixed(2)} s`);
});

test('followers slow to V_RUT through every section and ride it without a kick; at 25 mph down the middle the ruts throw the rider', () => {
  let thrown = 0;
  for (const d of secs) {
    assert.equal(rutAhead(d.s - 20), d);
    assert.ok(Math.abs(rutSpeed(trailAhead(d.s, d.len / 2)) - V_RUT) < 1e-9);
    assert.ok(trailSpeed(trailAhead(d.s, 2)) <= V_RUT + 1e-9);
    for (const [target, capped] of [[8, true], [11.2, false]]) {
      const sim = new BoardSim([], trailAhead(d.s, -60));
      sim.obstacles = false;
      sim.slowFalls = false; // (the run-up to the one at 5373 is a trail split: at 25 mph over SLOW_CRASH, a fall that is not what this tests)
      let max = 0;
      sim.onRut = (k) => (max = Math.max(max, k));
      const nt = {};
      for (let t = 0; t < 40 && sim.z < d.end + 5 && !sim.crashed; t += DT) {
        nearestTrail(sim.x, sim.z, nt);
        sim.step(DT, { thr: cruise(capped ? Math.min(target, trailSpeed(nt.s)) : target)(sim), steer: autopilotSteer(sim), jump: false });
      }
      if (capped) {
        assert.equal(sim.crashed, false, `rut section at ${d.s}, autopilot slowing for it: ${sim.crashCause}`);
        assert.ok(max < RUT_KICK_MIN, `rut section at ${d.s}: the autopilot slowing for it was kicked ${max.toFixed(3)}`);
      } else {
        // (it was rocked, never thrown, until the owner: "you should not be able to ride in a rut over 15mph.  You will wobble and hit the side and fall for sure.")
        assert.ok(!sim.crashed || sim.crashCause === 'rut', `rut section at ${d.s}, 25 mph: ${sim.crashCause}`);
        if (sim.crashed) thrown++;
      }
    }
  }
  assert.equal(thrown, secs.length, `straight down the middle at 25 mph only ${thrown} of ${secs.length} sections threw the rider`);
});

test('sloppy riders: weaving through at 25 mph some bail, at 7 mph none; Redwood at 10 mph is comfortable holding or changing lines, changing lines at 20 is a fall', () => {
  const weave = (d, v, amp) => {
    const sim = new BoardSim([], trailAhead(d.s, -30));
    sim.obstacles = false;
    let t = 0;
    for (; t < 40 && sim.z < d.end + 3 && !sim.crashed; t += DT) {
      const steer = Math.max(-1, Math.min(1, autopilotSteer(sim) + (sim.z > d.s - 3 ? amp * Math.sin((2 * Math.PI * t) / 1.2) : 0)));
      sim.step(DT, { thr: cruise(v)(sim), steer, jump: false });
    }
    return sim;
  };
  const steerAt = (sim, q, ahead) => {
    const nt = nearestTrail(sim.x, sim.z, {});
    const s = trailAhead(nt.s, ahead);
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const ang = Math.atan2(trailX(s) + inv * q - sim.x, s - dx * inv * q - sim.z) - sim.yaw;
    return Math.max(-1, Math.min(1, -Math.atan2(Math.sin(ang), Math.cos(ang)) * 2.6));
  };
  const redwood = (d, mph, hold = false) => {
    const sim = new BoardSim([], trailAhead(d.s, -25));
    sim.obstacles = false;
    sim.v = mph * MPH;
    for (let t = 0; t < 30 && sim.z < d.end + 3 && !sim.crashed; t += DT) {
      const q = sim.z > d.s && Math.floor(t / 1.5) % 2 === 1 ? 0.5 : -0.5; // (from one side of the tread to the other every 1.5 s)
      sim.step(DT, { thr: holdThrottle(sim.v, mph * MPH), steer: hold ? autopilotSteer(sim) : steerAt(sim, q, 3), jump: false, kick: 0 });
    }
    return sim;
  };
  const count = (f) => secs.filter((d) => f(d).crashed).length;
  const slow = count((d) => weave(d, 7 * MPH, 0.8));
  const fast = count((d) => weave(d, 25 * MPH, 0.8));
  const r10 = count((d) => redwood(d, 10));
  const r20 = count((d) => redwood(d, 20));
  const h10 = count((d) => redwood(d, 10, true));
  const h20 = count((d) => redwood(d, 20, true));
  assert.equal(slow, 0, `weaving at 7 mph: ${slow} bailed`);
  assert.ok(fast > 0, 'weaving at 25 mph: nobody bailed');
  // (the owner: "if I go into the rut that should cause me to fall": a Redwood rider at 10 mph who changes lines
  // crosses the grooves 8 to 16 degrees across, median 12: it is a crossing, so most are thrown. It was 0 of 34 before.
  // Holding the line, the grooves wander under the wheel and carry it: nobody is thrown at 10 mph.)
  assert.ok(r10 <= 1, `Redwood at 10 mph changing lines: ${r10} of ${secs.length} thrown (10 mph is the limit before falling)`);
  assert.ok(r20 > secs.length / 2, `Redwood at 20 mph changing lines: only ${r20} of ${secs.length} thrown`);
  assert.equal(h10, 0, `Redwood at 10 mph holding a line: ${h10} bailed`);
  assert.ok(h20 >= secs.length * 0.9, `Redwood at 20 mph holding a line: only ${h20} of ${secs.length} thrown (over 15 mph in a groove is a fall)`);
  console.log(`  weaving: 7 mph ${slow}, 25 mph ${fast} of ${secs.length} bailed; Redwood changing lines: 10 mph ${r10}, 20 mph ${r20}; holding a line: 10 mph ${h10}, 20 mph ${h20}`);
});

test('friends are rocked but never thrown, and ride through with the player', () => {
  // a friend's board crossing as hard as bails a player
  for (const d of crossable.slice(0, 6)) {
    const b = new Buddy(0);
    const r = cross(d, 12 * MPH, 25 * DEG, { sim: b.sim });
    assert.equal(r.sim.crashed, false, `a friend bailed crossing the ruts at ${d.s}`);
    assert.ok(r.max > RUT_BAIL, `the friend's crossing at ${d.s} was only ${r.max.toFixed(3)}`);
  }
  // and riding them with the player, at the player's pace
  for (const d of secs.slice(0, 4)) {
    const player = new BoardSim([], trailAhead(d.s, -120));
    player.obstacles = false;
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.mates = buddies.filter((o) => o !== b);
      b.nextFall = Infinity;
    }
    const nt = {};
    for (let t = 0; t < 45; t += DT) {
      nearestTrail(player.x, player.z, nt);
      player.step(DT, { thr: cruise(Math.min(7, trailSpeed(nt.s)))(player), steer: autopilotSteer(player) });
      for (const b of buddies) b.step(DT, player);
    }
    assert.equal(player.crashed, false);
    for (const b of buddies) {
      assert.equal(b.sim.crashed, false, `a friend wiped out at the rut section at ${d.s} (${b.sim.crashCause})`);
      assert.ok(b.sim.z > d.end, `a friend is stuck at the rut section at ${d.s}`);
    }
    assert.ok(trailLength(d.s, player.z) > d.len, 'the player got through');
  }
});

test('a rut fall is judged by the speed the wheel hit the ridge at, not what the kick left (health.js damage)', () => {
  // (the kick scrubs up to half the speed in the step that throws the rider: judged after it, a 20 mph bail cost a 13 mph fall)
  let n = 0;
  let worst = 1;
  for (const d of crossable) for (const mph of [15, 20, 25]) for (const deg of [10, 15, 25]) for (const sw of [1, -1]) {
    const sim = new BoardSim([], d.s);
    sim.obstacles = false;
    const s = trailAhead(d.s, 12);
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    sim.x = trailX(s) - inv * 0.9;
    sim.z = s + dx * inv * 0.9;
    sim.y = sim.fy = sim.groundY = surfaceHeight(sim.x, sim.z);
    sim.yaw = sim.moveYaw = Math.atan(dx) + deg * DEG + (sw < 0 ? Math.PI : 0);
    sim.v = mph * MPH * sw;
    sim.travelSign = sw;
    sim.measureGrade();
    let before = 0;
    let judged = null;
    sim.onCrash = (cause, v) => {
      if (cause === 'rut') judged = Math.abs(v);
    };
    for (let t = 0; t < 1.2 && !sim.crashed; t += DT) {
      before = Math.abs(sim.v);
      sim.step(DT, { thr: 0, steer: 0, jump: false });
    }
    if (judged === null) continue;
    n++;
    worst = Math.min(worst, judged / before);
  }
  assert.ok(n >= crossable.length * 4, `only ${n} rut falls`);
  assert.ok(worst > 0.98, `a rut fall judged at ${(worst * 100).toFixed(0)}% of the speed it hit at`);
});

test('a reset in ruts starts on them: no phantom climb from 0 to the ruts\' height on the first step', () => {
  const secs = trailRutSections(0, 31200);
  assert.ok(secs.length > 3);
  let tried = 0;
  let phantom = 0;
  for (const sec of secs.slice(0, 6)) {
    for (let s = sec.a; s < sec.b; s += 1.7) {
      const sim = new BoardSim([], s);
      sim.obstacles = false;
      tried++;
      sim.step(DT, { thr: 0, steer: 0, jump: false, kick: 0 });
      if (sim.rutUp) phantom++;
    }
  }
  assert.ok(tried > 100, `${tried} resets`);
  assert.equal(phantom, 0, `${phantom} of ${tried} resets in ruts began a climb on their first step`);
});
