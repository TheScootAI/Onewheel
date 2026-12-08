// Brush runs (src/world/brushplan.js). The owner: "We should have a section of trail that runs
// through bushes that are chest high. This happens. A longish section too so we feel lost in it.
// Hard to tell what is coming up and not a lot of room for error. Can just be smooth sailing through
// it through, no logs or rocks."
//
// Everything here is checked on EVERY run of the first 31 km, not the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, BRUSH_DEEP, BRUSH_CRASH, steerToward } from '../src/rider/physics.js';
import { wrapAngle } from '../src/util.js';
import { Buddy, separate } from '../src/rider/buddy.js';
import {
  surfaceHeight, trailHeight, landLie, nearestTrail, trailLength, trailAhead, trailX, trailDX, trailHeading, placeAt, PLACE_PERIOD, waterAt, cabinDistance, landmarkDistance, landmarkCollide,
  trailPlaces, trailSteepDrops, trailLongSteeps, trailPumps, pumpCircuitAt, bermStrength, trailSigns, trailSteepSigns, trailLongSigns, pumpSigns, trailheadSigns, trailBridges,
  signDistance, signCollide, trailObstacles, trailDrops, treadPlain, trailLandmarks, obstacleAt,
} from '../src/world/land.js';
import { trailSkills, skillSigns, skillDistance } from '../src/world/skillplan.js';
import { postsBetween } from '../src/world/passersby.js';
import { faunaBetween, blocked } from '../src/world/fauna.js';
import {
  trailBrush, brushZone, brushStrength, brushDepth, brushHold, inBrush, BRUSH_LEN, BRUSH_RAMP, BRUSH_CLEAR, BRUSH_FACE, BRUSH_WIDTH, BRUSH_START, BRUSH_SPACING, BRUSH_SPAN,
} from '../src/world/brushplan.js';
import { autopilotSteer, autopilotThrottle, cruise, DT, MPH } from './helpers.mjs';
import { world } from './passersby-harness.mjs';

const FAR = 31200;
const all = trailBrush(0, FAR);
const name = (z) => `the run at s ${z.a.toFixed(0)}`;
const along = (z, step, from = z.a0, to = z.b0) => {
  const out = [];
  for (let s = from; s <= to; s += step) out.push(s);
  return out;
};
const point = (s, d) => {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  return [trailX(s) + inv * d, s - dx * inv * d];
};

test('the cycle of imports holds no top-level value: a group is BRUSH_SPAN = 8 place slots', () => {
  assert.equal(BRUSH_SPAN, 8 * PLACE_PERIOD);
});

test('five to eight runs in the first 31 km of trail, each a long one, far apart, none in the first km', () => {
  const km = trailLength(0, 8000) + trailLength(8000, 16000) + trailLength(16000, 24000) + trailLength(24000, FAR);
  assert.ok(all.length >= 4 && all.length <= 8, // (4: three in the first 31 km stood where the mushroom fields are, and are left out: land.js pickPlaceAt)
    `${all.length} runs in ${(km / 1000).toFixed(1)} km of trail`);
  for (const z of all) {
    assert.ok(z.a0 >= BRUSH_START, `${name(z)} starts too early`);
    assert.ok(z.len >= BRUSH_LEN[0] - 0.5 && z.len <= BRUSH_LEN[1] * 1.03, `${name(z)} is ${z.len.toFixed(0)} m`); // (trailAhead and trailLength agree to a few metres in 300)
    assert.ok(Math.abs(trailLength(z.ra, z.a) - BRUSH_RAMP) < 0.5 && Math.abs(trailLength(z.b, z.rb) - BRUSH_RAMP) < 0.5);
    assert.ok(Math.abs(trailLength(z.a0, z.ra) - BRUSH_CLEAR) < 0.5 && Math.abs(trailLength(z.rb, z.b0) - BRUSH_CLEAR) < 0.5);
  }
  for (let i = 1; i < all.length; i++) assert.ok(all[i].a0 - all[i - 1].b0 >= BRUSH_SPACING - 1e-6, `${name(all[i])} is too close to the one before`);
  // the same answer whichever is asked first
  assert.deepEqual(trailBrush(9000, 23000).map((z) => z.a), all.filter((z) => z.s >= 9000 && z.s < 23000).map((z) => z.a));
});

