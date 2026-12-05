// The animals themselves: each species is ONE merged, vertex-coloured mesh built here from
// lofted tubes (no downloads), with a small skeleton of rigid bones and a pose function that
// turns what world/fauna.js says an animal is doing into bone rotations: walk, trot, bound,
// graze, look, rear up, climb, soar.
//
// Model space: the animal faces +Z, +Y is up, the origin is the ground under its middle.
// Every vertex follows one or two bones (`aSkin` = bone a, bone b, weight of a); the bind
// pose has no rotations, so a bone's skinning matrix is world * translate(-pivot).
// world/wildlife.js writes those matrices into a texture, one row per animal on screen.
//
// Rotations: about +X a positive angle tips +Y toward +Z (a neck goes down, a nose goes
// down, a tail pointing back goes UP); so a leg swings FORWARD with a negative angle.

import { PAPER_STYLE } from '../timeofday.js';
import * as THREE from 'three';
import { KIT } from '../styles.js';

export const MAX_BONES = 20;
const TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const TOON_HEAD = 1.45; // the Pixar style: how much a head (and what is on it) grows
const TOON_FAT = 1.22; // ... and how much fatter everything else is

/** A section of a tube: centre, half width, half depth, bone (index name, or [a, b, weight of a]), colour. */
export const s = (x, y, z, rx, ry, bone, color) => ({ x, y, z, rx, ry, bone, color });

// (the storybook style, styles.js KIT: every animal and passer-by is drawn plumper, a soft toy of itself)
const PLUMP = KIT === 'storybook' ? 1.22 : 1;

export class Kit {
  /** bones: [name, parent name | null, x, y, z] with parents first. */
  constructor(bones) {
    this.ix = {};
    this.bones = bones.map(([name, parent, x, y, z], i) => {
      this.ix[name] = i;
      return { name, parent: parent === null ? -1 : this.ix[parent], pivot: new THREE.Vector3(x, y, z) };
    });
    this.pos = [];
    this.col = [];
    this.skin = [];
    this.idx = [];
    // The Pixar style (docs/features/style-pixar.md): every animal and person built with this kit gets a big
    // head (everything on the head bone and the bones hung from it grows about the head's pivot, pivots
    // included, so the poses still turn them about the right points), fatter limbs and bodies, rounder
    // tubes and brighter coats. `big[i]`: how much bone i's parts grow.
    this.big = null;
    if (KIT === 'pixar' && this.ix.head != null) {
      const h = this.ix.head;
      const hp = this.bones[h].pivot.clone();
      this.big = this.bones.map((b, i) => {
        let k = i;
        while (k >= 0 && k !== h) k = this.bones[k].parent;
        return k === h ? TOON_HEAD : 1;
      });
      this.bones.forEach((b, i) => {
        if (i !== h && this.big[i] > 1) b.pivot.sub(hp).multiplyScalar(TOON_HEAD).add(hp);
      });
      this.headPivot = hp;
    }
  }

  /** The Pixar style's section: grown about the head if it hangs from it, fatter otherwise. */
  _toon(q) {
    const b = q.bone;
    const k = Array.isArray(b) ? this.big[this.ix[b[0]]] * b[2] + this.big[this.ix[b[1]]] * (1 - b[2]) : this.big[this.ix[b]];
    const f = k > 1 ? k : TOON_FAT;
    const hp = this.headPivot;
    return { ...q, x: hp.x + (q.x - hp.x) * k, y: hp.y + (q.y - hp.y) * k, z: hp.z + (q.z - hp.z) * k, rx: q.rx * f, ry: q.ry * f };
  }

