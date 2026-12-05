// Pins the editor's reading of the real world (editor/world.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centreLine,
  describeRange,
  featureCounts,
  leftSign,
  nearestTrail,
  pumpCircuits,
  realFeatures,
  sideToSign,
  trailDX,
  trailHeight,
  trailPoint,
  trailX,
} from '../editor/world.js';
import { trailBerms, trailPumps, circuitNearest, CIRCUIT_LAP, CIRCUIT_SHAPE, pumpCircuitAt } from '../src/world/land.js';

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

test('pumpCircuits draws the game\'s own circuit: the first pump track\'s loop, in range, beside the trail', () => {
  // the owner: "I wanted to edit the pump track circle trail near 1332m but it does not show in the editor"
  const [p] = trailPumps(1250, 1520);
  assert.ok(p && p.circuit, 'the first pump track has a circuit');
  const list = pumpCircuits(1250, 1520);
  assert.equal(list.length, 1);
  const c = list[0];
  assert.equal(c.k, p.k);
  assert.equal(c.lap, CIRCUIT_LAP);
  assert.equal(Math.round(c.lap), 86);
  assert.ok(c.bounds.z0 <= 1332 && c.bounds.z1 >= 1332, 'its footprint covers z 1332');
  // every point drawn is on the game's centre line (circuitNearest d 0), off the trail by the circuit's clearance
  const o = {};
  for (const q of c.line) {
    circuitNearest(p.circuit, q.x, q.z, o);
    assert.ok(Math.abs(o.d) < 1e-6, `t ${q.t} on the centre line`);
    assert.ok(Math.abs(nearestTrail(q.x, q.z, {}).d) >= 9.5 - 1e-6, `t ${q.t} keeps clear of the trail`);
    assert.ok(Math.abs(Math.hypot(q.nx, q.nz) - 1) < 1e-9 && q.nx * (q.x - c.centre.x) + q.nz * (q.z - c.centre.z) > 0, 'normal points out of the loop');
  }
  assert.ok(pumpCircuitAt(c.line[10].x, c.line[10].z), 'the game finds the circuit where it is drawn');
  // the side: +1 is left (+x), as the trail's sideToSign
  assert.equal(Math.sign(nearestTrail(c.centre.x, c.centre.z, {}).d), Math.sign(c.side * sideToSign('left')));
  assert.equal(c.rollers.length, 2 * CIRCUIT_SHAPE.rollers);
  assert.equal(c.turns.length, 2);
  assert.ok(c.far > 9.5 && c.far < 60);
  // a range that starts inside the pump zone still finds it; one clear of the footprint does not
  assert.equal(pumpCircuits(1340, 1350).length, 1);
  assert.equal(pumpCircuits(1400, 1500).length, 0);
  assert.equal(pumpCircuits(0, 31200).length, trailPumps(0, 31200).filter((q) => q.circuit).length);
  const real = realFeatures(1250, 1520).filter((f) => f.kind === 'circuit');
  assert.equal(real.length, 1);
  assert.equal(real[0].label, 'Pump circuit (86 m lap)');
});
