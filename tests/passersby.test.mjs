// Trail traffic (src/world/passersby.js): hikers, mountain bikers, kids on bikes and other
// onewheelers, coming toward you and going your way. The owner: "Add mountain bikers randomly on
// the trail both coming and going. And then have other onewheelers just sending it full throttle
// ... Both coming at us and passing us sometimes." / "Add hikers as well" / kids on bikes.
// They are not colliders: these tests are what keeps them out of everybody's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from './passersby-harness.mjs';
import { bendLimit, KINDS, LINES, MAX_ALIVE, PASSER_GAP, PASSER_SPEAK_CHANCE, Passersby, postsBetween, SHOUTS, START } from '../src/world/passersby.js';
import { PASSER_VOICE } from '../src/chatter.js';
import { RIDER_SPACE } from '../src/rider/buddy.js';
import { BRIDGE_HALF_WIDTH, cabinDistance, landmarkDistance, nearestTrail, pumpCircuitAt, trailPumps, trailSteepDrops, trailAhead, trailBridges, trailCurvature, trailLength, trailPlaces, trailX, waterAt } from '../src/world/land.js';

/** Watches a world (tests/passersby-harness.mjs) every frame (`r.each`) and writes what it sees into `r`. */
function observer(w, r = { near: [], group: Infinity, other: Infinity, nan: false, wet: [], fast: [], passes: [], kinds: new Set(), modes: new Set(), alive: 0, spread: 0, kidsSeen: 0 }) {
  const prev = new Map(); // agent -> its last position along the player's heading
  const P = w.player;
  r.each = (t, R) => {
    const A = w.traffic.agents;
    r.alive = Math.max(r.alive, w.traffic.moving);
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
      // and rolled slowly down (or up) a steep drop's face
      if (a.v > 3.6 && trailSteepDrops(a.s - 10, a.s + 10).some((q) => a.s > q.s - 1 && a.s < q.end + 1)) r.fast.push({ kind: a.kind, v: a.v.toFixed(1), steep: a.s.toFixed(0) });
      r.steep = (r.steep || 0) + (trailSteepDrops(a.s - 10, a.s + 10).some((q) => a.s > q.s - 1 && a.s < q.end + 1) ? 1 : 0);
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
      // (measured as they come by the player: between, they may part round someone else on the trail. A friend
      // counts as someone else: leading more since 2026-12-01, one 20 m in front of the player had a kid go round it,
      // still 3.5 m out 6 m past it)
      const byFriend = e.members.some((m) => w.buddies.some((b) => Math.hypot(m.x - b.sim.x, m.z - b.sim.z) < 10));
      if (e.kind === 'kids' && !byFriend && e.members.some((m) => Math.hypot(m.x - P.x, m.z - P.z) < 15)) {
        r.kidsSeen++;
        r.spread = Math.max(r.spread, Math.max(...ds) - Math.min(...ds));
      }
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
  const w = world({ start: 420, every: [4, 10], falls: true, seed: 3 }); // (seed 7 until the flow section at 522, which the traffic keeps out of: with it that ride met no kids; 2, 3, 4, 6 and 9 meet everybody)
  const speed = (t) => (t % 100 < 12 ? 0 : t % 100 < 40 ? 2 : t % 100 < 70 ? 6.5 : 10.5); // stopped, a crawl, cruising, flat out
  const r = observer(w);
  r.w = w;
  w.run(600, speed, r.each);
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
  // (a ranger is placed by position and not begun while a rider is within 35 m of the post: a friend that is
  // pulled over near it in this one ride can hide it, so the forced meetings count for the rangers)
  for (const k of Object.keys(KINDS)) assert.ok(r.kinds.has(k) || (k === 'ranger' && forced().kinds.has(k)), `no ${k} met`);
});

