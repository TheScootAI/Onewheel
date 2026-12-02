// Editor sections (src/world/sections.js, land.js "Sections", src/world/sectioncheck.js, docs/features/editor.md).
// A section is laid OVER the world: with none the world is the world, outside its zone nothing changes,
// the pickers never see it, the riding surface never steps, and what it builds can be ridden.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as L from '../src/world/land.js';
import {
  parseSection, serializeSection, zoneFade, evalLocalBells, compileSection, SECTION_FORMAT, SECTION_DRAFT_KEY, SECTION_EDGE, SECTION_MARGIN, SECTION_START, SECTION_KIND_KEYS,
} from '../src/world/sections.js';
import { sectionRidable, SECTION_RADIUS_MIN, SECTION_GRADE_MAX } from '../src/world/sectioncheck.js';
import { STEP_MAX } from '../src/rider/physics.js';
import { loadSection } from '../src/sectionload.js';
import { LEAD } from '../src/checkpoints.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SCULPT = here('./fixtures/section-sculpt.json');
const FEATURES = here('./fixtures/section-features.json');
const UNSAFE = here('./fixtures/section-unsafe.json');
const SAMPLE = here('../editor/sample-section.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const node = (...args) => JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 }));
/** Run fn with the section laid, and take it off again whatever happens. */
function laid(file, fn) {
  const report = L.setSection(read(file));
  try {
    return fn(report);
  } finally {
    L.setSection(null);
  }
}

test('the format: one copy in src, which the editor re-exports', async () => {
  const schema = await import('../editor/schema.js');
  assert.equal(schema.FORMAT, SECTION_FORMAT);
  assert.equal(schema.KINDS, (await import('../src/world/sections.js')).SECTION_KINDS);
  assert.equal(SECTION_DRAFT_KEY, 'tf-editor-draft');
  const doc = parseSection(read(SAMPLE));
  assert.deepEqual(parseSection(serializeSection(doc)), doc);
  assert.throws(() => parseSection('{ not json'), /Invalid JSON/);
  assert.throws(() => parseSection(JSON.stringify({ ...doc, format: 'something-else' })), /format/);
  assert.throws(() => parseSection(JSON.stringify({ ...doc, version: 99 })), /version/);
  for (const k of [...L.SECTION_UNBUILT, ...Object.keys(L.SECTION_BUILDS)]) assert.ok(SECTION_KIND_KEYS.includes(k), k);
  assert.deepEqual([...L.SECTION_UNBUILT, ...Object.keys(L.SECTION_BUILDS)].sort(), [...SECTION_KIND_KEYS].sort(), 'every kind is either built or said not to be');
});

test('the game never imports from editor/', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : e.name.endsWith('.js') ? [d + '/' + e.name] : []));
  for (const f of walk(here('../src'))) assert.ok(!/from\s+['"][^'"]*editor\//.test(read(f)), f);
  for (const f of ['sections.js', 'sectioncheck.js']) assert.ok(!/from 'three'|document\.|window\./.test(read(here('../src/world/' + f))), f + ' is headless');
});

test('the fade is exactly nothing at the ends of the zone, and the bells have exact derivatives', () => {
  for (const z of [100, 100 + SECTION_EDGE, 300, 300 - SECTION_EDGE, 50, 400]) assert.equal(zoneFade(100, 300, z), 0, 'at ' + z);
  assert.equal(zoneFade(100, 300, 200), 1);
  const pts = [{ s: 180, v: 4, span: 30 }, { s: 215, v: -3, span: 20 }];
  const o = {};
  for (let z = 100; z <= 300; z += 0.37) {
    const e = evalLocalBells(100, 300, pts, z, 30, o);
    const [v, dv] = [e.v, e.dv];
    const h = 1e-4;
    const num = (evalLocalBells(100, 300, pts, z + h, 30, {}).v - evalLocalBells(100, 300, pts, z - h, 30, {}).v) / (2 * h);
    assert.ok(Math.abs(num - dv) < 1e-5, `dv at ${z}: ${dv} vs ${num}`);
    assert.ok(Number.isFinite(v));
  }
  const S = compileSection({ zone: { a: 100, b: 300 } }, [{ s: 180, dx: 4, span: 30 }], []);
  assert.equal(S.shift(100), 0);
  assert.equal(S.shift(300), 0);
  assert.ok(Math.abs(S.shift(180)) > 2);
});

