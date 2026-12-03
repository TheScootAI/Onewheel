// The Sidewinder ride (the title screen's "Ride" pick; land.js setCourse('sidewinder')): the same
// endless trail with one more Sidewinder at the very start, in slots 1 and 2. The course is set
// once, before anything samples the world, which is why this is a file of its own (node --test
// runs each file in its own process); the place itself is held to the GPX in tests/sidewinder.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/world/land.js';

L.setCourse('sidewinder');

const { BoardSim } = await import('../src/rider/physics.js');
const { Buddy } = await import('../src/rider/buddy.js');
const { autopilotSteer, autopilotThrottle, cruise, DT } = await import('./helpers.mjs');
const { getCourse, groundHeight, nearestTrail, placeAt, setCourse, surfaceHeight, trailAhead, trailheadSigns, trailHeight, trailLandmarks, trailLength, trailPlaces, trailSigns, trailSteepDrops, trailX, tutorialSigns, PLACE_PERIOD, TRAIL_HALF_WIDTH } = L;

const first = placeAt(1);

test('the ride starts with a Sidewinder, and the endless trail carries on from its bottom', () => {
  assert.equal(getCourse(), 'sidewinder');
  assert.equal(first.type, 'sidewinder');
  assert.equal(first.s0, 1.5 * PLACE_PERIOD);
  assert.equal(placeAt(2), first);
  // the rest of the rotation is where it always is, the endless trail's own Sidewinder included
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10, 14].map((k) => placeAt(k).type), ['stream', 'lake', 'cabin', 'river', 'greatlake', 'sidewinder', 'sidewinder', 'lake', 'mountain']);
  assert.deepEqual(trailPlaces(0, 20000).filter((p) => p.type === 'sidewinder').map((p) => p.k), [1, 8, 32]);
  assert.notEqual(placeAt(8), first);
  // the start line (main.js starts the rider at `head`) is on the level run-in, with the trailhead sign 25 m on
  assert.ok(first.head > 300 && first.head < first.top);
  const g = trailheadSigns(0, 1000);
  assert.equal(g.length, 1);
  assert.ok(Math.abs(trailLength(first.head, g[0].s) - 25) < 8, `the sign is ${trailLength(first.head, g[0].s).toFixed(0)} m from the start line`);
  assert.ok(Math.abs(trailHeight(first.top) - trailHeight(first.head)) < 2, 'the run-in is level');
  // the stretch before it is untouched: the tutorial signs stand where they do on the endless trail
  const tut = tutorialSigns();
  assert.equal(tut.length, 6); // (4 + the look-behind and taunt signs, 02125d7)
  assert.ok(tut.slice(0, 4).every((s) => s.s < 150) && tut.every((s) => s.s < 250), 'the signs stand where they do on the endless trail'); // (the look-behind and taunt signs come after the rock)
});

test('the course cannot change once the world has been sampled, and an unknown one is the endless trail', () => {
  assert.throws(() => setCourse('endless'), /already been sampled/);
  assert.doesNotThrow(() => setCourse('sidewinder'));
  assert.equal(getCourse(), 'sidewinder');
});

test('the course pick (course.js): always the endless trail, only a developer\'s ?course= forces the Sidewinder; an old saved pick is ignored', async () => {
  const { pickCourse } = await import('../src/course.js');
  const store = new Map();
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    const pick = (q) => pickCourse(new URLSearchParams(q));
    assert.equal(pick('course=sidewinder'), 'sidewinder');
    assert.equal(pick(''), 'endless');
    // (an inherited key of the names object is no course: `in` took these)
    for (const bad of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'nope']) assert.equal(pick('course=' + bad), 'endless', bad);
    store.set('tf-course', 'sidewinder'); // (the menu pick is gone: an old save does nothing)
    assert.equal(pick(''), 'endless');
  } finally {
    globalThis.localStorage = saved;
  }
});

test('it drops the real 90.9 m in about the real 1.4 km, and everything after it is that much lower', () => {
  assert.ok(Math.abs(trailHeight(first.top) - trailHeight(first.bottom) - 90.9) < 0.3);
  assert.ok(Math.abs(first.length / 1416 - 1) < 0.05, `${first.length.toFixed(0)} m`);
  assert.ok(first.hairpins.length >= 10 && first.hairpins.length <= 13);
  // every hairpin signed, the way it turns
  const signs = trailSigns(first.s0 - first.half - 60, first.s0 + first.half);
  for (const h of first.hairpins.filter((h) => h.radius < 12)) {
    const mine = signs.filter((g) => g.bend.s0 <= h.s && g.bend.s1 >= h.s);
    assert.equal(mine.length, 1, `hairpin at ${h.s.toFixed(0)} has ${mine.length} signs`);
    assert.equal(mine[0].dir, h.turn);
  }
  assert.equal(trailSteepDrops(first.s0 - first.half - 30, first.s0 + first.half + 30).length, 0);
  assert.equal(trailLandmarks(first.top, first.bottom).length, 0);
  // the second one starts from the lower ground and falls again
  const second = placeAt(8);
  assert.ok(second.level < first.level - 60 && trailHeight(second.bottom) < trailHeight(first.bottom) - 60);
  // no step in the riding surface from before the zone to past its bottom
  let step = 0;
  for (let s = first.s0 - first.half - 40; s < first.s0 + first.half + 40; s += 0.1) step = Math.max(step, Math.abs(surfaceHeight(trailX(s + 0.1), s + 0.1) - surfaceHeight(trailX(s), s)) / Math.hypot(0.1, trailX(s + 0.1) - trailX(s)));
  assert.ok(step < 0.3, `the surface rises ${step.toFixed(2)} m a metre of trail`);
  assert.ok(Number.isFinite(groundHeight(trailX(1500) + 30, 1500)));
});

test('the autopilot and two friends ride it from the start line to the bottom and on, at 4, 7 and 10.5 m/s', () => {
  const end = first.s0 + first.half + 60;
  for (const speed of [4, 7, 10.5]) {
    const player = new BoardSim([], first.head);
    player.obstacles = false;
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.nextFall = Infinity;
      b.yieldIn = Infinity;
    }
    let off = 0;
    let t = 0;
    const nt = {};
    for (; t < 700 && player.z < end; t += DT) {
      player.step(DT, { thr: autopilotThrottle(player, cruise(speed)(player)), steer: autopilotSteer(player) });
      assert.equal(player.crashed, false, `${speed} m/s: the autopilot wiped out (${player.crashCause}) at ${player.z.toFixed(0)}`);
      for (const b of buddies) {
        b.step(DT, player);
        assert.equal(b.sim.crashed, false, `${speed} m/s: a friend wiped out (${b.sim.crashCause}) at ${b.sim.z.toFixed(0)}`);
      }
      off = Math.max(off, Math.abs(nearestTrail(player.x, player.z, nt).d));
    }
    assert.ok(player.z >= end, `${speed} m/s: only got to ${player.z.toFixed(0)} in ${t.toFixed(0)} s`);
    assert.ok(off < TRAIL_HALF_WIDTH + 0.3, `${speed} m/s: the autopilot ran ${off.toFixed(2)} m off the centre line`);
    assert.ok(trailAhead(player.z, 0) > first.bottom);
  }
});
