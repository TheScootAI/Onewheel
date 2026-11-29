// Redwood (Easy) controls: the board holds 13 mph on its own; the rider only steers and jumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim } from '../src/rider/physics.js';
import { REDWOOD_MPH, REDWOOD_SPEED, REDWOOD_CHOICES, redwoodThrottle, redwoodInput } from '../src/controls.js';
import { trailObstacles } from '../src/world/land.js';
import { autopilotSteer, hitObstacle, DT, MPH } from './helpers.mjs';

test('Redwood is 13 mph, well under pushback', () => {
  assert.equal(REDWOOD_MPH, 13);
  assert.ok(Math.abs(REDWOOD_SPEED * MPH - 13) < 0.05);
});

test('the throttle leans forward below 13 mph, back above it, and is bounded', () => {
  assert.ok(redwoodThrottle(0) > 0.8);
  assert.ok(Math.abs(redwoodThrottle(REDWOOD_SPEED)) < 1e-9);
  assert.ok(redwoodThrottle(REDWOOD_SPEED + 2) < 0);
  assert.ok(redwoodThrottle(-5) <= 0.9 && redwoodThrottle(20) >= -1);
});

test('from a standstill it reaches 13 mph and holds it over hills, with steering only', () => {
  for (const start of [100, 1900, 2800]) {
    const sim = new BoardSim([], start);
    sim.obstacles = false;
    let reached = null;
    let worst = 0;
    for (let t = 0; t < 60 && !sim.crashed; t += DT) {
      sim.step(DT, { thr: redwoodThrottle(sim.v), steer: autopilotSteer(sim), jump: false });
      if (reached === null && sim.v > REDWOOD_SPEED - 0.3) reached = t;
      if (reached !== null && t > reached + 5) worst = Math.max(worst, Math.abs(sim.v - REDWOOD_SPEED));
    }
    assert.equal(sim.crashed, false, `start ${start}: crashed (${sim.crashCause})`);
    assert.ok(reached !== null && reached < 8, `start ${start}: reached 13 mph after ${reached}`);
    assert.ok(worst * MPH < 3, `start ${start}: strayed ${(worst * MPH).toFixed(1)} mph from 13`);
  }
});

test('the picker speeds 10, 15 and 20 mph are held, 20 still under pushback', () => {
  for (const mph of REDWOOD_CHOICES) {
    const target = mph * 0.44704;
    const sim = new BoardSim([], 100);
    sim.obstacles = false;
    for (let t = 0; t < 40 && !sim.crashed; t += DT) sim.step(DT, { thr: redwoodThrottle(sim.v, target), steer: autopilotSteer(sim), jump: false });
    assert.equal(sim.crashed, false, `${mph} mph: crashed (${sim.crashCause})`);
    assert.ok(Math.abs(sim.v - target) * MPH < 2, `${mph} mph: held ${(sim.v * MPH).toFixed(1)}`);
  }
});

test('Stop brings the board to a standstill from any picked speed', () => {
  const sim = new BoardSim([], 100);
  sim.obstacles = false;
  for (let t = 0; t < 12; t += DT) sim.step(DT, { thr: redwoodThrottle(sim.v, 20 * 0.44704), steer: autopilotSteer(sim), jump: false });
  for (let t = 0; t < 12 && !sim.crashed; t += DT) sim.step(DT, { thr: redwoodThrottle(sim.v, 0), steer: autopilotSteer(sim), jump: false });
  assert.equal(sim.crashed, false, sim.crashCause);
  assert.ok(Math.abs(sim.v) < 0.5, `still rolling at ${sim.v.toFixed(2)} m/s`);
});

test('Redwood passes steering and the jump button through, holds the speed, and never sends the bonk boost', () => {
  const out = {};
  // well under the picked speed its own throttle leans far forward (what the boost would read as a push) ...
  redwoodInput(out, { thr: 1, kick: 1, steer: -0.4, jump: true }, 1, REDWOOD_SPEED);
  assert.ok(out.thr > 0.8, `throttle ${out.thr}`);
  assert.equal(out.kick, 0, '... but the forward push for the boost is always 0');
  assert.equal(out.steer, -0.4);
  assert.equal(out.jump, true);
  assert.equal(redwoodInput(out, { thr: -1, kick: -1, steer: 0, jump: false }, REDWOOD_SPEED, REDWOOD_SPEED).thr, 0, 'the stick does not touch the speed');
});

test('in Redwood the preload and the timing of the release still make the bonk, the stick never boosts it', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const tap = hitObstacle(rock, REDWOOD_SPEED, -0.03, { ride: 'redwood' });
  const max = hitObstacle(rock, REDWOOD_SPEED, -0.03, { ride: 'redwood', hold: 0.7, push: 0 });
  const late = hitObstacle(rock, REDWOOD_SPEED, 0.09, { ride: 'redwood', hold: 0.7, push: 0 });
  assert.ok(tap.bonk > 0.8 && max.bonk > 0.8 && max.charge === 1, 'a timed release bonks, a held one is preloaded');
  assert.ok(max.up > tap.up * 1.12 && late.up < max.up, `${tap.up.toFixed(2)} / ${max.up.toFixed(2)} / late ${late.up.toFixed(2)} m/s`);
  assert.equal(max.boosted, false, 'pushing the stick forward does nothing in Redwood');
  assert.equal(max.sim.crashed, false);
});