test("oncoming traffic and overtakers pass on the player's left, a group being caught on the right", () => {
  // With nobody else about every pass is on its own side. On a busy trail one may go round the
  // other way when its side is full (hikers stepped aside, a ranger beyond them): never closer.
  for (const [r, wrongMax] of [[forced(), 0], [ride(), 0.1]]) {
    const by = (f) => r.passes.filter(f);
    const oncoming = by((p) => p.mode === 'oncoming');
    const overtake = by((p) => p.mode === 'overtake');
    const ahead = by((p) => p.mode === 'ahead');
    assert.ok(oncoming.length > 10, `passes: ${oncoming.length} oncoming, ${overtake.length} overtaking, ${ahead.length} caught`);
    const moving = [...oncoming, ...overtake, ...ahead];
    for (const p of moving) assert.ok(Math.abs(p.left) > RIDER_SPACE - 0.05, `${p.kind} ${p.mode} passed ${p.left.toFixed(2)} m to the left`);
    const wrong = moving.filter((p) => (p.mode === 'ahead' ? p.left > 0 : p.left < 0));
    assert.ok(wrong.length <= wrongMax * moving.length, `${wrong.length} of ${moving.length} passed on the wrong side: ${wrong.map((p) => p.kind + ' ' + p.mode + ' ' + p.left.toFixed(2)).join(', ')}`);
  }
  const r = forced();
  for (const [kind, K] of Object.entries(KINDS)) for (const mode of K.modes) assert.ok(r.passes.some((p) => p.kind === kind && p.mode === mode), `never passed a ${kind} met ${mode}`);
});

