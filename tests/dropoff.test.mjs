// Off a skills feature without a jump is a fall. The owner (2026-12-05): "If you go off an obstacle without pressing jump you
// should fall". physics.js DROP_FALL_H / DROP_LATE (`dropFalls`, `dropAge`): the grounded wheel leaves the timber over a step
// down of more than DROP_FALL_H, faster than MIN_AIR_SPEED, and jump was neither let go from JUMP_EARLY before nor pressed or
// let go by DROP_LATE after: once the wheel is down, cause 'dropoff'. Every feature of the first 31 km and every split's beam.
// Only the drop's end steps down at an end (the other ends are flush with the ground); every side over 0.25 m does.
// Off an END is never this fall (the owner, 2026-12-12: "This obstacle should let you go off the end. Right now if you go
// over it and jump off the end it acts like you went off the side and you bail."): sides only. tests/skillend.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, DROP_FALL_H, DROP_LATE, JUMP_EARLY, LIP_LATE, steerToward } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { surfaceHeight } from '../src/world/land.js';
import { trailSkills, trailBeams, skillPoint, skillLocal } from '../src/world/skillplan.js';
import { CAUSE_FACTOR, FALL_NAME } from '../src/health.js';
import { applyControls } from '../src/controls.js';
import { wrapAngle } from '../src/util.js';
import { DT, MPH } from './helpers.mjs';

const FAR = 31200;
const feats = trailSkills(0, FAR);
const beams = trailBeams(0, FAR);
const every = [...feats, ...beams];
const drops = feats.filter((f) => f.kind === 'drop');
const name = (f) => `${f.kind} at s ${f.s.toFixed(0)}`;
const SPEEDS = [10, 15, 20]; // mph

/**
 * A board on feature f at (u, 0), heading along it (`side` turns it that many radians off its axis, hands off), at `speed`
 * m/s held. `sw` rides it switch (nose back, v negative). `jump(t)` is the button at time t. `drop` is dropFalls. Returns the
 * outcome, the time the wheel left the timber on the ground (`tEdge`) and the step down there.
 */
function ride(f, speed, { u = -6, side = 0, sw = false, jump = () => false, drop = true, seconds = 6, redwood = false, varial = false } = {}) {
  const sim = new BoardSim([], f.s);
  sim.wobbleFalls = false;
  sim.obstacles = false;
  sim.dropFalls = drop;
  if (redwood) applyControls(sim, 'redwood');
  sim.bodyVarial = varial;
  const [x, z] = skillPoint(f, u, 0);
  const yaw = wrapAngle(f.yaw + side);
  Object.assign(sim, { x, z, y: surfaceHeight(x, z), yaw: sw ? wrapAngle(yaw + Math.PI) : yaw, v: sw ? -speed : speed });
  sim.fy = sim.groundY = sim.y;
  sim.moveYaw = sim.yaw;
  if (sw) sim.travelSign = -1;
  const loc = {};
  let tEdge = null;
  let step = 0;
  for (let t = 0; t < seconds && !sim.crashed; t += DT) {
    skillLocal(f, sim.x, sim.z, loc);
    let steer = 0;
    let thr = 0;
    if (side === 0) {
      const back = Math.max(-0.6, Math.min(0.6, (-4.2 / Math.max(2.5, Math.abs(sim.v))) * loc.w));
      const go = wrapAngle(Math.atan2(f.ux + back * f.uz, f.uz - back * f.ux) - (sw ? wrapAngle(sim.yaw + Math.PI) : sim.yaw));
      steer = steerToward(go);
      thr = (sw ? -1 : 1) * Math.max(-1, Math.min(0.85, (speed - Math.abs(sim.v)) * 0.7));
    }
    const was = sim.under;
    const gy = sim.groundY;
    const g0 = sim.grounded;
    sim.step(DT, { thr, steer, jump: jump(t, tEdge) });
    if (was && g0 && sim.under !== was && tEdge === null) {
      tEdge = t;
      step = gy - surfaceHeight(sim.x, sim.z);
    }
    if (tEdge !== null && t > tEdge + 2.5) break;
  }
  return { sim, cause: sim.crashed ? sim.crashCause : null, tEdge, step };
}
/** A tap (pressed 0.05 s, let go) released at time `at`. */
const tapAt = (at) => (t) => t >= at - 0.05 && t < at;

test('the cause has a name, a damage factor and a line; the friends and every board by default never arm it', () => {
  assert.equal(DROP_FALL_H, 0.25);
  assert.equal(DROP_LATE, LIP_LATE);
  assert.equal(CAUSE_FACTOR.dropoff, 1.0);
  assert.equal(FALL_NAME.dropoff, 'riding off a skills feature');
  assert.equal(new BoardSim([], 0).dropFalls, false, 'off by default: main.js turns the player on');
  assert.equal(new Buddy(0).sim.dropFalls, false, 'the friends never');
  assert.ok(drops.length >= 3 && feats.length > 15 && beams.length > 10, `${drops.length} drops, ${feats.length} features, ${beams.length} beams`);
});

test('off the end of every drop without jump at 10, 15, 20 mph: a flight, never this fall (2026-12-12); riding switch the same', () => {
  for (const f of drops) {
    for (const mph of SPEEDS) {
      const v = mph / MPH;
      const off = ride(f, v, { drop: false });
      assert.equal(off.cause, null, `${name(f)} ${mph} mph, dropFalls off: ${off.cause}`);
      assert.ok(off.step > 0.6, `${name(f)}: the end steps down ${off.step.toFixed(2)} m`);
      const on = ride(f, v);
      assert.equal(on.cause, null, `${name(f)} ${mph} mph: ${on.cause}`);
      const sw = ride(f, v, { sw: true });
      assert.equal(sw.cause, null, `${name(f)} ${mph} mph switch: ${sw.cause}`);
      const rw = ride(f, v, { redwood: true });
      assert.equal(rw.sim.dropFalls, true);
      assert.equal(rw.cause, null, `${name(f)} ${mph} mph Redwood: ${rw.cause}`);
    }
  }
});