  /**
   * Loft a closed tube through the sections. opts: sides, belly (colour of the underside),
   * side ([x, y, z]: the direction the half WIDTH lies along; default +X, or +Z for a tube
   * running along X), cap (how far the rounded ends stick out, in radii).
   */
  tube(secs, opts = {}) {
    if (this.big) secs = secs.map((q) => this._toon(q));
    const n = this.big ? Math.round((opts.sides || 8) * 1.5) : PAPER_STYLE ? Math.max(3, Math.min(5, Math.round((opts.sides || 8) * 0.6))) : opts.sides || 8; // (the low-poly style: angular, five sides at most)
    const cap = opts.cap ?? 0.6;
    const belly = opts.belly != null ? new THREE.Color(opts.belly) : null;
    const base = this.pos.length / 3;
    const p = secs.map((q) => new THREE.Vector3(q.x, q.y, q.z));
    const t = new THREE.Vector3();
    const side = new THREE.Vector3();
    const other = new THREE.Vector3();
    const c = new THREE.Color();
    const push = (v, q, down) => {
      this.pos.push(v.x, v.y, v.z);
      c.set(q.color);
      if (this.big && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.03) c.offsetHSL(0, 0.12, 0.02); // (greys and blacks stay grey)
      if (belly && down > 0) c.lerp(belly, sat((down - (opts.bellyFrom ?? 0.4)) / 0.4));
      this.col.push(c.r, c.g, c.b);
      const b = q.bone;
      if (Array.isArray(b)) this.skin.push(this.ix[b[0]], this.ix[b[1]], b[2]);
      else this.skin.push(this.ix[b], this.ix[b], 1);
    };
    const v = new THREE.Vector3();
    const tips = [];
    secs.forEach((q, i) => {
      t.subVectors(p[Math.min(i + 1, p.length - 1)], p[Math.max(i - 1, 0)]).normalize();
      if (opts.side) side.fromArray(opts.side);
      else side.copy(Math.abs(t.x) > 0.8 ? Z : X);
      side.addScaledVector(t, -side.dot(t)).normalize();
      other.crossVectors(t, side);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        v.copy(p[i]).addScaledVector(side, q.rx * cs * PLUMP).addScaledVector(other, q.ry * sn * PLUMP);
        push(v, q, -(side.y * cs + other.y * sn)); // (how far round to the underside this vertex is)
      }
      if (i === 0) tips[0] = p[0].clone().addScaledVector(t, -cap * Math.min(q.rx, q.ry));
      if (i === secs.length - 1) tips[1] = p[i].clone().addScaledVector(t, cap * Math.min(q.rx, q.ry));
    });
    for (let i = 0; i < secs.length - 1; i++) {
      for (let j = 0; j < n; j++) {
        const a = base + i * n + j;
        const b = base + i * n + ((j + 1) % n);
        const d = a + n;
        const e = b + n;
        this.idx.push(a, b, e, a, e, d);
      }
    }
    const c0 = this.pos.length / 3;
    push(tips[0], secs[0], 0);
    push(tips[1], secs[secs.length - 1], 0);
    const last = base + (secs.length - 1) * n;
    for (let j = 0; j < n; j++) {
      this.idx.push(c0, base + ((j + 1) % n), base + j);
      this.idx.push(c0 + 1, last + j, last + ((j + 1) % n));
    }
    return this;
  }

  /** The same tube on both sides: `make(sx)` returns [sections, opts] for sx = +1 and -1, bone names get L / R. */
  pair(make) {
    for (const sx of [1, -1]) {
      const [secs, opts] = make(sx, sx > 0 ? 'l' : 'r');
      this.tube(secs, opts);
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    // a little unevenness in the coat, so no animal is one flat colour
    for (let i = 0; i < (PAPER_STYLE ? 0 : this.col.length); i += 3) {
      const h = Math.sin(this.pos[i] * 91.7 + this.pos[i + 1] * 57.3 + this.pos[i + 2] * 133.1) * 43758.5;
      const k = 0.93 + 0.14 * (h - Math.floor(h));
      this.col[i] *= k;
      this.col[i + 1] *= k;
      this.col[i + 2] *= k;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

// --- posing --------------------------------------------------------------------------

const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _sc = new THREE.Vector3();

/** One animal's pose being put together: rotations per bone, then `write` to skinning matrices. */
export class Pose {
  constructor(kit) {
    this.bones = kit.bones;
    this.ix = kit.ix;
    const n = kit.bones.length;
    this.rot = new Float32Array(n * 3);
    this.scale = new Float32Array(n);
    this.offset = new THREE.Vector3();
    this.world = kit.bones.map(() => new THREE.Matrix4());
  }
  reset() {
    this.rot.fill(0);
    this.scale.fill(1);
    this.offset.set(0, 0, 0);
  }
  /** Add a rotation (radians about x, y, z) to a bone; unknown names are ignored. */
  r(name, x = 0, y = 0, z = 0) {
    const i = this.ix[name];
    if (i === undefined) return;
    this.rot[i * 3] += x;
    this.rot[i * 3 + 1] += y;
    this.rot[i * 3 + 2] += z;
  }
  /** Skinning matrices into `out` (16 floats per bone, from `at`). */
  write(out, at) {
    this.bones.forEach((b, i) => {
      const w = this.world[i];
      _v.copy(b.pivot);
      if (b.parent < 0) _v.add(this.offset);
      else _v.sub(this.bones[b.parent].pivot);
      _q.setFromEuler(_e.set(this.rot[i * 3], this.rot[i * 3 + 1], this.rot[i * 3 + 2], 'YXZ'));
      _r.compose(_v, _q, this.scale[i] === 1 ? _one : _sc.setScalar(this.scale[i]));
      if (b.parent < 0) w.copy(_r);
      else w.multiplyMatrices(this.world[b.parent], _r);
      _m.makeTranslation(-b.pivot.x, -b.pivot.y, -b.pivot.z).premultiply(w);
      _m.toArray(out, at + i * 16);
    });
  }
}

/**
 * Four legs: a four-beat walk (each foot in turn) blending into a bound (hind pair, then
 * fore pair) as `a.gallop` goes to 1, with the body's bob, the back flexing in the bound,
 * the neck going down to graze and the head turning to look. G is the species' numbers.
 */
function quadruped(P, a, time, G) {
  const sp = a.sp;
  const moving = sat(a.v / (sp.walk * 0.6));
  const g = a.gallop;
  const ph = a.phase;
  const wAmp = G.walk * moving * (1 - g);
  const rAmp = G.run * g;
  const leg = (name, wOff, fore) => {
    // walk
    const pw = (ph + wOff) * TAU;
    let swing = wAmp * Math.sin(pw);
    let knee = wAmp * G.knee * Math.max(0, Math.cos(pw));
    // bound: fore and hind opposed, the pair a touch apart
    const pr = (ph + (fore ? 0.5 : 0) + (wOff > 0.4 ? 0.05 : 0)) * TAU;
    swing += rAmp * Math.sin(pr) * (fore ? 1 : 1.1);
    knee += rAmp * G.kneeRun * Math.max(0, Math.cos(pr + 0.5));
    P.r(name + '1', -swing);
    P.r(name + '2', fore ? knee : -knee * 0.8 + Math.max(0, -swing) * 0.5);
  };
  leg('hl', 0, false);
  leg('fl', 0.25, true);
  leg('hr', 0.5, false);
  leg('fr', 0.75, true);
  // the body: two small bobs a walking stride, one leap a bounding stride with the back flexing
  P.offset.y += G.bob * wAmp * Math.cos(ph * 2 * TAU) + G.leap * g * (0.5 - 0.5 * Math.cos(ph * TAU + 0.6));
  const flex = G.flex * g * Math.sin(ph * TAU + 0.9);
  P.r('root', flex * 0.7);
  P.r('chest', -flex * 1.1);
  P.r('root', 0, 0, G.sway * wAmp * Math.sin(ph * TAU));
  // head: down to graze (with the small pulls of feeding), turned to watch, steady in the run
  const down = a.head;
  const nib = down * (0.06 * Math.sin(time * 5.1 + a.id) + 0.04 * Math.sin(time * 1.3 + a.id * 2));
  P.r('neck', G.neckDown * down + nib - flex * 0.4 + G.nod * wAmp * Math.sin(ph * 2 * TAU + 1), a.look * 0.55);
  P.r('head', G.headDown * down - nib * 0.5, a.look * 0.45);
}

const SPECIES = {};

// --- deer ----------------------------------------------------------------------------
{
  const COAT = 0xa87a4c;
  const BACK = 0x8f643a;
  const CREAM = 0xe6d6b4;
  const WHITE = 0xfffaf0;
  const DARK = 0x2a1d14;
  const LEG = 0x8d6238;
  const ANTLER = 0xe9dcb8;
  const k = new Kit([
    ['root', null, 0, 0.92, -0.42],
    ['chest', 'root', 0, 0.95, 0.05],
    ['neck', 'chest', 0, 1.02, 0.42],
    ['head', 'neck', 0, 1.5, 0.62],
    ['antler', 'head', 0, 1.58, 0.62],
    ['tail', 'root', 0, 1.02, -0.66],
    ['fl1', 'chest', 0.13, 0.88, 0.36], ['fl2', 'fl1', 0.13, 0.5, 0.37],
    ['fr1', 'chest', -0.13, 0.88, 0.36], ['fr2', 'fr1', -0.13, 0.5, 0.37],
    ['hl1', 'root', 0.14, 0.88, -0.44], ['hl2', 'hl1', 0.14, 0.48, -0.57],
    ['hr1', 'root', -0.14, 0.88, -0.44], ['hr2', 'hr1', -0.14, 0.48, -0.57],
  ]);
  k.tube(
    [
      s(0, 0.96, -0.7, 0.1, 0.13, 'root', WHITE),
      s(0, 0.94, -0.56, 0.19, 0.22, 'root', COAT),
      s(0, 0.92, -0.3, 0.215, 0.245, 'root', BACK),
      s(0, 0.9, -0.05, 0.225, 0.255, ['root', 'chest', 0.5], BACK),
      s(0, 0.91, 0.2, 0.215, 0.255, 'chest', BACK),
      s(0, 0.94, 0.4, 0.17, 0.23, 'chest', COAT),
      s(0, 0.98, 0.52, 0.1, 0.15, 'chest', COAT),
    ],
    { sides: 10, belly: CREAM },
  );
  k.tube(
    [
      s(0, 0.99, 0.4, 0.11, 0.15, 'chest', COAT),
      s(0, 1.16, 0.5, 0.085, 0.11, ['chest', 'neck', 0.3], COAT),
      s(0, 1.33, 0.57, 0.07, 0.085, 'neck', COAT),
      s(0, 1.49, 0.62, 0.065, 0.075, ['neck', 'head', 0.5], COAT),
    ],
    { sides: 8, belly: WHITE },
  );
  k.tube(
    [
      s(0, 1.54, 0.58, 0.06, 0.07, 'head', COAT),
      s(0, 1.54, 0.69, 0.078, 0.082, 'head', COAT),
      s(0, 1.51, 0.8, 0.06, 0.065, 'head', COAT),
      s(0, 1.47, 0.9, 0.042, 0.046, 'head', CREAM),
      s(0, 1.45, 0.97, 0.034, 0.036, 'head', DARK),
    ],
    { sides: 8, belly: WHITE },
  );
  k.pair((sx) => [
    [
      s(sx * 0.055, 1.58, 0.63, 0.02, 0.012, 'head', COAT),
      s(sx * 0.12, 1.65, 0.61, 0.05, 0.014, 'head', CREAM),
      s(sx * 0.19, 1.72, 0.59, 0.018, 0.01, 'head', COAT),
    ],
    { sides: 5, side: [-0.67 * sx, 0.74, 0] },
  ]);
  k.tube(
    [
      s(0, 1.02, -0.66, 0.05, 0.03, 'tail', BACK),
      s(0, 0.93, -0.74, 0.075, 0.035, 'tail', BACK),
      s(0, 0.8, -0.79, 0.03, 0.02, 'tail', WHITE),
    ],
    { sides: 6, belly: WHITE },
  );
  k.pair((sx, n) => [
    [
      s(sx * 0.13, 0.93, 0.36, 0.07, 0.1, 'chest', COAT),
      s(sx * 0.13, 0.75, 0.37, 0.05, 0.07, `f${n}1`, COAT),
      s(sx * 0.13, 0.5, 0.37, 0.034, 0.042, [`f${n}1`, `f${n}2`, 0.5], LEG),
      s(sx * 0.13, 0.26, 0.37, 0.027, 0.032, `f${n}2`, LEG),
      s(sx * 0.13, 0.07, 0.375, 0.027, 0.034, `f${n}2`, LEG),
      s(sx * 0.13, 0.015, 0.39, 0.032, 0.042, `f${n}2`, DARK),
    ],
    { sides: 6 },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.14, 0.96, -0.45, 0.09, 0.14, 'root', COAT),
      s(sx * 0.14, 0.78, -0.47, 0.065, 0.115, `h${n}1`, COAT),
      s(sx * 0.14, 0.6, -0.52, 0.042, 0.065, `h${n}1`, COAT),
      s(sx * 0.14, 0.48, -0.57, 0.032, 0.042, [`h${n}1`, `h${n}2`, 0.5], LEG),
      s(sx * 0.14, 0.26, -0.545, 0.026, 0.031, `h${n}2`, LEG),
      s(sx * 0.14, 0.07, -0.525, 0.027, 0.034, `h${n}2`, LEG),
      s(sx * 0.14, 0.015, -0.505, 0.032, 0.042, `h${n}2`, DARK),
    ],
    { sides: 6 },
  ]);
  // antlers: deliberately stout, or they are a hair's width at any distance
  const tine = (pts) => k.tube(pts.map(([x, y, z, r]) => s(x, y, z, r, r, 'antler', ANTLER)), { sides: 4, cap: 1 });
  for (const sx of [1, -1]) {
    tine([[sx * 0.045, 1.59, 0.63, 0.03], [sx * 0.15, 1.75, 0.57, 0.028], [sx * 0.25, 1.92, 0.64, 0.024], [sx * 0.23, 2.04, 0.8, 0.016]]);
    tine([[sx * 0.15, 1.75, 0.57, 0.024], [sx * 0.15, 1.95, 0.5, 0.014]]);
    tine([[sx * 0.25, 1.92, 0.64, 0.022], [sx * 0.32, 2.1, 0.6, 0.014]]);
    tine([[sx * 0.07, 1.63, 0.62, 0.022], [sx * 0.07, 1.78, 0.74, 0.013]]);
  }
  const G = { walk: 0.42, run: 0.85, knee: 1.5, kneeRun: 1.3, bob: 0.02, leap: 0.34, flex: 0.2, sway: 0.03, neckDown: 1.55, headDown: -0.35, nod: 0.06 };
  SPECIES.deer = {
    kit: k,
    height: 1.7,
    scale: 1.12,
    blob: [0.42, 0.8],
    pose(P, a, time) {
      quadruped(P, a, time, G);
      P.scale[P.ix.antler] = a.buck ? 1 : 0.001;
      // the white flag: tail up when it bolts; a flick now and then otherwise
      const flick = Math.max(0, Math.sin(time * 0.9 + a.id * 1.7) - 0.93) * 9;
      P.r('tail', a.flag * 2.1 + flick, flick * Math.sin(time * 14) * 0.5);
      if (a.state === 'alert') P.r('neck', -0.12);
    },
  };
}

// --- bear ----------------------------------------------------------------------------
{
  const COAT = 0x5a3d26;
  const BACK = 0x6e4c30;
  const DARK = 0x33231a;
  const MUZZLE = 0xc49a66;
  const NOSE = 0x17110d;
  const k = new Kit([
    ['root', null, 0, 0.82, -0.6],
    ['chest', 'root', 0, 0.9, 0.1],
    ['neck', 'chest', 0, 0.95, 0.6],
    ['head', 'neck', 0, 0.98, 0.85],
    ['tail', 'root', 0, 0.9, -0.92],
    ['fl1', 'chest', 0.24, 0.8, 0.45], ['fl2', 'fl1', 0.24, 0.4, 0.46],
    ['fr1', 'chest', -0.24, 0.8, 0.45], ['fr2', 'fr1', -0.24, 0.4, 0.46],
    ['hl1', 'root', 0.25, 0.75, -0.6], ['hl2', 'hl1', 0.25, 0.38, -0.66],
    ['hr1', 'root', -0.25, 0.75, -0.6], ['hr2', 'hr1', -0.25, 0.38, -0.66],
  ]);
  k.tube(
    [
      s(0, 0.84, -0.92, 0.2, 0.22, 'root', COAT),
      s(0, 0.86, -0.72, 0.36, 0.37, 'root', COAT),
      s(0, 0.86, -0.4, 0.39, 0.4, 'root', BACK),
      s(0, 0.88, -0.05, 0.38, 0.4, ['root', 'chest', 0.5], BACK),
      s(0, 0.94, 0.3, 0.37, 0.43, 'chest', BACK),
      s(0, 0.97, 0.55, 0.3, 0.36, 'chest', COAT),
      s(0, 0.97, 0.72, 0.2, 0.25, ['chest', 'neck', 0.5], COAT),
    ],
    { sides: 10, belly: DARK },
  );
  k.tube(
    [
      s(0, 0.98, 0.66, 0.2, 0.23, 'neck', COAT),
      s(0, 1.0, 0.82, 0.2, 0.2, ['neck', 'head', 0.5], COAT),
      s(0, 1.0, 0.97, 0.185, 0.175, 'head', COAT),
      s(0, 0.96, 1.1, 0.12, 0.11, 'head', MUZZLE),
      s(0, 0.93, 1.22, 0.085, 0.075, 'head', MUZZLE),
      s(0, 0.93, 1.28, 0.05, 0.045, 'head', NOSE),
    ],
    { sides: 8 },
  );
  k.pair((sx) => [
    [
      s(sx * 0.13, 1.13, 0.86, 0.05, 0.03, 'head', COAT),
      s(sx * 0.16, 1.21, 0.86, 0.06, 0.03, 'head', DARK),
      s(sx * 0.17, 1.26, 0.86, 0.035, 0.025, 'head', COAT),
    ],
    { sides: 6, side: [1, 0, 0] },
  ]);
  k.tube([s(0, 0.92, -0.92, 0.06, 0.05, 'tail', COAT), s(0, 0.86, -1.02, 0.045, 0.04, 'tail', COAT)], { sides: 5 });
  k.pair((sx, n) => [
    [
      s(sx * 0.24, 0.88, 0.45, 0.14, 0.19, 'chest', COAT),
      s(sx * 0.24, 0.62, 0.46, 0.115, 0.14, `f${n}1`, COAT),
      s(sx * 0.24, 0.4, 0.46, 0.1, 0.115, [`f${n}1`, `f${n}2`, 0.5], DARK),
      s(sx * 0.24, 0.15, 0.47, 0.095, 0.105, `f${n}2`, DARK),
      s(sx * 0.24, 0.035, 0.52, 0.1, 0.15, `f${n}2`, DARK),
    ],
    { sides: 7, cap: 0.3 },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.25, 0.82, -0.6, 0.16, 0.24, 'root', COAT),
      s(sx * 0.25, 0.6, -0.62, 0.13, 0.18, `h${n}1`, COAT),
      s(sx * 0.25, 0.38, -0.66, 0.105, 0.125, [`h${n}1`, `h${n}2`, 0.5], DARK),
      s(sx * 0.25, 0.15, -0.63, 0.095, 0.105, `h${n}2`, DARK),
      s(sx * 0.25, 0.035, -0.57, 0.1, 0.16, `h${n}2`, DARK),
    ],
    { sides: 7, cap: 0.3 },
  ]);
  const G = { walk: 0.36, run: 0.5, knee: 1.1, kneeRun: 1.0, bob: 0.02, leap: 0.1, flex: 0.1, sway: 0.05, neckDown: 0.75, headDown: 0.35, nod: 0.08 };
  SPECIES.bear = {
    kit: k,
    height: 1.4,
    tall: 2.3,
    scale: 1.12,
    blob: [0.6, 1.05],
    pose(P, a, time) {
      quadruped(P, a, time, G);
      // up on its hind legs for a look: the trunk swings up about the hips, the hind legs stay
      // under it, the forelegs hang, the head comes level again
      const u = a.up * a.up * (3 - 2 * a.up);
      if (u > 0.001) {
        const tilt = 1.32 * u;
        P.r('root', -tilt);
        P.offset.y -= 0.1 * u;
        P.offset.z += 0.25 * u;
        for (const n of ['hl1', 'hr1']) P.r(n, tilt - 0.1 * u);
        for (const n of ['fl1', 'fr1']) P.r(n, 0.55 * u + 0.05 * u * Math.sin(time * 1.3 + (n === 'fl1' ? 0 : 1.5)));
        for (const n of ['fl2', 'fr2']) P.r(n, 0.5 * u);
        P.r('neck', 0.55 * u, 0.25 * u * Math.sin(time * 0.8));
        P.r('head', 0.55 * u);
        P.r('chest', 0.12 * u);
      }
      // a heavy head swinging low as it walks
      P.r('neck', 0.1, 0.07 * Math.sin(a.phase * TAU) * sat(a.v));
    },
  };
}

