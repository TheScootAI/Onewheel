// Grand hills (land.js trailGrandHills): a whole bare hillside the trail runs straight down at a steady
// grade (hill 61: 26 % over 190 m; hill 13, the owner's from the trail editor: 54 % over 142 m), ruts beside the line. The owner: "And you still are not
// getting what i mean my a long steep hill.   Leave what you have, add two more spots though that are
// like THIS." Every hill is checked (there are two: meadows 13 and 61), never only the first.
import * as L_pick from '../src/world/land.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { BoardSim, V_HILL, V_PUSHBACK, steepSpeed, trailSpeed } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { blocked } from '../src/world/fauna.js';
import { postsBetween } from '../src/world/passersby.js';
import {
  HILL_SIGN_LEAD, SIGN_OFFSET,
  bermStrength, groundHeight, inGrandHill, nearestTrail, rutHeight, signCollide, signDistance, steepAhead, surfaceHeight, trailAhead, trailCurvature,
  trailDrops, trailDX, trailGrandHills, trailHeight, trailHillSigns, trailLength, trailLongSteeps, trailObstacles, trailPlaces, trailRutSections,
  trailSteepDrops, trailX, treeDensity, trailLandmarks, dirtDistance, hillTreesIn, hillRutCentre, hillWeaveAt,
} from '../src/world/land.js';
import { trailSkills } from '../src/world/skillplan.js';
import { trailBrush } from '../src/world/brushplan.js';
import { trailBoulders, trailFords, trailSplits } from '../src/world/slowplan.js';
import { startFor, clearAt, KIND_IDS } from '../src/checkpoints.js';
import { autopilotSteer, cruise, DT, MPH } from './helpers.mjs';
import { world } from './passersby-harness.mjs';

const hills = trailGrandHills(0, 80000);
// Each hill's own shape. Hill 61 is the one built here; hill 13 is the owner's, tested in the trail editor and handed over
// (2026-12-10: "Here are the settings i just tested": grade 0.54, face 141, plunge 0.76, lipR 16, midR 48, outR 49): steep and short.
const SHAPE = {
  61: { len: [170, 210], grade: [0.18, 0.26], h: 50, plungeLen: [28, 34], plungeFall: [8, 12], plungeGrade: [0.45, 0.5], ruts: 140, fastFace: 20, fastPlunge: null },
  13: { len: [135, 150], grade: [0.54, 0.54], h: 65, plungeLen: [28, 36], plungeFall: [16, 22], plungeGrade: [0.72, 0.78], ruts: 95, fastFace: 60, fastPlunge: 18.5 },
};

/** The point `t` metres of trail from a hill's lip and `q` m across (+ toward +x), with its riding surface. */
function at(d, t, q = 0) {
  const s = trailAhead(d.s, t);
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  const x = trailX(s) + inv * q;
  const z = s - dx * inv * q;
  return { s, x, z, y: surfaceHeight(x, z) };
}

