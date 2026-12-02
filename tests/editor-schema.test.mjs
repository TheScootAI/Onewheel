// Pins the section file format (editor/schema.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FORMAT,
  FORMAT_VERSION,
  KINDS,
  defaults,
  emptyDocument,
  parse,
  serialize,
} from '../editor/schema.js';

test('format constants', () => {
  assert.equal(FORMAT, 'trailfloat-section');
  assert.equal(FORMAT_VERSION, 0);
  assert.ok(Object.keys(KINDS).length >= 11);
});

test('parse(serialize(doc)) deep-equals doc', () => {
  const doc = {
    format: FORMAT,
    version: FORMAT_VERSION,
    name: 'Flow test',
    author: 'Scott',
    zone: { a: 5200, b: 5800 },
    features: [
      { id: 'f1', kind: 'berm', s: 5300, side: 'left', height: 1.1, length: 28 },
      { id: 'f2', kind: 'rock', s: 5350, offset: 0, size: 0.4 },
      { id: 'f3', kind: 'drop', s: 5420, height: 0.8 },
      { id: 'f4', kind: 'seesaw', s: 5500 },
      { id: 'f5', kind: 'sign', s: 5290, side: 'right', text: 'SLOW', offset: 1.8 },
    ],
  };

  const text = serialize(doc);
  assert.ok(text.endsWith('\n'), 'serialized JSON ends with newline');
  assert.ok(text.includes('\n  "format": "trailfloat-section"'), 'uses 2-space indent and stable key order');

  const roundTripped = parse(text);
  assert.deepEqual(roundTripped, doc);

  // Sample section on disk also round-trips cleanly.
  const sampleText = fs.readFileSync(new URL('../editor/sample-section.json', import.meta.url), 'utf8');
  const sampleDoc = parse(sampleText);
  assert.deepEqual(parse(serialize(sampleDoc)), sampleDoc);
});

test('parse throws a readable list of every problem', () => {
  assert.throws(() => parse('{ bad json'), /Invalid JSON/);

  const broken = JSON.stringify({
    format: 'wrong',
    version: 99,
    name: 123,
    zone: { a: 600, b: 500 },
    features: [
      { id: 'f1', kind: 'unknownKind', s: 'not-a-number', side: 'up' },
      { id: 'f1', kind: 'berm', s: 550, height: 'tall' },
    ],
  });

  let caught = null;
  try {
    parse(broken);
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof Error);
  assert.match(caught.message, /format/);
  assert.match(caught.message, /version/);
  assert.match(caught.message, /name/);
  assert.match(caught.message, /zone\.a/);
  assert.match(caught.message, /unknownKind/);
  assert.match(caught.message, /duplicated/);
  assert.match(caught.message, /side/);
  assert.match(caught.message, /height/);
});

test('defaults(kind, s) fills every param with its default and a fresh id', () => {
  const ids = new Set();
  for (const [kind, spec] of Object.entries(KINDS)) {
    const f1 = defaults(kind, 120);
    const f2 = defaults(kind, 120);
    assert.equal(f1.kind, kind);
    assert.equal(f1.s, 120);
    assert.notEqual(f1.id, f2.id, 'fresh id per call');
    assert.ok(!ids.has(f1.id));
    ids.add(f1.id);
    if (spec.sides) assert.equal(f1.side, 'left');
    else assert.equal('side' in f1, false);
    for (const [pname, pspec] of Object.entries(spec.params)) {
      assert.equal(f1[pname], pspec.def, `${kind}.${pname} default`);
    }
  }
  const empty = emptyDocument({ a: 100, b: 400 });
  assert.equal(empty.format, FORMAT);
  assert.equal(empty.version, FORMAT_VERSION);
  assert.deepEqual(empty.zone, { a: 100, b: 400 });
  assert.deepEqual(empty.features, []);
});
