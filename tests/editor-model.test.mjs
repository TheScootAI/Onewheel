// Pins the Model's undo / redo (editor/model.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../editor/model.js';
import { emptyDocument } from '../editor/schema.js';

const snap = (doc) => JSON.parse(JSON.stringify(doc));

test('add, move, remove, duplicate, setParam, setZone each undo and redo to a deep-equal document', () => {
  const m = new Model(emptyDocument({ a: 5200, b: 5800 }, 'Test', 'Rider'));
  assert.equal(m.canUndo, false);
  assert.equal(m.canRedo, false);

  // 1. add
  const s0 = snap(m.doc);
  const id1 = m.add('berm', 5300);
  const s1 = snap(m.doc);
  assert.equal(m.doc.features.length, 1);
  assert.equal(m.canUndo, true);
  assert.equal(m.undo(), true);
  assert.deepEqual(m.doc, s0);
  assert.equal(m.canRedo, true);
  assert.equal(m.redo(), true);
  assert.deepEqual(m.doc, s1);

  // 2. move
  m.move(id1, 5325.5);
  const s2 = snap(m.doc);
  assert.equal(m.doc.features[0].s, 5325.5);
  m.undo();
  assert.deepEqual(m.doc, s1);
  m.redo();
  assert.deepEqual(m.doc, s2);

  // 3. setParam (both existing param and side)
  m.setParam(id1, 'height', 1.35);
  const s3 = snap(m.doc);
  assert.equal(m.doc.features[0].height, 1.35);
  m.undo();
  assert.deepEqual(m.doc, s2);
  m.redo();
  assert.deepEqual(m.doc, s3);

  m.setParam(id1, 'side', 'right');
  const s3b = snap(m.doc);
  assert.equal(m.doc.features[0].side, 'right');
  m.undo();
  assert.deepEqual(m.doc, s3);
  m.redo();
  assert.deepEqual(m.doc, s3b);

  // 4. duplicate
  const id2 = m.duplicate(id1);
  const s4 = snap(m.doc);
  assert.equal(m.doc.features.length, 2);
  assert.notEqual(id2, id1);
  assert.equal(m.doc.features[1].height, 1.35);
  assert.equal(m.doc.features[1].side, 'right');
  m.undo();
  assert.deepEqual(m.doc, s3b);
  m.redo();
  assert.deepEqual(m.doc, s4);

  // 5. remove (removes first item; undo restores exact order & contents)
  m.remove(id1);
  const s5 = snap(m.doc);
  assert.equal(m.doc.features.length, 1);
  assert.equal(m.doc.features[0].id, id2);
  m.undo();
  assert.deepEqual(m.doc, s4);
  m.redo();
  assert.deepEqual(m.doc, s5);

  // 6. setZone
  m.setZone(5100, 5900);
  const s6 = snap(m.doc);
  assert.deepEqual(m.doc.zone, { a: 5100, b: 5900 });
  m.undo();
  assert.deepEqual(m.doc, s5);
  m.redo();
  assert.deepEqual(m.doc, s6);

  // 7. setMeta
  m.setMeta('Renamed', 'Author2');
  const s7 = snap(m.doc);
  assert.equal(m.doc.name, 'Renamed');
  assert.equal(m.doc.author, 'Author2');
  m.undo();
  assert.deepEqual(m.doc, s6);
  m.redo();
  assert.deepEqual(m.doc, s7);

  // Full unwind back to s0, then full redo back to s7
  while (m.canUndo) m.undo();
  assert.deepEqual(m.doc, s0);
  assert.equal(m.undo(), false);
  while (m.canRedo) m.redo();
  assert.deepEqual(m.doc, s7);
  assert.equal(m.redo(), false);

  // New edit after undo clears redo stack
  m.undo();
  assert.equal(m.canRedo, true);
  m.add('rock', 5400);
  assert.equal(m.canRedo, false);
});

test('onChange fires once per edit and per undo / redo', () => {
  const m = new Model(emptyDocument({ a: 0, b: 600 }));
  const events = [];
  const off = m.onChange((doc, action) => events.push(action));

  const id = m.add('drop', 200);
  m.move(id, 210);
  m.move(id, 210); // no-op should not emit
  m.setParam(id, 'height', 1.0);
  m.undo();
  m.redo();
  m.remove(id);
  off();
  m.undo(); // after unsubscribe

  assert.deepEqual(events, ['add', 'move', 'setParam', 'undo', 'redo', 'remove']);
});

test('applyZone: a zone moved clear of the old one carries the section with it; undo restores it exactly', () => {
  const m = new Model(emptyDocument({ a: 3790, b: 3960 }, 'Test', 'Rider'));
  m.add('berm', 3830);
  m.addHeightPoint(3824.5, 2, 30);
  m.addCurvePoint(3860, 3, 30);
  m.addTerrainPoint(3886.5, 10, 4, 10);
  const before = snap(m.doc);
  const r = m.applyZone(200, 1000);
  assert.equal(r.carried, true);
  assert.deepEqual(r.outside, []);
  assert.deepEqual(m.doc.zone, { a: 200, b: 1000 });
  assert.equal(m.doc.features[0].s, 240);
  assert.equal(m.doc.height[0].s, 234.5);
  assert.equal(m.doc.terrain[0].s, 296.5);
  m.undo();
  assert.deepEqual(m.doc, before);
});

test('applyZone: an overlapping change only moves the bounds; removeOutside deletes what is left out', () => {
  const m = new Model(emptyDocument({ a: 3790, b: 3960 }, 'Test', 'Rider'));
  m.add('berm', 3830);
  m.addHeightPoint(3940, 2, 30);
  const r = m.applyZone(3790, 3900);
  assert.equal(r.carried, false);
  assert.equal(r.outside.length, 1);
  assert.equal(m.removeOutside(), 1);
  assert.equal(m.doc.height.length, 0);
  assert.equal(m.doc.features.length, 1);
  assert.deepEqual(m.outside(), []);
});
