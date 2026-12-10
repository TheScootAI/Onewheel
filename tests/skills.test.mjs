// Trail skills features (src/world/skillplan.js). The owner: "Should add the occasional mountain
// bike obstacle near the side of the trail. Seesaw, balance beam, etc. they are fun on onewheels too."
// Then: "Put the mountain bike skill things right in the middle of the path actually because they
// are hard to see." So each stands ON the centre line: whoever rides the trail rides it.
//
// Everything here is checked on EVERY feature of the first 31 km, not the first of each kind:
// the ground under each is different (the lesson of the mountains, the lakes and the drops).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BoardSim, steerToward } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import {
  groundHeight, surfaceHeight, nearestTrail, trailLength, trailAhead, placeAt, PLACE_PERIOD, waterAt, cabinDistance, landmarkDistance, trailSteepDrops, trailPumps,
  pumpCircuitAt, bermStrength, trailSigns, trailSteepSigns, pumpSigns, trailBridges, signDistance, onDeck, trailLandmarks, trailObstacles, trailDrops, treadPlain, trailX, trailDX,
} from '../src/world/land.js';
import {
  trailSkills, trailBeams, skillSigns, skillSurface, skillDistance, skillTimber, skillCollide, skillPoint, skillLocal, skillProfile, skillLineY, seesawSlope, skillDeckAt,
  SKILL_KINDS, SKILL_START, SKILL_SPACING, SKILL_SIGN_LEAD, SEESAW_T, SEESAW_TURN, SEESAW_L,
} from '../src/world/skillplan.js';
import { postsBetween } from '../src/world/passersby.js';
import { jumpPoint, jumpDirtDistance } from '../src/world/bermjumps.js';
import { faunaBetween } from '../src/world/fauna.js';
import { makeRng, wrapAngle } from '../src/util.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

const FAR = 31200;
const all = trailSkills(0, FAR);
const byKind = (kind) => all.filter((f) => f.kind === kind);
const name = (f) => `${f.kind} at s ${f.s.toFixed(0)}`;

/** Stand a board on feature f's frame at (u, w), heading along it (or back down it), at speed v. */
function boardAt(f, u, w, v, yawOff = 0) {
  const sim = new BoardSim([], f.s);
  sim.wobbleFalls = false; // (a glancing rock on the way in is not what this tests: physics.js "Consequence", tests/jump.test.mjs)
  const p = skillPoint(f, u, w);
  sim.x = p[0];
  sim.z = p[1];
  sim.y = sim.fy = sim.groundY = surfaceHeight(sim.x, sim.z);
  sim.yaw = wrapAngle(f.yaw + yawOff);
  sim.v = v;
  return sim;
}
/**
 * Ride feature f at `speed` from 8 m before it. Options: w (the line held across it, 0 = its
 * centre), back (ride it the other way), steer (false = hands off), yaw (heading error at the
 * start), from (u to start at), jump(sim, loc) (the button), thr (a fixed lean, no speed held).
 */
function rideOver(f, speed, o = {}) {
  const dir = o.back ? -1 : 1;
  const sim = boardAt(f, o.from ?? (o.back ? f.L + 8 : -8), o.w0 ?? o.w ?? 0, speed, (o.back ? Math.PI : 0) + (o.yaw || 0));
  const r = { sim, air: 0, maxAir: 0, onDeck: 0, crashed: null, fell: null, impact: 0, cleaned: false, minV: speed, maxV: speed, maxCross: 0, minU: Infinity };
  sim.onLand = (imp) => (r.impact = Math.max(r.impact, imp));
  const loc = {};
  let wasOn = false;
  for (let t = 0; t < (o.seconds || 16); t += DT) {
    skillLocal(f, sim.x, sim.z, loc);
    // a rider who looks where they are going: heading along the feature, turned toward the line
    // they mean to hold by how far off it they are
    const back = Math.max(-0.6, Math.min(0.6, (-4.2 / Math.max(2.5, Math.abs(sim.v))) * (loc.w - (o.w || 0)))); // (gentler the faster: the lean takes its time)
    const steer = o.steer === false ? 0 : steerToward(wrapAngle(Math.atan2(dir * f.ux + back * f.uz, dir * f.uz - back * f.ux) - sim.yaw));
    sim.step(DT, { thr: o.thr ?? Math.max(-1, Math.min(0.85, (speed - sim.v) * 0.7)), steer, jump: o.jump ? o.jump(sim, loc) : false });
    skillLocal(f, sim.x, sim.z, loc);
    if (sim.deck) {
      r.onDeck += DT;
      wasOn = true;
      if (r.onDeck > 0.4) r.maxCross = Math.max(r.maxCross, Math.abs(sim.cross)); // (what the ground before it left dies away in a few tenths)
      assert.equal(sim.onTrail, 1, `${name(f)}: timber rides as tread`);
    } else if (wasOn && r.fell === null && Math.abs(loc.w) > f.hw && loc.u > 0 && loc.u < f.L) r.fell = loc.u; // (off its side: where the ground stands over the foot of a ramp there is no deck either, and that is no fall)
    if (!sim.grounded) {
      r.air += DT;
      r.maxAir = Math.max(r.maxAir, sim.y - surfaceHeight(sim.x, sim.z));
    }
    r.minV = Math.min(r.minV, sim.v);
    r.minU = Math.min(r.minU, loc.u);
    r.maxV = Math.max(r.maxV, sim.v);
    assert.ok(Number.isFinite(sim.y) && sim.y - groundHeight(sim.x, sim.z) < 3, `${name(f)} at ${speed} m/s: the board was thrown ${(sim.y - groundHeight(sim.x, sim.z)).toFixed(1)} m up`);
    if (sim.crashed) {
      r.crashed = `${sim.crashCause} at u ${loc.u.toFixed(1)}`;
      break;
    }
    if (o.until ? o.until(sim, loc, t) : dir > 0 ? loc.u > f.L + 6 : loc.u < -6) break;
  }
  skillLocal(f, sim.x, sim.z, loc);
  r.u = loc.u;
  r.w = loc.w;
  r.cleaned = wasOn && r.fell === null && !r.crashed && (dir > 0 ? loc.u > f.L : loc.u < 0);
  return r;
}

