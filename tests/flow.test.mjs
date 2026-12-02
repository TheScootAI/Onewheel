// Flow sections (land.js "Flow sections"). The owner: "Another good couple of features would be for a
// section to have like 8-10 high berms alternating on either side of the trail so you can ride up one,
// turn, ride down and back up the other side.  It is very flowy."
//
// Everything here is checked on EVERY section of FLOW_LIST, not the first (z 0 to FAR), and the world
// with and without them on both courses (in processes of their own: the switch and the course are set
// before anything samples the world).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { A_LAT_TRAIL, BoardSim, steerToward, trailSpeed } from '../src/rider/physics.js';
import { Buddy, RIDER_SPACE, separate } from '../src/rider/buddy.js';
import {
  BERM_REACH, FLOW_BERM, FLOW_RADIUS, FLOW_SIGN_IN, SIGN_OFFSET, TRAIL_HALF_WIDTH,
  bermSide, bermStrength, dirtDistance, flowZones, groundHeight, inFlow, nearestTrail, signCollide, surfaceHeight, trailAhead, trailBerms, trailCurvature, trailDrops, trailDX,
  trailFlows, trailFlowSigns, trailHeight, trailLandmarks, trailLength, trailObstacles, trailPlaces, trailSigns, trailX, treadPlain, treeDensity, landmarkDistance,
} from '../src/world/land.js';
import { trailSkills } from '../src/world/skillplan.js';
import { trailBermJumps } from '../src/world/bermjumps.js';
import { redwoodInput } from '../src/controls.js';
import { countOf, featureAt, parseStart, startFor, startLabel, KIND_IDS } from '../src/checkpoints.js';
import { segmentsIn, FEATURES } from '../src/segments.js';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, cruise, DT, MPH } from './helpers.mjs';

const FAR = 66000;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const flows = trailFlows(0, FAR);
const name = (f) => `the flow section at s ${f.a}`;
const signed = (s) => (trailDX(s + 0.1) - trailDX(s - 0.1)) / 0.2 / Math.pow(1 + trailDX(s) ** 2, 1.5);
/** The point d metres to the +x side of the centre line at parameter s. */
const beside = (s, d) => {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  return [trailX(s) + inv * d, s - dx * inv * d];
};

test('there is one in the first 31 km (0.6 km of trail in), and each has 8 to 10 tall walls on alternate sides', () => {
  assert.ok(flows.length >= 1);
  assert.equal(trailFlows(0, 31200).length, 1, 'in z 0 to 31200');
  const km = trailLength(0, flows[0].a) / 1000;
  assert.ok(km > 0.4 && km < 1, `the first begins ${km.toFixed(2)} km of trail in`);
  for (const f of flows) {
    const walls = f.berms;
    assert.equal(f.count, walls.length);
    assert.ok(walls.length >= 8 && walls.length <= 10, `${name(f)}: ${walls.length} walls`);
    assert.deepEqual(trailBerms(f.a, f.b), walls, 'they are the trail\'s own berms');
    let prev = 0;
    for (const w of walls) {
      assert.notEqual(w.outside, prev, `${name(f)}: two walls running on the ${w.outside > 0 ? '+x' : '-x'} side at ${w.apex}`);
      assert.equal(w.dir === 'left' ? -1 : 1, w.outside, 'a wall stands on the outside of its bend');
      prev = w.outside;
      // high: taller than the ordinary trail's tallest (1.21 m) and a pump track's (1.22 m)
      assert.ok(w.height > 1.3 && w.height <= FLOW_BERM + 1e-6, `${name(f)}: the wall at ${w.apex} is ${w.height.toFixed(2)} m`);
      assert.ok(Math.abs(bermStrength(w.apex)) > 1.3, `${name(f)}: ${Math.abs(bermStrength(w.apex)).toFixed(2)} m at the apex ${w.apex}`);
      // a real turn each: 26 degrees and more (of the part tighter than 45 m; 28 to 33 measured), on a radius of 17.6 to 21 m
      assert.ok(w.turn > 0.45 && w.radius < 21, `${name(f)}: the bend at ${w.apex} turns ${(w.turn * 57.3).toFixed(0)} degrees on ${w.radius.toFixed(1)} m`);
      assert.ok(w.w0 > f.a && w.w1 < f.b, 'inside the zone');
    }
    // linked, and overlapping (the owner: "Those 8 berms that we did need to be spaces closer. Want to be able to go right
    // down one and up the other. So they need to overlap a bit."): from one wall's apex to the next 15 to 19 m of trail (25 to
    // 28 until then), the next wall rising while this one falls, so there is no bare tread between them: both stand over
    // 0.25 m for 3 m and more of the crossover (3.8 to 5.4 measured), and the taller of the two never drops under 0.45 m
    for (let i = 1; i < walls.length; i++) {
      const gap = trailLength(walls[i - 1].apex, walls[i].apex);
      assert.ok(gap > 15 && gap < 19, `${name(f)}: ${gap.toFixed(1)} m of trail from the apex at ${walls[i - 1].apex} to the next`);
      assert.ok(walls[i].w0 < walls[i - 1].w1 - 8, `${name(f)}: the walls at ${walls[i - 1].apex} and ${walls[i].apex} overlap from ${walls[i].w0} to ${walls[i - 1].w1}`);
      let both = 0;
      let low = Infinity;
      for (let s = walls[i - 1].apex; s < walls[i].apex; s += 0.25) {
        const A = bermSide(s, walls[i - 1].outside);
        const B = bermSide(s, walls[i].outside);
        if (A > 0.25 && B > 0.25) both += trailLength(s, s + 0.25);
        low = Math.min(low, Math.max(A, B));
      }
      assert.ok(both >= 3, `${name(f)}: both walls stand for only ${both.toFixed(1)} m between the apexes at ${walls[i - 1].apex} and ${walls[i].apex}`);
      assert.ok(low > 0.45, `${name(f)}: the walls are down to ${low.toFixed(2)} m between ${walls[i - 1].apex} and ${walls[i].apex}`);
    }
  }
});

