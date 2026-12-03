// The storybook's riders and boards (docs/features/style-storybook.md).
//
// A rider is a painted doll: a big head, chunky tapering limbs, mitten hands, fat shoes with dark
// soles, each character told apart by what the chase camera sees: the hat or hair, the colours, the
// pack. It is a "skin" in rider.js's sense ({ object, dims, apply(J, head, feet) }), so the pose solver,
// the goofy stance, the idle motion and the ragdoll drive it as they drive a downloaded character; its
// proportions are the mannequin's, so every pose is one the solver already makes. Nothing is downloaded.
// The owner's decisions about each character are kept: Rootbeer's race plate 51 and HowLau's 59 on the
// LEFT thigh, Pixie's own spiky violet hair, dark soles, the guard colour per character.
//
// A board is the same outline in fewer, rounder pieces: a fat tyre with blocks of tread (so its spin
// reads), two foot pads, coloured rail guards and bumpers (the Workshop's colours), a light bar at
// each end. It carries the same userData (tilt, wheel, guardMat, bumperMat) as rider/board.js makes.

import * as THREE from 'three';
import { WHEEL_R, PAD_TOP } from '../rider/dims.js';
import { MANNEQUIN_DIMS } from '../rider/rider.js';
import { TIME } from '../timeofday.js';
import { INK, hex, blob, tube, tint, merge, place, crate, mulc, mixc, paintMaterial, canvasTexture } from './paint.js';

const SKIN = { fair: hex('#f0c8a4'), tan: hex('#d9a47c'), brown: hex('#a9744f') };
// What each character wears. Colours are display colours (hex); `fore` / `shin` list bands along the limb [share, colour].
const LOOKS = {
  rootbeer: { skin: SKIN.tan, top: '#2b2b33', upper: 'skin', fore: [[0.25, 'skin'], [0.75, '#2b2b33'], [1, '#c8423a']], thigh: '#b9bcc4', shin: [[0.3, '#26262c'], [0.72, 'skin'], [1, '#f2efe6']], shoe: '#2c3a66', hat: 'skate', hatColor: '#2a2a30', beard: '#e4e2dc', plate: '51', pack: null },
  howlau: { skin: SKIN.tan, top: '#5a5d68', upper: '#5a5d68', fore: [[1, '#26262c']], thigh: '#2f3d66', shin: [[0.28, '#26262c'], [0.75, 'skin'], [1, '#26262c']], shoe: '#232a44', hat: 'skate', hatColor: '#f0eee8', hair: '#1c1a1c', plate: '59', crest: '#c8423a', pack: null },
  michelle: { skin: SKIN.brown, top: '#f08a6a', upper: 'skin', fore: [[1, 'skin']], thigh: '#3f8f8a', shin: [[1, '#3f8f8a']], shoe: '#f2efe6', hat: 'puffs', hair: '#3a2420', pack: null },
  pixie: { skin: SKIN.fair, top: '#f6f2ea', upper: '#f6f2ea', fore: [[1, 'skin']], thigh: '#ee4f9a', shin: [[0.3, '#f6f2ea'], [1, '#ee4f9a']], shoe: '#8a6fc4', hat: 'pixie', hair: '#8a4fd8', phones: '#8fe0c0', pack: null },
  trooper: { skin: SKIN.fair, top: '#5f7a48', upper: '#5f7a48', fore: [[0.8, '#5f7a48'], [1, '#3a3a30']], thigh: '#4f663c', shin: [[0.55, '#4f663c'], [1, '#3a3028']], shoe: '#3a3028', hat: 'army', hatColor: '#4f663c', pack: '#6a6a48' },
  gent: { skin: SKIN.fair, top: '#8a6a44', upper: '#8a6a44', fore: [[0.85, '#8a6a44'], [1, '#f2efe6']], thigh: '#d8ccb0', shin: [[1, '#d8ccb0']], shoe: '#5a3a26', hat: 'bowler', hatColor: '#3a3032', moustache: '#6a4a30', bow: '#c8423a', pack: null },
  bolt: { skin: hex('#f4f4f0'), top: '#f4f4f0', upper: '#f4f4f0', fore: [[0.12, '#3aa0ff'], [1, '#f4f4f0']], thigh: '#f4f4f0', shin: [[0.14, '#3aa0ff'], [1, '#f4f4f0']], shoe: '#d0d4dc', hat: 'robot', hatColor: '#f4f4f0', glow: '#3aa0ff', pack: null },
  ranger: { skin: SKIN.fair, top: '#c8423a', check: '#3a2a2c', upper: '#c8423a', fore: [[1, '#c8423a']], thigh: '#c8b47c', shin: [[0.6, '#c8b47c'], [1, '#6a4630']], shoe: '#6a4630', hat: 'campaign', hatColor: '#b08a54', hair: '#6a4630', pack: '#d0a040', roll: '#4a7fc0' },
  mannequin: { skin: SKIN.tan, top: '#e0703a', upper: '#e0703a', fore: [[1, '#e0703a']], thigh: '#3f4a66', shin: [[1, '#3f4a66']], shoe: '#2a2a30', hat: 'skate', hatColor: '#f0eee8', pack: '#3a3e46' },
};
const SOLE = hex('#3a302c'); // dark gum rubber (the owner: soles are dark, not white)

