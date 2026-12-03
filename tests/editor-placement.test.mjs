// Pins guided placement and the Test ride gate (editor/placement.js). The owner (2026-12-03): "why can I not place
// this item. I seem to have a hard time placing any item. If there is an issue like this, I should not be able to do
// a test run, it is annoying to have to go in and then find out it is not there."
import test from 'node:test';
import assert from 'node:assert/strict';
import { getSection, setSection } from '../src/world/land.js';
import { SECTION_MARGIN, SECTION_START } from '../src/world/sections.js';
import { sectionRidable } from '../src/world/sectioncheck.js';
import { emptyDocument } from '../editor/schema.js';
import { placementCheck, placementBand, nearestOk, zoneToInclude, bandHint, rideGate, itemOf, probeDoc, PROBE_ID } from '../editor/placement.js';

const ZONE = { a: 3790, b: 3960 };
const blank = () => emptyDocument({ ...ZONE }, 'Test', '');

test('placementCheck: outside the zone, inside the margin, a good spot; nothing stays laid', () => {
  setSection(null);
  const d = blank();
  const out = placementCheck(d, { kind: 'beam', s: 3743 });
  assert.equal(out.ok, false);
  assert.equal(out.rule, 'outside-zone');
  assert.match(out.reason, /outside the zone/);
  const edge = placementCheck(d, { kind: 'tree', s: ZONE.a + 3, side: 'left', offset: 6, species: 'pine', size: 1 });
  assert.equal(edge.ok, false);
  assert.equal(edge.rule, 'margin');
  const good = placementCheck(d, { kind: 'tree', s: 3850, side: 'left', offset: 8, species: 'pine', size: 1 });
  assert.equal(good.ok, true, good.reason);
  const tread = placementCheck(d, { kind: 'tree', s: 3850, side: 'left', offset: 1.5, species: 'pine', size: 1.6 });
  assert.equal(tread.ok, false);
  assert.match(tread.reason, /the tread/);
  assert.equal(getSection(), null, 'the probe puts back what was laid before (nothing)');
});

test('placementCheck restores a section that was laid before', () => {
  const d = blank();
  d.features.push({ id: 'k1', kind: 'tree', s: 3870, side: 'right', offset: 7, species: 'oak', size: 1 });
  setSection(d);
  try {
    placementCheck(d, { kind: 'tree', s: 3850, side: 'left', offset: 8, species: 'pine', size: 1 });
    const now = getSection();
    assert.ok(now);
    assert.deepEqual(now.built, ['k1']);
    assert.ok(!JSON.stringify(now.doc).includes(PROBE_ID));
  } finally {
    setSection(null);
  }
});

test('placementBand: green and red runs across the zone, margins red; nearestOk and bandHint read them', () => {
  const d = blank();
  const runs = placementBand(d, { kind: 'beam' });
  assert.ok(runs.some((r) => r.ok) && runs.some((r) => !r.ok), 'both kinds of run');
  assert.equal(runs[0].ok, false, 'the start margin is red');
  assert.equal(runs[runs.length - 1].ok, false, 'the end margin is red');
  for (const r of runs) if (r.ok) assert.ok(r.s0 >= ZONE.a + SECTION_MARGIN - 2 && r.s1 <= ZONE.b - SECTION_MARGIN + 2, `${r.s0}..${r.s1}`);
  const s = nearestOk(runs, ZONE.a);
  assert.ok(s !== null && placementCheck(d, { kind: 'beam', s }).ok, `snapped to ${s}`);
  assert.equal(nearestOk([{ s0: 0, s1: 10, ok: false }], 5), null);
  assert.match(bandHint(runs, 3743), /^move it to \d+\.\.\d+/);
  assert.match(bandHint([{ s0: 0, s1: 10, ok: false, reason: 'x' }], 5), /nowhere in this zone/);
});

test('zoneToInclude grows the zone to hold an item with the margin, never before the start', () => {
  const z = zoneToInclude(ZONE, { kind: 'beam', s: 3743 });
  assert.ok(z.a <= 3743 - SECTION_MARGIN && z.b === ZONE.b);
  assert.ok(placementCheck({ ...blank(), zone: z }, { kind: 'beam', s: 3743 }).rule !== 'outside-zone');
  assert.equal(zoneToInclude({ a: SECTION_START + 5, b: 400 }, { kind: 'tree', s: SECTION_START + 2 }), null);
  const c = zoneToInclude(ZONE, { list: 'curve', s: 3980, span: 30 });
  assert.ok(c.b >= 3980 + 30 + SECTION_MARGIN);
});

test('itemOf and probeDoc: a moved item is not counted against itself', () => {
  const d = blank();
  d.features.push({ id: 't1', kind: 'tree', s: 3850, side: 'left', offset: 8, species: 'pine', size: 1 });
  const it = itemOf(d, 't1');
  assert.equal(it.kind, 'tree');
  assert.equal(probeDoc(d, it, 't1').features.length, 1);
  assert.equal(placementCheck(d, it, 't1').ok, true, 'moving it onto its own spot is fine');
  assert.match(placementCheck(d, it).reason, /another tree/, 'a second one on the same spot is not');
});

test('rideGate: anything dropped turns Test ride off with a message; an emptied document rides', () => {
  const d = blank();
  d.features.push({ id: 'f18', kind: 'beam', s: 3743 });
  d.features.push({ id: 't1', kind: 'tree', s: 3850, side: 'left', offset: 8, species: 'pine', size: 1 });
  const v = sectionRidable(d);
  const g = rideGate(v, []);
  assert.equal(g.ok, false);
  assert.equal(g.dropped.length, 1);
  assert.match(g.message, /f18 \(beam\)/);
  assert.match(rideGate({ ok: true, reasons: [], report: { dropped: [] } }, [{ severity: 'error', message: 'zone too short', rule: 'zone' }]).message, /zone too short/);
  // the owner's "I deleted all the items": an empty document lays nothing, drops nothing, rides
  const empty = { ...d, features: [], curve: [], height: [], terrain: [] };
  const ve = sectionRidable(empty);
  const ge = rideGate(ve, []);
  assert.equal(ve.report.dropped.length, 0);
  assert.equal(ge.ok, true, ge.message);
  assert.equal(getSection(), null);
});
