// The tail drag down a steep face (physics.js "Tail drag", docs/features/tail-drag.md). The owner: "Now there is a down
// side of these hills and that is going down them. The tail drags and make a scraping sound and you loose control. The
// rider must commit and lean forward or go down hard! It is one of the hardest and most fun things to do, so we will spend
// some time to get it right."; then "So when heading down hill and pressing forward, the board should tilt down slightly
// so it is not scraping. That is why you need to commit and go!"
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, faceTop, LOW_TURN_V, REDWOOD_MAX, TAIL_FACE_END, TAIL_SPAN, TAIL_TOUCH, TAIL_TURN_BAIL, TAIL_TURN_FREE, TAIL_TURN_FREE_MIN, TAIL_TURN_GRACE, TAIL_TURN_HOLD, TAIL_TURN_TIME } from '../src/rider/physics.js';
import { surfaceHeight, setSection, trailAhead, trailGrandHills, trailHeading, trailLongSteeps, trailX } from '../src/world/land.js';
import { applyControls } from '../src/controls.js';
import { damageFor, CAUSE_FACTOR, TAIL_MAX, NOSE_BASE, NOSE_MAX, MAX_HEALTH } from '../src/health.js';
import { Chatter, STEEP_EVENTS } from '../src/chatter.js';
import { STEEP_LINES } from '../tools/voices.mjs';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, autopilotThrottle, cruise, DT, MPH } from './helpers.mjs';

// The mechanic's own checks ride hill 61 (s 31708: the 48 % plunge and 26 % face it was tuned on); hill 13 (s 6728) is the owner's
// steep, short one from the trail editor (76 % plunge, 54 % face: "Here are the settings i just tested"), checked on its own below.
const HILL = trailGrandHills(0, 40000)[1]; // s 31708
const HILL13 = trailGrandHills(0, 31200)[0]; // s 6728
const LONG = trailLongSteeps(0, 31200)[1]; // s 13163
const mph = (m) => m / MPH;

/** A board with the tail drag on at trail parameter s, `v0` m/s, riding switch when sw is -1. */
function board(s, { v0 = 0, sw = 1, redwood = false } = {}) {
  const sim = new BoardSim([], s);
  sim.tailDrag = true;
  if (redwood) applyControls(sim, 'redwood');
  if (sw < 0) {
    sim.yaw = wrapAngle(sim.yaw + Math.PI);
    sim.measureGrade();
  }
  sim.v = sw * v0;
  return sim;
}
/**
 * Ride it `secs` (or to `untilS` of trail parameter along the trail): thr(sim, t) toward the way of travel. `steer`: true
 * the autopilot's (riding forward), false none, or a function (sim, t). `letgo`: the stick let go while the tail drags
 * (the turn lock: a rider who knows it turns nothing then).
 */
function ride(sim, thr, { secs = 12, untilS = Infinity, sw = 1, steer = true, letgo = false } = {}) {
  const r = { t: 0, scrapeAt: null, lockAt: null, maxScrape: 0, maxLoad: 0, maxV: 0, phases: [], hint: false };
  sim.onTail = (p) => r.phases.push(p);
  for (; r.t < secs; r.t += DT) {
    let st = typeof steer === 'function' ? steer(sim, r.t) : steer && sw > 0 ? autopilotSteer(sim) : 0;
    if (letgo && sim.tailTurnLock > 0) st = 0;
    sim.step(DT, { thr: sw * thr(sim, r.t), steer: st, jump: false, kick: 0 });
    r.maxScrape = Math.max(r.maxScrape, sim.tailScrape);
    r.maxLoad = Math.max(r.maxLoad, sim.tailLoad);
    r.maxV = Math.max(r.maxV, Math.abs(sim.v));
    if (r.scrapeAt === null && sim.tailScrape >= 0.15) r.scrapeAt = r.t;
    if (r.lockAt === null && sim.tailTurnLock > 0) r.lockAt = r.t;
    if (sim.tailTurnTry > 0) r.hint = true;
    if (sim.crashed) break;
    if (untilS < Infinity && sw * sim.z > sw * untilS) break;
  }
  r.cause = sim.crashed ? sim.crashCause : null;
  r.turned = sim.crashed && sim.tailTurnFall; // (a 'tail' fall from turning against the lock, not the load)
  return r;
}
/** Hold `target` m/s along the way of travel (braking as hard as it takes: what "not committed" looks like). */
const hold = (target) => (sim) => Math.max(-1, Math.min(1, (target - Math.abs(sim.v)) * 0.7));
/** Commit: at least the lean this face asks for (sim.tailNeed) and `extra` more. */
const commit = (extra = 0.15) => (sim) => Math.min(1, sim.tailNeed + extra);

