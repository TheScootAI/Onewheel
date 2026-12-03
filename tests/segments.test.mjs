// Segment timing (src/segments.js). The owner: "Lets add in some timing of segments.  Different parts of
// the ride and how quickly do i make it through those segments.  Remember the best times etc."
import test from 'node:test';
import assert from 'node:assert/strict';
import { BACK_OFF, FEATURES, STORE_KEY, SegmentTimer, finishText, formatTime, segLength, segmentsIn, slotLabel } from '../src/segments.js';
import { startFor } from '../src/checkpoints.js';
import { BoardSim } from '../src/rider/physics.js';
import { PLACE_PERIOD, nearestTrail, placeAt, setSection, slotType, trailLength } from '../src/world/land.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

/** A Storage stand-in. */
function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}
/** Two made-up segments: a slot [100, 300) and a feature [150, 200) inside it; their length is their span. */
const SEGS = [
  { key: 'slot@1', kind: 'slot', label: 'Meadow 1', a: 100, b: 300, slot: true },
  { key: 'ruts@150', kind: 'ruts', label: 'Ruts · km 0.2', a: 150, b: 200, slot: false },
];
const fakeList = (s0, s1) => SEGS.filter((g) => g.a >= s0 && g.a < s1);
const timer = (storage = fakeStorage()) => new SegmentTimer({ storage, list: fakeList, length: (g) => g.b - g.a });
/** Ride a timer from s0 to s1 at v m/s (trail parameter = metres), stepping dt; returns every event. */
function drive(t, s0, s1, v = 10, dt = 0.1) {
  const ev = [];
  let s = s0;
  const dir = Math.sign(s1 - s0);
  while ((s1 - s) * dir > 0) {
    s += dir * v * dt;
    t.odo = (t.odo || 0) + v * dt;
    ev.push(...t.step(dt, s, t.odo));
  }
  return ev;
}

test('the segments: slots tile the trail, features have their own stretch, keys unique, in order', () => {
  const all = [];
  for (let s = 0; s < 12000; s += 100) all.push(...segmentsIn(s, s + 100));
  const keys = new Set(all.map((g) => g.key));
  assert.equal(keys.size, all.length, 'unique keys');
  for (let i = 1; i < all.length; i++) assert.ok(all[i].a >= all[i - 1].a, 'in order of the start line');
  const slots = all.filter((g) => g.slot);
  for (let i = 1; i < slots.length; i++) assert.ok(slots[i].a >= slots[i - 1].b - 1e-6, `${slots[i - 1].label} and ${slots[i].label} overlap`);
  // every slot but a Sidewinder's is one, exactly its own 520 m of z
  const want = [];
  for (let k = 1; (k + 0.5) * PLACE_PERIOD <= 12000; k++) if (slotType(k) !== 'sidewinder') want.push(`slot@${k}`);
  assert.deepEqual(slots.map((g) => g.key).slice(0, want.length), want);
  for (const g of slots) assert.equal(g.b - g.a, PLACE_PERIOD);
  // every feature kind is there (but the long bridge, whose first lies beyond 12 km: see the checkpoint test), and two of a kind never overlap
  for (const kind of ['long', 'ruts', 'boulders', 'split', 'hill', 'sidewinder', 'burn']) assert.ok(all.some((g) => g.kind === kind), kind);
  for (const f of FEATURES) {
    const l = all.filter((g) => g.kind === f.kind);
    for (let i = 1; i < l.length; i++) assert.ok(l[i].a >= l[i - 1].b, `${f.kind} ${l[i - 1].label} overlaps the next`);
  }
  for (const g of all) {
    const len = segLength(g);
    assert.ok(len > 25 && len < 1700, `${g.label}: ${len.toFixed(0)} m`);
    assert.ok(len >= g.b - g.a - 1e-6, `${g.label}: shorter than its z span`);
  }
  // stable names (keys and labels are what the records are kept under)
  const byKey = Object.fromEntries(all.map((g) => [g.key, g.label]));
  assert.equal(byKey['slot@1'], 'Meadow 1');
  assert.equal(byKey['slot@2'], 'Mountain 1');
  assert.equal(byKey['slot@8'], undefined, 'a Sidewinder slot is its own segment');
  assert.equal(slotLabel(8), 'Sidewinder 1');
  assert.ok(all.some((g) => g.kind === 'sidewinder' && g.label === 'Sidewinder 1'));
  assert.equal(byKey['ruts@5371'], 'Ruts · km 5.4');
  // the slot types the names come from are the places' own
  for (let k = 1; k < 60; k++) assert.equal(slotType(k), placeAt(k).type, `slot ${k}`);
});

