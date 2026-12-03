// Pins localized trail curve, trail height, and off-trail terrain hill/hollow shaping (editor/shaper.js),
// plus schema round-trip, model undo/redo, and validator checks for shaped terrain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShaper, evalLocalBells } from '../editor/shaper.js';
import { emptyDocument, parse, serialize } from '../editor/schema.js';
import { Model } from '../editor/model.js';
import { validate } from '../editor/validate.js';
import { groundHeight, trailHeight, trailX } from '../editor/world.js';

const snap = (o) => JSON.parse(JSON.stringify(o));

test('evalLocalBells affects ONLY [s - span, s + span] with C1 smooth zero value & slope at ends', () => {
  const pts = [{ s: 5400, v: 6, span: 30 }];

  // Exact peak at the control point, zero slope at peak.
  const peak = evalLocalBells(5200, 5800, pts, 5400);
  assert.ok(Math.abs(peak.v - 6) < 1e-9);
  assert.ok(Math.abs(peak.dv) < 1e-9);

  // Strictly 0 outside [5370, 5430] — rest of the 600 m section is untouched!
  for (const z of [5200, 5300, 5370, 5430, 5500, 5700, 5800]) {
    const r = evalLocalBells(5200, 5800, pts, z);
    assert.equal(r.v, 0, `expected 0 at z=${z}, got ${r.v}`);
    assert.equal(r.dv, 0, `expected 0 slope at z=${z}, got ${r.dv}`);
  }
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

test('curve point bends ONLY its local ±span stretch and triggers sharp-bend validator when tight', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  doc.curve = [{ id: 'c1', s: 5400, dx: 10, span: 30 }];
  const shaper = createShaper(doc);

  // Pulled +10 m left at 5400, completely untouched at 5350 and 5450!
  assert.ok(Math.abs(shaper.xAt(5400) - (trailX(5400) + 10)) < 1e-6);
  assert.equal(shaper.xAt(5350), trailX(5350));
  assert.equal(shaper.xAt(5450), trailX(5450));

  // Tight local bend (12 m over ±16 m) triggers sharp-bend-unsigned warning.
  const tightDoc = emptyDocument({ a: 5200, b: 5800 });
  tightDoc.curve = [{ id: 'c1', s: 5300, dx: 12, span: 16 }];
  const issues = validate(tightDoc).filter((i) => i.rule === 'sharp-bend-unsigned');
  assert.ok(issues.length > 0, 'tight local curve should trigger sharp-bend-unsigned');
});

test('height point lifts ONLY its local ±span stretch and triggers steep-grade validator when over 16 m high (a 95% grade)', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
  doc.height = [{ id: 'h1', s: 5400, dy: 5, span: 25 }];
  const shaper = createShaper(doc);

  // Lifted +5 m at 5400, completely untouched 30 m away!
  assert.ok(Math.abs(shaper.heightAt(5400) - (trailHeight(5400) + 5)) < 1e-6);
  assert.equal(shaper.heightAt(5360), trailHeight(5360));
  assert.equal(shaper.heightAt(5440), trailHeight(5440));

  // A hill the owner rode: 16 m over a 30 m reach goes unsaid ("Make 16 the max height before giving a warning"); a much higher one warns.
  const rode = emptyDocument({ a: 5200, b: 5800 });
  rode.height = [{ id: 'h1', s: 5400, dy: 16, span: 30 }];
  assert.equal(validate(rode).filter((i) => i.rule === 'steep-grade').length, 0, '16 m over 30 m is not warned');
  const steepDoc = emptyDocument({ a: 5200, b: 5800 });
  steepDoc.height = [{ id: 'h1', s: 5400, dy: 22, span: 30 }];
  const issues = validate(steepDoc).filter((i) => i.rule === 'steep-grade');
  assert.ok(issues.length > 0, 'a steeper hill should warn');
});

test('terrain mounds sculpt hills/hollows on either side of the trail without disturbing distant ground', () => {
  const doc = emptyDocument({ a: 5200, b: 5800 });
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
  assert.equal(shaper.groundAt(trailX(5190) + 15, 5190), groundHeight(trailX(5190) + 15, 5190));
});

test('schema round-trips curve (with span), height (with span), and terrain; model undo/redo restores exact state', () => {
  const m = new Model(emptyDocument({ a: 5200, b: 5800 }, 'Sculpted', 'Scott'));
  const s0 = snap(m.doc);

  const cid = m.addCurvePoint(5300, 7.5, 24);
  const hid = m.addHeightPoint(5400, 3.5, 20);
  const tid = m.addTerrainPoint(5350, 14, 6, 12);

  m.updateCurvePoint(cid, { dx: -5, span: 40 });
  m.updateHeightPoint(hid, { dy: 4.5, span: 18 });
  m.updateTerrainPoint(tid, { offset: -12, dy: -3, radius: 9 });

  const json = serialize(m.doc);
  assert.deepEqual(parse(json), m.doc);

  const finalSnap = snap(m.doc);
  while (m.canUndo) m.undo();
  assert.deepEqual(m.doc, s0);

  while (m.canRedo) m.redo();
  assert.deepEqual(m.doc, finalSnap);

  m.removeCurvePoint(cid);
  m.removeHeightPoint(hid);
  m.removeTerrainPoint(tid);
  m.undo();
  m.undo();
  m.undo();
  assert.deepEqual(m.doc, finalSnap);
});
