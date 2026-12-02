// Pins the editor's reading of the real world (editor/world.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centreLine,
  describeRange,
  featureCounts,
  leftSign,
  nearestTrail,
  realFeatures,
  sideToSign,
  trailDX,
  trailHeight,
  trailPoint,
  trailX,
} from '../editor/world.js';
import { trailBerms } from '../src/world/land.js';

test('leftSign agrees with the real trailX and the physics.js sign convention', () => {
  // physics.js header: heading = (sin yaw, 0, cos yaw), +Z nose, +Y up, +X left of nose.
  assert.equal(leftSign(), 1);
  assert.equal(sideToSign('left'), 1);
  assert.equal(sideToSign('right'), -1);

  // Offsetting to the left (+1.5 m) must land on the +d side of nearestTrail.
  const out = { s: 0, d: 0 };
  const pLeft = trailPoint(200, 1.5);
  nearestTrail(pLeft.x, pLeft.z, out);
  assert.ok(out.d > 1.2 && out.d < 1.8, `expected left offset d ≈ +1.5, got ${out.d}`);

  const pRight = trailPoint(200, -1.5);
  nearestTrail(pRight.x, pRight.z, out);
  assert.ok(out.d < -1.2 && out.d > -1.8, `expected right offset d ≈ -1.5, got ${out.d}`);

  // Verify against real berms from land.js:
  // A left-hand bend turns toward +x (dx increases across the apex), so its outside wall is on -x (right, outside === -1).
  // A right-hand bend turns toward -x (dx decreases across the apex), so its outside wall is on +x (left, outside === +1).
  const berms = trailBerms(0, 1000, []);
  const leftBerm = berms.find((b) => b.dir === 'left');
  const rightBerm = berms.find((b) => b.dir === 'right');
  assert.ok(leftBerm && rightBerm, 'expected both left and right berms in z 0..1000');
  assert.equal(leftBerm.outside, -leftSign());
  assert.equal(rightBerm.outside, leftSign());
  assert.ok(trailDX(leftBerm.apex + 2) > trailDX(leftBerm.apex - 2), 'left bend increases trailDX (+x)');
  assert.ok(trailDX(rightBerm.apex + 2) < trailDX(rightBerm.apex - 2), 'right bend decreases trailDX (-x)');
});

test('centreLine samples are monotone in z and match trailX', () => {
  const pts = centreLine(100, 350, 5);
  assert.ok(pts.length >= 51);
  assert.equal(pts[0].z, 100);
  assert.equal(pts[pts.length - 1].z, 350);
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) assert.ok(pts[i].z > pts[i - 1].z, 'z must be strictly increasing');
    assert.equal(pts[i].x, trailX(pts[i].z));
    assert.equal(pts[i].h, trailHeight(pts[i].z));
    assert.ok(Number.isFinite(pts[i].dx));
  }
});

test('realFeatures returns the game lists for a range, each with kind and s', () => {
  const list = realFeatures(0, 1000);
  assert.ok(Array.isArray(list) && list.length > 0);
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    assert.equal(typeof f.kind, 'string');
    assert.ok(Number.isFinite(f.s), `feature ${f.kind} must have finite s`);
    assert.ok(Number.isFinite(f.s0) && Number.isFinite(f.s1) && f.s0 <= f.s1, `feature ${f.kind} must have finite ordered footprint`);
    assert.equal(typeof f.label, 'string');
    assert.ok(f.data && typeof f.data === 'object');
    if (i > 0) assert.ok(f.s >= list[i - 1].s, 'realFeatures sorted by s');
  }
  const counts = featureCounts(0, 1000);
  assert.ok(counts.berm >= 5, 'z 0..1000 contains flow section berms');
  assert.equal(counts.flow, 1, 'z 0..1000 contains flow section 1');

  const summary = describeRange(0, 600);
  assert.ok(summary.includes('z 0-600'));
  assert.ok(summary.includes('berm'));
});