// A material of its own per doll (one program between them: the same cache key). rider.js fades a newly arrived
// character in through its materials' emissive, and main.js disposes a doll's materials when it is dropped:
// shared, one doll's arrival would glow on every rider and one doll's going would take the others' with it.
const paint = () => paintMaterial({ edge: 0.5, dab: 0.1, dabScale: 9, key: 'doll' });
/** A race plate: a white card with a checkered edge and the number, as the characters wear on the left thigh. */
function plateMaterial(text) {
  const map = canvasTexture(64, (g, s) => {
    g.fillStyle = '#fbf7ee';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#26262c';
    for (let i = 0; i < 8; i++) if (i % 2 === 0) { g.fillRect(i * 8, 0, 8, 8); g.fillRect((i + 1) * 8 % 64, s - 8, 8, 8); }
    g.font = 'bold 40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, s / 2, s / 2 + 3);
  });
  return new THREE.MeshLambertMaterial({ map }); // (its own: disposed with its doll, map and all)
}

const _a = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3();
const _m = new THREE.Matrix4();
/** Lay a part from a to b (its +y), its +z turned as near `fwd` as a limb pointing that way can. */
function aim(mesh, a, b, fwd, len0) {
  _y.subVectors(b, a);
  const len = _y.length() || 1e-6;
  _y.multiplyScalar(1 / len);
  _z.copy(fwd).addScaledVector(_y, -fwd.dot(_y));
  if (_z.lengthSq() < 1e-4) _z.set(_y.y, -_y.x, 0); // (pointing straight along it: any side will do)
  _z.normalize();
  _x.crossVectors(_y, _z);
  mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  mesh.position.copy(a);
  mesh.scale.set(1, len / len0, 1);
}

