// Time of day (src/timeofday.js): the pick, remembered and overridden, and the day preset
// pinned to the numbers the game had before there was a choice, so day never changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIME_KEY, TIME_NAMES, TIME_PRESETS, TIME_NAME, TIME, pickTime, saveTime, STYLE_NAMES, STYLE_NAME, STYLE, WATERCOLOR, STORYBOOK, OBJECTS, WASH, WASH_RANGE, pickWash, pickStyle, styled } from '../src/timeofday.js';

const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
const P = (q) => new URLSearchParams(q);

test('day is the default, with nothing stored and nothing asked', () => {
  assert.equal(pickTime(P(''), store()), 'day');
  assert.equal(pickTime(null, store()), 'day');
  // in Node there is no location: the module itself is on day
  assert.equal(TIME_NAME, 'day');
  assert.equal(TIME, TIME_PRESETS.day);
});

test('a stored pick is remembered, ?time= overrides it', () => {
  assert.equal(pickTime(P(''), store({ [TIME_KEY]: 'sunset' })), 'sunset');
  assert.equal(pickTime(P('time=sunset'), store()), 'sunset');
  assert.equal(pickTime(P('time=day'), store({ [TIME_KEY]: 'sunset' })), 'day');
  assert.equal(pickTime(P('time=sunset'), store({ [TIME_KEY]: 'day' })), 'sunset');
});

test('anything unknown falls back to day', () => {
  for (const bad of ['night', 'SUNSET', '', 'constructor', '__proto__', 'toString']) {
    assert.equal(pickTime(P(''), store({ [TIME_KEY]: bad })), 'day', bad);
    if (bad) assert.equal(pickTime(P('time=' + bad), store()), 'day', bad);
  }
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('denied');
    },
  };
  assert.equal(pickTime(P(''), broken), 'day');
  assert.equal(saveTime('sunset', broken), false);
});

test('saving a pick stores it under tf-time', () => {
  const s = store();
  assert.equal(TIME_KEY, 'tf-time');
  assert.equal(saveTime('sunset', s), true);
  assert.equal(s.m.get('tf-time'), 'sunset');
  assert.equal(pickTime(P(''), s), 'sunset');
});

test('every name has a preset with the same fields as day', () => {
  const keys = Object.keys(TIME_PRESETS.day).sort();
  for (const name of Object.keys(TIME_NAMES)) assert.deepEqual(Object.keys(TIME_PRESETS[name]).sort(), keys, name);
});

test('the day preset is exactly the light the game had before (written out here, not read back)', () => {
  assert.deepEqual(TIME_PRESETS.day, {
    sunElevation: 35,
    sunAzimuth: 28,
    sun: [1.0, 0.9, 0.74],
    sunIntensity: 4.2,
    fog: [0.52, 0.64, 0.68],
    fogSun: [1.0, 0.86, 0.62],
    scatter: [6, 0.55],
    ranges: [0.2, 0.33, 0.4],
    zenith: [0.16, 0.36, 0.72],
    band: null,
    clouds: [
      [0.72, 0.76, 0.82],
      [1.25, 1.18, 1.05],
    ],
    disc: [14, 1.6, 0.22],
    discBehindHills: false,
    hemiSky: [0.52, 0.66, 0.82],
    hemiGround: [0.3, 0.3, 0.16],
    hemiIntensity: 1.9,
    envIntensity: 0.4,
    fogScale: 1,
    exposure: 1.0,
    bloom: 0.22,
    rays: 1.5,
    rayLum: [1.15, 2.6],
    glint: [9, 2.2],
    rayTint: [1.0, 0.9, 0.72],
    rayFade: false,
    shadowBias: -0.0002,
    shadowNormalBias: 0.05,
    led: 1,
    shadeGlow: 1,
    groundLift: 0,
    hazeSun: 0,
    leaf: [0.6, 0.75, [0.95, 1.05, 0.42]],
    rim: 0,
    crownShadow: 1,
    casterCap: 1,
    dappleSun: 0,
    grade: null,
    raySun: 0,
    motes: 0,
    beams: 0,
  });
});

test('the sunset sun is low and ahead of a rider heading +z', () => {
  const s = TIME_PRESETS.sunset;
  assert.ok(s.sunElevation >= 4 && s.sunElevation <= 12, 'about 4 to 12 degrees up');
  assert.ok(Math.abs(s.sunAzimuth) > 15 && Math.abs(s.sunAzimuth) < 60, 'ahead and to one side');
});

// --- The art style switch (an experiment branch: docs/features/art-styles.md) ---

test('in Node there is no style: the tests and the autopilot see the game as it has always been', () => {
  assert.equal(pickStyle(null), 'default');
  assert.equal(STYLE_NAME, 'default');
  assert.equal(STYLE, null);
  assert.equal(styled(TIME_PRESETS.day, null, 'day'), TIME_PRESETS.day); // the same object, not a copy
});

