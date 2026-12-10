// World edits in a section (src/world/sections.js WORLD_KINDS, land.js "World edits", sectioncheck.js worldReasons;
// docs/handoff/editor-world-edits.md). The owner: "I wanted to edit the pump track circle trail near 1332m but it
// does not show in the editor"; "I want to be able to edit everything in the editor"; "all pump tracks should update
// when I change one". One entry gives every pump circuit other dimensions; without it the world is bit for bit as it
// was (the hashes below were taken before the circuit's numbers moved onto its record).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as L from '../src/world/land.js';
import { parseSection, serializeSection, WORLD_KINDS, worldDefaults } from '../src/world/sections.js';
import { sectionRidable } from '../src/world/sectioncheck.js';
import { pumpHashes } from './worldedit-hash.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const PUMP = here('./fixtures/section-pump.json');
const EGG = here('./fixtures/section-pump-egg.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const node = (...args) => JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').pop());
/**
 * The un-edited world round the seven pump circuits (z 0 to 31200). First pinned on 2026-12-05 before the refactor
 * (973d7173... / c37ff205...: the 7 m loop); re-pinned the same day when the owner's size became the world's own
 * ("so if I give you this, can you make the pump tracks this big?"), after checking that the world differed only
 * in the seven pump zones (40 m windows: z 1280-1400, 7520-7640, 10640-10760, 13760-13880, 20000-20120,
 * 23120-23240, 26240-26360; no list of things along the trail changed but two turkeys inside the first zone).
 */
// (re-pinned 2026-12-10 when hill 13 took the owner's tested numbers: the six circuits past it lie 23.017 m lower, every x, z and
// lap as before, the cut to 8 micrometres; the one at 1298 bit for bit)
const PINNED = { ground: '9deb64755ca81dac27a194ff16748a1a1e6680dbda7c51547514ffd6c35b2ece', records: '36394547d6e5a5517f956088c2ebbe9a5f6d1f9aaf8bfe0b8d9901437b25b61e', circuits: 7 };
const doc = (params, extra = {}) => ({ format: 'trailfloat-section', version: 0, name: 'w', author: '', zone: { a: 4000, b: 4200 }, features: [], world: [{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params }], ...extra });
function laid(d, fn) {
  const report = L.setSection(d);
  try {
    return fn(report);
  } finally {
    L.setSection(null);
  }
}