test('the numbers hang together: the tail touches at 20.5 degrees, a not-braking rider from 37%, a hard braker from 26%', () => {
  assert.ok(Math.abs(TAIL_TOUCH - 0.357) < 1e-9, 'measured from the board model (tools: see tail-drag.md)');
  assert.ok(Math.tan(TAIL_TOUCH) > 0.37 && Math.tan(TAIL_TOUCH) < 0.38);
  assert.ok(HILL && HILL13 && LONG, 'both grand hills and a long steep');
  assert.deepEqual([HILL13.s, HILL.s], [6728, 31708]);
});

test('ordinary trail and a mountain never scrape, riding at pace or braking hard down every descent', () => {
  // z 380..1700: past the first steep drop (353), over the first mountain (two switchbacks each side), rollers, kickers
  for (const thr of [cruise(6.2), cruise(3), (sim) => (sim.tailGrade > 0.05 && Math.abs(sim.v) > 3 ? -1 : cruise(5)(sim))]) {
    const sim = board(380);
    const r = ride(sim, (b, t) => autopilotThrottle(b, thr(b, t)), { secs: 900, untilS: 1700 });
    assert.equal(r.cause, null, `no fall (${r.cause})`);
    assert.ok(sim.z > 1690, `got there (${sim.z.toFixed(0)})`);
    assert.equal(r.maxScrape, 0, 'never a scrape');
    assert.equal(r.maxLoad, 0);
    assert.deepEqual(r.phases, [], 'no face');
  }
});

test('stopped (braking) on a long steep or a grand hill plunge: it scrapes, then the rider goes down hard, cause tail', () => {
  // (2026-12-12, "loosen up how long you can tail drag before falling a bit": TAIL_RATE 1 -> 0.6, TAIL_SLOW 2 -> 0.67; the long
  // steep went from 2.3 to 6.7 s, hill 61's plunge from 1.3 to 2.8 s)
  for (const [what, s, lo, hi] of [
    ['long steep', LONG.s + 0.4 * (LONG.end - LONG.s), 4, 9],
    ['grand hill plunge', HILL.s + 12, 2, 4],
  ]) {
    const sim = board(s);
    const r = ride(sim, hold(0), { secs: 12 });
    assert.equal(r.cause, 'tail', `${what}: ${r.cause}`);
    assert.equal(r.turned, false, `${what}: the load, not a turn`);
    assert.ok(r.scrapeAt !== null && r.scrapeAt < 1, `${what}: scraping within a second (${r.scrapeAt})`);
    assert.ok(r.t > lo && r.t < hi, `${what}: down in ${lo} to ${hi} s (${r.t.toFixed(2)})`);
    assert.ok(r.maxV < 2, `${what}: it never got going (${r.maxV.toFixed(2)})`);
  }
});

test('committing mid-scrape recovers: the scrape stops, the load drains, no fall', () => {
  const sim = board(HILL.s + 12);
  let loadAtCommit = 0;
  const r = ride(sim, (s, t) => {
    if (t < 1.8) return hold(0)(s); // (stopped here it goes down at 2.8 s)
    if (!loadAtCommit) loadAtCommit = s.tailLoad;
    return commit(0.2)(s);
  }, { untilS: HILL.s + 70 });
  assert.equal(r.cause, null, `${r.cause}`);
  assert.ok(loadAtCommit > 0.2, `it was building (${loadAtCommit.toFixed(2)})`);
  assert.equal(sim.tailLoad, 0, 'drained');
  assert.ok(sim.tailScrape < 0.05);
});

test('a committed descent never scrapes: the grand hill from 12 mph, a long steep from 7 mph (the ruts below are their own matter)', () => {
  const h = board(HILL.s - 5, { v0: 5.4 });
  const rh = ride(h, commit(0.15), { untilS: HILL.s + 60 });
  assert.equal(rh.cause, null, `grand hill: ${rh.cause}`);
  assert.ok(rh.maxScrape < 0.15, `grand hill: scrape ${rh.maxScrape.toFixed(2)}`);
  assert.ok(rh.maxV > mph(15), `faster than holding it back (${(rh.maxV * MPH).toFixed(1)} mph)`);
  const l = board(LONG.s - 5, { v0: 3 });
  const rl = ride(l, commit(0.15), { untilS: LONG.end });
  assert.notEqual(rl.cause, 'tail');
  assert.ok(rl.maxScrape < 0.15, `long steep: scrape ${rl.maxScrape.toFixed(2)}`);
});

