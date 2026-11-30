// Rocks, roots, drops and the jump button. The owner asked for obstacles to bonk over,
// good air for a well-timed jump, and drops to get air off; then "When i bonk, it should be, hold
// down jump to preload (the rider goes lower and lower) and then release jump right as i hit the
// rock for maximum bonk. If i also push the stick forward right at that moment I get an extra bonk
// boost." The RELEASE is the jump: every timing here is the moment the button is let go (a tap holds
// it 0.08 s). Numbers here are the tune that shipped; retune physics.js / land.js and these together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, V_HOP, JUMP_EARLY, BONK_LATE, LIP_LATE, PRELOAD_TAP, PRELOAD_TIME, PRELOAD_GAIN, BOOST_WINDOW, UP_MAX, G, LAND_PULL, LAND_PULL_MIN, LAND_PULL_BEFORE, LAND_PULL_AFTER, LAND_EXTRA_MAX, LAND_READY } from '../src/rider/physics.js';
import { groundHeight, nearestTrail, obstacleAt, trailDrops, trailSteepDrops, trailObstacles, trailX, TRAIL_HALF_WIDTH } from '../src/world/land.js';
import { autopilotSteer, cruise, hitObstacle, ride, DT } from './helpers.mjs';

const OBSTACLES = trailObstacles(0, 3000);
const bigRock = OBSTACLES.find((o) => o.type === 'rock' && o.h > 0.15);
const root = OBSTACLES.find((o) => o.type === 'root');

test('rocks and roots lie on the tread, and the height the wheel feels matches the list', () => {
  assert.ok(OBSTACLES.length > 60 && OBSTACLES.length < 250, `${OBSTACLES.length} obstacles in 3 km`);
  assert.ok(OBSTACLES.some((o) => o.type === 'rock') && OBSTACLES.some((o) => o.type === 'root'));
  for (const o of OBSTACLES) {
    assert.ok(Math.abs(nearestTrail(o.x, o.z, {}).d) < TRAIL_HALF_WIDTH, `${o.type} at ${o.s.toFixed(0)} is off the tread`);
    assert.ok(o.h >= 0.05 && o.h <= 0.19);
    assert.ok(Math.abs(obstacleAt(o.x, o.z) - o.h) < 1e-9, 'full height at its centre');
    assert.equal(obstacleAt(o.x + o.sin * o.a * 1.05, o.z + o.cos * o.a * 1.05), 0, 'nothing just beyond its end');
  }
  assert.equal(trailObstacles(-12, 14).length, 0, 'the start is clear');
  assert.equal(obstacleAt(trailX(5), 5), 0);
});

test('drops are real ledges in the ground', () => {
  const drops = trailDrops(0, 3000);
  assert.ok(drops.length >= 6, `${drops.length} drops in 3 km`); // (8 until the steep drop that stood in the first pump track's zone moved to 1712, where a ledge was; 6 since the first long steep, at 2702, took one)
  assert.ok(drops[0].s < 150, 'one near the start to play on');
  for (const d of drops.filter((d) => d.h > 0.3)) {
    const lip = groundHeight(trailX(d.s), d.s);
    const below = groundHeight(trailX(d.s + 1.5), d.s + 1.5);
    assert.ok(lip - below > d.h * 0.8, `ledge at ${d.s} falls ${(lip - below).toFixed(2)} m, expected about ${d.h.toFixed(2)}`);
  }
});

test('a jump on plain ground is a small hop', () => {
  const sim = new BoardSim([], 1900);
  sim.obstacles = false;
  let air = 0;
  let peak = 0;
  let pressed = null;
  sim.onLand = () => pressed !== null && air === 0 && (air = sim.airTime);
  for (let t = 0; t < 12 && air === 0; t += DT) {
    // press once the board is up to speed on a level bit of trail
    if (pressed === null && sim.v > 6 && sim.grounded && Math.abs(sim.slope) < 0.03 && Math.abs(sim.vy) < 0.2) pressed = t;
    sim.step(DT, { thr: cruise(7)(sim), steer: autopilotSteer(sim), jump: pressed !== null && t < pressed + 0.1 });
    if (pressed !== null && !sim.grounded) peak = Math.max(peak, sim.y - groundHeight(sim.x, sim.z));
  }
  assert.ok(pressed !== null, 'found a level stretch');
  assert.ok(air > 0.3 && air < 0.5, `air ${air.toFixed(2)} s`);
  assert.ok(peak > 0.12 && peak < 0.3, `peak ${peak.toFixed(2)} m`);
});

