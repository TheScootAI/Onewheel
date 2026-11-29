// Mountains (src/world/land.js): a ridge across the route that the trail climbs in
// switchbacks, follows along a level crest to a lookout, and comes down the same way.
// A metre of the trail parameter (world z) is up to 3.5 metres of trail on a switchback, so
// everything here is measured along the trail (trailAhead, trailLength).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { groundHeight, nearestTrail, trailAhead, trailCurvature, trailDX, trailHeight, trailLength, trailPlaces, trailX, TRAIL_HALF_WIDTH } from '../src/world/land.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

// the cheap checks of the shape run on every mountain in 30 km; the costly ones on the first two, the rides on the first
const MOUNTAINS = trailPlaces(0, 30000).filter((p) => p.type === 'mountain');
const NEAR = MOUNTAINS.filter((m) => m.s0 < 6000); // (only the first, now: the second mountain slot, at 4.2 km, is a Sidewinder: tests/sidewinder.test.mjs)
const first = MOUNTAINS[0];

test('there are mountains on the route, described like any other place', () => {
  assert.ok(NEAR.length >= 1 && MOUNTAINS.length >= 7, `${NEAR.length} mountains in the first 6 km, ${MOUNTAINS.length} in 30`);
  for (const m of MOUNTAINS) {
    for (const f of ['s0', 'top', 'lx', 'lz', 'xc', 'side', 'half']) assert.ok(Number.isFinite(m[f]), `mountain at ${m.s0}: ${f}`);
    assert.ok(m.side === 1 || m.side === -1);
    // the lookout is the apex of the hairpin on the crest: on the trail, square to z, in a tight bend, at crest height
    assert.ok(Math.abs(m.lz - m.s0) < 30, `mountain at ${m.s0}: the lookout is ${(m.lz - m.s0).toFixed(1)} m from the middle of the crest`);
    assert.ok(Math.abs(trailX(m.lz) - m.lx) < 0.05, `mountain at ${m.s0}: the lookout is off the trail`);
    assert.ok(Math.abs(trailDX(m.lz)) < 0.02, `mountain at ${m.s0}: the lookout is not the apex of the hairpin`);
    assert.ok(1 / trailCurvature(m.lz) < 12, `mountain at ${m.s0}: no hairpin at the lookout (${(1 / trailCurvature(m.lz)).toFixed(0)} m radius)`);
    assert.ok(Math.abs(trailHeight(m.lz) - trailHeight(m.s0)) < 0.05, `mountain at ${m.s0}: the lookout is not on the crest`);
  }
});

test('the tread climbs to a level crest and comes back down, never steeper than 15% a metre of trail', () => {
  for (const m of MOUNTAINS) {
    const crest = trailHeight(m.s0);
    const up = crest - trailHeight(m.s0 - m.half);
    const down = crest - trailHeight(m.s0 + m.half);
    assert.ok(up >= 25 && down >= 25 && Math.max(up, down) >= 30 && m.top >= 25, `mountain at ${m.s0}: climbs ${up.toFixed(1)} m, comes down ${down.toFixed(1)} m`);
    let lo = Infinity;
    let hi = -Infinity;
    for (let s = m.s0 - 34; s <= m.s0 + 34; s += 0.5) {
      lo = Math.min(lo, trailHeight(s));
      hi = Math.max(hi, trailHeight(s));
    }
    assert.ok(hi - lo < 0.1, `mountain at ${m.s0}: the crest varies ${(hi - lo).toFixed(2)} m`);
    let steepest = 0;
    let at = 0;
    for (let s = m.s0 - 205; s < m.s0 + 205; ) {
      const s2 = trailAhead(s, 1);
      const g = Math.abs(trailHeight(s2) - trailHeight(s)) / trailLength(s, s2);
      if (g > steepest) [steepest, at] = [g, s - m.s0];
      s = s2;
    }
    assert.ok(steepest <= 0.15, `mountain at ${m.s0}: ${(steepest * 100).toFixed(1)}% at ${at.toFixed(0)}`);
  }
});

test('no bend on a mountain is tighter than 6 m, and nearestTrail picks the right switchback', () => {
  for (const m of MOUNTAINS) {
    let tightest = Infinity;
    let at = 0;
    for (let s = m.s0 - m.half - 20; s < m.s0 + m.half + 20; s += 0.25) {
      const R = 1 / trailCurvature(s);
      if (R < tightest) [tightest, at] = [R, s - m.s0];
    }
    assert.ok(tightest >= 6, `mountain at ${m.s0}: a bend of ${tightest.toFixed(1)} m radius at ${at.toFixed(0)}`);
  }
  for (const m of NEAR) {
    // points within 8 m of the trail anywhere in the zone and just beyond its ends, against a
    // brute-force search (a leg within 8 m of a point is within 8 m of it in z)
    let seed = 4242;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let worst = 0;
    for (let i = 0; i < 500; i++) {
      const s = m.s0 + (rnd() * 2 - 1) * (m.half + 10);
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const d = (rnd() * 2 - 1) * 8;
      const x = trailX(s) + inv * d;
      const z = s - dx * inv * d;
      let best = Infinity;
      for (let t = z - 9; t <= z + 9; t += 0.01) best = Math.min(best, Math.hypot(trailX(t) - x, t - z));
      if (best > 8) continue;
      worst = Math.max(worst, Math.abs(Math.abs(nearestTrail(x, z, {}).d) - best));
    }
    assert.ok(worst < 0.2, `mountain at ${m.s0}: nearestTrail off by ${worst.toFixed(2)} m`);
  }
});

