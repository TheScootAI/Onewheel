// Berm jumps (src/world/bermjumps.js): a boulder at the end of some berms, on the outside of the bend,
// that a rider carving the wall can ride off and get air. The owner: "There should be some spots where
// there is a boulder at the end of a berm that you can ride off of and get air"; then "you can make some
// work in the reverse.  I assume at some point i will turn around and run it in reverse."
//
// Every jump of the first 31 km is checked, not the first: the ground beside each is different.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import {
  dirtDistance, groundHeight, landmarkDistance, nearestTrail, signDistance, surfaceHeight, trailBerms, trailLength, trailObstacles, trailDrops, treadPlain, waterAt, cabinDistance,
} from '../src/world/land.js';
import {
  trailBermJumps, bermJumpNear, jumpGround, jumpDirtDistance, jumpPoint, jumpShapes, jumpAlong, jumpAcross, JUMP_C, JUMP_H, JUMP_IN, JUMP_START, JUMP_LAND, JUMP_BACK, LIP_SLOPE, BOULDER_AT, BOULDER_L,
} from '../src/world/bermjumps.js';
import { trailSkills, skillSigns } from '../src/world/skillplan.js';
import { postsBetween } from '../src/world/passersby.js';
import { faunaBetween, blocked } from '../src/world/fauna.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';
import { rideJump } from './bermjump-ride.mjs';

const END = 31200;
const jumps = trailBermJumps(0, END);
const name = (j) => `${j.face} jump at s ${j.lip.toFixed(0)}`;
/** (x, z) along a jump's line, `u` metres of trail along the way it launches from its lip, `dd` off its middle. */
const at = (j, u, dd = 0) => jumpPoint(j.lip + (u * j.dir) / j.m, j.c + dd);

test('a jump at about one berm in five, most at the exit, a third the other way, the same however the list is asked for', async () => {
  const berms = trailBerms(0, END);
  // (measured 2026-12-01: 31 of 155 berms, 20 forward and 11 reverse; a pump track's and a Sidewinder's berms never have one)
  assert.ok(jumps.length >= 24 && jumps.length <= 40, `${jumps.length} jumps`);
  assert.ok(berms.length / jumps.length >= 4 && berms.length / jumps.length <= 7, // (7: the jumps on a mushroom field's berms are left out, land.js pickPlaceAt)
    `one in ${(berms.length / jumps.length).toFixed(1)} berms`);
  const rev = jumps.filter((j) => j.dir < 0).length;
  assert.ok(rev / jumps.length > 0.22 && rev / jumps.length < 0.48, `${rev} of ${jumps.length} face the other way`);
  // each its own berm, on the bend's outside, at the end it faces
  const apexes = new Set(jumps.map((j) => j.apex));
  assert.equal(apexes.size, jumps.length, 'one jump per berm at most');
  for (const j of jumps) {
    const b = berms.find((q) => q.apex === j.apex);
    assert.ok(b, `${name(j)}: no berm`);
    assert.equal(j.side, b.outside, `${name(j)}: not on the outside`);
    assert.ok(j.dir > 0 ? j.lip > b.s1 : j.lip < b.s0, `${name(j)}: not beyond the bend's tight part`);
    assert.ok(j.lip >= JUMP_START && j.H >= JUMP_H[0] && j.H <= JUMP_H[1] && j.L >= 4 && j.L <= 6, `${name(j)}: H ${j.H} L ${j.L}`);
  }
  // spread along the whole trail
  const gaps = jumps.slice(1).map((j, i) => j.lip - jumps[i].lip);
  assert.ok(Math.max(...gaps) < 6000, `a gap of ${Math.max(...gaps).toFixed(0)} m`); // (6000, was 4500: the jumps on the second mushroom field's berms, near 14.8 km, are left out: land.js pickPlaceAt)
  // asked for in pieces, and by a fresh copy of the module after the ground has been sampled all over: the same list
  const pieces = [];
  for (let s = 0; s < END; s += 700) trailBermJumps(s, Math.min(END, s + 700), pieces);
  assert.deepEqual(pieces.map((j) => j.lip), jumps.map((j) => j.lip));
  const fresh = await import('../src/world/bermjumps.js?fresh');
  assert.deepEqual(fresh.trailBermJumps(0, END).map((j) => [j.lip, j.dir, j.H]), jumps.map((j) => [j.lip, j.dir, j.H]));
});