test('riding over a rock without jumping knocks speed off but never crashes', () => {
  for (const speed of [4, 7, 10]) {
    const r = hitObstacle(bigRock, speed, null);
    assert.ok(r.bonked, 'the rider felt it');
    assert.equal(r.sim.crashed, false);
    assert.equal(r.up, 0, 'no jump happened');
    assert.ok(r.vAfter < r.vBefore * 0.93 && r.vAfter > r.vBefore * 0.8, `${r.vBefore.toFixed(1)} -> ${r.vAfter.toFixed(1)} m/s`);
  }
});

test('letting go of jump as the wheel meets a rock bonks off it for good air', () => {
  const r = hitObstacle(bigRock, 7, -0.05);
  assert.equal(r.bonked, false, 'a clean bonk does not knock the rider');
  assert.ok(r.bonk > 0.8, `bonk quality ${r.bonk.toFixed(2)}`);
  assert.ok(r.up > V_HOP * 1.8, `launch ${r.up.toFixed(2)} m/s against a ${V_HOP} m/s hop`);
  assert.ok(r.air > 0.55 && r.air < 0.9, `air ${r.air.toFixed(2)} s`);
  assert.ok(r.peak > 0.5 && r.peak < 1.0, `peak ${r.peak.toFixed(2)} m`);
  assert.equal(r.sim.crashed, false);
  // a root is lower, so it gives less than the rock but more than a hop
  const onRoot = hitObstacle(root, 7, -0.05);
  assert.ok(onRoot.up > V_HOP * 1.2 && onRoot.up < r.up, `root launch ${onRoot.up.toFixed(2)} m/s`);
});

test('timing decides the air: a release early or on time is best, late fades, too late is just a hop', () => {
  const up = (offset) => hitObstacle(bigRock, 7, offset).up;
  const onTime = up(-0.05);
  assert.equal(up(-(JUMP_EARLY - 0.02)), onTime, 'a release just inside the early window waits for the rock');
  const late = up(BONK_LATE * 0.5);
  const later = up(BONK_LATE * 0.9);
  assert.ok(onTime > late && late > later && later > V_HOP, `${onTime.toFixed(2)} > ${late.toFixed(2)} > ${later.toFixed(2)} > ${V_HOP}`);
  assert.equal(up(BONK_LATE + 0.05), V_HOP, 'after the window it is a plain hop');
  assert.equal(up(-0.4), V_HOP, 'far too early is a plain hop as well');
});

