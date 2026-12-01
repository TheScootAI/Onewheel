// Long bridges (land.js "Long bridges", docs/features/long-bridges.md). The owner: "is there a really
// long bridge to go over?  Because that sound is so satisfying!!!!" (the plank thump, audio.js _planks).
// A broad river every LB_EVERY slots from LB_FIRST, crossed on a timber trestle 150 to 300 m of trail
// long. Everything here is checked on EVERY long bridge of the first 80 km, not the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim } from '../src/rider/physics.js';
import {
  surfaceHeight, onDeck, nearestTrail, trailLength, trailAhead, trailX, trailDX, trailCurvature, trailBridges, trailLongBridges, trailBridgeSigns, waterAt, signCollide,
  trailObstacles, trailDrops, trailSteepDrops, trailLongSteeps, trailRutSections, bermStrength, trailHeight, BRIDGE_HALF_WIDTH, LB_SIGN_LEAD,
} from '../src/world/land.js';
import { trailSkills } from '../src/world/skillplan.js';
import { trailBrush } from '../src/world/brushplan.js';
import { trailBoulders, trailSplits, trailFords } from '../src/world/slowplan.js';
import { blocked } from '../src/world/fauna.js';
import { startFor } from '../src/checkpoints.js';
import { autopilotSteer, cruise, ride, DT } from './helpers.mjs';
import { world } from './passersby-harness.mjs';

const FAR = 80000;
const longs = trailLongBridges(0, FAR);
const bridges = trailBridges(0, FAR).filter((b) => b.long);
const name = (b) => `the long bridge at s ${b.sA.toFixed(0)}`;
const point = (s, d) => {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  return [trailX(s) + inv * d, s - dx * inv * d];
};

test('two in the first 31 km (the second at its very end), more beyond, each 150 to 300 m of trail', () => {
  assert.equal(trailLongBridges(0, 31300).length, 2);
  assert.ok(longs.length >= 5, `${longs.length} in 80 km`);
  assert.equal(bridges.length, longs.length, 'every long bridge place has its deck');
  for (const b of bridges) {
    const len = trailLength(b.sA, b.sB);
    assert.ok(len >= 150 && len <= 300, `${name(b)}: ${len.toFixed(0)} m of trail`);
    const r = longs.find((l) => l.k === b.place.k); // (by slot: a place record can be made again once the cache has let it go)
    assert.ok(Math.abs(r.a - b.sA) < 15 && Math.abs(r.b - b.sB) < 15, `${name(b)}: its record says ${r.a.toFixed(0)} to ${r.b.toFixed(0)}`);
  }
  // the ordinary rivers keep their short bridges
  for (const b of trailBridges(0, 31300).filter((b) => !b.long)) assert.ok(b.sB - b.sA < 26);
});

test('the deck never steps, along the centre line or 20 cm either side, and the planks sound all the way', () => {
  for (const b of bridges) {
    for (const d of [0, 0.2, -0.2]) {
      let prev = null;
      for (let s = b.sA - 6; s <= b.sB + 6; s += 0.05) {
        const y = surfaceHeight(...point(s, d));
        if (prev !== null) assert.ok(Math.abs(y - prev) < 0.012, `${name(b)}: a step of ${(y - prev).toFixed(3)} m at s ${s.toFixed(2)}, d ${d}`);
        prev = y;
      }
    }
    // onDeck (what audio.js _planks plays on) on the whole deck, out to most of its width
    for (let s = b.sA + 0.3; s < b.sB - 0.3; s += 0.5) {
      for (const d of [0, 0.6, -0.6, 1.1, -1.1]) assert.ok(onDeck(...point(s, d)), `${name(b)}: no planks at s ${s.toFixed(1)}, d ${d}`);
    }
    assert.ok(!onDeck(...point(b.sA - 3, 0)) && !onDeck(...point(b.sB + 3, 0)), `${name(b)}: planks off the deck`);
  }
});

test('water all the way under it, level and well below the deck; the trail over it bends gently', () => {
  const w = { level: 0, depth: 0 };
  for (const b of bridges) {
    let wet = 0;
    let n = 0;
    for (let s = b.sA; s <= b.sB; s += 1) {
      for (const d of [0, BRIDGE_HALF_WIDTH - 0.1, 0.1 - BRIDGE_HALF_WIDTH]) {
        const [x, z] = point(s, d);
        n++;
        if (waterAt(x, z, w) < 0) {
          wet++;
          assert.ok(surfaceHeight(x, z) - w.level > 1.2, `${name(b)}: the water ${(surfaceHeight(x, z) - w.level).toFixed(2)} m under the deck at s ${s}`);
          assert.ok(Math.abs(w.level - b.place.water) < 0.01, `${name(b)}: the water is not level under the deck`);
        }
      }
      assert.ok(Math.abs(trailCurvature(s)) < 1 / 25, `${name(b)}: a bend of ${(1 / Math.abs(trailCurvature(s))).toFixed(0)} m radius at s ${s}`);
    }
    assert.ok(wet / n > 0.9, `${name(b)}: only ${Math.round((100 * wet) / n)}% of it over water`);
  }
});