test('two of them, in the windows nothing else uses: the drops, long steeps, ruts and the rest are where they were', () => {
  assert.equal(hills.length, 2);
  assert.deepEqual(hills.map((d) => d.k), [13, 61]);
  assert.deepEqual(hills.map((d) => d.s), [6728, 31708]);
  // what the owner asked to keep, as it was (tests/longsteep.test.mjs and ruts.test.mjs hold the rest; the pickers' lists, land.js pickPlaceAt:
  // those that stand where a mushroom field is now are counted there and left out of the world)
  const shorts = L_pick.pickSteepDrops(0, 31200);
  assert.equal(shorts.length, 26);
  assert.deepEqual(shorts.slice(0, 4).map((d) => d.s), [353, 1712, 2447, 3253]);
  assert.deepEqual(L_pick.pickLongSteeps(0, 31200).map((d) => d.s), [5816, 13163, 19368, 27926]);
  assert.equal(L_pick.pickRutSections(0, 31200).length, 13);
  for (const d of hills) {
    const over = (a, b, m = 0) => a < d.b + m && b > d.a - m;
    for (const q of trailSteepDrops(d.a - 1000, d.b + 1000)) assert.ok(!over(q.s - 42, q.s + 48), `a steep drop at ${q.s} on the hill at ${d.s}`);
    for (const q of trailLongSteeps(d.a - 1000, d.b + 1000)) assert.ok(!over(q.a, q.b, 20), `a long steep at ${q.s}`);
    for (const q of trailRutSections(d.a - 1000, d.b + 1000)) assert.ok(!over(q.a, q.b, 20), `a rut section at ${q.s}`);
    for (const q of trailBrush(d.a - 3000, d.b + 1000)) assert.ok(!over(q.a0, q.b0), `a brush run at ${q.a}`);
    for (const q of [...trailBoulders(d.a - 1000, d.b + 1000), ...trailSplits(d.a - 1000, d.b + 1000)]) assert.ok(!over(q.a0, q.b0, 20), `a ${q.kind} at ${q.a}`);
    for (const q of trailFords(d.a - 1000, d.b + 1000)) assert.ok(!over(q.s0 - q.half, q.s0 + q.half, 40), `a ford at ${q.s0}`);
    for (const q of trailSkills(d.a - 1000, d.b + 1000)) assert.ok(!over(q.s - 10, q.s + 10, 20), `a skills feature at ${q.s}`);
    for (const p of trailPlaces(d.a - 600, d.b + 600)) {
      if (p.type === 'meadow') continue; // (the hill is the meadow's own slope)
      const r = p.half ?? 56;
      assert.ok(!over(p.s0 - r, p.s0 + r, 0), `a ${p.type} at ${p.s0}`);
    }
    for (const lm of trailLandmarks(d.a - 300, d.b + 300)) assert.ok(!over(lm.s - 20, lm.s + 20), `a ${lm.type} at ${lm.s}`);
  }
});

// The world without the hills (land.js setGrandHills(false), in a process of its own: the switch is set before
// anything samples the world). Everything but what stood in a hill's zone must be the same, and what stood there
// must be what HILL_LIST's snapshots say (skillplan.js and slowplan.js count it, unplaced): if a change to a picker
// moves either, this fails and the snapshots (or the hills' `a`) need looking at again.
const SCRIPT = `
const L = await import(${JSON.stringify(new URL('../src/world/land.js', import.meta.url).href)});
L.setGrandHills(false);
const S = await import(${JSON.stringify(new URL('../src/world/skillplan.js', import.meta.url).href)});
const B = await import(${JSON.stringify(new URL('../src/world/brushplan.js', import.meta.url).href)});
const W = await import(${JSON.stringify(new URL('../src/world/slowplan.js', import.meta.url).href)});
const Z = 65000;
console.log(JSON.stringify(lists(L, S, B, W, Z)));
${listsSource()}
`;
function listsSource() {
  return `function lists(L, S, B, W, Z) {
    const r = (v) => Math.round(v * 10) / 10;
    return {
      steep: L.trailSteepDrops(0, Z).map((d) => [r(d.s), r(d.h)]),
      long: L.trailLongSteeps(0, Z).map((d) => [r(d.s), r(d.len), r(d.grade * 100)]),
      ruts: L.trailRutSections(0, Z).map((d) => [r(d.s), r(d.len), d.pattern]),
      brush: B.trailBrush(0, Z).map((d) => [r(d.a0), r(d.b0)]),
      ford: W.trailFords(0, Z).map((d) => [r(d.s0)]),
      slow: [...W.trailBoulders(0, Z), ...W.trailSplits(0, Z)].map((d) => [d.kind, d.g, r(d.a0), r(d.b0)]),
      skill: S.trailSkills(0, Z).map((d) => [d.k, d.kind, r(d.s), d.side, d.i]),
      landmark: L.trailLandmarks(0, Z).map((d) => [d.type, d.j, r(d.s)]),
      pump: L.trailPumps(0, Z).map((d) => [r(d.a), r(d.b)]),
    };
  }`;
}

