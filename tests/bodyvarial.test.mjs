// The body varial (the owner, 2026-12-05: "A quick tap of jump should do a body varial.  Body Varial: Jump flat-footed and
// spin your body 180 degrees in the air while the board stays put, landing in your switch stance. But to make it harder i
// say since you are now in switch position the left stick should be reversed.  So you would have to press jump, while in
// the air reverse the left stick to keep momentum, otherwise you go down.  Easy when standing still, harder at speed.").
// Then, 2026-12-05: "The jump button for the body variable is screwing me up.  Make it a separate button.  The circle button
// should be the trick button." The jump never does one now; the Trick button (sim.trick(): B / Circle, V, touch Trick) does.
// physics.js "body varial" (the header) and docs/features/body-varial.md. The stick here is the raw stick (input.thr:
// + is up), as the player holds it; the board reads it through `stance`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, V_HOP, JUMP_BUFFER, VARIAL_TIME, VARIAL_GRACE, VARIAL_SAFE_V, VARIAL_WRONG, JUMP_EARLY } from '../src/rider/physics.js';
import { trailObstacles, trailDrops } from '../src/world/land.js';
import { applyControls, varialOn } from '../src/controls.js';
import { Buddy } from '../src/rider/buddy.js';
import { CAUSE_FACTOR, FALL_NAME, damageFor } from '../src/health.js';
import { autopilotSteer, cruise, DT, MPH } from './helpers.mjs';

const MPH10 = 10 / MPH;

/**
 * Ride up to `speed` on a level, straight bit of trail (no rocks), then press Trick (sim.trick(), once) or, with `tap`, hold
 * jump for `tap` s instead, and from the press on hold the raw stick `stick(tRel, sim)` (tRel: s since the press). Returns
 * the sim and what happened, after `after` s more.
 */
/** A stick that brings the board to `speed` and holds it there (cruise() settles a little under it at 20 mph). */
const approach = (speed, sim) => Math.max(-1, Math.min(1, (speed - sim.v) * 1.5 + 0.02 * speed));

function varialRide({ speed = MPH10, tap = 0, stick = () => 0.6, after = 2.5, bodyVarial = true, setup = null, start = 1900 } = {}) {
  const sim = new BoardSim([], start);
  sim.obstacles = false;
  sim.bodyVarial = bodyVarial;
  applyControls(sim, 'skyline');
  if (setup) setup(sim);
  const r = { sim, pressed: null, events: [], pops: [], yaw0: 0, yawSpin: 0, vPress: 0, vEnd: 0, crashAt: null, landAt: null, minV: Infinity };
  sim.onVarial = (phase) => {
    r.events.push(phase);
    if (phase === 'land') r.landAt = r.t;
  };
  sim.onPop = (up, bonk) => r.pops.push({ up, bonk });
  sim.onCrash = () => (r.crashAt = r.t);
  for (let t = 0; t < 30; t += DT) {
    r.t = r.pressed === null ? 0 : t - r.pressed;
    if (r.pressed === null) {
      const level = sim.grounded && Math.abs(sim.slope) < 0.04 && Math.abs(sim.vy) < 0.2 && Math.abs(sim.steer) < 0.15;
      if (t > 1 && level && Math.abs(sim.v - speed) < 0.25) {
        r.pressed = t;
        r.yaw0 = sim.yaw;
        r.vPress = sim.v;
        r.t = 0;
      }
    }
    const tr = r.pressed === null ? -1 : t - r.pressed;
    const thr = tr < 0 ? approach(speed, sim) : stick(tr, sim);
    if (tr === 0 && !tap) sim.trick();
    sim.step(DT, { thr, kick: thr, steer: autopilotSteer(sim), jump: tr >= 0 && tr < tap });
    if (tr >= 0 && sim.varial > 0) r.yawSpin = Math.max(r.yawSpin, Math.abs(sim.yaw - r.yaw0));
    if (tr >= 0) r.minV = Math.min(r.minV, sim.v);
    if (sim.crashed || tr > tap + after) break;
  }
  assert.ok(r.pressed !== null, `reached ${(speed * MPH).toFixed(1)} mph on a level bit`);
  r.vEnd = sim.v;
  return r;
}