// --- fox -----------------------------------------------------------------------------
{
  const COAT = 0xd9712c;
  const BACK = 0xc25f22;
  const WHITE = 0xfff6e6;
  const SOCK = 0x2b1c14;
  const NOSE = 0x16100c;
  const k = new Kit([
    ['root', null, 0, 0.42, -0.24],
    ['chest', 'root', 0, 0.43, 0.04],
    ['neck', 'chest', 0, 0.47, 0.25],
    ['head', 'neck', 0, 0.62, 0.36],
    ['tail', 'root', 0, 0.44, -0.36], ['tail2', 'tail', 0, 0.4, -0.62],
    ['fl1', 'chest', 0.07, 0.4, 0.2], ['fl2', 'fl1', 0.07, 0.2, 0.2],
    ['fr1', 'chest', -0.07, 0.4, 0.2], ['fr2', 'fr1', -0.07, 0.2, 0.2],
    ['hl1', 'root', 0.075, 0.4, -0.25], ['hl2', 'hl1', 0.075, 0.2, -0.31],
    ['hr1', 'root', -0.075, 0.4, -0.25], ['hr2', 'hr1', -0.075, 0.2, -0.31],
  ]);
  k.tube(
    [
      s(0, 0.44, -0.38, 0.06, 0.07, 'root', COAT),
      s(0, 0.43, -0.27, 0.1, 0.115, 'root', BACK),
      s(0, 0.42, -0.08, 0.105, 0.12, ['root', 'chest', 0.5], BACK),
      s(0, 0.43, 0.12, 0.105, 0.125, 'chest', BACK),
      s(0, 0.46, 0.27, 0.075, 0.105, 'chest', COAT),
    ],
    { sides: 8, belly: WHITE },
  );
  k.tube(
    [
      s(0, 0.47, 0.24, 0.065, 0.085, 'chest', COAT),
      s(0, 0.55, 0.31, 0.055, 0.065, 'neck', COAT),
      s(0, 0.62, 0.36, 0.055, 0.06, ['neck', 'head', 0.5], COAT),
    ],
    { sides: 7, belly: WHITE },
  );
  k.tube(
    [
      s(0, 0.645, 0.33, 0.055, 0.055, 'head', COAT),
      s(0, 0.64, 0.4, 0.07, 0.062, 'head', COAT),
      s(0, 0.61, 0.48, 0.04, 0.038, 'head', COAT),
      s(0, 0.59, 0.56, 0.022, 0.022, 'head', WHITE),
      s(0, 0.585, 0.6, 0.016, 0.016, 'head', NOSE),
    ],
    { sides: 7, belly: WHITE },
  );
  k.pair((sx) => [
    [
      s(sx * 0.04, 0.68, 0.36, 0.03, 0.012, 'head', COAT),
      s(sx * 0.055, 0.75, 0.355, 0.028, 0.012, 'head', SOCK),
      s(sx * 0.065, 0.81, 0.35, 0.006, 0.005, 'head', SOCK),
    ],
    { sides: 5, side: [1, 0, 0] },
  ]);
  // the brush: nearly as long as the body, white at the tip
  k.tube(
    [
      s(0, 0.44, -0.36, 0.035, 0.035, 'tail', COAT),
      s(0, 0.42, -0.5, 0.075, 0.075, 'tail', COAT),
      s(0, 0.4, -0.64, 0.09, 0.09, ['tail', 'tail2', 0.5], BACK),
      s(0, 0.38, -0.8, 0.08, 0.08, 'tail2', COAT),
      s(0, 0.37, -0.92, 0.05, 0.05, 'tail2', WHITE),
    ],
    { sides: 7, cap: 1 },
  );
  k.pair((sx, n) => [
    [
      s(sx * 0.07, 0.43, 0.2, 0.04, 0.055, 'chest', COAT),
      s(sx * 0.07, 0.3, 0.2, 0.028, 0.035, `f${n}1`, COAT),
      s(sx * 0.07, 0.2, 0.2, 0.021, 0.025, [`f${n}1`, `f${n}2`, 0.5], SOCK),
      s(sx * 0.07, 0.03, 0.205, 0.019, 0.022, `f${n}2`, SOCK),
      s(sx * 0.07, 0.008, 0.22, 0.021, 0.03, `f${n}2`, SOCK),
    ],
    { sides: 5 },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.075, 0.44, -0.25, 0.05, 0.075, 'root', COAT),
      s(sx * 0.075, 0.3, -0.27, 0.035, 0.05, `h${n}1`, COAT),
      s(sx * 0.075, 0.2, -0.31, 0.022, 0.028, [`h${n}1`, `h${n}2`, 0.5], SOCK),
      s(sx * 0.075, 0.03, -0.285, 0.019, 0.022, `h${n}2`, SOCK),
      s(sx * 0.075, 0.008, -0.27, 0.021, 0.03, `h${n}2`, SOCK),
    ],
    { sides: 5 },
  ]);
  const G = { walk: 0.5, run: 0.9, knee: 1.3, kneeRun: 1.3, bob: 0.012, leap: 0.12, flex: 0.22, sway: 0.03, neckDown: 1.2, headDown: -0.2, nod: 0.05 };
  SPECIES.fox = {
    kit: k,
    height: 0.8,
    scale: 1.25,
    blob: [0.2, 0.55],
    pose(P, a, time) {
      // a fox trots: diagonal pairs together, which the walk's four beats pass for at this size
      quadruped(P, a, time, G);
      const sway = 0.25 * Math.sin(a.phase * TAU) * sat(a.v) + 0.08 * Math.sin(time * 1.1 + a.id);
      P.r('tail', -0.15 + 0.5 * a.gallop, sway);
      P.r('tail2', 0.15, sway * 0.8);
    },
  };
}