test('the line: no bend tighter than FLOW_RADIUS, so no warning sign and no speed limit for friends; whole at both ends', () => {
  for (const f of flows) {
    let tight = Infinity;
    for (let s = f.a - 3; s < f.b + 3; s += 0.25) tight = Math.min(tight, 1 / trailCurvature(s));
    assert.ok(tight >= FLOW_RADIUS, `${name(f)}: a bend of ${tight.toFixed(1)} m`);
    assert.ok(tight < 19, `${name(f)}: the tightest is ${tight.toFixed(1)} m (not a flow section)`);
    assert.equal(trailSigns(f.a - 20, f.b).length, 0, `${name(f)}: a sharp-bend sign`);
    for (let s = f.a - 40; s < f.b; s += 5) assert.equal(trailSpeed(s), Infinity, `${name(f)}: a speed limit at ${s}`);
    // the line and its heading never jump, where it leaves the wander and joins it again above all
    for (let s = f.a - 2; s < f.b + 2; s += 0.05) {
      assert.ok(Math.abs(trailX(s + 0.05) - trailX(s) - 0.05 * trailDX(s + 0.025)) < 1e-4, `${name(f)}: the line steps at ${s.toFixed(2)}`);
      assert.ok(Math.abs(trailDX(s + 0.05) - trailDX(s)) < 0.01, `${name(f)}: the heading kinks at ${s.toFixed(2)}`);
    }
    assert.ok(Math.abs(trailDX(f.a + 1)) < 1.6 && f.length > 200 && f.length < 320, `${f.length.toFixed(0)} m of trail`);
    // an easy grade: no climb or fall steeper than 9% over 4 m of trail anywhere in it
    for (let s = f.a; s < f.b - 4; s += 1) {
      const g = (trailHeight(trailAhead(s, 4)) - trailHeight(s)) / 4;
      assert.ok(Math.abs(g) < 0.09, `${name(f)}: a grade of ${(g * 100).toFixed(1)}% at ${s}`);
    }
  }
});

test('a wall is never a kicker: it grows over 9 m and more, no faster than the tallest ordinary berm does', () => {
  // (the ordinary trail's walls: BERM_RATE is the mean over the ramp, a smoothstep's steepest is 1.5 times that)
  let ordinary = 0;
  for (const b of trailBerms(1300, 9000).filter((q) => !inFlow(q.apex) && q.height > 1.15)) {
    for (let s = b.w0; s < b.w1; s += 0.5) ordinary = Math.max(ordinary, Math.abs(bermSide(s + 0.5, b.outside) - bermSide(s, b.outside)) / trailLength(s, s + 0.5));
  }
  assert.ok(ordinary > 0.12 && ordinary < 0.2, `the ordinary trail's fastest: ${ordinary.toFixed(3)} m per m`);
  for (const f of flows) {
    for (const w of f.berms) {
      let rate = 0;
      for (let s = w.w0 - 1; s < w.w1 + 1; s += 0.5) rate = Math.max(rate, Math.abs(bermSide(s + 0.5, w.outside) - bermSide(s, w.outside)) / trailLength(s, s + 0.5));
      assert.ok(rate <= ordinary * 1.1, `${name(f)}: the wall at ${w.apex} grows ${rate.toFixed(3)} m per m (the ordinary trail's: ${ordinary.toFixed(3)})`);
      let top = w.w0;
      while (bermSide(top, w.outside) < 0.95 * w.height && top < w.w1) top += 0.25;
      assert.ok(trailLength(w.w0, top) >= 9, `${name(f)}: the wall at ${w.apex} is up in ${trailLength(w.w0, top).toFixed(1)} m`);
      let end = w.w1;
      while (bermSide(end, w.outside) < 0.95 * w.height && end > w.w0) end -= 0.25;
      assert.ok(trailLength(end, w.w1) >= 9, `${name(f)}: the wall at ${w.apex} is down in ${trailLength(end, w.w1).toFixed(1)} m`);
    }
  }
});