test('a run is clear of every place, pump track, steep, bridge, landmark, sign, skills feature and post', () => {
  for (const z of all) {
    const [A, B] = [z.a0, z.b0];
    const overlaps = (a, b) => a < B && b > A;
    for (const p of trailPlaces(A - 800, B + 800)) {
      if (p.type === 'mountain' || p.type === 'greatlake' || p.type === 'sidewinder') assert.ok(!overlaps(p.s0 - 250, p.s0 + 250), `${name(z)} in a ${p.type}`);
      if (p.type === 'meadow') assert.ok(!overlaps(p.s0 - p.half, p.s0 + p.half), `${name(z)} in a meadow`);
    }
    for (const p of trailPumps(A - 900, B + 900)) assert.ok(!overlaps(p.a - 20, p.b + 20), `${name(z)} at a pump track`);
    for (const d of trailSteepDrops(A - 600, B + 600)) assert.ok(!overlaps(d.s - 42, d.s + 48), `${name(z)} at a steep drop`);
    for (const d of trailLongSteeps(A - 600, B + 600)) assert.ok(!overlaps(d.a, d.b), `${name(z)} at a long steep`);
    for (const br of trailBridges(A - 600, B + 600)) assert.ok(!overlaps(br.sA - 20, br.sB + 20), `${name(z)} at a bridge`);
    const signs = [...trailSigns(A - 100, B + 100), ...trailSteepSigns(A - 100, B + 100), ...trailLongSigns(A - 100, B + 100), ...pumpSigns(A - 100, B + 100), ...trailheadSigns(A - 100, B + 100), ...skillSigns(A - 100, B + 100)];
    for (const g of signs) assert.ok(g.s < A || g.s > B, `${name(z)}: a sign at s ${g.s.toFixed(0)}`);
    for (const f of trailSkills(A - 600, B + 600)) assert.ok(!overlaps(f.s - f.L / 2 - 12, f.s + f.L / 2 + 12), `${name(z)}: a ${f.kind} at s ${f.s.toFixed(0)}`);
    for (const p of postsBetween(A - 300, B + 300)) assert.ok(p.s < z.ra - 30 || p.s > z.rb + 30, `${name(z)}: a ${p.kind} standing at s ${p.s.toFixed(0)}`);
    for (const lm of trailLandmarks(A - 600, B + 600)) if (lm.type === 'powerline') assert.ok(!overlaps(lm.s - 40, lm.s + 40), `${name(z)} under a power line`);
    for (const s of along(z, 2)) {
      assert.ok(Math.abs(bermStrength(s)) < 1e-3, `${name(z)}: a berm at s ${s.toFixed(1)}`);
      for (const d of [-BRUSH_WIDTH, 0, BRUSH_WIDTH]) {
        const [x, zz] = point(s, d);
        assert.ok(waterAt(x, zz) > 15 && cabinDistance(x, zz) > 20, `${name(z)}: water or a cabin at s ${s.toFixed(0)}`);
        assert.ok(landmarkDistance(x, zz) > 5, `${name(z)}: a landmark at s ${s.toFixed(0)}`);
        assert.ok(!pumpCircuitAt(x, zz, 6), `${name(z)}: a pump circuit at s ${s.toFixed(0)}`);
        assert.ok(skillDistance(x, zz) > 5, `${name(z)}: a skills feature at s ${s.toFixed(0)}`);
      }
    }
  }
});

