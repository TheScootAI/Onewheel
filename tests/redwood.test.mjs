// Redwood (Easy) controls (the owner: "add a simple control mode. You just go 13 mph and all you do is turn and
// jump. It is called Redwood (Easy) Mode. Current controls are Skyline (Advanced) mode"; "Default a new game to
// Redwood controls"; then the speed picker, "For redwood mode have a speed selection on the left. 10.15.20 mph
// speeds to select", "10 mph in bottom and 20 on top and stop button at bottom"; now, superseding both: "Let's
// change redwood mode to not have the speed selections on the left.  It controls the same as Skyline, except the
// max speed is 25 so there is no worry of nosedive."). Redwood is Skyline's sticks on a board capped at 25 mph
// (physics.js REDWOOD_MAX, `vCap`) that never speed-wobbles ("No rock wobble on redwood."): controls.js applyControls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, trailSpeed, steerShape, REDWOOD_MAX, V_BUZZ, V_PUSHBACK, V_NOSE_UP, noseSpeed } from '../src/rider/physics.js';
import { applyControls, holdThrottle, STEADY_SPEED, REDWOOD_STEER } from '../src/controls.js';
import { trailObstacles, trailBends, trailAhead } from '../src/world/land.js';
import { wrapAngle, clamp } from '../src/util.js';
import { autopilotSteer, autopilotThrottle, hitObstacle, offLine, DT, MPH } from './helpers.mjs';

test('the cap is 25 mph: over pushback, never past the haptic buzz, under every nosedive speed', () => {
  assert.ok(Math.abs(REDWOOD_MAX * MPH - 25) < 0.02, `${(REDWOOD_MAX * MPH).toFixed(2)} mph`);
  assert.ok(REDWOOD_MAX > V_PUSHBACK && REDWOOD_MAX <= V_BUZZ);
  for (const g of [-0.5, -0.1, 0, 0.1, 0.5]) assert.ok(noseSpeed(g) >= V_NOSE_UP && REDWOOD_MAX < noseSpeed(g) - 1, `grade ${g}`);
});

test('applyControls: Redwood caps the board and turns the speed wobble off; Skyline is a plain board', () => {
  const sim = new BoardSim([], 100);
  const plain = { vCap: sim.vCap, wobbleFalls: sim.wobbleFalls };
  assert.deepEqual(plain, { vCap: null, wobbleFalls: true }, 'a new board is Skyline');
  assert.equal(applyControls(sim, 'redwood'), 'redwood');
  assert.equal(sim.vCap, REDWOOD_MAX);
  assert.equal(sim.wobbleFalls, false);
  sim.reset(200);
  sim.respawn();
  assert.equal(sim.vCap, REDWOOD_MAX, 'a reset or respawn keeps the mode');
  assert.equal(applyControls(sim, 'skyline'), 'skyline');
  assert.deepEqual({ vCap: sim.vCap, wobbleFalls: sim.wobbleFalls }, plain);
  assert.equal(applyControls(sim, 'anything else'), 'skyline');
});

