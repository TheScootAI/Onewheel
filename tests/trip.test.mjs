// The mushroom trip, phase 1: the field (src/world/tripplan.js; docs/features/mushroom-trip.md). The owner: "can you
// add a mushroom field for them to ride through?" ... "the mushrooms should be normal size as they enter it and then as
// it switches to the low poly version they are HUGE mushrooms all around them."
//
// Checked on EVERY trip in the first 80 km, not the first. What is not here: the drawing (groundcover.js and
// mushrooms.js load three and the trees' ez-tree, which plain node cannot): its guarantees are read from the source,
// and the collider hash with the field on and off is measured in the page (docs/features/mushroom-trip.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as L from '../src/world/land.js';
import { trailBrush } from '../src/world/brushplan.js';
import { trailBurns, burnAt } from '../src/world/burnplan.js';
import { trailVistas, trailRollVistas } from '../src/world/vistaplan.js';
import {
  trailTrips, tripZone, tripAt, tripRamp, fieldAt, fieldAlong, tripState, tripMushrooms, mushroomScale, setTripDebug,
  FIELD, FRONT, GROVE, TRIP_LEN, TRIP_SPAN, TRIP_FIRST, TRIP_GROW, MUSH_H, MUSH_CAP, MUSH_CLEAR, FIELD_EDGE, TRACE,
} from '../src/world/tripplan.js';
import { KIND_IDS, featureAt } from '../src/checkpoints.js';
import { FEATURES } from '../src/segments.js';
import { tutorialFieldDef } from '../src/tutorial.js';

const FAR = 80000;
const all = trailTrips(0, FAR);
const name = (t) => `the trip at s ${t.a0.toFixed(0)}`;
const len = (a, b) => {
  let sum = 0;
  for (let s = a; s < b; s += 40) sum += L.trailLength(s, Math.min(b, s + 40));
  return sum;
};
const over = (a, b, x, y) => b > x && a < y;

test('a group is TRIP_SPAN = 24 place slots (a literal: land.js is an import cycle)', () => {
  assert.equal(TRIP_SPAN, 24 * L.PLACE_PERIOD);
});

test('where: the first one about 4 km of trail in (past the first river, before the great lake); then one a group, far apart, each inside its group', () => {
  assert.ok(all.length >= 6, `${all.length} trips in ${FAR / 1000} km of z`);
  const first = all[0];
  assert.ok(first.a0 >= TRIP_FIRST && first.a0 < 3300, `the first at s ${first.a0}`);
  const km = len(0, first.a0) / 1000;
  assert.ok(km > 3.5 && km < 5, `${km.toFixed(2)} km of trail to the first`);
  const river = L.placeAt(6);
  const great = L.placeAt(7);
  assert.equal(river.type, 'river');
  assert.equal(great.type, 'greatlake');
  assert.ok(first.a0 > river.s0 + river.half && first.f1 < great.s0 - 280, 'between the river and the great lake');
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    assert.ok(t.a0 >= t.k * TRIP_SPAN && t.e0 <= (t.k + 1) * TRIP_SPAN, `${name(t)}: inside its group`);
    if (i) assert.ok(t.a0 > all[i - 1].e0 + 4000, `${name(t)}: apart from the one before`);
  }
});

test('the record: FIELD to the gate, the bands FRONT wide, the grove GROVE, the gate to the exit TRIP_LEN, the field mirrored after', () => {
  for (const t of all) {
    const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) < tol, `${name(t)}: ${what} ${got.toFixed(1)} (want ${want})`);
    near(len(t.a0, t.g), FIELD, 2, 'a0 to the gate');
    near(len(t.f0, t.f1), FRONT, 2, 'the entry band');
    near(len(t.g, t.b), GROVE, 2, 'the grove');
    near(len(t.g, t.e), TRIP_LEN, 4, 'the gate to the exit');
    near(len(t.x0, t.x1), FRONT, 2, 'the exit band');
    near(len(t.e, t.e0), FIELD, 2, 'the exit field');
    assert.ok(t.a0 < t.f0 && t.f0 < t.g && t.g < t.f1 && t.f1 < t.b && t.b < t.b1 && t.b1 < t.x0 && t.x0 < t.e && t.e < t.x1 && t.x1 < t.e0, `${name(t)}: in order`);
  }
});