test('there is one every kilometre or so of trail, of every kind, the same however the list is asked for', async () => {
  const km = trailLength(0, FAR) / 1000;
  // (34 until the brush runs came: each has the tread to itself, and a slot with one in it found no other site;
  // 27 until the boulder gardens and trail splits came, which have it to themselves as well: 26 since, slowplan.js)
  // (23 since the berms cover the whole curve, 2026-11-30: a skills feature keeps to a bermless plain;
  // 20 since the berm jumps, 2026-12-01: one keeps off a jump's run-up and landing, bermjumps.js; and a grand hill took the drop at 6851)
  assert.ok(all.length >= 19 && all.length <= 44, `${all.length} features in ${km.toFixed(1)} km of trail`);
  const each = km / all.length;
  assert.ok(each > 0.95 && each < 2.3, `one every ${each.toFixed(2)} km of trail`);
  for (const kind of SKILL_KINDS) assert.ok(byKind(kind).length >= 3, `only ${byKind(kind).length} of ${kind}`);
  // the first is the one the owner named first, after the tutorial stretch (at 617 until the flow section took 522 to 774, land.js
  // FLOW_LIST: that seesaw is counted, unplaced, so the first to ride is the second, past the first mountain's pump track)
  assert.equal(all[0].kind, 'seesaw');
  assert.ok(all[0].s > SKILL_START && all[0].s < 2000, `the first is at ${all[0].s.toFixed(0)}`);
  let prev = null;
  let longest = 0;
  let twice = 0;
  all.forEach((f, i) => {
    assert.ok(f.i >= i && (!prev || f.i > prev.i), `${name(f)} is number ${f.i}`); // (a grand hill's slot keeps the number of the one it displaced: land.js "Grand hills")
    assert.ok(f.s - f.L / 2 > SKILL_START);
    if (prev) {
      assert.ok(f.s - prev.s >= SKILL_SPACING, `${name(f)} is ${(f.s - prev.s).toFixed(0)} m after the last`);
      if (f.kind === prev.kind) twice++;
      longest = Math.max(longest, trailLength(prev.s, f.s));
    }
    prev = f;
  });
  // they come round in turn; where only the kind before will fit, it is that one again
  // (4 since the berms cover the whole curve, 2026-11-30: fewer bermless plains, so fewer kinds fit some slots)
  // (5 since the splits went long, 2026-11-30: 22 features, the long splits have the tread of a slot or two to themselves)
  assert.ok(twice <= 5, `${twice} times the same kind twice running`);
  assert.ok(longest < 4900, `${longest.toFixed(0)} m of trail without one`); // (4.8 km since the berm jumps took the spots of three, 2026-12-01; 3.6 km since they stand on the tread: a straight stretch with no rock, ledge or kicker is rarer than room beside one; 3.9 since the rut sections and the longer long steeps took some; 4.3 since a brush run took the straight between the cabin and the river at s 18267)
  // windows give the same records
  const part = trailSkills(9000, 14000);
  assert.deepEqual(part.map((f) => f.s), all.filter((f) => f.s >= 9000 && f.s < 14000).map((f) => f.s));
  // a fresh copy of the module, asked for the far end first, lays out the same features
  const fresh = await import('../src/world/skillplan.js?fresh');
  const key = (f) => [f.kind, f.side, +f.s.toFixed(3), +f.x0.toFixed(3), +f.z0.toFixed(3), +f.y0.toFixed(3), +f.grade.toFixed(5)];
  fresh.trailSkills(30000, FAR);
  assert.deepEqual(fresh.trailSkills(0, FAR).map(key), all.map(key));
});

test('each stands on the centre line of a straight stretch, clear of everything else that is built or placed', () => {
  const steeps = trailSteepDrops(0, FAR + 600);
  const pumps = trailPumps(0, FAR + 600);
  const bridges = trailBridges(0, FAR + 600);
  const signs = [...trailSigns(0, FAR + 100), ...trailSteepSigns(0, FAR + 100), ...pumpSigns(0, FAR + 100)];
  const nt = {};
  for (const f of all) {
    const p = placeAt(Math.round(f.s / PLACE_PERIOD));
    for (const q of [p, placeAt(Math.floor(f.s / PLACE_PERIOD)), placeAt(Math.floor(f.s / PLACE_PERIOD) + 1)]) {
      if (q && (q.type === 'mountain' || q.type === 'greatlake' || q.type === 'sidewinder')) assert.ok(Math.abs(f.s - q.s0) > (q.type === 'sidewinder' ? q.half : 250) + f.L / 2, `${name(f)} is in a ${q.type}'s zone`);
    }
    for (const d of steeps) assert.ok(f.s + f.L / 2 < d.s - 44 || f.s - f.L / 2 > d.s + 50, `${name(f)} is in the footprint of the steep drop at ${d.s.toFixed(0)}`);
    for (const z of pumps) assert.ok(f.s + f.L / 2 < z.a - 20 || f.s - f.L / 2 > z.b + 20, `${name(f)} is in the pump track at ${z.a.toFixed(0)}`);
    for (const b of bridges) assert.ok(f.s + f.L / 2 < b.sA - 20 || f.s - f.L / 2 > b.sB + 20, `${name(f)} is at a bridge`);
    assert.ok(Math.abs(f.grade) <= 0.09);
    // the trail's own ledges, rocks, roots and kickers: none under the timber nor on the way on
    for (const d of trailDrops(f.s - 30, f.s + 30)) assert.ok(d.s > f.s + f.L / 2 + 3 || d.s < f.s - f.L / 2 - 12, `${name(f)}: the tread's ledge at ${d.s.toFixed(0)} is under it`);
    for (const o of trailObstacles(f.s - 30, f.s + 30)) {
      const u = skillLocal(f, o.x, o.z).u;
      assert.ok(u < -5.25 || u > f.L + (f.oneWay ? 6 : 2.75), `${name(f)}: a ${o.type} at u ${u.toFixed(1)}`);
    }
    for (let s = f.s - f.L / 2 - 10; s <= f.s + f.L / 2 + 2; s += 0.25) assert.ok(treadPlain(s), `${name(f)}: a kicker at ${s.toFixed(1)}`);
    for (let u = -1.25; u <= f.L + 1.25; u += 0.25) {
      // ON the centre line, all along it: the trail strays off the timber's line by no more than its kind allows
      const [cx, cz] = skillPoint(f, u, 0);
      nearestTrail(cx, cz, nt);
      assert.ok(Math.abs(nt.d) <= f.wander + 1e-9 && f.wander <= f.hw - 0.15, `${name(f)}: the centre line is ${nt.d.toFixed(2)} m off it at u ${u.toFixed(2)}`);
      if (u <= f.u1) assert.ok(Math.abs(nt.d) <= f.dev + 0.01, `${name(f)}: dev ${f.dev.toFixed(3)} under-reads ${nt.d.toFixed(3)}`);
      for (const w of [-f.hw, 0, f.hw]) {
        const [x, z] = skillPoint(f, u, w);
        nearestTrail(x, z, nt);
        assert.ok(waterAt(x, z) >= 8, `${name(f)} is ${waterAt(x, z).toFixed(1)} m from water`);
        assert.ok(cabinDistance(x, z) >= 14, `${name(f)} is in a cabin's yard`);
        assert.ok(landmarkDistance(x, z) >= 9, `${name(f)} is on a landmark`);
        assert.equal(pumpCircuitAt(x, z, 6), null, `${name(f)} is in a pump circuit`);
        assert.equal(bermStrength(nt.s), 0, `${name(f)} is in a berm`);
        assert.ok(signDistance(x, z) > 2.5, `${name(f)} has a sign post in it`);
      }
    }
    for (const g of signs) assert.ok(Math.abs(g.s - f.s) > f.L / 2 + 12, `${name(f)} crowds the sign at ${g.s.toFixed(0)}`);
  }
  // the narrow ones were made wider for the middle of the trail (0.6 m beam, 0.5 m hewn log)
  for (const f of byKind('skinny')) assert.ok(f.plank >= 0.3);
  for (const f of byKind('log')) assert.ok(f.plank >= 0.25);
  // nobody was standing where one went: the rangers and hikers by the trail, the animals (a hawk circles overhead)
  for (const p of postsBetween(0, FAR)) assert.ok(skillDistance(p.x, p.z) > 10, `the ${p.kind} at ${p.s.toFixed(0)} stands at a feature`);
  for (const a of faunaBetween(0, FAR, 1)) if (a.species !== 'hawk') assert.ok(skillDistance(a.x, a.z) >= 3, `a ${a.species} at ${a.z.toFixed(0)} stands on a feature`);
  // and none is anywhere near a landmark (their siting samples the ground; a feature does not change the ground at all)
  for (const lm of trailLandmarks(0, FAR)) assert.ok(skillDistance(lm.x, lm.z) > 9, `the ${lm.type} at ${lm.s.toFixed(0)}`);
});