// --- squirrel ------------------------------------------------------------------------
{
  // a fox squirrel: grizzled grey-brown above, rusty underneath (NOT the fox's orange above
  // and white below: at fifteen pixels the two were the same animal), tail frosted at the edge
  const COAT = 0xa08a70;
  const BACK = 0x87725b;
  const CREAM = 0xe0934c;
  const TAIL = 0xcdb48c; // (pale: on dark bark the tail is what you see going up the trunk)
  const TIP = 0xf3ead6;
  const NOSE = 0x1a120d;
  const k = new Kit([
    ['root', null, 0, 0.1, -0.09],
    ['chest', 'root', 0, 0.11, 0.03],
    ['neck', 'chest', 0, 0.13, 0.1],
    ['head', 'neck', 0, 0.16, 0.13],
    ['tail', 'root', 0, 0.12, -0.15], ['tail2', 'tail', 0, 0.25, -0.235],
    ['fl1', 'chest', 0.04, 0.09, 0.08], ['fr1', 'chest', -0.04, 0.09, 0.08],
    ['hl1', 'root', 0.05, 0.1, -0.09], ['hr1', 'root', -0.05, 0.1, -0.09],
  ]);
  k.tube(
    [
      s(0, 0.1, -0.16, 0.04, 0.045, 'root', COAT),
      s(0, 0.105, -0.09, 0.065, 0.07, 'root', BACK),
      s(0, 0.11, 0.0, 0.06, 0.065, ['root', 'chest', 0.5], BACK),
      s(0, 0.125, 0.09, 0.045, 0.052, 'chest', COAT),
      s(0, 0.15, 0.13, 0.038, 0.04, ['neck', 'head', 0.5], COAT),
    ],
    { sides: 7, belly: CREAM },
  );
  k.tube(
    [
      s(0, 0.165, 0.11, 0.035, 0.036, 'head', COAT),
      s(0, 0.17, 0.155, 0.042, 0.04, 'head', COAT),
      s(0, 0.16, 0.2, 0.026, 0.025, 'head', COAT),
      s(0, 0.155, 0.225, 0.012, 0.012, 'head', NOSE),
    ],
    { sides: 6, belly: CREAM },
  );
  k.pair((sx) => [
    [s(sx * 0.026, 0.196, 0.135, 0.011, 0.007, 'head', COAT), s(sx * 0.03, 0.212, 0.132, 0.007, 0.005, 'head', BACK)],
    { sides: 4, side: [1, 0, 0] },
  ]);
  // the tail: as big as the animal, carried up over the back in a question mark
  k.tube(
    [
      s(0, 0.12, -0.15, 0.02, 0.02, 'tail', COAT),
      s(0, 0.17, -0.215, 0.04, 0.036, 'tail', TAIL),
      s(0, 0.25, -0.235, 0.052, 0.044, ['tail', 'tail2', 0.5], TAIL),
      s(0, 0.33, -0.21, 0.055, 0.044, 'tail2', TAIL),
      s(0, 0.385, -0.15, 0.04, 0.034, 'tail2', TIP),
    ],
    { sides: 7, cap: 1 },
  );
  k.pair((sx, n) => [
    [
      s(sx * 0.04, 0.1, 0.08, 0.02, 0.024, 'chest', COAT),
      s(sx * 0.042, 0.045, 0.085, 0.013, 0.015, `f${n}1`, COAT),
      s(sx * 0.042, 0.006, 0.1, 0.013, 0.02, `f${n}1`, BACK),
    ],
    { sides: 4 },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.05, 0.11, -0.09, 0.03, 0.045, 'root', COAT),
      s(sx * 0.055, 0.05, -0.08, 0.018, 0.03, `h${n}1`, COAT),
      s(sx * 0.055, 0.008, -0.05, 0.016, 0.04, `h${n}1`, BACK),
    ],
    { sides: 4 },
  ]);
  const G = { walk: 0.5, run: 0.8, knee: 0, kneeRun: 0, bob: 0.006, leap: 0.07, flex: 0.3, sway: 0, neckDown: 0.5, headDown: 0.3, nod: 0 };
  SPECIES.squirrel = {
    kit: k,
    height: 0.5,
    scale: 1.7,
    blob: [0.12, 0.2],
    pose(P, a, time) {
      // it only ever bounds
      const keep = a.gallop;
      a.gallop = sat(a.v / 1.2);
      quadruped(P, a, time, G);
      a.gallop = keep;
      const onTrunk = a.mode === 'trunk';
      // sitting up on its haunches (on the ground only)
      const u = onTrunk ? 0 : sat(a.up);
      P.r('root', -1.0 * u);
      for (const n of ['hl1', 'hr1']) P.r(n, 1.0 * u);
      for (const n of ['fl1', 'fr1']) P.r(n, 0.7 * u);
      P.r('neck', 0.5 * u);
      P.r('head', 0.4 * u);
      P.offset.y += 0.015 * u;
      // tail: flicks when it is wary, streams out behind when it runs or climbs
      const flick = Math.max(0, Math.sin(time * 2.3 + a.id * 1.3) - 0.55) * 2.2 * Math.sin(time * 17);
      const out = Math.max(sat(a.v / 3), onTrunk && a.state !== 'perch' ? 1 : 0);
      P.r('tail', 0.7 * u - 0.75 * out + 0.2 * flick);
      P.r('tail2', -0.85 * out + 0.25 * flick, 0.15 * flick);
    },
  };
}

