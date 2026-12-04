// The speed scale (the owner: "lets try adjusting the speed.  it still feels a slow."; "to be clear on speed.  What is
// 30mph now should be what 20 feels like I think"; of three readings, "Real speed up 1.5x, numbers stay"; "i think it is a
// simple adjustment of the math is all for the speed."). The world plays SPEED_SCALE times faster than the wall clock
// (physics.js worldDt, main.js tick); the sim, its speeds and thresholds are untouched. docs/features/speed.md "Speed scale".
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, SPEED_SCALE, worldDt, speedScale, V_PUSHBACK, V_BUZZ, V_NOSE, V_NOSE_DOWN, V_NOSE_UP, REDWOOD_MAX, SW_START_V, PRELOAD_TIME, JUMP_EARLY, BONK_LATE } from '../src/rider/physics.js';
import { trailObstacles } from '../src/world/land.js';
import { ride, cruise, hitObstacle, autopilotSteer, autopilotThrottle, DT, MPH } from './helpers.mjs';

test('the constant is 1.25, ?speedscale= compares, and a scale of 1 is the wall clock bit for bit', () => {
  assert.equal(SPEED_SCALE, 1.25);
  for (const dt of [0, 1 / 60, 1 / 120, 0.1, 0.016666, 0.0333333, Math.PI / 100]) {
    assert.ok(Object.is(worldDt(dt, 1), dt), `worldDt(${dt}, 1)`);
    assert.equal(worldDt(dt), dt * 1.25);
  }
  const q = (s) => speedScale(new URLSearchParams(s));
  assert.equal(q(''), 1.25);
  assert.equal(q('speedscale=1'), 1);
  assert.equal(q('speedscale=2'), 2);
  for (const bad of ['speedscale=0', 'speedscale=-1', 'speedscale=abc', 'speedscale=', 'speedscale=50', 'speedscale=default']) assert.equal(q(bad), 1.25, bad);
  assert.equal(speedScale(null), 1.25);
  // the one saved on the device (main.js: the last one asked for) holds when the address says nothing; the address wins
  assert.equal(speedScale(new URLSearchParams(''), '1.35'), 1.35);
  assert.equal(speedScale(new URLSearchParams('speedscale=1.75'), '1.35'), 1.75);
  assert.equal(speedScale(new URLSearchParams('speedscale=default'), '1.35'), 1.25);
  for (const bad of ['', 'abc', '0', '9', null, undefined]) assert.equal(speedScale(new URLSearchParams(''), bad), 1.25, String(bad));
});

test("the owner's numbers are the board's own speed, not scaled", () => {
  const mph = (v) => Math.round(v * MPH);
  assert.deepEqual([V_PUSHBACK, V_BUZZ, V_NOSE, V_NOSE_DOWN, V_NOSE_UP, REDWOOD_MAX, SW_START_V].map(mph), [22, 28, 30, 32, 28, 25, 20]);
});

