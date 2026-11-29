// Which trees cast into the shadowed disc round the camera (util.js castsInto): the sun-direction
// caster rule in CLAUDE.md "Pop-in".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castsInto } from '../src/util.js';

const tan = (deg) => Math.tan((deg * Math.PI) / 180);
// sun in the -z sky, so shadows fall toward +z (down-sun = (0, 1))
const D = [0, 1];

test('a tree up-sun casts into the disc from as far as its shadow is long', () => {
  // a 20 m tree at a 35 degree sun throws 28.6 m of shadow; the disc is 45 m round the origin
  assert.equal(castsInto(0, 0, 45, 0, -70, 20, 0, ...D, tan(35)), true); // 70 - 28.6 = 41.4 < 45
  assert.equal(castsInto(0, 0, 45, 0, -76, 20, 0, ...D, tan(35)), false); // 47.4 > 45
  // at 8.5 degrees the same tree throws 134 m
  assert.equal(castsInto(0, 0, 45, 0, -175, 20, 0, ...D, tan(8.5)), true);
  assert.equal(castsInto(0, 0, 45, 0, -185, 20, 0, ...D, tan(8.5)), false);
});

test('down-sun and beside, only the disc itself counts', () => {
  assert.equal(castsInto(0, 0, 45, 0, 44, 20, 0, ...D, tan(8.5)), true);
  assert.equal(castsInto(0, 0, 45, 0, 46, 20, 0, ...D, tan(8.5)), false); // its shadow falls away from us
  assert.equal(castsInto(0, 0, 45, 46, -30, 20, 0, ...D, tan(8.5)), false);
  assert.equal(castsInto(0, 0, 45, 46, -30, 20, 2, ...D, tan(8.5)), true); // a crown 2 m wide reaches in
});

test('a top below the ground it would shade casts nothing beyond its own footprint', () => {
  assert.equal(castsInto(0, 0, 45, 0, -50, -3, 0, ...D, tan(35)), false);
  assert.equal(castsInto(0, 0, 45, 0, -40, -3, 0, ...D, tan(35)), true);
});