test('with no section the world is the base world, name for name', () => {
  assert.equal(L.getSection(), null);
  const o = {};
  const p = {};
  for (let s = 3000; s < 3400; s += 0.9) {
    const x = L.trailX(s);
    assert.equal(x, L.baseTrailX(s));
    assert.equal(L.trailDX(s), L.baseTrailDX(s));
    assert.equal(L.trailHeight(s), L.baseTrailHeight(s));
    assert.equal(L.trailCurvature(s), L.baseTrailCurvature(s));
    for (const d of [0, 0.6, -7, 30]) {
      assert.equal(L.groundHeight(x + d, s, o), L.baseGroundHeight(x + d, s, p));
      assert.equal(L.surfaceHeight(x + d, s), L.baseSurfaceHeight(x + d, s));
      assert.equal(L.treeDensity(x + d, s), L.baseTreeDensity(x + d, s));
    }
    assert.equal(L.sectionCurved(s, 30), false);
  }
  assert.deepEqual(L.trailObstacles(3000, 3400), L.baseTrailObstacles(3000, 3400));
  assert.deepEqual(L.trailBerms(3000, 3400), L.baseTrailBerms(3000, 3400));
  assert.deepEqual(L.trailDrops(3000, 3400), L.baseTrailDrops(3000, 3400));
});

test('with and without: outside the zone nothing changes, the base world never does, in either order', () => {
  for (const [file, a, b] of [[SCULPT, 3130, 3230], [FEATURES, 3790, 3960]]) {
    const world = here('./sections-world.mjs');
    const none = node(world, a, b);
    const first = node(world, a, b, file);
    const late = node(world, a, b, file, '--late');
    assert.ok(first.applied.curve + first.applied.height + first.applied.features > 0, 'the section did something');
    assert.ok(none.names >= 20, 'every trail* list is compared');
    for (const [name, w] of [['laid first', first], ['laid after sampling', late]]) {
      assert.equal(w.outside, none.outside, `${name}: the world outside the zone`);
      assert.equal(w.base, none.base, `${name}: the base world the pickers read, inside the zone too`);
      assert.deepEqual(w.lists, none.lists, `${name}: every trail* list outside the zone`);
    }
    assert.deepEqual(late.before, { outside: none.outside, base: none.base, lists: none.lists });
  }
});

test('the sculpted section: the line moves, the ground goes with it, and there and back is the same point', () => {
  laid(SCULPT, (report) => {
    assert.deepEqual(report.applied, { curve: 1, height: 1, terrain: 1, features: 1 });
    assert.deepEqual(report.dropped, []);
    const { a, b } = report.zone;
    // the line: moved in the middle, where it was at the ends
    assert.ok(Math.abs(L.trailX(3182) - L.baseTrailX(3182) - 5) < 0.05);
    for (const s of [a, a + SECTION_EDGE, b - SECTION_EDGE, b]) assert.equal(L.trailX(s), L.baseTrailX(s));
    assert.ok(L.sectionCurved(3182) && !L.sectionCurved(3150) && L.sectionCurved(3150, 30));
    // the tread is the tread: the ground on the moved line is the base ground on the old one, plus the hill
    const nt = {};
    const pt = [0, 0];
    let worst = 0;
    for (let s = a; s <= b; s += 0.5) {
      const lift = L.trailHeight(s) - L.baseTrailHeight(s);
      assert.ok(Math.abs(L.groundHeight(L.trailX(s), s) - L.baseGroundHeight(L.baseTrailX(s), s) - lift) < 1e-9, 'at ' + s);
      assert.ok(Math.abs(L.dirtDistance(L.trailX(s) + 0.3, s, L.nearestTrail(L.trailX(s) + 0.3, s, nt))) < 0.5);
      for (const d of [-6, -1.2, 0, 0.8, 5]) {
        L.trailPoint(s, d, pt);
        L.nearestTrail(pt[0], pt[1], nt);
        worst = Math.max(worst, Math.abs(nt.s - s), Math.abs(nt.d - d));
      }
    }
    assert.ok(worst < 0.02, `trailPoint and nearestTrail are each other's inverse (${worst} m)`);
    assert.ok(L.trailHeight(3184) - L.baseTrailHeight(3184) > 2.3, 'the hill');
    // the mound stands beside the trail, off the tread
    L.trailPoint(3180, 14, pt);
    assert.ok(L.groundHeight(pt[0], pt[1]) - L.baseGroundHeight(pt[0] - (L.trailX(pt[1]) - L.baseTrailX(pt[1])) * 0, pt[1]) !== 0);
    // a metre of trail parameter is more than a metre of trail where the line slants
    assert.ok(L.trailLength(3170, 3195) > L.baseTrailLength(3170, 3195) + 0.5);
    assert.ok(Math.abs(L.trailLength(3170, L.trailAhead(3170, 20)) - 20) < 0.5); // (the same eight steps as the base world's trailAhead)
  });
  assert.equal(L.getSection(), null);
});

