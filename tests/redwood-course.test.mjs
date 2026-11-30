// The Redwood Shores ride (the title screen's "Ride" pick; land.js setCourse('redwood')): the
// Bay Trail round the sloughs and the lagoon at Redwood City, laid over the first eight slots
// of the place rotation, then the endless trail again. The course is set once, before anything
// samples the world, which is why this is a file of its own (node --test runs each file in its
// own process); the design is held to the real loop in docs/features/redwood-shores.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/world/land.js';

L.setCourse('redwood');

const { BoardSim } = await import('../src/rider/physics.js');
const { RW_SEGMENTS, RW_LENGTH, RW_GAIN } = await import('../src/world/redwood.js');
const { cruise, ride } = await import('./helpers.mjs');
const { getCourse, groundHeight, placeAt, setCourse, surfaceHeight, trailHeading, trailHeight, trailLength, trailPlaces, trailSteepDrops, trailX, tutorialSigns, waterAt, PLACE_PERIOD } = L;

const first = placeAt(1);
const last = placeAt(8);
const zoneEnd = last.s0 + last.half; // the end of the last segment (4420)

test('the ride is eight Redwood Shores segments in the real loop order, then the endless trail again', () => {
  assert.equal(getCourse(), 'redwood');
  assert.equal(RW_LENGTH, 11400); // the real loop, held here so the docs cannot drift from it
  assert.equal(RW_GAIN, 19);
  for (let k = 1; k <= 8; k++) {
    const p = placeAt(k);
    const seg = RW_SEGMENTS[k - 1];
    assert.equal(p.type, 'redwood', `slot ${k}`);
    assert.equal(p.s0, k * PLACE_PERIOD, `slot ${k} has no jitter: the segments join end to end`);
    assert.equal(p.seg, seg.name, `slot ${k}`);
    assert.equal(p.waterName, seg.water, `slot ${k}`);
    assert.equal(p.side, seg.side, `slot ${k}`);
    assert.equal(p.width, seg.width, `slot ${k}`);
    assert.equal(p.depth, seg.depth, `slot ${k}`);
  }
  // slot 7 is a segment, NOT the great lake that takes that slot on the endless trail, and
  // slot 2 is NOT a mountain: no zigzag, the tread there is the plain wander (see flatness below)
  assert.equal(placeAt(7).type, 'redwood');
  assert.equal(placeAt(2).type, 'redwood');
  // slot 9 is back to the ordinary rotation: PLACE_ORDER[(9 - 1) % 6] = 'stream' (and the
  // Sidewinder that takes slots 8 and 9 on the endless trail is skipped on this course)
  assert.equal(placeAt(9).type, 'stream');
  assert.equal(placeAt(10).type, 'lake');
  assert.deepEqual(trailPlaces(0, 5200).filter((p) => p.type === 'redwood').map((p) => p.k), [1, 2, 3, 4, 5, 6, 7, 8]);
  // the start line (main.js starts the rider at `head`) is at 280, on the run-in to the first shore
  assert.equal(first.head, 280);
  // the stretch before it is untouched: the tutorial signs stand where they do on the endless trail
  const tut = tutorialSigns();
  assert.equal(tut.length, 4);
  assert.ok(tut.every((s) => s.s < 130));
});

test('the course cannot change once the world has been sampled', () => {
  assert.throws(() => setCourse('endless'), /already been sampled/);
  assert.doesNotThrow(() => setCourse('redwood'));
  assert.equal(getCourse(), 'redwood');
});

test('it is flat all the way: one level for the whole zone, at reduced scale', () => {
  // measured: 0.00 m of range over the zone (one level, taken over at its ends), and 4,695 m
  // of trail from the start line to the end of the last segment against the real 11,400 m
  let lo = Infinity;
  let hi = -Infinity;
  for (let s = first.head; s <= zoneEnd; s += 2) {
    const h = trailHeight(s);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  assert.ok(hi - lo < 8, `the tread ranges ${(hi - lo).toFixed(2)} m over the zone (the real loop gains ${RW_GAIN} m in all)`);
  let len = 0;
  for (let s = first.head; s < zoneEnd; s += 10) len += trailLength(s, Math.min(s + 10, zoneEnd));
  assert.ok(len > 4000 && len < 5200, `${len.toFixed(0)} m of built trail`);
  assert.ok(len < RW_LENGTH / 2, 'built at reduced scale, as documented');
  // no step in the riding surface anywhere along the zone (the board treats a step as a launch)
  let step = 0;
  for (let s = first.head; s < zoneEnd; s += 0.1) step = Math.max(step, Math.abs(surfaceHeight(trailX(s + 0.1), s + 0.1) - surfaceHeight(trailX(s), s)) / Math.hypot(0.1, trailX(s + 0.1) - trailX(s)));
  assert.ok(step < 0.3, `the surface rises ${step.toFixed(2)} m a metre of trail`);
  // and nothing on the tread: no steep drops inside the zone
  assert.equal(trailSteepDrops(first.head, zoneEnd).length, 0);
});

test('each segment runs beside its water: in it on the water side, dry on the land side, the tread never in it', () => {
  for (let k = 1; k <= 8; k++) {
    const p = placeAt(k);
    const h = trailHeading(p.s0);
    const at = (d) => [trailX(p.s0) + Math.cos(h) * d * p.side, p.s0 - Math.sin(h) * d * p.side]; // d signed toward the water
    const inWater = at(p.gap + 10);
    assert.ok(waterAt(...inWater) < 0, `${p.seg}: ${waterAt(...inWater).toFixed(1)} m from the shore on the water side`);
    assert.ok(waterAt(...at(-(p.gap + 10))) > 5, `${p.seg}: the land side is dry`);
    assert.ok(waterAt(trailX(p.s0), p.s0) > 5, `${p.seg}: the tread stays out of the ${p.waterName}`);
    assert.ok(groundHeight(...inWater) < p.water, `${p.seg}: the bed is under the water`);
    // one tidal level all round: every segment's water is the zone's level less 0.8 m
    assert.equal(p.water, first.water, `${p.seg}: one water level for the whole zone`);
    assert.equal(p.level, first.level, `${p.seg}: one tread level for the whole zone`);
  }
});

test('the autopilot rides from the start line through the first two segments at 7 m/s without crashing', () => {
  const r = ride({ start: first.head, seconds: 400, throttle: cruise(7) });
  assert.equal(r.crashedAt, null, r.sim.crashCause);
  assert.ok(r.sim.z > placeAt(3).s0, `only got to ${r.sim.z.toFixed(0)}: not through the first two segments`);
});