test('the Sidewinder segment runs from its top to its bottom, its length the record says', () => {
  const sw = segmentsIn(3900, 4100).find((g) => g.kind === 'sidewinder');
  const p = placeAt(8);
  assert.equal(sw.a, p.top);
  assert.equal(sw.b, p.bottom);
  assert.ok(Math.abs(segLength(sw) - p.length) < 30, `${segLength(sw).toFixed(0)} m vs ${p.length.toFixed(0)}`);
  assert.ok(p.head < sw.a - 10, 'the Sidewinder ride starts (at its head) before the start line');
});

test('a Start at checkpoint is before its segment: that run is timed', () => {
  const kindOf = { long: 'long', hill: 'hill', ruts: 'ruts', boulders: 'boulders', split: 'split', bridge: 'bridge', sidewinder: 'sidewinder' };
  for (const [seg, cp] of Object.entries(kindOf)) {
    const st = startFor(cp, 0);
    const g = segmentsIn(st.s, st.s + 1500).find((x) => x.kind === seg);
    assert.ok(g, seg);
    assert.ok(st.s < g.a, `${seg}: the checkpoint ${st.s.toFixed(0)} is past the start line ${g.a.toFixed(0)}`);
  }
});

test('the timer: starts on the line, stops on the line, in game time; the inner run is the one shown', () => {
  const t = timer();
  t.reset(50, 0);
  t.odo = 0;
  const ev = drive(t, 50, 175);
  assert.equal(ev.length, 0);
  const cur = t.current();
  assert.equal(cur.key, 'ruts@150', 'the feature inside the slot is shown');
  assert.ok(Math.abs(cur.t - 2.5) < 1e-6, `running ${cur.t}`);
  const ev2 = drive(t, 175, 320);
  assert.equal(ev2.length, 2);
  const [ruts, slot] = [ev2.find((e) => e.seg.kind === 'ruts'), ev2.find((e) => e.seg.slot)];
  assert.ok(Math.abs(ruts.time - 5) < 1e-6, `ruts ${ruts.time}`);
  assert.ok(Math.abs(slot.time - 20) < 1e-6, `slot ${slot.time}`);
  assert.equal(ruts.prev, null);
  assert.equal(t.records['ruts@150'].best, ruts.time);
  assert.equal(t.current(), null);
  // standing still (or paused: main.js steps nothing) adds nothing but the dt it is given
  const t2 = timer();
  t2.reset(90, 0);
  t2.odo = 0;
  drive(t2, 90, 160);
  const before = t2.current().t;
  t2.step(0, 160, t2.odo);
  assert.equal(t2.current().t, before);
});

test('void: a reset inside, riding back over the start line, a teleport, a cut; a fall and respawn just costs time', () => {
  // a ride that begins inside a segment does not time it
  let t = timer();
  t.reset(160, 0);
  t.odo = 0;
  let ev = drive(t, 160, 320);
  assert.deepEqual(ev.map((e) => e.seg.key), [], 'nothing finished');
  assert.equal(Object.keys(t.records).length, 0);
  // riding back behind the start line
  t = timer();
  t.reset(140, 0);
  t.odo = 0;
  drive(t, 140, 170);
  ev = drive(t, 170, 150 - BACK_OFF - 1);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].void, 'back');
  ev = drive(t, 140, 320);
  assert.ok(ev.some((e) => e.seg.kind === 'ruts' && !e.void), 'crossing it forward again starts a fresh run');
  // a teleport
  t = timer();
  t.reset(140, 0);
  t.odo = 0;
  drive(t, 140, 160);
  ev = t.step(0.016, 260, t.odo + 0.2);
  assert.deepEqual(ev.map((e) => [e.seg.key, e.void]), [['ruts@150', 'jump']], 'the slot was not running: the ride began inside it');
  // the ambulance
  t = timer();
  t.reset(140, 0);
  t.odo = 0;
  drive(t, 140, 160);
  t.voidAll();
  ev = drive(t, 160, 320);
  assert.equal(Object.keys(t.records).length, 0);
  // a cut: the board covers far less than the trail's length
  t = new SegmentTimer({ storage: fakeStorage(), list: fakeList, length: (g) => (g.b - g.a) * 3 });
  t.reset(140, 0);
  t.odo = 0;
  ev = drive(t, 140, 320);
  assert.deepEqual(ev.map((e) => [e.seg.key, e.void]), [['ruts@150', 'cut']]);
  // a fall in the ruts: the board is put back a little before them; the run goes on and the time counts
  t = timer();
  t.reset(140, 0);
  t.odo = 0;
  drive(t, 140, 170);
  for (let i = 0; i < 30; i++) t.step(0.1, 170, t.odo); // 3 s on the ground
  t.respawned(140, t.odo);
  ev = drive(t, 140, 210);
  const r = ev.find((e) => e.seg.kind === 'ruts');
  assert.ok(r && !r.void, 'timed');
  assert.ok(Math.abs(r.time - (2 + 3 + 6)) < 1e-6, `${r.time}`);
});