test('without them the world is the same but for what stood on them, and that is what the snapshots say', async () => {
  const off = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', SCRIPT], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const S = await import('../src/world/skillplan.js');
  const B = await import('../src/world/brushplan.js');
  const W = await import('../src/world/slowplan.js');
  const L = await import('../src/world/land.js');
  const on = eval(`(${listsSource()})`)(L, S, B, W, 65000);
  const inHill = (s, m = 0) => hills.some((d) => s > d.a - m && s < d.b + m);
  for (const key of Object.keys(off)) {
    const was = off[key].map((x) => JSON.stringify(x));
    const now = on[key].map((x) => JSON.stringify(x));
    const gone = off[key].filter((x, i) => !now.includes(was[i]));
    const added = on[key].filter((x, i) => !was.includes(now[i]));
    assert.deepEqual(added, [], `${key}: new with the hills: ${JSON.stringify(added)}`);
    for (const x of gone) {
      if (key === 'skill') assert.ok(hills.some((d) => d.k === x[0]), `skills feature ${JSON.stringify(x)} moved`);
      else if (key === 'slow') assert.ok(inHill(x[2], 30) || inHill(x[3], 30), `${JSON.stringify(x)} moved`);
      else if (key === 'landmark') assert.ok(x[0] === 'barn' && hills.some((d) => d.k * 2 === x[1]), `${JSON.stringify(x)} moved`);
      else assert.fail(`${key}: ${JSON.stringify(x)} is gone or moved`);
    }
  }
  // the snapshots: what stood in each hill's slot
  for (const d of hills) {
    const sk = off.skill.find((x) => x[0] === d.k);
    const snap = L.grandHillZones().find((h) => h.k === d.k);
    assert.deepEqual(sk && [sk[1], sk[2]], [snap.skill.kind, snap.skill.s], `the skills feature in slot ${d.k}`);
    const kept = snap.slow || [];
    for (const q of kept) {
      const z = off.slow.find((x) => x[0] === q.kind && x[1] === q.g);
      assert.deepEqual(z && [z[2], z[3]], [q.a0, q.b0], `the ${q.kind} in group ${q.g}`);
    }
    for (const x of off.slow) if (!kept.some((q) => q.kind === x[0] && q.g === x[1])) assert.ok(x[3] < d.a - 30 || x[2] > d.b + 30, `a ${x[0]} on the hill at ${d.s} that no snapshot keeps`);
  }
});

const gradeAt = (d, t) => {
  const a = trailAhead(d.s, t - 0.5);
  const b = trailAhead(d.s, t + 0.5);
  return (trailHeight(a) - trailHeight(b)) / trailLength(a, b);
};

test('the shape: a crest, a drop into it (a plunge: 48 %, hill 13 76 %), a face at a steady grade (26 %; hill 13 54 %), a run-out; the land beyond lies lower', () => {
  for (const d of hills) {
    const S = SHAPE[d.k];
    // (the owner: "the grand hill is actually a bit too long.  It still does not feel steep at the top.  It needs a drop into it I think.")
    assert.ok(d.len >= S.len[0] && d.len <= S.len[1], `hill at ${d.s}: ${d.len.toFixed(0)} m of face`);
    assert.ok(d.grade >= S.grade[0] - 1e-9 && d.grade <= S.grade[1] + 1e-9);
    assert.ok(d.h >= S.h, `hill at ${d.s} falls ${d.h.toFixed(1)} m`);
    // the plunge: from the lip to the face's grade, rounded in and out
    assert.ok(d.plunge.len >= S.plungeLen[0] && d.plunge.len <= S.plungeLen[1] && d.plunge.fall >= S.plungeFall[0] && d.plunge.fall <= S.plungeFall[1], JSON.stringify(d.plunge));
    let steepest = 0;
    for (let t = 0; t < d.plunge.len; t += 0.5) steepest = Math.max(steepest, gradeAt(d, t));
    assert.ok(steepest > S.plungeGrade[0] && steepest <= S.plungeGrade[1], `hill at ${d.s}: the plunge at ${(steepest * 100).toFixed(0)} %`);
    for (let t = -2; t < d.plunge.len + 4; t += 0.5) assert.ok(Math.abs(gradeAt(d, t + 0.5) - gradeAt(d, t)) < 0.06, `hill at ${d.s}: the grade jumps ${t} m from the lip`);
    // the grade, per metre of trail, along the face (past the plunge and short of the transition)
    for (let t = d.plunge.len + 3; t < d.len - Math.max(20, d.grade * d.params.outR + 1); t += 3) { // (short of the foot's transition)
      const a = trailAhead(d.s, t);
      const b = trailAhead(d.s, t + 2);
      const g = (trailHeight(a) - trailHeight(b)) / trailLength(a, b);
      assert.ok(Math.abs(g - d.grade) < 0.012, `hill at ${d.s}, ${t} m down: grade ${g.toFixed(3)}`);
    }
    // level at the crest and on the run-out
    for (const t of [-8, -3, d.len + 6]) {
      const a = trailAhead(d.s, t);
      const g = Math.abs(trailHeight(trailAhead(a, 1)) - trailHeight(trailAhead(a, -1))) / 2;
      assert.ok(g < 0.06, `hill at ${d.s}: ${(g * 100).toFixed(0)} % ${t} m from the lip`);
    }
    // the land beyond lies lower by the fall, a long way either side of the trail too (a hillside that falls along z with the
    // tread, not a cut: at the same z, 30 and 60 m to either side, it stands within a few metres of the tread)
    assert.ok(d.fall < -40);
    for (const t of [30, d.len / 2, d.len - 30]) {
      const s = trailAhead(d.s, t);
      for (const q of [-60, -30, 30, 60]) {
        const off = groundHeight(trailX(s) + q, s) - trailHeight(s);
        assert.ok(Math.abs(off) < 4, `hill at ${d.s}, ${t.toFixed(0)} m down, ${q} m across: the ground is ${off.toFixed(1)} m off the tread`);
      }
    }
  }
});

