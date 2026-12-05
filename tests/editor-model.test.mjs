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

test('items outside the zone are kept, hidden from the section, and come back when the zone covers them', () => {
  const m = new Model(emptyDocument({ a: 3790, b: 3960 }, 'Test', 'Rider'));
  m.add('berm', 3830);
  m.addHeightPoint(3824.5, 14, 30);
  m.addCurvePoint(3860, 3, 30);
  const whole = snap(m.doc);
  m.setZone(200, 1050);
  const sec = m.inZone();
  assert.equal(sec.features.length, 0);
  assert.equal(sec.height, undefined);
  assert.equal(sec.curve, undefined);
  assert.equal(m.outside().length, 3);
  m.setZone(3790, 3960);
  assert.deepEqual(m.doc, whole);
  assert.deepEqual(m.inZone(), whole);
  assert.equal(m.outside().length, 0);
});

test('removeOutside forgets only what lies outside the zone', () => {
  const m = new Model(emptyDocument({ a: 3790, b: 3960 }, 'Test', 'Rider'));
  m.add('berm', 3830);
  m.addHeightPoint(3940, 2, 30);
  m.setZone(3790, 3900);
  assert.equal(m.removeOutside(), 1);
  assert.equal(m.doc.height.length, 0);
  assert.equal(m.doc.features.length, 1);
  assert.deepEqual(m.outside(), []);
});

test('world edits: every pump circuit, one entry, undo / redo / reset, kept by inZone, the world\'s own leaves none', () => {
  // the owner: "all pump tracks should update when I change one.  I couldn't figure out how to edit the pump track.
  // I wanted to make it bigger and maybe even change the shape some."
  const m = new Model(emptyDocument({ a: 1270, b: 1500 }, 'Pump', 'Rider'));
  const s0 = snap(m.doc);
  assert.equal(m.worldEdit('pumpCircuit'), null);
  assert.equal(m.worldParams('pumpCircuit').radius, 14); // (the world's own: the owner's size since 2026-12-05)
  assert.equal(m.setWorldParams('pumpCircuit', { radius: 10 }), true);
  const s1 = snap(m.doc);
  assert.deepEqual(m.doc.world, [{ id: m.doc.world[0].id, kind: 'pumpCircuit', op: 'edit', scope: 'all', params: { radius: 10 } }]);
  m.setWorldParams('pumpCircuit', { straight: 30.4, rollers: 4.6, rollerHeight: 9 }); // (to the table's steps and ranges)
  assert.deepEqual(m.doc.world[0].params, { radius: 10, straight: 30, rollers: 5, rollerHeight: 0.6 });
  assert.equal(m.doc.world.length, 1, 'one entry edits them all');
  const s2 = snap(m.doc);
  assert.equal(m.setWorldParams('pumpCircuit', { radius: 10 }), false, 'no change, no undo step');
  m.undo();
  assert.deepEqual(m.doc, s1);
  m.undo();
  assert.deepEqual(m.doc, s0);
  assert.equal('world' in m.doc, false);
  m.redo();
  m.redo();
  assert.deepEqual(m.doc, s2);
  // not tied to the zone: inZone keeps it, a zone that moves keeps it
  assert.deepEqual(m.inZone().world, s2.world);
  m.setZone(4000, 4200);
  assert.deepEqual(m.inZone().world, s2.world);
  assert.deepEqual(m.outside(), []);
  // reset: the world's own (the entry removed), one undo step
  m.resetWorld('pumpCircuit');
  assert.equal('world' in m.doc, false);
  m.undo();
  assert.deepEqual(m.doc.world, s2.world);
  // params put back to the world's own one by one: the entry goes when none is left
  m.setWorldParams('pumpCircuit', { radius: 14, straight: 36, rollers: 3, rollerHeight: 0.52 });
  assert.equal('world' in m.doc, false);
  assert.throws(() => m.setWorldParams('pumpCircuit', { size: 3 }), /not a parameter/);
  assert.throws(() => m.setWorldParams('lake', { radius: 3 }), /not a kind/);
});
