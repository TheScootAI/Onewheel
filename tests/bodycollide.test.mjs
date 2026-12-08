// The rider's body against solids (physics.js "Body"; docs/features/body-collision.md). The owner: "i
// think the collision with objects (rocks, boulders, trees, etc) is for the board only and not the rider.
// If either hit things you should fall." The board is a BOARD_R circle at the wheel; the leaning body
// (bodyPoints) is tested at its own height against what stands tall enough to reach it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, bodyPoints, BODY_CRASH, BODY_PARTS, CLIP_V } from '../src/rider/physics.js';
import { cabinCollide, cabinParts, groundHeight, solidClearance, trailCabins, trailGreatLakes, trailObstacles, LANDMARK_CLEAR } from '../src/world/land.js';
import { lakeCollide, lakePlan } from '../src/world/lakeplan.js';
import { boulderTall, trailBoulders, trailSplits } from '../src/world/slowplan.js';
import { deepestOverlap, deepestOverlapAbove } from '../src/util.js';
import { DT, hitObstacle, rideAt } from './helpers.mjs';

const BOARD_R = 0.2; // (physics.js; the body's parts are never wider)
const S0 = 300;
const RUNUP = 2.5; // s straight before the turn

/** A circle of radius r at (x, z) standing to world height `top` (Infinity: a trunk), as a collider. */
function post(x, z, r, top, kind = 'tree') {
  const solids = new Float32Array([x, z, r]);
  const tops = new Float32Array([top]);
  return {
    kind,
    collide: (px, pz, rad, out) => deepestOverlap(solids, px, pz, rad, out, null),
    collideAbove: top === Infinity ? undefined : (px, pz, rad, y, out) => deepestOverlapAbove(solids, tops, px, pz, rad, y, out, null),
  };
}

/** A run-up along the trail to `speed`, then full steer round in a circle: the same every time. `cols` the colliders; returns the sim and a trace. */
function circle(cols, { speed = 6, steer = 1, seconds = 4.5, sw = 1, body = true } = {}) {
  const sim = new BoardSim(cols, S0);
  sim.obstacles = false;
  sim.wobbleFalls = false;
  sim.bodyCollide = body;
  if (sw < 0) sim.yaw += Math.PI;
  const trace = [];
  const pts = bodyPoints(sim);
  for (let t = 0; t < seconds && !sim.crashed; t += DT) {
    const thr = sw * Math.max(-1, Math.min(0.85, (speed - sw * sim.v) * 0.7));
    sim.step(DT, { thr, steer: t < RUNUP ? 0 : steer, jump: false });
    bodyPoints(sim, pts);
    const lx = Math.cos(sim.yaw);
    const lz = -Math.sin(sim.yaw);
    trace.push({ t, x: sim.x, z: sim.z, y: sim.y, yaw: sim.yaw, lean: sim.lean, v: sim.v, parts: pts.map((p) => ({ name: p.name, x: sim.x + lx * p.off, z: sim.z + lz * p.off, y: sim.y + p.h, off: p.off })) });
  }
  return { sim, trace };
}

/** The moment of the dry run with the most lean, and the place of body part `name` then. */
function leanest(trace, name) {
  let best = trace[0];
  for (const f of trace) if (f.t > RUNUP + 0.2 && Math.abs(f.lean) > Math.abs(best.lean)) best = f;
  const p = best.parts.find((q) => q.name === name);
  return { f: best, p };
}

/** How close the board's centre came to (x, z) up to time t. */
function boardMiss(trace, x, z, until) {
  let m = Infinity;
  for (const f of trace) if (f.t <= until) m = Math.min(m, Math.hypot(f.x - x, f.z - z));
  return m;
}

test('upright, the body is inside the board footprint: every part within BOARD_R', () => {
  const pts = bodyPoints({ lean: 0, wobbleRoll: 0, v: 8, landing: 0, grounded: true, thr: 0.4, tuck: 0, preload: 0, absorb: 0 });
  assert.equal(pts.length, BODY_PARTS.length);
  for (const p of pts) {
    assert.ok(Math.abs(p.off) + p.r <= BOARD_R + 1e-9, `${p.name} reaches ${Math.abs(p.off) + p.r}`);
    assert.ok(p.r <= BOARD_R);
  }
  // a hard lean puts the head out the lean's side, 0.5 m and more; a full preload brings it down
  const lean = bodyPoints({ lean: 0.55, v: 8, landing: 0, grounded: true, thr: 0, tuck: 0, preload: 0, absorb: 0 });
  const head = lean.find((p) => p.name === 'head');
  assert.ok(head.off > 0.5 && head.h > 1.2, JSON.stringify(head));
  const low = bodyPoints({ lean: 0.55, v: 8, landing: 0, grounded: true, thr: 0, tuck: 0, preload: 1, absorb: 0 });
  assert.ok(low.find((p) => p.name === 'head').h < head.h - 0.08);
  const neg = bodyPoints({ lean: -0.55, v: 8, landing: 0, grounded: true, thr: 0, tuck: 0, preload: 0, absorb: 0 });
  assert.ok(Math.abs(neg.find((p) => p.name === 'head').off + head.off) < 1e-9, 'mirror image');
});