test('the tread is the ground everywhere but under the timber, and beside the timber too', () => {
  const o = {};
  const loc = {};
  let checked = 0;
  let on = 0;
  for (let s = 0; s < FAR; s += 1.5) {
    for (const d of [-1.2, -0.4, 0, 0.4, 1.2]) {
      const dxz = [0, 0];
      const x = nearestOffset(s, d, dxz);
      surfaceHeight(x, dxz[1], o);
      checked++;
      if (!o.deck) continue;
      on++;
      skillLocal(o.deck, x, dxz[1], loc);
      assert.ok(Math.abs(loc.w) <= o.deck.hw && loc.u >= o.deck.u0 && loc.u <= o.deck.u1, `a deck ${d} m from the centre line at s ${s}`);
    }
  }
  assert.ok(checked > 100000 && on > all.length * 6, `${on} of ${checked} on timber`);
  for (const f of all) {
    // a feature is laid over the surface, it shapes nothing: the ground is what it was, and beside the timber it is what is ridden
    const [x, z] = skillPoint(f, f.L / 2, 0);
    assert.ok(surfaceHeight(x, z) > groundHeight(x, z) + 0.2, `${name(f)}: nothing to ride on at its middle`);
    assert.equal(skillSurface(x, z, groundHeight(x, z), null), surfaceHeight(x, z));
    for (const w of [-1.2, -(f.hw + 0.02), f.hw + 0.02, 1.2]) {
      const [bx, bz] = skillPoint(f, f.L / 2, w);
      surfaceHeight(bx, bz, o);
      assert.equal(o.deck, null);
    }
  }
});
function nearestOffset(s, d, out) {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  out[0] = trailX(s) + inv * d;
  out[1] = s - dx * inv * d;
  return out[0];
}

test('the riding surface never steps along a feature: every ramp comes up out of the ground', () => {
  const STEP = 0.03;
  for (const f of all) {
    for (const w of [-f.hw + 0.02, -f.hw / 2, 0, f.hw / 2, f.hw - 0.02]) {
      let prev = null;
      let top = -Infinity;
      for (let u = -4; u <= f.L + 4; u += STEP) {
        const [x, z] = skillPoint(f, u, w);
        const h = surfaceHeight(x, z);
        if (prev !== null) {
          const rise = h - prev;
          // going up, never faster than a ramp (the steepest is under 1 in 3); going down likewise,
          // but for the end of a drop, which is the one step there is, and only goes down
          const face = f.kind === 'drop' && u > f.L - 0.001 && u < f.L + STEP + 0.001;
          assert.ok(rise < STEP * 0.45, `${name(f)}: a step up of ${(rise * 100).toFixed(1)} cm at u ${u.toFixed(2)}, w ${w.toFixed(2)}`);
          if (face) assert.ok(rise < -0.4 && rise > -1.1, `${name(f)}: its end falls ${(-rise).toFixed(2)} m`);
          else assert.ok(rise > -STEP * 0.45, `${name(f)}: a step down of ${(-rise * 100).toFixed(1)} cm at u ${u.toFixed(2)}, w ${w.toFixed(2)}`);
        }
        prev = h;
        top = Math.max(top, h - groundHeight(x, z));
      }
      // it stands about as high as it was built (the ground under it is not level)
      assert.ok(top > f.top - 0.22 && top < f.top + 0.45, `${name(f)} stands ${top.toFixed(2)} m over the ground along w ${w.toFixed(2)}`);
    }
    // across it the edge is an edge: timber inside hw, the ground outside
    const [x, z] = skillPoint(f, f.L / 2, f.hw + 0.02);
    assert.equal(surfaceHeight(x, z), groundHeight(x, z));
    // ...and along the trail's own centre line (what the autopilot follows) the same: up and over, never a step
    let prev = null;
    const a = trailAhead(f.s, -f.L / 2 - 8);
    const b = trailAhead(f.s, f.L / 2 + 8);
    for (let s = a; s <= b; s += 0.03) {
      const h = surfaceHeight(trailX(s), s);
      if (prev !== null) {
        const u = skillLocal(f, trailX(s), s).u;
        assert.ok(h - prev < 0.03 * 0.6, `${name(f)}: the trail steps up ${((h - prev) * 100).toFixed(1)} cm at s ${s.toFixed(2)}`);
        if (!(f.kind === 'drop' && Math.abs(u - f.L) < 0.1)) assert.ok(h - prev > -0.03 * 0.6, `${name(f)}: the trail steps down ${((prev - h) * 100).toFixed(1)} cm at s ${s.toFixed(2)}`);
      }
      prev = h;
    }
  }
});

test('every one of them is ridden on, over and off at 3, 5 and 7 m/s, on the line and a little off it', () => {
  for (const f of all) {
    for (const speed of [3, 5, 7]) {
      for (const w of [0, -0.4 * f.hw, 0.4 * f.hw]) {
        const r = rideOver(f, speed, { w, w0: w });
        const what = `${name(f)} at ${speed} m/s, ${w.toFixed(2)} m off its line`;
        assert.equal(r.crashed, null, `${what}: ${r.crashed}`);
        assert.ok(r.cleaned, `${what}: fell off at u ${r.fell}`);
        assert.ok(r.onDeck > (f.L * 0.7) / (speed + 1), `${what}: on the timber for only ${r.onDeck.toFixed(2)} s`);
        // no bank on a deck narrower than the distance the bank is measured over (under 0.05, the dead band, it does nothing)
        assert.ok(r.maxCross < 0.05, `${what}: the board was banked ${r.maxCross.toFixed(2)}`);
        if (f.kind === 'drop') {
          assert.ok(r.maxAir > 0.45 && r.maxAir < 1.2, `${what}: ${r.maxAir.toFixed(2)} m of air off the end`);
          assert.ok(r.impact < 5.4, `${what}: landed at ${r.impact.toFixed(1)} m/s`); // (CRASH_IMPACT is 6.2)
        } else {
          // rolled, not flown: a float over the top of a ramp at 7 m/s at the very most
          assert.ok(r.maxAir < (speed >= 7 ? 0.2 : 0.1), `${what}: ${r.maxAir.toFixed(2)} m of air`);
          assert.ok(r.impact < 3, `${what}: came down at ${r.impact.toFixed(1)} m/s`);
        }
        assert.ok(r.minV > speed * 0.6, `${what}: slowed to ${r.minV.toFixed(1)} m/s`);
      }
    }
  }
});

test('flat out is survivable too, and so is jumping on one', () => {
  for (const f of all) {
    const r = rideOver(f, 10.5);
    assert.equal(r.crashed, null, `${name(f)} flat out: ${r.crashed}`);
    assert.ok(r.maxAir < (f.kind === 'drop' ? 1.2 : 0.5), `${name(f)} flat out: ${r.maxAir.toFixed(2)} m of air`);
    // a hop half way along at 5 m/s (a tap let go there: the release is the jump): back down on the timber or on the ground beside it, riding either way
    let pressed = 0;
    const j = rideOver(f, 5, { jump: (sim, loc) => loc.u > f.L * 0.45 - 0.4 && pressed++ < 8 });
    assert.equal(j.crashed, null, `${name(f)} with a hop: ${j.crashed}`);
    assert.ok(j.air > 0.25, `${name(f)}: the hop was ${j.air.toFixed(2)} s`);
  }
});