// The same autopilot rides as before the speed scale (commit a956626), with the sim's clock at 1: where each ended.
// These numbers were taken from the code BEFORE the change; they move only if the board's own physics moves.
const BEFORE = [
  [[0, 20, 60, 0], [-27.155414984657686, -2.2345569235672906, 408.37302940822565, 8.542486449157847, 0.25027033465062587, 457.66579647167407, null, null, 3, 8]],
  [[900, 15, 45, 1.7], [4.7929458948241574, 32.37440390554198, 1004.4877749715605, 5.934063302775823, 1.2742063989472125, 263.00215043532035, null, null, 26, 0]],
  [[4800, 40, 40, 0], [46.56487192821632, -87.01920299208619, 4895.0966948483965, 10.606992334627536, -0.45550153186866327, 110.11299064783854, 12.724999999999918, 'wobble', 1, 1]],
  [[2400, 25, 40, 2.3], [15.262897735842742, 2.122695856986723, 2694.336916260869, 9.464135379737682, 0.8193839657925142, 321.02202206549424, null, null, 17, 2]],
];
test('the board itself is as it was: four autopilot rides end where they did before the speed scale', () => {
  for (const [[start, mph, secs, jumpEvery], want] of BEFORE) {
    const r = ride({ start, seconds: secs, throttle: cruise(mph / MPH), jump: jumpEvery ? (sim, t) => t % jumpEvery < 0.35 : () => false });
    const s = r.sim;
    assert.equal(s.clock, 1, 'a board is on the wall clock unless main.js says otherwise');
    const got = [s.x, s.y, s.z, s.v, s.yaw, s.distance, r.crashedAt, s.crashCause || null, r.jumps.length, r.bonks.length];
    got.forEach((g, i) => {
      if (typeof want[i] === 'number' && typeof g === 'number') assert.ok(Math.abs(g - want[i]) <= 1e-9 * Math.max(1, Math.abs(want[i])), `ride from ${start} at ${mph} mph, value ${i}: ${g} against ${want[i]}`);
      else assert.equal(g, want[i], `ride from ${start} at ${mph} mph, value ${i}`);
    });
  }
});

/** main.js tick()'s loop: `wall` seconds of 60 Hz frames at `scale`, an autopilot holding `mph` on the board's own speed. */
function loop(scale, wall, mph, start = 0) {
  const sim = new BoardSim([], start);
  sim.clock = sim.pace = scale;
  const thr = cruise(mph / MPH);
  let acc = 0;
  let steps = 0;
  let top = 0;
  for (let f = 0; f < wall * 60; f++) {
    acc += worldDt(1 / 60, scale);
    while (acc >= DT) {
      sim.step(DT, { thr: autopilotThrottle(sim, thr(sim)), steer: autopilotSteer(sim), jump: false });
      acc -= DT;
      steps++;
    }
    top = Math.max(top, Math.abs(sim.v));
  }
  return { sim, steps, top };
}

test('at 1.5 a shown 20 mph covers the ground a shown 30 would: 1.5 times the metres per wall second, the same path', () => {
  const a = loop(1, 30, 20);
  const b = loop(1.5, 30, 20);
  assert.ok(!a.sim.crashed && !b.sim.crashed);
  assert.ok(Math.abs(b.steps / a.steps - 1.5) < 0.001, `steps ${a.steps} and ${b.steps}`);
  assert.ok(b.top < 20.6 / MPH && a.top < 20.6 / MPH, `the number stays 20: ${(a.top * MPH).toFixed(1)}, ${(b.top * MPH).toFixed(1)}`);
  const ratio = b.sim.distance / a.sim.distance;
  assert.ok(ratio > 1.45 && ratio < 1.56, `metres in 30 s of wall clock: ${a.sim.distance.toFixed(0)} and ${b.sim.distance.toFixed(0)} (x${ratio.toFixed(3)})`);
  // the same path: 20 s at 1.5 is 30 s at 1, step for step (no rock on this stretch is hit: the clock changes nothing else)
  const c = loop(1.5, 20, 20);
  assert.ok(Math.abs(c.sim.z - a.sim.z) < 0.5 && Math.abs(c.sim.x - a.sim.x) < 0.5, `z ${a.sim.z.toFixed(2)} and ${c.sim.z.toFixed(2)}`);
});

test('what the rider times by hand keeps its wall-clock length: the preload', () => {
  const held = (clock, wall) => {
    const sim = new BoardSim([], 40);
    sim.obstacles = false;
    sim.clock = clock;
    for (let t = 0; t < 3; t += DT) sim.step(DT, { thr: 0.3, steer: 0, jump: false });
    for (let t = 0; t < wall * clock - 1e-9; t += DT) sim.step(DT, { thr: 0.3, steer: 0, jump: true });
    return sim.preload;
  };
  assert.ok(held(1, PRELOAD_TIME) > 0.98);
  assert.ok(held(1.5, PRELOAD_TIME) > 0.98, 'full after the same time on the wall clock');
  assert.ok(Math.abs(held(1.5, 0.36) - held(1, 0.36)) < 0.03, 'and half way the same');
});

