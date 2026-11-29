// Trail traffic (src/world/passersby.js): hikers, mountain bikers, kids on bikes and other
// onewheelers, coming toward you and going your way. The owner: "Add mountain bikers randomly on
// the trail both coming and going. And then have other onewheelers just sending it full throttle
// ... Both coming at us and passing us sometimes." / "Add hikers as well" / kids on bikes.
// They are not colliders: these tests are what keeps them out of everybody's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from './passersby-harness.mjs';
import { bendLimit, KINDS, MAX_ALIVE, Passersby, START } from '../src/world/passersby.js';
import { RIDER_SPACE } from '../src/rider/buddy.js';
import { BRIDGE_HALF_WIDTH, nearestTrail, trailBridges, trailCurvature, trailX, waterAt } from '../src/world/land.js';

/** Watches a world (tests/passersby-harness.mjs) every frame (`r.each`) and writes what it sees into `r`. */
function observer(w, r = { near: [], group: Infinity, other: Infinity, nan: false, wet: [], fast: [], passes: [], kinds: new Set(), modes: new Set(), alive: 0, spread: 0 }) {
  const prev = new Map(); // agent -> its last position along the player's heading
  const P = w.player;
  r.each = (t, R) => {
    const A = w.traffic.agents;
    r.alive = Math.max(r.alive, w.traffic.encounters.length);
    const hx = Math.sin(P.yaw);
    const hz = Math.cos(P.yaw);
    for (const a of A) {
      r.kinds.add(a.kind);
      r.modes.add(a.kind + ':' + a.mode);
      if (![a.x, a.y, a.z, a.d, a.v, a.yaw].every(Number.isFinite)) r.nan = true;
      R.forEach((q, i) => {
        const g = Math.hypot(a.x - q.x, a.z - q.z);
        if (g < RIDER_SPACE - 0.05) r.near.push({ t: t.toFixed(1), who: i, kind: a.kind, mode: a.mode, g: g.toFixed(2), s: a.s.toFixed(0) });
      });
      for (const b of A) {
        if (b === a) continue;
        const g = Math.hypot(a.x - b.x, a.z - b.z);
        if (b.enc === a.enc) r.group = Math.min(r.group, g);
        else r.other = Math.min(r.other, g);
      }
      // never in the water (a bridge deck is the only wet place allowed)
      const onDeck = trailBridges(a.s - 30, a.s + 30).some((br) => a.s > br.sA - 1 && a.s < br.sB + 1) && Math.abs(a.d) < BRIDGE_HALF_WIDTH - 0.1;
      if (!onDeck && waterAt(a.x, a.z) < 0.3) r.wet.push({ kind: a.kind, s: a.s.toFixed(0), d: a.d.toFixed(2) });
      // slow in the hairpins
      const k = trailCurvature(a.s);
      if (k > 1 / 11 && ((a.kind === 'biker' && a.v > 6) || (a.kind === 'onewheel' && a.v > 7) || (a.kind === 'kids' && a.v > 5))) r.fast.push({ kind: a.kind, v: a.v.toFixed(1), R: (1 / k).toFixed(1) });
      // passing the player: which side, in the player's own frame (+ is their left)
      const ahead = (a.x - P.x) * hx + (a.z - P.z) * hz;
      const was = prev.get(a);
      if (was !== undefined && Math.sign(was) !== Math.sign(ahead) && Math.abs(ahead - was) < 3 && !P.crashed && Math.abs(P.v) > 0.3) {
        const left = (a.x - P.x) * Math.cos(P.yaw) - (a.z - P.z) * Math.sin(P.yaw);
        if (Math.abs(left) < 8) r.passes.push({ kind: a.kind, mode: a.mode, left }); // (not someone on another leg of a switchback)
      }
      prev.set(a, ahead);
    }
    for (const e of w.traffic.encounters) {
      const ds = e.members.map((m) => m.d);
      if (e.kind === 'kids') r.spread = Math.max(r.spread, Math.max(...ds) - Math.min(...ds));
    }
  };
  return r;
}

// One long ride, shared: the player on autopilot with two friends (who fall now and then and pull
// over to wait), at speeds from stopped to flat out, with encounters every 4 to 10 s instead of 20
// to 70. From the first meadow over the first mountain (switchbacks, the lookout), the first
// stream's bridge, a lake and a cabin.
let RIDE = null;
function ride() {
  if (RIDE) return RIDE;
  const w = world({ start: 420, every: [4, 10], falls: true });
  const speed = (t) => (t % 100 < 12 ? 0 : t % 100 < 40 ? 2 : t % 100 < 70 ? 6.5 : 10.5); // stopped, a crawl, cruising, flat out
  const r = observer(w);
  r.w = w;
  w.run(480, speed, r.each);
  return (RIDE = r);
}

// Every kind met every way it can be, from close by, on ordinary trail and on a mountain's switchbacks.
let FORCED = null;
function forced() {
  if (FORCED) return FORCED;
  let r;
  for (const [kind, K] of Object.entries(KINDS)) {
    for (const mode of K.modes) {
      // the player's speed: faster than a group being caught, slower than an overtaker
      const pv = mode === 'overtake' ? Math.max(0.8, K.speed[0] - 3) : mode === 'ahead' ? K.speed[1] + 2.5 : 6;
      for (const start of [700, 2600, 880]) {
        const w = world({ start, every: [1e9, 1e9] });
        r = observer(w, r);
        w.run(3, pv);
        w.traffic.force(kind, mode, mode === 'overtake' ? 30 : 60);
        w.run(mode === 'overtake' ? 40 : 30, pv, r.each);
      }
    }
  }
  return (FORCED = r);
}