test('carving, the body hangs out on the inside of the turn (ridden, forward and switch, both ways)', () => {
  for (const sw of [1, -1]) {
    for (const steer of [1, -1]) {
      const { trace } = circle([], { sw, steer });
      const { f, p } = leanest(trace, 'head');
      assert.ok(Math.abs(p.off) > 0.4, `head only ${p.off} out (lean ${f.lean})`);
      // the way of travel, and its right-hand side (board +X is the left of the nose)
      const dx = sw * Math.sin(f.yaw);
      const dz = sw * Math.cos(f.yaw);
      const side = (p.x - f.x) * -dz + (p.z - f.z) * dx; // > 0: right of the way of travel
      assert.ok(Math.sign(side) === Math.sign(steer), `sw ${sw} steer ${steer}: body on the ${side > 0 ? 'right' : 'left'}`);
    }
  }
});

test('the leaning body into a trunk the board clears is a fall (the tree as cause, bodyHit)', () => {
  const dry = circle([]);
  const { f, p } = leanest(dry.trace, 'head');
  const miss = boardMiss(dry.trace, p.x, p.z, f.t + 0.3);
  assert.ok(miss > BOARD_R + 0.1 + 0.05, `the board itself would hit it (${miss.toFixed(2)})`);
  const run = circle([post(p.x, p.z, 0.1, Infinity, 'tree')]);
  assert.ok(run.sim.crashed, 'no fall');
  assert.equal(run.sim.crashCause, 'tree');
  assert.equal(run.sim.bodyHit, true);
  assert.equal(run.sim.bodyHits, 1);
  // the same with the body pass off: the board never touches it, nothing happens
  const off = circle([post(p.x, p.z, 0.1, Infinity, 'tree')], { body: false });
  assert.equal(off.sim.crashed, false);
});

test('a tall boulder beside the line the board clears throws the leaning rider; a low log under the body does not', () => {
  const dry = circle([]);
  const { f, p } = leanest(dry.trace, 'pelvis');
  assert.ok(boardMiss(dry.trace, p.x, p.z, f.t + 0.3) > BOARD_R + 0.1 + 0.05);
  // a boulder's crown as slowplan.js has it (a tall garden boulder of radius 0.7, 1.26 m, is over the hips)
  const tall = boulderTall({ r: 0.7, seed: 0.27, role: 'garden' });
  assert.ok(tall > p.y - f.y + 0.1, `crown ${tall} under the hips ${p.y - f.y}`);
  const rock = circle([post(p.x, p.z, 0.1, f.y + tall, 'rock')]);
  assert.ok(rock.sim.crashed && rock.sim.crashCause === 'rock' && rock.sim.bodyHit);
  // a log lying there, 0.3 m high: the knees and everything above pass over it
  const log = circle([post(p.x, p.z, 0.1, f.y + 0.3, 'rock')]);
  assert.equal(log.sim.crashed, false);
  assert.equal(log.sim.bodyBumps, 0);
  // the dry run's path exactly (the log changed nothing)
  assert.equal(log.trace.at(-1).x, dry.trace.at(-1).x);
  assert.equal(log.trace.at(-1).z, dry.trace.at(-1).z);
});

// (the owner, 2026-12-08: "I also hit a rock and just bounced off.  Not all rocks, there is some condition that causes it".) The
// leaning body clipping a rock at speed: more than CLIP_VN across from CLIP_V is a fall; a graze keeps its speed (GRAZE_KEEP). Before,
// both sent the board backwards (a graze took 40% of the speed a step, then the slow hit bounced).
test('the leaning body clipping a rock at speed: a fall from CLIP_V; a graze rides on; never thrown backwards', () => {
  const hips = (speed) => {
    const dry = circle([], { speed });
    const { f, p } = leanest(dry.trace, 'pelvis');
    const sd = Math.sign(p.off);
    return { f, p, out: (d) => [p.x + Math.cos(f.yaw) * sd * d, p.z - Math.sin(f.yaw) * sd * d] };
  };
  const ride = (speed, d) => {
    const { p, out } = hips(speed);
    const [x, z] = out(d);
    const run = circle([post(x, z, 0.1, p.y + 0.5, 'rock')], { speed });
    return run.sim;
  };
  assert.ok(5 > CLIP_V && 4.5 > CLIP_V);
  const clip = ride(5, 0.35);
  assert.ok(clip.crashed && clip.crashCause === 'rock' && clip.bodyHit, `5 m/s, 0.35 m out: ${clip.crashCause}`);
  const graze = ride(6, 0.35);
  assert.equal(graze.crashed, false, '6 m/s, 0.35 m out: a graze');
  assert.ok(graze.bodyBumps > 0 && graze.v > 3, `touched, and rode on at ${graze.v.toFixed(2)} m/s`);
});

