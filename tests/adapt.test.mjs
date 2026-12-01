// Load shedding: what the game gives up, and in what order, when the GPU cannot hold the
// preset. The owner's phone showed "high 524x175": resolution must be the last thing to go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Adaptive, makeLadder } from '../src/adapt.js';
import { pickQuality, renderRatio } from '../src/quality.js';

const HIGH = { rays: 28, bloom: true, msaa: 4 };
const LOW = { rays: 0, bloom: false, msaa: 0 };
const run = (a, fps, seconds) => {
  let changes = 0;
  for (let t = 0; t < seconds; t += 1 / fps) if (a.update(1 / fps)) changes++;
  return changes;
};

test('effects are given up before sharpness', () => {
  // (changed deliberately with the speed edge blur: it is the FIRST rung, before any resolution is lost)
  const rungs = makeLadder(HIGH);
  assert.deepEqual(rungs.map((r) => r.shed), [0, 1, 1, 1, 2, 3, 4, 4, 4], 'edge blur, then shafts, then bloom, then anti-aliasing');
  assert.deepEqual(rungs.map((r) => r.scale), [1, 1, 0.92, 0.85, 0.85, 0.85, 0.85, 0.77, 0.7]);
  assert.equal(rungs[1].scale, 1, 'the blur goes before any resolution does');
  assert.ok(Math.min(...rungs.map((r) => r.scale)) >= 0.7, 'never the 60% picture that looked so blocky');
  // a preset with no post effects only has the blur and resolution to give
  assert.deepEqual(makeLadder(LOW).map((r) => [r.scale, r.shed]), [[1, 0], [1, 1], [0.92, 1], [0.85, 1], [0.77, 1], [0.7, 1]]);
});

test('a slow GPU walks down the ladder and stops at the floor', () => {
  const a = new Adaptive(makeLadder(HIGH));
  const seen = [];
  let t = 0;
  for (; t < 60; t += 1 / 30) if (a.update(1 / 30)) seen.push([a.rung, +t.toFixed(1)]);
  assert.deepEqual(seen.map((s) => s[0]), [1, 2, 3, 4, 5, 6, 7, 8], 'one rung at a time, to the last and no further');
  assert.ok(seen[0][1] >= 1.4 && seen[0][1] <= 1.7, `first step after ${seen[0][1]} s of slow frames`);
  assert.ok(seen[7][1] < 18, `settled after ${seen[7][1]} s`);
});

test('a GPU with room climbs back, a rung at a time', () => {
  const a = new Adaptive(makeLadder(HIGH), 5);
  assert.equal(run(a, 60, 4), 0, 'not before it has been fast for a while');
  run(a, 60, 8);
  assert.ok(a.rung < 5, `rung ${a.rung}`);
  run(a, 60, 120);
  assert.equal(a.rung, 0, 'all the way to the full preset');
});

test('a step up that does not hold makes it wait longer before trying again', () => {
  const a = new Adaptive(makeLadder(HIGH), 3);
  // fast on rung 3 and below, slow on rung 2 and above: it should settle on 3, probing less and less often
  let probes = 0;
  let last = a.rung;
  for (let t = 0; t < 300; t += 1 / 60) {
    const fps = a.rung >= 3 ? 60 : 30;
    // feed frames at the rate this rung can manage
    for (let k = 0; k < 60 / fps; k++) a.update(1 / fps);
    if (a.rung < last) probes++;
    last = a.rung;
  }
  assert.equal(a.rung, 3);
  assert.ok(probes >= 3 && probes <= 9, `${probes} probes in five minutes`);
});

test('stutter while loading is not held against the preset', () => {
  const a = new Adaptive(makeLadder(HIGH));
  a.hold(4);
  assert.equal(run(a, 10, 3.5), 0);
  assert.equal(a.rung, 0);
  // a single long hitch during a smooth ride changes nothing either
  run(a, 60, 5);
  a.update(0.1);
  run(a, 60, 2);
  assert.equal(a.rung, 0);
});

test('pickQuality: an unknown name falls back to High, including names every object has (?q=constructor)', () => {
  for (const q of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'nonsense']) {
    const p = pickQuality(new URLSearchParams({ q }));
    assert.equal(p.name, 'high', q);
    assert.equal(p.shadowSize, 2048, q);
  }
  assert.equal(pickQuality(new URLSearchParams({ q: 'low' })).name, 'low');
});

test('Ultra on a touch screen: a pixel budget and a smaller shadow map; a laptop keeps the whole recipe', () => {
  // (the owner: "Performance is fine on High, still unplayable on my iPad at Ultra"; Ultra is fine on their MacBook)
  const p = (q, touch) => pickQuality(new URLSearchParams({ q }), { touch });
  const laptop = p('ultra', false);
  const ipad = p('ultra', true);
  const high = p('high', true);
  assert.equal(laptop.shadowSize, 4096);
  assert.equal(renderRatio(laptop, 1440, 900, 2, false), 2, 'a MacBook draws Ultra at ratio 2, as before');
  assert.equal(ipad.shadowSize, 3072);
  assert.deepEqual([laptop.coverRange, ipad.coverRange, ipad.coverDensity], [80, 64, 1.3], "the ground cover reaches High's range on a tablet, as dense near");
  assert.equal(high.shadowSize, 2048, 'High is unchanged on a touch screen');
  assert.equal(renderRatio(high, 1180, 820, 2, true), 1.5);
  const r = renderRatio(ipad, 1180, 820, 2, true);
  assert.ok(r >= 1.5 && r < 1.55, `iPad 1180 x 820 at ratio 2: Ultra draws at ${r}`);
  assert.ok(1180 * 820 * r * r <= 2.2e6 + 1, "about High's pixels on that iPad");
  assert.equal(renderRatio(ipad, 1366, 1024, 2, true), 1.5, "a larger iPad: never under High's ratio");
  assert.equal(renderRatio(ipad, 844, 390, 3, true), 2, 'a phone held sideways is under the budget: ratio 2');
  assert.equal(renderRatio(ipad, 844, 390, 1, true), 1, "never above the screen's own");
  assert.equal(pickQuality(new URLSearchParams({ q: 'ultra', touch: '1' })).shadowSize, 3072, '?touch=1 forces it');
  assert.equal(pickQuality(new URLSearchParams({ q: 'ultra', touch: '0' }), { touch: true }).shadowSize, 4096, '?touch=0 too');
});
