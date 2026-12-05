// The start from a stop (buddy.js START_DELAY_MAX). The owner: "When we start riding from a stop have the riders all have a different
// delay in starting up to 5 seconds when in friendly mode". Headless: the draw (per rider, per salt, none without one), the wait itself
// (at rest, counted from the player's pulling away), race mode and a fall ending it, mid-ride stops left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buddy, START_DELAY_MAX } from '../src/rider/buddy.js';
import { BoardSim } from '../src/rider/physics.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';
import { crew } from './pileup-crew.mjs';

const delays = (salt, n = 2) => {
  const p = new BoardSim([], 420);
  return Array.from({ length: n }, (_, i) => {
    const b = new Buddy(i);
    b.place(p, salt);
    return b.startWait;
  });
};

test('delays are uniform in [0, START_DELAY_MAX], differ between riders, and are none without a salt', () => {
  assert.equal(START_DELAY_MAX, 5);
  assert.deepEqual(delays(0, 3), [0, 0, 0], 'no salt (tests, a mid-ride re-place): no wait');
  let differ = 0;
  let lo = Infinity;
  let hi = -Infinity;
  const N = 400;
  for (let k = 1; k <= N; k++) {
    const d = delays(k * 7919 + 13, 3);
    for (const v of d) {
      assert.ok(v >= 0 && v <= START_DELAY_MAX, `delay ${v}`);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (Math.abs(d[0] - d[1]) > 0.5 && Math.abs(d[1] - d[2]) > 0.5) differ++;
  }
  assert.ok(lo < 0.3 && hi > 4.7, `spread ${lo}..${hi}`);
  assert.ok(differ > N * 0.5, `usually visibly different: ${differ}/${N}`);
  assert.deepEqual(delays(4242), delays(4242), 'the same salt, the same delays');
  assert.notDeepEqual(delays(4242), delays(4243), 'another salt, others');
});

test('the start delay draws from its own stream: no other draw moves', () => {
  const p = new BoardSim([], 420);
  const a = new Buddy(0);
  const b = new Buddy(0);
  a.place(p, 99);
  b.place(p, 99);
  a.restart(12345); // (only the start stream)
  assert.equal(a.rng(), b.rng());
  assert.equal(a.pileRng(), b.pileRng());
  assert.equal(a.prng(), b.prng());
});

/** Place the crew's friends as a new ride does (a salt), then set their waits. */
function placeWaiting(w, waits) {
  w.buddies.forEach((b, i) => {
    b.place(w.player, 1234 + i);
    b.startWait = waits[i];
  });
}

/** A crew whose friends wait `waits` s; the player pulls away at once (or at `leave` s). */
function start(waits, { leave = 0, falls = false } = {}) {
  const w = crew({ start: 420, falls, speed: 6 });
  placeWaiting(w, waits);
  w.input = (t) => (t < leave ? { thr: 0, steer: 0 } : { thr: autopilotThrottle(w.player, cruise(6)(w.player)), steer: autopilotSteer(w.player) });
  return { w };
}

test('a waiting friend stays at rest until its delay is up (counted from the player pulling away), then rides off', () => {
  const { w } = start([2, 4], { leave: 1 });
  const first = [null, null];
  w.run(8, (t) => {
    w.buddies.forEach((b, i) => {
      if (first[i] == null && b.input.thr > 0.05) first[i] = t; // (the throttle it asks for: a shove from the player passing is not setting off)
      if (first[i] == null) assert.ok(Math.abs(b.sim.v) < 0.3, 'at rest');
    });
  });
  // the player leaves at 1 s, moving over 0.5 m/s soon after: the clock starts when they pass 0.5 m/s, about 1.4 s
  assert.ok(first[0] > 3 && first[0] < 4.2, `friend 0 left at ${first[0]}`);
  assert.ok(first[1] > 5 && first[1] < 6.4, `friend 1 left at ${first[1]}`);
  assert.ok(first[1] - first[0] > 1.5, 'different delays, different starts');
});

test('the player riding off past a waiting friend: nobody falls, no pile-up', () => {
  const w0 = crew({ start: 420, falls: false, speed: 6, collide: true });
  placeWaiting(w0, [4.9, 5]);
  w0.run(14);
  assert.equal(w0.falls.player, 0);
  assert.equal(w0.falls.friends, 0);
  assert.equal(w0.hits.length, 0, 'no pile-up');
  assert.ok(w0.buddies.every((b) => b.gap < 0 && b.startWait === 0), 'they set off and are behind');
});

test('race mode (a taunt) ends the wait at once; so does the player falling', () => {
  const { w } = start([5, 5], { leave: 0 });
  w.run(1);
  assert.ok(w.buddies.every((b) => b.startWait > 3 && Math.abs(b.sim.v) < 0.3));
  for (const b of w.buddies) b.mode = 'race';
  w.run(0.1);
  assert.ok(w.buddies.every((b) => b.startWait === 0), 'wait over');
  w.run(2);
  assert.ok(w.buddies.every((b) => b.sim.v > 1), 'racing off');
  const s2 = start([5, 5], { leave: 0 });
  s2.w.run(1);
  s2.w.player.crashed = true;
  s2.w.run(0.1);
  assert.ok(s2.w.buddies.every((b) => b.startWait === 0), 'a fall ends it');
});

test('a friend stopped mid-ride is not delayed, a respawn starts a new wait, no salt none', () => {
  const w = crew({ start: 420, falls: false, speed: 7 });
  w.run(20);
  assert.ok(w.buddies.every((b) => b.startWait === 0));
  for (const b of w.buddies) b.place(w.player); // a mid-ride re-place: no salt
  assert.ok(w.buddies.every((b) => b.startWait === 0));
  for (const b of w.buddies) b.restart(777);
  assert.ok(w.buddies.every((b) => b.startWait > 0 && b.startWait <= START_DELAY_MAX));
  assert.ok(w.buddies[0].startWait !== w.buddies[1].startWait);
  w.buddies[0].restart(0);
  assert.equal(w.buddies[0].startWait, 0);
});
