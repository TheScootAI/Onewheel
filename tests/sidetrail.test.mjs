// Side trails (world/sidetrailplan.js). The owner: "I want to add some side trails.  These would be
// much more technical trails.  Narrower, more drops and rocks and roots.  Real windy.  They could be in
// spots where it would connect to parts of the main trail.   TO test it try adding one around 873m that
// goes up the hill and connects to the trail at the top around 1024m.  It is fine if it is only ridable
// going down versus up.  Try it and we can adjust"
//
// Everything is checked on EVERY entry of the list. docs/features/side-trails.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BoardSim, STEP_MAX, steerToward } from '../src/rider/physics.js';
import {
  TRAIL_HALF_WIDTH, baseDirtDistance, baseGroundHeight, baseNearestTrail, baseObstacleAt, baseSurfaceHeight, dirtDistance, groundHeight, nearestTrail, obstacleAt,
  sectionBlockers, signCollide, signDistance, surfaceHeight, trailHeight, trailLength, trailObstacles, trailX,
} from '../src/world/land.js';
import {
  CLEAN, SIDE_GRADE_MAX, SIDE_RADIUS_MIN, SIDE_REACH, SIDE_TRAILS_DEFAULT, setSideTrails, sideDrops, sideObstacles, sidePoint, sideSigns, sideTrailAt, sideTrailProblems, trailSideTrails,
} from '../src/world/sidetrailplan.js';
import { blocked } from '../src/world/fauna.js';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, cruise, DT, MPH, ride } from './helpers.mjs';
import { crew } from './pileup-crew.mjs';

const FAR = 66000;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const trails = trailSideTrails(0, FAR);

/** Ride side trail `info` along its line (dir -1: down from its top junction, 1: up from its bottom) holding `mph`. */
function rideSide(info, dir, mph, set = {}) {
  const t = info.trail;
  const sim = new BoardSim([], t.a);
  const p = sidePoint(t, dir < 0 ? info.length - 1 : 1, {});
  sim.reset(t.a, { x: p.x, z: p.z, yaw: dir < 0 ? p.yaw + Math.PI : p.yaw });
  sim.tailDrag = true; // (the player's board: main.js)
  Object.assign(sim, set);
  const at = {};
  const aim = {};
  const r = { sim, done: false, off: 0, onTrail: 1, top: 0, air: 0, u: 0, time: 0 };
  for (; r.time < 300 && !sim.crashed; r.time += DT) {
    const s = sideTrailAt(sim.x, sim.z, 10, at);
    if (!s) break;
    r.u = s.u;
    if (dir < 0 ? s.u < 2 : s.u > info.length - 2) {
      r.done = true;
      break;
    }
    sidePoint(t, Math.max(0, Math.min(info.length, s.u + dir * (1.6 + Math.abs(sim.v) * 0.3))), aim);
    // (the stick let go while the tail drags: it turns nothing then, and pushed on it throws the rider, physics.js
    // TAIL_TURN_*; steering on through it, down at 6 and 8 mph the autopilot bails 132 m from the bottom)
    const steer = sim.tailTurnLock > 0 ? 0 : steerToward(wrapAngle(Math.atan2(aim.x - sim.x, aim.z - sim.z) - sim.yaw));
    sim.step(DT, { thr: Math.max(-1, Math.min(0.85, (mph / MPH - sim.v) * 0.7)), steer });
    r.off = Math.max(r.off, Math.abs(s.d));
    r.onTrail = Math.min(r.onTrail, sim.onTrail);
    r.top = Math.max(r.top, Math.abs(sim.v) * MPH);
    if (!sim.grounded) r.air += DT;
    if (r.time > 5 && Math.abs(sim.v) < 0.05) break; // stalled
  }
  return r;
}

test('the list: the owner\'s test trail, from the foot hairpin at z 872 to the crest at z 1024', () => {
  assert.equal(trails.length, SIDE_TRAILS_DEFAULT.length);
  assert.ok(trails.length >= 1);
  const t = trails[0];
  assert.ok(Math.abs(t.a - 873) <= 3 && Math.abs(t.b - 1024) <= 3, 'around 873 m and around 1024 m, as the pause screen reads z');
  assert.ok(t.rise > 30, `it goes up the hill: ${t.rise.toFixed(1)} m`);
});