test('a tap of jump of any length is never a varial, Skyline or not: the same ride, step for step, as a plain board', () => {
  for (const tap of [0.05, 0.08, 0.1, 0.12, 0.15, 0.18, 0.2, 0.25, 0.3, 0.4, 0.5]) {
    const on = varialRide({ tap, stick: () => 0.5, after: 1.5 });
    const off = varialRide({ tap, stick: () => 0.5, after: 1.5, bodyVarial: false });
    assert.equal(on.sim.varials, 0, `a ${tap} s press`);
    assert.deepEqual(on.events, []);
    assert.equal(on.sim.stance, 1);
    for (const k of ['x', 'z', 'y', 'v', 'yaw', 'stoodUp', 'buffered']) assert.equal(on.sim[k], off.sim[k], `${tap} s: ${k}`);
    assert.deepEqual(on.pops, off.pops, `${tap} s: the same hops`);
  }
  // a tap made in the air that lands inside the jump buffer: the buffered hop, as on a plain board
  const air = (bodyVarial, tapAt = null) => {
    const sim = new BoardSim([], 1900);
    sim.obstacles = false;
    sim.bodyVarial = bodyVarial;
    sim.jumpBuffer = JUMP_BUFFER;
    const ev = [];
    sim.onVarial = (p) => ev.push(p);
    let land = null;
    for (let n = 0; n < 700; n++) {
      const wasAir = !sim.grounded;
      const jump = (n >= 300 && n < 306) || (tapAt !== null && n >= tapAt && n < tapAt + 4); // a hop, then (tapAt) a tap in its flight
      sim.step(DT, { thr: cruise(MPH10)(sim), steer: autopilotSteer(sim), jump });
      if (n > 306 && land === null && wasAir && sim.grounded) land = n;
    }
    return { sim, ev, land };
  };
  const dry = air(false);
  assert.ok(dry.land > 306, 'the hop came down');
  const tapAt = dry.land - 7; // (let go 3 steps before touchdown: inside JUMP_BUFFER)
  const a = air(true, tapAt);
  const b = air(false, tapAt);
  assert.ok(b.sim.buffered >= 1, 'the buffered hop happened');
  assert.equal(a.sim.buffered, b.sim.buffered);
  assert.deepEqual(a.ev, []);
  for (const k of ['x', 'z', 'y', 'v']) assert.equal(a.sim[k], b.sim[k], k);
});

test('Trick on the ground moving: a plain hop and the spin together; the board keeps its heading and way; standing still the spin alone', () => {
  const r = varialRide({ stick: (t) => (t < 0.2 ? 0.6 : -0.6), after: 1 });
  assert.equal(r.pops.length, 1, 'one hop');
  assert.ok(Math.abs(r.pops[0].up - V_HOP) < 1e-9 && r.pops[0].bonk === 0, `a plain hop: ${JSON.stringify(r.pops)}`);
  assert.deepEqual(r.events, ['start', 'land']);
  assert.equal(r.sim.varials, 1);
  assert.equal(r.sim.stance, -1);
  assert.equal(r.sim.tricks, 1);
  assert.ok(r.yawSpin < 0.06, `the heading moved ${r.yawSpin.toFixed(3)} rad during the spin`);
  assert.ok(r.minV > 0.8 * r.vPress, `the board kept going forward: ${r.vPress.toFixed(2)} -> least ${r.minV.toFixed(2)} m/s`);
  assert.equal(r.sim.travelSign, 1, 'still travelling nose first');
  assert.equal(r.sim.crashed, false, 'the hop lands under the spin: no hard or crooked landing');
  assert.ok(Math.abs(r.landAt - VARIAL_TIME) < 0.05, `landed ${r.landAt.toFixed(2)} s after the press`);
  const still = varialRide({ speed: 0, stick: () => 0, after: 1 });
  assert.equal(still.pops.length, 0, 'standing still nothing hops (JUMP_MIN_SPEED): the board stays put');
  assert.equal(still.sim.varials, 1);
});

