import test from 'node:test';
import assert from 'node:assert/strict';
import { trailAhead, trailLength, trailPlaces, trailX, trailHeading, nearestTrail, groundHeight, treeDensity, biome, TRAIL_HALF_WIDTH } from '../src/world/land.js';
import { CellCache, deepestOverlap } from '../src/util.js';

test('nearestTrail finds the centreline and signs the offset', () => {
  for (const s of [0, 137, 950, 4321]) {
    const on = nearestTrail(trailX(s), s, {});
    assert.ok(Math.abs(on.d) < 1e-3 && Math.abs(on.s - s) < 1e-2);
    // 2 m to the +x side, perpendicular to the trail
    const h = trailHeading(s);
    const off = nearestTrail(trailX(s) + Math.cos(h) * 2, s - Math.sin(h) * 2, {});
    assert.ok(Math.abs(off.d - 2) < 0.05, `d = ${off.d.toFixed(3)}`);
  }
});

test('the ground is continuous across the trail bench and the tread is level side to side', () => {
  for (const s of [50, 800, 2500]) {
    const h = trailHeading(s);
    let prev = null;
    for (let d = -12; d <= 12; d += 0.25) {
      const y = groundHeight(trailX(s) + Math.cos(h) * d, s - Math.sin(h) * d);
      if (prev !== null) assert.ok(Math.abs(y - prev) < 0.45, `step of ${(y - prev).toFixed(2)} m at d=${d}`);
      prev = y;
    }
    const centre = groundHeight(trailX(s), s);
    const edge = groundHeight(trailX(s) + Math.cos(h) * TRAIL_HALF_WIDTH * 0.8, s - Math.sin(h) * TRAIL_HALF_WIDTH * 0.8);
    assert.ok(Math.abs(centre - edge) < 0.08);
  }
});

test('the trail is graded like a built path', () => {
  // grade is rise per metre of TRAIL (on a switchback a metre of s is up to 3.5 of trail);
  // a mountain is built at its own design grade (tests/mountain.test.mjs), the rest rolls gently
  const mountains = trailPlaces(0, 5000).filter((p) => p.type === 'mountain');
  assert.ok(mountains.length > 0, 'the 5 km measured includes a mountain');
  const sum = { plain: 0, mountain: 0 };
  const n = { plain: 0, mountain: 0 };
  for (let s = 0; s < 5000; ) {
    const s2 = trailAhead(s, 2);
    const kind = mountains.some((m) => Math.abs(s - m.s0) < m.half) ? 'mountain' : 'plain';
    sum[kind] += Math.abs(groundHeight(trailX(s2), s2) - groundHeight(trailX(s), s)) / trailLength(s, s2);
    n[kind]++;
    s = s2;
  }
  const mean = (k) => sum[k] / n[k];
  assert.ok(mean('plain') < 0.08, `mean grade ${(mean('plain') * 100).toFixed(1)}%`);
  assert.ok(mean('mountain') > 0.06 && mean('mountain') < 0.14, `mean grade on a mountain ${(mean('mountain') * 100).toFixed(1)}%`);
});

test('vegetation fields stay in range', () => {
  for (let i = 0; i < 500; i++) {
    const x = Math.sin(i * 12.9) * 3000;
    const z = Math.cos(i * 7.3) * 3000 + 3000;
    const d = treeDensity(x, z);
    assert.ok(d >= 0 && d <= 1);
    assert.ok(Number.isFinite(biome(x, z)));
  }
});

test('CellCache generates once, and eviction spares cells in use', () => {
  let made = 0;
  const cache = new CellCache((cx, cz) => ({ id: `${cx},${cz}`, n: ++made }), 10, 4);
  assert.equal(cache.get(3, -7), cache.get(3, -7));
  assert.equal(cache.peek(99, 99), undefined);
  // each tick uses cells 0..5; filler cells from older ticks are what gets evicted
  for (let i = 0; i < 40; i++) {
    cache.tick++;
    for (let k = 0; k < 6; k++) cache.get(k, 0);
    cache.get(100 + i, 5);
  }
  assert.ok(cache.map.size <= 12, `size ${cache.map.size}`);
  const before = made;
  for (let k = 0; k < 6; k++) cache.get(k, 0);
  assert.equal(made, before, 'cells in use were kept, not regenerated');
});

test('deepestOverlap returns the deepest hit with an outward normal', () => {
  const solids = new Float32Array([0, 0, 1, 1.5, 0, 1]); // two unit circles
  const out = {};
  assert.equal(deepestOverlap(solids, 5, 5, 0.2, out, null), null);
  const hit = deepestOverlap(solids, 1.4, 0, 0.2, out, null);
  assert.equal(hit, out);
  assert.ok(hit.depth > 1 && hit.nx < 0, 'pushed out of the nearer (second) circle toward -x');
});
