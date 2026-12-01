// Vistas (src/world/vistaplan.js). The owner: "I want to make a spot like this.  Where you can see the
// trail curving way off into the distance.  Would we need a bit less trees and such to increase the
// draw distance this far?" A vista is a mountain's far side opened up: no forest over a corridor down
// the face and across the valley below, the haze thinner. It is a look:
// nothing on the tread or in the ground changes.
//
// Everything here is checked on EVERY vista of the first 31 km, not the first; the world with and without vistas on both
// courses (the vistas themselves are the same on both but the first: slot 2 is the Sidewinder ride's own Sidewinder).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { groundHeight, nearestTrail, trailX, trailDX, trailLength, trailPlaces, treeDensity, sweepLine, PLACE_PERIOD } from '../src/world/land.js';
import { trailVistas, vistaOpen, vistaView, vistaNear, vistaTreesIn, VISTA_FIRST, VISTA_EVERY, VISTA_FACE, VISTA_VALLEY } from '../src/world/vistaplan.js';
import { trailBurns } from '../src/world/burnplan.js';
import { trailBrush } from '../src/world/brushplan.js';
import { countOf, startFor } from '../src/checkpoints.js';
import { segmentsIn } from '../src/segments.js';

const FAR = 31200;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const all = trailVistas(0, FAR);
const name = (v) => `the vista at s ${v.s}`;

test('a vista is the mountain of every third round (slot 2, 20, 38, ...); the first about 1.3 km of trail in', () => {
  assert.equal(VISTA_FIRST, 2);
  assert.equal(VISTA_EVERY, 18);
  assert.deepEqual(all.map((v) => v.k), [2, 20, 38]);
  for (const v of all) {
    const p = trailPlaces(v.s - 1, v.s + 1)[0];
    assert.equal(p.type, 'mountain', name(v));
    assert.equal(v.s, p.s0);
  }
  const km = trailLength(0, all[0].s) / 1000;
  assert.ok(km < 2, `the first lookout is ${km.toFixed(2)} km of trail in`);
  // other mountains are not vistas, and a Sidewinder's slot is never one
  for (const p of trailPlaces(0, FAR)) if (p.type !== 'mountain') assert.ok(!all.some((v) => v.k === p.k), `${p.type} at ${p.s0}`);
});