test('the riding surface never steps; the line down the face meanders gently (never tighter than 40 m); no bend tighter than 17 m', () => {
  for (const d of hills) {
    for (const q of [0, 0.3, -0.3]) {
      // (every 10 cm of trail: the surface never climbs or falls faster than the plunge (48 %; hill 13's 76 %), and a step would be far more)
      const most = d.plunge.grade + 0.07;
      let prev = at(d, -60, q);
      for (let t = -59.9; t < d.len + 60; t += 0.1) {
        const p = at(d, t, q);
        const run = Math.hypot(p.x - prev.x, p.z - prev.z);
        assert.ok(Math.abs(p.y - prev.y) < most * run + 0.004, `hill at ${d.s}, ${t.toFixed(1)} m from the lip, ${q} across: the surface steps ${(p.y - prev.y).toFixed(3)} m in ${run.toFixed(2)} m`);
        prev = p;
      }
    }
    for (let s = d.a; s <= d.b; s += 0.5) assert.ok(trailCurvature(s) < 1 / 17, `hill at ${d.s}: a ${(1 / trailCurvature(s)).toFixed(0)} m bend at ${s}`);
    // (the owner: "the ruts are straght some and should be curvy, not criss crossing curve, but not just straing down.  Water does not
    // take a path straight down.  There should be a clean line down though, even if it turns a bit."): the line swings 1 to 3 m over
    // 40 to 90 m, the ruts with it, and never tighter than 40 m (18 mph rides it)
    // (the tread's own meander and the riding line's weave within it: 1 to 3 m together, over 40 to 90 m)
    assert.ok(d.line.mA + d.line.wA >= 1 && d.line.mA + d.line.wA <= 3 && d.line.mL >= 40 && d.line.mL <= 90 && d.line.wL >= 40 && d.line.wL <= 90, `hill at ${d.s}: meander ${d.line.mA} m over ${d.line.mL} m, weave ${d.line.wA} over ${d.line.wL}`);
    let bendiest = 0;
    for (let t = d.plunge.len; t < d.len - 10; t += 1) {
      const k = trailCurvature(trailAhead(d.s, t));
      bendiest = Math.max(bendiest, k);
      assert.ok(k < 1 / 40, `hill at ${d.s}: a ${(1 / k).toFixed(0)} m bend ${t} m down the face`);
    }
    assert.ok(bendiest > 1 / 150, `hill at ${d.s}: the face runs dead straight`);
  }
});