test('the riding surface never steps, along the trail (either way) or across it: every 0.25 m along, 0.5 m across', () => {
  for (const f of flows) {
    let worstAlong = 0;
    let worstAcross = 0;
    let prev = null;
    for (let s = f.a - 6; s < f.b + 6; s = trailAhead(s, 0.25)) {
      const row = [];
      for (let d = -6; d <= 6; d += 0.5) {
        const [x, z] = beside(s, d);
        row.push(surfaceHeight(x, z));
      }
      // (across: the riding surface is the tread and the walls' faces, to 3 m out; a wall's back falls away onto the hillside)
      for (let i = 7; i <= 18; i++) worstAcross = Math.max(worstAcross, Math.abs(row[i] - row[i - 1]));
      for (let i = 1; i < row.length; i++) assert.ok(Math.abs(row[i] - row[i - 1]) < 0.7, `${name(f)}: a step across the trail at ${s.toFixed(1)}`);
      if (prev) for (let i = 0; i < row.length; i++) worstAlong = Math.max(worstAlong, Math.abs(row[i] - prev[i]));
      prev = row;
    }
    // (along: a wall's growth and the tread's grade, on the outside of a bend where 0.25 m of centre line is 0.33 m of ground;
    // across: a wall's face is 29 degrees at its steepest, its back 33)
    assert.ok(worstAlong < 0.12, `${name(f)}: ${worstAlong.toFixed(3)} m in 0.25 m along the trail`);
    assert.ok(worstAcross < 0.55, `${name(f)}: ${worstAcross.toFixed(3)} m in 0.5 m across it`); // (a wall's face where the bench is cut into a side hill: 0.40 and 0.47)
  }
});

test('it has the tread to itself: no rock, root, kicker, ledge, skills feature or berm jump; a wall is dirt; trees stand back', () => {
  for (const f of flows) {
    assert.equal(trailObstacles(f.a, f.b).length, 0, `${name(f)}: something on the tread`);
    assert.equal(trailDrops(f.a - 2, f.b + 30).length, 0, `${name(f)}: a ledge`);
    for (let s = f.a + 14; s < f.b - 14; s += 0.5) assert.ok(treadPlain(s), `${name(f)}: a kicker at ${s}`);
    assert.equal(trailSkills(f.a - 30, f.b + 12).length, 0, `${name(f)}: a skills feature`);
    assert.equal(trailBermJumps(f.a - 10, f.b + 10).filter((j) => j.lip > f.a && j.lip < f.b).length, 0, `${name(f)}: a berm jump`);
    const nt = {};
    for (const w of f.berms) {
      for (const out of [0.9, 1.8, 2.6, 4]) {
        const [x, z] = beside(w.apex, w.outside * out);
        assert.equal(dirtDistance(x, z, nearestTrail(x, z, nt)), 0, `${name(f)}: grass on the wall at ${w.apex}, ${out} m out`);
      }
      for (const d of [-7, -4, 0, 4, 7]) {
        const [x, z] = beside(w.apex, d);
        assert.ok(treeDensity(x, z) < 0.02, `${name(f)}: trees ${d} m from the line at ${w.apex}`);
        assert.ok(landmarkDistance(x, z) > 3, `${name(f)}: a landmark ${d} m from the line at ${w.apex}`);
      }
    }
  }
});

// --- riding it --------------------------------------------------------------------------