/** Ride `mode` from z0 to z1 (or `seconds`) with the stick full forward (riding switch: full toward the tail), the autopilot steering and slowing only for bends it cannot hold. */
function fullStick(mode, z0, z1, { sw = 1, seconds = 900, obstacles = true } = {}) {
  const sim = new BoardSim([], z0);
  if (mode) applyControls(sim, mode);
  sim.obstacles = obstacles;
  if (sw < 0) {
    sim.yaw = wrapAngle(sim.yaw + Math.PI);
    sim.measureGrade();
  }
  const r = { sim, vmax: 0, haptic: 0, overload: 0, crashes: [], wobbles: 0, t: 0 };
  sim.onWobble = (p) => p === 'start' && r.wobbles++;
  const fwd = { v: 0, x: 0, z: 0 };
  for (; sim.z < z1 && r.t < seconds; r.t += DT) {
    Object.assign(fwd, { v: sw * sim.v, x: sim.x, z: sim.z });
    const thr = sw * autopilotThrottle(fwd, 1);
    let steer;
    if (sw > 0) steer = autopilotSteer(sim);
    else {
      // (riding switch the autopilot aims the way of travel: the heading turned round for it)
      const y = sim.yaw;
      sim.yaw = wrapAngle(y + Math.PI);
      steer = autopilotSteer(sim);
      sim.yaw = y;
    }
    sim.step(DT, { thr, steer, jump: false, kick: thr });
    r.vmax = Math.max(r.vmax, Math.abs(sim.v)); // (every frame, in the air too: what TOP shows)
    r.haptic = Math.max(r.haptic, sim.haptic);
    r.overload = Math.max(r.overload, sim.overload);
    if (sim.crashed) {
      r.crashes.push(`${sim.crashCause} at z ${sim.z.toFixed(0)}`);
      if (mode !== 'redwood') break;
      sim.respawn();
      if (sw < 0) {
        sim.yaw = wrapAngle(sim.yaw + Math.PI);
        sim.measureGrade();
      }
    }
  }
  return r;
}

// z 3900..7100: a Sidewinder (z 4020..4780), the steep fall at s 5328 where Skyline at full stick nosedives,
// the grand hill (z 6706..7026), every rock and root ridden into unprepared. (Measured over z 0..31200 at
// full stick: 24.31 mph at the most, forward and switch, no crash, no wobble, haptic and overload 0.)
test('Redwood at full stick, downhill, uphill and riding switch: never over 25 mph, never a nosedive, no buzz, no fall', () => {
  for (const sw of [1, -1]) {
    const r = fullStick('redwood', 3900, 7100, { sw });
    const tag = sw > 0 ? 'forward' : 'switch';
    assert.ok(r.sim.z >= 7100, `${tag}: got to z ${r.sim.z.toFixed(0)} in ${r.t.toFixed(0)} s`);
    assert.ok(r.vmax * MPH < 25, `${tag}: ${(r.vmax * MPH).toFixed(2)} mph`);
    assert.ok(r.vmax * MPH > 23.5, `${tag}: but the cap is 25, not lower (${(r.vmax * MPH).toFixed(2)} mph)`);
    assert.deepEqual(r.crashes, [], `${tag}: no fall`);
    assert.equal(r.overload, 0, `${tag}: no overload`);
    assert.equal(r.haptic, 0, `${tag}: no haptic buzz`);
    assert.equal(r.wobbles, 0, `${tag}: no speed wobble`);
    console.log(`  Redwood full stick, ${tag}: ${(r.vmax * MPH).toFixed(2)} mph at the most`);
  }
});

test('Skyline is unchanged: the same ride at full stick passes 25 mph and nosedives, and a Skyline board steps exactly as a plain one', () => {
  const r = fullStick('skyline', 3900, 7100, { obstacles: false }); // (no rocks: a speed wobble would end it first)
  assert.ok(r.vmax * MPH > 28, `${(r.vmax * MPH).toFixed(2)} mph`);
  assert.ok(r.crashes.some((c) => c.startsWith('nosedive')), r.crashes.join(', '));
  // a board set to Skyline and one never touched by applyControls: identical, step for step
  const a = new BoardSim([], 5000);
  const b = new BoardSim([], 5000);
  applyControls(b, 'redwood');
  applyControls(b, 'skyline');
  for (let t = 0; t < 30 && !a.crashed; t += DT) {
    const input = { thr: 1, steer: autopilotSteer(a), jump: false, kick: 1 };
    a.step(DT, input);
    b.step(DT, input);
    assert.equal(b.v, a.v);
    assert.equal(b.x, a.x);
    assert.equal(b.z, a.z);
  }
});