test('the shape: a ramp up onto the boulder and a long fall beyond, on the shoulder only; the tread is untouched', () => {
  const o = {};
  for (const j of jumps) {
    // along: from nothing at the foot to H at the lip, the lip's slope LIP_SLOPE, nothing again JUMP_BACK past it
    assert.equal(jumpAlong(j, -j.L), 0);
    assert.ok(Math.abs(jumpAlong(j, 0) - 1) < 1e-9);
    assert.ok(Math.abs((j.H * (jumpAlong(j, 0) - jumpAlong(j, -0.01))) / 0.01 - LIP_SLOPE) < 0.01, `${name(j)}: lip slope`);
    assert.equal(jumpAlong(j, JUMP_BACK), 0);
    // across: nothing within JUMP_IN of the centre line
    for (let d = -(JUMP_IN - 0.06); d <= JUMP_IN - 0.06; d += 0.05) {
      for (let u = -j.L - 12; u <= JUMP_LAND + 6; u += 0.5) {
        const s = j.lip + (u * j.dir) / j.m;
        if (jumpGround(s, d, o)) assert.ok(o.h === 0 && o.flat === 0, `${name(j)}: ${o.h} at d ${d.toFixed(2)}`);
      }
    }
    assert.equal(jumpAcross(JUMP_C - JUMP_IN), 0);
    // the rise really is in the ground there, H over the tread at the lip
    const [lx, lz] = at(j, 0);
    const [tx, tz] = jumpPoint(j.lip, 0);
    const rise = groundHeight(lx, lz) - groundHeight(tx, tz);
    assert.ok(rise > j.H - 0.1 && rise < j.H + 0.12, `${name(j)}: the lip is ${rise.toFixed(2)} m over the tread`);
    // the boulder's scan sits over the crest
    assert.ok(BOULDER_AT - BOULDER_L / 2 < -0.5 && BOULDER_AT + BOULDER_L / 2 > 2);
  }
});

test('the riding surface never steps, along the jump or across it, either way of travel', () => {
  for (const j of jumps) {
    const s0 = Math.min(j.lo0, j.hi0) - 6;
    const s1 = Math.max(j.lo0, j.hi0) + 6;
    for (const dd of [-1.4, -0.9, -0.5, 0, 0.5, 0.9, 1.4]) {
      let prev = null;
      for (let s = s0; s <= s1; s += 0.03) {
        const [x, z] = jumpPoint(s, j.c + dd);
        const h = surfaceHeight(x, z);
        if (prev !== null) assert.ok(Math.abs(h - prev) < 0.06, `${name(j)}: a step of ${(h - prev).toFixed(3)} m at s ${s.toFixed(2)}, ${dd} m off its line`);
        prev = h;
      }
    }
    for (let u = -j.L - 2; u <= JUMP_BACK + 2; u += 0.5) {
      const s = j.lip + (u * j.dir) / j.m;
      let prev = null;
      for (let d = -1; d <= JUMP_C + 4; d += 0.03) {
        const [x, z] = jumpPoint(s, j.side * d);
        const h = surfaceHeight(x, z);
        if (prev !== null) assert.ok(Math.abs(h - prev) < 0.08, `${name(j)}: a step of ${(h - prev).toFixed(3)} m across at u ${u}, d ${d.toFixed(2)}`);
        prev = h;
      }
    }
  }
});

test('ridden off the line out of the berm at 6 to 15 m/s, hands off: airborne, and lands clean (forward and switch)', () => {
  const seen = {};
  for (const ride of ['forward', 'switch']) {
    for (const v of [6, 8, 10, 12, 14, 15]) {
      const row = (seen[`${ride} ${v}`] = { air: [], peak: [], dist: [], crashed: 0 });
      for (const j of jumps) {
        const r = rideJump(j, v, { ride, before: j.L + 8 });
        assert.ok(r.airborne && r.landed, `${name(j)} ${ride} ${v} m/s: never left the ground`);
        if (r.crashed) row.crashed++;
        row.air.push(r.air);
        row.peak.push(r.peak);
        row.dist.push(r.dist);
        if (v >= 8) assert.ok(r.peak >= 0.4, `${name(j)} ${ride} ${v} m/s: only ${r.peak.toFixed(2)} m up`);
        assert.ok(!r.crashed, `${name(j)} ${ride} ${v} m/s: ${r.cause} (impact ${r.impact.toFixed(2)})`);
        if (v <= 14) assert.ok(r.dist < JUMP_LAND - 3, `${name(j)} ${ride} ${v} m/s: landed ${r.dist.toFixed(1)} m on, past the landing`);
      }
    }
  }
  // riding switch is just riding: the same flights to the centimetre
  for (const v of [6, 10, 14]) assert.deepEqual(seen[`switch ${v}`].peak.map((p) => p.toFixed(2)), seen[`forward ${v}`].peak.map((p) => p.toFixed(2)));
});