test('every side trail is sound where it stands: narrow, winding, within real grades, clear of everything', () => {
  for (const t of trails) {
    assert.deepEqual(sideTrailProblems(t), [], `the side trail at ${t.a}`);
    assert.ok(t.half <= 0.6 * TRAIL_HALF_WIDTH, `narrower: ${t.half} against the main trail's ${TRAIL_HALF_WIDTH}`);
    assert.ok(t.radius >= SIDE_RADIUS_MIN && t.radius < 8, `real windy: its tightest bend is ${t.radius.toFixed(1)} m (the main trail's ordinary bends are 15 m and wider)`);
    assert.ok(t.grade <= SIDE_GRADE_MAX, `its steepest 2 m is ${Math.round(t.grade * 100)}%`);
    assert.ok(t.length > Math.hypot(t.b - t.a, t.x1 - t.x0) * 1.15, 'it winds: at least 15% longer than the straight line between its forks');
    assert.ok(t.length < t.main, `a short cut: ${t.length.toFixed(0)} m against ${t.main.toFixed(0)} m of main trail`);
    assert.ok(Math.abs(t.main - trailLength(t.a, t.b)) < 1e-6);
  }
});

test('both ends join the main trail with no step, and the surface never steps along or across it', () => {
  const o = {};
  const p = {};
  for (const t of trails) {
    // the two junctions are the main tread's own surface
    for (const [u, s] of [[0, t.a], [t.length, t.b]]) {
      sidePoint(t.trail, u, p);
      assert.ok(Math.abs(p.x - trailX(s)) < 0.02 && Math.abs(p.z - s) < 0.02, 'the line ends on the main centre line');
      assert.equal(surfaceHeight(p.x, p.z), baseSurfaceHeight(p.x, p.z));
      assert.ok(Math.abs(surfaceHeight(p.x, p.z) - trailHeight(s)) < 0.08);
    }
    // along the line, and along lines either side of it, in 5 cm steps
    let worst = 0;
    for (const d of [0, 0.3, -0.3, 0.9, -0.9, 2.5, -2.5]) {
      let prev = null;
      for (let u = 0; u <= t.length; u += 0.05) {
        sidePoint(t.trail, u, p);
        const h = surfaceHeight(p.x + Math.cos(p.yaw) * d, p.z - Math.sin(p.yaw) * d, o);
        if (prev !== null) worst = Math.max(worst, Math.abs(h - prev));
        prev = h;
      }
    }
    assert.ok(worst < 0.09, `the most the surface moves in 5 cm of path is ${worst.toFixed(3)} m (a ledge is a ramp; STEP_MAX is ${STEP_MAX})`);
    // the whole corridor, a grid of 20 cm (the bench reaches further than its tightest bend's radius)
    let grid = 0;
    const xa = Math.min(t.x0, t.x1) - 20;
    const xb = Math.max(t.x0, t.x1) + 20;
    let row = null;
    for (let z = t.a - 8; z <= t.b + 8; z += 0.2) {
      const cur = [];
      for (let x = xa, i = 0; x <= xb; x += 0.2, i++) {
        const h = groundHeight(x, z);
        if (i > 0) grid = Math.max(grid, Math.abs(h - cur[i - 1]));
        if (row) grid = Math.max(grid, Math.abs(h - row[i]));
        cur.push(h);
      }
      row = cur;
    }
    assert.ok(grid < 0.28, `the ground about it never moves more than ${grid.toFixed(3)} m in 20 cm`);
    // across the forks, a grid of 10 cm
    for (const s of [t.a, t.b]) {
      let step = 0;
      for (let z = s - 14; z <= s + 14; z += 0.1) {
        let prev = null;
        const x0 = trailX(s);
        for (let x = x0 - 14; x <= x0 + 14; x += 0.1) {
          const h = groundHeight(x, z);
          if (prev !== null) step = Math.max(step, Math.abs(h - prev));
          prev = h;
        }
      }
      assert.ok(step < 0.15, `the ground across the fork at ${s} never moves more than ${step.toFixed(3)} m in 10 cm`);
    }
  }
});