test('a jump at the edge rides it off: a tap from JUMP_EARLY before to DROP_LATE after, a preload let go there, or jump held through', () => {
  for (const f of drops) {
    for (const mph of SPEEDS) {
      const v = mph / MPH;
      const tE = ride(f, v).tEdge;
      assert.ok(tE !== null, `${name(f)}: left the end`);
      for (const dt of [-0.12, -0.06, 0, 0.05, 0.1]) {
        for (const sw of [false, true]) {
          const r = ride(f, v, { sw, jump: tapAt(tE + dt) });
          assert.notEqual(r.cause, 'dropoff', `${name(f)} ${mph} mph${sw ? ' switch' : ''}, tap let go ${dt} s from the edge`);
          assert.equal(r.cause, null, `${name(f)} ${mph} mph${sw ? ' switch' : ''}, tap ${dt} s: ${r.cause}`);
        }
      }
      // preloaded, let go just before the edge (the lip hop with its charge), and held all the way down
      const pre = ride(f, v, { jump: (t) => t >= tE - 0.6 && t < tE - 0.03 });
      assert.equal(pre.cause, null, `${name(f)} ${mph} mph, preload let go at the edge: ${pre.cause}`);
      const held = ride(f, v, { jump: (t) => t >= tE - 0.6 && t < tE + 1.5 });
      assert.notEqual(held.cause, 'dropoff', `${name(f)} ${mph} mph, jump held through`);
      // too late: let go 0.3 s after the wheel left (past DROP_LATE): off the end, still no fall (2026-12-12)
      const late = ride(f, v, { jump: tapAt(tE + 0.3) });
      assert.notEqual(late.cause, 'dropoff', `${name(f)} ${mph} mph, tap 0.3 s late: ${late.cause}`);
      // a tap is a body varial on the player's Skyline board: at the edge it still rides it off (the lip hop), never this fall
      for (const dt of [-0.05, 0, 0.05]) {
        const vr = ride(f, v, { varial: true, jump: tapAt(tE + dt) });
        assert.notEqual(vr.cause, 'dropoff', `${name(f)} ${mph} mph, varial tap ${dt} s`);
      }
    }
  }
  assert.ok(JUMP_EARLY >= 0.12);
});

test('slower than MIN_AIR_SPEED off the end is stepping off: no fall', () => {
  for (const f of drops) {
    const r = ride(f, 1.8, { u: f.L - 1.5, seconds: 4 });
    assert.ok(r.tEdge !== null, `${name(f)}: rolled off`);
    assert.equal(r.cause, null, `${name(f)} at 1.8 m/s: ${r.cause}`);
  }
});

test('off a side without jump: every feature and beam whose side stands over DROP_FALL_H is a fall, a lower one is not, the ends of the others never', () => {
  let fell = 0;
  let kept = 0;
  for (const f of every) {
    for (const mph of SPEEDS) {
      const v = mph / MPH;
      // along it and off its far end: only a drop's end steps down, and no end is this fall (2026-12-12)
      const end = ride(f, v);
      if (f.kind !== 'drop') assert.ok(end.step < DROP_FALL_H, `${name(f)}: its end steps ${end.step.toFixed(2)} m`);
      assert.equal(end.cause, ride(f, v, { drop: false }).cause, `${name(f)} ${mph} mph along it: ${end.cause}`); // (a beam's run-out may hold a rock)
      for (const side of [-0.5, 0.5]) {
        const today = ride(f, v, { u: f.L / 2, side, drop: false, seconds: 2.5 });
        assert.notEqual(today.cause, 'dropoff');
        if (today.cause !== null || today.tEdge === null) continue; // (into water beside a split, or never left it: not this rule)
        const r = ride(f, v, { u: f.L / 2, side, seconds: 2.5 });
        if (today.step > DROP_FALL_H + 0.02) {
          assert.equal(r.cause, 'dropoff', `${name(f)} ${mph} mph off its side (${today.step.toFixed(2)} m): ${r.cause}`);
          fell++;
        } else if (today.step < DROP_FALL_H - 0.02) {
          assert.equal(r.cause, null, `${name(f)} ${mph} mph off its low side (${today.step.toFixed(2)} m): ${r.cause}`);
          kept++;
        }
      }
    }
  }
  assert.ok(fell > 100 && kept > 20, `${fell} falls, ${kept} low sides ridden off`);
});

test('after the fall a respawn rides on: no second fall off the same timber', () => {
  for (const f of drops) {
    const r = ride(f, 15 / MPH, { u: f.L / 2, side: 0.5, seconds: 2.5 }); // (off its side: its end is never this fall)
    assert.equal(r.cause, 'dropoff');
    const sim = r.sim;
    sim.respawn();
    assert.equal(sim.crashed, false);
    let last = null; // (the timber last under the wheel: a later feature along the trail is its own)
    for (let t = 0; t < 4; t += DT) {
      if (sim.under) last = sim.under;
      sim.step(DT, { thr: Math.max(-1, Math.min(0.85, (6 - sim.v) * 0.7)), steer: 0, jump: false });
      assert.ok(!(sim.crashed && sim.crashCause === 'dropoff' && last === f), `${name(f)}: a second fall off it after the respawn`);
      if (sim.crashed) break;
    }
  }
});