test('coming on at an angle, or leaving over the side, is a drop to the ground and not a wipe-out', () => {
  for (const f of all) {
    for (const speed of [3, 5, 7]) {
      for (const yaw of [-0.22, 0.22]) {
        // onto the foot of the ramp askew, hands off: up it a little way and off its side
        const r = rideOver(f, speed, { from: -2, yaw, steer: false, seconds: 6 });
        assert.equal(r.crashed, null, `${name(f)} at ${speed} m/s, ${yaw} rad askew: ${r.crashed}`);
        assert.ok(r.impact < 4.6, `${name(f)} at ${speed} m/s askew: landed at ${r.impact.toFixed(1)} m/s`);
      }
      // from the middle of the top, turned off the side
      const sim = boardAt(f, f.L / 2, 0, speed, 0.5);
      let impact = 0;
      sim.onLand = (i) => (impact = Math.max(impact, i));
      for (let t = 0; t < 2.5; t += DT) sim.step(DT, { thr: 0, steer: 0 });
      assert.equal(sim.crashed, false, `${name(f)}: off the side at ${speed} m/s: ${sim.crashCause}`);
      assert.equal(sim.deck, null);
      assert.ok(impact < 5, `${name(f)}: off the side at ${speed} m/s landed at ${impact.toFixed(1)} m/s`);
      assert.ok(Math.abs(sim.y - groundHeight(sim.x, sim.z)) < 0.05);
    }
  }
});

test('nothing about one throws a board: across it, onto the foot of a ramp from the side, at any angle and speed', () => {
  // A few centimetres of edge taken for a slope is a launch (the lesson of the bridge decks), and a
  // ramp's side is every height from nothing up. So: boards sent at each feature from all round it.
  const rng = makeRng(4711);
  let crossed = 0;
  for (const f of all) {
    for (let n = 0; n < 70; n++) {
      // from a point within 3 m of its footprint, aimed at a point on its centre line
      const u0 = -3 + rng() * (f.L + 6);
      const w0 = (rng() < 0.5 ? -1 : 1) * (f.hw + 0.3 + rng() * 2.5);
      const ut = -1 + rng() * (f.L + 2);
      const speed = 2.5 + rng() * 8;
      const from = skillPoint(f, u0, w0).slice();
      const to = skillPoint(f, ut, 0);
      const sim = boardAt(f, u0, w0, speed);
      sim.yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
      let up = 0;
      let high = 0;
      let on = false;
      for (let t = 0; t < 1.6 && !sim.crashed; t += DT) {
        sim.step(DT, { thr: 0, steer: 0 });
        on = on || !!sim.deck;
        // (only about the feature: a board sent on across the trail at 23 mph meets the hillside beyond it. One
        // that did at the seesaw at s 27159, 4.6 m past the line, rose at 5.2 m/s off the land's own bank: the
        // same ground and the same 5.2 before the slow areas came, whose new features only changed which boards were drawn)
        if (Math.abs(skillLocal(f, sim.x, sim.z, {}).w) < f.hw + 3.2) up = Math.max(up, sim.vy);
        high = Math.max(high, sim.y - surfaceHeight(sim.x, sim.z));
      }
      if (on) crossed++;
      const what = `${name(f)} from (u ${u0.toFixed(1)}, w ${w0.toFixed(1)}) toward u ${ut.toFixed(1)} at ${speed.toFixed(1)} m/s`;
      // (the steepest ramp at top speed lifts a wheel at 2.5 m/s and a bank of the ground beside one at 4; a launch is tens)
      assert.ok(up < 5, `${what}: thrown upward at ${up.toFixed(1)} m/s`);
      assert.ok(high < f.top + 0.5, `${what}: ${high.toFixed(2)} m over the surface`);
      // (rode into its side: a bail, 'skillside', since the owner's "Hitting the skill obstacles from the side should result in
      // a bail."; 'rock' was every one of these before; a drop's end from below is still a wall, 'rock')
      if (sim.crashed) assert.ok(sim.crashCause === 'skillside' || (sim.crashCause === 'rock' && f.kind === 'drop' && skillLocal(f, sim.x, sim.z, {}).u > f.L - 0.5), `${what}: ${sim.crashCause}`);
    }
  }
  assert.ok(crossed > all.length * 8, `only ${crossed} of the boards got onto anything`);
});

test('its side is a wall: slowly it turns a board back, at speed it is what riding into a beam is', () => {
  let walls = 0;
  for (const f of all) {
    // square at the middle of its side, from 3 m out on the side away from the trail
    for (const [speed, wipe] of [[2.4, false], [6, true]]) {
      const sim = boardAt(f, f.L / 2, f.side * 3, speed, -f.side * Math.PI / 2);
      let on = false;
      for (let t = 0; t < 3; t += DT) {
        sim.step(DT, { thr: 0, steer: 0 });
        on = on || !!sim.deck;
        assert.ok(sim.y - groundHeight(sim.x, sim.z) < 1.2, `${name(f)}: thrown up by its side`);
      }
      // (where the ground stands high beside it the side is under STEP_MAX, a kerb: the wheel just climbs it)
      const [mx, mz] = skillPoint(f, f.L / 2, 0);
      const [ox, oz] = skillPoint(f, f.L / 2, f.side * (f.hw + 0.05));
      if (surfaceHeight(mx, mz) - groundHeight(ox, oz) < 0.34) continue;
      walls++;
      assert.equal(sim.crashed, wipe, `${name(f)} side on at ${speed} m/s`);
      if (wipe) assert.equal(sim.crashCause, 'skillside'); // ('rock' until the owner: "Hitting the skill obstacles from the side should result in a bail.")
      assert.equal(on, false, `${name(f)}: climbed its side`);
    }
  }
  assert.ok(walls > all.length, `only ${walls} sides tall enough to be a wall`);
  // ...but brushing it while running alongside is not riding into it: the board slides along and is turned away
  for (const f of [...byKind('skinny'), ...byKind('log'), ...byKind('wave')]) {
    for (const speed of [4, 7, 10]) {
      const side = f.side;
      // from where its side first stands taller than a kerb, closing on it at 5 degrees
      const tall = (u) => {
        const [ex, ez] = skillPoint(f, u, side * (f.hw + 0.05));
        return skillLineY(f, u) - groundHeight(ex, ez) >= 0.34;
      };
      let u0 = 0;
      while (u0 < f.L / 2 && !tall(u0)) u0 += 0.1;
      const sim = boardAt(f, u0, side * (f.hw + 0.15), speed, -side * 0.09);
      const loc = {};
      let touched = false;
      for (let t = 0; t < 1.2; t += DT) {
        const yaw = sim.yaw;
        sim.step(DT, { thr: 0, steer: 0 });
        touched = touched || Math.abs(wrapAngle(sim.yaw - yaw)) > 1e-4;
        skillLocal(f, sim.x, sim.z, loc);
        // (only where its side is tall: a wave's troughs and a ramp's lower half are a kerb, climbed)
        if (!tall(loc.u)) break;
        assert.equal(sim.deck, null);
        assert.ok(Math.abs(loc.w) >= f.hw - 1e-6, `${name(f)}: went through its side`);
      }
      const [mx, mz] = skillPoint(f, f.L / 2, 0);
      const [ox, oz] = skillPoint(f, f.L / 2, side * (f.hw + 0.05));
      if (surfaceHeight(mx, mz) - groundHeight(ox, oz) < 0.34) continue;
      assert.equal(sim.crashed, false, `${name(f)}: brushing its side at ${speed} m/s was a wipe-out (${sim.crashCause})`);
      assert.ok(touched, `${name(f)}: never touched it`);
      assert.ok(Math.abs(sim.v) > speed - 1.9 - 0.015 * speed * speed, `${name(f)}: brushing its side took the speed from ${speed} to ${sim.v.toFixed(1)}`); // (1.2 s of coasting on rough ground takes 1.4 m/s, and the air 1.4 more at 10)
    }
  }
  // the end of a drop is a wall the same way: it is ridden one way
  for (const f of byKind('drop')) {
    assert.equal(f.oneWay, true);
    const r = rideOver(f, 2.4, { back: true, seconds: 8 });
    assert.equal(r.crashed, null);
    assert.ok(r.minU > f.L - 0.05 && r.onDeck === 0, `${name(f)}: got up its end from below (u ${r.minU.toFixed(2)})`);
  }
});