test('the cap is smooth: no lurch as the lean eases off near 25 mph, and the board brakes itself back from over it', () => {
  // from a standstill to the top: the lean eases off slowly (no snap) and the board never decelerates hard on the way
  const sim = new BoardSim([], 100);
  applyControls(sim, 'redwood');
  sim.obstacles = false;
  let leanRate = 0;
  let hardest = 0;
  let thr = 0;
  for (let t = 0; t < 40; t += DT) {
    const v0 = sim.v;
    sim.step(DT, { thr: 1, steer: autopilotSteer(sim), jump: false, kick: 1 });
    if (t > 1 && sim.grounded) {
      leanRate = Math.max(leanRate, Math.abs(sim.thr - thr) / DT);
      if (sim.v > 21 / MPH) hardest = Math.max(hardest, (v0 - sim.v) / DT);
    }
    thr = sim.thr;
  }
  assert.ok(leanRate < 3, `the lean changed at ${leanRate.toFixed(2)} a second at the most`);
  assert.ok(hardest < 1.5, `over 21 mph it slowed at ${hardest.toFixed(2)} m/s^2 at the most`);
  assert.equal(sim.crashed, false);
  assert.ok(sim.v * MPH > 23 && sim.v < REDWOOD_MAX, `${(sim.v * MPH).toFixed(2)} mph`);
  // thrown in over the cap, even over the nosedive speed (as off a big jump): with the stick still forward it eases back under
  // 25, braking no harder than full lean back, and builds no overload (the nosedive reads the capped lean, which brakes)
  for (const [z, mph] of [[100, 28], [100, 34], [5300, 40]]) {
    const fast = new BoardSim([], z);
    applyControls(fast, 'redwood');
    fast.obstacles = false;
    fast.v = mph / MPH;
    let hardBrake = 0;
    let overload = 0;
    for (let t = 0; t < 6; t += DT) {
      const v0 = fast.v;
      fast.step(DT, { thr: 1, steer: autopilotSteer(fast), jump: false, kick: 1 });
      hardBrake = Math.max(hardBrake, (v0 - fast.v) / DT);
      overload = Math.max(overload, fast.overload);
    }
    assert.equal(fast.crashed, false, `${mph} mph: ${fast.crashCause}`);
    assert.equal(overload, 0, `${mph} mph: overload ${overload.toFixed(3)}`);
    assert.ok(fast.v < REDWOOD_MAX, `${mph} mph: ${(fast.v * MPH).toFixed(2)} mph after 6 s`);
    // (a Skyline rider leaning fully back from the same speed: the most the motor and the air give)
    const back = new BoardSim([], z);
    back.obstacles = false;
    back.v = mph / MPH;
    let fullBack = 0;
    for (let t = 0; t < 6; t += DT) {
      const v0 = back.v;
      back.step(DT, { thr: -1, steer: autopilotSteer(back), jump: false, kick: 0 });
      if (back.v > 0) fullBack = Math.max(fullBack, (v0 - back.v) / DT);
    }
    assert.ok(hardBrake <= fullBack + 0.05, `${mph} mph: braked at ${hardBrake.toFixed(2)} m/s^2 at the most (full lean back ${fullBack.toFixed(2)})`);
  }
});

test('the stick is the speed, as in Skyline: easing off slows, pulling back brakes and rides switch, under the cap it is the same lean', () => {
  const a = new BoardSim([], 100);
  const b = new BoardSim([], 100);
  applyControls(b, 'redwood');
  b.steerGain = 1; // (the lean alone: the steering is tested below)
  for (const sim of [a, b]) sim.obstacles = false;
  // well under the cap a Redwood board and a Skyline one ride the same stick identically
  for (let t = 0; t < 8; t += DT) {
    const thr = t < 4 ? 0.6 : -1;
    a.step(DT, { thr, steer: autopilotSteer(a), jump: false, kick: thr });
    b.step(DT, { thr, steer: autopilotSteer(b), jump: false, kick: thr });
  }
  assert.ok(Math.abs(a.v - b.v) < 1e-9 && Math.abs(a.z - b.z) < 1e-9, `${a.v} / ${b.v}`);
  for (let t = 0; t < 6; t += DT) b.step(DT, { thr: -1, steer: 0, jump: false, kick: -1 });
  assert.ok(b.v < -1 && b.travelSign === -1, `held back it rides switch (${b.v.toFixed(2)} m/s)`);
});

