// Game feel: the jump buffer, coyote time and the bonk hit stop (physics.js header "game feel";
// docs/features/controls.md "Game feel: buffer, coyote, hit stop"). The owner, after a cheat sheet's game-feel
// tips: "Try it but don't merge it to main yet.  Do it on a branch". The owner's jump is the RELEASE of a held
// button (tests/jump.test.mjs): nothing here may change when a release on the ground counts, or how big it is.
// Both windows are a BoardSim field, 0 by default (the friends, the autopilot, every other test): main.js sets
// the player's from JUMP_BUFFER and COYOTE.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BoardSim, JUMP_BUFFER, COYOTE, HIT_STOP, LIP_LATE, PRELOAD_TAP, V_HOP, airPace } from '../src/rider/physics.js';
import { obstacleAt, trailObstacles, trailDrops } from '../src/world/land.js';
import { applyControls } from '../src/controls.js';
import { Buddy } from '../src/rider/buddy.js';
import { autopilotSteer, cruise, DT } from './helpers.mjs';

const FLAT = 2617; // a level, straight stretch of forest trail (tests/jump.test.mjs)

test('the defaults: a tenth of a second each, 60 ms of hit stop; a board is born with both windows off (the friends too)', () => {
  assert.equal(JUMP_BUFFER, 0.1);
  assert.equal(COYOTE, 0.1);
  assert.equal(HIT_STOP, 0.06);
  assert.ok(COYOTE < LIP_LATE + PRELOAD_TAP, 'a coyote press is still a tap: never a long hold');
  const sim = new BoardSim([], 0);
  assert.equal(sim.jumpBuffer, 0);
  assert.equal(sim.coyote, 0);
  const b = new Buddy(0);
  assert.equal(b.sim.jumpBuffer, 0);
  assert.equal(b.sim.coyote, 0);
});

/** Ride `secs` with the autopilot; `press(sim, t)` holds the button; returns a hash of every step and the pops. */
function rideHash({ start, secs, clock = 1, target, press, buffer = 0, coyote = 0, redwood = false }) {
  const sim = new BoardSim([], start);
  sim.clock = clock;
  sim.pace = airPace(clock); // (as main.js sets the player's)
  sim.jumpBuffer = buffer;
  sim.coyote = coyote;
  if (redwood) applyControls(sim, 'redwood');
  const h = createHash('sha1');
  const pops = [];
  sim.onPop = (u, b, c) => {
    pops.push(b);
    h.update(`pop ${u} ${b} ${c};`);
  };
  let held = false;
  for (let t = 0; t < secs && !sim.crashed; t += DT) {
    held = press(sim, t, held);
    sim.step(DT, { thr: cruise(target)(sim), steer: autopilotSteer(sim), jump: held, kick: 0 });
    h.update(`${sim.x},${sim.z},${sim.y},${sim.v},${sim.fvy},${sim.grounded},${sim.preload},${sim.tuck};`);
  }
  return { hash: h.digest('hex'), pops, sim };
}

test('presses that go down on the ground ride bit for bit the same with both windows on: holds, taps, bonks, lips', () => {
  // a 0.08 s tap or a 0.3 s preload every so often, but only ever STARTED with the wheel down (a release may still come
  // in the air, at a lip: LIP_LATE's, as it was)
  const groundTaps = (len, every) => (sim, t, held) => (held ? (t % every) < len : sim.grounded && (t % every) < DT);
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const drop = trailDrops(0, 3000)[0];
  let pops = 0;
  for (const clock of [1, 1.25])
    for (const [start, target, press] of [
      [0, 8, groundTaps(0.08, 0.5)],
      [rock.s - 40, 7, groundTaps(0.3, 0.7)],
      [drop.s - 30, 9, groundTaps(0.08, 0.29)],
    ]) {
      const off = rideHash({ start, secs: 12, clock, target, press });
      const on = rideHash({ start, secs: 12, clock, target, press, buffer: JUMP_BUFFER, coyote: COYOTE });
      assert.equal(on.hash, off.hash, `start ${start} clock ${clock}`);
      pops += off.pops.length;
    }
  assert.ok(pops > 40, `${pops} jumps ridden`);
});

/**
 * Hop on flat ground at `mph`, then tap in the air (press one step, let go after `tap` s) so the release comes
 * `before` wall seconds before the touchdown (found by riding it once without). Riding switch with `sw` -1.
 */