test('on a mountain the tread is level across and the ground never steps', () => {
  for (const m of NEAR) {
    let tilt = 0;
    for (let s = m.s0 - m.half; s < m.s0 + m.half; s += 0.5) {
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const a = groundHeight(trailX(s) + inv * 0.6, s - dx * inv * 0.6);
      const b = groundHeight(trailX(s) - inv * 0.6, s + dx * inv * 0.6);
      tilt = Math.max(tilt, Math.abs(a - b));
    }
    assert.ok(tilt < 0.02, `mountain at ${m.s0}: the tread tilts ${(tilt * 100).toFixed(1)} cm across`);
    // straight lines across the whole zone, in 0.2 m steps
    let seed = 99;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let step = 0;
    for (let i = 0; i < 160; i++) {
      const x0 = m.xc + (rnd() * 2 - 1) * 160;
      const z0 = m.s0 + (rnd() * 2 - 1) * (m.half + 20);
      const a = rnd() * Math.PI * 2;
      let prev = groundHeight(x0, z0);
      for (let t = 0.2; t < 60; t += 0.2) {
        const h = groundHeight(x0 + Math.cos(a) * t, z0 + Math.sin(a) * t);
        step = Math.max(step, Math.abs(h - prev));
        prev = h;
      }
    }
    assert.ok(step < 0.45, `mountain at ${m.s0}: the ground steps ${step.toFixed(2)} m in 0.2 m`);
  }
});

test('the autopilot and the friends ride the whole mountain at any speed, slowing for the hairpins', () => {
  const zone = (s) => Math.abs(s - first.s0) < first.half;
  const start = first.s0 - first.half - 30;
  const end = first.s0 + first.half + 10;
  const limit = TRAIL_HALF_WIDTH + 0.3;
  for (const speed of [4, 7, 10]) {
    const player = new BoardSim([], start);
    player.obstacles = false;
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.nextFall = Infinity;
      b.yieldIn = Infinity; // (this test is about the hairpins: nobody eases off)
    }
    let off = 0;
    const friendOff = [0, 0];
    const ahead = [0, 0];
    const furthest = [0, 0];
    let n = 0;
    let fastest = 0;
    let t = 0;
    const nt = {};
    for (; t < 400 && player.z < end; t += DT) {
      player.step(DT, { thr: autopilotThrottle(player, cruise(speed)(player)), steer: autopilotSteer(player) });
      assert.equal(player.crashed, false, `${speed} m/s: the autopilot wiped out (${player.crashCause}) at ${player.z.toFixed(0)}`);
      for (const b of buddies) {
        b.step(DT, player);
        assert.equal(b.sim.crashed, false, `${speed} m/s: a friend wiped out (${b.sim.crashCause}) at ${b.sim.z.toFixed(0)}`);
      }
      nearestTrail(player.x, player.z, nt);
      if (!zone(nt.s)) continue;
      off = Math.max(off, Math.abs(nt.d));
      // (on the climb itself: the last 45 m at either end of the zone are ordinary trail again, whose
      // rollers a rider now pumps for half a metre a second: see physics.js PUMP)
      if (Math.abs(nt.s - first.s0) < first.half - 45) fastest = Math.max(fastest, player.v);
      n++;
      buddies.forEach((b, i) => {
        if (b.age - b.waitedAt > 8) friendOff[i] = Math.max(friendOff[i], Math.abs(nearestTrail(b.sim.x, b.sim.z, nt).d)); // (pulled over: beside the tread on purpose)
        if (b.gap > 1) ahead[i]++;
        furthest[i] = Math.max(furthest[i], b.gap);
      });
    }
    assert.ok(player.z >= end, `${speed} m/s: only got to ${player.z.toFixed(0)} in ${t.toFixed(0)} s`);
    assert.ok(off < limit, `${speed} m/s: the autopilot ran ${off.toFixed(2)} m off the centre line`);
    assert.ok(fastest < speed + 0.5, `${speed} m/s: ran away to ${fastest.toFixed(1)} m/s`);
    buddies.forEach((b, i) => {
      assert.ok(friendOff[i] < limit, `${speed} m/s: a friend ran ${friendOff[i].toFixed(2)} m off the centre line`);
      assert.ok(ahead[i] / n > 0.8, `${speed} m/s: a friend was ahead only ${Math.round((100 * ahead[i]) / n)}% of the climb`);
      // (a friend has a pace of its own and may get well ahead of a slow player before it pulls over: buddy.js WAIT_GAP)
      assert.ok(furthest[i] < 160, `${speed} m/s: a friend got ${furthest[i].toFixed(0)} m of trail ahead`);
    });
  }
});