test('the face is bare: no trees, rocks, roots, ledges, berms or skills on it; ruts beside a smooth crown', () => {
  for (const d of hills) {
    for (let t = 0; t < d.len; t += 10) {
      for (const q of [-60, -25, -8, 0, 8, 25, 60]) {
        const p = at(d, t, q);
        assert.equal(treeDensity(p.x, p.z), 0, `hill at ${d.s}: forest ${t} m down, ${q} m across (only the hill's own few are planted)`);
      }
      assert.equal(bermStrength(trailAhead(d.s, t)), 0);
    }
    assert.equal(trailObstacles(d.a, d.b).length, 0, 'rocks or roots on the hill');
    assert.equal(trailDrops(d.a, d.b).length, 0, 'ledges on the hill');
    assert.equal(trailSkills(d.a - 20, d.b + 20).length, 0);
    // the ruts: three grooves (a pair on one side, one on the other) down the face, none across the crown
    assert.ok(d.rut1 - d.rut0 > SHAPE[d.k].ruts, `hill at ${d.s}: ruts for ${(d.rut1 - d.rut0).toFixed(0)} m`);
    // (the owner: "grand hill ruts still just run down the sides along the trail.  They don't really force you to find a line."):
    // grooves 30 to 70 m long, staggered down the face, either side of the riding line, which weaves within the worn tread so the
    // clean ribbon is somewhere else at every point. Never crossing, never merging, the ribbon 1.6 m and more between their walls
    // from the top of the ruts to the bottom, every groove inside the worn tread
    assert.ok(d.ruts.length >= 5, `hill at ${d.s}: ${d.ruts.length} grooves`);
    for (const r of d.ruts) assert.ok(r.t1 - r.t0 >= 30 - 1e-9 && r.t1 - r.t0 <= 70 + 1e-9 || r.t1 >= d.rut1, `a groove ${(r.t1 - r.t0).toFixed(0)} m long`);
    assert.ok(d.ruts.some((r) => r.side > 0) && d.ruts.some((r) => r.side < 0) && d.ruts.some((r) => r.t0 > d.rut0 + 40), 'grooves on both sides, some starting mid-face');
    let weave = 0;
    for (let t = d.rut0; t < d.rut1; t += 0.5) {
      const s = trailAhead(d.s, t);
      const W = hillWeaveAt(s);
      weave = Math.max(weave, Math.abs(W));
      const g = d.ruts.filter((r) => t > r.t0 && t < r.t1).map((r) => ({ c: hillRutCentre(d, r, t), hw: r.hw })).sort((p, q) => p.c - q.c);
      for (let i = 1; i < g.length; i++) assert.ok(g[i].c - g[i].hw - (g[i - 1].c + g[i - 1].hw) > 0.1, `hill at ${d.s}: two grooves ${t} m down within 10 cm`);
      for (const r of g) {
        assert.ok(Math.abs(r.c) - r.hw >= 0.8, `hill at ${d.s}: a groove ${(Math.abs(r.c) - r.hw).toFixed(2)} m from the line ${t} m down`);
        assert.ok(Math.abs(r.c + W) + r.hw < 2.3, `hill at ${d.s}: a groove out of the worn tread ${t} m down`);
      }
    }
    assert.ok(weave > 0.5, `hill at ${d.s}: the riding line weaves only ${weave.toFixed(2)} m about the tread's middle`);
    for (const f of [0.1, 0.5, 0.9]) {
      const t = d.rut0 + 10 + (d.rut1 - d.rut0 - 22) * f;
      const row = [];
      for (let q = -2.9; q <= 2.9; q += 0.02) row.push({ q, h: rutHeight(at(d, t, q).x, at(d, t, q).z) });
      const top = Math.max(...row.map((r) => r.h));
      const active = d.ruts.filter((r) => t > r.t0 + 8 && t < r.t1 - 8).length;
      if (active) assert.ok(top > 0.08 && top < 0.22, `hill at ${d.s}, ${t.toFixed(0)} m down: ruts ${top.toFixed(2)} m deep`);
      const crown = row.filter((r) => Math.abs(r.q) < 0.35).map((r) => r.h);
      assert.ok(Math.max(...crown) < 0.012, `hill at ${d.s}: the ribbon is not clean ${t.toFixed(0)} m down`);
    }
    for (const t of [-5, d.len + 10]) for (const q of [-1.5, 0, 1.5]) assert.equal(rutHeight(at(d, t, q).x, at(d, t, q).z), 0, `ruts ${t.toFixed(0)} m from the lip`);
  }
});

