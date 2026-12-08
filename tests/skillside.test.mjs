// Into a skills feature from the side is a bail. The owner (2026-12-05): "Hitting the skill obstacles from the side should
// result in a bail." physics.js SIDE_CRASH / SIDE_H (`_sideInto`): the wheel crosses one of the timber's LONG edges onto it,
// where it stands more than SIDE_H over the ground beside it, faster than SIDE_CRASH across that edge: a fall, cause
// 'skillside'. Along it from either end, riding switch too, nothing changes; a wheel in the air above its top has cleared it;
// the friends (sideFalls false) keep the older wall rules. Every feature of the first 31 km and every split's balance beam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, SIDE_CRASH, SIDE_H } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { groundHeight, surfaceHeight } from '../src/world/land.js';
import { trailSkills, trailBeams, skillPoint, skillLocal, skillLineY } from '../src/world/skillplan.js';
import { CAUSE_FACTOR, FALL_NAME } from '../src/health.js';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, cruise, DT } from './helpers.mjs';

const FAR = 31200;
const feats = trailSkills(0, FAR);
const beams = trailBeams(0, FAR);
const every = [...feats, ...beams];
const name = (f) => `${f.kind} at s ${f.s.toFixed(0)}`;
/** How high the timber's side stands at u on side e (+1 / -1), over the ground just inside its edge. */
const sideH = (f, u, e) => {
  const [x, z] = skillPoint(f, u, e * (f.hw - 0.03));
  return skillLineY(f, u) - groundHeight(x, z);
};
/**
 * A board on the ground beside f on side e, 0.5 m out from its edge, aimed to cross the edge at u at `ang` off the timber's
 * axis (pi / 2: square on) at `speed`; `sw` rides it switch (the nose the other way, v negative). Coasts for 1.2 s.
 */
function sendAt(f, u, e, speed, ang, { sw = false, sideFalls = true, air = null } = {}) {
  const out = 0.5;
  const u0 = u - out / Math.tan(ang);
  const [x, z] = skillPoint(f, u0, e * (f.hw + out));
  const sim = new BoardSim([], f.s);
  sim.wobbleFalls = false;
  sim.obstacles = false;
  sim.sideFalls = sideFalls;
  const dx = Math.cos(ang) * f.ux - Math.sin(ang) * e * f.uz;
  const dz = Math.cos(ang) * f.uz + Math.sin(ang) * e * f.ux;
  const yaw = Math.atan2(dx, dz);
  const y = surfaceHeight(x, z);
  Object.assign(sim, { x, z, y, fy: y, groundY: y, yaw: sw ? wrapAngle(yaw + Math.PI) : yaw, v: sw ? -speed : speed });
  sim.moveYaw = sim.yaw;
  if (sw) sim.travelSign = -1;
  if (air) {
    // in flight: at `air.y` (world height), rising at air.vy
    Object.assign(sim, { grounded: false, fy: air.y, y: air.y, fvy: air.vy, vy: air.vy });
  }
  let on = false;
  let flewOn = false; // got onto it from the air (off a bank of the ground beside it: over its top, cleared)
  for (let t = 0; t < 1.2 && !sim.crashed; t += DT) {
    const flying = !sim.grounded;
    sim.step(DT, { thr: 0, steer: 0, jump: false });
    if (!on && sim.deck) flewOn = flying;
    on = on || !!sim.deck;
  }
  return { sim, on, flewOn };
}
/** The spots along f whose side (on side e) stands well over SIDE_H: where a crossing must bail. */
function tallSpots(f, e) {
  const out = [];
  for (let k = 1; k < 6; k++) {
    const u = (f.L * k) / 6;
    if (sideH(f, u, e) > SIDE_H + 0.06) out.push(u);
  }
  return out;
}

test('the cause has a name, a damage factor and a line', () => {
  assert.equal(SIDE_CRASH, 2.4);
  assert.equal(SIDE_H, 0.1);
  assert.equal(CAUSE_FACTOR.skillside, 1.0);
  assert.equal(FALL_NAME.skillside, 'the side of a skills feature');
  assert.ok(beams.length > 10 && feats.length >= 20, // (20: those where a mushroom field is now are left out, land.js pickPlaceAt)
    `${feats.length} features, ${beams.length} beams`);
});

test('across a long edge faster than SIDE_CRASH, where the side stands over SIDE_H, is a bail: square on, at 45 and 20 degrees, riding switch', () => {
  let n = 0;
  let flew = 0;
  for (const f of every) {
    for (const e of [1, -1]) {
      for (const u of tallSpots(f, e)) {
        for (const [ang, speeds] of [[Math.PI / 2, [3.4, 6, 10]], [Math.PI / 4, [5, 9, 13]], [0.35, [9, 13]]]) {
          for (const speed of speeds) {
            for (const sw of [false, true]) {
              const into = speed * Math.sin(ang);
              if (into < SIDE_CRASH + 0.6) continue;
              const { sim, on, flewOn } = sendAt(f, u, e, speed, ang, { sw });
              if (!sim.crashed && flewOn) {
                flew++; // (thrown off a bank of the ground beside it on the way in, and over the top: a jump, not a hit)
                continue;
              }
              const what = `${name(f)} at u ${u.toFixed(1)} side ${e}, ${((ang * 180) / Math.PI).toFixed(0)} deg, ${speed} m/s${sw ? ' switch' : ''}`;
              assert.equal(sim.crashCause, 'skillside', `${what}: ${sim.crashed ? sim.crashCause : 'rode on'}`);
              assert.equal(on, false, `${what}: got onto it`);
              assert.ok(Math.abs(skillLocal(f, sim.x, sim.z, {}).w) >= f.hw, `${what}: the board was left on the timber`);
              n++;
            }
          }
        }
      }
    }
  }
  assert.ok(n > every.length * 20, `only ${n} side hits tried`);
  assert.ok(flew < n * 0.02, `${flew} of ${n} flew over it`);
  if (process.env.TABLE) console.log(`${n} side hits, ${flew} flew over`);
});

