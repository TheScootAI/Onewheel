// Straights (land.js "Straights", tools/straights.mjs): the owner, "there are a few long stretches that are
// straight and kinda boring", then "I like 1 and 2.  Add some of those humps we have here and there, a couple of
// rocks and roots as well.  and then bend a few". The long straights are the great lakes' rides; their level shore
// now swells, has the trail's own rollers and a few rocks and roots. docs/features/straights.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, STEP_MAX } from '../src/rider/physics.js';
import { baseTrailHeight, baseTrailObstacles, trailGreatLakes, trailBerms, trailSigns, trailLength, waterAt, trailX, placeAt, PLACE_PERIOD } from '../src/world/land.js';
import { trailTrips } from '../src/world/tripplan.js';
import { findStraights } from '../tools/straights.mjs';
import { autopilotSteer, autopilotThrottle, cruise, DT, MPH } from './helpers.mjs';

const LAKES = trailGreatLakes(0, 80000);
const TRIPS = trailTrips(0, 80000);
const inTrip = (s, pad = 0) => TRIPS.some((t) => s > t.a0 - pad && s < t.e0 + pad);

test('the long straights are the great lakes, the long bridge and the grand hill: no ordinary trail', () => {
  const list = findStraights(0, 31200);
  assert.equal(list.length, 7, list.map((s) => s.a).join(', '));
  const kinds = list.map((st) => placeAt(Math.round((st.a + st.b) / 2 / PLACE_PERIOD))?.type);
  assert.deepEqual(kinds.filter((k) => k === 'greatlake').length, 5, kinds.join(', '));
  for (const st of list) assert.ok(st.length >= 300 && st.radius >= 30);
});

test('every lake shore swells and has rollers: up only from the level, 0.8 m over the water', () => {
  for (const l of LAKES) {
    let lo = Infinity;
    let hi = -Infinity;
    let crests = 0;
    let prev = -Infinity;
    let rising = false;
    for (let s = l.s0 - 120; s <= l.s0 + 120; s += 0.5) {
      const h = baseTrailHeight(s);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      if (rising && h < prev - 1e-4) crests++;
      if (h > prev + 1e-4) rising = true;
      else if (h < prev - 1e-4) rising = false;
      prev = h;
    }
    assert.ok(Math.abs(lo - l.water - 0.8) < 0.1, `lake at ${l.s0}: the tread's lowest is ${(lo - l.water).toFixed(2)} m over the water`);
    assert.ok(hi - lo > 0.4 && hi - lo < 1.16, `lake at ${l.s0}: the shore rises ${(hi - lo).toFixed(2)} m`);
    assert.ok(crests >= 6, `lake at ${l.s0}: ${crests} crests on the shore`);
  }
});

test('the riding surface never steps along a lake shore', () => {
  for (const l of LAKES.slice(0, 5)) {
    let worst = 0;
    for (let s = l.s0 - 150; s < l.s0 + 150; s += 0.25) worst = Math.max(worst, Math.abs(baseTrailHeight(s + 0.25) - baseTrailHeight(s)));
    assert.ok(worst < STEP_MAX / 4, `lake at ${l.s0}: ${worst.toFixed(3)} m in 0.25 m`);
  }
});

test('a couple of rocks and roots on every shore: off the beach, the dock, a trip and each other', () => {
  for (const l of LAKES) {
    const obs = baseTrailObstacles(l.s0 - 125, l.s0 + 125);
    assert.ok(obs.length >= 2 && obs.length <= 6, `lake at ${l.s0}: ${obs.length} on the shore`);
    assert.ok(obs.some((o) => o.type === 'root') && obs.some((o) => o.type === 'rock'), `lake at ${l.s0}: ${obs.map((o) => o.type).join(', ')}`);
    for (const o of obs) {
      assert.ok(Math.abs(o.s - l.s0) > 30, `lake at ${l.s0}: one on the beach at ${(o.s - l.s0).toFixed(0)}`);
      assert.ok(Math.abs(o.s - l.dock.s) > 10, `lake at ${l.s0}: one at the dock's foot`);
      assert.ok(!inTrip(o.s, 10), `lake at ${l.s0}: one in a mushroom trip at ${o.s.toFixed(0)}`);
      assert.ok(waterAt(o.x, o.z) > 5, `lake at ${l.s0}: one by the water`);
    }
  }
});

test('nothing of the straights reaches into a mushroom trip, and no lake has a berm or a sign by its shore', () => {
  for (const l of LAKES) {
    for (let s = l.s0 - 250; s < l.s0 + 250; s += 1) {
      if (!inTrip(s, 1)) continue;
      // a trip ends 114 m before the lake after it: its tread there is the plain lake approach (no lift from the straights)
      assert.ok(s < l.s0 - 100, `lake at ${l.s0}: trip at ${(s - l.s0).toFixed(0)}`);
    }
    assert.equal(trailSigns(l.s0 - 150, l.s0 + 150).length, 0, `lake at ${l.s0}: a sign`);
    assert.equal(trailBerms(l.s0 - 150, l.s0 + 150).length, 0, `lake at ${l.s0}: a berm`);
  }
  assert.ok(TRIPS.length >= 3);
});

test('the autopilot rides every shore at 17 mph with the rocks and roots on: no fall, no speed wobble', () => {
  for (const l of LAKES.slice(0, 5)) {
    const sim = new BoardSim([], l.s0 - 170);
    const thr = cruise(17 / MPH);
    let wob = 0;
    let t = 0;
    for (; t < 90 && sim.z < l.s0 + 160; t += DT) {
      sim.step(DT, { thr: autopilotThrottle(sim, thr(sim)), steer: autopilotSteer(sim) });
      assert.equal(sim.crashed, false, `lake at ${l.s0}: ${sim.crashCause} at ${(sim.z - l.s0).toFixed(0)}`);
      wob = Math.max(wob, sim.swA);
    }
    assert.ok(sim.z >= l.s0 + 160, `lake at ${l.s0}: got to ${(sim.z - l.s0).toFixed(0)}`);
    assert.equal(wob, 0, `lake at ${l.s0}: a speed wobble`);
    assert.ok(Math.abs(sim.x - trailX(sim.z)) < 1.5);
  }
  assert.ok(trailLength(0, 31200) > 43000);
});