test('the field and its gate stand in green forest: no open land, water, cabin, long bridge, brush run, burn, grand hill or vista', () => {
  for (const t of all) {
    const g60 = t.f1; // (the field and the entry band)
    for (const p of L.trailPlaces(t.a0 - 1000, g60 + 1000)) {
      const r = { mountain: 250, greatlake: 250, sidewinder: p.half, meadow: p.half, cabin: 30, stream: p.half, lake: p.half, river: p.half }[p.type];
      if (r !== undefined) assert.ok(!over(t.a0, g60, p.s0 - r, p.s0 + r), `${name(t)}: on a ${p.type} at ${p.s0.toFixed(0)}`);
    }
    for (const b of L.trailLongBridges(t.a0 - 1000, g60 + 1000)) assert.ok(!over(t.a0, g60, b.a - 30, b.b + 30), `${name(t)}: a long bridge`);
    for (const b of trailBrush(t.a0 - 2000, g60 + 1000)) assert.ok(!over(t.a0, g60, b.a0, b.b0), `${name(t)}: a brush run`);
    for (const b of trailBurns(t.a0 - 2000, g60 + 2000)) assert.ok(!over(t.a0, g60, b.a0, b.b0), `${name(t)}: a burn`);
    for (const h of L.trailGrandHills(0, FAR)) assert.ok(!over(t.a0, g60, h.a, h.b), `${name(t)}: a grand hill`);
    for (const v of trailVistas(t.a0 - 1000, g60 + 1000)) assert.ok(!over(t.a0, g60, v.s, v.foot ?? v.s), `${name(t)}: a vista`);
    for (const v of trailRollVistas(t.a0 - 1000, g60 + 1000)) assert.ok(!over(t.a0, g60, v.s, v.b ?? v.s), `${name(t)}: a long view`);
  }
});

test('deterministic: a fresh copy of the module, asked backwards, lays the same trips', async () => {
  const fresh = await import('../src/world/tripplan.js?fresh=' + Date.now());
  const back = [];
  for (let k = Math.floor(FAR / TRIP_SPAN); k >= 0; k--) back.unshift(...fresh.trailTrips(k * TRIP_SPAN, (k + 1) * TRIP_SPAN));
  assert.deepEqual(back.map((t) => [t.a0, t.g, t.e0]), all.map((t) => [t.a0, t.g, t.e0]));
  const z = all[0].g + 3;
  assert.deepEqual(fresh.tripMushrooms(36, Math.floor(z / 12) * 12, 12), tripMushrooms(36, Math.floor(z / 12) * 12, 12));
});

