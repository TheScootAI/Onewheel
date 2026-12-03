// The storybook style (docs/features/style-storybook.md) draws other objects in the same places, with the
// same colliders. That holds because placement reads frozen numbers (src/storybook/metrics.js) instead
// of measuring the new art. This pins those numbers to what they were frozen from: the forest's
// species list (world/trees.js TREE_DEFS, read as text: the module needs a browser) and the scanned
// props' sizes (public/assets/props/props.json). The check that every tree, rock, log and stump is
// where the default game has it is a browser one (the parity hash in the feature doc).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TREE_METRICS, PROP_SIZES } from '../src/storybook/metrics.js';
import { STORYBOOK, WATERCOLOR, TIME_PRESETS, styled } from '../src/timeofday.js';
import { KIT } from '../src/styles.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('a frozen record for every species the forest grows, in its order, at its height', () => {
  const src = readFileSync(join(ROOT, 'src/world/trees.js'), 'utf8');
  const defs = [...src.matchAll(/\{ name: '(\w+)', preset: '[^']+', seed: \d+, height: ([\d.]+), kind: '(\w+)'/g)].map((m) => ({ name: m[1], height: +m[2], kind: m[3] }));
  assert.ok(defs.length >= 15, 'TREE_DEFS was read');
  assert.deepEqual(Object.keys(TREE_METRICS), defs.map((d) => d.name));
  for (const d of defs) {
    const M = TREE_METRICS[d.name];
    assert.equal(M.height, d.height, d.name);
    assert.equal(M.kind, d.kind, d.name);
  }
});

test('the frozen numbers are ones placement can use', () => {
  for (const [name, M] of Object.entries(TREE_METRICS)) {
    assert.ok(M.crownRadius > 0.5 && M.crownRadius < 15, name);
    assert.ok(M.trunkRadius > 0 && M.trunkRadius < 1, name);
    assert.ok(M.trunkRadius < M.crownRadius, name);
    // lowReach[k]: how far out the leaves below k / 2 m reach: one entry per half metre and two over, never falling, ending at the crown's radius
    assert.equal(M.lowReach.length, Math.ceil(M.height * 2) + 2, name);
    for (let k = 1; k < M.lowReach.length; k++) assert.ok(M.lowReach[k] >= M.lowReach[k - 1], `${name} lowReach[${k}]`);
    assert.ok(Math.abs(M.lowReach[M.lowReach.length - 1] - M.crownRadius) < 1e-3, name);
    assert.equal(M.prof.length, 12, name);
    assert.ok(M.leafY[1] <= M.height + 1e-6 && M.leafY[0] < M.leafY[1], name);
  }
  // a bush has no trunk to run into; a tree's is a real collider
  for (const n of ['bushA', 'bushB', 'bushC', 'brush']) assert.equal(TREE_METRICS[n].kind, 'bush');
});

test("the props' boxes are the scans' (the placement fits rocks, slabs, logs and stakes by them)", () => {
  const props = JSON.parse(readFileSync(join(ROOT, 'public/assets/props/props.json'), 'utf8'));
  const drawn = ['fern_a', 'fern_b', 'fern_c', 'fern_d', 'grass_a', 'grass_b', 'grass_c', 'grass_d', 'grass_e', 'rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e', 'rock_f', 'stump_a', 'stump_b', 'log_a', 'branch_a', 'branch_b', 'branch_c'];
  assert.deepEqual(Object.keys(PROP_SIZES).sort(), [...drawn].sort());
  for (const n of drawn) assert.deepEqual(PROP_SIZES[n], props.meshes[n].size, n);
  // the log lies along x, as the placement assumes
  assert.ok(PROP_SIZES.log_a[0] > 5 * PROP_SIZES.log_a[1]);
});

test('the storybook is the watercolour with its own objects, and never in Node', () => {
  assert.equal(KIT, null); // (Node: no style, so nothing draws other objects)
  assert.equal(STORYBOOK.objects, true);
  assert.equal(WATERCOLOR.objects, undefined);
  assert.equal(STORYBOOK.rays, false); // (no shafts, no bloom: the grade must cost no more than they did)
  assert.equal(STORYBOOK.bloom, false);
  // it changes only fields a time of day has
  const keys = Object.keys(TIME_PRESETS.day).sort();
  for (const name of ['day', 'sunset']) assert.deepEqual(Object.keys(styled(TIME_PRESETS[name], STORYBOOK, name)).sort(), keys, name);
  // sky and haze stay under 1 (linear): brighter, ACES bleaches every hue out of the sky (style-watercolor.md)
  for (const name of ['day', 'sunset']) for (const k of ['fog', 'zenith']) for (const v of styled(TIME_PRESETS[name], STORYBOOK, name)[k]) assert.ok(v < 1, `${name} ${k}`);
});
