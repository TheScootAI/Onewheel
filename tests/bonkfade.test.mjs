// A bonk's kick fades at speed. The owner (2026-12-05): "getting a bit to much air bonking at high speed.  Want it more than
// real life but it is a bit much". physics.js bonkFade: the kick (BONK_KICK's part of a bonk) is whole up to BONK_FADE_V0
// (16 mph), BONK_FADE of itself from BONK_FADE_V1 (27 mph), linear between; the hop, the preload's gain, the boost, a lip's hop
// are as they were. Measured on the first big rock (17 cm) at the player's clock (SPEED_SCALE), the board held at speed up to the
// rock (a run-up from a standstill tops out near 18 mph): before the fade a full bonk's apex over the ground grew with speed
// (1.15 m at 10 mph to 1.47 at 30: the same launch, flown further over ground that falls away after the rock).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, SPEED_SCALE, airPace, bonkFade, BONK_FADE, BONK_FADE_V0, BONK_FADE_V1, steerToward, V_HOP } from '../src/rider/physics.js';
import { groundHeight, trailHeading, trailObstacles } from '../src/world/land.js';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, DT, MPH } from './helpers.mjs';

const rock = trailObstacles(0, 3000).find((o) => o.type === 'rock' && o.h > 0.15);
/**
 * Hold jump from 1.2 s out (a full preload), let go `early` s before the wheel meets the rock, the stick pushed forward
 * then if `boost`. The board is held at `mph` until the release. Returns the launch (lastUp), the apex over the ground
 * and the air time.
 */
function bonk(mph, { boost = false, early = 0.03, hold = true, meet = null } = {}) {
  const v = mph / MPH;
  if (meet === null) meet = bonk(mph, { hold: false, meet: Infinity }).meetZ; // (a dry run: where the wheel meets the rock)
  // on the rock's own line (it lies off the centre line), straight at it along the trail's heading there
  const h = trailHeading(rock.s);
  const back = v * 1.5 + 2;
  const sim = new BoardSim([], rock.s - back);
  sim.reset(rock.s - back, { x: rock.x - Math.sin(h) * back, z: rock.z - Math.cos(h) * back, yaw: h });
  sim.clock = SPEED_SCALE;
  sim.pace = airPace(SPEED_SCALE);
  sim.wobbleFalls = false; // (only this rock is the test)
  sim.v = v;
  const r = { up: 0, peak: 0, air: 0, popV: 0, bonk: 0, crashed: false, meetZ: null };
  sim.onPop = (up, q) => Object.assign(r, { popV: Math.abs(sim.v), bonk: q });
  sim.onLand = () => r.air === 0 && r.popV > 0 && (r.air = sim.airTime);
  let released = false;
  for (let t = 0; t < 6 && !sim.crashed; t += DT) {
    if (!released && sim.z >= meet - v * early * SPEED_SCALE) released = true; // (`early` wall seconds: the world runs SPEED_SCALE times as fast)
    const steer = released ? autopilotSteer(sim) : steerToward(wrapAngle(Math.atan2(rock.x - sim.x, rock.z - sim.z) - sim.yaw));
    const push = boost && released && t < 99;
    sim.step(DT, { thr: push ? 1 : 0.6, kick: push ? 1 : 0, steer, jump: hold && !released });
    if (!released && sim.grounded) sim.v = v;
    if (r.meetZ === null && sim.contactAge === 0 && Math.abs(sim.z - rock.z) < 1.5) {
      r.meetZ = sim.z - v * DT; // (the step before the wheel met it)
      if (meet === Infinity) return r;
    }
    if (r.popV > 0 && !sim.grounded) r.peak = Math.max(r.peak, sim.y - groundHeight(sim.x, sim.z));
    if (r.air > 0) break;
  }
  r.up = sim.lastUp;
  r.crashed = sim.crashed;
  return r;
}
const SPEEDS = [10, 15, 20, 25, 30];
// before the fade (the tune that shipped until 2026-12-05), measured with this same ride: full bonk, then boosted
const BEFORE = { 10: [1.15, 1.32], 15: [1.26, 1.43], 20: [1.32, 1.48], 25: [1.39, 1.56], 30: [1.47, 1.64] };

test('bonkFade: whole to 16 mph, BONK_FADE from 27', () => {
  assert.equal(bonkFade(0), 1);
  assert.equal(bonkFade(10 / MPH), 1);
  assert.equal(bonkFade(BONK_FADE_V0), 1);
  assert.equal(bonkFade(BONK_FADE_V1), BONK_FADE);
  assert.equal(bonkFade(20), BONK_FADE);
  for (let v = 0; v < 15; v += 0.25) assert.ok(bonkFade(v + 0.25) <= bonkFade(v));
});

test('a full bonk: as before to 15 mph, about 11% lower at 20 mph, 27% at 30; still well over a hop', () => {
  const runs = SPEEDS.map((mph) => [mph, bonk(mph), bonk(mph, { boost: true })]);
  if (process.env.TABLE) for (const [mph, f, b] of runs) console.log(`${mph} mph: full ${f.peak.toFixed(2)} m / ${f.air.toFixed(2)} s (launch ${f.up.toFixed(2)}), boosted ${b.peak.toFixed(2)} m / ${b.air.toFixed(2)} s (launch ${b.up.toFixed(2)})`);
  for (const [mph, full, boosted] of runs) {
    for (const r of [full, boosted]) {
      assert.equal(r.crashed, false, `${mph} mph`);
      assert.ok(Math.abs(r.popV * MPH - mph) < 0.6, `${mph} mph: popped at ${(r.popV * MPH).toFixed(1)}`);
    }
    const [b0, b1] = BEFORE[mph];
    const cut = 1 - full.peak / b0;
    const cutB = 1 - boosted.peak / b1;
    if (mph <= 15) {
      assert.ok(Math.abs(cut) < 0.01 && Math.abs(cutB) < 0.01, `${mph} mph: ${full.peak.toFixed(2)} / ${boosted.peak.toFixed(2)} m, was ${b0} / ${b1}`);
    } else if (mph === 20) {
      assert.ok(cut > 0.08 && cut < 0.16, `20 mph: ${(cut * 100).toFixed(0)}% lower`);
    } else if (mph === 30) {
      assert.ok(cut > 0.23 && cut < 0.31, `30 mph: ${(cut * 100).toFixed(0)}% lower`);
      assert.ok(cutB > 0.2 && cutB < 0.3, `30 mph boosted: ${(cutB * 100).toFixed(0)}% lower`);
      assert.ok(full.peak > 0.8 && full.air > 0.8, `30 mph: ${full.peak.toFixed(2)} m, ${full.air.toFixed(2)} s`);
    }
    // "more than real life": always far over a plain hop's 0.18 m and its launch
    assert.ok(full.up > V_HOP * 1.8, `${mph} mph: launch ${full.up.toFixed(2)}`);
  }
});

test('the fade takes only air: the bonk quality onPop reports (toast, hit stop, rumble) is as at 15 mph', () => {
  const q15 = bonk(15).bonk;
  assert.ok(q15 > 0.3);
  for (const mph of [20, 25, 30]) assert.ok(Math.abs(bonk(mph).bonk - q15) < 1e-9, `${mph} mph: quality ${bonk(mph).bonk} vs ${q15}`);
});