test('rolling off a drop at speed gets air, a jump at the lip gets more, and both land', () => {
  const d = trailDrops(0, 3000).find((d) => d.h > 0.7);
  // `press`: null = no jump, 'lip' = let go just before the wheel leaves, 'late' = just after it has.
  // The button goes down a tap (0.08 s of riding) before that, or `hold` seconds before for a preload.
  const fly = (speed, press, hold = 0.08) => {
    const sim = new BoardSim([], d.s - 30);
    sim.obstacles = false;
    const r = { air: 0, impact: 0, sim, charge: 0 };
    let down = false;
    let released = false;
    sim.onLand = (impact) => sim.z > d.s && r.air === 0 && Object.assign(r, { air: sim.airTime, impact });
    sim.onPop = (up, bonk, charge) => (r.charge = charge);
    for (let t = 0; t < 14 && sim.z < d.s + 15 && !sim.crashed; t += DT) {
      const lead = sim.v * hold; // metres ridden while the button is down
      if (press === 'lip' && sim.z > d.s - 1.2 - lead) down = true;
      if (press === 'late' && sim.z > d.s - (hold > 0.1 ? lead + 0.5 : lead * 0.5)) down = true; // (a preload builds on the ground only)
      const go = press === 'lip' ? sim.z > d.s - 1.2 : press === 'late' ? !sim.grounded && sim.airTime > LIP_LATE * 0.6 && sim.z > d.s - 1.5 : false;
      if (go && down) released = true;
      sim.step(DT, { thr: cruise(speed)(sim), steer: autopilotSteer(sim), jump: down && !released });
    }
    return r;
  };
  const slow = fly(2.5, null);
  assert.ok(slow.air < 0.1, 'creeping over it just rolls down');
  for (const speed of [5, 7, 10]) {
    const plain = fly(speed, null);
    assert.ok(plain.air > 0.25, `${speed} m/s: air ${plain.air.toFixed(2)} s`);
    assert.equal(plain.sim.crashed, false);
    for (const press of ['lip', 'late']) {
      const popped = fly(speed, press);
      // (at 10 m/s the board now comes to the lip at 9.3 m/s, not 8.5: the motor that reaches 30 mph pulls
      // harder above 15, so the plain flight is longer and the jump adds 0.14 s to it, not 0.16)
      assert.ok(popped.air > plain.air + (speed === 10 ? 0.13 : 0.15), `${speed} m/s, jump ${press}: ${popped.air.toFixed(2)} s against ${plain.air.toFixed(2)} s`);
      assert.equal(popped.sim.crashed, false, `landing impact ${popped.impact.toFixed(1)} m/s`);
      // a full preload let go at the lip: more air again, and it still lands
      const loaded = fly(speed, press, 0.8);
      assert.ok(loaded.charge > 0.9, `${speed} m/s, ${press}: preload ${loaded.charge.toFixed(2)}`);
      assert.ok(loaded.air > popped.air, `${speed} m/s, preloaded ${press}: ${loaded.air.toFixed(2)} s against ${popped.air.toFixed(2)} s`);
      assert.equal(loaded.sim.crashed, false, `preloaded ${press} at ${speed} m/s: landing impact ${loaded.impact.toFixed(1)} m/s`);
    }
  }
});

test('the autopilot (menu backdrop) rides rocks, roots and drops for five minutes without a wipe-out', () => {
  const r = ride({ seconds: 300, throttle: cruise(6.2) });
  assert.equal(r.crashedAt, null, r.sim.crashCause);
  assert.ok(r.bonks.length > 10, `${r.bonks.length} obstacles ridden over`);
  assert.ok(r.maxOffTrail < 1.3);
});

test('holding jump preloads: nothing for a tap, then lower and lower to full, and the board itself does not move', () => {
  const held = new BoardSim([], 1900);
  const free = new BoardSim([], 1900);
  held.obstacles = free.obstacles = false;
  const charge = [];
  let ups = [];
  held.onPop = (up, bonk, c) => ups.push({ up, bonk, c });
  for (let t = 0; t < 6; t += DT) {
    const thr = cruise(6)(free);
    const steer = autopilotSteer(free);
    const jump = t > 4 && t < 5.5; // held 1.5 s once up to speed, then let go
    free.step(DT, { thr, steer, jump: false });
    held.step(DT, { thr, steer, jump });
    if (t > 4 && t < 5.5) {
      charge.push({ t: t - 4, p: held.preload });
      // the preload is the rider's legs: the board, its height and its contact are the free board's exactly
      assert.equal(held.y, free.y, `height at ${(t - 4).toFixed(2)} s held`);
      assert.equal(held.groundY, free.groundY);
      assert.equal(held.grounded, free.grounded);
      assert.equal(held.v, free.v);
    }
  }
  const at = (s) => charge.find((c) => c.t >= s).p;
  assert.equal(at(PRELOAD_TAP - 0.02), 0, 'a tap has no preload');
  assert.ok(at(0.3) > 0.2 && at(0.3) < 0.6, `0.3 s held: ${at(0.3).toFixed(2)}`);
  for (let i = 1; i < charge.length; i++) assert.ok(charge[i].p >= charge[i - 1].p, 'it only grows while held');
  assert.ok(at(PRELOAD_TIME + 0.02) === 1 && charge.at(-1).p === 1, 'full by PRELOAD_TIME and capped at 1');
  // let go on plain ground: a bigger hop than a tap's, by PRELOAD_GAIN
  assert.equal(ups.length, 1);
  assert.ok(Math.abs(ups[0].up - V_HOP * (1 + PRELOAD_GAIN)) < 1e-9 && ups[0].c === 1, `hop ${ups[0].up.toFixed(2)} m/s`);
  assert.equal(held.preload, 0, 'the jump uses the charge up');
});