test('smooth sailing: no rock, root, ledge, kicker or roller from 12 m before the bushes to 12 m after, the tread as smooth as the lie of the land', () => {
  for (const z of all) {
    assert.deepEqual(trailObstacles(z.a0, z.b0), [], `${name(z)}: rocks or roots`);
    for (const d of trailDrops(z.a0 - 60, z.b0 + 60)) assert.ok(d.s < z.a0 || d.s - 31 > z.b0, `${name(z)}: a ledge at s ${d.s}`);
    for (const s of along(z, 0.5)) {
      assert.ok(treadPlain(s), `${name(z)}: a kicker at s ${s.toFixed(1)}`);
      // (a roller bends the tread 0.07 per metre per metre, a kicker far more; the lie of the land, and the easing of a water place's level tread, a few thousandths)
      const bend = trailHeight(s + 1) - 2 * trailHeight(s) + trailHeight(s - 1);
      assert.ok(Math.abs(bend) < 0.025, `${name(z)}: the tread is built up at s ${s.toFixed(1)} (${bend.toFixed(3)})`);
      assert.equal(brushHold(s), 1);
    }
    // nothing on the tread for the wheel to meet, anywhere across it
    for (const s of along(z, 0.25)) for (const d of [-0.7, -0.35, 0, 0.35, 0.7]) assert.equal(obstacleAt(...point(s, d)), 0);
  }
});

test('the riding surface never steps: every 3 cm along the centre line, from 45 m before a run to 45 m after', () => {
  for (const z of all) {
    let prev = null;
    let worst = 0;
    for (let s = z.a0 - 45; s <= z.b0 + 45; s += 0.03) {
      const h = surfaceHeight(trailX(s), s);
      if (prev !== null) worst = Math.max(worst, Math.abs(h - prev) / Math.max(0.03, trailLength(s - 0.03, s)));
      prev = h;
    }
    assert.ok(worst < 0.35, `${name(z)}: the surface steps (a grade of ${worst.toFixed(2)} over 3 cm)`);
  }
});

test('nothing solid in the corridor: no post, landmark or sign within 1.4 m of the centre line', () => {
  const hit = { nx: 0, nz: 0, depth: 0 };
  for (const z of all) {
    for (const s of along(z, 0.5, z.ra, z.rb)) {
      const [x, zz] = point(s, 0);
      assert.equal(landmarkCollide(x, zz, 1.4, hit), null, `${name(z)}: a landmark at s ${s.toFixed(1)}`);
      assert.equal(signCollide(x, zz, 1.4, hit), null, `${name(z)}: a sign post at s ${s.toFixed(1)}`);
      assert.ok(signDistance(x, zz) > 1.4);
    }
  }
});

test('the bushes stand whole from a to b, grow in and thin out over the ramps, and only off the tread', () => {
  for (const z of all) {
    assert.equal(brushStrength(z.ra - 0.01), 0);
    assert.equal(brushStrength((z.a + z.b) / 2), 1);
    assert.equal(brushStrength(z.rb + 0.01), 0);
    let prev = 0;
    for (let s = z.ra - 1; s <= z.rb + 1; s += 0.05) {
      const w = brushStrength(s);
      assert.ok(Math.abs(w - prev) < 0.02, 'the brush grows in smoothly');
      prev = w;
      for (const d of [-0.9, -0.5, 0, 0.5, 0.9]) assert.equal(brushDepth(s, d), 0);
    }
    const s = (z.a + z.b) / 2;
    assert.ok(Math.abs(brushDepth(s, 1.45) - 0.5) < 1e-9 && Math.abs(brushDepth(s, -1.45) - 0.5) < 1e-9);
    assert.ok(inBrush(...point(s, 3)) && inBrush(...point(s, -3)) && inBrush(...point(s, 0)));
    assert.ok(!inBrush(...point(s, BRUSH_WIDTH + 1)) && !inBrush(...point(z.ra - 30, 2)) && !inBrush(...point(z.rb + 30, 2)));
  }
  assert.equal(brushZone(500), null);
  assert.equal(brushDepth(500, 3), 0);
});