test('nothing on it or near it: no rock, root, drop, ledge, steep, rut, skills feature, berm, brush run or slow area', () => {
  for (const b of bridges) {
    const a = b.sA - 40;
    const e = b.sB + 40;
    assert.equal(trailObstacles(a, e).length, 0, `${name(b)}: a rock or root`);
    assert.equal(trailDrops(a, e).length, 0, `${name(b)}: a ledge`);
    assert.equal(trailSkills(a - 30, e + 30).length, 0, `${name(b)}: a skills feature`);
    for (const d of trailSteepDrops(a - 200, e + 200)) assert.ok(d.s + 48 < a || d.s - 42 > e, `${name(b)}: a steep drop at ${d.s}`);
    for (const d of [...trailLongSteeps(a - 400, e + 200), ...trailRutSections(a - 400, e + 200)]) assert.ok(d.b < a || d.a > e, `${name(b)}: a long steep or ruts at ${d.s}`);
    for (const z of [...trailBrush(a - 400, e + 200), ...trailBoulders(a - 400, e + 200), ...trailSplits(a - 400, e + 200), ...trailFords(a - 400, e + 200)]) {
      const za = z.a ?? z.s0 - z.half;
      const zb = z.b ?? z.s0 + z.half;
      assert.ok(zb < a || za > e, `${name(b)}: a ${z.kind || 'brush run or ford'} at ${za.toFixed(0)}`);
    }
    for (let s = b.sA - 10; s <= b.sB + 10; s += 2) assert.equal(bermStrength(s), 0, `${name(b)}: a berm at s ${s}`); // (one may stand on the ramps either side)
  }
});

test('a LONG BRIDGE sign stands on dry ground before each, beside the tread, and its post is solid', () => {
  const signs = trailBridgeSigns(0, FAR);
  assert.equal(signs.length, bridges.length);
  for (const b of bridges) {
    const g = signs.find((x) => x.bridge.place.k === b.place.k);
    assert.ok(g, `${name(b)}: no sign`);
    const lead = trailLength(g.s, b.sA);
    assert.ok(lead > LB_SIGN_LEAD - 8 && lead < LB_SIGN_LEAD + 8, `${name(b)}: its sign ${lead.toFixed(0)} m before the deck`);
    assert.ok(waterAt(g.x, g.z) > 3, `${name(b)}: its sign by the water`);
    const off = Math.abs(nearestTrail(g.x, g.z, {}).d);
    assert.ok(off > 1.5 && off < 2.2, `${name(b)}: its sign ${off.toFixed(2)} m from the centre line`);
    assert.ok(signCollide(g.x + 0.05, g.z, 0.3, {}), `${name(b)}: its post is not solid`);
  }
});

test('the autopilot rides across at 5 and 12 m/s without a fall, on the deck all the way', () => {
  for (const b of bridges.slice(0, 4)) {
    for (const v of [5, 12]) {
      const len = trailLength(b.sA - 120, b.sB + 30);
      const sim = new BoardSim([], b.sA - 120);
      let worst = 0;
      for (let t = 0; t < (len / v) * 1.6 + 20 && sim.z < b.sB + 30; t += DT) {
        sim.step(DT, { thr: cruise(v)(sim), steer: autopilotSteer(sim) });
        assert.ok(!sim.crashed, `${name(b)} at ${v} m/s: ${sim.crashCause} at s ${sim.z.toFixed(0)}`);
        if (sim.z > b.sA && sim.z < b.sB) worst = Math.max(worst, Math.abs(nearestTrail(sim.x, sim.z, {}).d));
      }
      assert.ok(sim.z >= b.sB + 30, `${name(b)} at ${v} m/s: never got across`);
      assert.ok(worst < BRIDGE_HALF_WIDTH - 0.4, `${name(b)} at ${v} m/s: ${worst.toFixed(2)} m off the centre line on the deck`);
    }
  }
});