test('bests: kept, beaten, said only when it matters; the records survive a reload; bad storage is harmless', () => {
  const store = fakeStorage();
  let t = timer(store);
  t.reset(50, 0);
  t.odo = 0;
  let ev = drive(t, 50, 320, 10);
  let ruts = ev.find((e) => e.seg.kind === 'ruts');
  let slot = ev.find((e) => e.seg.slot);
  assert.equal(finishText(ruts), 'Ruts · km 0.2  0:05.0');
  assert.equal(finishText(slot), null, 'a slot is quiet the first time');
  // a reload reads them back
  t = timer(store);
  assert.equal(t.records['ruts@150'].best, 5);
  assert.equal(t.records['slot@1'].runs, 1);
  t.reset(50, 0);
  t.odo = 0;
  ev = drive(t, 50, 320, 8); // slower
  ruts = ev.find((e) => e.seg.kind === 'ruts');
  assert.equal(finishText(ruts), 'Ruts · km 0.2  0:06.3  (best 0:05.0)');
  assert.equal(t.records['ruts@150'].best, 5);
  assert.equal(t.records['ruts@150'].last, 6.25);
  assert.equal(finishText(ev.find((e) => e.seg.slot)), null);
  t.reset(50, 0);
  ev = drive(t, 50, 320, 12.5); // faster
  ruts = ev.find((e) => e.seg.kind === 'ruts');
  slot = ev.find((e) => e.seg.slot);
  assert.equal(finishText(ruts), 'New best Ruts · km 0.2  0:04.0');
  assert.equal(finishText(slot), 'New best Meadow 1  0:16.0');
  assert.equal(t.records['ruts@150'].runs, 3);
  const saved = JSON.parse(store.map.get(STORE_KEY));
  assert.equal(saved.v, 1);
  assert.equal(saved.segs['ruts@150'].best, 4);
  // a stretch whose length changed (the world moved) starts its best again
  store.map.set(STORE_KEY, JSON.stringify({ v: 1, segs: { 'ruts@150': { label: 'Ruts', s: 150, len: 80, best: 1, last: 1, runs: 4 } } }));
  t = timer(store);
  t.reset(50, 0);
  t.odo = 0;
  ev = drive(t, 50, 210, 10);
  assert.equal(ev.find((e) => e.seg.kind === 'ruts').prev, null);
  assert.equal(t.records['ruts@150'].best, 5);
  // unreadable, missing or throwing storage
  for (const bad of ['{', 'null', '[1,2]', JSON.stringify({ segs: { x: { best: 'fast' } } })]) assert.deepEqual(timer(fakeStorage({ [STORE_KEY]: bad })).records, {}, bad);
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  t = timer(throwing);
  t.reset(50, 0);
  t.odo = 0;
  assert.equal(drive(t, 50, 210).filter((e) => !e.void).length, 1, 'still timed');
  t = new SegmentTimer({ storage: null, list: fakeList, length: (g) => g.b - g.a });
  assert.deepEqual(t.records, {});
  // the table for the Times screen: in order along the trail
  t = timer(store);
  t.reset(50, 0);
  t.odo = 0;
  drive(t, 50, 320);
  assert.deepEqual(t.table().map((r) => r.key), ['slot@1', 'ruts@150']);
});

test('a ride on an editor section keeps no records: the real ones are left as they were', () => {
  // (a section reshapes the trail under the segments: its times are not the trail's)
  const before = JSON.stringify({ v: 1, segs: { 'ruts@150': { label: 'Ruts · km 0.2', kind: 'ruts', s: 150, len: 50, best: 6, last: 6, runs: 1 } } });
  const store = fakeStorage({ [STORE_KEY]: before });
  setSection({ format: 'trailfloat-section', version: 0, name: 't', zone: { a: 3790, b: 3960 }, features: [] });
  try {
    const t = timer(store);
    t.reset(50, 0);
    t.odo = 0;
    const ev = drive(t, 50, 320, 12.5);
    const ruts = ev.find((e) => e.seg.kind === 'ruts');
    assert.equal(ruts.time, 4, 'still timed');
    assert.equal(finishText(ruts).startsWith('New best'), false, 'no new best on a section');
    assert.equal(store.map.get(STORE_KEY), before, 'nothing written');
    assert.equal(t.records['ruts@150'].best, 6);
  } finally {
    setSection(null);
  }
});