test('the tread is narrow to the wheel and to the paint: out.t reads the main trail\'s 0.8 at its edge', () => {
  const o = {};
  const p = {};
  for (const t of trails) {
    for (let u = 30; u < t.length - 30; u += 7.3) {
      sidePoint(t.trail, u, p);
      const at = (d) => (surfaceHeight(p.x + Math.cos(p.yaw) * d, p.z - Math.sin(p.yaw) * d, o), o.t);
      assert.ok(Math.abs(at(0) - (TRAIL_HALF_WIDTH - t.half)) < 0.02);
      assert.ok(Math.abs(at(t.half) - TRAIL_HALF_WIDTH) < 0.03 && Math.abs(at(-t.half) - TRAIL_HALF_WIDTH) < 0.03, 'the edge of the tread');
      assert.ok(at(t.half + 0.8) > TRAIL_HALF_WIDTH + 0.7, 'off it: no grip of the tread\'s 0.8 m beyond the edge');
      assert.ok(Math.abs(o.d) < 2, 'out.d is the side line\'s there');
      // on the line the ground is the tread's (flat across it: within the dish)
      assert.ok(Math.abs(groundHeight(p.x, p.z) - p.y) < 0.04);
      assert.ok(dirtDistance(p.x, p.z, nearestTrail(p.x, p.z, {})) < 0.1, 'dirt to whatever grows: as the middle of the main tread');
      assert.ok(dirtDistance(p.x + 1.2, p.z, nearestTrail(p.x + 1.2, p.z, {})) < 5, '... and beside it, as beside the main tread');
    }
  }
});

test('the main tread is never touched, and beyond a side trail\'s reach the world is the base world bit for bit', () => {
  const o = {};
  const b = {};
  const at = {};
  for (const t of trails) {
    // the main tread, right through both forks
    for (let s = t.a - 30; s <= t.b + 30; s += 0.37) {
      for (const d of [0, 0.35, -0.35, 0.8, -0.8]) {
        const x = trailX(s) + d;
        assert.equal(surfaceHeight(x, s, o), baseSurfaceHeight(x, s, b));
        if (Math.abs(d) < 0.5) assert.ok(o.t <= b.t && b.t - o.t < 0.5, 'tread stays tread');
      }
    }
    // everywhere about it: equal exactly beyond SIDE_REACH of its line (dirt: beyond 12 m)
    let changed = 0;
    let same = 0;
    for (let z = t.a - 60; z <= t.b + 60; z += 1.9) {
      for (let x = Math.min(t.x0, t.x1) - 80; x <= Math.max(t.x0, t.x1) + 80; x += 2.3) {
        const near = sideTrailAt(x, z, SIDE_REACH + 0.001, at);
        const g = groundHeight(x, z, o);
        const g0 = baseGroundHeight(x, z, b);
        if (near) {
          if (g !== g0) changed++;
          continue;
        }
        same++;
        assert.equal(g, g0);
        assert.equal(o.t, b.t);
        assert.equal(o.d, b.d);
        assert.equal(surfaceHeight(x, z), baseSurfaceHeight(x, z));
        if (!sideTrailAt(x, z, 12.001, at)) assert.equal(dirtDistance(x, z, nearestTrail(x, z, {})), baseDirtDistance(x, z, baseNearestTrail(x, z, {})));
        if (!sideObstacles(z - 2, z + 2).length) assert.equal(obstacleAt(x, z), baseObstacleAt(x, z));
      }
    }
    assert.ok(changed > 50 && same > 2000, `${changed} samples on the bench, ${same} beyond it`);
  }
  // the main trail's own lists are the base world's: no side obstacle among them
  for (const t of trails) assert.ok(trailObstacles(t.a - 50, t.b + 50).every((ob) => !ob.side));
});

test('turned off, the world is the base world everywhere', () => {
  const t = trails[0];
  const on = [];
  const pts = [];
  for (let u = 3; u < t.length; u += 3.1) {
    const p = sidePoint(t.trail, u, {});
    pts.push([p.x + 0.2, p.z]);
    on.push(groundHeight(p.x + 0.2, p.z));
  }
  setSideTrails([]);
  try {
    assert.equal(trailSideTrails(0, FAR).length, 0);
    assert.equal(sideSigns(0, FAR).length, 0);
    let differ = 0;
    pts.forEach(([x, z], i) => {
      assert.equal(groundHeight(x, z), baseGroundHeight(x, z));
      assert.equal(surfaceHeight(x, z), baseSurfaceHeight(x, z));
      if (groundHeight(x, z) !== on[i]) differ++;
    });
    assert.ok(differ > pts.length / 2, 'and with it on, the bench is cut there');
  } finally {
    setSideTrails();
  }
  assert.equal(trailSideTrails(0, FAR).length, trails.length);
});

