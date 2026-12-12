// Off the END of a skills feature is never a bail. The owner (2026-12-12), of a drop's deck: "This obstacle should let you go
// off the end. Right now if you go over it and jump off the end it acts like you went off the side and you bail."
// physics.js `_offEnd`: the 'dropoff' fall (DROP_FALL_H, tests/dropoff.test.mjs) is armed only when the wheel leaves the
// timber across a LONG SIDE; past an end (u at or beyond u0 / u1) it is ridden off, jump or not, early, late or none. Only the
// landing rules still judge the landing. The sides keep their bails ('dropoff' off a side, 'skillside' onto one).
// Every raised kind of the first 31 km and every split beam, both ways along it where it can be ridden both ways (a drop is
// one way), riding switch too, at several speeds, as the player's board is set up in the game (main.js: clock, coyote, jump
// buffer, obstacles, wobble, the skills' sign colliders).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, DROP_FALL_H, COYOTE, JUMP_BUFFER, SPEED_SCALE, airPace, steerToward } from '../src/rider/physics.js';
import { surfaceHeight } from '../src/world/land.js';
import { trailSkills, trailBeams, skillPoint, skillLocal, skillCollide, skillPanelCollide } from '../src/world/skillplan.js';
import { wrapAngle } from '../src/util.js';
import { DT, MPH } from './helpers.mjs';

const FAR = 31200;
const feats = trailSkills(0, FAR);
const beams = trailBeams(0, FAR);
const every = [...feats, ...beams];
const drops = feats.filter((f) => f.kind === 'drop');
const name = (f) => `${f.kind} at s ${f.s.toFixed(0)}`;
const SKILLS = { kind: 'sign', collide: skillCollide, panel: skillPanelCollide }; // (world/skills.js Skills' own collider)
const BAILS = ['dropoff', 'skillside'];

/**
 * Ride feature f along its length from before one end and off the other: `back` from its far end toward u0, `sw` riding
 * switch (nose back, v negative). `jump(a)` is the button at `a` m along the way of travel (0 at the end ridden in, the
 * timber's far end at f.L). `game` sets the board up as main.js does the player's. Stops 2 s after the wheel is past the
 * end (no further: a split's path bends away from the beam's line). Returns the outcome and the state.
 */
function ride(f, mph, { back = false, sw = false, jump = () => false, game = false, drop = true } = {}) {
  const sim = new BoardSim(game ? [SKILLS] : [], f.s);
  sim.dropFalls = drop;
  if (game) {
    sim.clock = SPEED_SCALE;
    sim.pace = airPace();
    sim.coyote = COYOTE;
    sim.jumpBuffer = JUMP_BUFFER;
    sim.lowTurn = true;
  } else {
    sim.wobbleFalls = false;
    sim.obstacles = false;
  }
  const dir = back ? -1 : 1;
  const along = (u) => (back ? f.L - u : u); // m along the way of travel
  const [x, z] = skillPoint(f, back ? f.L + 6 : -6, 0);
  const head = back ? wrapAngle(f.yaw + Math.PI) : f.yaw; // the way of travel
  const speed = mph / MPH;
  Object.assign(sim, { x, z, y: surfaceHeight(x, z), yaw: sw ? wrapAngle(head + Math.PI) : head, v: sw ? -speed : speed });
  sim.fy = sim.groundY = sim.y;
  sim.moveYaw = sim.yaw;
  if (sw) sim.travelSign = -1;
  const loc = {};
  let past = null;
  let maxA = -Infinity;
  for (let t = 0; t < 8 && !sim.crashed; t += DT) {
    skillLocal(f, sim.x, sim.z, loc);
    const a = along(loc.u);
    maxA = Math.max(maxA, a);
    const w = loc.w * dir; // across, to the left of the way of travel
    const pull = Math.max(-0.6, Math.min(0.6, (-4.2 / Math.max(2.5, speed)) * w));
    const ux = dir * f.ux;
    const uz = dir * f.uz;
    const go = wrapAngle(Math.atan2(ux + pull * uz, uz - pull * ux) - (sw ? wrapAngle(sim.yaw + Math.PI) : sim.yaw));
    const thr = (sw ? -1 : 1) * Math.max(-1, Math.min(0.85, (speed - Math.abs(sim.v)) * 0.7));
    sim.step(DT, { thr, steer: steerToward(go), jump: jump(maxA) });
    if (past === null && maxA > f.L + (f.oneWay ? 0.3 : 1.6)) past = t;
    if (past !== null && t > past + 2) break;
  }
  return { sim, cause: sim.crashed ? sim.crashCause : null, past: past !== null };
}

/** The button over [a0, a1) m along the way of travel. */
const press = (a0, a1) => (a) => a >= a0 && a < a1;
const JUMPS = {
  none: () => () => false,
  'tap at the end': (f) => press(f.L - 0.6, f.L - 0.2),
  'tap early (lands back on it)': (f) => press(f.L - 2.6, f.L - 2.2),
  'tap late (off already)': (f) => press(f.L + 0.6, f.L + 0.9),
  'preload let go at the end': (f) => press(f.L - 4, f.L - 0.1),
  'held through': (f) => press(f.L - 4, f.L + 6),
};