test('the vista changes nothing in the world: every list and the ground, with and without vistas, both courses (child processes)', () => {
  const script = `
    const course = process.argv[1], on = process.argv[2] === 'on';
    const V = await import('./src/world/vistaplan.js');
    V.setVistas(on);
    const L = await import('./src/world/land.js');
    if (course !== 'endless') L.setCourse(course);
    const S = await import('./src/world/skillplan.js'), B = await import('./src/world/brushplan.js'), W = await import('./src/world/slowplan.js');
    const J = await import('./src/world/bermjumps.js'), U = await import('./src/world/burnplan.js');
    const flat = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)));
    const lists = [L.trailPlaces, L.trailLandmarks, L.trailSteepDrops, L.trailLongSteeps, L.trailRutSections, L.trailPumps, L.trailBerms, L.trailSigns,
      L.trailBridges, L.trailCabins, L.trailDrops, L.trailObstacles, L.trailGrandHills, S.trailSkills, B.trailBrush, W.trailBoulders, W.trailSplits, W.trailFords, J.trailBermJumps, U.trailBurns];
    const out = lists.map((f) => f(0, 21000, []).map(flat));
    const surf = [];
    for (const v of [1040, 10400, 19760]) for (let z = v - 80; z < v + 720; z += 3.7) { const x = L.trailX(z); surf.push(L.surfaceHeight(x, z), L.groundHeight(x + 30, z), L.groundHeight(x - 70, z)); }
    process.stdout.write(JSON.stringify([out, surf]));`;
  const run = (course, on) => execFileSync(process.execPath, ['--input-type=module', '-e', script, course, on], { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
  for (const course of ['endless', 'sidewinder']) assert.ok(run(course, 'on') === run(course, 'off'), `${course}: the world differs with vistas`);
});

test('the corridor is open: no forest across the face and the valley, ragged edges, whole forest well outside', () => {
  for (const v of all) {
    for (let z = v.s - 5; z < v.b; z += 9) {
      const c = sweepLine(z);
      // the trail itself is inside the corridor, well clear of its edge, from the lookout to the far end
      assert.ok(Math.abs(trailX(z) - c) < (z < v.foot ? VISTA_FACE : VISTA_VALLEY) - 15, `${name(v)}: the trail at z ${z.toFixed(0)} is near the corridor's edge`);
      for (const off of [-80, -40, 0, 40, 80]) assert.ok(vistaOpen(c + off, z) < 0.01, `${name(v)}: forest at ${off} m, z ${z.toFixed(0)}`);
      assert.equal(vistaOpen(c + VISTA_FACE + 80, z), 1, `${name(v)}: no forest far outside`);
    }
    assert.equal(vistaOpen(sweepLine(v.a - 40), v.a - 40), 1);
    assert.equal(vistaOpen(sweepLine(v.b + 70), v.b + 70), 1);
    // it fades: no jump of more than 0.13 across a metre, along or across (measured 2026-12-01: 0.096 to 0.110 at the worst, on the ragged
    // edge; the burnt forest's worst is 0.115. It is a share of trees, not ground: nothing can step)
    for (let z = v.a - 40; z < v.b + 70; z += 3) {
      const c = sweepLine(z);
      for (let x = c - 220; x < c + 220; x += 2.5) {
        const o = vistaOpen(x, z);
        assert.ok(Math.abs(vistaOpen(x + 1, z) - o) < 0.13 && Math.abs(vistaOpen(x, z + 1) - o) < 0.13, `${name(v)}: a step at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  }
});

test('from the first legs down you see the trail far below, over the land and past no trees', () => {
  for (const v of all) {
    let best = 0;
    for (let ez = v.s + 40; ez <= v.s + 90; ez += 10) {
      const ex = trailX(ez);
      const ey = groundHeight(ex, ez) + 2.5;
      let seen = 0;
      for (let z = ez + 150; z <= Math.min(ez + 550, v.b - 20); z += 10) {
        const x = trailX(z);
        const h = groundHeight(x, z) + 0.1;
        const D = Math.hypot(x - ex, z - ez);
        const n = Math.ceil(D / 4);
        let ok = true;
        for (let i = 1; i < n && ok; i++) {
          const t = i / n;
          const px = ex + (x - ex) * t;
          const pz = ez + (z - ez) * t;
          const above = ey + (h - ey) * t - groundHeight(px, pz);
          if (above < 0) ok = false;
          // where the sight line is within a tall tree's height of the ground, no forest stands on it
          else if (above < 25 && D * t > 30) assert.ok(treeDensity(px, pz) < 0.02, `${name(v)}: forest on the sight line from ${ez} to ${z} at ${px.toFixed(0)}, ${pz.toFixed(0)}`);
        }
        if (ok) seen++;
      }
      best = Math.max(best, seen);
    }
    assert.ok(best >= 20, `${name(v)}: at best ${best} of 41 points of the trail 150 to 550 m ahead in sight`);
  }
});

test('the pines (none for now: they popped, docs/features/vista.md): any planted is uphill of the first leg down, clear of every leg and of the lookout', () => {
  const nt = { s: 0, d: 0 };
  for (const v of all) {
    for (const t of v.trees) {
      assert.ok(Math.abs(nearestTrail(t.x, t.z, nt).d) >= 7, `${name(v)}: a pine ${Math.abs(nt.d).toFixed(1)} m from the trail`);
      assert.ok(Math.hypot(t.x - v.lx, t.z - v.lz) >= 16, `${name(v)}: a pine by the lookout`);
      assert.ok(t.z < nt.s, `${name(v)}: a pine on the valley side of the trail`); // (uphill: the leg's own z is greater)
      assert.ok(t.scale >= 1.1, 'tall');
    }
    const got = vistaTreesIn(v.lx - 400, v.s - 200, v.lx + 400, v.s + 300);
    assert.equal(got.length, v.trees.length, `${name(v)}: vistaTreesIn finds them all`);
  }
});

test('the haze thins up there and only there', () => {
  for (const v of all) {
    const at = (z) => vistaView(trailX(z), z);
    for (const z of [v.s, v.s + 40, v.s + 90, v.s + 160]) assert.equal(at(z), 1, `${name(v)}: haze at z ${z}`);
    assert.equal(at(v.s - 100), 0);
    assert.equal(at(v.foot + 140), 0);
    assert.equal(vistaView(sweepLine(v.s + 60) + 300, v.s + 60), 0);
  }
  assert.equal(vistaNear(3000), null);
});

test('clear of the burns and the brush runs (their chest-high bushes would hide the valley)', () => {
  for (const v of all) {
    for (const b of trailBurns(v.a - 2000, v.b + 2000)) assert.ok(b.b0 < v.a - 60 || b.a0 > v.b + 120, `${name(v)}: a burn`);
    for (const b of trailBrush(v.a - 2000, v.b + 2000)) assert.ok(b.b0 < v.a - 30 || b.a0 > v.b + 60, `${name(v)}: a brush run`);
  }
});

test('Start at: Vista n starts LEAD before its lookout; a segment from the lookout to the foot', () => {
  assert.ok(countOf('vista') >= 3);
  const s = startFor('vista', 0);
  assert.equal(s.at, all[0].s);
  assert.ok(s.s < s.at && s.s > s.at - 80);
  for (const v of all) {
    const seg = segmentsIn(v.s - 1, v.s + 1).find((g) => g.kind === 'vista');
    assert.ok(seg && seg.a === v.s && seg.b === v.foot, `${name(v)}: its segment`);
  }
});

test('nothing that lays the world out reads a vista: only treeDensity / hillBare and the pictures, Start at and segments', () => {
  const users = [];
  for (const dir of ['src', 'src/world', 'src/rider']) {
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url))) {
      if (!f.endsWith('.js') || f === 'vistaplan.js') continue;
      if (readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8').includes('vistaplan.js')) users.push(f);
    }
  }
  assert.deepEqual(users.sort(), ['checkpoints.js', 'env.js', 'forest.js', 'land.js', 'ruts.js', 'segments.js', 'terrain.js']);
  const land = readFileSync(new URL('../src/world/land.js', import.meta.url), 'utf8');
  assert.equal(land.match(/vistaOpen\(/g).length, 2, 'land.js: treeDensity and hillBare only');
  const plan = readFileSync(new URL('../src/world/vistaplan.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const w of ['groundHeight', 'surfaceHeight', 'landmark', 'signDistance', 'treeDensity']) assert.ok(!plan.includes(w), `vistaplan.js reads ${w}`);
  assert.equal(PLACE_PERIOD, 520);
});
