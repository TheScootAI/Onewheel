// Ride behaviour the owner has signed off on. If you retune physics.js on purpose,
// update the numbers here in the same change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, V_PUSHBACK } from '../src/rider/physics.js';
import { ride, cruise, DT, MPH } from './helpers.mjs';

test('pushback starts at 22 mph (GT-S)', () => {
  assert.ok(Math.abs(V_PUSHBACK * MPH - 22) < 0.1);
});

test('a moderate lean cruises just under pushback and never crashes', () => {
  const r = ride({ start: 1900, seconds: 40, throttle: () => 0.45, obstacles: false });
  assert.equal(r.crashedAt, null);
  assert.equal(r.pushbackAt, null, 'no pushback at a 45% lean');
  assert.ok(r.maxV * MPH > 20 && r.maxV * MPH < 23.5, `top speed ${(r.maxV * MPH).toFixed(1)} mph`);
});

test('holding full lean reaches ~25 mph, feels pushback past 22, then nosedives', () => {
  const r = ride({ start: 1900, seconds: 40, throttle: () => 1, obstacles: false });
  assert.ok(r.maxV * MPH > 23.5 && r.maxV * MPH < 27, `top speed ${(r.maxV * MPH).toFixed(1)} mph`);
  assert.ok(r.pushbackAt * MPH >= 22, `pushback felt at ${(r.pushbackAt * MPH).toFixed(1)} mph`);
  assert.equal(r.sim.crashCause, 'nosedive');
  assert.ok(r.crashedAt > 4 && r.crashedAt < 15, `nosedive after ${r.crashedAt?.toFixed(1)} s`);
});

test('cruising at 18 mph stays on the trail and gets air off the kickers', () => {
  const r = ride({ seconds: 120, throttle: cruise(8) });
  assert.equal(r.crashedAt, null);
  assert.ok(r.maxOffTrail < 1.3, `strayed ${r.maxOffTrail.toFixed(2)} m from the centreline`);
  assert.ok(r.jumps.length >= 2, `${r.jumps.length} jumps`);
  for (const j of r.jumps) assert.ok(j.air < 1 && j.impact < 6, `air ${j.air.toFixed(2)} s, impact ${j.impact.toFixed(1)} m/s`);
  assert.ok(r.sim.battery < 1 && r.sim.battery > 0.8);
});

test('a neutral rider stands still, and coasts to a stop', () => {
  const sim = new BoardSim([], 300);
  const z0 = sim.z;
  for (let t = 0; t < 5; t += DT) sim.step(DT, { thr: 0, steer: 0 });
  assert.equal(sim.v, 0);
  assert.equal(sim.z, z0);
  const r = ride({ seconds: 60, throttle: (s, t) => (t < 5 ? 0.8 : 0) });
  assert.ok(Math.abs(r.sim.v) < 2, `still rolling at ${r.sim.v.toFixed(1)} m/s after 55 s of coasting`);
  assert.ok(r.sim.v >= 0, 'coasting must not roll the board backwards');
});

// Sign conventions are defined at the top of physics.js. With yaw 0 the board heads +z
// and a camera behind it sees world -x on the right of the screen.
test('steering right turns right on screen, riding forward', () => {
  const sim = new BoardSim([], 0);
  sim.yaw = 0;
  for (let t = 0; t < 2; t += DT) sim.step(DT, { thr: 0.6, steer: 0 });
  const x0 = sim.x;
  for (let t = 0; t < 1; t += DT) sim.step(DT, { thr: 0.6, steer: 1 });
  assert.ok(sim.x - x0 < -0.5, `moved ${(sim.x - x0).toFixed(2)} m in x`);
  assert.ok(sim.lean < -0.1, 'leans into the turn (toward board -X)');
  assert.equal(sim.travelSign, 1);
});

test('steering right still turns right relative to travel when riding switch', () => {
  const sim = new BoardSim([], 0);
  sim.yaw = 0;
  for (let t = 0; t < 4; t += DT) sim.step(DT, { thr: -1, steer: 0 });
  assert.equal(sim.travelSign, -1);
  const x0 = sim.x;
  for (let t = 0; t < 1; t += DT) sim.step(DT, { thr: -0.3, steer: 1 });
  // travelling toward -z, so the chase camera looks along -z and screen-right is world +x
  assert.ok(sim.x - x0 > 0.5, `moved ${(sim.x - x0).toFixed(2)} m in x`);
  assert.ok(sim.lean > 0.1, 'leans into the turn');
});

test('hitting a solid obstacle at speed throws the rider and reports what was hit', () => {
  const wall = { kind: 'tree', collide: (x, z, r, out) => (z > 20 ? Object.assign(out, { nx: 0, nz: -1, depth: z - 20 }) : null) };
  const sim = new BoardSim([wall], 0);
  sim.yaw = 0;
  let cause = null;
  sim.onCrash = (c) => (cause = c);
  for (let t = 0; t < 10 && !sim.crashed; t += DT) sim.step(DT, { thr: 0.8, steer: 0 });
  assert.equal(cause, 'tree');
});