test('off the end of every drop, with or without a jump, early or late, riding switch: never a bail (the owner, 2026-12-12)', () => {
  assert.ok(drops.length >= 3, `${drops.length} drops`);
  let n = 0;
  for (const f of drops) {
    for (const mph of [6, 10, 15, 20]) {
      for (const [label, j] of Object.entries(JUMPS)) {
        for (const sw of [false, true]) {
          const r = ride(f, mph, { sw, jump: j(f) });
          assert.ok(r.past, `${name(f)} ${mph} mph ${label}${sw ? ' switch' : ''}: never got past the end (${r.cause})`);
          assert.equal(r.cause, null, `${name(f)} ${mph} mph ${label}${sw ? ' switch' : ''}: ${r.cause}`);
          n++;
        }
      }
    }
  }
  assert.ok(n >= 140, `${n} rides`);
});

test('off either end of every raised kind and every split beam, both ways along it: never dropoff or skillside', () => {
  let n = 0;
  for (const f of every) {
    for (const back of f.oneWay ? [false] : [false, true]) {
      for (const mph of [6, 12, 18]) {
        for (const label of ['none', 'tap at the end', 'tap early (lands back on it)']) {
          const r = ride(f, mph, { back, jump: JUMPS[label](f) });
          assert.ok(!BAILS.includes(r.cause), `${name(f)}${back ? ' from its far end' : ''} ${mph} mph ${label}: ${r.cause}`);
          n++;
        }
      }
    }
  }
  assert.ok(n > 500, `${n} rides`);
});

test('as the game sets up the player: off the end of every feature is ridden off; dropoff and skillside never', () => {
  const other = {};
  for (const f of every) {
    for (const back of f.oneWay ? [false] : [false, true]) {
      for (const mph of [8, 15]) {
        for (const label of ['none', 'tap at the end', 'tap early (lands back on it)', 'preload let go at the end']) {
          const r = ride(f, mph, { back, game: true, jump: JUMPS[label](f) });
          assert.ok(!BAILS.includes(r.cause), `${name(f)}${back ? ' back' : ''} ${mph} mph ${label}: ${r.cause}`);
          if (r.cause) other[r.cause] = (other[r.cause] || 0) + 1; // (a rock or a landing beyond it: the ordinary rules)
          // the drops themselves (the owner's report): clean, whatever the jump
          if (f.kind === 'drop') assert.equal(r.cause, null, `${name(f)} ${mph} mph ${label}, as in the game: ${r.cause}`);
        }
      }
    }
  }
  const total = Object.values(other).reduce((a, b) => a + b, 0);
  assert.ok(total <= 12, `other falls past the ends: ${JSON.stringify(other)}`);
});

test('off the end, the player\'s board is bit for bit the friends\' (dropFalls off): the rule never touches an end', () => {
  for (const f of every) {
    for (const mph of [10, 18]) {
      const a = ride(f, mph).sim;
      const b = ride(f, mph, { drop: false }).sim;
      for (const k of ['x', 'z', 'y', 'v', 'yaw', 'fy', 'crashed']) assert.equal(a[k], b[k], `${name(f)} ${mph} mph: ${k}`);
    }
  }
});

test('the sides keep their bails: off a drop\'s side just short of its end and mid-deck without a jump is still dropoff', () => {
  for (const f of drops) {
    for (const u of [f.L / 2, f.L - 0.9]) {
      for (const side of [-0.5, 0.5]) {
        for (const mph of [10, 15]) {
          const sim = new BoardSim([], f.s);
          sim.wobbleFalls = false;
          sim.obstacles = false;
          sim.dropFalls = true;
          const [x, z] = skillPoint(f, u, 0);
          const yaw = wrapAngle(f.yaw + side);
          Object.assign(sim, { x, z, y: surfaceHeight(x, z), yaw, moveYaw: yaw, v: mph / MPH });
          sim.fy = sim.groundY = sim.y;
          const loc = {};
          let offEnd = false;
          for (let t = 0; t < 2.5 && !sim.crashed; t += DT) {
            const was = sim.under;
            sim.step(DT, { thr: 0, steer: 0, jump: false });
            if (was && !sim.under) {
              skillLocal(f, sim.x, sim.z, loc);
              offEnd = loc.u >= f.u1;
            }
          }
          if (offEnd) continue; // (at the corner, on the slant, it went past the end: the end's rule)
          assert.equal(sim.crashCause, 'dropoff', `${name(f)} u ${u.toFixed(1)} ${side > 0 ? 'left' : 'right'} ${mph} mph: ${sim.crashCause}`);
        }
      }
    }
  }
  assert.ok(DROP_FALL_H < 0.6, 'a drop\'s deck stands higher than DROP_FALL_H');
});

test('the edge between side and end: past u0 / u1 is the end whatever w (a corner crossed on the slant counts as the end)', () => {
  const sim = new BoardSim([], 0);
  for (const f of every) {
    const hw = f.hw;
    for (const w of [0, hw + 0.05, -hw - 0.05]) {
      assert.equal(sim._offEnd(f, ...skillPoint(f, f.u1 + 0.01, w)), true, `${name(f)} past u1, w ${w.toFixed(2)}`);
      assert.equal(sim._offEnd(f, ...skillPoint(f, f.u0 - 0.01, w)), true, `${name(f)} before u0, w ${w.toFixed(2)}`);
    }
    for (const u of [f.u0 + 0.02, f.L / 2, f.u1 - 0.02]) {
      assert.equal(sim._offEnd(f, ...skillPoint(f, u, hw + 0.05)), false, `${name(f)} beside it at u ${u.toFixed(2)}`);
    }
  }
});