test('the voices: dropin comes first on the way into a face (the commit shout, before any drag), committed or braking; placed stopped mid-face never, and nothing raises the old mid-face commit', () => {
  // (the owner: "the commit line is someone yelling it as you start the downhill or commenting after your fall that you didn't commit")
  const rh = ride(board(HILL.s - 5, { v0: 5.4 }), commit(0.15), { untilS: HILL.s + 60 });
  assert.equal(rh.phases[0], 'dropin', `grand hill: ${rh.phases.join()}`);
  assert.equal(rh.phases.filter((p) => p === 'dropin').length, 1);
  assert.ok(!rh.phases.includes('commit'));
  // braking in, or rolling in slow: the shout is still before any drag (a face just ahead: TAIL_AHEAD_T)
  for (const [what, thr] of [['braking to 3 m/s', hold(3)], ['creeping at 1.5 m/s', hold(1.5)]]) {
    const r = ride(board(LONG.s - 30), thr, { secs: 40, untilS: LONG.end });
    assert.equal(r.phases[0], 'dropin', `long steep, ${what}: ${r.phases.join()}`);
    assert.equal(r.phases.filter((p) => p === 'dropin').length, 1, `${what}: once`);
  }
  const stuck = ride(board(HILL.s + 12), hold(0), { secs: 8 });
  assert.equal(stuck.cause, 'tail');
  assert.ok(!stuck.phases.includes('dropin') && !stuck.phases.includes('commit'), `stopped on the plunge: ${stuck.phases.join()}`);
  const rec = ride(board(HILL.s + 12), (s, t) => (t < 0.9 ? hold(0)(s) : commit(0.2)(s)), { untilS: HILL.s + 70 });
  assert.ok(!rec.phases.includes('commit'), `a scrape cleared mid-face: ${rec.phases.join()}`);
});

test('braking down a long steep at its own pace (about 8 mph) scrapes but holds: the allowance (TAIL_SAFE)', () => {
  const sim = board(LONG.s - 5, { v0: 3 });
  const r = ride(sim, hold(3), { untilS: LONG.end + 5 });
  assert.equal(r.cause, null, `${r.cause}`);
  assert.ok(r.maxLoad < 0.5, `load ${r.maxLoad.toFixed(2)}`);
});

test('riding switch is mirrored: the trailing end (the nose) drags, the same law either way', () => {
  // braking to a creep (1 m/s) down the plunge: both ways down within a few tenths of a second (no steering either way)
  const f = ride(board(HILL.s + 12, { v0: 1 }), hold(1), { secs: 8, steer: false });
  const b = ride(board(HILL.s + 12, { sw: -1, v0: 1 }), hold(1), { secs: 8, sw: -1, steer: false });
  assert.equal(f.cause, 'tail');
  assert.equal(b.cause, 'tail');
  assert.ok(Math.abs(f.t - b.t) < 0.4, `forward ${f.t.toFixed(2)} s, switch ${b.t.toFixed(2)} s`);
  // committed switch: clean
  const c = board(HILL.s + 2, { sw: -1, v0: 4 });
  const rc = ride(c, commit(0.2), { secs: 2.5, sw: -1, steer: false });
  assert.equal(rc.cause, null, `${rc.cause}`);
  assert.ok(rc.maxScrape < 0.15, `switch committed: ${rc.maxScrape.toFixed(2)}`);
  assert.equal(c.travelSign, -1, 'still riding switch');
});

test('the board is seen on the face: level with the tail on the dirt scraping, nose down committed (mirrored switch)', () => {
  const pitchOn = (sw, thr) => {
    const sim = board(HILL.s + 12, { sw, v0: 3 });
    for (let t = 0; t < 0.6; t += DT) sim.step(DT, { thr: sw * thr, steer: 0, jump: false, kick: 0 });
    return sw * sim.pitch; // (+: the front end up, along the way of travel)
  };
  for (const sw of [1, -1]) {
    const scraping = pitchOn(sw, -0.6);
    const committed = pitchOn(sw, 1);
    assert.ok(committed < scraping - 0.15, `${sw}: committed ${committed.toFixed(3)} vs scraping ${scraping.toFixed(3)}`);
    assert.ok(scraping > -0.2, `${sw}: scraping, the board is near level (${scraping.toFixed(3)})`);
  }
});

test('Redwood: the same sticks, capped at 25 mph: full stick down the grand hill commits, braking still drags', () => {
  const sim = board(HILL.s - 5, { v0: 5.4, redwood: true });
  const r = ride(sim, () => 1, { untilS: HILL.s + 80 });
  assert.equal(r.cause, null, `${r.cause}`);
  assert.ok(r.maxScrape < 0.15, `scrape ${r.maxScrape.toFixed(2)}`);
  assert.ok(r.maxV < REDWOOD_MAX + 0.5, `${(r.maxV * MPH).toFixed(1)} mph`);
  const stop = board(HILL.s + 12, { redwood: true });
  assert.equal(ride(stop, hold(0), { secs: 8 }).cause, 'tail');
});