test('no rock wobble in Redwood ("No rock wobble on redwood."): an unprepared rock or root at 24 mph only knocks', () => {
  const meet = (mode, type, h) => {
    const sim = new BoardSim([], 100);
    applyControls(sim, mode);
    sim.obstacles = false;
    sim.v = 24 / MPH;
    const cs = Math.cos(sim.yaw);
    const sn = Math.sin(sim.yaw);
    const b = 0.3;
    const ob = { type, x: sim.x + cs * 0.6 * b, z: sim.z - sn * 0.6 * b, a: 0.28, b, sin: sn, cos: cs, h, variant: 0.3 };
    sim._meet(ob, true);
    return sim;
  };
  assert.ok(meet('skyline', 'rock', 0.18).swA > 0, 'Skyline: a speed wobble');
  assert.ok(meet('skyline', 'root', 0.08).swA > 0, 'Skyline: a root too');
  assert.equal(meet('redwood', 'rock', 0.18).swA, 0, 'Redwood: none from a rock');
  const root = meet('redwood', 'root', 0.08);
  assert.equal(root.swA, 0, 'Redwood: none from a root');
  assert.equal(root.wob, 0, 'and a root does not rock the board ("roots are the logs, no more")');
});

test('in Redwood the bonk is Skyline\'s: preload, the timing of the release and the stick\'s boost', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const v = STEADY_SPEED;
  for (const [offset, opts] of [[-0.03, {}], [-0.03, { hold: 0.7, push: 0 }], [0.09, { hold: 0.7, push: 0 }]]) {
    const sky = hitObstacle(rock, v, offset, opts);
    const red = hitObstacle(rock, v, offset, { ...opts, ride: 'redwood', plainSteer: true });
    for (const k of ['bonk', 'up', 'charge', 'boosted', 'air', 'vLand']) assert.equal(red[k], sky[k], `${k} at ${offset}`);
  }
  const max = hitObstacle(rock, v, -0.03, { ride: 'redwood', plainSteer: true, hold: 0.7, push: 0 });
  assert.ok(max.bonk > 0.8 && max.charge === 1 && max.boosted, 'a timed, preloaded, boosted bonk');
  assert.equal(max.sim.crashed, false);
});

test('holdThrottle (the tests\' and tools\' steady rider, the old Redwood hold) leans forward below its speed, back above, bounded', () => {
  assert.ok(Math.abs(STEADY_SPEED * MPH - 13) < 0.05);
  assert.ok(holdThrottle(0) > 0.8);
  assert.ok(Math.abs(holdThrottle(STEADY_SPEED)) < 1e-9);
  assert.ok(holdThrottle(STEADY_SPEED + 2) < 0);
  assert.ok(holdThrottle(-5) <= 0.9 && holdThrottle(20) >= -1);
});