export class Doll {
  /** @param name a rider id (main.js): its look, or the mannequin's */
  constructor(name) {
    const L = LOOKS[name] || LOOKS.mannequin;
    const D = (this.dims = { ...MANNEQUIN_DIMS });
    this.object = new THREE.Group();
    this.object.name = 'doll:' + name;
    const col = (c) => (c === 'skin' ? L.skin : Array.isArray(c) ? c : hex(c));
    const bands = (list) => (t) => col(list.find((b) => t <= b[0] + 1e-6)?.[1] ?? list[list.length - 1][1]);
    const mat = paint();
    const mesh = (geo) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false; // (posed far from where it was built)
      this.object.add(m);
      return m;
    };
    /** A limb from the origin up +y for `len`: a tapering tube, round at both ends, coloured along it; a ball at the far joint. */
    const limb = (len, r0, r1, colorAt, extra = []) => {
      const N = 6;
      const pts = [[0, -r0 * 0.55, 0]];
      const radii = [r0 * 0.55];
      const cols = [colorAt(0)];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push([0, len * t, 0]);
        radii.push((r0 + (r1 - r0) * t) * (1 + 0.1 * Math.sin(t * Math.PI))); // (a little muscle in the middle)
        cols.push(colorAt(t));
      }
      pts.push([0, len + r1 * 0.6, 0]);
      radii.push(r1 * 0.5);
      cols.push(colorAt(1));
      return merge([tube(pts, radii, 8, { color: (i) => mulc(cols[i], 0.94 + 0.12 * (i % 2)), capStart: true }), ...extra]);
    };
    const top = col(L.top);
    const thighC = col(L.thigh);

    // legs
    this.thigh = [0, 1].map(() => mesh(limb(D.thigh, 0.105, 0.08, () => thighC)));
    this.shin = [0, 1].map(() => mesh(limb(D.shin, 0.078, 0.06, bands(L.shin))));
    if (L.plate) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), plateMaterial(L.plate));
      p.position.set(0, D.thigh * 0.45, 0.108);
      this.thigh[0].add(p); // (the LEFT thigh, on its front)
    }
    // arms: upper arm with the shoulder's ball, forearm with a mitten at its end
    this.upper = [0, 1].map(() => mesh(limb(D.upper, 0.072, 0.058, () => col(L.upper), [place(tint(blob(0.08, 0.075, 0.08, 1, 5, { lump: 0.05 }), col(L.upper)), 0, 0, 0)])));
    this.fore = [0, 1].map(() => mesh(limb(D.fore, 0.058, 0.046, bands(L.fore), [place(tint(blob(0.058, 0.07, 0.05, 1, 7, { lump: 0.08 }), L.glow ? hex(L.glow) : L.skin), 0, D.fore + 0.045, 0)])));
    // shoes: fat, round, on a dark sole (local +z the toes, the sole on y = 0)
    const shoeC = col(L.shoe);
    this.foot = [0, 1].map(() =>
      mesh(
        merge([
          place(tint(blob(0.07, 0.062, 0.155, 1, 11, { lump: 0.1, flatBottom: -0.45 }), (x, y, z) => mulc(shoeC, 0.85 + 0.3 * Math.max(0, z * 4))), 0, 0.058, 0.045),
          place(tint(blob(0.062, 0.06, 0.07, 1, 12, { lump: 0.05 }), mulc(shoeC, 0.85)), 0, 0.1, -0.04),
          place(crate(0.132, 0.026, 0.31, SOLE, { pinch: 0.12, wob: 0 }), 0, 0.013, 0.045),
        ]),
      ),
    );
    // hips and torso (origin at the pelvis, +y up the spine, +z forward)
    this.hips = mesh(place(tint(blob(0.185, 0.13, 0.15, 2, 21, { lump: 0.06 }), thighC), 0, -0.01, 0));
    const chest = [];
    const prof = [[-0.03, 0.135], [0.08, 0.15], [0.2, 0.165], [0.33, 0.185], [0.42, 0.17], [0.49, 0.1]];
    const check = L.check ? col(L.check) : null;
    chest.push(place(tube(prof.map((p) => [0, p[0], 0]), prof.map((p) => p[1]), 10, { color: (i, k) => (check && (i + k) % 2 ? mixc(top, check, 0.55) : mulc(top, 0.92 + 0.1 * (i % 2))), capStart: true }), 0, 0, 0, 0, 0, 0, [1.18, 1, 0.8]));
    if (L.pack) chest.push(place(tint(blob(0.13, 0.17, 0.085, 1, 31, { lump: 0.1 }), col(L.pack)), 0, 0.27, -0.16));
    if (L.roll) chest.push(place(tube([[-0.16, 0.47, -0.15], [0.16, 0.47, -0.15]], 0.055, 7, { color: col(L.roll), capStart: true }), 0, 0, 0));
    if (L.crest) chest.push(place(tint(new THREE.CircleGeometry(0.035, 8), col(L.crest)), 0.07, 0.36, 0.14));
    if (L.bow) chest.push(place(tint(blob(0.05, 0.022, 0.02, 0, 33), col(L.bow)), 0, 0.46, 0.105));
    this.torso = mesh(merge(chest));

    // head (origin at its centre, +z the face): big, with two ink dots for eyes
    const head = [];
    const R = 0.128;
    const face = L.hat === 'robot' ? col(L.hatColor) : L.skin;
    head.push(tint(blob(R * 0.95, R * 1.05, R, 2, 41, { lump: 0.03, rough: 0.01 }), (x, y) => mulc(face, 0.9 + 0.15 * (y / R + 0.5))));
    head.push(place(tube([[0, -0.19, -0.01], [0, -0.06, 0]], [0.05, 0.05], 7, { color: face, open: true }), 0, 0, 0)); // neck
    if (L.hat === 'robot') head.push(place(crate(0.2, 0.05, 0.08, hex(L.glow), { wob: 0, pinch: 0.2 }), 0, 0.015, 0.085));
    else {
      for (const sx of [-1, 1]) head.push(place(tint(blob(0.016, 0.022, 0.012, 0, 43), mulc(INK.ink, 0.5)), sx * 0.045, 0.01, R * 0.97));
      head.push(place(tint(blob(0.02, 0.018, 0.022, 0, 44), mulc(face, 0.88)), 0, -0.025, R * 1.0)); // nose
    }
    const hatC = L.hatColor ? col(L.hatColor) : null;
    const dome = (r, squash, cut, color) => {
      // the upper part of a ball: a shell over the skull
      const g = new THREE.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI * cut);
      g.scale(1, squash, 1.06);
      return tint(g, (x, y) => mulc(color, 0.85 + 0.25 * Math.max(0, y / r)));
    };
    if (L.hat === 'skate' || L.hat === 'army') {
      head.push(place(dome(R * 1.13, 1.0, 0.54, hatC), 0, 0.012, -0.004, -0.1));
      head.push(place(crate(0.17, 0.014, 0.07, mulc(hatC, 0.8), { wob: 0, pinch: 0.3 }), 0, 0.03, R * 1.02, 0.16)); // the visor's lip
      if (L.hat === 'army') head.push(place(tint(new THREE.TorusGeometry(R * 1.12, 0.012, 5, 14), mulc(hatC, 0.7)), 0, 0.0, -0.004, Math.PI / 2 - 0.1));
    } else if (L.hat === 'campaign') {
      head.push(place(tint(new THREE.CylinderGeometry(0.24, 0.25, 0.016, 14), hatC), 0, 0.075, 0, -0.06));
      head.push(place(tint(new THREE.CylinderGeometry(0.075, 0.115, 0.13, 10), (x, y) => mulc(hatC, 0.9 + 0.5 * y)), 0, 0.145, 0, -0.06));
      head.push(place(tint(new THREE.CylinderGeometry(0.118, 0.118, 0.026, 10), mulc(INK.ink, 0.7)), 0, 0.094, 0, -0.06));
    } else if (L.hat === 'bowler') {
      head.push(place(dome(R * 1.02, 1.05, 0.5, hatC), 0, 0.06, 0));
      head.push(place(tint(new THREE.TorusGeometry(R * 1.2, 0.022, 5, 14), mulc(hatC, 0.85)), 0, 0.065, 0, Math.PI / 2));
    }
    if (L.hair && L.hat !== 'pixie' && L.hat !== 'puffs') head.push(place(dome(R * 1.04, 1.02, 0.62, col(L.hair)), 0, -0.004, -0.02, -0.5)); // hair under the hat, down the back of the head
    if (L.hat === 'puffs') {
      head.push(place(dome(R * 1.05, 1.04, 0.5, col(L.hair)), 0, 0.0, -0.014, -0.3));
      for (const sx of [-1, 1]) head.push(place(tint(blob(0.075, 0.075, 0.075, 1, 45 + sx, { lump: 0.25 }), col(L.hair)), sx * 0.115, 0.115, -0.03));
    }
    if (L.hat === 'pixie') {
      // Pixie's own hair: a choppy, spiky violet crop, a fringe swept to her left
      const dark = mulc(col(L.hair), 0.6);
      head.push(place(dome(R * 1.05, 1.03, 0.52, dark), 0, 0.0, -0.012, -0.3));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283 + (i % 3) * 0.2;
        const up = 0.35 + 0.6 * ((i * 7) % 5) / 4;
        const r = R * (0.3 + 0.62 * (1 - up));
        const bx = Math.cos(a) * r, bz = Math.sin(a) * r - 0.012, by = R * (0.55 + 0.45 * up);
        const lenS = 0.05 + 0.04 * ((i * 3) % 4) / 3;
        head.push(tube([[bx, by, bz], [bx * 1.35 + 0.02, by + lenS, bz * 1.35]], [0.026, 0.002], 4, { color: (k) => (k ? mixc(col(L.hair), INK.white, 0.3) : dark) }));
      }
      head.push(tube([[-0.02, R * 0.95, R * 0.7], [0.07, R * 0.7, R * 1.02], [0.12, R * 0.45, R * 0.85]], [0.035, 0.03, 0.004], 5, { color: col(L.hair) }));
    }
    if (L.phones) {
      const pc = col(L.phones);
      head.push(place(tint(new THREE.TorusGeometry(R * 1.12, 0.012, 5, 12, Math.PI), pc), 0, 0.01, 0, 0, 0, 0));
      for (const sx of [-1, 1]) head.push(place(tint(blob(0.03, 0.045, 0.045, 0, 47), pc), sx * R * 1.08, 0.0, 0));
      for (const sx of [-1, 1]) head.push(place(tint(new THREE.RingGeometry(0.022, 0.034, 8), pc), sx * 0.048, 0.012, R * 1.0));
    }
    if (L.beard) head.push(place(tint(blob(0.085, 0.06, 0.05, 1, 49, { lump: 0.1 }), col(L.beard)), 0, -0.075, R * 0.62));
    if (L.moustache) head.push(place(tube([[-0.07, -0.035, R * 0.9], [-0.03, -0.05, R * 1.0], [0.03, -0.05, R * 1.0], [0.07, -0.035, R * 0.9]], [0.004, 0.016, 0.016, 0.004], 4, { color: col(L.moustache) }), 0, 0, 0));
    this.head = mesh(merge(head));
  }

  /** Pose it from the solved joints (rider.js _place): J in the rider's frame, the head's axes, the feet's turns. */
  apply(J, head, feet) {
    // forward at the pelvis and at the chest: square to the spine and to each one's right
    _f.copy(J.rP).cross(J.spine).normalize().negate();
    _g.copy(J.rC).cross(J.spine).normalize().negate();
    const D = this.dims;
    const S = ['L', 'R'];
    for (let i = 0; i < 2; i++) {
      const s = S[i];
      aim(this.thigh[i], J['hip' + s], J['knee' + s], _f, D.thigh);
      aim(this.shin[i], J['knee' + s], J['ank' + s], _f, D.shin);
      aim(this.upper[i], J['sh' + s], J['el' + s], _g, D.upper);
      aim(this.fore[i], J['el' + s], J['ha' + s], _g, D.fore);
      this.foot[i].quaternion.copy(feet[i]);
      this.foot[i].position.copy(i === 0 ? J.ankL : J.ankR).addScaledVector(_a.set(0, 1, 0).applyQuaternion(feet[i]), -D.ankleH);
    }
    _x.crossVectors(J.spine, _f).normalize();
    this.hips.quaternion.setFromRotationMatrix(_m.makeBasis(_x, J.spine, _f));
    this.hips.position.copy(J.pelvis);
    _x.crossVectors(J.spine, _g).normalize();
    this.torso.quaternion.setFromRotationMatrix(_m.makeBasis(_x, J.spine, _g));
    this.torso.position.copy(J.pelvis);
    this.head.quaternion.setFromRotationMatrix(_m.makeBasis(J.hx, head.y, head.z));
    this.head.position.copy(J.head);
  }
}