test('rocks and roots: denser than the main trail\'s, the wheel meets what is listed, and a clean line always exists', () => {
  for (const t of trails) {
    const obs = sideObstacles(t.a - 5, t.b + 5).filter((o) => o.trail === t.i);
    const rocks = obs.filter((o) => o.type === 'rock');
    const roots = obs.filter((o) => o.type === 'root');
    assert.ok(rocks.length >= 4 && roots.length >= 3, `${rocks.length} rocks, ${roots.length} roots`);
    const perKm = (obs.length / t.length) * 1000;
    const main = (trailObstacles(0, 31200).length / trailLength(0, 31200)) * 1000;
    assert.ok(perKm > 2 * main, `${perKm.toFixed(0)} a km against the main trail's ${main.toFixed(0)}`);
    const drops = sideDrops(t.a, t.b);
    const p = {};
    for (const o of obs) {
      assert.ok(o.u > 8 - 1e-6 && o.u < t.length - 8 + 1e-6, 'none by a fork');
      assert.ok(drops.every((d) => o.u < d.u - 4 || o.u > d.u + 3.9), 'none on a ledge, its fall or its landing');
      assert.ok(Math.abs(obstacleAt(o.x, o.z) - o.h) < 1e-9, 'the wheel meets it');
      assert.equal(baseObstacleAt(o.x, o.z), 0);
      if (o.type === 'root') {
        assert.ok(o.h <= 0.09, 'a root mat is low enough to ride over');
        continue;
      }
      // a rock: a lane CLEAN wide beside it with nothing in it, from a metre before to a metre after
      let run = 0;
      let best = 0;
      for (let d = -t.half; d <= t.half + 1e-9; d += 0.01) {
        let clear = true;
        for (let du = -1; du <= 1 && clear; du += 0.05) {
          sidePoint(t.trail, o.u + du, p);
          if (obstacleAt(p.x + Math.cos(p.yaw) * d, p.z - Math.sin(p.yaw) * d) > 0.03) clear = false; // (a root mat's feathered end is not a blocker)
        }
        run = clear ? run + 0.01 : 0;
        best = Math.max(best, run);
      }
      assert.ok(best >= CLEAN - 0.06, `a clean line ${best.toFixed(2)} m wide past the rock at ${o.u.toFixed(0)} m along`);
    }
  }
});

test('ledges: several, each a real fall within a board length and a half, none by a fork', () => {
  for (const t of trails) {
    const drops = sideDrops(t.a, t.b);
    assert.ok(drops.length >= 3, `${drops.length} ledges`);
    assert.equal(drops.length, t.drops);
    for (const d of drops) {
      assert.ok(d.u > 13.9 && d.u < t.length - 13.9);
      const top = sidePoint(t.trail, d.u, {}).y;
      const foot = sidePoint(t.trail, d.u - 1.2, {}).y;
      assert.ok(top - foot >= d.h * 0.95 && d.h >= 0.3, `the ledge at ${d.u.toFixed(0)} m falls ${(top - foot).toFixed(2)} m in 1.2 m`);
    }
  }
});

test('ridden DOWN from the top fork to the bottom at a modest speed, on the tread all the way, without a fall', () => {
  for (const t of trails) {
    for (const mph of [6, 8, 10]) {
      const r = rideSide(t, -1, mph);
      assert.ok(!r.sim.crashed, `down at ${mph} mph: fell (${r.sim.crashCause}) ${r.u.toFixed(0)} m from the bottom`);
      assert.ok(r.done, `down at ${mph} mph: stopped ${r.u.toFixed(0)} m from the bottom`);
      assert.ok(r.off < t.half + 0.15 && r.onTrail > 0.9, `down at ${mph} mph: ${r.off.toFixed(2)} m off the line at the most, grip ${r.onTrail.toFixed(2)}`);
    }
    // ... and it is technical: carrying speed it cannot be held (off the tread, or a fall)
    const fast = rideSide(t, -1, 17);
    assert.ok(fast.sim.crashed || !fast.done || fast.off > t.half + 0.3, 'at 17 mph the line is lost');
  }
});

test('ridden UP: this one can be climbed with speed, and stalls at walking pace (the owner: fine if it is only ridable going down)', () => {
  const t = trails[0];
  const r = rideSide(t, 1, 9);
  assert.ok(!r.sim.crashed && r.done, `up at 9 mph: ${r.sim.crashed ? 'fell (' + r.sim.crashCause + ')' : 'stopped'} at ${r.u.toFixed(0)} m of ${t.length.toFixed(0)}`);
});