const BEND_MARGIN = 0.9;
// ---- steering: Redwood turns less per deflection (the owner: "Also maybe redwood should not only top out the speed
// but also make the turning less sensative so people don't go flying into the first tree.")
test('Redwood steers REDWOOD_STEER of Skyline near the centre, all of it at full lock; Skyline is untouched', () => {
  assert.ok(REDWOOD_STEER > 0.5 && REDWOOD_STEER < 1, `${REDWOOD_STEER}`);
  const yawAt = (mode, stick, v = 8) => {
    const sim = new BoardSim([], 100);
    applyControls(sim, mode);
    sim.obstacles = false;
    sim.v = v;
    let rate = 0;
    for (let t = 0; t < 1.5; t += DT) {
      sim.step(DT, { thr: 0.3, steer: stick, jump: false, kick: 0 });
      sim.v = v; // (the same speed in both: only the steering differs)
      rate = sim.yawRate;
    }
    return { rate, steer: sim.steer };
  };
  for (const stick of [1, 0.5, 0.25, -0.7]) {
    const sky = yawAt('skyline', stick);
    const red = yawAt('redwood', stick);
    assert.ok(Math.abs(sky.rate) > 0.1, `Skyline turns (${sky.rate})`);
    const want = steerShape(stick, REDWOOD_STEER) / stick; // 0.65 near the centre, 1 at full lock
    assert.ok(Math.abs(red.steer / sky.steer - want) < 0.001, `stick ${stick}: Redwood steer ${red.steer.toFixed(3)} / Skyline ${sky.steer.toFixed(3)} (want x${want.toFixed(3)})`);
    if (Math.abs(stick) < 0.3) assert.ok(red.steer / sky.steer < 0.7, 'a small deflection turns about two thirds');
    if (Math.abs(stick) === 1) assert.ok(Math.abs(red.rate - sky.rate) < 1e-9, 'full lock is the same tightest turn');
    else assert.ok(Math.abs(red.rate) < Math.abs(sky.rate), `stick ${stick}: Redwood yaws less (${red.rate.toFixed(3)} vs ${sky.rate.toFixed(3)})`);
  }
  assert.deepEqual(yawAt('skyline', 0.6), yawAt(null, 0.6), 'Skyline is a plain board');
  assert.equal(steerShape(0.37, 1), 0.37);
  assert.equal(steerShape(1, REDWOOD_STEER), 1);
  const sim = new BoardSim([], 100);
  assert.equal(sim.steerGain, 1);
  applyControls(sim, 'redwood');
  assert.equal(sim.steerGain, REDWOOD_STEER);
  sim.reset(200);
  assert.equal(sim.steerGain, REDWOOD_STEER, 'a reset keeps the mode');
  applyControls(sim, 'skyline');
  assert.equal(sim.steerGain, 1);
});

test('Redwood at 25 mph still makes the trail: a rider using full stick, a bend that Skyline makes at 25 mph or its safe speed', () => {
  // (a human asks for more stick when the board turns less: the autopilot inverts the board response, helpers.mjs)
  const run = (mode, b, mph) => {
    const sim = new BoardSim([], trailAhead(b.s0, -120));
    applyControls(sim, mode);
    sim.obstacles = false;
    let off = 0;
    const zEnd = trailAhead(b.s1, 30);
    for (let t = 0; sim.z < zEnd && t < 60 && !sim.crashed; t += DT) {
      sim.v = mph / MPH;
      const st = autopilotSteer(sim); // (already the stick that gives the turn wanted)
      sim.step(DT, { thr: 0, steer: st, jump: false, kick: 0 });
      sim.v = mph / MPH;
      off = Math.max(off, offLine(sim.x, sim.z));
    }
    return off;
  };
  const bends = trailBends(0, 8000);
  assert.ok(bends.length >= 5);
  let worst = 0;
  for (const b of bends) {
    const mph = Math.min(25, trailSpeed(b.apex ?? b.s0) * MPH * BEND_MARGIN);
    const sky = run('skyline', b, mph);
    const red = run('redwood', b, mph);
    worst = Math.max(worst, red - sky);
    assert.ok(red - sky < 1.5, `bend s ${b.s0.toFixed(0)} r ${b.radius.toFixed(1)} at ${mph.toFixed(1)} mph: Redwood ${red.toFixed(2)} m off, Skyline ${sky.toFixed(2)}`);
  }
  console.log(`  Redwood bends z 0..8000 (${bends.length}), worst +${worst.toFixed(2)} m off the line over Skyline`);
});