test("?style= picks it; with none, or an unknown one, a page gets the branch's own (the storybook)", () => {
  assert.equal(pickStyle(P('style=default')), 'default');
  assert.equal(pickStyle(P('style=watercolor')), 'watercolor');
  assert.equal(pickStyle(P('style=storybook')), 'storybook');
  assert.equal(pickStyle(P('')), 'storybook');
  for (const bad of ['Watercolor', 'constructor', '__proto__', 'toString', 'oil']) assert.equal(pickStyle(P('style=' + bad)), 'storybook', bad);
  assert.equal(OBJECTS, false); // (Node: no style, so nothing draws other objects)
  assert.equal(STORYBOOK.objects, true);
  assert.ok(!WATERCOLOR.objects);
  assert.equal(pickStyle(P(''), 'default'), 'default');
  assert.deepEqual(Object.keys(STYLE_NAMES).sort(), ['default', 'storybook', 'watercolor']);
});

test('a style changes only fields a time of day has, and leaves the preset itself alone', () => {
  const keys = Object.keys(TIME_PRESETS.day).sort();
  for (const name of Object.keys(TIME_NAMES)) {
    const before = JSON.stringify(TIME_PRESETS[name]);
    const t = styled(TIME_PRESETS[name], WATERCOLOR, name);
    assert.notEqual(t, TIME_PRESETS[name], name);
    assert.deepEqual(Object.keys(t).sort(), keys, name);
    assert.equal(JSON.stringify(TIME_PRESETS[name]), before, name);
  }
});

test('the watercolour has no light shafts and no bloom (its grade must cost no more than they did)', () => {
  assert.equal(WATERCOLOR.rays, false);
  assert.equal(WATERCOLOR.bloom, false);
});

test("the watercolour's grade moves the picture only by its one broad wobble, scaled by ?wash= (tools/swim.cjs)", async () => {
  // (the owner: "water color is too trippy, it makes me sick ... I like water color, is just is too wavy": a FINE wobble
  // (34 cycles a screen height) read the scene through a noise fixed to the screen, and the wash steps followed the paper,
  // so every edge swam while riding. Then: "It needs to feel a bit more like you are in the painting. Maybe try them
  // around 6": a broad, small wobble came back, as one knob)
  const [cycles, reach] = WATERCOLOR.wobble;
  assert.ok(cycles >= 2 && cycles <= 8, 'broad: a few cycles a screen height, never the fine shimmer');
  assert.ok(reach > 0 && reach <= 0.005, 'small: at most half a percent of the screen height at ?wash=1');
  assert.ok(reach * WASH_RANGE[1] <= 0.008, 'the most ?wash= can ask for stays short of the first version');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/post.js', import.meta.url), 'utf8');
  const grade = src.slice(src.indexOf('const WC_PARS'), src.indexOf('export class Post'));
  // the scene's coordinate is set to the pixel's own, then moved exactly once: by the wobble, times uWash
  assert.deepEqual(grade.match(/\buv\s*[-+*/]?=[^=]/g).sort(), ['uv += ', 'uv = ']);
  assert.ok(grade.includes('vec2 uv = vUv;'));
  assert.match(grade.match(/uv \+=[^;]*;/)[0], /owPaper\.rg[^;]*\* uWash;$/);
  // the paper is never part of a threshold: the wash steps are a function of the pixel's value alone
  const steps = grade.slice(grade.indexOf('float owS ='), grade.indexOf('o *= mix(1.0, clamp(owQ'));
  assert.ok(steps.length > 50 && !/owCloud|owTooth|owPaper|owSp|vUv|gl_FragCoord|uWash/.test(steps), steps);
  // and what the paper does tint stays faint (it is fixed to the screen: the picture moves under it)
  assert.ok(WATERCOLOR.grain[0] <= 0.03 && WATERCOLOR.grain[1] <= 0.015);
  assert.ok(WATERCOLOR.edge <= 0.1);
});

test("?wash= is the wobble's strength: 1 when not asked, clamped to its range, nonsense ignored", () => {
  assert.deepEqual(WASH_RANGE, [0, 2]);
  assert.equal(WASH, 1); // (Node: no URL)
  assert.equal(pickWash(null), 1);
  assert.equal(pickWash(P('')), 1);
  assert.equal(pickWash(P('wash=')), 1); // (Number('') is 0: not a pick)
  assert.equal(pickWash(P('wash=0')), 0);
  assert.equal(pickWash(P('wash=0.5')), 0.5);
  assert.equal(pickWash(P('wash=1.5')), 1.5);
  assert.equal(pickWash(P('wash=7')), 2);
  assert.equal(pickWash(P('wash=-1')), 0);
  for (const bad of ['abc', 'NaN', 'Infinity', ' ']) assert.equal(pickWash(P('wash=' + encodeURIComponent(bad))), 1, bad);
});
