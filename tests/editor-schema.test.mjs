// Pins the section file format (editor/schema.js). Replace each todo with a real test as you implement step 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, FORMAT_VERSION, KINDS } from '../editor/schema.js';

test('format constants', () => {
  assert.equal(FORMAT, 'trailfloat-section');
  assert.equal(FORMAT_VERSION, 0);
  assert.ok(Object.keys(KINDS).length >= 5);
});
test.todo('parse(serialize(doc)) deep-equals doc');
test.todo('parse throws a readable list of every problem');
test.todo('defaults(kind, s) fills every param with its default and a fresh id');