test('passers-by keep clear of the player, the friends and each other, and nothing is NaN', () => {
  for (const r of [ride(), forced()]) {
    assert.equal(r.nan, false);
    assert.deepEqual(r.near, [], `closer than ${RIDER_SPACE} m to a rider`);
    assert.ok(r.other >= RIDER_SPACE - 0.05, `two encounters came within ${r.other.toFixed(2)} m`);
    assert.ok(r.group >= 0.9, `two of one group came within ${r.group.toFixed(2)} m`);
    assert.ok(r.alive <= MAX_ALIVE);
  }
  const r = ride();
  assert.ok(r.w.traffic.stats.spawned > 15, `only ${r.w.traffic.stats.spawned} encounters`);
  for (const k of Object.keys(KINDS)) assert.ok(r.kinds.has(k), `no ${k} met`);
});

test("oncoming traffic and overtakers pass on the player's left, a group being caught on the right", () => {
  for (const r of [forced(), ride()]) {
    const by = (f) => r.passes.filter(f);
    const oncoming = by((p) => p.mode === 'oncoming');
    const overtake = by((p) => p.mode === 'overtake');
    const ahead = by((p) => p.mode === 'ahead');
    assert.ok(oncoming.length > 10, `passes: ${oncoming.length} oncoming, ${overtake.length} overtaking, ${ahead.length} caught`);
    for (const p of [...oncoming, ...overtake]) assert.ok(p.left > RIDER_SPACE - 0.05, `${p.kind} ${p.mode} passed ${p.left.toFixed(2)} m to the left`);
    for (const p of ahead) assert.ok(p.left < -(RIDER_SPACE - 0.05), `${p.kind} being caught was ${p.left.toFixed(2)} m to the left`);
  }
  const r = forced();
  for (const [kind, K] of Object.entries(KINDS)) for (const mode of K.modes) assert.ok(r.passes.some((p) => p.kind === kind && p.mode === mode), `never passed a ${kind} met ${mode}`);
});

test('never in the water, slow in the hairpins, kids in a tight bunch', () => {
  for (const r of [ride(), forced()]) {
    assert.deepEqual(r.wet, []);
    assert.deepEqual(r.fast, []);
    assert.ok(r.spread < 1.7, `the kids spread ${r.spread.toFixed(2)} m across the trail`);
  }
  // a bike going either way slows for a mountain hairpin before it gets there
  for (const near of [872, 949, 1131, 1208]) {
    let s = near;
    for (let q = near - 30; q < near + 30; q += 0.25) if (trailCurvature(q) > trailCurvature(s)) s = q; // the hairpin's apex
    assert.ok(trailCurvature(s) > 1 / 11, `no hairpin near ${near}`);
    for (const dir of [1, -1]) assert.ok(bendLimit(s, dir, KINDS.biker.grip, KINDS.biker.brake) < 6, `bike limit at ${s} going ${dir}`);
  }
  for (const s of [300, 2200, 2700]) assert.ok(bendLimit(s, 1, KINDS.biker.grip, KINDS.biker.brake) > KINDS.biker.speed[1], `ordinary trail at ${s} slows a bike`);
});

test('the director: sparse, nothing in the tutorial stretch, never more than two at once, repeatable', () => {
  // at the real cadence, from the start of the trail
  const w = world({ start: 0, friends: 2 });
  const seen = new Map();
  let passed400 = null;
  let maxAlive = 0;
  w.run(420, 8, (t) => {
    if (passed400 === null && nearestTrail(w.player.x, w.player.z, {}).s >= START) passed400 = t;
    maxAlive = Math.max(maxAlive, w.traffic.encounters.length);
    for (const e of w.traffic.encounters) {
      if (seen.has(e.id)) continue;
      seen.set(e.id, { t, s: e.members[0].s });
    }
  });
  const list = [...seen.values()];
  assert.ok(list.length >= 3, `only ${list.length} encounters in 7 minutes`);
  assert.ok(maxAlive <= MAX_ALIVE);
  assert.ok(list[0].t >= passed400 + 20 - 0.1, `the first came ${list[0].t.toFixed(0)} s in, ${passed400.toFixed(0)} s after reaching the end of the tutorial stretch`);
  for (const e of list) assert.ok(e.s >= START, `spawned at s ${e.s.toFixed(0)}`);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].t - list[i - 1].t >= 20 - 0.1, `two encounters ${(list[i].t - list[i - 1].t).toFixed(1)} s apart`);

  // the same ride gives the same traffic
  const runOnce = () => {
    const v = world({ start: 600, every: [4, 10], seed: 99 });
    const out = [];
    v.run(90, 7, () => {
      for (const e of v.traffic.encounters) if (!out.some((o) => o.id === e.id)) out.push({ id: e.id, k: e.kind, m: e.mode, n: e.members.length, s: Math.round(e.members[0].s) });
    });
    return out.map(({ k, m, n, s }) => [k, m, n, s]);
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('force() puts an encounter where it was asked, in its lane', () => {
  const p = new Passersby({ every: [1e9, 1e9] });
  p.step(0, [{ x: trailX(700), z: 700, vx: 0, vz: 7 }], false);
  const e = p.force('onewheel', 'oncoming', 80, { count: 2 });
  assert.equal(e.members.length, 2);
  for (const a of e.members) {
    assert.equal(a.dir, -1);
    assert.ok(a.d > 1.5 && a.d < 2.5, `lane ${a.d}`);
  }
});