/** Ride down a hill: `mph` up to the lip, then `mode`: 'hold' (keep it), 'neutral' (hands off) or 'full' (full throttle). */
function send(d, mph, mode = 'hold') {
  const sim = new BoardSim([], trailAhead(d.s, -60));
  sim.obstacles = false;
  const v = mph / MPH;
  const r = { sim, maxV: 0, beep: false, buzz: 0, vBottom: null, air: 0, maxOff: 0 };
  for (let t = 0; t < 120 && sim.z < d.end + 30 && !sim.crashed; t += DT) {
    const past = sim.z > d.s;
    const thr = past && mode === 'full' ? 1 : past && mode === 'neutral' ? 0 : cruise(v)(sim);
    sim.step(DT, { thr, steer: autopilotSteer(sim) });
    if (past) {
      r.maxV = Math.max(r.maxV, sim.v);
      r.beep ||= sim.beep;
      r.buzz = Math.max(r.buzz, sim.haptic);
      if (!sim.grounded) r.air += DT;
      const nt = nearestTrail(sim.x, sim.z, {});
      if (nt.s > trailAhead(d.s, d.rut0) && nt.s < trailAhead(d.s, d.rut1)) r.maxOff = Math.max(r.maxOff, Math.abs(nt.d)); // (where the ruts are)
    }
    if (r.vBottom === null && sim.z >= d.end) r.vBottom = sim.v;
  }
  return r;
}

test('held at 12, 18 or 22 mph it is ridden to the bottom; hands off it settles under pushback; full throttle nosedives', () => {
  for (const d of hills) {
    for (const mph of [12, 18, 22]) {
      const r = send(d, mph);
      assert.equal(r.sim.crashed, false, `hill at ${d.s}, ${mph} mph: ${r.sim.crashCause}`);
      assert.ok(r.air < 0.05, `hill at ${d.s}, ${mph} mph: in the air`);
      assert.ok(Math.abs(r.vBottom * MPH - mph) < 1.6, `hill at ${d.s}: held ${mph} mph, ${(r.vBottom * MPH).toFixed(1)} at the bottom`);
      assert.ok(r.maxOff < 0.6, `hill at ${d.s}, ${mph} mph: ${r.maxOff.toFixed(2)} m off the ribbon in the ruts (the grooves' walls begin at 0.8)`);
    }
    const hands = send(d, 12, 'neutral');
    assert.equal(hands.sim.crashed, false);
    assert.ok(hands.maxV < V_PUSHBACK, `hill at ${d.s}: hands off, ${(hands.maxV * MPH).toFixed(1)} mph`);
    const full = send(d, 12, 'full');
    assert.ok(full.beep, 'full throttle: no pushback beep');
    // (a nosedive past 30 mph as it stands; a rider pinned that fast who strays into the ruts may be thrown by them first: physics.js "Ruts")
    assert.ok(['nosedive', 'rut'].includes(full.sim.crashCause), `hill at ${d.s}, full throttle: ${full.sim.crashCause}`);
    assert.ok(full.maxV * MPH > 25, `hill at ${d.s}: pinned, it got to ${(full.maxV * MPH).toFixed(1)} mph`);
    console.log(`  hill at ${d.s}: hands off ${(hands.maxV * MPH).toFixed(1)} mph at most; full throttle: ${full.sim.crashCause} at ${(full.maxV * MPH).toFixed(1)} mph`);
  }
});

