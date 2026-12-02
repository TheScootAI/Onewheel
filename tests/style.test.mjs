// The art style switch (src/style.js) and the numbers a style's own trees and props are planted by
// (src/world/treemetrics.js). A style is a look only: these hold the parts of that promise Node can see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickStyle, styleTime, hex, STYLE, STYLE_NAME, STYLE_DEFAULT, STYLE_NAMES, PAPER } from '../src/style.js';
import { TIME, TIME_NAME, TIME_PRESETS } from '../src/timeofday.js';
import { TREE_METRICS, PROP_METRICS } from '../src/world/treemetrics.js';

const P = (q) => new URLSearchParams(q);

test('?style=default is the classic look; nothing, or anything unknown, is the branch default', () => {
  assert.equal(pickStyle(P('style=default')), 'default');
  assert.equal(pickStyle(P('style=classic')), 'default');
  assert.equal(pickStyle(P('')), STYLE_DEFAULT);
  assert.equal(pickStyle(P('style=lowpoly')), 'lowpoly');
  assert.equal(pickStyle(P('style=constructor')), STYLE_DEFAULT); // (own keys only)
  assert.equal(pickStyle(P('style=nonsense')), STYLE_DEFAULT);
  assert.ok(Object.hasOwn(STYLE_NAMES, STYLE_DEFAULT));
});

test('in Node there is no page: the classic look, and the time of day is the preset object itself', () => {
  assert.equal(pickStyle(null), 'default');
  assert.equal(STYLE_NAME, 'default');
  assert.equal(STYLE, null);
  assert.equal(TIME, TIME_PRESETS[TIME_NAME]);
});

test('a style lights a time of day by an overlay; the classic look gets the same object back', () => {
  for (const name of Object.keys(TIME_PRESETS)) {
    const preset = TIME_PRESETS[name];
    assert.equal(styleTime(name, preset, null), preset);
    const lit = styleTime(name, preset, { time: { [name]: { fog: [1, 0, 0] } } });
    assert.notEqual(lit, preset);
    assert.deepEqual(lit.fog, [1, 0, 0]);
    assert.equal(lit.sunElevation, preset.sunElevation);
    assert.deepEqual(Object.keys(lit).sort(), Object.keys(preset).sort(), 'an overlay of existing keys adds none');
  }
});

test("a style never moves the sun, the caster set or the shadow biases (the pop-in rules were tuned to them)", async () => {
  // the lowpoly overlay, read from the module's text (STYLE is null here): none of these keys may appear in it
  const src = readFileSync(new URL('../src/style.js', import.meta.url), 'utf8');
  const overlay = src.slice(src.indexOf('const TIME_OVERLAY'), src.indexOf('const LOWPOLY'));
  for (const key of ['sunElevation', 'sunAzimuth', 'casterCap', 'crownShadow', 'shadowBias', 'shadowNormalBias', 'dappleSun']) {
    assert.ok(!new RegExp(`\\b${key}\\s*:`).test(overlay), `the style's time overlay sets ${key}`);
  }
});

test('hex() is sRGB to linear', () => {
  assert.deepEqual(hex(0x000000), [0, 0, 0]);
  assert.deepEqual(hex(0xffffff), [1, 1, 1]);
  const [r, g, b] = hex(0x808080);
  assert.ok(Math.abs(r - 0.2159) < 1e-3 && r === g && g === b);
  for (const list of Object.values(PAPER)) if (Array.isArray(list)) for (const c of list) assert.ok(Number.isInteger(c) && c >= 0 && c <= 0xffffff);
});

test('the tree metrics cover every prototype of trees.js TREE_DEFS, in its order, with its height and kind', () => {
  const src = readFileSync(new URL('../src/world/trees.js', import.meta.url), 'utf8');
  const defs = [...src.matchAll(/\{ name: '(\w+)', preset: '[^']+', seed: \d+, height: ([\d.]+), kind: '(\w+)'/g)].map((m) => ({ name: m[1], height: +m[2], kind: m[3] }));
  assert.equal(defs.length, 15);
  assert.deepEqual(TREE_METRICS.map((m) => m.name), defs.map((d) => d.name));
  for (const [i, m] of TREE_METRICS.entries()) {
    assert.equal(m.height, defs[i].height, m.name);
    assert.equal(m.kind, defs[i].kind, m.name);
    assert.ok(m.crownRadius > 0 && m.trunkRadius > 0 && m.trunkRadius < m.crownRadius, m.name);
    // lowReach[k] is the leaves' reach below k / 2 m: as long as trees.js makes it, and never shrinking with height
    assert.equal(m.lowReach.length, Math.ceil(m.height * 2) + 2, m.name);
    for (let k = 1; k < m.lowReach.length; k++) assert.ok(m.lowReach[k] >= m.lowReach[k - 1], m.name);
    assert.ok(Math.abs(m.lowReach.at(-1) - m.crownRadius) < 1e-4, `${m.name}: the full reach is the crown radius`);
  }
});

test("the prop metrics hold the scanned log's length and radius (a fallen trunk's colliders are laid out by them)", () => {
  const props = JSON.parse(readFileSync(new URL('../public/assets/props/props.json', import.meta.url), 'utf8'));
  assert.equal(PROP_METRICS.logLength, props.meshes.log_a.size[0]);
  assert.equal(PROP_METRICS.logRadius, props.meshes.log_a.size[1] / 2);
  assert.equal(PROP_METRICS.rockSize.length, 6);
});