test('at 18 m/s (40 mph, past any nosedive: only a runaway gets there) most still land, and pulling back lands them all', () => {
  let crashed = 0;
  for (const j of jumps) {
    if (rideJump(j, 18, { before: j.L + 8 }).crashed) crashed++;
    const r = rideJump(j, 18, { before: j.L + 8, pull: true });
    assert.ok(!r.crashed, `${name(j)} at 18 m/s pulling back: ${r.cause} (impact ${r.maxImpact.toFixed(2)})`);
  }
  // (measured 2026-12-01: 4 of 31 hands off, landing 15 to 17 m on at up to 7.9 m/s)
  assert.ok(crashed <= jumps.length * 0.2, `${crashed} of ${jumps.length} crashed`);
});

test('carving the wall from the apex and holding the line out of it, at 8 to 12 m/s: up 0.4 m and more, a clean landing', () => {
  for (const ride of ['forward', 'switch']) {
    for (const v of [8, 10, 12]) {
      for (const j of jumps) {
        const r = rideJump(j, v, { ride, before: Math.abs(trailLength(j.apex, j.lip)) });
        assert.ok(!r.crashed, `${name(j)} ${ride} ${v} m/s from the apex: ${r.cause}`);
        assert.ok(r.peak >= 0.4, `${name(j)} ${ride} ${v} m/s from the apex: ${r.peak.toFixed(2)} m up`);
      }
    }
  }
});

test('a held preload let go at the lip goes higher, and lands', () => {
  for (const v of [8, 10]) {
    let crashed = 0;
    for (const j of jumps) {
      const plain = rideJump(j, v, { before: j.L + 8 });
      // hold from 12 m out, let go as the wheel reaches the lip
      const hold = (sim, t, togo) => togo > 0.15 && togo < 12;
      const loaded = rideJump(j, v, { before: j.L + 8, jump: hold });
      assert.ok(loaded.peak > plain.peak + 0.15, `${name(j)} ${v} m/s: ${loaded.peak.toFixed(2)} m against ${plain.peak.toFixed(2)}`);
      if (loaded.crashed) crashed++;
      // a big one lands hard: pulling the stick back sticks it (physics.js LAND_PULL)
      const stuck = rideJump(j, v, { before: j.L + 8, jump: hold, pull: true });
      assert.ok(!stuck.crashed, `${name(j)} ${v} m/s loaded, pulling back: ${stuck.cause} (impact ${stuck.maxImpact.toFixed(2)})`);
    }
    // (measured 2026-12-01: hands off, none at 8 m/s and 7 of 31 at 10)
    assert.ok(crashed <= jumps.length * (v < 9 ? 0.1 : 0.3), `${v} m/s: ${crashed} of ${jumps.length} loaded jumps crashed`);
  }
});

test('the plain tread past a jump is the plain tread, either way: no air, the same ride height as with no jump built', () => {
  for (const j of jumps) {
    for (const against of [false, true]) {
      // (a skills feature on the tread within the ride is its own matter: a drop ridden backwards is a wall)
      const way = against ? -j.dir : j.dir;
      const a = Math.min(j.lip - way * 32, j.lip + way * 42);
      const b = Math.max(j.lip - way * 32, j.lip + way * 42);
      if (trailSkills(a - 300, b + 300).some((f) => f.s + f.L / 2 > a - 2 && f.s - f.L / 2 < b + 2)) continue;
      for (const v of [5, 8]) {
        jumpShapes.on = false;
        const off = rideJump(j, v, { d: 0, against, before: 30, hold: -1e9 });
        jumpShapes.on = true;
        const on = rideJump(j, v, { d: 0, against, before: 30, hold: -1e9 });
        assert.ok(!on.crashed && !on.airborne, `${name(j)} on the centre line at ${v} m/s${against ? ', the other way' : ''}: ${on.cause} ${on.peak}`);
        assert.ok(on.maxD < JUMP_IN - 0.1, `${name(j)}: the line wandered ${on.maxD.toFixed(2)} m off the centre`);
        assert.equal(on.sim.y.toFixed(6), off.sim.y.toFixed(6), `${name(j)}: the ride height changed on the centre line`);
        assert.equal(on.sim.z.toFixed(6), off.sim.z.toFixed(6));
      }
    }
  }
});

test('ridden into the wrong way (up its far side), at 6 to 14 m/s: a roller, not a wipe-out', () => {
  for (const ride of ['forward', 'switch']) {
    for (const v of [6, 10, 14]) {
      for (const j of jumps) {
        const r = rideJump(j, v, { ride, against: true, before: 30, after: 30 });
        assert.ok(!r.crashed, `${name(j)} the wrong way at ${v} m/s (${ride}): ${r.cause}`);
      }
    }
  }
});