test('riding off the side is the river: a water wipe-out, no throw', () => {
  for (const b of bridges.slice(0, 4)) {
    for (const steer of [1, -1]) {
      const sim = new BoardSim([], (b.sA + b.sB) / 2);
      let cause = '';
      sim.onCrash = (c) => (cause = c);
      let highest = 0;
      let left = sim.y;
      for (let t = 0; t < 15 && !sim.crashed; t += DT) {
        sim.step(DT, { thr: 0.4, steer });
        if (sim.grounded) left = sim.y;
        else highest = Math.max(highest, sim.y - left);
      }
      assert.equal(cause, 'water', `${name(b)}: off the ${steer > 0 ? 'right' : 'left'} side`);
      assert.ok(highest < 0.5, `${name(b)}: thrown ${highest.toFixed(1)} m up`);
    }
  }
});

test('friends ride across at their own pace: nobody down, nobody off the deck; a fall in the river leaves them on it', () => {
  for (const b of bridges.slice(0, 3)) {
    for (const mph of [10, 20]) {
      const w = world({ start: trailAhead(b.sA, -160), friends: 2, every: [1e9, 1e9] });
      let worst = 0;
      const check = () => {
        for (const f of w.buddies) {
          assert.ok(!f.sim.crashed, `${name(b)} at ${mph} mph: a friend came off (${f.sim.crashCause})`);
          if (f.sim.z > b.sA && f.sim.z < b.sB) worst = Math.max(worst, Math.abs(nearestTrail(f.sim.x, f.sim.z, {}).d));
        }
      };
      for (let i = 0; i < 300 && w.player.z < b.sB + 60; i++) w.run(1, mph / 2.23694, check);
      assert.ok(w.player.z >= b.sB + 60, `${name(b)} at ${mph} mph: the player never got across`);
      assert.ok(worst < BRIDGE_HALF_WIDTH - 0.3, `${name(b)} at ${mph} mph: a friend ${worst.toFixed(2)} m off the centre line on the deck`);
      for (const f of w.buddies) assert.ok(f.sim.z > b.sB, `${name(b)} at ${mph} mph: a friend still on it (s ${f.sim.z.toFixed(0)})`);
    }
    // The player rides off the side in the middle: the friends come back along the deck and wait on it
    const w = world({ start: trailAhead(b.sA, -100), friends: 2, every: [1e9, 1e9] });
    const mid = (b.sA + b.sB) / 2;
    w.run(120, (t) => (w.player.z < mid ? 6 : 6), () => {});
    // (the autopilot has crossed; go back to the middle and ride off it)
    const p = w.player;
    const fresh = new BoardSim([], mid);
    Object.assign(p, { x: fresh.x, z: fresh.z, y: fresh.y, fy: fresh.fy, groundY: fresh.groundY, yaw: fresh.yaw, v: 3, crashed: false });
    for (let t = 0; t < 10 && !p.crashed; t += DT) p.step(DT, { thr: 0.4, steer: 1 });
    assert.equal(p.crashCause, 'water', `${name(b)}: the player should be in the river`);
    for (let t = 0; t < 40; t += 1 / 60) {
      for (let k = 0; k < 2; k++) {
        p.step(DT, { thr: 0, steer: 0 });
        for (const f of w.buddies) f.step(DT, p, p);
      }
      for (const f of w.buddies) {
        assert.ok(!f.sim.crashed, `${name(b)}: a friend came off going back to the player (${f.sim.crashCause})`);
        const nt = nearestTrail(f.sim.x, f.sim.z, {});
        if (nt.s > b.sA && nt.s < b.sB) assert.ok(Math.abs(nt.d) < BRIDGE_HALF_WIDTH - 0.2, `${name(b)}: a friend ${nt.d.toFixed(2)} m off the centre line going back`);
      }
    }
  }
});

test('no animal is put on it or beside it; the trail traffic keeps off it', () => {
  for (const b of bridges) {
    // (on the deck, and anywhere beside it over the water; at the bridgeheads beside it is the bank, like any trailside)
    for (let s = b.sA + 3; s <= b.sB - 3; s += 4) {
      assert.ok(blocked(...point(s, 0)), `${name(b)}: an animal could stand on the deck at s ${s.toFixed(0)}`);
      for (const d of [-1.5, 1.5, -4, 4]) if (waterAt(...point(s, d)) < 0) assert.ok(blocked(...point(s, d)), `${name(b)}: an animal could stand at s ${s.toFixed(0)}, ${d} m`);
    }
  }
  // ride the first one with the director busy: nobody of the traffic is ever on the deck
  const b = bridges[0];
  const w = world({ start: Math.max(300, b.sA - 1200), friends: 0, every: [3, 6], startAt: 0 });
  let met = 0;
  for (let t = 0; t < 600 && w.player.z < b.sB + 60; t += 1) {
    w.run(1, 7);
    met = Math.max(met, w.traffic.stats.spawned);
    for (const a of w.traffic.agents) {
      if (a.state === 'post') continue;
      const nt = nearestTrail(a.x, a.z, {});
      assert.ok(nt.s < b.sA - 1 || nt.s > b.sB + 1, `${name(b)}: a ${a.kind} on the deck at s ${nt.s.toFixed(0)}`);
    }
  }
  assert.ok(w.player.z >= b.sB + 60);
  assert.ok(met > 0, 'nobody was met at all: the test saw nothing');
});