test('a full preload let go right at the rock is the biggest bonk; early, late, or held through it is less', () => {
  const tap = hitObstacle(bigRock, 7, -0.03);
  const max = hitObstacle(bigRock, 7, -0.03, { hold: 0.7 });
  assert.ok(max.charge === 1 && tap.charge === 0);
  assert.equal(max.bonked, false, 'a clean bonk');
  assert.ok(max.up > tap.up * 1.12, `launch ${max.up.toFixed(2)} m/s against a tap's ${tap.up.toFixed(2)}`);
  assert.ok(max.peak > tap.peak + 0.2 && max.air > tap.air + 0.08, `peak ${max.peak.toFixed(2)} m / ${max.air.toFixed(2)} s against ${tap.peak.toFixed(2)} m / ${tap.air.toFixed(2)} s`);
  assert.ok(max.up <= UP_MAX && (max.up * max.up) / (2 * G) < 1.4, 'never more than about 1.35 m of launch');
  assert.equal(max.sim.crashed, false);
  const early = hitObstacle(bigRock, 7, -0.4, { hold: 0.7 });
  const late = hitObstacle(bigRock, 7, BONK_LATE * 0.7, { hold: 0.7 });
  assert.ok(early.bonk === 0 && early.up < max.up * 0.6, `let go far too early: a preloaded hop, ${early.up.toFixed(2)} m/s`);
  assert.ok(late.up < max.up && late.up > early.up, `late: ${late.up.toFixed(2)} m/s`);
  // still holding as the wheel meets it: ridden into unprepared, no bonk
  const holding = hitObstacle(bigRock, 7, 0.6, { hold: 1.0, held: true });
  assert.ok(holding.bonked && holding.up === 0, 'held through the rock: knocked, no jump');
  assert.ok(holding.vAfter < holding.vBefore * 0.95);
  // a root is lower, so it gives less than the rock here too
  const onRoot = hitObstacle(root, 7, -0.03, { hold: 0.7 });
  assert.ok(onRoot.up > V_HOP * 1.4 && onRoot.up < max.up, `root ${onRoot.up.toFixed(2)} m/s`);
});

test('the stick pushed forward as the button is let go boosts the bonk: more air, more speed; riding switch the same', () => {
  for (const ride of ['forward', 'switch']) {
    const plain = hitObstacle(bigRock, 7, -0.03, { hold: 0.7, ride });
    const boosted = hitObstacle(bigRock, 7, -0.03, { hold: 0.7, push: 0, ride });
    assert.equal(boosted.travelSign, ride === 'switch' ? -1 : 1);
    assert.ok(!plain.boosted && boosted.boosted, ride);
    assert.ok(boosted.peak > plain.peak + 0.1 && boosted.air > plain.air + 0.04, `${ride}: peak ${boosted.peak.toFixed(2)} against ${plain.peak.toFixed(2)} m`);
    assert.ok(boosted.vUp > plain.vUp + 0.4, `${ride}: ${boosted.vUp.toFixed(2)} m/s off the rock against ${plain.vUp.toFixed(2)}`);
    assert.ok(boosted.vLand > plain.vLand, `${ride}: and still faster after landing (${boosted.vLand.toFixed(2)} against ${plain.vLand.toFixed(2)} m/s)`);
    assert.equal(boosted.sim.crashed, false);
    // the push counts from BOOST_WINDOW before the release to BOOST_WINDOW after
    assert.ok(hitObstacle(bigRock, 7, -0.03, { hold: 0.7, push: -(BOOST_WINDOW - 0.04), ride }).boosted, `${ride}: pushed just before`);
    assert.ok(hitObstacle(bigRock, 7, -0.03, { hold: 0.7, push: BOOST_WINDOW - 0.04, ride }).boosted, `${ride}: pushed just after`);
    assert.ok(!hitObstacle(bigRock, 7, -0.03, { hold: 0.7, push: BOOST_WINDOW + 0.15, ride }).boosted, `${ride}: too late`);
    // pulled back (braking, whichever way round the board is) is no boost
    assert.ok(!hitObstacle(bigRock, 7, -0.03, { hold: 0.7, push: 0, pushDir: -1, ride }).boosted, `${ride}: stick pulled back`);
    // and a plain hop is never boosted
    assert.ok(!hitObstacle(bigRock, 7, -0.4, { hold: 0.7, push: 0, ride }).boosted, `${ride}: no rock, no boost`);
  }
});

