// Board sensitivity (the Workshop; the owner: "I ask because the controller is being weird and i think it is because of that.
// We could add a board sensitivity setting in the workshop that would really be the right stick sensitivity."): controls.js
// steerStick / STEER_STEPS, and the frame-rate check behind the question (the board's steering must not depend on frames per second).
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEER_STEPS, DEFAULT_STEER, steerStick, normaliseSteer } from '../src/controls.js';
import { BoardSim } from '../src/rider/physics.js';

const sweep = Array.from({ length: 201 }, (_, i) => -1 + i / 100);

test('Normal is the old fixed curve, bit for bit, over a sweep of the stick', () => {
  assert.equal(DEFAULT_STEER, 'normal');
  for (const x of sweep) {
    const old = Math.sign(x) * Math.pow(Math.abs(x), 1.6); // input.js before the Workshop setting
    assert.ok(Object.is(steerStick(x, 'normal'), old) || (x === 0 && steerStick(x, 'normal') === 0), `x ${x}`);
    assert.equal(steerStick(x), steerStick(x, 'normal'), 'no step given: Normal');
  }
  assert.equal(normaliseSteer('nonsense'), 'normal');
  assert.equal(normaliseSteer(null), 'normal');
});

test('every step: clamped, odd, monotonic in the stick, reaches full lock; the steps are ordered and distinct', () => {
  for (const st of STEER_STEPS) {
    let prev = -Infinity;
    for (const x of sweep) {
      const y = steerStick(x, st.id);
      assert.ok(y >= -1 && y <= 1, `${st.id} ${x} -> ${y}`);
      assert.ok(y >= prev, `${st.id} monotonic at ${x}`);
      assert.ok(steerStick(-x, st.id) === -y, `${st.id} odd at ${x}`);
      prev = y;
    }
    assert.equal(steerStick(1, st.id), Math.min(1, st.gain), `${st.id} full lock`);
    assert.equal(steerStick(0, st.id), 0);
  }
  for (const x of [0.2, 0.4, 0.5, 0.7]) {
    // (Sharp is at full lock from 0.77 of the throw, Quick from 0.90)
    const ys = STEER_STEPS.map((st) => steerStick(x, st.id));
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i] > ys[i - 1], `x ${x}: ${ys.map((v) => v.toFixed(3))}`);
  }
});

// Frame rate: main.js tick() polls the input once per frame and runs sim.step(1/120) until the frame's time is used, so
// the same stick held over the same wall time is the same input at 30 and 60 fps (the board's own smoothing is damp(): exact in dt).
function turn(fps, steerAt, seconds = 1) {
  const sim = new BoardSim([], 100);
  const STEP = 1 / 120;
  let acc = 0;
  let t = 0;
  const inp = { thr: 0.5, steer: 0, jump: false };
  for (let i = 0; i < 90; i++) for (let k = 0; k < 120 / 60; k++) sim.step(STEP, { thr: 0.5, steer: 0, jump: false }); // get rolling
  const dt = 1 / fps;
  while (t < seconds - 1e-9) {
    inp.steer = t >= steerAt - 1e-9 ? 0.6 : 0; // polled once per frame
    acc += dt;
    while (acc >= STEP - 1e-12) {
      sim.step(STEP, inp);
      acc -= STEP;
    }
    t += dt;
  }
  return sim;
}

test('frame rate: a held steer turns the board the same at 30 and 60 fps (input only lands on a frame)', () => {
  const a = turn(60, 0.21);
  const b = turn(30, 0.21); // the stick moves at 0.21 s: the 60 fps frame at 0.2167 s sees it, the 30 fps frame only at 0.2333 s
  const yaw = (s) => s.yaw;
  const d = Math.abs(yaw(a) - yaw(b));
  console.log(`# yaw after 1 s: 60 fps ${yaw(a).toFixed(4)}, 30 fps ${yaw(b).toFixed(4)}, difference ${d.toFixed(4)} rad`);
  assert.ok(Math.abs(yaw(a)) > 0.1, 'it turned');
  assert.ok(d < 0.03, `30 vs 60 fps heading differs by ${d.toFixed(4)} rad`);
  const e = turn(60, 1 / 6), f = turn(30, 1 / 6); // a step on a frame edge of both: only the sub-step grid differs
  assert.ok(Math.abs(e.yaw - f.yaw) < 1e-6, `${e.yaw} ${f.yaw}`);
});