test('the riding surface never steps, on the line and across the tread', () => {
  for (const file of [SCULPT, FEATURES]) {
    laid(file, (report) => {
      const { a, b } = report.zone;
      const pt = [0, 0];
      for (const d of [0, 0.6, -0.6]) {
        let prev = null;
        let prevBase = null;
        let worst = 0;
        let worstBase = 0;
        for (let s = a - 5; s <= b + 5; s += 0.05) {
          L.trailPoint(s, d, pt);
          const h = L.surfaceHeight(pt[0], pt[1]);
          const hb = L.baseSurfaceHeight(L.baseTrailX(s) + d, s);
          if (prev !== null) {
            worst = Math.max(worst, Math.abs(h - prev));
            worstBase = Math.max(worstBase, Math.abs(hb - prevBase));
          }
          prev = h;
          prevBase = hb;
        }
        // (5 cm of trail: a drop's lip falls its height in a metre, the steepest thing there is, the base world's too)
        assert.ok(worst < STEP_MAX / 4, `${report.name}, ${d} m off the line: ${worst.toFixed(3)} m in 5 cm (the base world: ${worstBase.toFixed(3)})`);
      }
    });
  }
});

test('features: the kinds the game builds are the trail\'s own, the rest are dropped and said', () => {
  laid(FEATURES, (report) => {
    assert.deepEqual([...report.built].sort(), ['b1', 'd1', 'k1', 'o1', 'r1']);
    assert.deepEqual(report.dropped.map((d) => [d.id, d.kind]), [['s1', 'seesaw']]);
    assert.match(report.dropped[0].reason, /does not build a "seesaw"/);
    const obs = L.trailObstacles(3790, 3960).filter((o) => o.authored);
    assert.deepEqual(obs.map((o) => [o.authored, o.type]), [['r1', 'rock'], ['o1', 'root']]);
    const o = {};
    assert.ok(L.obstacleAt(obs[0].x, obs[0].z, o) > 0.05, 'the rock is in the physics');
    assert.ok(L.obstacleAt(obs[1].x, obs[1].z, o) > 0.05, 'the root too');
    assert.equal(L.baseObstacleAt(obs[0].x, obs[0].z, o), 0);
    const drops = L.trailDrops(3790, 3960).filter((d) => d.authored);
    assert.deepEqual(drops.map((d) => d.authored), ['d1']);
    assert.ok(L.trailHeight(3833.2) - L.baseTrailHeight(3833.2) > 0.3, 'the kicker stands');
    assert.ok(L.trailHeight(3899.5) - L.baseTrailHeight(3899.5) > 0.45, 'the ledge stands');
    assert.ok(Math.abs(L.trailHeight(3902) - L.baseTrailHeight(3902)) < 1e-9, 'and has fallen a metre on');
    assert.ok(!L.treadPlain(3832) && L.baseTreadPlain(3832));
    // the berm: a wall on the left, and only there
    const berm = L.trailBerms(3790, 3960).find((w) => w.authored === 'b1');
    assert.ok(berm && berm.height === 1);
    assert.ok(L.bermSide(3865, 1) > 0.9 && L.bermSide(3865, -1) === 0 && L.baseBermSide(3865, 1) === 0);
    assert.ok(L.bermStrength(3865) > 0.9);
    const x = L.trailX(3865);
    assert.ok(L.groundHeight(x + 2.6, 3865) - L.baseGroundHeight(x + 2.6, 3865) > 0.5, 'the wall is in the ground');
    assert.ok(Math.abs(L.groundHeight(x - 2.6, 3865) - L.baseGroundHeight(x - 2.6, 3865)) < 1e-9, 'not on the other side');
    assert.ok(Math.abs(L.groundHeight(x, 3865) - L.baseGroundHeight(x, 3865)) < 0.02, 'not on the line');
    // it grows no faster than the trail's own
    for (let s = berm.s0; s < berm.s1; s += 0.5) assert.ok(Math.abs(L.bermSide(s + 0.5, 1) - L.bermSide(s, 1)) <= L.BERM_RATE * 0.5 * 1.6 + 1e-9, 'at ' + s);
  });
});