/** Steer for a line `out` metres up the wall wherever there is one (0: the centre line); `way` -1 rides it backwards (the nose leading the other way). */
function lineSteer(sim, out, way = 1) {
  const nt = nearestTrail(sim.x, sim.z, {});
  const tz = trailAhead(nt.s, way * (3 + Math.abs(sim.v) * 0.45));
  const T = bermStrength(tz);
  const [x, z] = beside(tz, Math.sign(T) * out * Math.min(1, Math.abs(T) / 0.6));
  return steerToward(wrapAngle(Math.atan2(x - sim.x, z - sim.z) - sim.yaw));
}
/** Ride section f: `mph` held by Redwood's throttle or a Skyline rider's lean, on the centre line (autopilot) or `out` m up the walls, forwards or back. */
function rideFlow(f, { mph, mode = 'redwood', out = 0, way = 1, friends = false }) {
  const target = mph / MPH;
  const sim = new BoardSim([], way > 0 ? f.a - 6 : f.b + 6);
  if (way < 0) sim.yaw = wrapAngle(sim.yaw + Math.PI);
  sim.v = target;
  const buddies = friends ? [new Buddy(0), new Buddy(1)] : [];
  for (const b of buddies) {
    b.place(sim);
    b.nextFall = Infinity;
  }
  const r = { sim, buddies, off: 0, up: Array(f.berms.length).fill(0), air: 0, min: 99, max: 0, vIn: null, vOut: 0, lat: 0, pushback: 0, friendOff: 0, friendMin: 99, close: 99, time: 0 };
  const nt = {};
  const easy = {};
  const inside = (z) => z > f.a && z < f.b;
  const done = () => (way > 0 ? sim.z >= f.b + 4 : sim.z <= f.a - 4);
  for (let t = 0; t < 240 && !done() && !sim.crashed; t += DT) {
    const input = { thr: cruise(target)(sim), steer: out || way < 0 ? lineSteer(sim, out, way) : autopilotSteer(sim), jump: false, kick: 0 };
    sim.step(DT, mode === 'redwood' ? redwoodInput(easy, input, sim.v, target) : input);
    for (const b of buddies) b.step(DT, sim);
    if (friends) separate(sim, buddies.map((b) => b.sim)); // (riders are solid: as friends.js does every step)
    for (const b of buddies) {
      if (inside(b.sim.z)) {
        r.friendOff = Math.max(r.friendOff, Math.abs(nearestTrail(b.sim.x, b.sim.z, nt).d));
        if (t > 4) r.friendMin = Math.min(r.friendMin, Math.abs(b.sim.v));
      }
      if (t > 4) r.close = Math.min(r.close, Math.hypot(b.sim.x - sim.x, b.sim.z - sim.z));
    }
    if (friends && t > 4) r.close = Math.min(r.close, Math.hypot(buddies[0].sim.x - buddies[1].sim.x, buddies[0].sim.z - buddies[1].sim.z));
    if (!inside(sim.z)) continue;
    r.time += DT;
    nearestTrail(sim.x, sim.z, nt);
    if (r.vIn === null) r.vIn = Math.abs(sim.v);
    r.vOut = Math.abs(sim.v);
    r.off = Math.max(r.off, Math.abs(nt.d));
    r.min = Math.min(r.min, Math.abs(sim.v));
    r.max = Math.max(r.max, Math.abs(sim.v));
    r.lat = Math.max(r.lat, Math.abs(sim.latAccel));
    r.pushback = Math.max(r.pushback, sim.pushback);
    if (!sim.grounded) r.air += DT;
    f.berms.forEach((w, i) => {
      if (nt.s > w.s0 && nt.s < w.s1) r.up[i] = Math.max(r.up[i], nt.d * w.outside);
    });
  }
  return r;
}

test('Redwood at 10, 15 and 20 mph and Skyline from 8 to 24 mph: the centre line is clean, on the ground, and the speed is carried', () => {
  for (const f of flows) {
    for (const [mode, speeds] of [['redwood', [10, 13, 15, 20]], ['skyline', [8, 12, 16, 20, 24]]]) {
      for (const mph of speeds) {
        const r = rideFlow(f, { mph, mode });
        const at = `${name(f)}, ${mode} ${mph} mph`;
        assert.equal(r.sim.crashed, false, `${at}: ${r.sim.crashCause} at ${r.sim.z.toFixed(0)}`);
        assert.ok(r.sim.z >= f.b, `${at}: stalled at ${r.sim.z.toFixed(0)}`);
        assert.ok(r.off < TRAIL_HALF_WIDTH + (mph > 20 ? 0.4 : 0.1), `${at}: ${r.off.toFixed(2)} m off the centre line`); // (at 22 mph and more it runs wide, onto the foot of the walls: 0.9 m)
        assert.ok(r.air < (mph > 20 ? 0.35 : 0.05), `${at}: ${r.air.toFixed(2)} s in the air`); // (full lean, 22 mph and more: a moment of air off the crest it comes in over, 0.1 to 0.2 s)
        // carried: never under 85% of the speed asked for, and out of the last wall at 90% and more of the way in
        assert.ok(r.min * MPH > 0.85 * mph, `${at}: down to ${(r.min * MPH).toFixed(1)} mph`);
        assert.ok(r.vOut > 0.9 * r.vIn && r.vOut > 0.7 * r.vIn, `${at}: in at ${(r.vIn * MPH).toFixed(1)} mph, out at ${(r.vOut * MPH).toFixed(1)}`);
        if (mph <= 20) assert.ok(r.pushback < 0.15, `${at}: pushback ${r.pushback.toFixed(2)} (the beep)`);
      }
    }
  }
});