test('Trick in the air: the spin starts in flight, and the ride lands and goes on', () => {
  const sim = new BoardSim([], 1900);
  sim.obstacles = false;
  sim.bodyVarial = true;
  applyControls(sim, 'skyline');
  const ev = [];
  let pops = 0;
  sim.onVarial = (p) => ev.push(p);
  sim.onPop = () => pops++;
  let hopAt = -1;
  let trickAt = -1;
  let startedInAir = null;
  let flipAt = -1;
  for (let t = 0; t < 6; t += DT) {
    if (hopAt < 0 && t > 2 && sim.grounded && Math.abs(sim.v - MPH10) < 0.5) hopAt = t;
    if (hopAt >= 0 && trickAt < 0 && !sim.grounded && t - hopAt > 0.06) {
      trickAt = t;
      sim.trick();
    }
    const tr = trickAt < 0 ? -1 : t - trickAt;
    if (flipAt < 0 && sim.stance < 0) flipAt = t;
    // the stick: cruise; reversed (raw down) from 0.2 s after the trick
    const thr = tr < 0.2 ? cruise(MPH10)(sim) : -0.35;
    sim.step(DT, { thr, kick: thr, steer: autopilotSteer(sim), jump: hopAt >= 0 && t - hopAt < 0.05 });
    if (startedInAir === null && sim.varial > 0) startedInAir = !sim.grounded;
    if (sim.crashed) break;
  }
  assert.ok(trickAt > 0, 'pressed in the air');
  assert.equal(pops, 1, 'the jump\'s own hop only: Trick in the air adds none');
  assert.equal(startedInAir, true, 'the spin began in flight');
  assert.deepEqual(ev, ['start', 'land']);
  assert.ok(Math.abs(flipAt - trickAt - VARIAL_TIME) < 0.05);
  assert.equal(sim.crashed, false, `${sim.crashCause}`);
  assert.equal(sim.stance, -1);
});

test('Trick is one trick: a press inside the spin does nothing; a new press after it lands is the next', () => {
  const r = varialRide({
    stick: (t) => (t < 0.2 ? 0.6 : t < 1.4 ? -0.4 : 0.4),
    after: 3,
    setup: (s) => {
      const step = s.step.bind(s);
      let n = 0;
      s.step = (dt, input) => {
        if (s.varial > 0 || n > 0) n++;
        if (n > 0 && n < 40) s.trick(); // (held, as a key's repeats or a pad's held button would be: every step of the spin)
        if (n === 150) s.trick(); // (about 1.25 s on: landed, a new press)
        return step(dt, input);
      };
    },
  });
  assert.equal(r.sim.varials, 2);
  assert.equal(r.sim.stance, 1, 'regular again');
  assert.equal(r.sim.crashed, false);
  assert.ok(r.vEnd > 0.8 * r.vPress, `${r.vPress.toFixed(2)} -> ${r.vEnd.toFixed(2)} m/s`);
});

test('Trick does nothing where varials are off (Redwood, the tutorial, the friends) or once down', () => {
  const off = varialRide({ bodyVarial: false, stick: () => 0.6, after: 1.5 });
  assert.equal(off.sim.varials, 0);
  assert.equal(off.pops.length, 0, 'no hop either');
  assert.equal(off.sim.trickDue, false);
  const red = new BoardSim([], 1900);
  applyControls(red, 'redwood');
  red.trick();
  assert.equal(red.trickDue, false, 'Redwood: nothing');
  assert.equal(varialOn('redwood'), false);
  const down = new BoardSim([], 1900);
  down.bodyVarial = true;
  down.crash('rock');
  down.trick();
  assert.equal(down.trickDue, false, 'in a fall: nothing');
});