test('the seesaw: one end down, it tips as the wheel crosses the pivot, and the plank is always under the wheel', () => {
  assert.ok(byKind('seesaw').length >= 4); // (5 until the flow section at 522 took the first)
  for (const f of byKind('seesaw')) {
    const mid = f.L / 2;
    // the law: near end down before the pivot, level on it, far end down beyond; turning over within SEESAW_TURN
    assert.equal(seesawSlope(f, 0), SEESAW_T);
    assert.equal(seesawSlope(f, mid - SEESAW_TURN), SEESAW_T);
    assert.ok(Math.abs(seesawSlope(f, mid)) < 1e-12);
    assert.equal(seesawSlope(f, mid + SEESAW_TURN), -SEESAW_T);
    assert.equal(seesawSlope(f, f.L), -SEESAW_T);
    for (let u = 0.05; u <= f.L; u += 0.05) assert.ok(seesawSlope(f, u) <= seesawSlope(f, u - 0.05) + 1e-12, 'it only ever tips one way as the wheel goes along');
    // the plank is a straight board through the pivot at that slope: the wheel is on it wherever it is
    const pivot = skillProfile(f, mid);
    assert.ok(Math.abs(pivot - f.top) < 0.005);
    for (let u = 0; u <= f.L; u += 0.1) assert.ok(Math.abs(skillProfile(f, u) - (pivot + seesawSlope(f, u) * (u - mid))) < 0.004, `the wheel is off the plank at u ${u.toFixed(1)}`);
    // the low end is on the ground, the other end twice the pivot's height up
    assert.ok(Math.abs(pivot + seesawSlope(f, 0) * (0 - mid)) < 0.01);
    assert.ok(Math.abs(pivot + seesawSlope(f, 0) * (f.L - mid) - 2 * f.top) < 0.01);
    // over the pivot the wheel never rises above it nor dips far (it would be a bump, or a hole)
    for (let u = mid - SEESAW_TURN; u <= mid + SEESAW_TURN; u += 0.05) assert.ok(skillProfile(f, u) <= pivot + 1e-6 && skillProfile(f, u) > pivot - SEESAW_T * SEESAW_TURN - 1e-6);
    // ridden the other way it is the same seesaw; riding switch likewise
    for (const speed of [3, 6]) {
      const back = rideOver(f, speed, { back: true });
      assert.ok(back.cleaned && !back.crashed, `${name(f)} from its far end at ${speed} m/s: ${back.crashed || 'fell at ' + back.fell}`);
    }
    // stopping on the pivot holds it level: the board stands there
    const sim = boardAt(f, mid - 2, 0, 3);
    const loc = {};
    for (let t = 0; t < 8; t += DT) {
      skillLocal(f, sim.x, sim.z, loc);
      const a = skillPoint(f, loc.u + 3, 0);
      sim.step(DT, { thr: Math.max(-1, Math.min(0.6, (Math.min(3, (mid - loc.u) * 1.6) - sim.v) * 0.9)), steer: steerToward(wrapAngle(Math.atan2(a[0] - sim.x, a[1] - sim.z) - sim.yaw)) });
    }
    skillLocal(f, sim.x, sim.z, loc);
    assert.equal(sim.crashed, false);
    assert.ok(sim.deck === f && Math.abs(loc.u - mid) < 0.5 && Math.abs(sim.v) < 0.3, `${name(f)}: stopped at u ${loc.u.toFixed(2)} going ${sim.v.toFixed(2)}`);
    assert.ok(Math.abs(seesawSlope(f, loc.u)) < SEESAW_T * 0.8);
  }
});

test('the wooden wave is pumped like dirt rollers; a skinny and a log are not', () => {
  for (const f of byKind('wave')) {
    const run = (pumping) => {
      const sim = boardAt(f, -3, 0, 6);
      sim.pumping = pumping;
      const loc = {};
      let pumped = 0;
      for (let t = 0; t < 6; t += DT) {
        skillLocal(f, sim.x, sim.z, loc);
        const a = skillPoint(f, loc.u + 4, 0);
        sim.step(DT, { thr: 0, steer: steerToward(wrapAngle(Math.atan2(a[0] - sim.x, a[1] - sim.z) - sim.yaw)) });
        if (sim.pump > 0) pumped += DT;
        if (loc.u > f.L) break;
      }
      return { v: sim.v, pumped, crashed: sim.crashed };
    };
    const a = run(true);
    const b = run(false);
    assert.equal(a.crashed, false);
    assert.ok(a.pumped > 0.3 && b.pumped === 0);
    assert.ok(a.v > b.v + 0.5, `${name(f)}: a neutral rider leaves at ${a.v.toFixed(1)} m/s pumping and ${b.v.toFixed(1)} without`);
  }
  for (const f of [...byKind('skinny'), ...byKind('log')].slice(0, 6)) {
    const sim = boardAt(f, -3, 0, 6);
    const loc = {};
    for (let t = 0; t < 5; t += DT) {
      skillLocal(f, sim.x, sim.z, loc);
      const a = skillPoint(f, loc.u + 4, 0);
      sim.step(DT, { thr: 0.1, steer: steerToward(wrapAngle(Math.atan2(a[0] - sim.x, a[1] - sim.z) - sim.yaw)) });
      if (sim.deck) assert.equal(sim.pump, 0, `${name(f)}: pumping a ramp`);
    }
  }
});

test('whoever follows the trail rides over it: the autopilot at 3 to 9 m/s, and flat out it never wipes out', () => {
  const loc = {};
  for (const f of all) {
    for (const v of [3, 5, 7, 9, 0]) {
      const sim = new BoardSim([], trailAhead(f.s, -45));
      sim.wobbleFalls = false; // (a glancing rock on the way in is not what this tests: physics.js "Consequence", tests/jump.test.mjs)
      let onT = 0;
      let wasOn = false;
      let fell = null;
      for (let t = 0; t < 30 && !sim.crashed; t += DT) {
        sim.step(DT, { thr: autopilotThrottle(sim, v ? cruise(v)(sim) : 1), steer: autopilotSteer(sim) });
        skillLocal(f, sim.x, sim.z, loc);
        if (sim.deck === f) {
          onT += DT;
          wasOn = true;
        } else if (wasOn && fell === null && loc.u > 0 && loc.u < f.L - 0.1 && sim.grounded) fell = loc.u;
        assert.ok(sim.y - groundHeight(sim.x, sim.z) < 2, `${name(f)}: the autopilot thrown up at ${v} m/s`);
        if (loc.u > f.L + 8) break;
      }
      const what = `${name(f)}, the autopilot at ${v || 'full throttle'}${v ? ' m/s' : ''}`;
      assert.equal(sim.crashed, false, `${what}: ${sim.crashCause}`);
      assert.ok(loc.u > f.L + 7, `${what}: stopped at u ${loc.u.toFixed(1)}`);
      // (flat out it may come off a narrow one: a drop to the tread, not a wipe-out)
      if (v) {
        assert.equal(fell, null, `${what}: came off it at u ${fell}`);
        assert.ok(onT > (f.L * 0.8) / (v + 1.5), `${what}: on the timber for only ${onT.toFixed(2)} s`);
      }
    }
  }
});

