// Wildlife on the mushroom trip (src/world/fauna.js "The mushroom trip"; docs/features/wildlife.md "On the trip").
// The owner (2026-12-08): "When they are on their trip there should be more animals and they should run along sise of
// them rather than away from them.  It is a good vibe trip!"; then "And it needs like 10x the animals running along with us."
// The trip is found through fauna.js's own door (tripMood), never through tripplan.js's record fields.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Fauna, SPECIES, SPAWN_CELL, PACE_MAX, PACE_TOP, PACE_LANE, TRIP_ENCOUNTER, blocked, faunaBetween, tripFaunaBetween, tripFaunaCell, tripMood } from '../src/world/fauna.js';
import { setTripDebug } from '../src/world/tripplan.js';
import { nearestTrail, trailDX, trailLength, trailX } from '../src/world/land.js';

const nt = { s: 0, d: 0 };
const offTrail = (a) => Math.abs(nearestTrail(a.x, a.z, nt).d);

// the first trip, by its mood: where it starts to take hold, where it is whole, where it has let go
let m0 = null, w0 = null, w1 = null, m1 = null;
for (let z = 0; z < 12000 && m1 === null; z += 2) {
  const m = tripMood(z);
  if (m > 0 && m0 === null) m0 = z;
  if (m >= 1) (w0 ??= z), (w1 = z);
  if (m0 !== null && w1 !== null && m === 0 && z > w1) m1 = z;
}