function bufferedTap({ before, buffer = JUMP_BUFFER, clock = 1, sw = 1, tap = 0.05, redwood = false }) {
  const make = () => {
    const sim = new BoardSim([], FLAT);
    sim.obstacles = false;
    sim.clock = clock;
    sim.pace = airPace(clock); // (as main.js sets the player's)
    sim.jumpBuffer = buffer;
    if (redwood) applyControls(sim, 'redwood');
    if (sw < 0) sim.yaw += Math.PI;
    sim.travelSign = sw;
    sim.v = sw * 7;
    return sim;
  };
  const input = (sim, jump) => ({ thr: sw * Math.max(-1, Math.min(0.85, (7 - sw * sim.v) * 0.7)), steer: 0, jump, kick: 0 });
  // the first run: when does the hop's flight come down?
  const dry = make();
  let n = 0;
  let land = null;
  for (; n < 400 && land === null; n++) {
    const wasAir = !dry.grounded;
    dry.step(DT, input(dry, n >= 10 && n < 20));
    if (wasAir && dry.grounded) land = n;
  }
  assert.ok(land !== null && land > 40, 'the hop lands');
  const relStep = land - Math.round((before * clock) / DT); // (the step the button is let go on)
  const pressStep = relStep - Math.round((tap * clock) / DT);
  const sim = make();
  const pops = [];
  sim.onPop = (u, b, c) => pops.push({ u, b, c, n: k });
  let k = 0;
  let landed = null;
  sim.onLand = () => landed === null && k > 20 && (landed = k);
  for (; k < land + 60; k++) {
    const jump = (k >= 10 && k < 20) || (k >= pressStep && k < relStep);
    sim.step(DT, input(sim, jump));
  }
  return { sim, pops, landed, land };
}

test('the buffer: a tap in the air let go just before touchdown hops on landing, a plain hop; too early, or switched off, nothing', () => {
  const r = bufferedTap({ before: 0.05 });
  assert.equal(r.pops.length, 2, 'the hop, then the buffered one');
  assert.equal(r.pops[1].n, r.land, 'on the touchdown step itself');
  assert.equal(r.pops[1].u, V_HOP);
  assert.equal(r.pops[1].b, 0, 'never a bonk');
  assert.equal(r.pops[1].c, 0, 'no charge');
  assert.equal(r.sim.buffered, 1);
  assert.equal(r.landed, r.land, 'it touched down when the dry run did: nothing hopped in the air (no double jump)');
  assert.equal(bufferedTap({ before: 0.15 }).pops.length, 1, 'let go 0.15 s before: too early, as today');
  assert.equal(bufferedTap({ before: 0.05, buffer: 0 }).pops.length, 1, 'JUMP_BUFFER 0: as today');
  assert.equal(bufferedTap({ before: 0.05, tap: 0.25 }).pops.length, 1, 'held in the air, not tapped: nothing on landing');
});

test('the buffer is wall clock (SPEED_SCALE 1.25), mirrored riding switch, and works in Redwood', () => {
  // 0.09 s of wall clock before touchdown: inside at clock 1.25 (0.1125 sim s of a 0.125 window)
  assert.equal(bufferedTap({ before: 0.09, clock: 1.25 }).pops.length, 2);
  assert.equal(bufferedTap({ before: 0.12, clock: 1.25 }).pops.length, 1);
  const sw = bufferedTap({ before: 0.05, sw: -1 });
  assert.equal(sw.pops.length, 2);
  assert.equal(sw.pops[1].u, V_HOP);
  assert.ok(sw.sim.v < 0, 'still riding switch');
  assert.equal(bufferedTap({ before: 0.05, redwood: true }).pops.length, 2);
});