test("hill 13, the owner's (76 % plunge, 54 % face): stopped it throws you in under 2 s; committing gets down clean; holding it back at 12 mph does not", () => {
  // (measured 2026-12-10: stopped, down in 0.93 s; a commit within 0.7 s recovered. 2026-12-12, the owner: "For the gran hill now I am
  // tail dragging and then just falling.  Need to loosen up how long you can tail drag before falling a bit and check to make sure if i
  // am pressing forward I am lifting the tail.": stopped, down in 1.6 s; a push 0.6 s after the scrape starts recovers, moving at 5 or
  // 8 mph one 1.2 s after it. Committed from 12 mph it never scrapes and peaks at 26 mph, under the 30 mph nosedive)
  const stuck = ride(board(HILL13.s + 12), hold(0), { secs: 8 });
  assert.equal(stuck.cause, 'tail');
  assert.equal(stuck.turned, false);
  assert.ok(stuck.t > 1.2 && stuck.t < 2.2, `${stuck.t.toFixed(2)} s`);
  for (const [v0, late] of [[0, 0.6], [mph(5), 1.2], [mph(8), 1.2]]) {
    let at = null;
    const r = ride(board(HILL13.s + 12, { v0 }), (s, t) => {
      if (at === null && s.faceScrape >= 0.15) at = t;
      return at !== null && t - at >= late ? 1 : hold(v0)(s);
    }, { secs: 20, untilS: HILL13.s + 70, steer: false });
    assert.ok(at !== null, `${(v0 * MPH).toFixed(0)} mph: it scraped`);
    assert.equal(r.cause, null, `${(v0 * MPH).toFixed(0)} mph, full stick ${late} s after the scrape began: ${r.cause}`);
  }
  const c = ride(board(HILL13.s - 5, { v0: 5.4 }), commit(0.15), { secs: 30, untilS: HILL13.end + 5 });
  assert.equal(c.cause, null, `committed: ${c.cause}`);
  assert.ok(c.maxScrape < 0.15, `committed: scrape ${c.maxScrape.toFixed(2)}`);
  assert.ok(c.maxV > mph(20) && c.maxV < mph(29), `committed: ${(c.maxV * MPH).toFixed(1)} mph at most`);
  assert.equal(ride(board(HILL13.s - 30, { v0: mph(12) }), hold(mph(12)), { secs: 30, untilS: HILL13.end }).cause, 'tail', 'held back at 12 mph');
  const lg = ride(board(HILL13.s - 30, { v0: mph(12) }), hold(mph(12)), { secs: 30, untilS: HILL13.end, letgo: true });
  assert.equal(lg.cause, 'tail', 'held back at 12 mph, the stick let go while it drags: the load still throws you');
  assert.equal(lg.turned, false);
  // Redwood's full stick, capped at 25 mph: the cap eases the motor, never the rider's lean (`thrRider`), so the tail stays up
  // (until 2026-12-12 the capped lean read as neutral and the plunge scraped 0.57: steering on, a turned fall)
  const rws = ride(board(HILL13.s - 5, { v0: 5.4, redwood: true }), () => 1, { secs: 30, untilS: HILL13.end + 5 });
  assert.equal(rws.cause, null, `Redwood full stick, steering: ${rws.cause}`);
  assert.equal(rws.lockAt, null, 'never scraped');
  assert.ok(rws.maxScrape < 0.15, `scrape ${rws.maxScrape.toFixed(2)}`);
  assert.ok(rws.maxV < REDWOOD_MAX + 0.5);
  // held back at 18 mph: the plunge's line asks for 0.55 or more of steer while it drags, so steering on is a turned fall. Committing is the way down.
  const h18 = ride(board(HILL13.s - 30, { v0: mph(18) }), hold(mph(18)), { secs: 30, untilS: HILL13.end });
  assert.equal(h18.cause, 'tail', `held back at 18 mph, steering: ${h18.cause}`);
  assert.equal(h18.turned, true);
});

test('pressing forward lifts the tail: full stick within half a second on hill 13 (plunge and face) and a long steep, Skyline and Redwood, 8 to 18 mph', () => {
  // (the owner: "check to make sure if i am pressing forward I am lifting the tail"): braking to hold the speed until the tail
  // drags, then the stick fully forward (as a player's: thr and kick together), no steer. `tailLive` (the tail on the dirt past
  // TAIL_ONSET) must go within 0.5 s; the scrape's sound fades after it (faceScrape)
  let n = 0;
  for (const [what, s] of [['plunge', HILL13.s + 14], ['face', HILL13.s + 60], ['long steep', LONG.s + 0.4 * (LONG.end - LONG.s)]]) {
    for (const v of [8, 12, 15, 18]) {
      for (const redwood of [false, true]) {
        const sim = board(s, { v0: mph(v), redwood });
        let push = null;
        let lifted = null;
        for (let t = 0; t < 8 && lifted === null && !sim.crashed; t += DT) {
          if (push === null && sim.tailLive) push = t;
          const thr = push !== null ? 1 : hold(mph(v))(sim);
          sim.step(DT, { thr, steer: 0, jump: false, kick: thr });
          if (push !== null && !sim.tailLive) lifted = t - push;
        }
        if (push === null) continue; // (fast enough not to drag at all: nothing to lift)
        n++;
        assert.ok(lifted !== null && lifted < 0.5, `${what} ${v} mph ${redwood ? 'Redwood' : 'Skyline'}: lifted in ${lifted}`);
      }
    }
  }
  assert.ok(n >= 8, `enough of them dragged to check (${n})`);
});

