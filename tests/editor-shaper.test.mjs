// Pins trail curve, trail height, and off-trail terrain hill/hollow shaping (editor/shaper.js),
// plus schema round-trip, model undo/redo, and validator checks for shaped terrain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZoneSpline, createShaper, evalZoneSpline } from '../editor/shaper.js';
import { emptyDocument, parse, serialize } from '../editor/schema.js';
import { Model } from '../editor/model.js';
import { validate } from '../editor/validate.js';
import { groundHeight, trailHeight, trailX } from '../editor/world.js';

const snap = (o) => JSON.parse(JSON.stringify(o));

test('buildZoneSpline passes through control points with C1 zero value & slope at zone ends', () => {
  const sp = buildZoneSpline(5200, 5800, [
    { s: 5350, v: 8 },
    { s: 5550, v: -6 },
  ]);
  assert.ok(sp);

  // Exact interpolation at control points.
  assert.ok(Math.abs(evalZoneSpline(sp, 5350).v - 8) < 1e-9);
  assert.ok(Math.abs(evalZoneSpline(sp, 5550).v - -6) < 1e-9);

  // Zero value and zero derivative at zone boundaries and outside zone.
  for (const s of [5100, 5200, 5800, 5900]) {
    const r = evalZoneSpline(sp, s);
    assert.equal(r.v, 0);
    assert.equal(r.dv, 0);
  }
  // Smooth approach near zone.a (small slope just inside boundary).
  assert.ok(Math.abs(evalZoneSpline(sp, 5200.5).dv) < 0.01);
  assert.ok(Math.abs(evalZoneSpline(sp, 5799.5).dv) < 0.01);
});

test('unshaped document matches land.js identically', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  const shaper = createShaper(doc);
  for (const s of [5150, 5250, 5500, 5750, 5850]) {
    assert.equal(shaper.xAt(s), trailX(s));
    assert.equal(shaper.heightAt(s), trailHeight(s));
    assert.equal(shaper.groundAt(trailX(s) + 12, s), groundHeight(trailX(s) + 12, s));
  }
});

test('curve points bend trailX smoothly and trigger sharp-bend validator when bent tightly', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  doc.curve = [{ id: 'c1', s: 5260, dx: 12 }];
  const shaper = createShaper(doc);

  assert.ok(Math.abs(shaper.xAt(5260) - (trailX(5260) + 12)) < 1e-6);
  assert.equal(shaper.xAt(5190), trailX(5190));
  assert.equal(shaper.xAt(5810), trailX(5810));

  // Tight sharp S-curve should trigger sharp-bend-unsigned warning.
  const tightDoc = emptyDocument({ a: 5200, b: 5800 });
  tightDoc.curve = [
    { id: 'c1', s: 5250, dx: 14 },
    { id: 'c2', s: 5280, dx: -14 },
  ];
  const issues = validate(tightDoc).filter((i) => i.rule === 'sharp-bend-unsigned');
  assert.ok(issues.length > 0, 'tight shaped S-curve should trigger sharp-bend-unsigned');
});

test('height points raise/lower trailHeight and trigger steep-grade validator when over 14.3%', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  doc.height = [{ id: 'h1', s: 5260, dy: 5 }];
  const shaper = createShaper(doc);

  assert.ok(Math.abs(shaper.heightAt(5260) - (trailHeight(5260) + 5)) < 1e-6);
  assert.equal(shaper.heightAt(5190), trailHeight(5190));
  assert.equal(shaper.heightAt(5810), trailHeight(5810));

  // Steep hill over short span (> 14.3% grade) should warn.
  const steepDoc = emptyDocument({ a: 5200, b: 5800 });
  steepDoc.height = [
    { id: 'h1', s: 5240, dy: 0 },
    { id: 'h2', s: 5265, dy: 10 },
  ];
  const issues = validate(steepDoc).filter((i) => i.rule === 'steep-grade');
  assert.ok(issues.length > 0, 'steep shaped trail height should warn on MTN_GRADE');
});

test('terrain mounds sculpt hills/hollows on either side of the trail without disturbing distant ground', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  // Hill on the LEFT (+15 m) with radius 10 m -> should lift peak by +6 m and leave centre line (15 m away) untouched!
  doc.terrain = [
    { id: 't1', s: 5260, offset: 15, dy: 6, radius: 10 },
    { id: 't2', s: 5260, offset: -14, dy: -4, radius: 8 },
  ];
  const shaper = createShaper(doc);

  const leftPeak = shaper.pointAt(5260, 15);
  const baseLeft = groundHeight(leftPeak.x, leftPeak.z);
  assert.ok(Math.abs(shaper.groundAt(leftPeak.x, leftPeak.z) - (baseLeft + 6)) < 1e-6);

  const rightDip = shaper.pointAt(5260, -14);
  const baseRight = groundHeight(rightDip.x, rightDip.z);
  assert.ok(Math.abs(shaper.groundAt(rightDip.x, rightDip.z) - (baseRight - 4)) < 1e-6);

  // Centre line is > 10 m from left hill and > 8 m from right hollow -> untouched.
  assert.equal(shaper.heightAt(5260), trailHeight(5260));

  // Outside zone is untouched.
  assert.equal(shaper.groundAt(trailX(5190) + 15, 5190), groundHeight(trailX(5190) + 15, 5190));
});

test('schema round-trips curve, height, and terrain; model undo/redo restores exact state', () => {
  const m = new Model(emptyDocument({ a: 5200, b: 5800 }, 'Sculpted', 'Scott'));
  const s0 = snap(m.doc);

  const cid = m.addCurvePoint(5300, 7.5);
  const hid = m.addHeightPoint(5400, 3.5);
  const tid = m.addTerrainPoint(5350, 14, 6, 12);

  m.updateCurvePoint(cid, { dx: -5 });
  m.updateHeightPoint(hid, { dy: 4.5 });
  m.updateTerrainPoint(tid, { offset: -12, dy: -3, radius: 9 });

  // Schema serialize -> parse round-trip preserves everything exactly.
  const json = serialize(m.doc);
  assert.deepEqual(parse(json), m.doc);

  // Full undo returns to s0 (even removing the newly created curve/height/terrain arrays).
  const finalSnap = snap(m.doc);
  while (m.canUndo) m.undo();
  assert.deepEqual(m.doc, s0);

  // Full redo restores finalSnap exactly.
  while (m.canRedo) m.redo();
  assert.deepEqual(m.doc, finalSnap);

  // Remove works and undoes cleanly.
  m.removeCurvePoint(cid);
  m.removeHeightPoint(hid);
  m.removeTerrainPoint(tid);
  assert.equal(m.doc.curve.length, 0);
  assert.equal(m.doc.height.length, 0);
  assert.equal(m.doc.terrain.length, 0);
  m.undo();
  m.undo();
  m.undo();
  assert.deepEqual(m.doc, finalSnap);
});
