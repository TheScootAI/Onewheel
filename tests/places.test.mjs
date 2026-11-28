// Places to arrive at: meadows and lakes (streams, a river and cabins to come).
// The owner asked for "more things to explore ... just an adventure".
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim } from '../src/rider/physics.js';
import { groundHeight, placeAt, trailHeight, trailHeading, trailPlaces, trailX, treeDensity, waterAt, PLACE_PERIOD } from '../src/world/land.js';
import { cruise, ride, DT } from './helpers.mjs';

const PLACES = trailPlaces(0, 12000);
const lakes = PLACES.filter((p) => p.type === 'lake');
const meadows = PLACES.filter((p) => p.type === 'meadow');

test('there is somewhere to arrive at every few hundred metres, and the start is plain forest', () => {
  assert.equal(placeAt(0), null);
  assert.ok(PLACES[0].s0 > 300 && PLACES[0].s0 < 700, `first place at ${PLACES[0].s0.toFixed(0)} m`);
  for (let i = 1; i < PLACES.length; i++) {
    const gap = PLACES[i].s0 - PLACES[i - 1].s0;
    assert.ok(gap > PLACE_PERIOD - 70 && gap < PLACE_PERIOD + 70, `gap ${gap.toFixed(0)} m`);
  }
  assert.ok(lakes.length >= 5 && meadows.length >= 5);
});

test('a meadow is open ground either side of the trail', () => {
  for (const m of meadows) {
    let open = 0;
    let n = 0;
    for (let s = m.s0 - m.half * 0.8; s <= m.s0 + m.half * 0.8; s += 10) {
      for (const d of [-40, -15, 15, 40]) {
        if (treeDensity(trailX(s) + d, s) < 0.05) open++;
        n++;
      }
    }
    assert.ok(open / n > 0.95, `meadow at ${m.s0.toFixed(0)}: ${Math.round((100 * open) / n)}% open`);
  }
});

test('a lake lies beside the trail: level tread, water a few metres off, never across it', () => {
  for (const l of lakes) {
    let nearest = Infinity;
    let lo = Infinity;
    let hi = -Infinity;
    for (let s = l.s0 - l.half; s <= l.s0 + l.half; s += 1) {
      nearest = Math.min(nearest, waterAt(trailX(s), s));
      lo = Math.min(lo, trailHeight(s));
      hi = Math.max(hi, trailHeight(s));
    }
    assert.ok(nearest > 5 && nearest < 7, `the tread stays ${nearest.toFixed(1)} m from the water`);
    assert.ok(hi - lo < 0.15, `the tread varies ${(hi - lo).toFixed(2)} m along the shore`);
    assert.ok(lo - l.water > 0.6 && lo - l.water < 1.1, `tread ${(lo - l.water).toFixed(2)} m above the water`);
    // out in the middle the bed is under water; on the far bank the ground is above it
    const h = trailHeading(l.s0);
    const at = (d) => [trailX(l.s0) + Math.cos(h) * d * l.side, l.s0 - Math.sin(h) * d * l.side];
    const mid = at(l.gap + 12);
    assert.ok(waterAt(...mid) < -3 && groundHeight(...mid) < l.water - 1, 'deep water in the middle');
    // the ground never steps where the lake's influence ends, and the water is never perched above its surroundings
    for (let d = -60; d <= 110; d += 2) {
      const [x, z] = at(d);
      const sd = waterAt(x, z);
      if (sd > 0 && sd < 6) assert.ok(groundHeight(x, z) > l.water - 0.4, `ground ${(groundHeight(x, z) - l.water).toFixed(2)} m against the water at ${sd.toFixed(1)} m from the shore`);
      assert.ok(Math.abs(groundHeight(x, z) - groundHeight(x + 0.5, z)) < 1.2);
    }
  }
});

test('riding into a lake is a wipe-out; riding along its shore is not', () => {
  const l = lakes[0];
  const along = ride({ start: l.s0 - l.half - 30, seconds: 40, throttle: cruise(7) });
  assert.equal(along.crashedAt, null, along.sim.crashCause);
  assert.ok(along.sim.z > l.s0 + l.half, 'rode the whole shore');

  const sim = new BoardSim([], l.s0);
  let cause = '';
  sim.onCrash = (c) => (cause = c);
  // turn toward the water and go
  for (let t = 0; t < 12 && !sim.crashed; t += DT) sim.step(DT, { thr: 0.6, steer: l.side > 0 ? -1 : 1 });
  // steer > 0 turns right, which is -x; the lake is on side `side` (+1 = +x)
  assert.equal(cause, 'water');
  assert.ok(waterAt(sim.x, sim.z) < 0, 'and the board is in the water');
});