// --- rabbit --------------------------------------------------------------------------
{
  const COAT = 0x9a7c58;
  const BACK = 0x80643f;
  const CREAM = 0xf6ecd8;
  const WHITE = 0xffffff;
  const EAR = 0xd9b9a0;
  const NOSE = 0x2a1c18;
  const k = new Kit([
    ['root', null, 0, 0.11, -0.1],
    ['chest', 'root', 0, 0.12, 0.04],
    ['neck', 'chest', 0, 0.15, 0.12],
    ['head', 'neck', 0, 0.19, 0.15],
    ['ears', 'head', 0, 0.24, 0.14],
    ['tail', 'root', 0, 0.13, -0.19],
    ['fl1', 'chest', 0.045, 0.09, 0.1], ['fr1', 'chest', -0.045, 0.09, 0.1],
    ['hl1', 'root', 0.065, 0.11, -0.1], ['hr1', 'root', -0.065, 0.11, -0.1],
  ]);
  k.tube(
    [
      s(0, 0.115, -0.19, 0.05, 0.06, 'root', COAT),
      s(0, 0.13, -0.11, 0.085, 0.1, 'root', BACK),
      s(0, 0.125, 0.0, 0.08, 0.09, ['root', 'chest', 0.5], BACK),
      s(0, 0.13, 0.09, 0.06, 0.07, 'chest', COAT),
      s(0, 0.17, 0.14, 0.045, 0.05, ['neck', 'head', 0.5], COAT),
    ],
    { sides: 8, belly: CREAM },
  );
  k.tube(
    [
      s(0, 0.2, 0.12, 0.042, 0.045, 'head', COAT),
      s(0, 0.2, 0.17, 0.05, 0.05, 'head', COAT),
      s(0, 0.185, 0.22, 0.034, 0.034, 'head', COAT),
      s(0, 0.18, 0.25, 0.016, 0.016, 'head', NOSE),
    ],
    { sides: 7, belly: CREAM },
  );
  k.pair((sx) => [
    [
      s(sx * 0.022, 0.235, 0.145, 0.014, 0.008, 'ears', COAT),
      s(sx * 0.03, 0.31, 0.13, 0.024, 0.009, 'ears', EAR),
      s(sx * 0.036, 0.39, 0.115, 0.012, 0.006, 'ears', COAT),
    ],
    { sides: 5, side: [1, 0, 0] },
  ]);
  k.tube([s(0, 0.14, -0.19, 0.035, 0.035, 'tail', WHITE), s(0, 0.155, -0.235, 0.04, 0.04, 'tail', WHITE)], { sides: 6, cap: 1 });
  k.pair((sx, n) => [
    [
      s(sx * 0.045, 0.1, 0.1, 0.022, 0.026, 'chest', COAT),
      s(sx * 0.047, 0.045, 0.105, 0.014, 0.016, `f${n}1`, COAT),
      s(sx * 0.047, 0.006, 0.12, 0.014, 0.022, `f${n}1`, CREAM),
    ],
    { sides: 4 },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.065, 0.12, -0.1, 0.035, 0.06, 'root', COAT),
      s(sx * 0.07, 0.05, -0.08, 0.022, 0.04, `h${n}1`, COAT),
      s(sx * 0.07, 0.008, -0.03, 0.018, 0.06, `h${n}1`, CREAM),
    ],
    { sides: 4 },
  ]);
  const G = { walk: 0.55, run: 0.9, knee: 0, kneeRun: 0, bob: 0.008, leap: 0.14, flex: 0.32, sway: 0, neckDown: 0.55, headDown: 0.35, nod: 0 };
  SPECIES.rabbit = {
    kit: k,
    height: 0.5,
    scale: 1.8,
    blob: [0.14, 0.24],
    pose(P, a, time) {
      const keep = a.gallop;
      a.gallop = Math.max(a.gallop, sat(a.v / 0.8)); // a rabbit hops at any speed
      quadruped(P, a, time, G);
      a.gallop = keep;
      const u = sat(a.up);
      P.r('root', -0.75 * u);
      for (const n of ['hl1', 'hr1']) P.r(n, 0.75 * u);
      for (const n of ['fl1', 'fr1']) P.r(n, 0.5 * u);
      P.r('neck', 0.35 * u);
      P.r('head', 0.3 * u);
      // ears: up when it listens, laid back when it runs, a twitch now and then
      const tw = Math.max(0, Math.sin(time * 1.7 + a.id * 2.1) - 0.8) * 2 * Math.sin(time * 21);
      P.r('ears', -0.9 * sat(a.v / 3) + 0.25 * (1 - u) * (1 - a.head) - 0.3 * a.head + 0.1 * tw, 0, 0.08 * tw);
    },
  };
}