test('the ramps: tripAt (the look) up through the entry band, 1 in the zone, down through the exit band; tripRamp (the size) up to the gate; 0 outside', () => {
  for (const t of all.slice(0, 3)) { // (the second and third have a burn in their zone)
    let last = -1;
    for (let z = t.a0 - 50; z <= t.f1 + 10; z += 1) {
      const v = tripAt(z);
      assert.ok(v >= last - 1e-12 && v >= 0 && v <= 1, `${name(t)}: tripAt at ${z}`);
      last = v;
    }
    assert.equal(tripAt(t.f0 - 0.5), 0);
    assert.equal(tripAt((t.f1 + t.x0) / 2), 1);
    assert.equal(tripAt(t.x1 + 0.5), 0);
    for (let z = t.x0, l = 1; z <= t.x1; z += 1) {
      const v = tripAt(z);
      assert.ok(v <= l + 1e-12, `${name(t)}: down at ${z}`);
      l = v;
    }
    last = -1;
    for (let z = t.a0 - 10; z <= t.g + 10; z += 1) {
      const v = tripRamp(z);
      assert.ok(v >= last - 1e-12, `${name(t)}: tripRamp at ${z}`);
      last = v;
    }
    assert.equal(tripRamp(t.a0 - 1), 0);
    assert.equal(tripRamp(t.g + 1), 1);
    assert.equal(tripRamp(t.e0 + 1), 0);
    assert.equal(mushroomScale(t.a0), 1);
    assert.equal(mushroomScale((t.g + t.e) / 2), TRIP_GROW);
    // the field: thickest from the gate through the grove, a trace in the zone, nothing past FIELD_EDGE (and its wobble)
    assert.equal(fieldAlong((t.g + t.b) / 2), 1);
    assert.equal(fieldAlong((t.b1 + t.x0) / 2), TRACE);
    for (let z = t.a0; z < t.e0; z += 7) {
      const x = L.trailX(z);
      const out = (FIELD_EDGE + 15) * Math.hypot(1, L.trailDX(z)); // (across the trail: past the edge and its wobble)
      assert.ok(fieldAt(x, z) <= 1 && fieldAt(x, z) >= 0);
      assert.equal(fieldAt(x + out, z), 0, `beyond the edge at ${z}`);
      assert.equal(fieldAt(x - out, z), 0, `beyond the edge at ${z}`);
    }
    assert.equal(fieldAt(L.trailX(t.a0 - 1), t.a0 - 1), 0);
    for (const b of trailBurns(t.a0 - 2000, t.e0 + 2000)) if (b.b0 > t.a0 && b.a0 < t.e0) for (let z = b.a; z < b.b; z += 9) assert.equal(fieldAt(L.trailX(z), z), 0, `no mushrooms on the char at ${z}`);
    assert.equal(fieldAt(L.trailX(t.e0 + 1), t.e0 + 1), 0);
    assert.equal(tripState((t.g + t.b) / 2).phase, 'grove');
    assert.equal(tripState(t.a0 - 5).phase, 'out');
  }
});

test('the mushrooms: off the tread at their own size (cap edge MUSH_CLEAR clear), 8 to 40 cm, growing toward the gate, in their cell', () => {
  for (const t of all.slice(0, 2)) {
    let near = 0;
    let n = 0;
    const early = [];
    const late = [];
    for (let cz = Math.floor(t.a0 / 12) - 1; cz <= Math.floor(t.b / 12); cz++) {
      for (let cx = Math.floor((L.trailX(cz * 12) - 60) / 12); cx <= Math.floor((L.trailX(cz * 12) + 60) / 12); cx++) {
        for (const m of tripMushrooms(cx * 12, cz * 12, 12)) {
          n++;
          assert.ok(m.x >= cx * 12 && m.x < cx * 12 + 12 && m.z >= cz * 12 && m.z < cz * 12 + 12, 'in its cell');
          assert.ok(m.h >= MUSH_H[0] - 1e-9 && m.h <= MUSH_H[1] * TRIP_GROW + 1e-9, `${m.h.toFixed(3)} m`);
          const nt = {};
          const room = L.dirtDistance(m.x, m.z, L.nearestTrail(m.x, m.z, nt)) - L.TRAIL_HALF_WIDTH - MUSH_CAP[m.kind] * m.h;
          assert.ok(room >= MUSH_CLEAR - 1e-9, `a cap ${room.toFixed(3)} m off the tread at ${m.z.toFixed(1)}`);
          if (room < 0.6) near++;
          if (m.z < t.a0 + 40) early.push(m.h);
          if (m.z > t.g) late.push(m.h);
        }
      }
    }
    assert.ok(n > 2000, `${name(t)}: ${n} mushrooms from a0 to the grove's end`);
    assert.ok(near > 50, `${name(t)}: ${near} right beside the tread (the camera sees them pass)`);
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(mean(late) > 1.5 * mean(early), `${name(t)}: bigger by the gate (${mean(early).toFixed(3)} -> ${mean(late).toFixed(3)} m)`);
    assert.ok(late.length > 4 * early.length, `${name(t)}: thicker by the gate`);
  }
  // ?tripscale previews a bigger ramp; still clear of the tread at the bigger size
  const t = all[0];
  for (const m of tripMushrooms(Math.floor(L.trailX(t.g + 20) / 12) * 12, Math.floor((t.g + 20) / 12) * 12, 12, { grow: 30 })) {
    const room = L.dirtDistance(m.x, m.z, L.nearestTrail(m.x, m.z, {})) - L.TRAIL_HALF_WIDTH - MUSH_CAP[m.kind] * m.h;
    assert.ok(room >= MUSH_CLEAR - 1e-9);
  }
  assert.deepEqual(tripMushrooms(0, 600, 12), [], 'none where there is no field');
});