test('a slow touch of the body is a bump, not a fall', () => {
  // turning tight at a walking pace the body leans out just as far, but meets the trunk slower than BODY_CRASH
  const dry = circle([], { speed: 1.8 });
  const { f, p } = leanest(dry.trace, 'head');
  assert.ok(Math.abs(f.v) < BODY_CRASH && Math.abs(p.off) > 0.4, `v ${f.v}, head ${p.off}`);
  assert.ok(boardMiss(dry.trace, p.x, p.z, f.t + 0.3) > BOARD_R + 0.1 + 0.05);
  const run = circle([post(p.x, p.z, 0.1, Infinity, 'tree')], { speed: 1.8 });
  assert.equal(run.sim.crashed, false, 'a slow touch threw the rider');
  assert.ok(run.sim.bodyBumps > 0, 'never touched');
});

test('rocks and roots on the tread are the board\'s alone: the same ride with or without the body pass', () => {
  const ob = trailObstacles(0, 400).find((o) => o.type === 'rock');
  for (const speed of [4, 9]) {
    const a = hitObstacle(ob, speed, null);
    const was = BoardSim.prototype.step;
    // (the body pass off for every sim the helper makes)
    BoardSim.prototype.step = function (dt, input) {
      this.bodyCollide = false;
      return was.call(this, dt, input);
    };
    let b;
    try {
      b = hitObstacle(ob, speed, null);
    } finally {
      BoardSim.prototype.step = was;
    }
    assert.equal(a.sim.x, b.sim.x);
    assert.equal(a.sim.z, b.sim.z);
    assert.equal(a.sim.v, b.sim.v);
    assert.equal(a.sim.crashed, b.sim.crashed);
    assert.equal(a.sim.bodyHits + a.sim.bodyBumps, 0);
  }
});

test('deterministic: the same fall twice', () => {
  const dry = circle([]);
  const { p } = leanest(dry.trace, 'head');
  const one = circle([post(p.x, p.z, 0.1, Infinity)]);
  const two = circle([post(p.x, p.z, 0.1, Infinity)]);
  assert.deepEqual(one.trace.at(-1), two.trace.at(-1));
  assert.equal(one.sim.crashed, true);
});

test('the boulders a body meets are where they always were (slowplan.js: only a height was added)', async () => {
  const { createHash } = await import('node:crypto');
  const h = createHash('sha256');
  let n = 0;
  for (const z of [...trailBoulders(0, 31200), ...trailSplits(0, 31200)]) {
    for (const b of z.rocks) {
      h.update(`${b.x},${b.z},${b.r},${b.seed},${b.role}\n`);
      n++;
    }
  }
  assert.equal(n, 1031);
  assert.equal(h.digest('hex'), 'fc4e97cd5cb94a096980927b52d95eb7ecc46d34a43b1005d08c4324983deb40');
});

/** A sim stood beside boulder q, leaning toward it, the board `gap` m clear of it; its body pass's answer. */
function besideBoulder(q, { gap = 0.05, yOver = 0 } = {}) {
  const sim = new BoardSim([], q.z);
  sim.yaw = 0; // (board +X is then +x)
  sim.lean = 0.55;
  sim.v = 6;
  sim.x = q.x - (q.r + BOARD_R + gap);
  sim.z = q.z;
  sim.y = groundHeight(q.x, q.z) + yOver;
  sim.grounded = yOver === 0;
  return sim._bodyHit(sim.x, sim.z);
}

test('real boulders (slowplan.js): a tall one meets the leaning body, a low island rock and a boulder flown over do not', () => {
  const rocks = [...trailBoulders(0, 31200), ...trailSplits(0, 31200)].flatMap((z) => z.rocks);
  const tall = rocks.find((q) => q.role === 'flank' && boulderTall(q) > 1.3); // (a garden's own boulders on the line stand 0.4 to 1 m: under a leaning chest)
  const low = rocks.find((q) => q.role === 'island' && boulderTall(q) < 0.4);
  assert.ok(tall && low);
  const hit = besideBoulder(tall);
  assert.ok(hit, 'the body went through it');
  assert.equal(hit.kind, 'rock');
  assert.equal(besideBoulder(low), null, 'a knee-high rock reached the body');
  // in the air above its crown: nothing
  assert.equal(besideBoulder(tall, { yOver: boulderTall(tall) + 0.1 }), null);
  // and with the board alone (no lean) clear of it: nothing either
  const sim = new BoardSim([], tall.z);
  sim.yaw = 0;
  sim.lean = 0;
  sim.x = tall.x - (tall.r + BOARD_R + 0.05);
  sim.z = tall.z;
  sim.y = groundHeight(tall.x, tall.z);
  assert.equal(sim._bodyHit(sim.x, sim.z), null);
});