test('the biggest bonk lands: every rock and root in 3 km at 4, 7 and 10 m/s, full preload, perfect release and the boost', () => {
  let worst = 0;
  let charged = 0;
  let runs = 0;
  for (const o of OBSTACLES) {
    for (const speed of [4, 7, 10]) {
      let r;
      try {
        r = hitObstacle(o, speed, -0.03, { hold: 1.5, push: 0 }); // (held long enough to be full however bumpy the approach: it charges on the ground only)
      } catch {
        continue; // (the odd one the wheel cannot be aimed at from 4 s out)
      }
      assert.equal(r.sim.crashed, false, `${o.type} at ${o.s.toFixed(0)}, ${speed} m/s: ${r.sim.crashCause} (landing ${r.impact.toFixed(1)} m/s)`);
      assert.ok(r.up <= UP_MAX && r.sim.lastUp <= UP_MAX + 1e-9);
      charged += r.charge > 0.99;
      runs++;
      worst = Math.max(worst, r.impact);
    }
  }
  assert.ok(charged > runs * 0.95, `${charged} of ${runs} runs fully preloaded`);
  console.log(`  hardest landing of a maxed bonk: ${worst.toFixed(1)} m/s`);
});

test('a tap at a kicker or drop lip adds the whole hop, however fast the ground already throws the board', () => {
  // (the jump's own lift is what UP_MAX limits, never the launch the ground gives)
  const sim = new BoardSim([], 1900);
  sim.obstacles = false;
  for (let t = 0; t < 4; t += DT) sim.step(DT, { thr: cruise(10)(sim), steer: autopilotSteer(sim), jump: false });
  // as if a big kicker had just thrown it: in the air, rising at 6 m/s, a few hundredths of a second ago
  Object.assign(sim, { grounded: false, airTime: 0.03, fvy: 6, vy: 6, fy: sim.y + 0.1, y: sim.y + 0.1, tuck: 0 });
  let up = null;
  sim.onPop = (u) => (up = u);
  sim.step(DT, { thr: 0, steer: 0, jump: true });
  const before = sim.fvy;
  sim.step(DT, { thr: 0, steer: 0, jump: false });
  assert.equal(up, V_HOP);
  assert.ok(Math.abs(sim.fvy - (before + V_HOP - G * DT)) < 1e-9, `rising at ${sim.fvy.toFixed(2)} m/s after the hop`);
});

test('a release that waits for a rock that never comes, with the board in the air by then, leaves the rider standing', () => {
  const sim = new BoardSim([], bigRock.s - 30);
  for (let t = 0; t < 4; t += DT) sim.step(DT, { thr: cruise(7)(sim), steer: autopilotSteer(sim), jump: false });
  // a full preload let go with a rock just ahead (the wait is on) ...
  Object.assign(sim, { jumpWait: 0.05, charge: 1, preload: 1 });
  // ... and before the wheel gets there the board leaves the ground
  Object.assign(sim, { grounded: false, airTime: 0.01, fvy: 1.5, vy: 1.5, fy: sim.y + 0.06, y: sim.y + 0.06 });
  let pops = 0;
  sim.onPop = () => pops++;
  for (let t = 0; t < 0.1; t += DT) sim.step(DT, { thr: 0, steer: 0, jump: false });
  assert.equal(pops, 0);
  assert.equal(sim.preload, 0, 'the crouch does not stick');
  assert.equal(sim.charge, 0);
});