test('the turn lock: steering while pushing the stick forward (committing) never throws you, the turn still waits for the tail to lift', () => {
  // (the owner's rule stands for a rider who is not committing: "if you try a little it just won't turn and if you try a little
  // harder then you will bail"; one who pushes forward is already doing what the HUD asks, "commit first")
  const sim = board(HILL13.s + 12, { v0: mph(8) });
  let push = null;
  let lockedYaw = null;
  let maxStrain = 0;
  // (the stick goes forward 0.25 s into the lock, the steer from its start: held back that long, then pushed)
  const r = ride(sim, (b, t) => {
    if (push === null && b.tailLive) push = t + 0.25;
    return push !== null && t >= push ? 1 : hold(mph(8))(b);
  }, { secs: 6, untilS: HILL13.s + 40, steer: (b) => {
    if (b.tailTurnLock > 0 && lockedYaw === null) lockedYaw = b.yaw;
    maxStrain = Math.max(maxStrain, b.tailTurnStrain);
    return b.tailTurnLock > 0 ? 0.9 : 0;
  } });
  assert.equal(r.cause, null, `${r.cause}`);
  assert.ok(lockedYaw !== null, 'it locked');
  assert.ok(maxStrain < 0.5, `strain ${maxStrain.toFixed(2)}`);
  // the same stick held back: a turned fall
  const back = ride(board(HILL13.s + 12, { v0: mph(8) }), hold(mph(8)), { secs: 6, steer: (b) => (b.tailTurnLock > 0 ? 0.9 : 0) });
  assert.equal(back.cause, 'tail');
  assert.equal(back.turned, true);
});

test('a fall to the tail starts again above the face, not on it', () => {
  const sim = board(LONG.s + 0.4 * (LONG.end - LONG.s));
  ride(sim, hold(0), { secs: 8 });
  assert.equal(sim.crashCause, 'tail');
  const y = sim.y;
  sim.respawn();
  assert.ok(sim.y > y + 2, `higher (${y.toFixed(1)} to ${sim.y.toFixed(1)})`);
  assert.ok(sim.z < LONG.s, `above the lip (${sim.z.toFixed(0)} < ${LONG.s})`);
  const fall = (surfaceHeight(trailX(sim.z - TAIL_SPAN), sim.z - TAIL_SPAN) - surfaceHeight(trailX(sim.z + TAIL_SPAN), sim.z + TAIL_SPAN)) / (2 * TAIL_SPAN);
  assert.ok(fall < TAIL_FACE_END, 'on no face');
  assert.ok(faceTop(LONG.s - 30, 1) <= LONG.s - 30, 'above a face already: never further down');
  void trailHeading;
  void trailAhead;
});

test('a tail fall is a hard one: more than an ordinary fall at any speed, never a nosedive, never a knockout from full', () => {
  for (let m = 0; m <= 45; m += 0.5) {
    const d = damageFor('tail', mph(m));
    const rock = damageFor('rock', mph(m));
    assert.ok(m <= 25 ? d > rock : d >= Math.min(rock, NOSE_MAX), `${m} mph: ${d} against ${rock}`);
    assert.ok(d <= NOSE_MAX && d < MAX_HEALTH);
    if (m <= 26) assert.ok(d <= TAIL_MAX && TAIL_MAX < NOSE_BASE, `${m} mph: ${d}`);
  }
  assert.equal(damageFor('tail', mph(3)), 16);
  assert.equal(damageFor('tail', mph(10)), 24);
  assert.ok(CAUSE_FACTOR.tail > 1);
});

test('the friends never drag: a board without tailDrag is untouched', () => {
  const a = new BoardSim([], HILL.s + 12);
  const r = ride(a, hold(0), { secs: 4 });
  assert.notEqual(r.cause, 'tail');
  assert.equal(r.maxScrape, 0);
  assert.equal(a.tailLoad, 0);
});