test('a Trick press is never a jump release: preloaded on a rock, it is the plain hop, no bonk, no boost', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const sim = new BoardSim([], rock.s - 7 * 4);
  sim.bodyVarial = true;
  const pops = [];
  sim.onPop = (up, bonk) => pops.push({ up, bonk });
  let boosted = false;
  sim.onBoost = () => (boosted = true);
  let pressed = false;
  for (let t = 0; t < 8; t += DT) {
    const near = Math.hypot(sim.x - rock.x, sim.z - rock.z) < 2.5;
    if (!pressed && near && sim.preload > 0.5) {
      pressed = true;
      sim.trick();
    }
    sim.step(DT, { thr: cruise(7)(sim), steer: aimAt(sim, rock), jump: true }); // (jump held all along: preloading, never let go) // (jump held all along: preloading, never let go)
    if (pressed && sim.grounded && sim.varialGrace > 0) break;
    if (sim.crashed) break;
  }
  assert.ok(pressed, 'reached the rock preloaded');
  assert.ok(pops.length >= 1);
  assert.ok(Math.abs(pops[0].up - V_HOP) < 1e-9 && pops[0].bonk === 0, `the trick's hop: ${JSON.stringify(pops)}`);
  assert.equal(boosted, false);
  assert.equal(sim.preload, 0, 'the charge dropped');
});

test('at 10 mph: reversing the stick in the air keeps the momentum; still held the old way after the grace, a fall', () => {
  // reversed in the air (raw stick down from 0.25 s, before the landing at 0.42 s): rides on, at speed
  const kept = varialRide({ stick: (t) => (t < 0.25 ? 0.6 : -cruiseRaw(t)), after: 3 });
  assert.equal(kept.sim.crashed, false);
  assert.ok(kept.vEnd > 0.9 * kept.vPress, `${(kept.vPress * MPH).toFixed(1)} -> ${(kept.vEnd * MPH).toFixed(1)} mph`);
  // never reversed: down once the grace is out, cause 'varial'
  const old = varialRide({ stick: () => 0.6 });
  assert.equal(old.sim.crashed, true);
  assert.equal(old.sim.crashCause, 'varial');
  const due = VARIAL_TIME + VARIAL_GRACE;
  assert.ok(Math.abs(old.crashAt - due) < 0.05, `down ${old.crashAt.toFixed(2)} s after the press (due ${due.toFixed(2)})`);
  // the grace holds a wrong lean at nothing: no braking on it before the verdict
  assert.ok(old.sim.v > 0.85 * old.vPress, `${old.vPress.toFixed(2)} -> ${old.sim.v.toFixed(2)} m/s at the fall`);
  // a small lean the old way (under VARIAL_WRONG) is no fall; neutral neither
  assert.equal(varialRide({ stick: () => VARIAL_WRONG * 0.8 }).sim.crashed, false);
  assert.equal(varialRide({ stick: () => 0 }).sim.crashed, false);
});
// the stick a player holds to keep about 10 mph, pulled the new way (down)
const cruiseRaw = () => 0.35;

test('reversing in the grace, after the landing, is in time too', () => {
  const r = varialRide({ stick: (t) => (t < VARIAL_TIME + VARIAL_GRACE * 0.6 ? 0.6 : -0.4), after: 2 });
  assert.equal(r.sim.crashed, false);
  assert.equal(r.sim.stance, -1);
  const late = varialRide({ stick: (t) => (t < VARIAL_TIME + VARIAL_GRACE + 0.05 ? 0.6 : -0.4) });
  assert.equal(late.sim.crashCause, 'varial', 'after the grace it is too late');
});

