// src/fpsmeter.js: the FPS readout from raw requestAnimationFrame timestamps (the owner: "The fos always says 30 when i turn
// it on in the game.  And it is not true").
import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsMeter } from '../src/fpsmeter.js';

function feed(m, t0, gaps) {
  let t = t0;
  m.frame(t);
  for (const g of gaps) m.frame((t += g));
  return t;
}
const rep = (g, n) => Array(n).fill(g);

test('60 Hz reads 60, no cap note; the worst frame is shown', () => {
  const m = new FpsMeter();
  feed(m, 5000, rep(16.667, 40));
  assert.match(m.text, /^60 fps \(worst 17 ms\)$/);
  const w = new FpsMeter();
  feed(w, 5000, [...rep(16.667, 20), 31, ...rep(16.667, 20)]);
  assert.match(w.text, /^58 fps \(worst 31 ms\)$/);
});

test('a steady 30 Hz says so; an uneven 30 average does not', () => {
  const m = new FpsMeter();
  feed(m, 0, rep(33.33, 30));
  assert.match(m.text, /^30 fps \(worst 33 ms\) 30 Hz pace$/);
  const n = new FpsMeter();
  feed(n, 0, [...rep(16.67, 15), 50, ...rep(16.67, 10), 50, ...rep(16.67, 5)]);
  assert.doesNotMatch(n.text, /pace/);
});

test('real frame rates between: 45 and 20', () => {
  for (const [ms, want] of [[22.2, 45], [50, 20]]) {
    const m = new FpsMeter();
    feed(m, 100, rep(ms, 40));
    assert.equal(+m.text.split(' ')[0], want);
  }
});

test('a hidden-tab gap restarts the window; callbacks vs drawn frames are reported when they differ', () => {
  const m = new FpsMeter();
  let t = feed(m, 0, rep(16.67, 10));
  t += 20000; // tab in the background
  m.frame(t);
  assert.equal(m.text, '', 'no window finished yet');
  for (let i = 0; i < 40; i++) m.frame((t += 16.67));
  assert.match(m.text, /^60 fps \(worst 17 ms\)$/);
  const d = new FpsMeter();
  let u = 0;
  d.frame(u);
  for (let i = 0; i < 40; i++) d.frame((u += 16.67), i % 2 === 0);
  assert.match(d.text, /\d+ cb\/\d+ drawn$/);
});

test('timestamps going backwards or missing do nothing harmful', () => {
  const m = new FpsMeter();
  m.frame(1000); m.frame(900); m.frame(undefined); m.frame(NaN);
  assert.equal(m.text, '');
});
