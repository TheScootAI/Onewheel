// Mountains (src/world/land.js): a ridge across the route that the trail climbs in
// switchbacks, follows along a level crest to a lookout, and comes down the same way.
// A metre of the trail parameter (world z) is up to 3.5 metres of trail on a switchback, so
// everything here is measured along the trail (trailAhead, trailLength).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, bodyPoints } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { groundHeight, mountainLegLift, lookoutCollide, lookoutPlan, nearestTrail, solidClearance, trailAhead, trailCurvature, trailDX, trailHeight, trailLength, trailPlaces, trailX, LANDMARK_CLEAR, LOOKOUTS, TRAIL_HALF_WIDTH } from '../src/world/land.js';
import { autopilotSteer, autopilotThrottle, cruise, DT, leanInto, rideAt } from './helpers.mjs';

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

// (the face is built at its design grade, never steeper than 15% a metre of trail; a leg's swells ride on it, up to 20%:
// "Mountain legs", tests/mountainlegs.test.mjs. The bound was 15% on the tread itself until the swells, 2026-12-10)
test('the tread climbs to a level crest and comes back down, never steeper than 15% a metre of trail under the swells', () => {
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
    let swelled = 0;
    const face = (s) => trailHeight(s) - mountainLegLift(s);
    for (let s = m.s0 - 205; s < m.s0 + 205; ) {
      const s2 = trailAhead(s, 1);
      const len = trailLength(s, s2);
      const g = Math.abs(face(s2) - face(s)) / len;
      if (g > steepest) [steepest, at] = [g, s - m.s0];
      swelled = Math.max(swelled, Math.abs(trailHeight(s2) - trailHeight(s)) / len);
      s = s2;
    }
    assert.ok(steepest <= 0.15, `mountain at ${m.s0}: ${(steepest * 100).toFixed(1)}% at ${at.toFixed(0)}`);
    assert.ok(swelled <= 0.2, `mountain at ${m.s0}: ${(swelled * 100).toFixed(1)}% with the legs' swells`);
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
    const player = new BoardSim([LOOKOUTS], start); // (the lookout's bench, fence, signpost and cairn: solid, and never in the way)
    player.obstacles = false;
    const buddies = [new Buddy(0, [LOOKOUTS]), new Buddy(1, [LOOKOUTS])];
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
    assert.equal(player.bodyHits + player.bodyBumps, 0, `${speed} m/s: the rider's body touched the lookout's furniture`);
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

// The lookout's furniture is solid (the owner, at the first one, a Vista at km 1.0: "I was able to ride right
// through all these objects.   All objects like these should be collisions"). land.js lookoutPlan lists the
// pieces structures.js draws and the solids LOOKOUTS runs a board and a leaning body into: the same plan.
/** The heading from a fence bay (a thin box along `yaw`) square out to the side (x, z) is on. */
const perpTowards = (o, x, z) => {
  const a = o.yaw + Math.PI / 2;
  return (x - o.x) * Math.sin(a) + (z - o.z) * Math.cos(a) > 0 ? a : a + Math.PI;
};
const KINDS = (plan) => {
  const by = { bench: [], post: [], bay: [], signpost: [], cairn: [] };
  for (const o of plan.solids) {
    if (o.hw !== undefined) (o.hw > 0.1 ? by.bench : by.bay).push(o);
    else if (o.r >= 0.4) by.cairn.push(o);
    else if (o.r > 0.1) by.signpost.push(o);
    else by.post.push(o);
  }
  return by;
};

test('the lookout: every piece drawn near the ground stands in a solid, and no solid is within LANDMARK_CLEAR of the centre line', () => {
  let n = 0;
  for (const m of MOUNTAINS) {
    const plan = lookoutPlan(m);
    const by = KINDS(plan);
    assert.equal(by.bench.length + by.signpost.length + by.cairn.length, 3, `mountain at ${m.s0}: a bench, a signpost and a cairn (${JSON.stringify(Object.keys(by).map((k) => by[k].length))})`);
    assert.ok(by.post.length >= 7 && by.bay.length >= 6, `mountain at ${m.s0}: ${by.post.length} posts and ${by.bay.length} bays of fence`);
    for (const [x, y, z, , , , , , , ] of [...plan.boxes, ...plan.logs]) {
      if (y - groundHeight(x, z) > 1.2) continue; // (the signboards and the cap are over a rider's head)
      assert.ok(lookoutCollide(x, z, 0.05, {}), `mountain at ${m.s0}: a piece at ${x.toFixed(1)}, ${z.toFixed(1)} is in no solid`);
      n++;
    }
    for (const o of plan.solids) {
      const c = solidClearance(o);
      assert.ok(c >= LANDMARK_CLEAR, `mountain at ${m.s0}: a solid ${c.toFixed(2)} m from the centre line`);
      assert.ok(o.top > groundHeight(o.x, o.z) + 0.4 && o.top < groundHeight(o.x, o.z) + 2.6, `mountain at ${m.s0}: a top ${(o.top - groundHeight(o.x, o.z)).toFixed(2)} m up`);
    }
    // the tread and a body leaning out over it: nothing within 1.6 m of the centre line round the whole hairpin
    for (let d = -40; d <= 40; d += 0.5) {
      const s = trailAhead(m.lz, d);
      const k = trailDX(s);
      const inv = 1 / Math.sqrt(1 + k * k);
      for (const off of [-1.6, -0.8, 0, 0.8, 1.6]) assert.equal(lookoutCollide(trailX(s) + inv * off, s - k * inv * off, 0.2, {}), null, `mountain at ${m.s0}: the tread is not clear at ${d} m`);
    }
  }
  assert.ok(n > MOUNTAINS.length * 30, `${n} pieces checked`);
});

test('the lookout: a board ridden into its bench, fence, signpost and cairn from several angles falls; slowly it bumps and stays out', () => {
  for (const m of MOUNTAINS.slice(0, 3)) {
    const by = KINDS(lookoutPlan(m));
    const targets = [['bench', by.bench[0]], ['post', by.post[4]], ['bay', by.bay[3]], ['signpost', by.signpost[0]], ['cairn', by.cairn[0]]];
    for (const [name, o] of targets) {
      // from the trail's side of it (a fence square on), straight on and 30 degrees either way
      // (the signpost and the cairn stand 1.3 m apart: each from the side away from the other)
      const away = (q) => Math.atan2(o.x - q.x, o.z - q.z);
      const base = name === 'bay' ? perpTowards(o, m.lx, m.lz) : name === 'post' ? perpTowards(by.bay[3], m.lx, m.lz) : name === 'cairn' ? away(by.signpost[0]) : name === 'signpost' ? away(by.cairn[0]) : Math.atan2(m.lx - o.x, m.lz - o.z);
      for (const turn of [0, 0.5, -0.5]) {
        const a = base + turn;
        const back = (o.r ?? o.hw) + 1.6; // (from 1.6 m short of it: the bench stands about 2 m inside the fence, the signpost by the cairn)
        const from = [o.x + Math.sin(a) * back, o.z + Math.cos(a) * back];
        const fast = rideAt([LOOKOUTS], ...from, o.x, o.z, 6);
        assert.ok(fast.sim.crashed, `mountain at ${m.s0}, ${name} at ${turn}: rode through it at 6 m/s (came ${fast.least.toFixed(2)} m from its middle)`);
        assert.equal(fast.sim.crashCause, 'landmark');
        const slow = rideAt([LOOKOUTS], ...from, o.x, o.z, 1.5, 4);
        assert.equal(slow.sim.crashed, false, `mountain at ${m.s0}, ${name} at ${turn}: a fall at walking pace`);
        assert.equal(lookoutCollide(slow.sim.x, slow.sim.z, 0.19, {}), null, `mountain at ${m.s0}, ${name} at ${turn}: the board ended up inside it`);
        assert.ok((slow.sim.x - o.x) * Math.sin(a) + (slow.sim.z - o.z) * Math.cos(a) > 0, `mountain at ${m.s0}, ${name} at ${turn}: through to the far side`);
      }
    }
  }
});

test('the lookout: a leaning rider whose board clears the fence, the bench and the cairn is thrown by them (body collision)', () => {
  const m = first;
  const by = KINDS(lookoutPlan(m));
  // (the fence is one line of posts and bays: laid along a carve it meets the board as well, wherever the body is; its height is tested below)
  // (beyond: a wide solid's near edge 0.1 m into the part, its middle further out. The lookout moves as one,
  // so it is turned until nothing else of it is under the board's path: the signpost and the cairn are 1.3 m apart)
  for (const [name, o, part, beyond] of [['bench', by.bench[0], 'pelvis', 0.24], ['cairn', by.cairn[0], 'pelvis', 0.4], ['signpost', by.signpost[0], 'head', 0]]) {
    const g = groundHeight(o.x, o.z);
    const turns = o.hw !== undefined ? [o.yaw, o.yaw + Math.PI] : [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3); // (the bench along the way of travel)
    const along = turns.find((a) => !leanInto(LOOKOUTS, o.x, o.z, g, { part, along: a, beyond }).boardHits);
    assert.ok(along !== undefined, `${name}: no way round that keeps the board clear`);
    const run = leanInto(LOOKOUTS, o.x, o.z, g, { part, along, beyond });
    assert.ok(run.sim.crashed && run.sim.bodyHit, `${name}: the ${part} went through it`);
    assert.equal(run.sim.crashCause, 'landmark');
    assert.ok(Math.abs(run.crashT - run.at) < 0.4, `${name}: thrown at the moment of most lean`);
    const off = leanInto(LOOKOUTS, o.x, o.z, g, { part, along, beyond, body: false });
    assert.ok(off.crashT === null || off.crashT > run.at + 0.3, `${name}: with the body pass off the board does not touch it then`);
  }
  // a fence is knee to waist high: a body part over its top rail passes, under it does not; a leaning
  // rider's knee and pelvis are under it
  const bay = by.bay[3];
  const lean = bodyPoints({ lean: 0.55, wobbleRoll: 0, v: 7, landing: 0, grounded: true, thr: 0, tuck: 0, preload: 0, absorb: 0 });
  for (const q of ['knee', 'pelvis']) assert.ok(lean.find((p) => p.name === q).h < bay.top - groundHeight(bay.x, bay.z) - 0.05, q);
  assert.ok(LOOKOUTS.collideAbove(bay.x, bay.z, 0.12, bay.top - 0.3, {}));
  assert.equal(LOOKOUTS.collideAbove(bay.x, bay.z, 0.12, bay.top + 0.05, {}), null);
});
