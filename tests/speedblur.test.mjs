// The speed edge blur's strength: where it starts, how it grows, how it eases (the shader is
// in post.js and cannot be tested here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { speedBlurTarget, BlurFollower, BLUR_ONSET, BLUR_FULL } from '../src/speedblur.js';

const MPH = 0.44704;

test('nothing below 16 mph, a light touch at 20, full at 30', () => {
  assert.equal(speedBlurTarget(0), 0);
  assert.equal(speedBlurTarget(15 * MPH), 0, 'Redwood at 15 mph is clean');
  assert.equal(speedBlurTarget(BLUR_ONSET), 0);
  assert.ok(Math.abs(speedBlurTarget(20 * MPH) - 0.25) < 0.01, `20 mph: ${speedBlurTarget(20 * MPH)}`);
  assert.equal(speedBlurTarget(BLUR_FULL), 1);
  assert.equal(speedBlurTarget(40 * MPH), 1);
});

test('rises smoothly with speed and ignores the way of travel', () => {
  let last = 0;
  for (let v = 0; v < 16; v += 0.05) {
    const b = speedBlurTarget(v);
    assert.ok(b >= last - 1e-12 && b <= 1 && b - last < 0.03, `step at ${v}`);
    assert.equal(speedBlurTarget(-v), b, 'riding switch is just riding');
    last = b;
  }
});

test('the follower eases to its target in about a second and snaps to exactly 0', () => {
  const f = new BlurFollower();
  for (let t = 0; t < 1.5; t += 1 / 60) f.update(1, 1 / 60);
  assert.ok(f.value > 0.95 && f.value < 1, `${f.value}`);
  const one = new BlurFollower();
  one.update(1, 1 / 60);
  assert.ok(one.value < 0.07, 'no pop in a single frame');
  for (let t = 0; t < 4; t += 1 / 60) f.update(0, 1 / 60);
  assert.equal(f.value, 0);
});