test('times read as m:ss.d', () => {
  assert.equal(formatTime(48.31), '0:48.3');
  assert.equal(formatTime(59.96), '1:00.0');
  assert.equal(formatTime(724), '12:04.0');
  assert.equal(formatTime(5), '0:05.0');
  assert.equal(formatTime(NaN), '-');
});

test('a mountain cut straight across is void', () => {
  const g = segmentsIn(780, 800).find((x) => x.slot);
  assert.equal(g.label, 'Mountain 1');
  const t = new SegmentTimer({ storage: fakeStorage() });
  t.reset(g.a - 10, 0);
  let odo = 0;
  const ev = [];
  for (let s = g.a - 10; s < g.b + 5; s += 0.5) ev.push(...t.step(0.05, s, (odo += 0.5)));
  const m = ev.find((e) => e.seg.key === g.key);
  assert.equal(m && m.void, 'cut');
});

test('autopilot: two segments ridden end to end, a fall in a boulder garden included', () => {
  // from the first trail split's checkpoint, on through the split, the ruts after it (5371) and into the next slot
  const st = startFor('split', 0);
  const sim = new BoardSim([], st.s);
  const t = new SegmentTimer({ storage: fakeStorage() });
  const nt = {};
  t.reset(nearestTrail(sim.x, sim.z, nt).s, sim.distance);
  const done = [];
  let worst = 0;
  for (let time = 0; time < 140 && sim.z < 5470; time += DT) {
    sim.step(DT, { thr: autopilotThrottle(sim, cruise(5)(sim)), steer: autopilotSteer(sim) });
    assert.ok(!sim.crashed, `fell (${sim.crashCause}) at ${sim.z.toFixed(0)}`);
    const t0 = performance.now();
    done.push(...t.step(DT, nearestTrail(sim.x, sim.z, nt).s, sim.distance));
    worst = Math.max(worst, performance.now() - t0);
  }
  const ok = done.filter((e) => !e.void).map((e) => e.seg.kind);
  assert.ok(ok.includes('split') && ok.includes('ruts'), JSON.stringify(done.map((e) => [e.seg.key, e.void || e.time.toFixed(1)])));
  const split = done.find((e) => e.seg.kind === 'split');
  const len = trailLength(split.seg.a, split.seg.b);
  assert.ok(split.time > len / 6 && split.time < len / 3.5, `split ${split.time.toFixed(1)} s for ${len.toFixed(0)} m`);
  assert.equal(t.current()?.label, slotLabel(11), 'and the next slot is running');
  console.log(`  (worst step ${worst.toFixed(1)} ms; includes the first listings)`);

  // a boulder garden with a fall in it: back on the board (sim.respawn), the run goes on and is recorded
  const bst = startFor('boulders', 0);
  const b = new BoardSim([], bst.s);
  const bt = new SegmentTimer({ storage: fakeStorage() });
  bt.reset(nearestTrail(b.x, b.z, nt).s, b.distance);
  const g = segmentsIn(bst.at - 50, bst.at + 50).find((x) => x.kind === 'boulders');
  let fell = false;
  const ev = [];
  for (let time = 0; time < 120 && !ev.some((e) => e.seg.key === g.key); time += DT) {
    b.step(DT, { thr: autopilotThrottle(b, cruise(4)(b)), steer: autopilotSteer(b) });
    const s = nearestTrail(b.x, b.z, nt).s;
    if (!fell && s > g.a + 30) {
      fell = true;
      b.crash('rock');
      for (let k = 0; k < 2 / DT; k++) {
        b.step(DT, { thr: 0, steer: 0 });
        ev.push(...bt.step(DT, nearestTrail(b.x, b.z, nt).s, b.distance));
      }
      b.respawn();
      bt.respawned(nearestTrail(b.x, b.z, nt).s, b.distance);
      continue;
    }
    ev.push(...bt.step(DT, s, b.distance));
  }
  const run = ev.find((e) => e.seg.key === g.key);
  assert.ok(fell && run && !run.void, JSON.stringify(ev.map((e) => [e.seg.key, e.void || e.time])));
  assert.ok(run.time > 2, `${run.time}`);
});