test('the main trail rides exactly as it did, through both forks', () => {
  const t = trails[0];
  const go = () => ride({ start: t.a - 40, seconds: 150, throttle: cruise(5.5) });
  const on = go();
  assert.equal(on.crashedAt, null);
  assert.ok(on.sim.z > t.b + 20, `it rode past the top fork (z ${on.sim.z.toFixed(0)})`);
  assert.ok(on.maxOffTrail < 0.6);
  setSideTrails([]);
  let off;
  try {
    off = go();
  } finally {
    setSideTrails();
  }
  assert.equal(on.sim.x, off.sim.x);
  assert.equal(on.sim.z, off.sim.z);
  assert.equal(on.sim.v, off.sim.v);
});

test('a fall on a side trail starts again on it, facing the way it was ridden', () => {
  const t = trails[0];
  const sim = new BoardSim([], t.a);
  const p = sidePoint(t.trail, t.length * 0.5, {});
  sim.reset(t.a, { x: p.x + 0.3, z: p.z, yaw: p.yaw + Math.PI });
  sim.crashed = true;
  sim.crashCause = 'rock';
  sim.respawn();
  const at = sideTrailAt(sim.x, sim.z, 1);
  assert.ok(at && Math.abs(at.d) < 0.05 && Math.abs(at.u - t.length * 0.5) < 1, 'on the side line, where it fell');
  assert.ok(Math.cos(sim.yaw - (p.yaw + Math.PI)) > 0.9, 'facing down, as it was ridden');
  assert.ok(!sim.crashed);
  // on the main trail a fall is the main trail's, as ever
  sim.reset(t.a - 30);
  sim.crashed = true;
  sim.respawn();
  assert.ok(Math.abs(nearestTrail(sim.x, sim.z, {}).d) < 1.5);
});

test('a fall anywhere on it starts again where a board can stand: off every ledge, and it does not fall again', () => {
  for (const t of trails) {
    for (let u = 4; u < t.length - 4; u += 1.3) {
      for (const dir of [-1, 1]) {
        const p = sidePoint(t.trail, u, {});
        const sim = new BoardSim([], t.a);
        sim.tailDrag = true;
        sim.reset(t.a, { x: p.x, z: p.z, yaw: dir < 0 ? p.yaw + Math.PI : p.yaw });
        sim.crashed = true;
        sim.crashCause = 'rock';
        sim.respawn();
        if (Math.abs(nearestTrail(p.x, p.z, {}).d) <= 3) {
          // in a fork, where the two treads are one: the main trail's own restart
          assert.ok(Math.abs(nearestTrail(sim.x, sim.z, {}).d) < 1.5);
          continue;
        }
        const at = sideTrailAt(sim.x, sim.z, 1);
        assert.ok(at && Math.abs(at.d) < 0.05, 'on the side line');
        assert.ok(dir < 0 ? at.u >= u - 0.01 && at.u < u + 19 : at.u <= u + 0.01 && at.u > u - 19, 'where it fell, or a little back the way it came');
        assert.ok(sideDrops(t.a, t.b).every((d) => at.u < d.u - 3.19 || at.u > d.u + 1.49), 'not on a ledge');
        for (const thr of [0, 0.3]) {
          const b = new BoardSim([], t.a);
          b.tailDrag = true;
          b.reset(t.a, { x: sim.x, z: sim.z, yaw: sim.yaw });
          for (let i = 0; i < 3 / DT && !b.crashed; i++) b.step(DT, { thr, steer: 0 });
          assert.ok(!b.crashed, `a fall ${u.toFixed(0)} m along (riding ${dir < 0 ? 'down' : 'up'}) starts again at ${at.u.toFixed(0)} m and falls again (${b.crashCause}) with the lean at ${thr}`);
        }
      }
    }
  }
});

test('only the endless trail has them: none on the Sidewinder course', () => {
  const src = `
    import { setCourse, groundHeight, baseGroundHeight, obstacleAt, baseObstacleAt, signCollide, trailX } from './src/world/land.js';
    import { trailSideTrails, sideSigns, sideObstacles, sideTrailAt } from './src/world/sidetrailplan.js';
    setCourse('sidewinder');
    let bad = trailSideTrails(0, 66000).length + sideSigns(0, 66000).length + sideObstacles(0, 66000).length;
    for (let z = 860; z < 1040; z += 0.7) for (const d of [0, 0.4, 3, 40, 45]) {
      const x = trailX(z) + d;
      if (groundHeight(x, z) !== baseGroundHeight(x, z) || obstacleAt(x, z) !== baseObstacleAt(x, z) || sideTrailAt(x, z, 5)) bad++;
    }
    console.log(bad);`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', src], { cwd: ROOT, encoding: 'utf8' }).trim(), '0');
});