test('... and the bonk window: a release 0.12 s of wall clock before the rock is a bonk at either pace', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h >= 0.14);
  const v = 12 / MPH;
  // (offset and hold are sim seconds: 0.12 s of wall clock is 0.18 at 1.5, outside JUMP_EARLY as written)
  assert.ok(0.12 * 1.5 > JUMP_EARLY && 0.12 < JUMP_EARLY);
  assert.ok(hitObstacle(rock, v, -0.12).bonk > 0.5, 'clock 1');
  assert.ok(hitObstacle(rock, v, -0.12 * 1.5, { clock: 1.5, hold: 0.08 * 1.5 }).bonk > 0.5, 'clock 1.5');
  assert.equal(hitObstacle(rock, v, -0.12 * 1.5).bonk, 0, 'the same sim seconds on the wall clock: too early, a plain hop');
  // late: BONK_LATE after contact still counts, fading; past it nothing
  assert.ok(hitObstacle(rock, v, 0.08 * 1.5, { clock: 1.5, hold: 0.08 * 1.5 }).bonk > 0, '0.08 s late at 1.5');
  assert.ok(0.08 * 1.5 > BONK_LATE);
  assert.equal(hitObstacle(rock, v, 0.08 * 1.5).bonk, 0, 'the same sim seconds at 1: too late');
});

test('... and the speed wobble: held, it throws after the same wall-clock time at either pace; easing off saves it', () => {
  // (tests/jump.test.mjs knockAt / rideOn, with the sim's clock: a 17 cm rock met at 24 mph, not prepared)
  const wobble = (clock, thr) => {
    const sim = new BoardSim([], 2617); // (a level, straight stretch: jump.test.mjs FLAT)
    sim.obstacles = false;
    sim.clock = clock;
    sim.v = 24 / MPH;
    const cs = Math.cos(sim.yaw), sn = Math.sin(sim.yaw), b = 0.3;
    sim._meet({ type: 'rock', x: sim.x + cs * 0.9 * b, z: sim.z - sn * 0.9 * b, a: 0.28, b, sin: sn, cos: cs, h: 0.17, variant: 0.3 }, true);
    assert.ok(sim.swA > 0, 'a speed wobble starts');
    let saved = null, flips = 0, was = 0, t = 0;
    sim.onWobble = (p) => p === 'saved' && saved === null && (saved = t / clock);
    for (; t < 6 * clock && !sim.crashed; t += DT) {
      sim.step(DT, { thr, steer: autopilotSteer(sim), jump: false, kick: 0 });
      const s = Math.sign(sim.wobbleRoll);
      if (s && was && s !== was) flips++;
      if (s) was = s;
    }
    return { wall: t / clock, crashed: sim.crashed, cause: sim.crashCause, saved, hz: flips / 2 / (t / clock) };
  };
  const a = wobble(1, 1), b = wobble(1.5, 1);
  assert.ok(a.crashed && b.crashed && a.cause === 'wobble' && b.cause === 'wobble');
  assert.ok(Math.abs(a.wall - b.wall) < 0.15, `thrown after ${a.wall.toFixed(2)} s at 1, ${b.wall.toFixed(2)} s of wall clock at 1.5`);
  assert.ok(Math.abs(a.hz - b.hz) < 0.4, `swings ${a.hz.toFixed(2)} a second at 1, ${b.hz.toFixed(2)} at 1.5 (the owner: "the wobble is to fast back and forth")`);
  const c = wobble(1, 0.3), d = wobble(1.5, 0.3);
  assert.ok(!c.crashed && !d.crashed && c.saved !== null && d.saved !== null);
  assert.ok(Math.abs(c.saved - d.saved) < 0.1, `saved at ${c.saved} s and ${d.saved} s`);
});
