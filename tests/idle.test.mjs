// Riding-straight motion (src/rider/idle.js): the knee bob, the elbows and the head checks, their
// gating, and (with three.js, through the real pose solver) that the feet stay planted and a head
// check looks back the right way for regular and goofy riders, forward and switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTION, RiderMotion } from '../src/rider/idle.js';
import { BoardSim } from '../src/rider/physics.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

const OUT = ['hip', 'elL', 'elR', 'foreL', 'foreR', 'look', 'w'];
const STRAIGHT = { v: 6, steer: 0, latAccel: 0, grounded: true, landing: 0, preload: 0, absorb: 0, jumpHeld: false, rough: 0, busy: false };
const F = 1 / 60;

function run(m, seconds, s, each) {
  for (let t = 0; t < seconds; t += F) {
    m.step(F, typeof s === 'function' ? s(t) : s);
    if (each) each(m, t);
  }
  return m;
}

test('outputs stay small and bounded, and the hips only ever drop', () => {
  const m = new RiderMotion(1);
  const max = Object.fromEntries(OUT.map((k) => [k, 0]));
  let minHip = Infinity;
  run(m, 600, (t) => ({ ...STRAIGHT, v: 3 + 9 * (0.5 + 0.5 * Math.sin(t * 0.05)), rough: 0.5 + 0.5 * Math.sin(t * 0.13), steer: 0.3 * Math.max(0, Math.sin(t * 0.21)) }), (m) => {
    for (const k of OUT) max[k] = Math.max(max[k], Math.abs(m[k]));
    minHip = Math.min(minHip, m.hip);
  });
  assert.ok(minHip >= 0, 'hip drop never negative');
  assert.ok(max.hip <= 0.07 && max.hip > 0.025, `hip drop ${max.hip}`);
  assert.ok(max.elL <= MOTION.EL + 1e-9 && max.elR <= MOTION.EL + 1e-9 && max.elL > 0.015, `elbows ${max.elL} ${max.elR}`);
  assert.ok(max.foreL <= MOTION.SWAY + 1e-9 && max.foreR <= MOTION.SWAY + 1e-9);
  assert.ok(max.look <= 1 && max.look > 0.99, `head checks reach their full turn (${max.look})`);
  assert.ok(max.w <= 1);
});

test('the layer is closed when turning, in the air, busy, preloading, holding jump or landing hard', () => {
  const closed = [
    ['turning', { steer: 0.4 }],
    ['turning the other way', { steer: -0.4 }],
    ['lateral acceleration', { latAccel: 3 }],
    ['in the air', { grounded: false }],
    ['fallen / getting up / peering', { busy: true }],
    ['preloading', { preload: 0.3 }],
    ['jump held', { jumpHeld: true }],
    ['absorbing a landing', { absorb: 0.5 }],
    ['landing', { landing: 0.5 }],
  ];
  for (const [what, extra] of closed) {
    const m = run(new RiderMotion(2), 20, STRAIGHT); // open first
    assert.ok(m.w > 0.99, 'open on a straight');
    run(m, 0.5 + MOTION.FADE, { ...STRAIGHT, ...extra });
    for (const k of OUT) assert.ok(Math.abs(m[k]) < 1e-9, `${what}: ${k} = ${m[k]}`);
  }
});

test('it fades over FADE, not at once, and waits SETTLE after a landing', () => {
  const m = run(new RiderMotion(3), 20, STRAIGHT);
  run(m, MOTION.FADE * 0.5, { ...STRAIGHT, grounded: false });
  assert.ok(m.w > 0.2 && m.w < 0.8, `half way through the fade ${m.w}`);
  run(m, 1, { ...STRAIGHT, grounded: false });
  assert.equal(m.w, 0);
  run(m, MOTION.SETTLE * 0.8, STRAIGHT);
  assert.equal(m.w, 0, 'still settling');
  run(m, MOTION.FADE + 0.3, STRAIGHT);
  assert.ok(m.w > 0.99, 'open again');
});

test('standing still it is small: STILL of the riding size, and no head checks', () => {
  const m = new RiderMotion(4);
  let hip = 0;
  let el = 0;
  run(m, 120, { ...STRAIGHT, v: 0 }, (m, t) => {
    if (t > 10) {
      hip = Math.max(hip, m.hip);
      el = Math.max(el, Math.abs(m.elL), Math.abs(m.elR));
    }
  });
  assert.equal(m.checks, 0);
  assert.ok(hip <= MOTION.STILL * MOTION.BOB + 1e-6 && hip > 0, `hip ${hip}`);
  assert.ok(el <= MOTION.STILL * MOTION.EL + 1e-6, `elbows ${el}`);
});

