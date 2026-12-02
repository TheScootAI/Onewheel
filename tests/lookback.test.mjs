// Look behind (camera.js): the owner, "i want to press a button to have a look behind me camera. r1 on
// the controller."; "R2 should be jump. R1 should be lookback. I am using a PS5 controller".
// The pure math: the ramp, its easing, and where the arm ends and looks, both ways of travel.

import test from 'node:test';
import assert from 'node:assert/strict';
import { stepLook, easeLook, lookBackPose, armClear, LOOK_CLEAR, LOOK_SHORT, LOOK_IN, LOOK_OUT, LOOK_CRASH_OUT, LOOK_BEHIND, LOOK_RISE } from '../src/camera.js';

const dt = 1 / 60;
const run = (b, held, secs, out) => {
  for (let t = 0; t < secs - 1e-9; t += dt) b = stepLook(b, held, dt, out);
  return b;
};

test('the swing takes LOOK_IN to go round and LOOK_OUT to come back; a crash returns slowly', () => {
  assert.equal(LOOK_IN, 0.25);
  assert.equal(LOOK_OUT, 0.25);
  assert.ok(run(0, true, LOOK_IN - 2 * dt) < 1, 'not round before LOOK_IN');
  assert.equal(run(0, true, LOOK_IN + dt), 1);
  assert.equal(run(1, false, LOOK_OUT + dt), 0);
  assert.ok(run(1, false, 0.5, LOOK_CRASH_OUT) > 0.6, 'a wipe-out does not whip the view round');
  assert.ok(LOOK_CRASH_OUT >= 1);
});

test('the easing never overshoots and starts and ends at rest', () => {
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const e = easeLook(i / 100);
    assert.ok(e >= prev - 1e-12 && e >= 0 && e <= 1, 'monotonic, inside 0..1');
    prev = e;
  }
  assert.equal(easeLook(0), 0);
  assert.equal(easeLook(1), 1);
  assert.ok(easeLook(0.01) < 0.001 && 1 - easeLook(0.99) < 0.001, 'zero speed at both ends');
});

test('looking back puts the camera ahead of the rider, looking at a point behind, both ways of travel', () => {
  const dist = 4;
  const lead = 1.5;
  // travelYaw 0 is +z (heading = (sin yaw, 0, cos yaw)); riding switch the chase yaw is the nose + PI,
  // which camera.js already folds into travelYaw / armYaw, so test both headings and a few others
  for (const travelYaw of [0, Math.PI, 1.1, -2.3]) {
    const hx = Math.sin(travelYaw);
    const hz = Math.cos(travelYaw);
    const along = (x, z) => x * hx + z * hz; // metres along the way of travel from the rider at (0, 0)
    const ahead = lookBackPose(0, 0, travelYaw, travelYaw, 0, dist, lead);
    assert.ok(Math.abs(along(ahead.px, ahead.pz) + dist) < 1e-9, 'e 0: behind the rider, as always');
    assert.ok(Math.abs(along(ahead.tx, ahead.tz) - lead) < 1e-9, 'e 0: looking a little ahead');
    assert.equal(ahead.rise, 0);
    const back = lookBackPose(0, 0, travelYaw, travelYaw, 1, dist, lead);
    assert.ok(Math.abs(along(back.px, back.pz) - dist) < 1e-9, 'e 1: in front of the rider');
    assert.ok(Math.abs(along(back.tx, back.tz) + lead + LOOK_BEHIND) < 1e-9, 'e 1: looking at a point behind the rider');
    assert.equal(back.rise, LOOK_RISE);
    // halfway it is off to the side, the full arm out (it swings round, never through the rider)
    const mid = lookBackPose(0, 0, travelYaw, travelYaw, 0.5, dist, lead);
    assert.ok(Math.abs(along(mid.px, mid.pz)) < 1e-9);
    assert.ok(Math.abs(Math.hypot(mid.px, mid.pz) - dist) < 1e-9);
  }
});

test('the swung arm stops short of a friend on its line, and ignores one off it or past its end', () => {
  // arm pointing out along +z from the rider at (0, 0): sn, cs are of a yaw of PI (the arm is -(sn, cs))
  const sn = Math.sin(Math.PI);
  const cs = Math.cos(Math.PI);
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, []) - 4) < 1e-9);
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0.3, z: 3.5 }]) - (3.5 - LOOK_SHORT)) < 1e-9, 'a friend 3.5 m out on the line');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 2, z: 3.5 }]) - 4) < 1e-9, 'one 2 m to the side does not count');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0, z: 9 }]) - 4) < 1e-9, 'one well past the end does not count');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0, z: -3 }]) - 4) < 1e-9, 'one behind the rider does not count');
  assert.ok(LOOK_CLEAR > 0.5);
});

test('the riding-switch rider looks back opposite his way of travel, not opposite his nose', () => {
  // nose yaw 0.4, riding switch: travel is 0.4 + PI; behind is the nose's side
  const nose = 0.4;
  const travelYaw = nose + Math.PI;
  const back = lookBackPose(0, 0, travelYaw, travelYaw, 1, 4, 1);
  const noseAlong = (x, z) => x * Math.sin(nose) + z * Math.cos(nose);
  assert.ok(noseAlong(back.px, back.pz) < -3.9, 'the camera is on the tail side, the way he is going');
  assert.ok(noseAlong(back.tx, back.tz) > 2, 'looking toward where he came from (the nose side)');
});