test('slower than SIDE_CRASH across it is no bail: a low side is climbed, a tall one turns the board away as before', () => {
  for (const f of every) {
    for (const e of [1, -1]) {
      for (const u of tallSpots(f, e)) {
        for (const [speed, ang] of [[1.9, Math.PI / 2], [6, 0.25], [10, 0.15]]) {
          const { sim } = sendAt(f, u, e, speed, ang);
          assert.equal(sim.crashed, false, `${name(f)} at u ${u.toFixed(1)}, ${speed} m/s at ${ang} rad: ${sim.crashCause}`);
        }
      }
    }
  }
});

test('a wheel in the air above its top has cleared it; one that comes at it below its top has not', () => {
  let cleared = 0;
  for (const f of every) {
    const e = f.side || 1;
    for (const u of tallSpots(f, e)) {
      // (placed in flight: a tap's 0.18 m hop clears none of them, a bonk's metre clears all; the release is tests/jump.test.mjs's)
      const top = skillLineY(f, u);
      const high = sendAt(f, u, e, 6, Math.PI / 3, { air: { y: top + 0.25, vy: 1.5 } });
      assert.notEqual(high.sim.crashCause, 'skillside', `${name(f)} at u ${u.toFixed(1)}: cleared it and bailed`);
      cleared++;
      if (sideH(f, u, e) < SIDE_H + 0.2) continue;
      const [gx, gz] = skillPoint(f, u, e * (f.hw + 0.5));
      const low = sendAt(f, u, e, 6, Math.PI / 3, { air: { y: Math.max(groundHeight(gx, gz), top - sideH(f, u, e)) + 0.05, vy: 0 } });
      assert.equal(low.sim.crashCause, 'skillside', `${name(f)} at u ${u.toFixed(1)}: a low hop into its side`);
    }
  }
  assert.ok(cleared > every.length, `${cleared}`);
});

test('along it from either end, and riding switch, is no bail', () => {
  for (const f of every) {
    const ways = f.oneWay ? [[1, false], [1, true]] : [[1, false], [-1, false], [1, true], [-1, true]];
    for (const [dir, sw] of ways) {
      for (const speed of [3, 6, 9]) {
        const sim = new BoardSim([], f.s);
        sim.wobbleFalls = false;
        sim.obstacles = false;
        const [x, z] = skillPoint(f, dir > 0 ? -6 : f.L + 6, 0);
        const y = surfaceHeight(x, z);
        const yaw = Math.atan2(dir * f.ux, dir * f.uz);
        Object.assign(sim, { x, z, y, fy: y, groundY: y, yaw: sw ? wrapAngle(yaw + Math.PI) : yaw, v: sw ? -speed : speed });
        sim.moveYaw = sim.yaw;
        if (sw) sim.travelSign = -1;
        let on = 0;
        const loc = {};
        for (let t = 0; t < (f.L + 14) / speed && !sim.crashed; t += DT) {
          sim.step(DT, { thr: sw ? -Math.min(0.85, (speed + sim.v) * 0.7) : Math.min(0.85, (speed - sim.v) * 0.7), steer: 0, jump: false });
          if (sim.deck) on++;
          skillLocal(f, sim.x, sim.z, loc);
        }
        const what = `${name(f)} ${dir > 0 ? 'forward' : 'backward'}${sw ? ' switch' : ''} at ${speed} m/s`;
        assert.equal(sim.crashed, false, `${what}: ${sim.crashCause}`);
        assert.ok(on * DT > (f.L * 0.6) / (speed + 1), `${what}: on the timber ${(on * DT).toFixed(2)} s`);
      }
    }
  }
});

test('the friends keep the older rules: never a side bail (they ride round: SKIRT)', () => {
  assert.equal(new Buddy(0).sim.sideFalls, false);
  for (const f of feats) {
    const e = f.side || 1;
    for (const u of tallSpots(f, e)) {
      const { sim } = sendAt(f, u, e, 3, Math.PI / 2, { sideFalls: false });
      assert.notEqual(sim.crashCause, 'skillside');
      assert.equal(sim.crashed, false, `${name(f)}: a friend's board at 3 m/s into its side (under CRASH_TREE)`);
    }
  }
});

test('after a side bail the respawn does not put the rider where they hit it again', () => {
  for (const f of every) {
    const e = f.side || 1;
    const u = tallSpots(f, e)[0];
    if (u === undefined) continue;
    const { sim } = sendAt(f, u, e, 6, Math.PI / 2);
    assert.equal(sim.crashCause, 'skillside', name(f));
    // the riderless board is stopped by the side and does not run on over it (v *= -0.15, as a trunk)
    const w0 = skillLocal(f, sim.x, sim.z, {}).w;
    for (let t = 0; t < 1; t += DT) sim.step(DT, { thr: 0, steer: 0, jump: false });
    const w1 = skillLocal(f, sim.x, sim.z, {}).w;
    assert.ok(Math.sign(w1) === Math.sign(w0) && Math.abs(w1) >= f.hw && Math.abs(sim.v) < 1, `${name(f)}: the board ran on to w ${w1.toFixed(2)} at ${sim.v.toFixed(2)} m/s`);
    sim.respawn();
    assert.equal(sim.crashed, false);
    for (let t = 0; t < 6 && !sim.crashed; t += DT) sim.step(DT, { thr: cruise(5)(sim), steer: autopilotSteer(sim), jump: false });
    assert.equal(sim.crashed, false, `${name(f)}: after the respawn, ${sim.crashCause}`);
  }
});
