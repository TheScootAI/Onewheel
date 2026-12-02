// Crowded trees thinned (util.js crowded; forest.js CROWD, docs/features/graphics-pass.md "Third pass"):
// one round against the candidates only, so a cell's trees do not depend on which cell is built first,
// a kept tree is exactly where it was, and a larger spacing crowds out a superset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crowded, hash2i, makeRng } from '../src/util.js';

/** A field of candidates in 3 x 3 cells of 32 m, as forest.js lays them (a jittered grid, two layers). */
function field(seed) {
  const cells = [];
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const rng = makeRng(hash2i(i, j, seed));
      const list = [];
      for (let k = 0; k < 40; k++) {
        const x = i * 32 + rng() * 32;
        const z = j * 32 + rng() * 32;
        const layer = k % 3 === 0 ? 1 : 0;
        list.push({ x, z, r: layer ? 1 + rng() * 2 : 4 + rng() * 8, layer, prio: hash2i(Math.floor(x * 16), Math.floor(z * 16), 6151) / 4294967296 });
      }
      cells.push(list);
    }
  }
  return cells;
}

test('a lone tree is never crowded out, a close pair loses exactly one', () => {
  const a = { x: 0, z: 0, r: 6, layer: 0, prio: 0.7 };
  const b = { x: 2, z: 0, r: 6, layer: 0, prio: 0.3 };
  assert.equal(crowded(a, [[a]], 0.55), false);
  assert.equal(crowded(a, [[a, b]], 0.55), false); // the higher priority stays
  assert.equal(crowded(b, [[a, b]], 0.55), true);
  const far = { ...b, x: 4 }; // 0.55 x 6 = 3.3 m apart is not crowded
  assert.equal(crowded(far, [[a, far]], 0.55), false);
  // equal priorities: one of the two, never both or neither
  const c = { ...b, prio: 0.7 };
  assert.equal(crowded(a, [[a, c]], 0.55) !== crowded(c, [[a, c]], 0.55), true);
});

test('the layers (canopy, understory) do not crowd each other', () => {
  const tree = { x: 0, z: 0, r: 6, layer: 0, prio: 0.9 };
  const bush = { x: 1, z: 0, r: 2, layer: 1, prio: 0.1 };
  assert.equal(crowded(bush, [[tree, bush]], 0.55), false);
});

test('the answer depends on the candidates alone: list order and grouping do not matter', () => {
  const cells = field(77);
  const centre = cells[4];
  const lists = cells;
  const keep = centre.map((t) => crowded(t, lists, 0.55));
  const shuffled = [...cells].reverse().map((l) => [...l].reverse());
  assert.deepEqual(centre.map((t) => crowded(t, shuffled, 0.55)), keep);
  assert.deepEqual(centre.map((t) => crowded(t, [cells.flat()], 0.55)), keep);
  // and some go, but not most
  const gone = keep.filter(Boolean).length / keep.length;
  assert.ok(gone > 0.1 && gone < 0.6, `share crowded out ${gone}`);
});

test('a larger spacing crowds out a superset (the kept trees of a looser rule include a stricter one\'s)', () => {
  const cells = field(91);
  for (const t of cells[4]) {
    if (crowded(t, cells, 0.4)) assert.equal(crowded(t, cells, 0.55), true);
    if (crowded(t, cells, 0.55)) assert.equal(crowded(t, cells, 0.8), true);
  }
});