test('the friends ride round it on their own side of the tread, and so does anybody riding past beside it', () => {
  const loc = {};
  for (const f of all) {
    const player = new BoardSim([], trailAhead(f.s, -70));
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.mates = buddies.filter((o) => o !== b);
      b.nextFall = Infinity;
    }
    let rode = 0;
    for (let t = 0; t < 24; t += DT) {
      player.step(DT, { thr: autopilotThrottle(player, cruise(8)(player)), steer: autopilotSteer(player) });
      for (const b of buddies) b.step(DT, player);
      if (player.deck === f) rode++;
      assert.equal(player.crashed, false, `${name(f)}: ${player.crashCause}`);
      for (const b of buddies) {
        assert.equal(b.sim.crashed, false, `${name(f)}: a friend ${b.sim.crashCause}`);
        assert.equal(b.sim.deck, null, `${name(f)}: a friend rode onto it`);
        skillLocal(f, b.sim.x, b.sim.z, loc);
        if (loc.u > 0 && loc.u < f.L) assert.ok(Math.abs(loc.w) > f.hw + 0.12 && Math.abs(loc.w) < 2, `${name(f)}: a friend ${loc.w.toFixed(2)} m off its line`);
      }
    }
    assert.ok(rode > 0, `${name(f)}: the player never got on it`);
    assert.ok(player.z > f.s + 20, `${name(f)}: the ride past it stopped at ${player.z.toFixed(0)}`);
    // a friend put back on the trail (after a fall, or a long way behind) on top of it rolls off its side, upright
    for (const u of [0.5, f.L / 2, f.L - 0.5]) {
      const b = new Buddy(u > f.L / 2 ? 1 : 0);
      const p = new BoardSim([], trailAhead(f.s, -f.L / 2 - 6));
      b.place(p);
      const [x, z] = skillPoint(f, u, 0);
      b.sim.reset(z);
      b.sim.x = x;
      b.sim.y = b.sim.fy = b.sim.groundY = surfaceHeight(x, z);
      b.nextFall = Infinity;
      for (let t = 0; t < 4; t += DT) {
        p.step(DT, { thr: cruise(3)(p), steer: autopilotSteer(p) });
        b.step(DT, p);
        assert.equal(b.sim.crashed, false, `${name(f)}: a friend set down on it at u ${u} (${b.sim.crashCause})`);
      }
    }
  }
  // hands off, running past alongside its edge (the line of somebody riding round it): never thrown, never banked off
  for (const f of all) {
    for (const w of [f.hw + 0.06, f.hw + 0.3, 0.9, 1.2]) {
      for (const sgn of [-1, 1]) {
        for (const speed of [4, 7, 10]) {
          const sim = boardAt(f, -6, sgn * w, speed);
          let maxCross = 0;
          for (let t = 0; t < (f.L + 10) / speed; t += DT) {
            sim.step(DT, { thr: 0.1, steer: 0 });
            // (drifting onto it up the side of a ramp, where that is low, is a kerb: the deck is under the board then)
            // (the first steps are the board settling onto where it was put)
            assert.ok(sim.y - surfaceHeight(sim.x, sim.z) < f.top + 0.2 && (t < 0.25 || sim.vy < 5), `${name(f)}: thrown up running past at ${(sgn * w).toFixed(2)} (${sim.vy.toFixed(1)} m/s up)`);
            if (sim.grounded && !sim.deck) maxCross = Math.max(maxCross, Math.abs(sim.cross));
          }
          assert.equal(sim.crashed, false, `${name(f)}: running past it ${(sgn * w).toFixed(2)} m off its line at ${speed} m/s: ${sim.crashCause}`);
          assert.ok(maxCross < 0.3, `${name(f)}: banked ${maxCross.toFixed(2)} running past it`);
        }
      }
    }
  }
});

test('a wipe-out at a feature: the friends come back along the trail and stand by, off the timber', () => {
  // Where players will fall. The fallen rider lies beyond the feature from the trail (the worst
  // place: the timber is between them and anybody on the tread).
  for (const f of all) {
    const player = new BoardSim([], trailAhead(f.s, -40));
    const buddies = [new Buddy(0), new Buddy(1)];
    for (const b of buddies) {
      b.place(player);
      b.mates = buddies.filter((o) => o !== b);
      b.nextFall = Infinity;
    }
    const step = (seconds, body) => {
      for (let t = 0; t < seconds; t += DT) {
        if (!player.crashed) player.step(DT, { thr: autopilotThrottle(player, cruise(6)(player)), steer: autopilotSteer(player) });
        else player.step(DT, { thr: 0, steer: 0 });
        for (const b of buddies) b.step(DT, player, body);
      }
    };
    step(3); // the friends are out in front by now, past the feature or beside it
    const [bx, bz] = skillPoint(f, f.L / 2, f.side * (f.hw + 1.2)); // (beside it, on the shoulder of the tread)
    player.x = bx;
    player.z = bz;
    player.y = player.fy = player.groundY = surfaceHeight(bx, bz);
    player.crash('rock');
    const body = { x: bx, z: bz };
    const nt = {};
    for (let t = 0; t < 12; t += 0.25) {
      step(0.25, body);
      for (const b of buddies) {
        assert.equal(b.sim.crashed, false, `${name(f)}: a friend coming back wiped out (${b.sim.crashCause})`);
        assert.equal(b.sim.deck, null, `${name(f)}: a friend coming back rode onto it`);
        assert.ok(Math.abs(nearestTrail(b.sim.x, b.sim.z, nt).d) < 3, `${name(f)}: a friend coming back is ${Math.abs(nt.d).toFixed(1)} m off the centre line`);
      }
    }
    for (const b of buddies) {
      assert.equal(b.state, 'return');
      assert.ok(Math.abs(b.sim.v) < 0.5, `${name(f)}: a friend is still going ${b.sim.v.toFixed(1)} m/s 12 s after the fall`);
      assert.ok(Math.hypot(b.sim.x - bx, b.sim.z - bz) < 14, `${name(f)}: a friend stands ${Math.hypot(b.sim.x - bx, b.sim.z - bz).toFixed(0)} m from the fallen rider`);
    }
  }
});