test('Start at: "Long bridge" starts 80 m of trail before the deck', () => {
  const st = startFor('bridge', 0);
  assert.ok(st, 'no long bridge to start at');
  const b = bridges[0];
  const lead = trailLength(st.s, b.sA);
  assert.ok(lead > 60 && lead < 100, `starts ${lead.toFixed(0)} m before it`);
  assert.ok(Math.abs(trailHeight(st.s) - surfaceHeight(trailX(st.s), st.s)) < 0.2, 'on the tread');
});

test('drifting off the edge at a shallow angle, at 5, 9 and 12 m/s either way, is the river too: no hard landing, no throw', () => {
  for (const b of bridges.slice(0, 3)) {
    for (const v of [5, 9, 12]) {
      for (const steer of [0.02, -0.02, 0.05, -0.05]) {
        const sim = new BoardSim([], b.sA + 20);
        sim.v = v;
        let worst = 0;
        sim.onLand = (impact) => (worst = Math.max(worst, impact));
        for (let t = 0; t < 25 && !sim.crashed; t += DT) sim.step(DT, { thr: cruise(v)(sim), steer: t < 1 ? autopilotSteer(sim) : steer });
        assert.equal(sim.crashCause, 'water', `${name(b)} at ${v} m/s, steer ${steer}`);
        assert.ok(worst < 1, `${name(b)} at ${v} m/s, steer ${steer}: landed at ${worst.toFixed(1)}`);
        const y = sim.y;
        for (let u = 0; u < 5; u += DT) sim.step(DT, { thr: 0, steer: 0 });
        assert.ok(sim.y <= y + 0.05, `${name(b)} at ${v} m/s, steer ${steer}: the board rose ${(sim.y - y).toFixed(1)} m after going in`);
      }
    }
  }
});

test('a friend who fell just before it chases across behind the player, never alongside, and nobody falls on the deck', () => {
  let chasing = 0; // (over both: when it gets up depends on where the friend happened to be)
  for (const b of bridges.slice(0, 2)) {
    const w = world({ start: trailAhead(b.sA, -200), friends: 2, every: [1e9, 1e9] });
    const fell = [];
    for (const [i, f] of w.buddies.entries()) {
      const was = f.sim.onCrash;
      f.sim.onCrash = (c, v) => {
        fell.push({ i, s: f.sim.z, c });
        if (was) was(c, v);
      };
    }
    let dropped = false;
    let worst = 0;
    const on = [0, 0];
    for (let i = 0; i < 300 && w.player.z < b.sB + 60; i++) {
      w.run(0.5, 7, () => {
        for (const [k, f] of w.buddies.entries()) {
          const nt = nearestTrail(f.sim.x, f.sim.z, {});
          const deck = nt.s > b.sA - 8 && nt.s < b.sB + 8;
          f.nextFall = deck ? Math.min(f.nextFall, 0.2) : Infinity; // (on the deck they would come off at once, if a friend could fall there)
          if (nt.s > b.sA && nt.s < b.sB && !f.sim.crashed) {
            worst = Math.max(worst, Math.abs(nt.d));
            on[k]++;
            if (f.state === 'chase') chasing++;
          }
        }
      });
      if (!dropped && w.buddies[0].sim.z > b.sA - 100) {
        dropped = true;
        w.buddies[0].sim.crash('rock'); // (it gets up to chase: mustChase) ...
        w.buddies[0].down = 8; // (... down long enough for the player to pass and get well ahead: it catches them up on the deck)
      }
    }
    assert.ok(w.player.z >= b.sB + 60, `${name(b)}: the player never got across`);
    assert.ok(on[0] > 0 && on[1] > 0, `${name(b)}: a friend never rode the deck (${on})`);
    for (const f of fell) assert.ok(f.s < b.sA - 8 || f.s > b.sB + 8, `${name(b)}: friend ${f.i} came off (${f.c}) at s ${f.s.toFixed(0)}, on the deck`);
    assert.ok(worst < BRIDGE_HALF_WIDTH - 0.3, `${name(b)}: a friend ${worst.toFixed(2)} m off the centre line on the deck`);
  }
  assert.ok(chasing > 0, 'nobody was chasing on a deck: the test saw nothing');
});