// --- turkey --------------------------------------------------------------------------
{
  const BODY = 0x3f2d1f;
  const BRONZE = 0x7a5530;
  const WING = 0x6e5a40;
  const BAR = 0xc9b592;
  const FAN = 0x5f3d22;
  const TIP = 0xe3c798;
  const HEAD = 0x7fa8c4;
  const WATTLE = 0xd22f25;
  const BEAK = 0xe0c070;
  const LEG = 0xa9776a;
  const k = new Kit([
    ['root', null, 0, 0.5, 0],
    ['neck', 'root', 0, 0.62, 0.2],
    ['head', 'neck', 0, 0.98, 0.3],
    ['tail', 'root', 0, 0.56, -0.28],
    ['wingl', 'root', 0.17, 0.6, 0.05], ['wingr', 'root', -0.17, 0.6, 0.05],
    ['ll1', 'root', 0.09, 0.36, -0.02], ['lr1', 'root', -0.09, 0.36, -0.02],
  ]);
  // a heavy, hump-backed body
  k.tube(
    [
      s(0, 0.54, -0.36, 0.09, 0.1, 'root', BODY),
      s(0, 0.54, -0.22, 0.2, 0.2, 'root', BRONZE),
      s(0, 0.52, 0.0, 0.225, 0.245, 'root', BRONZE),
      s(0, 0.55, 0.17, 0.18, 0.2, 'root', BODY),
      s(0, 0.61, 0.27, 0.09, 0.1, 'root', BODY),
    ],
    { sides: 9 },
  );
  // a long bare neck: red at the throat, blue-grey above
  k.tube(
    [
      s(0, 0.62, 0.24, 0.065, 0.075, 'root', BODY),
      s(0, 0.74, 0.3, 0.036, 0.04, 'neck', WATTLE),
      s(0, 0.88, 0.29, 0.028, 0.03, 'neck', HEAD),
      s(0, 0.99, 0.3, 0.038, 0.04, 'head', HEAD),
      s(0, 0.985, 0.36, 0.025, 0.022, 'head', HEAD),
      s(0, 0.97, 0.42, 0.008, 0.008, 'head', BEAK),
    ],
    { sides: 6 },
  );
  // the wattle: the red that says turkey from across a meadow
  k.tube([s(0, 0.95, 0.345, 0.022, 0.024, 'head', WATTLE), s(0, 0.86, 0.355, 0.026, 0.034, 'head', WATTLE), s(0, 0.79, 0.34, 0.014, 0.018, 'head', WATTLE)], { sides: 5 });
  // the tail: a long wedge carried behind, pale along its edge
  k.tube(
    [
      s(0, 0.56, -0.28, 0.08, 0.06, 'tail', FAN),
      s(0, 0.56, -0.45, 0.17, 0.05, 'tail', FAN),
      s(0, 0.54, -0.62, 0.22, 0.04, 'tail', BRONZE),
      s(0, 0.51, -0.76, 0.24, 0.03, 'tail', FAN),
      s(0, 0.49, -0.84, 0.2, 0.022, 'tail', TIP),
    ],
    { sides: 8, cap: 1.5 },
  );
  k.pair((sx, n) => [
    [
      s(sx * 0.2, 0.62, 0.14, 0.035, 0.07, `wing${n}`, WING),
      s(sx * 0.235, 0.55, -0.02, 0.04, 0.12, `wing${n}`, WING),
      s(sx * 0.22, 0.49, -0.2, 0.035, 0.09, `wing${n}`, BAR),
      s(sx * 0.17, 0.46, -0.33, 0.02, 0.04, `wing${n}`, BAR),
    ],
    { sides: 6, side: [1, 0, 0] },
  ]);
  k.pair((sx, n) => [
    [
      s(sx * 0.09, 0.4, -0.02, 0.06, 0.075, 'root', BODY),
      s(sx * 0.09, 0.27, -0.03, 0.026, 0.03, `l${n}1`, LEG),
      s(sx * 0.09, 0.03, -0.02, 0.019, 0.021, `l${n}1`, LEG),
      s(sx * 0.09, 0.008, 0.03, 0.035, 0.07, `l${n}1`, LEG),
    ],
    { sides: 5, cap: 0.3 },
  ]);
  SPECIES.turkey = {
    kit: k,
    height: 1.05,
    scale: 1.15,
    blob: [0.3, 0.5],
    pose(P, a, time) {
      const sp = a.sp;
      const moving = sat(a.v / (sp.walk * 0.6));
      const run = a.gallop;
      const ph = a.phase * TAU;
      const amp = (0.45 + 0.35 * run) * moving;
      P.r('ll1', -amp * Math.sin(ph));
      P.r('lr1', amp * Math.sin(ph));
      P.offset.y += 0.012 * moving * Math.cos(ph * 2);
      // leaning forward to feed or to run; the legs stay under it
      const lean = 0.2 * run + 0.4 * a.head;
      P.r('root', lean, 0, 0.05 * moving * Math.sin(ph));
      P.r('ll1', -lean);
      P.r('lr1', -lean);
      // the head stays put while the body walks under it, then darts forward: the bird walk
      const dart = moving * (1 - run) * 0.2 * Math.sin(ph * 2);
      const peck = a.head * (0.45 + 0.4 * Math.max(0, Math.sin(time * 3.1 + a.id * 1.9)));
      P.r('neck', dart + peck * 1.3 + 0.55 * run, a.look * 0.6);
      P.r('head', -dart * 0.8 - 0.2 * a.head - 0.5 * run, a.look * 0.5);
      // tail a little raised at ease, straight out when it runs; wings beating in a run
      P.r('tail', 0.3 * (1 - run) - lean * 0.6);
      const flap = run * (0.55 + 0.4 * Math.sin(time * 16 + a.id));
      P.r('wingl', 0, 0, flap); // (about +Z a positive angle swings what hangs below a pivot out toward +X)
      P.r('wingr', 0, 0, -flap);
    },
  };
}