test('a loose handful of trees near the crest and down the upper face, clear of the line and the ruts', () => {
  // (the owner: "maybe a few trees near the top to show the angle a bit more?")
  for (const d of hills) {
    // (then: "Try a few more trees on the left at the top and then a couple near the edge further down to try and show depth?")
    assert.ok(d.trees.length >= 20 && d.trees.length <= 30, `hill at ${d.s}: ${d.trees.length} trees`);
    assert.ok(d.trees.filter((tr) => tr.off > 0 && tr.t < 60).length >= 8, 'trees on the left at the top');
    const edge = d.trees.filter((tr) => Math.abs(tr.off) >= 25);
    assert.ok(edge.length >= 3 && edge.length <= 5 && edge.every((tr) => tr.t >= 80 && tr.t <= d.len), 'a few out at the edge further down');
    const nt = {};
    for (const tr of d.trees) {
      assert.ok(Math.abs(tr.off) >= 6 && (Math.abs(tr.off) <= 20 ? tr.t < 75 : Math.abs(tr.off) <= 40), JSON.stringify(tr));
      nearestTrail(tr.x, tr.z, nt);
      assert.ok(dirtDistance(tr.x, tr.z, nt) > 4, `hill at ${d.s}: a tree ${dirtDistance(tr.x, tr.z, nt).toFixed(1)} m from the dirt`);
      assert.ok(Math.abs(nt.d) > 6, `hill at ${d.s}: a tree ${Math.abs(nt.d).toFixed(1)} m from the line`);
    }
    assert.equal(hillTreesIn(-1e4, d.a - 200, 1e4, d.b + 200).filter((tr) => d.trees.includes(tr)).length, d.trees.length);
    // most of them near the top
    assert.ok(d.trees.filter((tr) => tr.t < 40).length > d.trees.length / 2);
  }
});

test('followers ride it at V_HILL; steepAhead finds it; traffic and wildlife keep off it', () => {
  for (const d of hills) {
    assert.equal(steepAhead(d.s - 30), d);
    assert.equal(steepAhead(d.s + d.len / 2), d, 'still on it down the face');
    assert.equal(steepAhead(d.end + 10), null);
    for (const t of [2, d.len / 2, d.len - 1]) assert.ok(Math.abs(steepSpeed(trailAhead(d.s, t)) - V_HILL) < 1e-9, `${t} m down`);
    assert.ok(trailSpeed(d.s - 5) <= steepSpeed(d.s - 5));
    assert.equal(postsBetween(d.a - 40, d.b + 40).filter((p) => p.s > d.a - 30 && p.s < d.b + 30).length, 0, 'a ranger post on the hill');
    for (const t of [3, d.len / 2, d.len - 10]) {
      const p = at(d, t, 6);
      assert.ok(blocked(p.x, p.z), `an animal could stand on the line ${t} m down the hill at ${d.s}`);
      assert.ok(inGrandHill(p.s, 6));
    }
  }
});

test('the GRAND HILL sign stands before the lip, beside the tread, and is solid', () => {
  const signs = trailHillSigns(0, 80000);
  assert.equal(signs.length, hills.length);
  for (const g of signs) {
    assert.equal(g.kind, 'grandhill');
    const lead = trailLength(g.s, g.drop.s);
    assert.ok(lead > HILL_SIGN_LEAD - 7 && lead < HILL_SIGN_LEAD + 7, `sign ${lead.toFixed(1)} m before the lip at ${g.drop.s}`);
    const nt = nearestTrail(g.x, g.z, {});
    assert.ok(Math.abs(Math.abs(nt.d) - SIGN_OFFSET) < 0.2);
    assert.ok(signDistance(g.x, g.z) < 0.01);
    assert.ok(signCollide(g.x, g.z, 0.2, { nx: 0, nz: 0, depth: 0 }), 'the post is solid');
  }
});

test('Start at: Grand hill 1 and 2 start before each crest, and a ride from there gets down', () => {
  assert.ok(KIND_IDS.includes('hill'));
  hills.forEach((d, n) => {
    const st = startFor('hill', n);
    assert.ok(st && st.at === d.s, `Grand hill ${n + 1}: ${JSON.stringify(st)}`);
    assert.ok(clearAt(st.s));
    const lead = trailLength(st.s, d.s);
    assert.ok(lead > 60 && lead < 130, `Grand hill ${n + 1} starts ${lead.toFixed(0)} m before the lip`);
    const sim = new BoardSim([], st.s);
    sim.obstacles = false;
    for (let t = 0; t < 90 && sim.z < d.end + 10 && !sim.crashed; t += DT) sim.step(DT, { thr: cruise(Math.min(5, trailSpeed(nearestTrail(sim.x, sim.z, {}).s)))(sim), steer: autopilotSteer(sim) });
    assert.equal(sim.crashed, false, sim.crashCause);
    assert.ok(sim.z > d.end, `from Grand hill ${n + 1}'s start the rider got to ${sim.z.toFixed(0)}`);
  });
});