test('the voices: silent until recorded; a friend calls the scrape when the bank has it; a tail fall falls back to the ordinary line', () => {
  const line = (e) => [{ t: 0, d: 1.2, text: e }];
  const base = (extra = {}) => {
    const b = {};
    for (const c of ['rootbeer', 'howlau', 'gent']) b[c] = { ouch: [{ t: 0, d: 0.4, text: 'ouch' }], otherFall: line('otherFall'), ...extra };
    return b;
  };
  const state = { riding: true, player: 'rootbeer', friends: ['howlau', 'gent'], dist: [6, 9], down: [false, false] };
  const run = (c, secs) => {
    const said = [];
    for (let t = 0; t < secs; t += 1 / 60) {
      const l = c.update(1 / 60, state);
      if (l) said.push(l.event);
    }
    return said;
  };
  // unrecorded: nothing at all
  const quiet = new Chatter(base(), 7);
  run(quiet, 1);
  for (const phase of ['dropin', 'scrape', 'clear']) quiet.event({ type: 'steep', phase, who: 'player' });
  assert.equal(quiet.queue.length, 0, 'nothing queued');
  assert.deepEqual(run(quiet, 5), []);
  quiet.event({ type: 'crash', who: 'player', cause: 'tail' });
  assert.ok(run(quiet, 5).includes('otherFall'), 'the ordinary line');
  // recorded: the player's own rider shouts the drop-in, the friend calls a scrape, a friend cheers; a tail fall gets steepFall (once up)
  const ev = Object.fromEntries(STEEP_EVENTS.map((e) => [e, line(e)]));
  const loud = new Chatter(base(ev), 7);
  run(loud, 1);
  loud.event({ type: 'steep', phase: 'scrape', who: 'player' });
  assert.ok(run(loud, 4).includes('steepScrape'));
  run(loud, 4); // (a steep's talk waits for 2.5 s of quiet after a line: a commit right on the heels of the call is let go)
  loud.event({ type: 'steep', phase: 'dropin', who: 'player' });
  assert.ok(run(loud, 4).includes('steepCommit'));
  run(loud, 4);
  loud.event({ type: 'steep', phase: 'clear', who: 'player' });
  assert.ok(run(loud, 6).includes('steepClear'));
  loud.event({ type: 'crash', who: 'player', cause: 'tail' });
  assert.ok(run(loud, 6).includes('steepFall'));
  // the lines (recorded: tests/chatter.test.mjs checks voices.json): every character, every event, short (Gent has fewer: his sprite is near its limit)
  for (const [c, evs] of Object.entries(STEEP_LINES)) {
    for (const e of STEEP_EVENTS) {
      assert.ok(Array.isArray(evs[e]) && evs[e].length >= (c === 'gent' ? 1 : 2), `${c} ${e}`);
      for (const t of evs[e]) assert.ok(t.split(/\s+/).length <= 8, `${c}: "${t}" is short (about 2.5 s)`);
    }
  }
});

test('an editor hill of 18 m (about 90% down): not committed, down hard in seconds; committed, clean and fast', () => {
  const doc = { format: 'trailfloat-section', version: 0, name: 'big hill', author: 'tests', zone: { a: 3790, b: 3960 }, features: [], height: [{ id: 'h1', s: 3868, dy: 18, span: 30 }] };
  setSection(doc);
  try {
    let topS = 0;
    let top = -Infinity;
    for (let s = 3820; s < 3920; s += 0.5) {
      const h = surfaceHeight(trailX(s), s);
      if (h > top) (top = h), (topS = s);
    }
    for (const v0 of [2, 5]) {
      const n = board(topS + 1, { v0 });
      n.obstacles = false;
      const rn = ride(n, () => 0, { untilS: topS + 40 });
      assert.equal(rn.cause, 'tail', `neutral from ${v0} m/s: ${rn.cause}`);
      assert.ok(rn.t > 1.2 && rn.t < 6, `neutral from ${v0} m/s: ${rn.t.toFixed(2)} s`); // (to 4.1 s since the loosening, 2026-12-12)
      const c = board(topS + 1, { v0 });
      c.obstacles = false;
      c.wobbleFalls = false;
      const rc = ride(c, () => 1, { untilS: topS + 40 });
      assert.notEqual(rc.cause, 'tail', `full lean from ${v0} m/s: ${rc.cause}`);
      assert.ok(rc.maxScrape < 0.15, `full lean from ${v0} m/s: ${rc.maxScrape.toFixed(2)}`);
    }
  } finally {
    setSection(null);
  }
});

// Turning with the tail down (physics.js TAIL_TURN_*). The owner (2026-12-10): "when your tail is dragging you should not
// be able to turn.  if you try a little it just won't turn and if you try a little harder then you will bail".
// The scene: braking down a long steep at its own pace (about 8 mph), where the tail scrapes and holds for seconds.
const LONG_HOLD = () => board(LONG.s - 5, { v0: 3 });
/** Ride the long steep braking (hold 3 m/s), the stick at `c` once the lock is on (`after` s of it) and none before. */
function lockRide(c, { after = 0, sim = LONG_HOLD(), secs = 10, thr = hold(3) } = {}) {
  let on = null;
  const path = [];
  const r = ride(sim, thr, {
    secs,
    untilS: LONG.end + 5,
    steer: (b, t) => {
      if (b.tailTurnLock > 0 && on === null) on = t;
      return on !== null && t - on >= after && b.tailTurnLock > 0 ? c : 0;
    },
  });
  return { r, sim, on, path };
}