test('smooth: no output jumps from one frame to the next, whatever the state does', () => {
  const m = new RiderMotion(5);
  const prev = {};
  const worst = Object.fromEntries(OUT.map((k) => [k, 0]));
  // a nasty mix: speed and steering flicking, jumps, landings, the jump held now and then
  run(m, 900, (t) => ({
    ...STRAIGHT,
    v: (t * 7) % 20 < 2 ? 0 : 8,
    steer: Math.sin(t * 0.9) > 0.7 ? 0.5 : 0.05,
    grounded: (t * 3) % 47 > 1,
    jumpHeld: (t % 31) < 0.4,
    rough: (t % 13) < 3 ? 1 : 0,
  }), (m, t) => {
    if (t > 0) for (const k of OUT) worst[k] = Math.max(worst[k], Math.abs(m[k] - prev[k]) / F);
    for (const k of OUT) prev[k] = m[k];
  });
  // per second: the hips at most ~0.4 m/s, the hands ~0.3 m/s (both at their fastest while the gate fades), the head check's 0..1 at most ~5/s (a cut-short ease-out)
  assert.ok(worst.hip < 0.45, `hip ${worst.hip} m/s`);
  for (const k of ['elL', 'elR', 'foreL', 'foreR']) assert.ok(worst[k] < 0.35, `${k} ${worst[k]} m/s`);
  assert.ok(worst.look <= 3 / MOTION.FADE, `look ${worst.look} /s`); // (the gate and a cut-short check ease out together)
  assert.ok(worst.w <= 1.5 / MOTION.FADE + 0.05, `w ${worst.w} /s`);
});

test('deterministic for a seed; different seeds ride out of step', () => {
  const a = run(new RiderMotion(11), 60, STRAIGHT);
  const b = run(new RiderMotion(11), 60, STRAIGHT);
  const c = run(new RiderMotion(12), 60, STRAIGHT);
  for (const k of OUT) assert.equal(a[k], b[k]);
  assert.equal(a.checks, b.checks);
  assert.notEqual(a.hip, c.hip);
});

test('head checks come every 6 to 14 s of steady riding, and never while turning', () => {
  for (const seed of [1, 7, 13, 99]) {
    const m = new RiderMotion(seed);
    const starts = [];
    let was = 'idle';
    run(m, 1200, STRAIGHT, (m, t) => {
      if (m.phase === 'in' && was === 'idle') starts.push(t);
      was = m.phase;
    });
    const cycle = MOTION.IN + MOTION.HOLD + MOTION.OUT;
    const gaps = starts.slice(1).map((t, i) => t - starts[i] - cycle);
    assert.ok(Math.min(...gaps) >= MOTION.GAP[0] - 0.05 && Math.max(...gaps) <= MOTION.GAP[1] + 0.05, `seed ${seed}: gaps ${Math.min(...gaps)}..${Math.max(...gaps)}`);
    const perMin = starts.length / 20;
    assert.ok(perMin > 3.5 && perMin < 7.5, `seed ${seed}: ${perMin} a minute`);
  }
  // a turn cuts a check short: eased out within FADE, and it does not come back on the next straight
  const m = new RiderMotion(3);
  run(m, 60, STRAIGHT, (m) => m.phase === 'hold' && m.look > 0.99 && (m.done = true));
  assert.ok(m.done);
  while (m.phase !== 'hold') m.step(F, STRAIGHT);
  let t = 0;
  while (m.look > 0) {
    m.step(F, { ...STRAIGHT, steer: 0.6 });
    t += F;
  }
  assert.ok(t <= MOTION.FADE + 0.1, `cut short in ${t} s`);
  run(m, 1, STRAIGHT);
  assert.equal(m.look, 0, 'no snap back to the look');
  // while the board keeps turning there is no look at all
  const n = run(new RiderMotion(8), 10, STRAIGHT);
  let worst = 0;
  run(n, 300, { ...STRAIGHT, steer: 0.35 }, (m, t) => t > MOTION.FADE + 0.1 && (worst = Math.max(worst, m.look)));
  assert.equal(worst, 0);
});

test('paused (dt 0) nothing moves; the sign of the steering does not matter (goofy riders are mirrored by rider.js)', () => {
  const m = run(new RiderMotion(6), 30, STRAIGHT);
  const snap = OUT.map((k) => m[k]);
  m.step(0, STRAIGHT);
  assert.deepEqual(OUT.map((k) => m[k]), snap);
  const l = run(new RiderMotion(9), 40, { ...STRAIGHT, steer: 0.12 });
  const r = run(new RiderMotion(9), 40, { ...STRAIGHT, steer: -0.12 });
  for (const k of OUT) assert.equal(l[k], r[k]);
});

test('on the real trail (autopilot, rocks and all) the layer is open most of a cruise and checks come a few times a minute', () => {
  const sim = new BoardSim([], 0);
  const m = new RiderMotion(1);
  let open = 0;
  let n = 0;
  for (let t = 0; t < 240; t += DT) {
    sim.step(DT, { thr: autopilotThrottle(sim, cruise(5.5)(sim)), steer: autopilotSteer(sim), jump: false });
    assert.ok(!sim.crashed);
    m.step(DT, { ...sim, busy: false });
    open += m.w;
    n++;
  }
  assert.ok(open / n > 0.6, `open ${open / n}`);
  assert.ok(m.checks >= 8 && m.checks <= 28, `${m.checks} checks in 4 minutes`);
});