// --- hawk ----------------------------------------------------------------------------
{
  const TOP = 0x6b4a30;
  const UNDER = 0xdcc8a4;
  const DARK = 0x33241a;
  const RUST = 0xc8582a;
  const BEAK = 0xe8c860;
  const k = new Kit([
    ['root', null, 0, 0, 0],
    ['tail', 'root', 0, 0, -0.22],
    ['wl1', 'root', 0.07, 0.02, 0.05], ['wl2', 'wl1', 0.48, 0.02, 0.03],
    ['wr1', 'root', -0.07, 0.02, 0.05], ['wr2', 'wr1', -0.48, 0.02, 0.03],
  ]);
  k.tube(
    [
      s(0, 0, -0.24, 0.05, 0.045, 'root', TOP),
      s(0, 0, -0.08, 0.085, 0.075, 'root', TOP),
      s(0, 0.005, 0.1, 0.08, 0.07, 'root', TOP),
      s(0, 0.02, 0.22, 0.055, 0.055, 'root', TOP),
      s(0, 0.015, 0.29, 0.03, 0.03, 'root', BEAK),
    ],
    { sides: 7, belly: UNDER },
  );
  k.tube(
    [
      s(0, 0, -0.22, 0.06, 0.012, 'tail', RUST),
      s(0, 0, -0.36, 0.12, 0.01, 'tail', RUST),
      s(0, 0, -0.5, 0.17, 0.008, 'tail', RUST),
    ],
    { sides: 6, cap: 2 },
  );
  // broad wings, fingers of dark feathers at the tips, pale underneath with a dark trailing edge
  k.pair((sx, n) => [
    [
      s(sx * 0.06, 0.02, 0.04, 0.17, 0.02, `w${n}1`, TOP),
      s(sx * 0.3, 0.025, 0.05, 0.2, 0.015, `w${n}1`, TOP),
      s(sx * 0.48, 0.025, 0.04, 0.2, 0.012, [`w${n}1`, `w${n}2`, 0.5], TOP),
      s(sx * 0.72, 0.02, 0.0, 0.18, 0.01, `w${n}2`, TOP),
      s(sx * 0.9, 0.02, -0.05, 0.13, 0.008, `w${n}2`, DARK),
      s(sx * 0.98, 0.02, -0.09, 0.07, 0.006, `w${n}2`, DARK),
    ],
    { sides: 6, belly: UNDER, cap: 2 },
  ]);
  SPECIES.hawk = {
    kit: k,
    height: 0.4,
    tall: 1.2, // (its wings: what the culling sphere has to hold)
    scale: 1.7,
    blob: null,
    pose(P, a, time) {
      // gliding with the wings held in a shallow V; a few deep beats now and then
      const beat = a.flap * Math.sin(a.phase * TAU);
      const lift = 0.2 + 0.05 * Math.sin(time * 0.7 + a.id) + 0.5 * beat;
      P.r('wl1', 0, 0, lift);
      P.r('wr1', 0, 0, -lift);
      P.r('wl2', 0, 0, 0.1 + 0.35 * a.flap * Math.sin(a.phase * TAU - 0.9));
      P.r('wr2', 0, 0, -0.1 - 0.35 * a.flap * Math.sin(a.phase * TAU - 0.9));
      P.r('tail', 0.05 * Math.sin(time * 0.9), 0.12 * Math.sin(time * 0.5 + a.id));
    },
  };
}