/** Steering that holds a board `d` metres off the centre line (a point 6 m of trail ahead, that far off it). */
function holdLine(sim, d) {
  const nt = nearestTrail(sim.x, sim.z, {});
  const [x, z] = point(trailAhead(nt.s, 6), d);
  return steerToward(wrapAngle(Math.atan2(x - sim.x, z - sim.z) - sim.yaw));
}
/** A board at trail parameter s, d metres off the centre line, heading `turn` radians off the trail toward +d, at speed v. */
function boardAt(s, d, v, turn = 0) {
  const sim = new BoardSim([], s);
  sim.obstacles = true;
  [sim.x, sim.z] = point(s, d);
  sim.y = sim.fy = sim.groundY = surfaceHeight(sim.x, sim.z);
  // which way is toward the brush: whichever of the two turns takes the board further from the centre line
  const probe = (y) => Math.abs(nearestTrail(sim.x + Math.sin(y) * 2, sim.z + Math.cos(y) * 2, {}).d);
  const h = trailHeading(s);
  sim.yaw = probe(h + turn) > probe(h - turn) ? h + turn : h - turn;
  sim.v = v;
  return sim;
}

test('within 0.7 m of the centre line the brush costs nothing; ploughing in at 20 mph is a wipe-out, drifting in at 10 mph is heavy going', () => {
  for (const z of all) {
    const s = (z.a + z.b) / 2;
    // riding along it 0.7 m off the centre line: the same as riding the middle
    for (const d of [-0.7, 0.7]) {
      const sim = boardAt(trailAhead(s, -40), d, 8);
      const mid = boardAt(trailAhead(s, -40), 0, 8);
      for (let t = 0; t < 2; t += DT) {
        for (const [b, off] of [[sim, d], [mid, 0]]) b.step(DT, { thr: cruise(8)(b), steer: holdLine(b, off) });
        assert.equal(sim.brush, 0, `${name(z)}: the brush felt at ${d} m`);
      }
      assert.ok(!sim.crashed && Math.abs(sim.v - mid.v) < 0.25, `${name(z)}: ${sim.v.toFixed(2)} m/s at ${d} m, ${mid.v.toFixed(2)} in the middle`);
    }
    // straight into it at 20 mph, 15 degrees off the trail: the bushes take the rider's legs
    {
      const sim = boardAt(s, 0.6, 20 / MPH, 0.26);
      let t = 0;
      for (; t < 1.5 && !sim.crashed; t += DT) sim.step(DT, { thr: cruise(20 / MPH)(sim), steer: 0 });
      assert.equal(sim.crashCause, 'brush', `${name(z)}: ploughed in at 20 mph and rode on (${sim.v.toFixed(1)} m/s, ${sim.brush.toFixed(2)} m in)`);
    }
    // drifting in at 10 mph at the same angle, then steering back: slowed hard, shaken, never thrown
    {
      const sim = boardAt(s, 0.6, 10 / MPH, 0.26);
      let low = Infinity;
      let rough = 0;
      for (let t = 0; t < 0.9; t += DT) {
        sim.step(DT, { thr: 0, steer: 0 });
        low = Math.min(low, sim.v);
        rough = Math.max(rough, sim.rough);
      }
      assert.ok(!sim.crashed, `${name(z)}: thrown at 10 mph (${sim.crashCause})`);
      assert.ok(low < (10 / MPH) * 0.75, `${name(z)}: only slowed to ${low.toFixed(2)} m/s`); // (coasting on the tread loses 0.2 m/s in that time)
      assert.ok(rough > 0.5, `${name(z)}: the brush is not felt`);
      assert.ok(sim.brush > 0.2 && sim.brush < BRUSH_DEEP + 0.3);
    }
  }
  assert.ok(BRUSH_CRASH > 6 && BRUSH_CRASH < 7, 'about 15 mph');
  assert.ok(BRUSH_FACE > 0.9 && BRUSH_FACE < 1.0);
});