test('its sign stands before it beside the tread, plants and animals keep off it, and the planks sound', () => {
  const signs = skillSigns(0, FAR);
  assert.equal(signs.length, all.length, 'a feature without a sign');
  const hit = { nx: 0, nz: 0, depth: 0 };
  const nt = {};
  for (const f of all) {
    const g = f.sign;
    assert.equal(g.kind, 'skills');
    // (on its own side, unless that side is a berm jump's line there: then across the tread, bermjumps.js)
    if (g.side !== f.side) {
      const [ox, oz] = jumpPoint(g.s, f.side * 1.8);
      const o = nearestTrail(ox, oz, {});
      assert.ok(jumpDirtDistance(o.s, o.d) < 1, `${name(f)}: its sign is across the tread for no reason`);
    }
    nearestTrail(g.x, g.z, nt);
    assert.ok(Math.abs(nt.d * g.side - 1.8) < 0.1, `${name(f)}: its sign is ${nt.d.toFixed(2)} m off the centre line`);
    const lead = trailLength(g.s, f.s) - f.L / 2;
    assert.ok(lead > SKILL_SIGN_LEAD - 7 && lead < SKILL_SIGN_LEAD + 7, `${name(f)}: its sign is ${lead.toFixed(1)} m before it`);
    assert.ok(signDistance(g.x, g.z) > 5, `${name(f)}: its sign crowds another`);
    assert.ok(waterAt(g.x, g.z) > 3 && cabinDistance(g.x, g.z) > 9);
    // the post is hittable, and nothing else of the feature is a collider
    assert.ok(skillCollide(g.x + 0.1, g.z, 0.2, hit) && hit.depth > 0);
    assert.equal(skillCollide(g.x + 1, g.z, 0.2, hit), null);
    assert.ok(skillDistance(g.x + 0.5, g.z) < 0.51);
    // the timber and the lanes on and off it are clear ground; 12 m to the side is not its business
    for (const [u, w] of [[f.L / 2, 0], [-5, 0], [f.L + 6, 0.8], [2, f.plank + 1]]) assert.equal(skillDistance(...skillPoint(f, u, w)), 0);
    assert.ok(skillDistance(...skillPoint(f, f.L / 2, f.side * 12)) > 9);
    assert.equal(skillTimber(...skillPoint(f, 1, 0)), 0);
    assert.ok(Math.abs(skillTimber(...skillPoint(f, -3, 0)) - 3) < 1e-6);
    // on the timber: skillDeckAt, and the plank thump (a log is not planks)
    const mid = skillPoint(f, f.L / 2, 0);
    assert.equal(skillDeckAt(mid[0], mid[1]), f);
    assert.equal(onDeck(mid[0], mid[1]), f.kind !== 'log');
    const off = skillPoint(f, f.L / 2, f.hw + 0.3);
    assert.equal(skillDeckAt(off[0], off[1]), null);
    assert.equal(onDeck(off[0], off[1]), false);
    assert.ok(Math.abs(skillLineY(f, f.L / 2) - surfaceHeight(mid[0], mid[1])) < 1e-9);
  }
});

// A split's balance beams (skillplan.js splitBeams; the owner: "have one side have a skills obsticle like
// this. again, i can go as fast as I can control, don't force me to go slow through those"). The same
// records and physics as the features; tests/slowareas.test.mjs holds where they stand and that the surface
// never steps. Here: how they ride, at speed, on and off the line, with no speed rule of any kind.
const beams = trailBeams(0, FAR);
/** Ride beam f from 12 m before it along its line moved w across (w2 from u = switchU on), steering 3 m ahead, at v. */
function rideBeam(f, v, w = 0, w2 = w, switchU = Infinity) {
  const [x0, z0] = skillPoint(f, -12, 0);
  const sim = new BoardSim([], nearestTrail(x0, z0, {}).s);
  sim.x = x0;
  sim.z = z0;
  sim.y = sim.fy = sim.groundY = surfaceHeight(x0, z0);
  sim.yaw = sim.moveYaw = f.yaw;
  sim.v = v;
  let on = 0;
  let n = 0;
  let leftAt = null;
  const loc = {};
  for (let t = 0; t < 10; t += DT) {
    skillLocal(f, sim.x, sim.z, loc);
    if (loc.u > f.L + 4) break;
    const [ax, az] = skillPoint(f, loc.u + Math.max(3, v * 0.5), loc.u < switchU ? w : w2);
    sim.step(DT, { thr: cruise(v)(sim), steer: steerToward(wrapAngle(Math.atan2(ax - sim.x, az - sim.z) - sim.yaw)), jump: false });
    if (loc.u > 0.5 && loc.u < f.L - 0.5) {
      n++;
      if (sim.deck === f) on++;
      else leftAt ??= loc.u;
    }
    if (sim.crashed) break;
  }
  return { crashed: sim.crashed ? sim.crashCause : null, on: on / Math.max(1, n), leftAt, past: loc.u > f.L + 4 };
}
test('a split\'s balance beams: held on its line at 8 and 12 m/s (27 mph) the board rides the whole beam; 0.4 m off it rides beside; drifting off it comes down beside it', () => {
  assert.ok(beams.length >= 15, `${beams.length} beams`);
  for (const f of beams) {
    assert.ok(f.beam && (f.kind === 'beam' || f.kind === 'beamShort'));
    assert.ok(f.plank * 2 >= 0.45 && f.plank * 2 <= 0.55 && f.top >= 0.24 && f.top <= 0.4, 'a beam 0.5 m wide, 0.25 to 0.3 m up');
    for (const v of [8, 12]) {
      const r = rideBeam(f, v);
      assert.equal(r.crashed, null, `the ${name(f)} at ${v} m/s: ${r.crashed}`);
      assert.ok(r.on > 0.99 && r.past, `the ${name(f)} at ${v} m/s: on the deck ${(100 * r.on).toFixed(0)}% of it`);
      const off = rideBeam(f, v, 0.4);
      assert.ok(off.on < 0.2 && off.past, `the ${name(f)} at ${v} m/s, 0.4 m off its line: on the deck ${(100 * off.on).toFixed(0)}% of it`);
      assert.equal(off.crashed, null, `the ${name(f)} at ${v} m/s, 0.4 m off its line: ${off.crashed}`); // (the beam's end ramp is brushed, nothing more)
    }
    // steering off it at 8 m/s: the wheel leaves the deck partway and the board comes down on the ground beside it.
    // Not a wipe-out: a 0.3 m drop is no fall in the engine, and no rule was added for the beam (no speed rule, no drag).
    if (f.L > 10) {
      const d = rideBeam(f, 8, 0, 0.6, 2.5);
      assert.ok(d.leftAt !== null && d.leftAt < f.L - 1, `the ${name(f)}: never came off it`);
      assert.equal(d.crashed, null);
    }
  }
});