/** A player and two buddies coming up to hill `d`; `plan(toLip)` is the player's target speed. */
function scene(d, plan, seconds) {
  const player = new BoardSim([], trailAhead(d.s, -110));
  player.obstacles = false;
  const buddies = [new Buddy(0), new Buddy(1)];
  for (const b of buddies) {
    b.place(player);
    b.mates = buddies.filter((o) => o !== b);
    b.nextFall = Infinity;
    b.yieldIn = Infinity;
    b.skipOdds = 0; // (this test is about stopping at the lip; the random pass-by has its own test)
  }
  const log = { player, buddies, stood: [null, null], went: [null, null], fastest: 0, fastestTop: 0 };
  for (let t = 0; t < seconds; t += DT) {
    const toLip = player.z < d.s ? trailLength(player.z, d.s) : 0;
    player.step(DT, { thr: cruise(plan(toLip, t))(player), steer: autopilotSteer(player) });
    buddies.forEach((b, i) => {
      b.step(DT, player);
      const ph = b.ponder ? b.ponder.phase : '';
      if (ph === 'wait' && !log.stood[i]) log.stood[i] = { t, toLip: trailLength(b.sim.z, d.s) };
      if (ph === 'go' && !log.went[i]) log.went[i] = { t, why: b.ponder.why };
      if (b.sim.z > d.s + SHAPE[d.k].fastFace && b.sim.z < d.end - 10) log.fastest = Math.max(log.fastest, b.sim.v);
      if (b.sim.z > d.s && b.sim.z < d.end - 10) log.fastestTop = Math.max(log.fastestTop, b.sim.v);
    });
  }
  return log;
}

test('friends stop at the crest and look down it, then ride it at a sane pace, and nobody wipes out', () => {
  for (const d of hills) {
    const g = scene(d, (toLip) => (toLip < 16 ? 0 : 6), 110);
    assert.ok(g.stood[0] && g.stood[1], `hill at ${d.s}: ${g.stood.filter(Boolean).length} friends stopped at the crest`);
    for (const s of g.stood) assert.ok(s.toLip > 1.5 && s.toLip < 8, `hill at ${d.s}: stood ${s.toLip.toFixed(1)} m short of the lip`);
    assert.ok(g.went.every((w) => w && w.why === 'alone'), `hill at ${d.s}: they did not go`);
    assert.ok(g.fastest < V_HILL + 1.2, `hill at ${d.s}: a friend went down the face at ${(g.fastest * MPH).toFixed(1)} mph`);
    // (hill 13's 76 % plunge runs a friend's board away from V_HILL for a few seconds: 17.3 mph at most, back to 12.6 by 55 m down)
    if (SHAPE[d.k].fastPlunge) assert.ok(g.fastestTop * MPH < SHAPE[d.k].fastPlunge, `hill at ${d.s}: a friend went through the plunge at ${(g.fastestTop * MPH).toFixed(1)} mph`);
    for (const bd of g.buddies) {
      assert.equal(bd.sim.crashed, false, bd.sim.crashCause);
      assert.ok(bd.sim.z > d.end, `hill at ${d.s}: a friend is still on the hill (${bd.sim.z.toFixed(0)})`);
    }
  }
});

test('the autopilot, two friends and the trail traffic go over it together: nobody of the traffic on the hill, no wipe-outs', () => {
  for (const d of hills) {
    const w = world({ start: trailAhead(d.s, -160), seed: 11, every: [8, 20], startAt: 0 });
    let on = 0;
    let nan = false;
    w.run(90, 6, () => {
      for (const a of w.traffic.agents) {
        if (![a.x, a.y, a.z, a.v].every(Number.isFinite)) nan = true;
        if (a.s > d.a && a.s < d.b) on++;
      }
    });
    assert.equal(nan, false);
    assert.equal(on, 0, `hill at ${d.s}: the trail traffic came onto the hill`);
    assert.equal(w.player.crashed, false, `hill at ${d.s}: the player wiped out (${w.player.crashCause})`);
    assert.ok(w.player.z > d.end + 10, `hill at ${d.s}: the player got to ${w.player.z.toFixed(0)}`);
    for (const b of w.buddies) assert.equal(b.sim.crashed, false, `hill at ${d.s}: a friend wiped out (${b.sim.crashCause})`);
  }
});
