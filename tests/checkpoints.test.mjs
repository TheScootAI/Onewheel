// Checkpoints (src/checkpoints.js): start a ride a little before a trail feature. The owner: "I need a way
// to start at different checkpoints so i can test different areas. I did not even get to any ruts that time."
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_IDS, LEAD, clearAt, featureAt, formatStart, nextOccurrence, parseStart, startFor, startLabel, stepKind } from '../src/checkpoints.js';
import { BoardSim } from '../src/rider/physics.js';
import { nearestTrail, trailLength, trailPlaces, trailRutSections } from '../src/world/land.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

test('the stepper: Start, then every kind, round and round; labels and the saved form read back', () => {
  assert.equal(KIND_IDS[0], 'start');
  for (const k of ['ruts', 'long', 'steep', 'berm', 'pump', 'ford', 'boulders', 'split', 'brush', 'burn', 'skill', 'mountain', 'sidewinder', 'lake', 'bridge', 'landmark']) assert.ok(KIND_IDS.includes(k), k);
  assert.equal(stepKind('start', -1), KIND_IDS[KIND_IDS.length - 1]);
  assert.equal(stepKind(KIND_IDS[KIND_IDS.length - 1], 1), 'start');
  let k = 'start';
  for (let i = 0; i < KIND_IDS.length; i++) k = stepKind(k, 1);
  assert.equal(k, 'start');
  assert.equal(startLabel({ kind: 'start', n: 0 }), 'Start');
  assert.equal(startLabel({ kind: 'ruts', n: 1 }), 'Ruts 2');
  assert.deepEqual(parseStart('ruts'), { kind: 'ruts', n: 0 });
  assert.deepEqual(parseStart('Ruts:3'), { kind: 'ruts', n: 2 });
  assert.deepEqual(parseStart(formatStart({ kind: 'pump', n: 4 })), { kind: 'pump', n: 4 });
  assert.deepEqual(parseStart('start'), { kind: 'start', n: 0 });
  for (const bad of [null, '', 'nowhere', 'ruts:x', '12', 'ruts:2:3']) assert.equal(parseStart(bad), null, String(bad));
});

test('every kind has a first checkpoint, LEAD metres of trail or a little more before it, where a board can be put down', () => {
  for (const { id } of KINDS) {
    if (id === 'start') continue;
    for (const n of [0, 1]) {
      const st = startFor(id, n);
      assert.ok(st, `no ${id} ${n + 1}`);
      const lead = trailLength(st.s, st.at);
      assert.ok(lead >= LEAD - 3 && lead < LEAD + 140, `${id} ${n + 1}: starts ${lead.toFixed(0)} m before it`);
      assert.ok(clearAt(st.s) || lead > LEAD + 100, `${id} ${n + 1}: the start at ${st.s.toFixed(0)} is not clear`);
      if (n > 0) assert.ok(st.at > featureAt(id, n - 1), `${id}: in order`);
    }
  }
  // the ruts are where trailRutSections says, in order, and Next walks them and wraps round
  const ruts = trailRutSections(0, 31200);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(startFor('ruts', i).at - ruts[i].a) < 1);
  assert.equal(nextOccurrence('ruts', 0), 1);
  // the Sidewinder ride starts at its head: nothing before it is offered
  const head = trailPlaces(0, 31200).find((p) => p.type === 'sidewinder').head;
  assert.ok(startFor('landmark', 0, head).at >= head);
  assert.ok(startFor('landmark', 0, head).s >= head);
});

test('from each checkpoint the autopilot rides into the feature without a fall', () => {
  const kinds = KINDS.filter((k) => k.id !== 'start').map((k) => [k.id, 0]).concat([['ruts', 1], ['ruts', 2]]);
  for (const [id, n] of kinds) {
    const st = startFor(id, n);
    const sim = new BoardSim([], st.s);
    sim.obstacles = false; // (a test of where it starts, not of bonking a rock on the way)
    const nt = {};
    let t = 0;
    for (; t < 40 && !sim.crashed; t += DT) {
      sim.step(DT, { thr: autopilotThrottle(sim, cruise(5)(sim)), steer: autopilotSteer(sim) });
      if (nearestTrail(sim.x, sim.z, nt).s > st.at + 2) break;
    }
    assert.equal(sim.crashed, false, `${id} ${n + 1}: ${sim.crashCause} at ${sim.z.toFixed(0)}`);
    assert.ok(nt.s > st.at, `${id} ${n + 1}: ${(st.at - nt.s).toFixed(0)} m short after ${t.toFixed(0)} s`);
  }
});