// ---- pulling back on the speed stick sticks a hard landing (physics.js "Jumping": LAND_PULL) ----
// A board thrown straight up from the tread at `up` m/s comes back down at about that speed, so
// the impact is the one under test; `pull(t)` (t = seconds from touchdown) is the stick's kick.
const CRASH = 6.2;
function landing(up, { pull = () => 0, thr = 0, sw = 1, ready = 0 } = {}) {
  const run = (T) => {
    const sim = new BoardSim([], 100);
    sim.obstacles = false;
    sim.v = 6 * sw;
    sim.travelSign = sw;
    sim.grounded = false;
    sim.fy = sim.groundY + 0.05;
    sim.fvy = up;
    sim.ready = ready;
    const r = { sim, impact: 0, touch: null, stuck: 0, vBefore: 0, vAfter: 0 };
    sim.onLand = (i) => ((r.impact = i), (r.touch = t), (r.vAfter = null));
    sim.onStick = () => r.stuck++;
    let t = 0;
    for (; t < 3; t += DT) {
      r.vBefore = sim.v;
      const rel = T == null ? -1 : t - T;
      sim.step(DT, { thr, kick: pull(rel), steer: 0, jump: false });
      if (r.touch === t && r.vAfter === null) r.vAfter = sim.v;
    }
    return r;
  };
  const dry = run(null);
  return Object.assign(run(dry.touch), { T: dry.touch });
}
const FULL = (a, b) => (t) => (t >= a && t <= b ? -1 : 0);

test('a hard landing still wipes you out, and pulling back on the speed stick around touchdown sticks it', () => {
  const plain = landing(6.8);
  assert.ok(plain.impact > CRASH + 0.4, `impact ${plain.impact.toFixed(2)}`);
  assert.equal(plain.sim.crashCause, 'landing');
  const pulled = landing(6.8, { pull: FULL(-0.2, 0.05) });
  assert.equal(pulled.sim.crashed, false, 'a full pull around touchdown lands it');
  assert.equal(pulled.stuck, 1, 'and says so once');
  // under the plain limit nothing changes: same speed with or without the pull, no "stuck"
  const soft = landing(4), softPulled = landing(4, { pull: FULL(-0.2, 0.05) });
  assert.equal(softPulled.stuck, 0);
  assert.equal(softPulled.vAfter, soft.vAfter, 'a small landing loses what it always did');
  // a stuck landing loses half the usual speed
  assert.ok(Math.abs(pulled.vAfter) > 6 * (1 - Math.min(0.25, pulled.impact * 0.02)) - 0.2);
});

test('the pull scales with the stick, and the limit is capped: 9.2 m/s with a full pull', () => {
  const half = (a, b) => (t) => (t >= a && t <= b ? -0.5 : 0);
  const extra = (k) => LAND_PULL * (0.2 + 0.8 * ((k - LAND_PULL_MIN) / (1 - LAND_PULL_MIN)));
  assert.ok(extra(0.5) > 0.5 && extra(0.5) < 1.2);
  assert.equal(landing(6.6, { pull: half(-0.2, 0.05) }).sim.crashed, false, 'half a pull saves a little over');
  assert.equal(landing(7.6, { pull: half(-0.2, 0.05) }).sim.crashed, true, 'but not much over');
  assert.equal(landing(6.8, { pull: (t) => (t >= -0.2 && t <= 0.05 ? -0.3 : 0) }).sim.crashed, true, 'a nudge under 0.4 is no pull');
  const limit = CRASH + LAND_PULL;
  assert.equal(landing(limit - 0.3, { pull: FULL(-0.2, 0.05) }).sim.crashed, false);
  assert.equal(landing(limit + 0.5, { pull: FULL(-0.2, 0.05) }).sim.crashed, true, 'a drop too big to stick still crashes');
  // a loaded bonk adds LAND_READY, and together they cap at LAND_EXTRA_MAX
  assert.ok(LAND_READY + LAND_PULL > LAND_EXTRA_MAX);
  assert.equal(landing(CRASH + LAND_EXTRA_MAX + 0.4, { pull: FULL(-0.2, 0.05), ready: 1 }).sim.crashed, true);
  assert.equal(landing(CRASH + LAND_EXTRA_MAX - 0.4, { pull: FULL(-0.2, 0.05), ready: 1 }).sim.crashed, false);
  assert.equal(landing(CRASH + 1.2, { ready: 1 }).sim.crashed, true, 'the readiness alone is 0.8');
});