test('never in the tutorial, never with an editor section; ?trip=1 lays one at the start, ?trip=0 none', () => {
  const t = all[0];
  const z = (t.g + t.b) / 2;
  L.setTutorialField(tutorialFieldDef());
  try {
    assert.equal(tripZone(z), null);
    assert.deepEqual(trailTrips(0, FAR), []);
    assert.equal(fieldAt(L.trailX(z), z), 0);
    assert.equal(tripAt(z), 0);
  } finally {
    L.setTutorialField(null);
  }
  const doc = JSON.parse(readFileSync(new URL('./fixtures/section-features.json', import.meta.url), 'utf8'));
  L.setSection(doc);
  try {
    assert.equal(tripZone(z), null);
    assert.deepEqual(trailTrips(0, FAR), []);
  } finally {
    L.setSection(null);
  }
  assert.equal(tripZone(z), t);
  setTripDebug({ at: 140 });
  try {
    const got = trailTrips(0, FAR);
    assert.equal(got.length, 1);
    assert.equal(got[0].a0, 140);
    assert.ok(fieldAt(L.trailX(got[0].g + 10), got[0].g + 10) > 0.9);
    assert.equal(tripZone(z), null, 'the world\'s own are replaced');
    setTripDebug('off');
    assert.deepEqual(trailTrips(0, FAR), []);
  } finally {
    setTripDebug(null);
  }
  assert.equal(trailTrips(0, FAR).length, all.length);
});

test('nothing in the world reads it, and it reads records only: no feature, collider or ground can move', () => {
  const src = new URL('../src/', import.meta.url);
  const users = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(new URL(e.name + '/', dir));
      else if (e.name.endsWith('.js') && e.name !== 'tripplan.js' && /from '[./]*(world\/)?tripplan\.js'/.test(readFileSync(new URL(e.name, dir), 'utf8'))) users.push(e.name);
    }
  };
  walk(src);
  assert.deepEqual(users.sort(), ['checkpoints.js', 'fauna.js', 'groundcover.js', 'main.js', 'mushrooms.js', 'segments.js']); // (fauna.js: the animals' mood on the trip, never a spawn of faunaBetween's: tests/tripfauna.test.mjs)
  const code = readFileSync(new URL('world/tripplan.js', src), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const word of ['groundHeight', 'surfaceHeight', 'treeDensity', 'trailObstacles', 'landmark', 'trailSkills', 'Sign', "from 'three'", 'document', 'localStorage']) assert.ok(!code.includes(word), `tripplan.js reads ${word}`);
  // groundcover.js: the field's block draws from its own numbers and adds nothing a body can hit
  const gc = readFileSync(new URL('world/groundcover.js', src), 'utf8');
  const block = gc.slice(gc.indexOf('    if (trip) {'), gc.indexOf('    if (V.fern) {'));
  assert.ok(block.includes('tripMushrooms') && block.length < 1200, 'found the block');
  for (const word of ['rng()', 'solids', 'tops']) assert.ok(!block.includes(word), `the field's block uses ${word}`);
  // the plants it takes the place of go by a hash of where, as the burn's do (no draw from rng)
  assert.match(gc, /trip && hash2i\(Math\.floor\(v\.x \* 32\), Math\.floor\(v\.z \* 32\), 9917\)/);
});

test('Start at "Mushroom trip", a segment over its field, and tools/where.mjs trip', () => {
  assert.ok(KIND_IDS.includes('trip'));
  assert.equal(featureAt('trip', 0), all[0].a0);
  assert.equal(featureAt('trip', 1), all[1].a0);
  const seg = FEATURES.find((f) => f.kind === 'trip');
  assert.deepEqual(seg.span(all[0]), [all[0].a0, all[0].b]);
  const out = execFileSync(process.execPath, [new URL('../tools/where.mjs', import.meta.url).pathname, 'trip'], { encoding: 'utf8' });
  assert.match(out, /trailTrips\(0, 31200\): 3 /);
});