test('the turn lock: the numbers hang together (the free band inside the bail, a short grace, a short hold)', () => {
  assert.ok(TAIL_TURN_FREE_MIN < TAIL_TURN_FREE && TAIL_TURN_FREE < TAIL_TURN_BAIL && TAIL_TURN_BAIL < 1);
  assert.ok(TAIL_TURN_GRACE > 0 && TAIL_TURN_GRACE <= 0.35 && TAIL_TURN_TIME > 0 && TAIL_TURN_TIME <= 0.5); // (0.15 / 0.25 until 2026-12-12: 0.3 / 0.4)
  assert.ok(TAIL_TURN_HOLD > 0 && TAIL_TURN_HOLD <= 0.3);
});

test('tail dragging, a little steer turns nothing: the board goes exactly where it goes with the stick centred', () => {
  // step for step while the lock is on, two boards side by side: the stick centred, and the stick at 0.2 (inside the band)
  const a = LONG_HOLD();
  const b = LONG_HOLD();
  let locked = 0;
  let strain = 0;
  for (let t = 0; t < 12; t += DT) {
    const th = hold(3)(a);
    const lockA = a.tailTurnLock > 0;
    assert.equal(lockA, b.tailTurnLock > 0, 'the lock comes and goes together');
    a.step(DT, { thr: th, steer: 0, jump: false, kick: 0 });
    b.step(DT, { thr: hold(3)(b), steer: lockA ? 0.2 : 0, jump: false, kick: 0 });
    if (a.tailTurnLock > 0 && lockA) {
      locked += DT;
      assert.equal(b.x, a.x, `x at ${t.toFixed(2)} s`);
      assert.equal(b.z, a.z);
      assert.equal(b.yaw, a.yaw, `the heading at ${t.toFixed(2)} s`);
    } else if (locked > 0) break; // (the lock is over: from here the stick is the rider's again)
    strain = Math.max(strain, b.tailTurnStrain);
    assert.ok(!a.crashed && !b.crashed);
  }
  assert.ok(locked > 3, `the tail dragged for seconds (${locked.toFixed(2)} s locked)`);
  assert.equal(strain, 0, 'inside the band: no strain at all');
  assert.ok(b.steer > 0.1, 'the rider is leaning into it (drawn), the board just does not turn');
  // the same stick on a board without the drag turns at once
  const c = new BoardSim([], LONG.s + 20);
  c.v = 3.5;
  const y0 = c.yaw;
  for (let t = 0; t < 0.5; t += DT) c.step(DT, { thr: 0, steer: 0.2, jump: false, kick: 0 });
  assert.ok(Math.abs(wrapAngle(c.yaw - y0)) > 0.05, `turns without the drag (${wrapAngle(c.yaw - y0).toFixed(3)} rad)`);
});

test('tail dragging, a hard steer throws the rider: cause tail (turned), within the grace and TAIL_TURN_TIME; the HUD hint first', () => {
  for (const c of [0.8, -1]) {
    const { r, sim, on } = lockRide(c);
    assert.equal(r.cause, 'tail', `${c}: ${r.cause}`);
    assert.equal(r.turned, true);
    assert.ok(r.hint, 'the HUD hint ("commit to turn") was up');
    assert.ok(r.t - on > TAIL_TURN_GRACE && r.t - on < TAIL_TURN_GRACE + TAIL_TURN_TIME + 0.05, `${c}: ${(r.t - on).toFixed(3)} s after the lock`);
    assert.equal(sim.tailTurnFall, true);
  }
  // just past the band: no turn, a slower strain, still a fall (try a little harder, you bail)
  const mid = lockRide(TAIL_TURN_FREE + 0.08);
  assert.equal(mid.r.cause, 'tail');
  assert.equal(mid.r.turned, true);
  assert.ok(mid.r.t - mid.on > TAIL_TURN_GRACE + TAIL_TURN_TIME, `slower (${(mid.r.t - mid.on).toFixed(2)} s)`);
  // a flick shorter than the grace: nothing
  const flick = LONG_HOLD();
  let on = null;
  const rf = ride(flick, hold(3), { secs: 10, untilS: LONG.end + 5, steer: (b, t) => (b.tailTurnLock > 0 && on === null && (on = t), on !== null && t - on > 1 && t - on < 1.1 ? 1 : 0) });
  assert.equal(rf.cause, null, `a 0.1 s flick: ${rf.cause}`);
  // the bail on the stick, not the lean: a load fall still reads as one
  const stuck = ride(board(HILL.s + 12), hold(0), { secs: 8, steer: false });
  assert.equal(stuck.cause, 'tail');
  assert.equal(stuck.turned, false);
});