test('the landing is clear: no rock, root, ledge, kicker, sign, skills feature, landmark, ranger or animal on the line', () => {
  for (const j of jumps) {
    for (let u = -j.L - 10; u <= JUMP_LAND; u += 1) {
      for (const dd of [-0.9, 0, 0.9]) {
        const [x, z] = at(j, u, dd);
        assert.ok(signDistance(x, z) > 2, `${name(j)}: a sign post ${signDistance(x, z).toFixed(1)} m from its line at u ${u}`);
        assert.ok(landmarkDistance(x, z) > 4, `${name(j)}: a landmark ${landmarkDistance(x, z).toFixed(1)} m from its line`);
        assert.ok(waterAt(x, z) > 6 && cabinDistance(x, z) > 12, `${name(j)}: water or a cabin`);
        assert.equal(dirtDistance(x, z, nearestTrail(x, z, {})), 0, `${name(j)}: not packed dirt at u ${u}`);
        assert.ok(blocked(x, z), `${name(j)}: an animal could be put on its line`);
      }
    }
    const lo = Math.min(j.lo0, j.hi0);
    const hi = Math.max(j.lo0, j.hi0);
    // the tread beside it is plain: no kicker or ledge (rocks and roots on the tread stay, clear of its line)
    for (let s = lo; s <= hi; s += 0.25) assert.ok(treadPlain(s), `${name(j)}: a kicker at s ${s.toFixed(1)}`);
    assert.equal(trailDrops(lo - 2, hi + 2).length, 0, `${name(j)}: a ledge`);
    for (const o of trailObstacles(lo, hi)) {
      const nt = nearestTrail(o.x, o.z, {});
      assert.ok(Math.abs(nt.d) + Math.max(o.a, o.b) < JUMP_C - 0.5, `${name(j)}: a ${o.type} reaches its ramp's top`);
    }
    // a skills feature keeps off the ramp and the boulder (it may stand on the tread beside the run-up or the landing), its sign off the line
    const r0 = Math.min(j.foot, j.back);
    const r1 = Math.max(j.foot, j.back);
    for (const f of trailSkills(lo - 300, hi + 300)) assert.ok(f.s + f.L / 2 < r0 - 2 || f.s - f.L / 2 > r1 + 2, `${name(j)}: a ${f.kind} at s ${f.s.toFixed(0)}`);
    for (const g of skillSigns(lo - 300, hi + 300)) {
      const nt = nearestTrail(g.x, g.z, {});
      assert.ok(jumpDirtDistance(nt.s, nt.d) > 0.5, `${name(j)}: a skills sign on its line`);
    }
    for (const p of postsBetween(lo - 60, hi + 60)) assert.ok(p.s < lo - 20 || p.s > hi + 20, `${name(j)}: a ${p.kind} stands at s ${p.s.toFixed(0)}`);
    for (const a of faunaBetween(lo - 20, hi + 20, 1)) {
      if (a.species === 'hawk' || a.x === undefined) continue;
      const nt = nearestTrail(a.x, a.z, {});
      assert.ok(!(nt.s > lo && nt.s < hi && Math.abs(nt.d - j.c) < 1.3), `${name(j)}: a ${a.species} on its line`);
    }
    assert.equal(bermJumpNear(j.lip)?.lip, j.lip);
  }
});

test('the friends ride the trail past it and never onto it, and never fall there', () => {
  const o = {};
  for (const j of jumps) {
    if (j.dir < 0) continue; // (they ride the trail the way it runs: a reverse jump is behind them, its far side the shoulder)
    const player = new BoardSim([], j.lip - 80);
    player.obstacles = false;
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.mates = buddies.filter((q) => q !== b);
      b.nextFall = Infinity;
    }
    for (let t = 0; t < 45 && player.z < j.lip + 25; t += DT) {
      player.step(DT, { thr: autopilotThrottle(player, cruise(8)(player)), steer: autopilotSteer(player) });
      for (const b of buddies) {
        b.step(DT, player);
        assert.equal(b.sim.crashed, false, `${name(j)}: a friend ${b.sim.crashCause}`);
        const nt = nearestTrail(b.sim.x, b.sim.z, {});
        if (jumpGround(nt.s, nt.d, o)) assert.ok(o.h < 0.02, `${name(j)}: a friend rode up its ramp (${o.h.toFixed(2)} m)`);
      }
      assert.equal(player.crashed, false, `${name(j)}: the player ${player.crashCause}`);
    }
    assert.ok(player.z > j.lip + 20, `${name(j)}: the ride stopped at ${player.z.toFixed(0)}`);
  }
});