test('closer walls (16.6 to 17.5 m apart) still carry the speed: the autopilot at 13 and 15 mph, and 20, on the centre line and from wall to wall', (t) => {
  for (const f of flows) {
    for (const mph of [13, 15, 20]) {
      for (const out of [0, 2]) {
        const r = rideFlow(f, { mph, mode: 'skyline', out });
        const at = `${name(f)}, ${mph} mph${out ? ' wall to wall' : ''}`;
        t.diagnostic(`${at}: ${r.sim.crashed ? 'FELL ' + r.sim.crashCause : 'clean'}, ${(r.min * MPH).toFixed(1)} to ${(r.max * MPH).toFixed(1)} mph, out at ${(r.vOut * MPH).toFixed(1)}, ${r.lat.toFixed(1)} m/s^2, ${r.air.toFixed(2)} s of air, up the walls ${Math.min(...r.up).toFixed(1)} to ${Math.max(...r.up).toFixed(1)} m`);
        assert.equal(r.sim.crashed, false, `${at}: ${r.sim.crashCause} at ${r.sim.z.toFixed(0)}`);
        assert.ok(r.sim.z >= f.b && r.min * MPH > 0.8 * mph, `${at}: down to ${(r.min * MPH).toFixed(1)} mph`);
      }
    }
  }
});

test('up one wall, down, and up the next: a rider steering for the walls is on every one of them, at every speed, and is never thrown', () => {
  for (const f of flows) {
    for (const [mode, mph] of [['redwood', 10], ['redwood', 15], ['redwood', 20], ['skyline', 12], ['skyline', 24]]) {
      const r = rideFlow(f, { mph, mode, out: 2 });
      const at = `${name(f)}, ${mode} ${mph} mph up the walls`;
      assert.equal(r.sim.crashed, false, `${at}: ${r.sim.crashCause} at ${r.sim.z.toFixed(0)}`);
      assert.ok(r.sim.z >= f.b, `${at}: stalled at ${r.sim.z.toFixed(0)}`);
      r.up.forEach((u, i) => {
        assert.ok(u > 1.1, `${at}: only ${u.toFixed(2)} m up the wall at ${f.berms[i].apex}`);
        assert.ok(u < 2.7, `${at}: over the crest of the wall at ${f.berms[i].apex} (${u.toFixed(2)} m out)`);
      });
      assert.ok(r.air < 0.05, `${at}: ${r.air.toFixed(2)} s in the air`);
      assert.ok(r.min * MPH > 0.8 * mph, `${at}: down to ${(r.min * MPH).toFixed(1)} mph`);
      // at 20 mph and more the walls carry the turn: more than the flat tread's tyre has
      if (mph >= 20) assert.ok(r.lat > A_LAT_TRAIL + 0.5, `${at}: ${r.lat.toFixed(1)} m/s^2 at the most`);
    }
  }
});

test('ridden the other way (the owner turns round): clean on the centre line and up the walls', () => {
  for (const f of flows) {
    for (const [mph, out] of [[10, 0], [15, 0], [20, 0], [15, 2], [20, 2]]) {
      const r = rideFlow(f, { mph, out, way: -1 });
      const at = `${name(f)} backwards at ${mph} mph${out ? ' up the walls' : ''}`;
      assert.equal(r.sim.crashed, false, `${at}: ${r.sim.crashCause} at ${r.sim.z.toFixed(0)}`);
      assert.ok(r.sim.z <= f.a, `${at}: stalled at ${r.sim.z.toFixed(0)}`);
      assert.ok(r.air < 0.05, `${at}: ${r.air.toFixed(2)} s in the air`);
      assert.ok(r.min * MPH > 0.8 * mph, `${at}: down to ${(r.min * MPH).toFixed(1)} mph`);
      if (out) r.up.forEach((u, i) => assert.ok(u > 1.1 && u < 2.7, `${at}: ${u.toFixed(2)} m up the wall at ${f.berms[i].apex}`));
      else assert.ok(r.off < TRAIL_HALF_WIDTH + 0.1, `${at}: ${r.off.toFixed(2)} m off the centre line`);
    }
  }
});

test('friends ride it with the player at 10, 15 and 20 mph: nobody falls, stalls or leaves the tread and its walls', () => {
  for (const f of flows) {
    for (const mph of [10, 15, 20]) {
      const r = rideFlow(f, { mph, friends: true });
      const at = `${name(f)}, the player at ${mph} mph`;
      assert.equal(r.sim.crashed, false, `${at}: the player (${r.sim.crashCause})`);
      for (const b of r.buddies) {
        assert.equal(b.sim.crashed, false, `${at}: a friend wiped out (${b.sim.crashCause})`);
        // through it with the player: in front, or close behind
        assert.ok(b.sim.z > r.sim.z - 25, `${at}: a friend is ${(r.sim.z - b.sim.z).toFixed(0)} m behind`);
      }
      assert.ok(r.friendOff < 2.2, `${at}: a friend ${r.friendOff.toFixed(2)} m off the centre line`);
      assert.ok(r.close > RIDER_SPACE - 0.1, `${at}: two riders ${r.close.toFixed(2)} m apart (they are solid)`);
      if (mph >= 15) assert.ok(r.friendMin > 2, `${at}: a friend down to ${(r.friendMin * MPH).toFixed(1)} mph`);
    }
  }
});