test('commit and the turn comes back: the scrape stops, the lock lets go, the stick turns the board', () => {
  // (an editor hill of 18 m over 30 m: a face with no ruts, whose grooves would hold a light steer on their own)
  setSection({ format: 'trailfloat-section', version: 0, name: 'big hill', author: 'tests', zone: { a: 3790, b: 3960 }, features: [], height: [{ id: 'h1', s: 3868, dy: 18, span: 30 }] });
  try {
    let topS = 0;
    let top = -Infinity;
    for (let s = 3820; s < 3920; s += 0.5) {
      const h = surfaceHeight(trailX(s), s);
      if (h > top) (top = h), (topS = s);
    }
    const sim = board(topS + 1, { v0: 2 });
    sim.obstacles = false;
    for (let t = 0; t < 4 && sim.tailTurnLock === 0; t += DT) sim.step(DT, { thr: 0, steer: 0, jump: false, kick: 0 });
    assert.ok(sim.tailTurnLock > 0 && !sim.crashed, 'locked on the face');
    let free = null;
    for (let u = 0; u < 3; u += DT) {
      sim.step(DT, { thr: 1, steer: 0, jump: false, kick: 0 });
      if (sim.tailTurnLock === 0 && sim.tailTurnGate === 1) {
        free = u;
        break;
      }
    }
    assert.ok(free !== null && free < 1, `the lock let go ${free?.toFixed(2)} s after the commit`);
    // twins from here: the stick at 0.4 against the stick centred
    const twin = Object.assign(Object.create(BoardSim.prototype), sim);
    for (let u = 0; u < 0.4; u += DT) {
      sim.step(DT, { thr: 1, steer: 0.4, jump: false, kick: 0 });
      twin.step(DT, { thr: 1, steer: 0, jump: false, kick: 0 });
    }
    assert.ok(!sim.crashed, `${sim.crashCause}`);
    assert.equal(sim.tailTurnLock, 0);
    assert.ok(Math.abs(wrapAngle(sim.yaw - twin.yaw)) > 0.05, `it turns (${wrapAngle(sim.yaw - twin.yaw).toFixed(3)} rad more than not steering)`);
  } finally {
    setSection(null);
  }
});

test('the lock blocks the low-speed turn too (lowTurn, under 10 mph) and Redwood the same', () => {
  // two boards side by side, the stick centred and at 0.2: under 10 mph and locked, the same heading step for step
  for (const redwood of [false, true]) {
    const a = board(LONG.s - 5, { v0: 3, redwood });
    const b = board(LONG.s - 5, { v0: 3, redwood });
    a.lowTurn = b.lowTurn = true;
    let slow = 0;
    for (let t = 0; t < 10; t += DT) {
      const locked = a.tailTurnLock > 0;
      a.step(DT, { thr: hold(3)(a), steer: 0, jump: false, kick: 0 });
      b.step(DT, { thr: hold(3)(b), steer: locked ? 0.2 : 0, jump: false, kick: 0 });
      if (!(locked && a.tailTurnLock > 0)) {
        if (slow > 0) break;
        continue;
      }
      if (Math.abs(a.v) < LOW_TURN_V) slow += DT;
      assert.equal(b.yaw, a.yaw, `Redwood ${redwood}, ${t.toFixed(2)} s`);
    }
    assert.ok(slow > 2, `locked under 10 mph for ${slow.toFixed(2)} s (Redwood ${redwood})`);
    assert.ok(!a.crashed && !b.crashed);
  }
});

test('the lock, riding switch: the same law (mirrored by travelSign)', () => {
  // creeping down the plunge, stick hard over once it drags: both ways a turned fall at the same moment after the lock
  const go = (sw) => {
    const sim = board(HILL.s + 12, { v0: 1, sw });
    let on = null;
    const r = ride(sim, hold(1), { secs: 8, sw, steer: (b, t) => (b.tailTurnLock > 0 && on === null && (on = t), on !== null ? 0.9 : 0) });
    return { r, after: r.t - on };
  };
  const f = go(1);
  const b = go(-1);
  assert.equal(f.r.cause, 'tail');
  assert.equal(b.r.cause, 'tail');
  assert.ok(f.r.turned && b.r.turned, 'both turned');
  assert.ok(Math.abs(f.after - b.after) < 0.05, `forward ${f.after.toFixed(3)} s, switch ${b.after.toFixed(3)} s after the lock`);
});

test('the lock is the player\'s only: a board without tailDrag steers on a face as ever, and one that never scrapes is never gated', () => {
  const a = new BoardSim([], HILL.s + 12);
  a.v = 1;
  const y0 = a.yaw;
  for (let t = 0; t < 1; t += DT) a.step(DT, { thr: 0, steer: 1, jump: false, kick: 0 });
  assert.ok(!a.crashed || a.crashCause !== 'tail');
  assert.ok(Math.abs(wrapAngle(a.yaw - y0)) > 0.2, 'it turns');
  assert.equal(a.tailTurnLock, 0);
  assert.equal(a.tailTurnGate, 1);
  // committed down the grand hill (never scrapes): the gate stays exactly 1 the whole way, the step its old self
  const c = board(HILL.s - 5, { v0: 5.4 });
  let gate = 1;
  ride(c, (s) => (gate = Math.min(gate, s.tailTurnGate), commit(0.15)(s)), { untilS: HILL.s + 60 });
  assert.equal(gate, 1);
});