// --- through the pose solver (three.js is a plain npm module: no renderer is needed)

test('the pose solver: limbs keep their lengths, feet on the pads, and a check looks back over the trailing shoulder', async () => {
  const THREE = await import('three');
  const { Rider } = await import('../src/rider/rider.js');
  const { WHEEL_R } = await import('../src/rider/dims.js');
  const board = { userData: { tilt: { matrix: new THREE.Matrix4().makeTranslation(0, WHEEL_R, 0) } } }; // (poseBoard: the axle, level)
  const simOf = (travelSign) => ({ x: 0, y: 0, z: 0, yaw: 0, lean: 0, steer: 0, yawRate: 0, thr: 0.1, pushback: 0, grounded: true, landing: 0, tuck: 0, preload: 0, absorb: 0, rough: 0.3, travelSign, v: 6 * travelSign, latAccel: 0, jumpHeld: false, crashed: false });
  for (const goofy of [false, true]) {
    for (const ts of [1, -1]) {
      const r = new Rider({ seed: 3 });
      r.goofy = goofy;
      const sim = simOf(ts);
      const D = r.dims;
      let worstLen = 0;
      let worstFoot = 0;
      let looked = null;
      let hipSpan = [Infinity, -Infinity];
      for (let i = 0; i < 60 * 40; i++) {
        r.update(sim, board, F, []);
        const J = r.j;
        for (const s of ['L', 'R']) {
          worstLen = Math.max(worstLen, Math.abs(J['hip' + s].distanceTo(J['knee' + s]) - D.thigh), Math.abs(J['knee' + s].distanceTo(J['ank' + s]) - D.shin));
          for (const k of ['hip', 'knee', 'ank', 'el', 'ha', 'sh']) assert.ok(Number.isFinite(J[k + s].x + J[k + s].y + J[k + s].z), `${k + s} finite`);
        }
        worstFoot = Math.max(worstFoot, Math.abs(r.m.foot[0].position.z - (goofy ? -1 : 1) * Math.abs(r.m.foot[0].position.z)));
        if (i > 60 * 5) hipSpan = [Math.min(hipSpan[0], J.pelvis.y), Math.max(hipSpan[1], J.pelvis.y)];
        if (r.motion.look > 0.99 && !looked) looked = { hz: J.hz.clone(), fC: J.fC.clone() };
      }
      const tag = `${goofy ? 'goofy' : 'regular'} ${ts > 0 ? 'forward' : 'switch'}`;
      assert.ok(worstLen < 1e-3, `${tag}: limb length error ${worstLen}`);
      assert.ok(worstFoot < 1e-9, `${tag}: front foot on its own end of the board`);
      assert.ok(hipSpan[1] - hipSpan[0] > 0.015 && hipSpan[1] - hipSpan[0] < 0.08, `${tag}: hips bob ${hipSpan[1] - hipSpan[0]} m`);
      assert.ok(looked, `${tag}: a head check happened`);
      // looking behind (against the way of travel) and to the chest's side (regular: -X, the toes; goofy: +X)
      assert.ok(looked.hz.z * ts < -0.6, `${tag}: looks behind (hz ${looked.hz.toArray().map((x) => x.toFixed(2))})`);
      assert.ok(looked.hz.x * (goofy ? 1 : -1) > 0.2, `${tag}: over the chest's side, not across the back`);
    }
  }
});

test('a stuck landing (sim.absorb) crouches the rider, regular and goofy alike', async () => {
  const THREE = await import('three');
  const { Rider } = await import('../src/rider/rider.js');
  const { WHEEL_R } = await import('../src/rider/dims.js');
  const board = { userData: { tilt: { matrix: new THREE.Matrix4().makeTranslation(0, WHEEL_R, 0) } } };
  const base = { x: 0, y: 0, z: 0, yaw: 0, lean: 0, steer: 0, yawRate: 0, thr: 0, pushback: 0, grounded: true, landing: 0, tuck: 0, preload: 0, absorb: 0, rough: 0, travelSign: 1, v: 5, latAccel: 0, jumpHeld: false, crashed: false };
  const crouch = {};
  for (const goofy of [false, true]) {
    for (const absorb of [0, 1]) {
      const r = new Rider({ seed: 5 });
      r.goofy = goofy;
      r.motionScale = 0;
      for (let i = 0; i < 120; i++) r.update({ ...base, absorb }, board, F, []);
      crouch[`${goofy}${absorb}`] = r.crouch;
    }
    assert.ok(crouch[`${goofy}1`] > crouch[`${goofy}0`] + 0.1, `${goofy ? 'goofy' : 'regular'}: crouch ${crouch[`${goofy}0`]} -> ${crouch[`${goofy}1`]}`);
  }
  assert.ok(Math.abs(crouch.true1 - crouch.false1) < 1e-9, 'the same crouch either stance');
});