test('over the top of a wall is a tumble down its back at worst, not a launch (4 and 8 m/s, as the ordinary berms)', () => {
  for (const f of flows) {
    for (const w of f.berms) {
      for (const v of [4, 8]) {
        const sim = new BoardSim([], w.apex);
        sim.v = v;
        sim.yaw += w.outside * 0.5; // half a radian toward the wall
        let high = 0;
        for (let t = 0; t < 2.5 && !sim.crashed; t += DT) {
          sim.step(DT, { thr: 0, steer: 0 });
          high = Math.max(high, sim.y - surfaceHeight(sim.x, sim.z));
        }
        assert.equal(sim.crashed, false, `${name(f)}: over the wall at ${w.apex} at ${v} m/s: ${sim.crashCause}`);
        assert.ok(high < 1.2, `${name(f)}: ${high.toFixed(2)} m of air off the wall at ${w.apex} at ${v} m/s`);
      }
    }
  }
});

// --- signs, checkpoints, segments ----------------------------------------------------------

test('a brown FLOW SECTION sign stands where each begins, beside the tread and solid', () => {
  for (const f of flows) {
    const signs = trailFlowSigns(f.a - 20, f.b);
    assert.equal(signs.length, 1, name(f));
    const g = signs[0];
    assert.equal(g.kind, 'flow');
    assert.equal(g, f.sign ?? g);
    const nt = nearestTrail(g.x, g.z, {});
    assert.ok(Math.abs(Math.abs(nt.d) - SIGN_OFFSET) < 0.16, `${Math.abs(nt.d).toFixed(2)} m from the centre line`);
    assert.ok(nt.s > f.a && nt.s < f.a + FLOW_SIGN_IN + 6 && nt.s < f.berms[0].w0, `at ${nt.s.toFixed(1)}: before the first wall (${f.berms[0].w0})`);
    assert.equal(Math.sign(nt.d), -f.berms[0].outside, 'across the tread from the first wall');
    assert.ok(signCollide(g.x + 0.05, g.z, 0.2, {}), 'its post is solid');
    assert.equal(signCollide(trailX(nt.s), nt.s, 0.3, {}), null, 'and clear of the riding line');
  }
});

test('Start at: "Flow section" (?start=flow, flow:2) starts a ride 80 m of trail before each', () => {
  assert.ok(KIND_IDS.includes('flow'));
  assert.deepEqual(parseStart('flow:2'), { kind: 'flow', n: 1 });
  assert.equal(startLabel({ kind: 'flow', n: 0 }), 'Flow section 1');
  assert.equal(countOf('flow'), trailFlows(0, 80000).length);
  // and "Berm" does not walk a section's nine walls: Berm 1 is the berm before the first section, Berm 2 the first after it
  for (let n = 0; n < 40; n++) assert.ok(!inFlow(featureAt('berm', n), 12), `Berm ${n + 1} is a flow section's wall, at ${featureAt('berm', n)}`);
  assert.ok(featureAt('berm', 0) < flows[0].a && featureAt('berm', 1) > flows[0].b);
  flows.forEach((f, n) => {
    assert.equal(featureAt('flow', n), f.a);
    const st = startFor('flow', n);
    assert.ok(st && st.at === f.a, `Flow section ${n + 1}: ${JSON.stringify(st)}`);
    const lead = trailLength(st.s, f.a);
    assert.ok(lead >= 60 && lead < 200, `${lead.toFixed(0)} m of trail before it`);
  });
});

test('segment timing: "Flow section · km" from where it begins to where it ends', () => {
  assert.ok(FEATURES.some((x) => x.kind === 'flow' && x.label === 'Flow section'));
  for (const f of flows) {
    const seg = segmentsIn(f.a - 5, f.a + 5).find((q) => q.kind === 'flow');
    assert.ok(seg, name(f));
    assert.equal(seg.key, `flow@${Math.round(f.a)}`);
    assert.equal(seg.label, `Flow section · km ${(f.a / 1000).toFixed(1)}`);
    assert.deepEqual([seg.a, seg.b], [f.a, f.b]);
  }
});

// --- the world round it ----------------------------------------------------------------------