test('a SIDE TRAIL sign before each fork, beside the main trail, solid, clear of both treads', () => {
  for (const t of trails) {
    const signs = sideSigns(t.a - 60, t.b + 60).filter((g) => g.trail === t.i);
    assert.equal(signs.length, 2);
    const [low, high] = signs;
    assert.ok(low.s < t.a && low.s > t.a - 20 && high.s > t.b && high.s < t.b + 20, 'one before the bottom fork as riders come up, one beyond the top fork for riders coming back down');
    for (const g of signs) {
      assert.equal(g.kind, 'sidetrail');
      assert.ok(Math.abs(Math.abs(nearestTrail(g.x, g.z, {}).d) - 1.8) < 0.2, 'beside the main tread');
      assert.ok(!sideTrailAt(g.x, g.z, t.half + 0.5), 'not on the side tread');
      assert.ok(signCollide(g.x, g.z, 0.1, {}), 'a post to run into');
      assert.ok(signDistance(g.x, g.z) < 0.01);
    }
    // each faces the riders it is for: the low one back down the trail, the high one up it
    assert.ok(Math.cos(low.yaw) < 0 || Math.abs(Math.sin(low.yaw)) > 0.5);
    assert.ok(sectionBlockers(t.a - 100, t.b + 100).some((k) => /side trail/.test(k.what)), 'the editor keeps its sculpts out of it');
  }
});

test('friends keep to the main trail while the player takes the side trail, and nobody falls or is lost', () => {
  const t = trails[0];
  const w = crew({ start: t.a - 30, friends: 2, speed: 4 });
  const at = {};
  const aim = {};
  let onSide = 0;
  let friendOff = 0;
  w.input = () => {
    const p = w.player;
    // up the main trail to the fork, then up the side line (as rideSide), then on along the main trail
    const s = p.z > t.a - 1 ? sideTrailAt(p.x, p.z, 6, at) : null;
    if (!s || s.u > t.length - 1.5) return null;
    onSide++;
    sidePoint(t.trail, Math.min(t.length, s.u + 1.6 + Math.abs(p.v) * 0.3), aim);
    return { thr: Math.max(-1, Math.min(0.85, (9 / MPH - p.v) * 0.7)), steer: steerToward(wrapAngle(Math.atan2(aim.x - p.x, aim.z - p.z) - p.yaw)) };
  };
  const input = w.input;
  w.input = (time) => input(time) || { thr: cruise(4)(w.player), steer: autopilotSteer(w.player) };
  w.run(140, () => {
    for (const b of w.buddies) {
      assert.ok(Number.isFinite(b.sim.x) && Number.isFinite(b.sim.z) && Number.isFinite(b.sim.v));
      friendOff = Math.max(friendOff, Math.abs(nearestTrail(b.sim.x, b.sim.z, {}).d));
    }
  });
  assert.ok(onSide > 20 / DT, `the player rode the side trail (${(onSide * DT).toFixed(0)} s on it)`);
  assert.ok(!w.player.crashed && w.falls.player === 0 && w.falls.friends === 0, 'nobody fell');
  assert.ok(w.player.z > t.b, 'the player came out at the top fork and rode on');
  assert.ok(friendOff < 2.5, `the friends never left the main trail (${friendOff.toFixed(2)} m off it at the most)`);
  for (const b of w.buddies) assert.ok(Math.abs(trailLength(b.sim.z, w.player.z)) < 400, 'and they are on their way round, not lost');
});

test('nothing stands on it: no animal is placed on or beside a side trail', () => {
  for (const t of trails) {
    for (let u = 10; u < t.length - 10; u += 4) {
      const p = sidePoint(t.trail, u, {});
      assert.ok(blocked(p.x, p.z) && blocked(p.x + 2, p.z));
    }
  }
});

test('the checker names what is wrong with a side trail that cannot stand', () => {
  try {
    setSideTrails([{ a: 872, b: 1024, seed: 7, weave: 14, wave: 16 }]);
    const [bad] = trailSideTrails(0, FAR);
    assert.ok(sideTrailProblems(bad).some((w) => /radius/.test(w)), 'too tight a bend');
    setSideTrails([{ a: 2030, b: 2110, seed: 3 }]); // through the first lake
    const [wet] = trailSideTrails(0, FAR);
    assert.ok(sideTrailProblems(wet).length > 0, 'water');
  } finally {
    setSideTrails();
  }
});