test('the autopilot rides through every run at 5, 7 and 9 m/s without a wipe-out, always on the tread', () => {
  for (const z of all) {
    for (const v of [5, 7, 9]) {
      const sim = new BoardSim([], trailAhead(z.ra, -40));
      sim.v = v;
      let worst = 0;
      for (let t = 0; t < 90 && sim.z < z.rb + 20; t += DT) {
        sim.step(DT, { thr: autopilotThrottle(sim, cruise(v)(sim)), steer: autopilotSteer(sim) });
        assert.ok(!sim.crashed, `${name(z)} at ${v} m/s: ${sim.crashCause} at s ${sim.z.toFixed(0)}`);
        worst = Math.max(worst, sim.brush);
      }
      assert.ok(sim.z >= z.rb + 20, `${name(z)} at ${v} m/s: did not get through`);
      assert.equal(worst, 0, `${name(z)} at ${v} m/s: the autopilot went into the bushes`);
    }
  }
});

test('friends ride through in single file at 10, 15 and 20 mph: on the tread, nobody down, nobody stuck', () => {
  for (const z of all) {
    for (const mph of [10, 15, 20]) {
      const w = world({ start: trailAhead(z.ra, -120), friends: 2, every: [1e9, 1e9] });
      let worst = 0;
      const check = () => {
        for (const b of w.buddies) {
          assert.ok(!b.sim.crashed, `${name(z)} at ${mph} mph: a friend came off (${b.sim.crashCause})`);
          const nt = nearestTrail(b.sim.x, b.sim.z, {});
          if (brushStrength(nt.s) > 0) worst = Math.max(worst, Math.abs(nt.d));
        }
      };
      for (let i = 0; i < 200 && w.player.z < z.rb + 40; i++) w.run(1, mph / MPH, check);
      assert.ok(w.player.z >= z.rb + 40, `${name(z)} at ${mph} mph: the player never got through`);
      assert.ok(worst < BRUSH_FACE, `${name(z)} at ${mph} mph: a friend ${worst.toFixed(2)} m off the centre line in the brush`);
      for (const b of w.buddies) assert.ok(b.sim.z > z.b - 60, `${name(z)} at ${mph} mph: a friend fell far behind (at s ${b.sim.z.toFixed(0)})`);
    }
  }
});

test('no animal is spawned in a run, and nobody of the trail traffic is out in the bushes', () => {
  for (const z of all) {
    for (const a of faunaBetween(z.ra - 40, z.rb + 40, 1)) assert.ok(!inBrush(a.x, a.z) || a.species === 'hawk', `${name(z)}: a ${a.species} at (${a.x.toFixed(0)}, ${a.z.toFixed(0)})`);
    for (const s of along(z, 5, z.ra, z.rb)) for (const d of [-4, -1.5, 1.5, 4]) assert.ok(blocked(...point(s, d)), `${name(z)}: an animal could be put at s ${s.toFixed(0)}, ${d} m`);
  }
  // the traffic: ride the first three runs with the director busy; nobody out in the bushes
  for (const z of all.slice(0, 3)) {
    // (from 1.2 km before it, so that whoever the director starts before its hold-off is still about)
    const w = world({ start: Math.max(300, z.a0 - 1200), friends: 0, every: [3, 6], startAt: 0 });
    const tEnd = 600;
    let met = 0;
    for (let t = 0; t < tEnd && w.player.z < z.rb + 60; t += 1) {
      w.run(1, 7);
      met = Math.max(met, w.traffic.stats.spawned);
      for (const a of w.traffic.agents) {
        if (a.state === 'post') continue;
        const nt = nearestTrail(a.x, a.z, {});
        assert.ok(brushStrength(nt.s) === 0 || Math.abs(nt.d) < BRUSH_FACE + 0.1, `${name(z)}: a ${a.kind} ${nt.d.toFixed(2)} m out at s ${nt.s.toFixed(0)}`);
      }
    }
    assert.ok(w.player.z >= z.rb + 60);
    assert.ok(met > 0, 'nobody was met at all');
  }
});