test('harder at speed: walking pace and faster fall, standing still never does, and the fall costs more the faster', () => {
  for (const mph of [3, 10, 20]) {
    const r = varialRide({ speed: mph / MPH, stick: () => 0.7 });
    assert.equal(r.sim.crashCause, 'varial', `${mph} mph, the stick the old way`);
  }
  // standing still, the stick shoved the old way: the board just rolls off the way the rider now faces (riding switch)
  const still = varialRide({ speed: 0, stick: () => 0.7, after: 3 });
  assert.equal(still.sim.crashed, false);
  assert.equal(still.sim.varials, 1);
  assert.ok(still.sim.v < -1, `rolled tail first at ${still.sim.v.toFixed(2)} m/s: the stick drives toward the rider's new front`);
  assert.equal(varialRide({ speed: 0.5, stick: () => 0.7 }).sim.crashed, false, 'about 1 mph');
  assert.ok(VARIAL_SAFE_V > 0.8 && VARIAL_SAFE_V < 1, 'about 2 mph');
  // the damage: a modest fall that grows with speed
  assert.equal(CAUSE_FACTOR.varial, 0.8);
  assert.equal(FALL_NAME.varial, 'a body varial');
  const d = (mph) => damageFor('varial', mph / MPH);
  assert.ok(d(3) < d(10) && d(10) < d(20), `${d(3)}, ${d(10)}, ${d(20)}`);
  assert.ok(d(10) < damageFor('rock', MPH10), 'softer than hitting a rock');
});

test('a tap of jump against a rock is the bonk, as ever, never a varial (Skyline, bodyVarial on)', () => {
  const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
  const run = (releaseBefore) => {
    const sim = new BoardSim([], rock.s - 7 * 4);
    sim.bodyVarial = true;
    const r = { pops: [], events: [] };
    sim.onPop = (up, bonk) => r.pops.push({ up, bonk });
    sim.onVarial = (p) => r.events.push(p);
    // a dry run finds when the wheel meets it
    const contact = (() => {
      const s = new BoardSim([], rock.s - 7 * 4);
      for (let t = 0; t < 8; t += DT) {
        s.step(DT, { thr: cruise(7)(s), steer: aimAt(s, rock), jump: false });
        if (s.contactAge === 0 && Math.abs(s.z - rock.z) < 1.5) return t;
      }
      throw new Error('never met the rock');
    })();
    const release = contact - releaseBefore;
    for (let t = 0; t < contact + 1.5; t += DT) {
      sim.step(DT, { thr: cruise(7)(sim), steer: aimAt(sim, rock), jump: t >= release - 0.08 && t < release });
      if (sim.crashed) break;
    }
    return { ...r, sim };
  };
  const onTime = run(0.05);
  assert.ok(onTime.pops.length === 1 && onTime.pops[0].bonk > 0.8, `bonked: ${JSON.stringify(onTime.pops)}`);
  assert.deepEqual(onTime.events, [], 'no varial');
  assert.equal(onTime.sim.stance, 1);
  const early = run(JUMP_EARLY - 0.03); // (inside the early window: it waits for the rock, then bonks)
  assert.ok(early.pops.length === 1 && early.pops[0].bonk > 0.5);
  assert.deepEqual(early.events, []);
  const far = run(0.6); // (well before: nothing in reach, the plain hop)
  assert.deepEqual(far.events, [], 'no varial');
  assert.ok(far.pops.length >= 1 && far.pops[0].bonk === 0 && Math.abs(far.pops[0].up - V_HOP) < 1e-9, 'the plain hop');
});

/** Steer at an obstacle (as the jump tests do, simply). */
function aimAt(sim, ob) {
  const want = Math.atan2(ob.x - sim.x, ob.z - sim.z);
  let e = want - sim.yaw;
  while (e > Math.PI) e -= 2 * Math.PI;
  while (e < -Math.PI) e += 2 * Math.PI;
  return Math.max(-1, Math.min(1, -e * 3));
}