test('the pull counts from 0.35 s before touchdown to 0.15 s after it, not outside', () => {
  const pre = landing(6.8, { pull: FULL(-0.34 - 0.1, -0.34) });
  assert.equal(pre.sim.crashed, false, `a pull ending ${LAND_PULL_BEFORE} s before touchdown counts`);
  assert.equal(landing(6.8, { pull: FULL(-0.8, -0.5) }).sim.crashed, true, 'too early');
  assert.equal(landing(6.8, { pull: FULL(0.05, 0.3) }).sim.crashed, false, 'just after touchdown still counts');
  assert.equal(landing(6.8, { pull: FULL(LAND_PULL_AFTER + 0.05, 0.6) }).sim.crashed, true, 'too late');
  assert.equal(landing(6.8, { pull: (t) => (t >= -2 ? -1 : 0) }).sim.crashed, false, 'held the whole way down');
  const late = landing(6.8, { pull: FULL(0.1, 0.4) });
  assert.equal(late.stuck, 1);
  const none = landing(6.8);
  assert.ok(none.sim.crashed && none.sim.crashCause === 'landing');
});

test('only the player\'s stick counts: Redwood and the friends send no kick, and riding switch mirrors', () => {
  assert.equal(landing(6.8, { thr: -1 }).sim.crashed, true, 'a negative throttle with no kick (Redwood, friends, the autopilot) gets nothing');
  assert.equal(landing(6.8, { thr: -1, sw: -1 }).sim.crashed, true);
  assert.equal(landing(6.8, { sw: -1, pull: FULL(-0.2, 0.05) }).sim.crashed, true, 'riding switch: the stick forward is not back');
  const sw = landing(6.8, { sw: -1, pull: (t) => (t >= -0.2 && t <= 0.05 ? 1 : 0) });
  assert.equal(sw.sim.crashed, false, 'riding switch: the stick forward is back');
  assert.equal(sw.stuck, 1);
});

test('real steep drops jumped at the lip: a hard landing crashes, a full pull sticks it', () => {
  const drops = trailSteepDrops(0, 31200);
  let crashed = 0;
  let saved = 0;
  for (const d of drops.slice(0, 10)) {
    const fly = (pull) => {
      const sim = new BoardSim([], d.s - 30);
      let touch = null;
      let t = 0;
      sim.onLand = () => touch === null && sim.airTime > 0.15 && sim.z > d.s - 2 && (touch = t);
      for (; t < 14 && sim.z < d.s + 40 && !sim.crashed; t += DT) {
        const back = pull && (touch !== null || !sim.grounded);
        sim.step(DT, { thr: back ? -1 : cruise(11.18)(sim), kick: back ? -1 : 0, steer: autopilotSteer(sim), jump: sim.z > d.s - 1.2 - sim.v * 0.8 && sim.z < d.s - 1.2 });
      }
      return sim.crashed && sim.crashCause === 'landing';
    };
    if (fly(false)) {
      crashed++;
      if (!fly(true)) saved++;
    }
  }
  assert.ok(crashed >= 5, `${crashed} of 10 crash on a preloaded lip jump at 25 mph`);
  assert.equal(saved, crashed, 'every one is stuck by pulling back');
});