// --- the board ----------------------------------------------------------------------------------
const FOOT_Y = PAD_TOP - WHEEL_R + 0.0027; // pad top over the feet (rider/board.js)
const KICK = 0.045;

/** A storybook board: the same userData as rider/board.js makeBoard ({ tilt, wheel, guardMat, bumperMat }). */
export function storybookBoard(opts = {}) {
  const ledK = opts.led ?? TIME.led;
  const board = new THREE.Group();
  board.name = 'board';
  const tilt = new THREE.Group();
  tilt.position.y = WHEEL_R;
  board.add(tilt);
  const body = paintMaterial({ edge: 0.45, dab: 0.08, dabScale: 12, key: 'board' });
  const guardMat = paintMaterial({ color: 0x9aa0a6, vertexColors: false, edge: 0.4, dab: 0.06, dabScale: 12, key: 'guard' });
  const bumperMat = paintMaterial({ color: 0x141518, vertexColors: false, edge: 0.4, dab: 0.06, dabScale: 12, key: 'guard' });
  const add = (parent, geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // the wheel: a fat tyre, blocks of tread in two greys round it, a pale hub with five dark holes
  const wheel = new THREE.Group();
  const tyre = hex('#3a3642');
  const SIDES = 14;
  const prof = [[-0.082, 0.085], [-0.08, 0.125], [-0.05, WHEEL_R], [0.05, WHEEL_R], [0.08, 0.125], [0.082, 0.085]];
  const parts = [tube(prof.map((p) => [p[0], 0, 0]), prof.map((p) => p[1]), SIDES, { color: (i, k) => mulc(tyre, (i === 2 || i === 3) && k % 2 ? 1.5 : 0.9), open: true })];
  for (const sx of [-1, 1]) {
    parts.push(place(tint(new THREE.CircleGeometry(0.09, 10), hex('#c9c4cf')), sx * 0.083, 0, 0, 0, sx * Math.PI / 2, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(place(tint(new THREE.CircleGeometry(0.017, 6), mulc(tyre, 0.7)), sx * 0.0845, Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0, sx * Math.PI / 2, 0));
    }
  }
  add(wheel, merge(parts), body);
  tilt.add(wheel);

  // the deck: two pads kicked up a touch, the frame between them, a housing under each
  const deck = [];
  const pad = hex('#4a4652');
  for (const sz of [-1, 1]) {
    const zc = sz * 0.262;
    const top = FOOT_Y + (0.262 - 0.15) * KICK;
    deck.push(place(crate(0.236, 0.024, 0.228, (x, y) => mulc(pad, y > 0 ? 1.1 : 0.75), { pinch: 0.1, wob: 0, seed: 3 }), 0, top - 0.012, zc, -sz * KICK));
    deck.push(place(crate(0.2, 0.004, 0.19, mulc(pad, 0.72), { pinch: 0.1, wob: 0 }), 0, top + 0.001, zc, -sz * KICK)); // the grip's darker patch
  }
  add(tilt, merge(deck), body);
  const guards = [];
  for (const sx of [-1, 1]) guards.push(place(crate(0.016, 0.05, 0.78, [1, 1, 1], { pinch: 0.3, wob: 0 }), sx * 0.119, 0.02, 0));
  add(tilt, merge(guards), guardMat);
  const bump = [];
  for (const sz of [-1, 1]) {
    bump.push(place(crate(0.22, 0.05, 0.19, [1, 1, 1], { pinch: 0.12, wob: 0 }), 0, 0.006, sz * 0.27));
    bump.push(place(crate(0.236, 0.04, 0.045, [1, 1, 1], { pinch: 0.25, wob: 0 }), 0, 0.026, sz * 0.392, -sz * KICK));
  }
  add(tilt, merge(bump), bumperMat);
  // a light bar in each end: white ahead, red behind
  for (const sz of [-1, 1]) {
    const led = add(tilt, new THREE.BoxGeometry(0.16, 0.014, 0.006), new THREE.MeshBasicMaterial({ color: new THREE.Color(sz > 0 ? 0xfff4d8 : 0xff2a14).multiplyScalar((sz > 0 ? 1.6 : 1.3) * ledK) }), false);
    led.position.set(0, 0.026, sz * 0.4155);
  }
  board.userData = { tilt, wheel, guardMat, bumperMat };
  return board;
}
