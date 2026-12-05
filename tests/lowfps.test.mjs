// The low frame rate warning: fires once, only when the ladder is spent and the frames stay slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LowFps, lowerDetail, lowFpsText, LOWFPS_WINDOW } from '../src/adapt.js';

const run = (w, fps, seconds, atLast = true, held = false) => {
  let fired = 0;
  for (let t = 0; t < seconds; t += 1 / fps) if (w.update(1 / fps, atLast, held)) fired++;
  return fired;
};

test('fires after sustained slow frames on the last rung', () => {
  const w = new LowFps('high');
  assert.equal(run(w, 20, LOWFPS_WINDOW - 1), 0, 'not before the window is full');
  assert.equal(run(w, 20, 2), 1);
});
test('does not fire while the ladder has rungs left', () => {
  assert.equal(run(new LowFps('high'), 15, 60, false), 0);
});
test('a single hitch, or a lone slow second, is not enough', () => {
  const w = new LowFps('high');
  let fired = 0;
  for (let i = 0; i < 60 * 30; i++) if (w.update(i === 600 ? 0.6 : 1 / 60, true)) fired++;
  assert.equal(fired, 0);
  assert.equal(run(new LowFps('high'), 60, 30), 0, 'a healthy 60 fps never fires');
  assert.equal(run(new LowFps('high'), 40, 30), 0, '40 fps is fine');
});
test('a steady 30 fps cap (Low Power Mode) is caught', () => {
  assert.equal(run(new LowFps('high'), 30, 10), 1);
});
test('a stalled tab (huge frames) is ignored', () => {
  const w = new LowFps('high');
  for (let i = 0; i < 100; i++) assert.equal(w.update(5, true), false);
});
test('does not fire while held (loading, a fade, a resize), and a hold restarts the window', () => {
  const w = new LowFps('high');
  assert.equal(run(w, 20, 30, true, true), 0);
  run(w, 20, LOWFPS_WINDOW - 1);
  w.update(1 / 20, true, true);
  assert.equal(run(w, 20, LOWFPS_WINDOW - 1), 0);
});
test('leaving the last rung restarts the window', () => {
  const w = new LowFps('high');
  run(w, 20, LOWFPS_WINDOW - 1);
  w.update(1 / 20, false);
  assert.equal(run(w, 20, LOWFPS_WINDOW - 1), 0);
});
test('fires once per session, and again after a quality change', () => {
  const w = new LowFps('high');
  assert.equal(run(w, 20, 40), 1, 'once, however long it stays slow');
  assert.equal(new LowFps('high', 'high').armed, false, 'already shown for High this session');
  assert.equal(run(new LowFps('high', 'high'), 20, 40), 0);
  assert.equal(run(new LowFps('medium', 'high'), 20, 40), 1, 'a different preset is a quality change');
});
test('Low has nothing lower to offer, and Ultra Lite is gone', () => {
  assert.equal(run(new LowFps('low'), 10, 60), 0);
  assert.equal(lowerDetail('low'), null);
  assert.equal(lowerDetail('ultra'), 'High');
  assert.equal(lowerDetail('high'), 'Medium');
  assert.ok(!/lite/i.test(['ultra', 'high', 'medium', 'low'].map(lowFpsText).join()));
  assert.match(lowFpsText('high'), /Low frame rate.*Medium.*Low Power Mode/);
});