// --- The longer seesaw, the longer wave -----------------------------------------------------------
// The owner: "See saws need to be a couple feet longer". The plank went from 6 to 6.6 m (SEESAW_L), but
// the picker still sites a seesaw by its old 6 m footprint and profile: the features are picked one slot
// after another, each reading the one before, so a longer footprint re-rolled the kinds of later ones
// (z 44274, 45560, the Sidewinder ride's) and the owner's world must stay as it is. Then the wave: longer,
// its humps further apart. It is sited as the old 12.8 m wave too, and each site is built as the first
// of skillplan.js WAVE_LADDER that the picker's own rules accept there (growWave). So: the picks on both
// courses, out to 46.5 km, are pinned here as they were before either change (a hash of every field of
// every record, a grown one's by its footprint `foot`, rounded to a micrometre); which variant each wave
// got is pinned too; and every seesaw and wave of both courses (the tests above stop at 31.2 km on the
// endless course) never steps at its ends and is ridden by the autopilot at 3 to 9 m/s and flat out.
// Each course in a process of its own.
const GROWN_SCRIPT = `
import { createHash } from 'node:crypto';
const course = process.argv[1];
const L = await import('./src/world/land.js');
if (course !== 'endless') L.setCourse(course);
const S = await import('./src/world/skillplan.js');
const { BoardSim } = await import('./src/rider/physics.js');
const H = await import('./tests/helpers.mjs');
const r6 = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
const canon = (f) => {
  const g = { ...f, ...(f.foot || {}) };
  const sg = f.sign;
  return [f.k, f.i, f.kind, f.s, f.side, g.x0, g.z0, g.L, g.y0, g.grade, g.ux, g.uz, g.yaw, g.xc, g.zc, f.reach, g.dev, f.hw, f.plank, f.top, f.wander, f.pump, f.oneWay, f.u0, sg && [sg.s, sg.x, sg.z, sg.yaw, sg.side]].map((v) => (Array.isArray(v) ? v.map(r6) : r6(v)));
};
const all = S.trailSkills(0, 46500);
const hash = createHash('sha256').update(JSON.stringify(all.map(canon))).digest('hex').slice(0, 16);
const grown = [];
const loc = {};
for (const f of all.filter((g) => g.kind === 'seesaw' || g.kind === 'wave')) {
  const o = { kind: f.kind, s: f.s, L: f.L, foot: f.foot, step: 0, rides: [] };
  if (f.kind === 'seesaw') o.mid = [f.x0 + f.ux * (f.L - f.foot.L) * f.foot.share - f.foot.x0, f.z0 + f.uz * (f.L - f.foot.L) * f.foot.share - f.foot.z0];
  // along the line and on past its ends, the surface rises no more than the line itself does
  for (const w of [-f.hw + 0.01, 0, f.hw - 0.01]) {
    let prev = null;
    for (let u = f.u0 - 1; u <= f.u1 + 1; u += 0.02) {
      const p = S.skillPoint(f, u, w);
      const y = L.surfaceHeight(p[0], p[1]);
      if (prev !== null) o.step = Math.max(o.step, Math.abs(y - prev));
      prev = y;
    }
  }
  for (const v of [3, 5, 7, 9, 0]) {
    const sim = new BoardSim([], L.trailAhead(f.s, -45));
    sim.wobbleFalls = false;
    let onT = 0, wasOn = false, fell = null, up = 0;
    for (let t = 0; t < 30 && !sim.crashed; t += H.DT) {
      sim.step(H.DT, { thr: H.autopilotThrottle(sim, v ? H.cruise(v)(sim) : 1), steer: H.autopilotSteer(sim) });
      S.skillLocal(f, sim.x, sim.z, loc);
      up = Math.max(up, sim.y - L.groundHeight(sim.x, sim.z));
      if (sim.deck === f) { onT += H.DT; wasOn = true; }
      else if (wasOn && fell === null && loc.u > 0 && loc.u < f.L - 0.1 && sim.grounded) fell = loc.u;
      if (loc.u > f.L + 8) break;
    }
    o.rides.push({ v, crashed: sim.crashed && sim.crashCause, fell, onT, u: loc.u, up });
  }
  grown.push(o);
}
process.stdout.write(JSON.stringify({ hash, kinds: all.map((f) => f.kind.slice(0, 2) + Math.round(f.s)).join(' '), grown }));`;
const SKILLS_ROOT = new URL('..', import.meta.url).pathname;
// (taken from the code before the seesaw grew, 2026-12-03; the waves' variants as built)
const PICKS = {
  // (both re-pinned 2026-12-10: hill 13's owner numbers lower every feature past it by 23.017 m (y0 only; every other field as it was))
  // (endless: sk2521 and dr39947 stand where a mushroom field is now: laid out and counted, left out of the world, land.js pickPlaceAt; every other one as it was)
  endless: { hash: 'f4e8c4df06c92f56', kinds: 'se1883 se3337 dr6047 wa8564 sk9007 se9582 se10985 lo12094 wa13064 dr14209 dr15677 lo18926 wa21271 sk21912 lo23433 wa24117 sk25064 dr26701 dr28887 lo30494 sk33084 lo33429 wa34264 dr36630 se37963 sk38955 se39410 lo41382 wa42906 sk43853 wa45560' },
  sidewinder: { hash: '6036433c0a1b9fdb', kinds: 'se1883 sk2521 se3337 dr6047 wa8564 sk9007 se9582 se10985 lo12094 wa13064 dr14209 dr15677 lo18926 wa21271 sk21912 lo23433 wa24117 sk25064 dr26701 dr28887 lo30494 sk33084 lo33429 wa34264 se36629 se37963 sk38955 se39410 dr39947 lo41382 wa42906 sk43853 wa45560' },
};
const WAVES = { 8564: 'wave12', 13064: 'wave12', 21271: 'wave12', 24117: 'wave12', 34264: 'wave12', 42906: 'wave12', 45560: 'wave12' };
const WAVE_L = { wave16: 16.4, wave14: 14.4, wave12: 12.8 };
test('the seesaw is 6.6 m long ("See saws need to be a couple feet longer"), the wave as long as its site allows, and every pick on both courses is as it was', async () => {
  assert.equal(SEESAW_L, 6.6);
  assert.ok(Math.abs(SEESAW_T * SEESAW_L / 2 - 0.45) < 1e-12); // (the ends keep their heights: on the ground, and 0.9 m up)
  const runs = await Promise.all(Object.keys(PICKS).map((c) => promisify(execFile)(process.execPath, ['--input-type=module', '-e', GROWN_SCRIPT, c], { cwd: SKILLS_ROOT, maxBuffer: 1 << 26 })));
  Object.keys(PICKS).forEach((course, i) => {
    const r = JSON.parse(runs[i].stdout);
    assert.equal(r.kinds, PICKS[course].kinds, `${course}: the features moved or changed kind`);
    assert.equal(r.hash, PICKS[course].hash, `${course}: a field of some pick changed`);
    assert.equal(r.grown.length, PICKS[course].kinds.split(' ').filter((k) => k.startsWith('se') || k.startsWith('wa')).length);
    for (const f of r.grown) {
      const what = `${course}: the ${f.kind} at s ${f.s.toFixed(0)}`;
      if (f.kind === 'seesaw') {
        assert.equal(f.L, SEESAW_L, what);
        assert.equal(f.foot.L, 6, what);
        assert.ok(Math.hypot(...f.mid) < 1e-9, `${what}: not on the line it was picked on`);
      } else {
        assert.equal(f.foot.L, 12.8, what);
        assert.equal(f.foot.variant, WAVES[Math.round(f.s)], `${what}: built as ${f.foot.variant}`);
        assert.equal(f.L, WAVE_L[f.foot.variant], what);
      }
      assert.ok(f.step < 0.01, `${what}: the surface steps ${f.step.toFixed(3)} m`);
      for (const d of f.rides) {
        const how = `${what}, the autopilot at ${d.v || 'full throttle'}${d.v ? ' m/s' : ''}`;
        assert.equal(d.crashed, false, `${how}: ${d.crashed}`);
        assert.ok(d.up < 2, `${how}: thrown ${d.up.toFixed(2)} m up`);
        assert.ok(d.u > f.L + 7, `${how}: stopped at u ${d.u.toFixed(1)}`);
        if (d.v) {
          assert.equal(d.fell, null, `${how}: came off at u ${d.fell}`);
          assert.ok(d.onT > (f.L * 0.8) / (d.v + 1.5), `${how}: on it only ${d.onT.toFixed(2)} s`);
        }
      }
    }
  });
});