/** A rider on the centre line at `v` m/s from trail parameter s (v < 0: the trail ridden the other way). */
function glide(s, v) {
  const r = { s, x: trailX(s), z: s, vx: 0, vz: 0, v };
  r.step = (dt) => {
    const dx = trailDX(r.s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    r.s += r.v * dt * inv;
    r.x = trailX(r.s);
    r.z = r.s;
    r.vx = r.v * dx * inv;
    r.vz = r.v * inv;
  };
  r.step(0);
  return r;
}
const trunks = { collide: () => null, nearestTrunk: (x, z, reach, out) => Object.assign(out, { x: x + 2.5 * Math.sign(nearestTrail(x, z, nt).d || 1), z: z + 1, r: 0.18 }) };
const FRIGHT = new Set(['alert', 'flee', 'settle', 'cross', 'dash']);

test('the first trip is where the tests look for it', () => {
  assert.ok(m0 > 2000 && w0 > m0 && w1 > w0 + 350 && m1 > w1, `mood from ${m0}, whole ${w0} to ${w1}, gone by ${m1}`);
});

test('outside a trip nothing changed: the same spawns and the same ride, metre for metre, with trips on or off', () => {
  const ride = (s0, s1) => {
    const f = new Fauna({ density: 1, range: 110, trees: trunks });
    const r = glide(s0, 0);
    const out = [];
    for (let i = 0; r.s < s1; i++) {
      r.v = 4 + 6 * (0.5 + 0.5 * Math.sin(r.s * 0.011));
      r.step(1 / 15);
      f.step(1 / 15, [r]);
      for (const e of f.events) out.push(e.type, e.x);
      if (i % 5 === 0) for (const a of f.active) out.push(a.id, a.state, a.x, a.z, a.yaw, a.v);
    }
    return out;
  };
  const spans = [[100, m0 - 200], [m1 + 200, m1 + 2600]];
  const on = spans.map(([a, b]) => [faunaBetween(a, b), ride(a, b)]);
  setTripDebug('off');
  try {
    const off = spans.map(([a, b]) => [faunaBetween(a, b), ride(a, b)]);
    assert.deepEqual(on, off);
  } finally {
    setTripDebug(null);
  }
  assert.equal(tripFaunaBetween(0, m0 - 60).length, 0, 'no extra animal before the trip');
});

test('about 10 times the animals on the trip, nothing scary among the extra, and none where nobody may stand', () => {
  const ground = (l) => l.filter((a) => a.species !== 'hawk');
  const inKm = trailLength(w0, w1) / 1000;
  const outKm = trailLength(m1 + 200, m1 + 10200) / 1000;
  const inside = ground(faunaBetween(w0, w1)).length + tripFaunaBetween(w0, w1).length;
  const outside = ground(faunaBetween(m1 + 200, m1 + 10200)).length;
  const ratio = inside / inKm / (outside / outKm);
  assert.ok(ratio > 8 && ratio < 13, `${ratio.toFixed(2)} times as many per km (${(inside / inKm).toFixed(1)} against ${(outside / outKm).toFixed(1)})`);
  const extra = tripFaunaBetween(m0, m1);
  assert.ok(extra.length > 25, `${extra.length} extra`); // (over the trip's 1.3 km: 150 and more over the first build's 3.9)
  assert.equal(new Set(extra.map((a) => a.id)).size, extra.length, 'no two share an id');
  for (const a of extra) {
    assert.ok(a.species !== 'bear' && SPECIES[a.species], a.species);
    assert.ok(!blocked(a.x, a.z), `${a.species} blocked at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}`);
    assert.ok(offTrail(a) >= SPECIES[a.species].minOff * 0.9 - 1e-6, `${a.species} ${offTrail(a).toFixed(2)} m off the line`);
    assert.ok(a.id <= -1e6, 'ids of their own');
  }
  assert.ok(TRIP_ENCOUNTER > 2);
});

test('the extra animals are a pure function of the world, and come in with the mood (none pop in at the gate)', async () => {
  const again = await import('../src/world/fauna.js?tripagain');
  const k0 = Math.floor(m0 / SPAWN_CELL);
  for (let k = k0; k < k0 + 20; k++) assert.deepEqual(again.tripFaunaCell(k), tripFaunaCell(k));
  // the mood rises without a dip across the entry band and falls without one across the exit band
  let last = 0;
  for (let z = m0; z <= w0; z += 1) {
    assert.ok(tripMood(z) >= last - 1e-9, `the mood dips at ${z}`);
    last = tripMood(z);
  }
  last = 1;
  for (let z = w1; z <= m1; z += 1) {
    assert.ok(tripMood(z) <= last + 1e-9, `the mood rises at ${z}`);
    last = tripMood(z);
  }
  // one of the candidates is let in exactly when the mood where it stands is above its gate: more as it rises
  for (let k = k0; k < Math.floor(w0 / SPAWN_CELL) + 1; k++) {
    for (const s of tripFaunaCell(k)) assert.equal(tripFaunaBetween(s.z, s.z + 1e-6).includes(s), s.gate < tripMood(s.z));
  }
});

/** Ride the whole trip at v (m/s; negative: the other way) and gather what the animals did. */
function ride(v, opts = {}) {
  const f = new Fauna({ density: 1, range: 120, trees: trunks });
  const back = v < 0;
  const r = glide(back ? m1 + 150 : m0 - 150, v);
  const end = back ? m0 - 150 : m1 + 150;
  const res = { pace: 0, inBand: 0, inLane: 0, wide: 0, zoneSteps: 0, zonePace: 0, lateSteps: 0, latePace: 0, sides: { '-1': 0, 1: 0 }, near: [], steady: [], joined: new Set(), peak: 0, facing: 0, frights: 0, heard: [], after: 0 };
  for (let i = 0; back ? r.s > end : r.s < end; i++) {
    if (opts.each) opts.each(r, f, i);
    r.step(1 / 30);
    f.step(1 / 30, [r]);
    let n = 0;
    const whole = tripMood(r.z) >= 1;
    if (whole) res.zoneSteps++;
    const late = whole && (back ? r.z < (w0 + w1) / 2 : r.z > (w0 + w1) / 2); // (the later half of the whole stretch: the herd gathered)
    if (late) res.lateSteps++;
    for (const e of f.events) if (tripMood(e.z) > 0 && e.species !== 'hawk') res.heard.push(e.type);
    for (const a of f.active) {
      if (a.mode === 'air') continue;
      const gap = Math.hypot(a.x - r.x, a.z - r.z);
      assert.ok(gap > 1.5, `${a.species} (${a.state}) ${gap.toFixed(2)} m from the rider at s ${r.s.toFixed(0)}`);
      assert.ok(a.v <= Math.max(SPECIES[a.species]?.run ?? 99, PACE_TOP[a.species] ?? 0) + 0.01, `${a.species} at ${a.v.toFixed(2)} m/s`);
      if (a.mood > 0 && a.mode === 'ground' && FRIGHT.has(a.state)) res.frights++;
      if (a.state !== 'pace') continue;
      n++;
      res.pace++;
      res.joined.add(a.id);
      res.sides[a.paceSide]++;
      if (whole) res.zonePace++;
      if (late) res.latePace++;
      const d = offTrail(a);
      assert.ok(d >= 1.5, `a running ${a.species} ${d.toFixed(2)} m from the centre line (the tread is 0.8)`);
      if (a.ran > 4) {
        if (d <= 6.5) res.inBand++;
        else res.outBand = (res.outBand || 0) + 1;
        if (d <= a.lane + a.wide + 3) res.inLane++;
        if (a.wide) res.wide++;
        if (i % 15 === 0) {
          let m = Infinity;
          for (const b of f.active) if (b !== a && b.state === 'pace') m = Math.min(m, Math.hypot(a.x - b.x, a.z - b.z));
          if (m < Infinity) res.near.push(m);
        }
        if (a.ran > 6) res.steady.push(a.v);
        const ry = Math.atan2(r.vx, r.vz);
        if (Math.abs(Math.atan2(Math.sin(a.yaw - ry), Math.cos(a.yaw - ry))) < 0.6) res.facing++;
      }
      if (tripMood(r.z) === 0 && (back ? r.s < m0 - 60 : r.s > m1 + 60)) res.after++;
    }
    res.peak = Math.max(res.peak, n);
  }
  res.steady.sort((a, b) => a - b);
  res.near.sort((a, b) => a - b);
  res.mean = res.zonePace / res.zoneSteps;
  res.lateMean = res.latePace / res.lateSteps;
  res.median = res.steady[res.steady.length >> 1];
  return res;
}

test('they come and run along beside the rider, in a lane off the tread, at the rider\'s speed up to their own top', () => {
  for (const v of [5, 8, 11]) {
    const res = ride(v);
    const at = `at ${v} m/s`;
    const steady = res.inBand + (res.outBand || 0);
    assert.ok(res.joined.size >= 20, `${at}: ${res.joined.size} ran along`); // (100 and more over the first build's 3.2 km trip)
    assert.ok(res.peak >= 20 && res.peak <= PACE_MAX, `${at}: ${res.peak} at once`);
    // a herd the whole way through (before: 1.2 to 1.7 running along on average, 6 to 8 at most), on both sides
    // (the trip a third as long: the herd gathers over the first 100 m or so of the whole stretch, now a bigger share of
    // it; 9 and more on average over the first build's 3.2 km; at 5, 8 and 11 m/s measured 8.4, 7.6, 5.9 over all of it, 13, 12 and 10.1 over its later half)
    assert.ok(res.mean >= 5, `${at}: ${res.mean.toFixed(1)} running along on average where the trip is whole`);
    assert.ok(res.lateMean >= 9.5, `${at}: ${res.lateMean.toFixed(1)} running along on average over the later half, the herd gathered`);
    assert.ok(Math.min(res.sides[-1], res.sides[1]) / res.pace > 0.2, `${at}: sides ${JSON.stringify(res.sides)}`); // (0.3 over the first build's 3.2 km: fewer herds on the shorter trip, so a coarser split)
    // in its lane beside the trail, swung wide round a berm's wall now and then, never through another runner
    assert.ok(res.inLane / steady > 0.88, /* (0.9 over the first build's 3.2 km; 0.898 at 11 m/s over the shorter trip, more of it joining) */ `${at}: ${res.inLane} of ${steady} within 3 m of their lane`);
    assert.ok(res.inBand / steady > 0.75 && res.wide / steady < 0.25, `${at}: ${res.inBand} of ${steady} within 6.5 m of the line, ${res.wide} swung wide`);
    assert.ok(res.near[Math.floor(res.near.length * 0.1)] > 1, `${at}: runners ${res.near[Math.floor(res.near.length * 0.1)].toFixed(2)} m apart (10th percentile)`);
    assert.ok(Math.abs(res.median - v) < v * 0.1, `${at}: a runner's speed ${res.median.toFixed(2)}`);
    assert.ok(res.facing / res.steady.length > 0.8, `${at}: facing the way the rider goes`);
    assert.equal(res.frights, 0, `${at}: nobody frightened on the trip`);
    assert.deepEqual(res.heard, [], `${at}: no fright to be heard on the trip`);
    assert.equal(res.after, 0, `${at}: nobody still running along once the trip has let go`);
  }
  assert.ok(PACE_LANE[0] >= 2 && PACE_LANE[1] <= 5);
  // faster than all but a deer can go: only deer keep up, at their top
  const fast = ride(14);
  assert.ok(fast.joined.size > 0 && fast.median <= PACE_TOP.deer + 0.01, `at 14 m/s: ${fast.joined.size} ran, at ${fast.median?.toFixed(2)}`);
  // and ridden the other way they run the other way
  const back = ride(-7);
  assert.ok(back.joined.size >= 15 && back.facing / back.steady.length > 0.8, `the other way: ${back.joined.size} ran, ${back.facing} of ${back.steady.length} facing`);
});

test('when the rider stops, the runners stop and watch, and go on with them again', () => {
  let stopAt = null;
  let checked = false;
  let rejoined = false;
  let runners = [];
  ride(7, {
    each(r, f, i) {
      const pace = () => f.active.filter((a) => a.state === 'pace');
      if (stopAt === null && r.v > 0 && pace().length >= 3 && r.s > w0) (stopAt = i), (runners = pace());
      if (stopAt !== null && i >= stopAt && i < stopAt + 300) r.v = 0;
      if (stopAt !== null && i === stopAt + 299) {
        for (const a of runners) assert.ok(a.state !== 'pace' && a.v < 0.3, `${a.species} ${a.state} at ${a.v.toFixed(2)} m/s after 10 s stopped`);
        checked = true;
      }
      if (stopAt !== null && i > stopAt + 300 && i < stopAt + 600) {
        r.v = 7;
        if (pace().length) rejoined = true;
      }
    },
  });
  assert.ok(checked && rejoined, 'stopped, then went on with company');
});