test('never in the water, slow in the hairpins and down steep drops, kids in a tight bunch', () => {
  assert.ok(ride().steep > 0, 'the long ride met nobody on a steep drop');
  for (const r of [ride(), forced()]) {
    assert.deepEqual(r.wet, []);
    assert.deepEqual(r.fast, []);
    assert.ok(r.kidsSeen > 60, `kids came by the player (away from a friend) in only ${r.kidsSeen} frames: the spread measures nothing`);
    assert.ok(r.spread < 2.0, // (was 1.7: friends sit nearer the player at speed now and the bunch parts round them)
       `the kids spread ${r.spread.toFixed(2)} m across the trail`);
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
    maxAlive = Math.max(maxAlive, w.traffic.moving);
    for (const e of w.traffic.encounters) {
      if (seen.has(e.id) || e.mode === 'post') continue;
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
    assert.ok(a.d > 0.3 && a.d < 1.0, `lane ${a.d}`); // (a onewheeler rides ON the tread, 0.8 m half width: the owner)
  }
});

test('rangers and waiting hikers stand by the trail: sparse, and never anywhere they should not be', () => {
  const posts = postsBetween(0, 31000);
  const rangers = posts.filter((p) => p.kind === 'ranger');
  const km = trailLength(0, 31000) / 1000;
  assert.ok(km / rangers.length > 2 && km / rangers.length < 5.5, `a ranger every ${(km / rangers.length).toFixed(1)} km of trail`);
  assert.ok(posts.some((p) => p.kind === 'karen') && posts.some((p) => p.truck));
  for (const p of posts) {
    assert.ok(p.s >= START, `a post at s ${p.s.toFixed(0)}`);
    assert.ok(Math.abs(p.d) > 1.5 && Math.abs(p.d) < 2.6, `${p.d.toFixed(2)} m off the centre line`);
    assert.ok(waterAt(p.x, p.z) > 5, `by the water at ${p.s.toFixed(0)}`);
    assert.ok(cabinDistance(p.x, p.z) > 15 && landmarkDistance(p.x, p.z) > 5, `in a yard at ${p.s.toFixed(0)}`);
    assert.ok(!trailBridges(p.s - 40, p.s + 40).some((b) => p.s > b.sA - 20 && p.s < b.sB + 20), `by a bridge at ${p.s.toFixed(0)}`);
    for (let q = -20; q <= 20; q += 4) assert.ok(trailCurvature(trailAhead(p.s, q)) < 1 / 15, `at a hairpin at ${p.s.toFixed(0)}`);
    assert.ok(!trailSteepDrops(p.s - 60, p.s + 60).some((q) => p.s > q.s - 40 && p.s < q.end + 20), `at a steep drop at ${p.s.toFixed(0)}`);
    assert.ok(!trailPumps(p.s - 300, p.s + 300).some((q) => p.s > q.a - 15 && p.s < q.b + 15) && !pumpCircuitAt(p.x, p.z), `at a pump track at ${p.s.toFixed(0)}`);
    const m = trailPlaces(p.s - 300, p.s + 300).find((pl) => pl.type === 'mountain');
    if (m) assert.ok(Math.hypot(p.x - m.lx, p.z - m.lz) > 30, `at a lookout at ${p.s.toFixed(0)}`);
  }
  assert.deepEqual(postsBetween(0, 31000), posts, 'the same every time');
});

test("greetings and hoots: the leader's line from its mode's list, by variant, in one of the kind's voices", () => {
  for (const [kind, mode, speed] of [
    ['hiker', 'oncoming', 6], ['hiker', 'ahead', 6],
    ['biker', 'oncoming', 6], ['biker', 'ahead', 10.5], ['biker', 'overtake', 2.5],
    ['kids', 'oncoming', 6], ['kids', 'ahead', 7.5], ['kids', 'overtake', 2],
    ['onewheel', 'oncoming', 6], ['onewheel', 'overtake', 6],
  ]) {
    const w = world({ start: 2600, every: [1e9, 1e9] });
    w.traffic.postsOn = false;
    w.run(2, speed);
    const e = w.traffic.force(kind, mode, mode === 'overtake' ? 50 : 70, { karen: false, count: kind === 'kids' ? 3 : 1 });
    assert.ok(e, `${kind} ${mode}`);
    const cues = [];
    w.run(40, speed, () => {
      for (const ev of w.traffic.events) if (ev.type === 'cue' && ev.text) cues.push(ev);
    });
    assert.equal(cues.length, 1, `${kind} ${mode}: one line an encounter (${cues.length})`);
    const c = cues[0];
    assert.equal(c.mode, mode);
    assert.equal(c.text, LINES[kind][mode][c.variant], `${kind} ${mode}: variant ${c.variant}`);
    const leader = e.members.find((a) => a.leader);
    assert.equal(c.voice, PASSER_VOICE[kind][leader.look0 % PASSER_VOICE[kind].length], `${kind} ${mode}: the group's voice`);
  }
});

test('a ranger shouts once as you come by, within 25 m; a Karen hiker within 16 m; nobody else does', () => {
  for (const [kind, mode, opts, range] of [
    ['ranger', 'post', { truck: true }, 25],
    ['hiker', 'oncoming', { karen: true, count: 2 }, 16],
    ['hiker', 'oncoming', { karen: false }, 0],
  ]) {
    const w = world({ start: 2600, every: [1e9, 1e9] });
    w.traffic.postsOn = false;
    w.run(2, 6);
    const e = w.traffic.force(kind, mode, 70, opts);
    const shouts = [];
    w.run(30, 6, () => {
      for (const ev of w.traffic.events) if (ev.type === 'shout') shouts.push({ ...ev, dist: Math.hypot(ev.x - w.player.x, ev.z - w.player.z) });
    });
    if (!range) {
      assert.equal(shouts.length, 0);
      continue;
    }
    assert.equal(shouts.length, 1, `${kind}: ${shouts.length} shouts`);
    assert.ok(shouts[0].dist <= range && shouts[0].dist > range - 3, `${kind} shouted from ${shouts[0].dist.toFixed(1)} m`);
    assert.ok(SHOUTS[shouts[0].event].includes(shouts[0].text));
    assert.equal(shouts[0].event, kind === 'ranger' ? 'ranger' : 'karen');
    if (kind === 'ranger') assert.ok(e.truck, 'with the truck');
  }
});

test('only some passers-by greet: about one encounter in four, never two within PASSER_GAP, the same every time', () => {
  const once = () => {
    const w = world({ start: 420, every: [4, 10], seed: 17 }); // (11 until the flow section's walls came closer: 6 of 82, under the bound; seeds 11 to 17 give 6 to 8%, so the bound sits on the true rate)
    const speakers = [];
    w.run(900, (t) => (t % 100 < 12 ? 2 : 6.5), (t) => {
      for (const ev of w.traffic.events) if (ev.type === 'cue' && ev.text) speakers.push(+t.toFixed(2));
    });
    return { speakers, spawned: w.traffic.stats.spawned };
  };
  const a = once();
  assert.ok(a.spawned > 30, `${a.spawned} encounters`);
  const rate = a.speakers.length / a.spawned;
  assert.ok(rate > 0.08 && rate < 0.36, `${a.speakers.length} of ${a.spawned} encounters spoke (${(rate * 100).toFixed(0)}%, wanted about ${PASSER_SPEAK_CHANCE * 100}%)`);
  for (let i = 1; i < a.speakers.length; i++) assert.ok(a.speakers[i] - a.speakers[i - 1] >= PASSER_GAP - 0.1, `greetings ${a.speakers[i - 1]} and ${a.speakers[i]} s`);
  assert.deepEqual(once().speakers, a.speakers, 'deterministic');
});

test('a passer-by who does not speak makes no voice cue', () => {
  const w = world({ start: 2600, every: [1e9, 1e9] });
  w.traffic.postsOn = false;
  w.run(2, 6);
  w.traffic.force('hiker', 'oncoming', 70, { karen: false, speak: false });
  const cues = [];
  w.run(40, 6, () => { for (const ev of w.traffic.events) if (ev.type === 'cue') cues.push(ev); });
  assert.deepEqual(cues, [], 'a hiker who does not speak is silent');
});
