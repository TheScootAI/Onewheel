// The Redwood Shores buildings (land.js redwoodBuildings, built by structures.js buildCity):
// what the satellite view shows along the real loop, placed where it belongs — the Oracle
// towers across the lagoon, houses behind the slough shores, the library, the EA slabs,
// the Radio Point masts and Shore Dogs fence, the Twin Dolphin hotel and the Pacific
// Shores offices. Held here: what stands in which slot, on which shore, clear of the tread
// and out of the water, on a level pad, and the same list every time it is asked for.
// (The course is set once per process, so this is a file of its own, like the course test.)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/world/land.js';

L.setCourse('redwood');

const { buildingDistance, groundHeight, nearestTrail, placeAt, trailBuildings, waterAt, TRAIL_HALF_WIDTH } = L;

const ALL = trailBuildings(0, 5200);
const inSlot = (k, kind) => ALL.filter((b) => b.k === k && (kind === undefined || b.kind === kind));
const nt = { s: 0, d: 0 };
/** The footprint's test points: the centre, the corners and the edge midpoints (rim points for a round building). */
const footprint = (b) => {
  const pts = [[b.x, b.z]];
  if (b.r !== undefined && b.kind !== 'mast') {
    for (let i = 0; i < 8; i++) pts.push([b.x + Math.cos((i * Math.PI) / 4) * b.r, b.z + Math.sin((i * Math.PI) / 4) * b.r]);
  } else if (b.kind !== 'mast') {
    const sn = Math.sin(b.yaw);
    const cs = Math.cos(b.yaw);
    for (const lx of [-b.w / 2, 0, b.w / 2]) for (const lz of [-b.d / 2, 0, b.d / 2]) pts.push([b.x + lx * cs + lz * sn, b.z - lx * sn + lz * cs]);
  }
  return pts;
};

test('the satellite view, slot by slot: towers at the campus, houses on the sloughs, nothing on the Bay', () => {
  // the Oracle campus: six glass towers ring the lagoon's far shore (three in slot 1,
  // three in slot 8), and one more stands on the land side at the campus itself
  const farTowers = ALL.filter((b) => b.kind === 'tower' && b.shore === 'far');
  assert.equal(farTowers.length, 6);
  assert.equal(inSlot(1, 'tower').length, 3);
  assert.equal(inSlot(8, 'tower').length, 4); // three across the water, one behind the trail
  assert.ok(farTowers.every((b) => b.h >= 28 && b.h <= 48 && b.r >= 11 && b.r <= 14), 'towers at campus scale');
  // houses behind the trail on both Belmont Slough shores
  assert.ok(inSlot(2, 'house').length >= 5 && inSlot(2, 'house').every((b) => b.shore === 'land'));
  assert.ok(inSlot(4, 'house').length >= 4 && inSlot(4, 'house').every((b) => b.shore === 'land'));
  // the library on the south shore: one low, wide block on the land side
  assert.equal(inSlot(4, 'library').length, 1);
  assert.equal(inSlot(4, 'library')[0].shore, 'land');
  assert.ok(inSlot(4, 'library')[0].w >= 38 && inSlot(4, 'library')[0].h <= 9);
  // the lagoon: waterfront houses and their docks across the water, EA's slabs behind
  assert.ok(inSlot(5, 'house').length >= 5 && inSlot(5, 'house').every((b) => b.shore === 'far'));
  assert.equal(inSlot(5, 'dock').length, inSlot(5, 'house').length);
  assert.equal(inSlot(5, 'office').length, 3);
  assert.ok(inSlot(5, 'office').every((b) => b.shore === 'land'));
  // Radio Point: three tall masts and the Shore Dogs fence, both on the land side
  assert.equal(inSlot(6, 'mast').length, 3);
  assert.ok(inSlot(6, 'mast').every((b) => b.shore === 'land' && b.h >= 60 && b.h <= 80));
  assert.equal(inSlot(6, 'fence').length, 1);
  assert.equal(inSlot(6, 'fence')[0].shore, 'land');
  // Steinberger Slough: the hotel on the land side, the Pacific Shores offices across
  assert.equal(inSlot(7, 'hotel').length, 1);
  assert.equal(inSlot(7, 'hotel')[0].shore, 'land');
  assert.ok(inSlot(7, 'hotel')[0].h >= 25 && inSlot(7, 'hotel')[0].h <= 29);
  assert.equal(inSlot(7, 'office').length, 4);
  assert.ok(inSlot(7, 'office').every((b) => b.shore === 'far'));
  // the Bay levee is open marsh in the real world too: nothing built on slot 3
  assert.equal(inSlot(3).length, 0);
  // and nothing stands outside the zone
  assert.ok(ALL.every((b) => b.k >= 1 && b.k <= 8));
  assert.equal(trailBuildings(5200, 20000).length, 0);
});

test('no footprint touches the tread or the water, and every building stands on its pad', () => {
  for (const b of ALL) {
    const p = placeAt(b.k);
    if (b.kind === 'dock') {
      // a dock is the one thing that belongs over the water: its deck base rides above it
      assert.ok(waterAt(b.x, b.z) < -1, `slot ${b.k} dock: over the water`);
      assert.ok(b.base > p.water && b.base < p.water + 0.6, `slot ${b.k} dock: just over the surface`);
      continue;
    }
    for (const [x, z] of footprint(b)) {
      assert.ok(Math.abs(nearestTrail(x, z, nt).d) > TRAIL_HALF_WIDTH + 0.9, `slot ${b.k} ${b.kind}: a footprint point on the tread`);
      assert.ok(waterAt(x, z) > 0.5, `slot ${b.k} ${b.kind}: a footprint point in the ${p.waterName}`);
    }
    // the pad land.js levels for it in groundHeight: the ground at its centre is the zone's level
    assert.ok(Math.abs(groundHeight(b.x, b.z) - p.level) < 0.05, `slot ${b.k} ${b.kind}: off its pad`);
    assert.ok(buildingDistance(b.x, b.z) < 0, `slot ${b.k} ${b.kind}: inside its own footprint`);
  }
  assert.equal(buildingDistance(0, -1000), Infinity); // nothing before the zone (and no place there)
});

test('the same buildings every time, however the list is asked for', () => {
  assert.deepEqual(trailBuildings(0, 5200), ALL);
  assert.deepEqual(trailBuildings(1000, 3000), ALL.filter((b) => b.k >= 2 && b.k <= 5));
  assert.deepEqual(trailBuildings(0, 5200), trailBuildings(0, 5200));
});