test('the format: world edits round trip; a document without them is as it was; bad ones are errors', () => {
  const d = parseSection(read(PUMP));
  assert.deepEqual(d.world, [{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: { radius: 10, straight: 30, rollers: 4 } }]);
  assert.deepEqual(parseSection(serializeSection(d)), d);
  assert.equal(serializeSection(d), read(PUMP));
  // without `world` the text is what it was
  const plain = parseSection(read(here('./fixtures/section-features.json')));
  assert.ok(!('world' in plain) && !serializeSection(plain).includes('"world"'));
  // params in the table's order whatever order they came in
  const mixed = parseSection(doc({ berm: 1.2, radius: 9 }));
  assert.deepEqual(Object.keys(mixed.world[0].params), ['radius', 'berm']);
  // errors, each on a line of its own
  const bad = (w, re) => assert.throws(() => parseSection({ ...doc({}), world: w }), re);
  bad([{ id: 'w1', kind: 'cabin', op: 'edit', scope: 'all', params: {} }], /not a kind of the world's/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'remove', scope: 'all', params: {} }], /op must be "edit"/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'one', params: {} }], /scope must be "all"/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: { radius: 30 } }], /radius \(30\) must be 5 to 14/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: { rollers: 2.5 } }], /whole number/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: { size: 3 } }], /not a parameter/);
  bad([{ id: 'w1', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: {} }, { id: 'w2', kind: 'pumpCircuit', op: 'edit', scope: 'all', params: {} }], /a second edit/);
  bad('nope', /world must be an array/);
  // the table's defaults are the world's own numbers
  const S = L.CIRCUIT_SHAPE;
  assert.deepEqual(worldDefaults('pumpCircuit'), { radius: S.radius, taper: 0, straight: S.straight, rollers: S.rollers, rollerHeight: S.rollerH, berm: S.berm });
  for (const p of Object.values(WORLD_KINDS.pumpCircuit.params)) assert.ok(p.min <= p.def && p.def <= p.max);
});

test('without an edit the world round the pump circuits is bit for bit what it was', () => {
  assert.deepEqual(pumpHashes(), PINNED);
  assert.equal(L.CIRCUIT_LAP.toFixed(1), '160.0');
  // the owner's size at six; at z 13778 the same shape with straights 2 m shorter (the room along the trail)
  for (const p of L.trailPumps(0, L.WORLD_EDIT_RANGE)) assert.ok(Math.abs(p.circuit.lap - (p.a === 13778 ? 68 + 28 * Math.PI : L.CIRCUIT_LAP)) < 1e-9, `${p.circuit.lap} m round at ${p.a}`);
  // an edit that asks for the world's own numbers is no edit
  laid(doc(worldDefaults('pumpCircuit')), (r) => {
    assert.equal(r.world[0].same, true);
    assert.equal(r.world[0].fit, 7);
    assert.ok(L.trailPumps(0, L.WORLD_EDIT_RANGE).every((p) => !p.edited));
  });
});

test('with an edit: every circuit changes, the base world and its pickers do not, laid first or after sampling', () => {
  const first = node(here('./worldedit-hash.mjs'), PUMP);
  const late = node(here('./worldedit-hash.mjs'), PUMP, '--late');
  assert.deepEqual(first.base, PINNED, 'the base world (base* names) is the world with no section');
  assert.notEqual(first.edited.ground, PINNED.ground);
  assert.notEqual(first.edited.records, PINNED.records);
  assert.deepEqual(late, first, 'the same whether the world was sampled before it was laid');
  // away from the pump tracks nothing changes, and no list but the pump tracks' own records (tests/sections-world.mjs)
  const tmp = here('./fixtures/.worldedit-far.json');
  fs.writeFileSync(tmp, serializeSection(parseSection(doc({ radius: 10, straight: 30, rollers: 4 }))));
  try {
    const none = node(here('./sections-world.mjs'), '4000', '4200');
    const withIt = node(here('./sections-world.mjs'), '4000', '4200', tmp);
    assert.equal(withIt.outside, none.outside);
    assert.equal(withIt.base, none.base);
    assert.deepEqual(withIt.lists, none.lists);
  } finally {
    fs.unlinkSync(tmp);
  }
});

test('the edited circuit is tread all round, clear of the trail and the trees, and its spur is tread', () => {
  laid(read(PUMP), (r) => {
    const w = r.world[0];
    assert.deepEqual(w.dims, { R: 10, taper: 0, straight: 30, rollers: 4, rollerH: 0.52, berm: 1.3 }); // (what it leaves out is the world's own)
    assert.equal(w.fit, 7);
    const o = {};
    const pt = {};
    const nt = {};
    for (const p of L.trailPumps(0, L.WORLD_EDIT_RANGE)) {
      const c = p.circuit;
      assert.ok(p.edited && c.edited, `pump track at ${p.a} kept the world's own`);
      assert.ok(Math.abs(c.lap - (60 + 20 * Math.PI)) < 1e-9);
      assert.equal(c.side, L.baseTrailPumps(p.a, p.a + 1)[0].circuit.side, 'its side is the world\'s');
      let nearest = Infinity;
      for (let t = 0; t < c.lap; t += 0.5) {
        L.circuitPoint(c, t, pt);
        L.groundHeight(pt.x, pt.z, o);
        assert.ok(Math.abs(o.d) < 0.05, `at ${p.a}: ${o.d.toFixed(2)} m from tread on its centre line`);
        assert.equal(L.treeDensity(pt.x, pt.z), 0, `trees on the circuit at ${p.a}`);
        assert.ok(L.pumpCircuitAt(pt.x, pt.z) === c, 'pumpCircuitAt finds the edited one');
        assert.ok(L.dirtDistance(pt.x, pt.z, L.nearestTrail(pt.x, pt.z, nt)) < 0.05);
        assert.ok(L.sectionSolid(pt.x, pt.z), 'animals and posts keep off it');
        assert.ok(pt.z > p.a + 11 && pt.z < p.a + 79);
        nearest = Math.min(nearest, Math.abs(nt.d));
      }
      assert.ok(nearest >= 9.5, `at ${p.a}: ${nearest.toFixed(1)} m from the trail`);
      for (let f = 0; f <= 1; f += 0.05) {
        L.groundHeight(c.xJ + (c.qx - c.xJ) * f, c.zJ + (c.qz - c.zJ) * f, o);
        assert.ok(Math.abs(o.d) < 0.05, 'the spur is tread');
      }
      // the world's own: what the pickers read
      const base = L.baseTrailPumps(p.a, p.a + 1)[0].circuit;
      assert.equal(L.basePumpCircuitAt(base.x, base.z), base);
    }
  });
});

test('the edited circuits never step and leave the trail\'s tread alone (sectionRidable), and say what they are', () => {
  const v = sectionRidable(read(PUMP));
  assert.equal(v.ok, true, JSON.stringify(v.reasons));
  assert.deepEqual(v.reasons.map((q) => q.rule), ['world-stall']);
  const egg = sectionRidable(read(EGG));
  assert.equal(egg.ok, true, JSON.stringify(egg.reasons));
  // warnings by the measured laps (the design's table)
  const rules = (params) => sectionRidable(doc(params)).reasons.map((q) => q.rule);
  assert.ok(rules({ radius: 5 }).includes('world-tight'));
  assert.ok(rules({ straight: 21, rollers: 5 }).includes('world-hop'));
  assert.ok(rules({ straight: 21, rollerHeight: 0.6 }).includes('world-hop'));
  assert.ok(rules({ straight: 44, rollers: 3 }).includes('world-stall'));
  assert.ok(!rules({ radius: 8, straight: 21, rollerHeight: 0.4 }).length, 'a little bigger than the old loop: nothing to say');
  assert.deepEqual(rules({}), [], 'the world\'s own is no edit');
});

test('where the edited circuit does not fit, that pump track keeps the world\'s own, and says why', () => {
  laid(doc({ radius: 14, straight: 44, rollers: 6 }), (r) => {
    const w = r.world[0];
    assert.equal(w.fit, 0);
    assert.equal(w.of, 7);
    for (const s of w.sites) assert.match(s.why, /room along the trail|keeps 9.5 m/);
    for (const p of L.trailPumps(0, L.WORLD_EDIT_RANGE)) {
      assert.ok(!p.edited);
      assert.equal(p.circuit, L.baseTrailPumps(p.a, p.a + 1)[0].circuit);
    }
    assert.deepEqual(pumpHashes({ step: 2 }), pumpHashes({ base: true, step: 2 }), 'all seven as the world has them');
  });
  const v = sectionRidable(doc({ radius: 14, straight: 44, rollers: 6 }));
  assert.ok(v.reasons.some((q) => q.rule === 'world-fit' && /fits at 0 of 7/.test(q.message)));
  // some fit, some do not
  laid(doc({ radius: 12, taper: 6, straight: 30, rollers: 4 }), (r) => {
    const w = r.world[0];
    assert.ok(w.fit > 0 && w.fit < w.of, `${w.fit} of ${w.of}`);
    const miss = w.sites.find((q) => !q.fits);
    assert.equal(L.trailPumps(miss.a, miss.a + 1)[0].circuit, L.baseTrailPumps(miss.a, miss.a + 1)[0].circuit);
  });
});

test('ridden: lean 0.2 laps the edited circuit six times, in along the spur, and friends wait by it (child processes)', () => {
  for (const [file, best] of [[PUMP, 17], [EGG, 17]]) {
    const r = node(here('./worldedit-ride.mjs'), file);
    assert.equal(r.edited, true);
    assert.equal(r.laps.crashed, false, `${file}: ${r.laps.cause}`);
    assert.equal(r.laps.n, 6);
    assert.ok(r.laps.times[5] < best, `${r.laps.times[5].toFixed(1)} s a lap`);
    assert.ok(r.laps.off < 1.2 && r.laps.onTrail > 0.9, `${r.laps.off.toFixed(2)} m off its line`);
    assert.ok(r.spur.entered > 0 && r.spur.crashed === null && r.spur.air < 0.2 && r.spur.onTrail > 0.4 && r.spur.wide < 1.5, JSON.stringify(r.spur));
    assert.ok(r.friends.lapping && r.friends.playerFell === null);
    assert.equal(r.friends.inCircuit, 0, 'a friend rode into the circuit');
    assert.equal(r.friends.fell, null);
    for (const b of r.friends.waiting) assert.ok(b.state === 'pit' && Math.abs(b.v) < 0.3 && Math.abs(b.d) < 1.5 && Math.abs(b.fromWait) < 8, JSON.stringify(b));
  }
  // and the tool says so
  const out = JSON.parse(execFileSync(process.execPath, [here('../tools/section_check.mjs'), PUMP, '--lap', '--json'], { encoding: 'utf8' }));
  assert.equal(out.ok, true);
  assert.equal(out.lap.laps, 6);
  assert.equal(out.lap.edited, true);
});