// --- Bigfoot -------------------------------------------------------------------------
// (the owner: "Add bigfoot as an animal") The rare one, seen a few times in 40 km: a tall,
// long-armed, shaggy dark-brown figure, broad in the shoulder, a heavy brow and a pointed crown,
// a lighter leathery face with a friendly look, striding on two legs with a long arm swing.
// Built only when one is about to be seen (LAZY: wildlife.js asks for it, and drops it after).
const LAZY = {
  bigfoot() {
    const COAT = 0x4e3b2b;
    const BACK = 0x3f2f23;
    const TIP = 0x6e5641; // (grizzled ends of the shag: what breaks up the outline)
    const DARK = 0x2c2119;
    const FACE = 0x8f7a66;
    const SKIN = 0x4f4037; // palms and soles
    const EYE = 0xf2ead8;
    const k = new Kit([
      ['root', null, 0, 0.98, 0],
      ['chest', 'root', 0, 1.24, 0.0],
      ['neck', 'chest', 0, 1.82, 0.08],
      ['head', 'neck', 0, 1.92, 0.12],
      ['al1', 'chest', 0.4, 1.74, 0.03], ['al2', 'al1', 0.49, 1.28, 0.06],
      ['ar1', 'chest', -0.4, 1.74, 0.03], ['ar2', 'ar1', -0.49, 1.28, 0.06],
      ['ll1', 'root', 0.17, 0.94, 0.0], ['ll2', 'll1', 0.18, 0.5, 0.04],
      ['lr1', 'root', -0.17, 0.94, 0.0], ['lr2', 'lr1', -0.18, 0.5, 0.04],
    ]);
    // a tuft of shag: a short cone from (x, y, z) along (dx, dy, dz)
    const tuft = (x, y, z, dx, dy, dz, r, bone, color = TIP) =>
      k.tube([s(x, y, z, r, r, bone, color), s(x + dx, y + dy, z + dz, r * 0.2, r * 0.2, bone, color)], { sides: 4, cap: 0.3 });
    // the trunk: a barrel, broadest at the shoulders, hunched over at the top
    k.tube(
      [
        s(0, 0.84, -0.02, 0.2, 0.17, 'root', DARK),
        s(0, 0.98, -0.04, 0.29, 0.23, 'root', COAT),
        s(0, 1.2, -0.02, 0.33, 0.27, ['root', 'chest', 0.5], COAT),
        s(0, 1.44, 0.0, 0.38, 0.29, 'chest', BACK),
        s(0, 1.64, -0.03, 0.45, 0.29, 'chest', COAT),
        s(0, 1.78, -0.01, 0.4, 0.26, 'chest', COAT),
        s(0, 1.87, 0.05, 0.2, 0.18, ['chest', 'neck', 0.5], COAT),
      ],
      { sides: 10 },
    );
    // the head: sat low on the shoulders, a pointed crown, a heavy brow over a lighter face
    k.tube(
      [
        s(0, 1.84, 0.1, 0.17, 0.17, 'head', COAT),
        s(0, 1.95, 0.12, 0.19, 0.19, 'head', COAT),
        s(0, 2.06, 0.1, 0.18, 0.18, 'head', COAT),
        s(0, 2.17, 0.05, 0.13, 0.14, 'head', BACK),
        s(0, 2.27, -0.01, 0.05, 0.06, 'head', BACK),
      ],
      { sides: 9 },
    );
    k.tube(
      [
        s(0, 1.97, 0.2, 0.14, 0.12, 'head', FACE),
        s(0, 1.95, 0.27, 0.12, 0.09, 'head', FACE),
        s(0, 1.92, 0.31, 0.09, 0.06, 'head', FACE),
      ],
      { sides: 8, side: [1, 0, 0] },
    );
    k.tube([s(0, 1.985, 0.315, 0.042, 0.035, 'head', DARK), s(0, 1.975, 0.35, 0.036, 0.028, 'head', DARK)], { sides: 6, cap: 1 }); // nose
    k.tube(
      [
        s(-0.16, 2.06, 0.2, 0.04, 0.045, 'head', BACK),
        s(-0.06, 2.08, 0.29, 0.05, 0.05, 'head', DARK),
        s(0.06, 2.08, 0.29, 0.05, 0.05, 'head', DARK),
        s(0.16, 2.06, 0.2, 0.04, 0.045, 'head', BACK),
      ],
      { sides: 6, side: [0, 0, 1] },
    ); // the brow
    k.pair((sx) => [[s(sx * 0.068, 2.03, 0.285, 0.03, 0.026, 'head', EYE), s(sx * 0.068, 2.03, 0.305, 0.02, 0.018, 'head', DARK)], { sides: 6, cap: 1 }]);
    // cheek whiskers and a shaggy ruff round the face
    for (const sx of [1, -1]) {
      tuft(sx * 0.15, 1.95, 0.17, sx * 0.08, -0.1, 0.0, 0.05, 'head', COAT);
      tuft(sx * 0.13, 1.88, 0.15, sx * 0.05, -0.13, 0.02, 0.05, 'head', COAT);
    }
    // long arms, hands down by the knees, shaggy on the forearm
    k.pair((sx, n) => [
      [
        s(sx * 0.37, 1.76, 0.02, 0.16, 0.17, 'chest', COAT),
        s(sx * 0.44, 1.52, 0.04, 0.13, 0.13, `a${n}1`, COAT),
        s(sx * 0.49, 1.28, 0.06, 0.11, 0.11, [`a${n}1`, `a${n}2`, 0.5], COAT),
        s(sx * 0.52, 1.04, 0.08, 0.115, 0.105, `a${n}2`, COAT),
        s(sx * 0.53, 0.84, 0.1, 0.085, 0.08, `a${n}2`, COAT),
        s(sx * 0.53, 0.72, 0.11, 0.08, 0.055, `a${n}2`, SKIN),
        s(sx * 0.525, 0.6, 0.11, 0.06, 0.04, `a${n}2`, SKIN),
      ],
      { sides: 7 },
    ]);
    // thick legs, big flat feet
    k.pair((sx, n) => [
      [
        s(sx * 0.16, 0.98, 0.0, 0.17, 0.18, 'root', COAT),
        s(sx * 0.18, 0.76, 0.02, 0.15, 0.16, `l${n}1`, COAT),
        s(sx * 0.18, 0.5, 0.04, 0.12, 0.13, [`l${n}1`, `l${n}2`, 0.5], BACK),
        s(sx * 0.18, 0.3, 0.01, 0.12, 0.125, `l${n}2`, COAT),
        s(sx * 0.18, 0.12, -0.02, 0.085, 0.085, `l${n}2`, BACK),
      ],
      { sides: 7 },
    ]);
    k.pair((sx, n) => [[s(sx * 0.18, 0.045, -0.11, 0.08, 0.045, `l${n}2`, SKIN), s(sx * 0.185, 0.045, 0.08, 0.095, 0.045, `l${n}2`, SKIN), s(sx * 0.19, 0.04, 0.22, 0.085, 0.04, `l${n}2`, DARK)], { sides: 6, cap: 0.4 }]);
    // the shag: tufts hanging off the shoulders, the back, the flanks, the arms and the legs
    for (const sx of [1, -1]) {
      const n = sx > 0 ? 'l' : 'r';
      for (const [y, out] of [[1.8, 0.4], [1.62, 0.46], [1.42, 0.4], [1.2, 0.35]]) {
        tuft(sx * out, y, -0.08, sx * 0.07, -0.16, -0.05, 0.07, 'chest');
        tuft(sx * out * 0.55, y + 0.02, -0.24, sx * 0.03, -0.17, -0.07, 0.08, 'chest', y > 1.5 ? TIP : COAT);
      }
      tuft(sx * 0.2, 1.02, -0.18, sx * 0.04, -0.18, -0.05, 0.08, 'root', COAT);
      for (const [y, x, b] of [[1.6, 0.47, `a${n}1`], [1.4, 0.5, `a${n}1`], [1.12, 0.56, `a${n}2`], [0.98, 0.58, `a${n}2`], [0.86, 0.57, `a${n}2`]]) {
        tuft(sx * x, y, -0.02, sx * 0.05, -0.12, -0.04, 0.06, b, COAT); // (coat-coloured: at sunset the pale ends lit up along the arm like spines)
      }
      for (const [y, b] of [[0.82, `l${n}1`], [0.64, `l${n}1`], [0.36, `l${n}2`], [0.22, `l${n}2`]]) {
        tuft(sx * 0.3, y, -0.02, sx * 0.05, -0.12, -0.03, 0.06, b, COAT);
        tuft(sx * 0.18, y, -0.13, 0, -0.14, -0.06, 0.06, b, COAT);
      }
    }
    for (const y of [1.7, 1.45, 1.2]) tuft(0, y, -0.28, 0, -0.18, -0.06, 0.09, 'chest', y > 1.5 ? TIP : COAT);
    tuft(0, 2.25, -0.02, 0, 0.06, -0.08, 0.045, 'head', BACK); // the crown's tip
    return {
      kit: k,
      height: 2.3,
      scale: 1.02,
      blob: [0.4, 0.4],
      pose(P, a, time) {
        // a long, rolling stride: the knee kept bent, the arms swinging wide and late
        const sp = a.sp;
        const moving = sat(a.v / (sp.walk * 0.5));
        const g = a.gallop;
        const ph = a.phase * TAU;
        const amp = moving * (0.42 + 0.22 * g);
        const sw = Math.sin(ph);
        P.r('ll1', -amp * sw - 0.08 * moving);
        P.r('lr1', amp * sw - 0.08 * moving);
        P.r('ll2', moving * (0.25 + 0.55 * Math.max(0, Math.cos(ph))));
        P.r('lr2', moving * (0.25 + 0.55 * Math.max(0, -Math.cos(ph))));
        P.r('al1', amp * 0.9 * Math.sin(ph - 0.3), 0, 0.08);
        P.r('ar1', -amp * 0.9 * Math.sin(ph - 0.3), 0, -0.08);
        P.r('al2', -0.15 - 0.25 * moving * Math.max(0, -Math.sin(ph - 0.3)));
        P.r('ar2', -0.15 - 0.25 * moving * Math.max(0, Math.sin(ph - 0.3)));
        // leaning into it, the body rolling over each stride; a slow sway and breathing standing still
        const still = 1 - moving;
        P.r('root', 0.1 * moving + 0.08 * g, 0.12 * amp * sw, 0.05 * amp * Math.cos(ph) + 0.025 * still * Math.sin(time * 0.6 + a.id));
        P.r('chest', 0.06 + 0.02 * still * Math.sin(time * 1.3 + a.id), -0.18 * amp * sw);
        P.offset.y += -0.03 * moving + 0.035 * amp * Math.cos(ph * 2) - 0.04 * moving;
        // the head: looks about, and back over the shoulder at you (the body turns with it a little)
        P.r('chest', 0, a.look * 0.35);
        P.r('neck', -0.08, a.look * 0.35);
        P.r('head', 0.04, a.look * 0.3);
      },
    };
  },
};

function finish(name, d) {
  if (d.kit.bones.length > MAX_BONES) throw new Error(name + ': too many bones');
  const pose = new Pose(d.kit);
  return {
    name,
    geometry: d.kit.build(),
    pose,
    bones: d.kit.bones.length,
    height: d.height,
    tall: d.tall || d.height,
    scale: d.scale || 1,
    blob: d.blob,
    /** Pose animal `a` (a fauna.js record) at game time `time` and write its skinning matrices. */
    apply(a, time, array, at) {
      pose.reset();
      d.pose(pose, a, time);
      pose.write(array, at);
    },
  };
}

/** Per species: { geometry, pose: Pose, height, scale, blob: [half width, half length] | null, apply(a, time) }. Not the LAZY ones. */
export function buildCritters() {
  const out = {};
  for (const [name, d] of Object.entries(SPECIES)) out[name] = finish(name, d);
  return out;
}

/** The species that are built only when one is about to be seen (Bigfoot). */
export const LAZY_CRITTERS = Object.keys(LAZY);
/** Build one LAZY species' model (the same shape as buildCritters' entries). */
export const buildCritter = (name) => finish(name, LAZY[name]());