test('a zone the game cannot use is refused with a reason; a thing in the way is dropped with one', () => {
  const doc = JSON.parse(read(SCULPT));
  assert.throws(() => L.setSection({ ...doc, zone: { a: 20, b: 200 } }), new RegExp(`before ${SECTION_START}`));
  assert.throws(() => L.setSection({ ...doc, zone: { a: 3130, b: 3140 } }), /must be \d+ to \d+ m/);
  assert.throws(() => L.setSection('nonsense'), /Invalid JSON/);
  assert.equal(L.getSection(), null, 'a refused section leaves the world as it was');
  // the sample is on a lake's level tread and a steep drop: nothing of it is built, each thing says why
  const r = sectionRidable(read(SAMPLE));
  assert.equal(r.ok, true);
  assert.equal(r.report.dropped.length, 5);
  for (const d of r.reasons) assert.ok(d.rule === 'dropped' && d.severity === 'warn' && d.message.length > 20, d.message);
  assert.match(r.reasons.map((d) => d.message).join('\n'), /the lake at 5194/);
  // within SECTION_MARGIN of the zone's end nothing is built
  const near = L.setSection({ ...doc, curve: [], height: [], terrain: [], features: [{ id: 'k', kind: 'kicker', s: 3130 + SECTION_MARGIN - 2 }] });
  L.setSection(null);
  assert.match(near.dropped[0].reason, /zone's end/);
  assert.ok(L.sectionBlockers(3000, 3400).some((t) => /river/.test(t.what)), 'the editor can ask what is in the way');
});

test('sectionRidable: an unsafe curve is refused with reasons, the fixtures pass, and the world is put back', () => {
  const bad = sectionRidable(read(UNSAFE));
  assert.equal(bad.ok, false);
  const rules = bad.reasons.filter((r) => r.severity === 'error').map((r) => r.rule).sort();
  assert.deepEqual(rules, ['bend', 'narrow', 'slant']);
  assert.ok(bad.stats.tightest < SECTION_RADIUS_MIN);
  assert.match(bad.reasons.find((r) => r.rule === 'bend').message, /a rider at 13 mph cannot hold/);
  assert.equal(L.getSection(), null);
  const good = sectionRidable(read(SCULPT));
  assert.equal(good.ok, true);
  assert.ok(good.stats.tightest < L.SIGN_RADIUS && good.stats.tightest > SECTION_RADIUS_MIN, 'a sharp bend, ' + good.stats.tightest);
  assert.ok(good.stats.steepest > 0.2 && good.stats.steepest < SECTION_GRADE_MAX, 'a steep hill, ' + good.stats.steepest);
  assert.deepEqual(good.reasons.map((r) => r.rule).sort(), ['sharp-bend', 'steep']);
  const none = sectionRidable('{}');
  assert.equal(none.ok, false);
  assert.equal(none.reasons[0].rule, 'invalid');
  // a hill too steep
  const doc = JSON.parse(read(SCULPT));
  const steep = sectionRidable({ ...doc, curve: [], height: [{ id: 'h', s: 3184, dy: 4, span: 12 }] });
  assert.equal(steep.ok, false);
  assert.ok(steep.reasons.some((r) => r.rule === 'grade'));
});

test('ridden end to end at Redwood\'s 13 mph by the autopilot: no fall, and the same ride twice', () => {
  const tool = here('../tools/section_check.mjs');
  for (const file of [SAMPLE, SCULPT, FEATURES]) {
    const one = node(tool, file, '--ride', '--json');
    const two = node(tool, file, '--ride', '--json');
    assert.equal(one.ok, true, file);
    assert.equal(one.ride.crashed, false, `${file}: fell (${one.ride.cause}) at ${one.ride.at}`);
    assert.equal(one.ride.finished, true, `${file}: stopped at ${one.ride.end}`);
    assert.ok(one.ride.end > one.zone.b + 29);
    assert.ok(one.ride.maxStep < STEP_MAX, `${file}: the surface under the wheel moved ${one.ride.maxStep} m in a step`);
    assert.deepEqual(two.ride, one.ride, file + ': deterministic');
    if (file !== SAMPLE) assert.ok(one.ride.maxOff < 0.8, `${file}: ${one.ride.maxOff} m off the line`);
  }
});

test('the launch contract: ?section=draft reads tf-editor-draft, ?section=<url> fetches; anything wrong is a message and the normal world', async () => {
  const store = (text) => ({ getItem: (k) => (k === 'tf-editor-draft' ? text : null) });
  const fetchOf = (map) => async (url) => (url in map ? { ok: true, status: 200, text: async () => map[url] } : { ok: false, status: 404 });
  try {
    for (const [param, env, re] of [
      ['draft', { storage: store(null) }, /there is no draft/],
      ['draft', { storage: { getItem() { throw new Error('denied'); } } }, /storage/],
      ['draft', { storage: store('{ not json') }, /Invalid JSON/],
      ['draft', { storage: store(JSON.stringify({ ...JSON.parse(read(SCULPT)), version: 7 })) }, /version/],
      ['draft', { storage: store(JSON.stringify({ ...JSON.parse(read(SCULPT)), zone: { a: 10, b: 300 } })) }, /before 140/],
      ['sections/none.json', { fetch: fetchOf({}) }, /could not be fetched \(404\)/],
      ['x.json', { fetch: async () => { throw new Error('offline'); } }, /could not be fetched \(offline\)/],
      ['', {}, /needs "draft" or the address/],
    ]) {
      const r = await loadSection(param, { storage: store(null), fetch: fetchOf({}), ...env });
      assert.match(r.error, re);
      assert.match(r.error, /^Section not loaded: .*Riding the normal trail\.$/s);
      assert.equal(L.getSection(), null, 'the world is left as it was');
    }
    const draft = await loadSection('draft', { storage: store(read(SCULPT)), fetch: fetchOf({}) });
    assert.equal(draft.error, undefined);
    assert.equal(draft.name, 'Sculpted test');
    assert.equal(draft.ok, true);
    assert.match(draft.summary, /^section "Sculpted test" · 4 laid$/);
    assert.ok(Math.abs(L.trailLength(draft.start, draft.zone.a) - LEAD) < 1, 'the ride starts LEAD m of trail before the zone');
    assert.equal(L.getSection().name, 'Sculpted test', 'and it is laid');
    const byUrl = await loadSection('s/f.json', { storage: store(null), fetch: fetchOf({ 's/f.json': read(FEATURES) }) });
    assert.match(byUrl.summary, /6 laid, 1 left out/);
    assert.ok(byUrl.warnings.some((w) => /seesaw/.test(w)));
    const bad = await loadSection('draft', { storage: store(read(UNSAFE)), fetch: fetchOf({}) });
    assert.equal(bad.ok, false);
    assert.match(bad.summary, /may not be ridable/);
  } finally {
    L.setSection(null);
  }
});