// Every list of the world and the ground itself, with the flow sections and without (land.js
// setFlowSections(false)), on both courses, each in a process of its own.
const SCRIPT = `
const [course, on] = process.argv.slice(1);
const L = await import('./src/world/land.js');
if (on !== 'on') L.setFlowSections(false);
if (course !== 'endless') L.setCourse(course);
const S = await import('./src/world/skillplan.js'), B = await import('./src/world/brushplan.js'), W = await import('./src/world/slowplan.js');
const J = await import('./src/world/bermjumps.js'), U = await import('./src/world/burnplan.js'), V = await import('./src/world/vistaplan.js');
const Z = ${FAR};
const flat = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)));
const lists = { places: L.trailPlaces, landmarks: L.trailLandmarks, steep: L.trailSteepDrops, steepsigns: L.trailSteepSigns, long: L.trailLongSteeps, longsigns: L.trailLongSigns, ruts: L.trailRutSections, pumps: L.trailPumps,
  berms: L.trailBerms, signs: L.trailSigns, bridges: L.trailBridges, bridgesigns: L.trailBridgeSigns, cabins: L.trailCabins, drops: L.trailDrops, obstacles: L.trailObstacles, hills: L.trailGrandHills, hillsigns: L.trailHillSigns,
  slowsigns: L.trailSlowSigns, lakes: L.trailGreatLakes, skills: S.trailSkills, beams: S.trailBeams, brush: B.trailBrush, boulders: W.trailBoulders, splits: W.trailSplits, fords: W.trailFords, bermjumps: J.trailBermJumps,
  burns: U.trailBurns, vistas: V.trailVistas, longviews: V.trailRollVistas };
const out = {};
for (const [k, f] of Object.entries(lists)) out[k] = f(0, Z, []).map(flat);
const flows = L.trailFlows(0, Z).map(flat);
// the ground: the tread everywhere, and the land 30 m either side, but in the zones of FLOW (given whichever way the switch is)
const zones = JSON.parse(process.argv[3]);
const inZone = (z, m) => zones.some((q) => z > q.a - m && z < q.b + m);
const surf = [];
for (let z = 200; z < 3000; z += 1.3) {
  const x = L.trailX(z);
  if (!inZone(z, 0)) surf.push(x, L.surfaceHeight(x, z), L.trailHeight(z), L.bermStrength(z));
  if (!inZone(z, 12)) surf.push(L.groundHeight(x + 4, z), L.groundHeight(x - 4, z), L.groundHeight(x + 30, z), L.groundHeight(x - 30, z), L.treeDensity(x + 12, z));
}
for (const q of zones) for (let z = q.a - 400; z < q.b + 400; z += 0.7) {
  const x = L.trailX(z);
  if (!inZone(z, 0)) surf.push(x, L.surfaceHeight(x, z), L.trailHeight(z), L.bermStrength(z));
  if (!inZone(z, 12)) surf.push(L.groundHeight(x + 4, z), L.groundHeight(x - 4, z), L.groundHeight(x + 30, z), L.groundHeight(x - 30, z), L.treeDensity(x + 12, z));
}
process.stdout.write(JSON.stringify({ out, flows, surf, snap: L.flowZones() }));`;
const ZONES = [{ a: 522, b: 774 }, ...flowZones()].filter((q, i, all) => all.findIndex((o) => o.a === q.a) === i);
const world = async (course, on) => JSON.parse((await promisify(execFile)(process.execPath, ['--input-type=module', '-e', SCRIPT, course, on, JSON.stringify(ZONES)], { cwd: ROOT, maxBuffer: 1 << 29 })).stdout);
/** Where a record of a list is, and how far either side of that it reaches (its own footprint), for "is it in a flow section's zone". */
const POS = {
  places: (p) => [p.s0, p.type === 'meadow' ? 0 : p.half ?? 60], landmarks: (l) => [l.s, 3], steep: (d) => [d.s, 60], steepsigns: (g) => [g.s, 3], long: (d) => [d.s, 60], longsigns: (g) => [g.s, 3],
  ruts: (d) => [(d.a + d.b) / 2, (d.b - d.a) / 2 + 10], pumps: (p) => [(p.a + p.b) / 2, (p.b - p.a) / 2 + 20], berms: (b) => [b.apex, 0], signs: (g) => [g.s, 0], bridges: (b) => [(b.sA + b.sB) / 2, (b.sB - b.sA) / 2 + 20],
  bridgesigns: (g) => [g.s, 3], cabins: (c) => [c.s0, 40], drops: (d) => [d.s, 0], obstacles: (o) => [o.s, 0], hills: (h) => [(h.a + h.b) / 2, (h.b - h.a) / 2 + 20], hillsigns: (g) => [g.s, 3], slowsigns: (g) => [g.s, 3],
  lakes: (p) => [p.s0, 250], skills: (k) => [k.s, 12], beams: (k) => [k.s, 8], brush: (z) => [(z.a0 + z.b0) / 2, (z.b0 - z.a0) / 2 + 20], boulders: (z) => [(z.a0 + z.b0) / 2, (z.b0 - z.a0) / 2 + 20],
  splits: (z) => [(z.a0 + z.b0) / 2, (z.b0 - z.a0) / 2 + 20], fords: (d) => [d.s0, d.half + 20], bermjumps: (j) => [j.lip, 0], burns: (z) => [(z.a0 + z.b0) / 2, (z.b0 - z.a0) / 2], vistas: (v) => [(v.a + v.b) / 2, (v.b - v.a) / 2],
  longviews: (v) => [(v.a + v.b) / 2, (v.b - v.a) / 2],
};
// what a flow section may stand in place of: the ordinary trail's own berms and their jumps, rocks, roots, ledges, a sharp bend's sign, and the skills feature of its snapshot
const MAY_GO = ['berms', 'bermjumps', 'obstacles', 'drops', 'signs', 'skills'];