test('a buffered tap landing right at a rock is a plain hop: no bonk, no wait for the rock', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const sim = new BoardSim([], rock.s - 30);
  sim.jumpBuffer = JUMP_BUFFER;
  // ride at it until a rock or root lies 0.4 m ahead of the wheel (well inside JUMP_EARLY's reach at 7 m/s)
  const ahead = () => obstacleAt(sim.x + Math.sin(sim.yaw) * 0.4, sim.z + Math.cos(sim.yaw) * 0.4) > 0 && obstacleAt(sim.x, sim.z) === 0;
  for (let t = 0; t < 10 && !(sim.grounded && ahead()); t += DT) sim.step(DT, { thr: cruise(7)(sim), steer: autopilotSteer(sim), jump: false });
  assert.ok(sim.grounded && ahead(), 'the wheel is just short of a rock');
  // as if coming down from a jump 5 cm above the ground, the tap made and let go in the air (a release AFTER touchdown is
  // an ordinary release on the ground, and that one bonks: tests/jump.test.mjs)
  Object.assign(sim, { grounded: false, airTime: 0.3, tuck: 1, fvy: -1.5, vy: -1.5, fy: sim.y + 0.05, y: sim.y + 0.05 });
  const pops = [];
  sim.onPop = (u, b) => pops.push({ u, b });
  sim.step(DT, { thr: 0, steer: 0, jump: true });
  sim.step(DT, { thr: 0, steer: 0, jump: false });
  assert.ok(!sim.grounded && sim.bufferAge === 0, 'let go in the air: kept for touchdown');
  for (let i = 0; i < 10 && !pops.length; i++) sim.step(DT, { thr: 0, steer: 0, jump: false });
  assert.equal(pops.length, 1, 'it hops on touchdown');
  assert.equal(pops[0].b, 0);
  assert.equal(sim.lastPop, 0);
  assert.equal(sim.jumpWait, 0, 'no wait for the rock');
});

/** In the air as if just off a lip (tuck 0), `at` s ago; press after `pressAt` more, held `hold` s. */
function lipTap({ pressAt, hold = 0.08, coyote = COYOTE, clock = 1, sw = 1, tuck = 0, again = false, redwood = false }) {
  const sim = new BoardSim([], FLAT);
  if (redwood) applyControls(sim, 'redwood');
  sim.obstacles = false;
  sim.clock = clock;
  sim.pace = airPace(clock); // (as main.js sets the player's)
  sim.coyote = coyote;
  if (sw < 0) sim.yaw += Math.PI;
  sim.travelSign = sw;
  sim.v = sw * 8;
  Object.assign(sim, { grounded: false, airTime: DT, fvy: 6, vy: 6, fy: sim.y + 0.1, y: sim.y + 0.1, tuck });
  const pops = [];
  sim.onPop = (u) => pops.push(u);
  const press = Math.round((pressAt * clock) / DT);
  const len = Math.max(1, Math.round((hold * clock) / DT));
  for (let k = 0; k < 120 && !sim.grounded; k++) {
    const on = (k >= press && k < press + len) || (again && k >= press + len + 4 && k < press + 2 * len + 4);
    sim.step(DT, { thr: 0, steer: 0, jump: on, kick: 0 });
  }
  return pops;
}

test('coyote time: a tap pressed just after rolling off a lip still hops when its release is past LIP_LATE; once, never after a jump', () => {
  // pressed 0.08 s off the lip, let go 0.16 s: LIP_LATE (0.12) alone has missed it
  assert.deepEqual(lipTap({ pressAt: 0.08, coyote: 0 }), [], 'COYOTE 0: as today');
  assert.deepEqual(lipTap({ pressAt: 0.08 }), [V_HOP]);
  assert.deepEqual(lipTap({ pressAt: 0.12 }), [], 'pressed past the window');
  assert.deepEqual(lipTap({ pressAt: 0.05, hold: 0.4 }), [], 'held, not tapped: no hop at a late release');
  assert.deepEqual(lipTap({ pressAt: 0.05, tuck: 1 }), [], 'after a jump: no second one');
  assert.deepEqual(lipTap({ pressAt: 0.02, hold: 0.03, again: true }), [V_HOP], 'once per flight');
  // wall clock: 0.09 s of wall after the lip at clock 1.25 is inside; riding switch the same
  assert.deepEqual(lipTap({ pressAt: 0.09, clock: 1.25 }), [V_HOP]);
  assert.deepEqual(lipTap({ pressAt: 0.08, sw: -1 }), [V_HOP]);
  assert.deepEqual(lipTap({ pressAt: 0.08, redwood: true }), [V_HOP], 'Redwood the same');
  // a release inside LIP_LATE is the lip hop as it always was, coyote or not
  assert.deepEqual(lipTap({ pressAt: 0.02, hold: 0.05, coyote: 0 }), [V_HOP]);
});