test('a lip keeps its hop: a tap let go just before the wheel rolls off one is the lip hop, never a varial', () => {
  const d = trailDrops(0, 3000).find((d) => d.h > 0.7);
  const speed = 6;
  const leaveAt = (() => {
    const s = new BoardSim([], d.s - speed * 4);
    s.obstacles = false;
    for (let t = 0; t < 8; t += DT) {
      s.step(DT, { thr: cruise(speed)(s), steer: autopilotSteer(s), jump: false });
      if (!s.grounded && t > 1) return t;
    }
    throw new Error('never left the lip');
  })();
  const sim = new BoardSim([], d.s - speed * 4);
  sim.obstacles = false;
  sim.bodyVarial = true;
  const ev = [];
  const pops = [];
  sim.onVarial = (p) => ev.push(p);
  sim.onPop = (up) => pops.push(up);
  for (let t = 0; t < leaveAt + 1.5; t += DT) {
    const release = leaveAt - 0.04;
    sim.step(DT, { thr: cruise(speed)(sim), steer: autopilotSteer(sim), jump: t >= release - 0.08 && t < release });
    if (sim.crashed) break;
  }
  assert.deepEqual(ev, [], 'no varial');
  assert.equal(pops.length, 1, 'the lip hop');
  assert.ok(Math.abs(pops[0] - V_HOP) < 1e-9);
  assert.equal(sim.stance, 1);
  assert.equal(sim.varials, 0);
});

test('off: a plain board (the friends, Redwood, the tutorial, any test that does not ask) hops on a tap as ever', () => {
  const off = varialRide({ bodyVarial: false, tap: 0.1, stick: () => 0.6, after: 1.5 });
  assert.equal(off.sim.varials, 0);
  assert.equal(off.sim.stance, 1);
  assert.equal(off.pops.length, 1);
  assert.ok(Math.abs(off.pops[0].up - V_HOP) < 1e-9, 'the old tap hop');
  assert.equal(off.sim.crashed, false);
  // who gets it: the player in Skyline, riding, never in the tutorial
  assert.equal(varialOn('skyline'), true);
  assert.equal(varialOn('redwood'), false, 'Redwood: no Trick');
  assert.equal(varialOn('skyline', { tutorial: true }), false, 'never in Learn to ride');
  assert.equal(varialOn('skyline', { riding: false }), false, 'not on the title screen');
  // a fresh board, applyControls either way, and a friend's board: off
  const b = new BoardSim([], 0);
  assert.equal(b.bodyVarial, false);
  applyControls(b, 'skyline');
  assert.equal(b.bodyVarial, false, 'applyControls never turns it on (tests ride Skyline boards as plain boards)');
  assert.equal(new Buddy(0).sim.bodyVarial, false);
  assert.equal(new Buddy(0).sim.stance, 1);
});

test('a respawn stands the rider regular again, and a jump pressed and let go during the spin does nothing', () => {
  const r = varialRide({ stick: () => 0.6 });
  assert.equal(r.sim.crashCause, 'varial');
  r.sim.respawn();
  assert.equal(r.sim.stance, 1);
  assert.equal(r.sim.varial, 0);
  // a second tap inside the spin
  const twice = varialRide({
    stick: (t) => (t < 0.2 ? 0.6 : -0.6),
    after: 1.5,
    setup: (s) => {
      const step = s.step.bind(s);
      let n = 0;
      s.step = (dt, input) => {
        if (s.varial > 0 || n > 0) n++;
        const again = n > 30 && n < 36; // (about 0.25 s after the first press, 0.05 s long)
        return step(dt, { ...input, jump: input.jump || again });
      };
    },
  });
  assert.equal(twice.sim.varials, 1, 'one varial');
  assert.equal(twice.sim.stance, -1);
  assert.equal(twice.pops.length, 1, 'the trick\'s own hop only: the jump in the spin did nothing');
});