test('the world is the same with the flow sections and without, outside their zones, on both courses; nothing else stands in one', async () => {
  const runs = await Promise.all([world('endless', 'on'), world('endless', 'off'), world('sidewinder', 'on'), world('sidewinder', 'off')]);
  for (const [course, on, off] of [['endless', runs[0], runs[1]], ['sidewinder', runs[2], runs[3]]]) {
    const zones = on.flows;
    const within = (s, r = 0) => zones.some((q) => s + r > q.a && s - r < q.b);
    if (course === 'endless') assert.deepEqual(zones.map((q) => q.a), flows.map((q) => q.a));
    // (the Sidewinder ride's own Sidewinder stands in slots 1 and 2: the first section's place. It may have none in the first 31 km.)
    else assert.deepEqual(zones.map((q) => q.a), flows.filter((q) => q.k > 2).map((q) => q.a), 'the Sidewinder ride has the same sections but the first');
    assert.equal(off.flows.length, 0);
    for (const key of Object.keys(on.out)) {
      const was = off.out[key].map((x) => JSON.stringify(x));
      const now = on.out[key].map((x) => JSON.stringify(x));
      const wasSet = new Set(was);
      const nowSet = new Set(now);
      const [pos] = [POS[key]];
      // nothing is new or changed outside a zone; inside one only the walls are new
      on.out[key].forEach((x, i) => {
        if (wasSet.has(now[i])) return;
        assert.ok(key === 'berms' && within(pos(x)[0]), `${course}: ${key} ${now[i].slice(0, 160)} is new or moved with the flow sections`);
      });
      // nothing is gone but what stood inside a zone, and only what a section may stand in place of
      off.out[key].forEach((x, i) => {
        if (nowSet.has(was[i])) return;
        assert.ok(MAY_GO.includes(key) && within(pos(x)[0]), `${course}: ${key} ${was[i].slice(0, 160)} is gone or moved with the flow sections`);
      });
      // and nothing of any kind but a section's own walls stands in a zone or reaches into one
      // (but a meadow: a section may run through its open ground, as the second does)
      if (key !== 'berms') for (const x of on.out[key]) assert.ok(x.type === 'meadow' || !within(...pos(x)), `${course}: ${key} ${JSON.stringify(x).slice(0, 160)} in a flow section`);
    }
    // the snapshot: the skills feature that stood in each section's slot is the one FLOW_LIST keeps counted
    for (const q of zones) {
      const stood = off.out.skills.filter((k) => k.s > q.a && k.s < q.b);
      const snap = on.snap.find((z) => z.a === q.a).skill; // (this course's: the Sidewinder ride's skills features are other ones)
      assert.deepEqual(stood.map((k) => [k.k, k.kind, k.s]), snap ? [[q.k, snap.kind, snap.s]] : [], `${course}: the skills feature in the section at ${q.a}`);
    }
    // the ground: byte for byte the same everywhere outside the zones (the tread right up to both ends)
    assert.equal(on.surf.length, off.surf.length);
    let differ = 0;
    for (let i = 0; i < on.surf.length; i++) if (on.surf[i] !== off.surf[i]) differ++;
    assert.equal(differ, 0, `${course}: ${differ} of ${on.surf.length} samples of the ground outside the zones differ`);
  }
});

test('nothing the owner asked for is near one: places, landmarks and the pond of a steep drop keep their distance', () => {
  for (const f of flows) {
    for (const p of trailPlaces(f.a - 700, f.b + 700)) {
      if (p.type === 'meadow') continue; // (a section may run out of a meadow: open ground)
      const r = p.type === 'mountain' || p.type === 'greatlake' ? 250 : p.half ?? 60;
      assert.ok(p.s0 + r <= f.a || p.s0 - r >= f.b, `${name(f)}: a ${p.type} at ${p.s0}`);
    }
    // a landmark's solids and yard: nothing within 12 m of the line and its walls
    for (let s = f.a; s < f.b; s += 3) for (const d of [-BERM_REACH, 0, BERM_REACH]) assert.ok(landmarkDistance(...beside(s, d)) > 6, `${name(f)}: a landmark at ${s}`);
    for (const lm of trailLandmarks(f.a - 300, f.b + 300)) assert.ok(lm.s < f.a - 10 || lm.s > f.b + 10, `${name(f)}: a ${lm.type} at ${lm.s.toFixed(0)}`);
  }
});

test('where.mjs lists them', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/where.mjs', 'flow', '--json'], { cwd: ROOT });
  const rows = JSON.parse(stdout);
  assert.deepEqual(rows.map((q) => [q.a, q.b, q.count]), trailFlows(0, 31200).map((q) => [q.a, q.b, q.count]));
});