// A cabin is more than its walls: the chimney, the porch's two posts and the wood pile stand outside them
// (structures.js buildCabin; the owner: "All objects like these should be collisions"). land.js
// cabinParts / cabinCollide, for the trail's cabins (Structures) and a great lake's (lakeplan.js).
const cabinCollider = (c) => ({ kind: 'cabin', collide: (x, z, r, out) => cabinCollide(c, x, z, r, out), collideAbove: (x, z, r, y, out) => cabinCollide(c, x, z, r, out, null, y) });
/** Part q of cabin c, in the world: its middle, and the heading out of it through its face `face` ([lx, lz] unit, in the cabin's frame). */
function cabinPart(c, q, face) {
  const cs = Math.cos(c.yaw);
  const sn = Math.sin(c.yaw);
  const w = (lx, lz) => [c.cx + lx * cs + lz * sn, c.cz - lx * sn + lz * cs];
  const [x, z] = w(q.lx, q.lz);
  const [fx, fz] = w(q.lx + face[0], q.lz + face[1]);
  return { x, z, out: Math.atan2(fx - x, fz - z), o: { x, z, hw: q.hw, hd: q.hd, yaw: c.yaw } };
}

test('a cabin: its chimney, porch posts and wood pile are solid; ridden into from several angles a fall, slowly a bump', () => {
  const cabins = trailCabins(0, 31200);
  assert.ok(cabins.length >= 7, `${cabins.length} cabins`); // (7: a mushroom field takes the cabin slot of every 24th, land.js isMushroomSlot)
  const lakeCabins = trailGreatLakes(0, 60000).map((p) => p.cabin).filter(Boolean);
  assert.ok(lakeCabins.length >= 3, `${lakeCabins.length} great lake cabins`);
  for (const c of [...cabins, ...lakeCabins]) for (const q of cabinParts(c)) {
    const { o } = cabinPart(c, q, [0, 1]);
    assert.ok(solidClearance(o) >= LANDMARK_CLEAR, `cabin at ${c.s0}: a part ${solidClearance(o).toFixed(1)} m from the centre line`);
  }
  for (const c of cabins.slice(0, 3)) {
    const [, chimney, pile, post] = cabinParts(c);
    for (const [name, q, face] of [['chimney', chimney, [-1, 0]], ['wood pile', pile, [1, 0]], ['porch post', post, [0, 1]]]) {
      const { x, z, out } = cabinPart(c, q, face);
      for (const turn of [0, 0.5, -0.5]) {
        const a = out + turn;
        const back = Math.max(q.hw, q.hd) + 1.6;
        const from = [x + Math.sin(a) * back, z + Math.cos(a) * back];
        const fast = rideAt([cabinCollider(c)], ...from, x, z, 6);
        assert.ok(fast.sim.crashed, `cabin at ${c.s0}, ${name} at ${turn}: rode through it (${fast.least.toFixed(2)} m from its middle)`);
        assert.equal(fast.sim.crashCause, 'cabin');
        const slow = rideAt([cabinCollider(c)], ...from, x, z, 1.5, 4);
        assert.equal(slow.sim.crashed, false, `cabin at ${c.s0}, ${name} at ${turn}: a fall at walking pace`);
        assert.ok((slow.sim.x - x) * Math.sin(a) + (slow.sim.z - z) * Math.cos(a) > 0, `cabin at ${c.s0}, ${name} at ${turn}: through it`);
      }
    }
    // heights: the wood pile is waist high (a head over it passes), the chimney and the walls tall
    const p = cabinPart(c, pile, [1, 0]);
    assert.ok(cabinCollide(c, p.x, p.z, 0.12, {}, null, c.level + 0.6));
    assert.equal(cabinCollide(c, p.x, p.z, 0.12, {}, null, c.level + 0.9), null);
    const ch = cabinPart(c, chimney, [-1, 0]);
    assert.ok(cabinCollide(c, ch.x, ch.z, 0.12, {}, null, c.level + 1.8));
  }
  // a great lake's cabin is the same cabin
  const lake = trailGreatLakes(0, 60000).find((p) => p.cabin);
  assert.ok(lake, 'a great lake with a cabin');
  const plan = lakePlan(lake);
  const { x, z } = cabinPart(lake.cabin, cabinParts(lake.cabin)[1], [-1, 0]);
  const hit = {};
  assert.ok(lakeCollide(plan, x, z, 0.2, hit) && hit.depth > 0.3, 'the lake cabin\'s chimney');
});
