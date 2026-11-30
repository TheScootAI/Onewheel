// The board: a self-balancing single-wheel electric skateboard, modelled in code from a
// reference photo of the real thing (shape and colour only, no logos or lettering; see
// docs/features/board-model.md). Local frame: +Z nose, +X rider's heel side, +Y up, origin at
// the tyre's contact patch. Inside `tilt` the origin is the axle.
//
// Parts: a knobby tyre (a lathed carcass with rounded shoulders and herringbone lugs as real
// geometry that wrap the shoulders, tops exactly at WHEEL_R), a dark rim with a ring of vents and a
// motor cap; the frame: two rail guards whose side profile tapers toward the ends (deep at the axle,
// the underside rising to the tips), a housing under each footpad and rounded bumper tips (both in
// the bumper colour), two dished grip-taped footpads that kick up a few degrees toward the ends,
// sensor buttons and a charge port on the rails, light bars in the bumpers. Everything the rider
// stands on keeps the heights in dims.js (unchanged): the pad top over each foot (z = +-PAD_Z) is 2 mm
// lower than in the old model, so the soles rest on the grip instead of inside it.

import * as THREE from 'three';

import { WHEEL_R, PAD_TOP, PAD_Z } from './dims.js';
import { mergeStatic } from './merge.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GUARD_COLORS, GUARD_FALLBACK } from '../boardstyle.js';
import { TIME } from '../timeofday.js';
import { makeRng } from '../util.js';

export { GUARD_COLORS };

// --- shape numbers (tilt frame: axle at the origin) ------------------------------------
const LUG = 0.0045; // tread lug height: the carcass is this much under WHEEL_R
const RC = WHEEL_R - LUG; // carcass crown radius
const TW = 0.08; // tyre half width at the shoulders' widest
const CROWN = 0.04; // half width of the flat crown; the shoulders are round beyond it
const RHO = TW - CROWN; // shoulder radius
const BEAD = 0.084; // where the tyre meets the rim
const PITCHES = 28; // herringbone pitches round the tyre
const KICK = 0.045; // the pads' tilt toward nose and tail (rad, about 2.6 degrees)
const FOOT_Y = PAD_TOP - WHEEL_R + 0.0027; // pad top over the feet: the pose solver puts the soles 0.7 mm under it (2.7 in the old model)
const PAD_IN = 0.15; // pads run from here ...
const PAD_OUT = 0.372; // ... to here (|z|)
const PAD_HW = 0.117; // pad half width
const RAIL_X0 = 0.112; // rail guard inner face ...
const RAIL_X1 = 0.124; // ... and outer face (|x|)
const RAIL_TOP = 0.043; // rail top beside the wheel; it follows the kick beyond PAD_IN

/** Top of the frame under a pad at |z| (the pads and rails kick up toward the ends). */
const kickY = (az) => Math.max(0, az - PAD_IN) * KICK;

/** Seeded grey noise on a canvas (deterministic, so every board and every load looks the same). */
function noiseCanvas(size, seed, lo, hi, specks = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = makeRng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    let v = lo + rnd() * (hi - lo);
    if (specks && rnd() < specks) v = hi + 25; // a brighter grain of grit
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Extrude a side profile (a Shape in board (z, y)) across board x from x0 to x1. */
function sideExtrude(shape, x0, x1, bevel = 0.002, bevelSegments = 2, curveSegments = 4) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: x1 - x0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments,
  });
  geo.rotateY(-Math.PI / 2); // shape x -> board z, extrusion -> board -x
  geo.translate(x1 - bevel, 0, 0);
  return geo;
}

/** Collapse an index and give flat normals (lugs, buttons: hard edges read as moulded parts). */
function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

// --- the tyre ---------------------------------------------------------------------------

/** Carcass cross-section: radius and outward normal (in the (x, r) plane) at axial offset x. */
function carcass(x) {
  const ax = Math.abs(x);
  if (ax <= CROWN) return { r: RC, nx: 0, nr: 1 };
  const a = Math.asin(Math.min(1, (ax - CROWN) / RHO)); // 0 on the crown, pi/2 at the widest
  return { r: RC - RHO + RHO * Math.cos(a), nx: Math.sign(x) * Math.sin(a), nr: Math.cos(a) };
}

function tyreCarcass() {
  // lathe profile (radius, axial) from one bead round the shoulders to the other
  const pts = [new THREE.Vector2(BEAD, -TW + 0.007), new THREE.Vector2(RC - RHO - 0.008, -TW + 0.0005)];
  const S = 5;
  for (let i = 0; i <= S; i++) {
    const a = (Math.PI / 2) * (1 - i / S);
    pts.push(new THREE.Vector2(RC - RHO + RHO * Math.cos(a), -CROWN - RHO * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(RC, 0));
  for (let i = 0; i <= S; i++) {
    const a = (Math.PI / 2) * (i / S);
    pts.push(new THREE.Vector2(RC - RHO + RHO * Math.cos(a), CROWN + RHO * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(RC - RHO - 0.008, TW - 0.0005), new THREE.Vector2(BEAD, TW - 0.007));
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(Math.PI / 2); // lathe axis (y) -> the axle (x)
  return geo;
}

/**
 * Herringbone lugs: per pitch one lug each side of the centre line, slanted back from the
 * centre and wrapping the shoulder, the two rows half a pitch apart. Each lug is a block
 * standing LUG proud of the carcass along its normal, in four segments so it hugs the curve.
 */
function tyreLugs() {
  const pos = [];
  const uv = [];
  const M = 4; // segments along a lug
  const X0 = 0.006;
  const X1 = TW + 0.002; // past the widest point, onto the sidewall
  const SLANT = 0.03; // how far back (along the tread) the outer end sits
  const HALF = 0.0058; // half the lug's width along the tread
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const quad = (a, b, c, d, inside) => {
    // face normal of (a, b, c) against the direction from `inside` to the quad's centre
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
    let dot = 0;
    for (let k = 0; k < 3; k++) dot += v.getComponent(k) * ((a[k] + b[k] + c[k] + d[k]) / 4 - inside[k]);
    if (dot < 0) [b, d] = [d, b];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  for (let i = 0; i < PITCHES; i++) {
    for (const side of [-1, 1]) {
      const th0 = ((i + (side > 0 ? 0 : 0.5)) / PITCHES) * Math.PI * 2;
      const st = []; // per station: [baseA, baseB, topA, topB] as [x, y, z]
      for (let m = 0; m <= M; m++) {
        const u = m / M;
        const x = side * (X0 + (X1 - X0) * u);
        const c = carcass(x);
        const sMid = SLANT * u * u * 0.6 + SLANT * u * 0.4; // curving back toward the shoulder
        const h = LUG * (1 - 0.35 * u * u); // a little lower on the sidewall
        const ring = (th, lift) => {
          const r = c.r + c.nr * lift;
          const xx = x + c.nx * lift;
          return [xx, Math.sin(th) * r, Math.cos(th) * r];
        };
        const tA = th0 + (sMid - HALF) / RC;
        const tB = th0 + (sMid + HALF) / RC;
        st.push([ring(tA, -0.001), ring(tB, -0.001), ring(tA, h), ring(tB, h)]);
      }
      // each face is wound to point away from the middle of the block it bounds
      const mid = (...stations) => {
        const c = [0, 0, 0];
        for (const s of stations) for (const p of s) for (let k = 0; k < 3; k++) c[k] += p[k] / (4 * stations.length);
        return c;
      };
      for (let m = 0; m < M; m++) {
        const [a0, b0, ta0, tb0] = st[m];
        const [a1, b1, ta1, tb1] = st[m + 1];
        const c = mid(st[m], st[m + 1]);
        quad(ta0, ta1, tb1, tb0, c); // top
        quad(a0, a1, ta1, ta0, c); // one wall
        quad(tb0, tb1, b1, b0, c); // the other
      }
      const [a, b, ta, tb] = st[M];
      quad(a, b, tb, ta, mid(st[M - 1])); // outer end
      const [a2, b2, ta2, tb2] = st[0];
      quad(a2, b2, tb2, ta2, mid(st[1])); // inner end
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The rim and motor: a dark dish inside the bead with a raised cap in the middle, both sides. */
function rimGeo() {
  const half = [
    [0.0001, 0.08],
    [0.022, 0.08],
    [0.028, 0.078],
    [0.032, 0.073],
    [0.038, 0.069],
    [0.074, 0.069],
    [0.079, 0.072],
    [BEAD + 0.001, TW - 0.009],
    [BEAD + 0.001, TW - 0.02],
  ];
  const pts = [...half.map(([r, x]) => new THREE.Vector2(r, -x)), ...half.reverse().map(([r, x]) => new THREE.Vector2(r, x))];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

// --- the frame -------------------------------------------------------------------------

/** Rail guard side profile in (z, y): deep at the axle, the underside rising toward rounded ends. */
function railShape(lift = 0) {
  const s = new THREE.Shape();
  const E = 0.376; // end
  s.moveTo(-0.352, -0.004 + lift);
  s.quadraticCurveTo(-0.22, -0.034 + lift, -0.1, -0.034 + lift);
  s.lineTo(0.1, -0.034 + lift);
  s.quadraticCurveTo(0.22, -0.034 + lift, 0.352, -0.004 + lift);
  s.quadraticCurveTo(E + 0.003, 0.004 + lift * 0.5, E, 0.024 + lift * 0.3);
  s.quadraticCurveTo(E - 0.002, RAIL_TOP + kickY(E), E - 0.016, RAIL_TOP + kickY(E - 0.016));
  s.lineTo(PAD_IN, RAIL_TOP);
  s.lineTo(-PAD_IN, RAIL_TOP);
  s.lineTo(-E + 0.016, RAIL_TOP + kickY(E - 0.016));
  s.quadraticCurveTo(-E + 0.002, RAIL_TOP + kickY(E), -E, 0.024 + lift * 0.3);
  s.quadraticCurveTo(-E - 0.003, 0.004 + lift * 0.5, -0.352, -0.004 + lift);
  return s;
}

/** The housing under the nose pad (z > 0), between the rails: the underside follows the rails'. */
function housingShape() {
  const s = new THREE.Shape();
  s.moveTo(0.162, -0.016);
  s.lineTo(0.2, -0.021);
  s.quadraticCurveTo(0.27, -0.022, 0.352, 0.0);
  s.lineTo(0.352, RAIL_TOP + kickY(0.352) - 0.002);
  s.lineTo(0.162, RAIL_TOP + kickY(0.162) - 0.002);
  s.closePath();
  return s;
}

/**
 * The nose bumper (z > 0): rounded in plan like the pad's end (a rounded rectangle extruded upward
 * with rounded edges), then each point lifted between an underside and a top that follow the side
 * profile: the underside dips to the tip's lowest point (what a resting board stands on) and rises
 * round the end.
 */
function bumperGeo() {
  const z0 = 0.344;
  const z1 = 0.398; // (+ the rounded edge: the tip is at 0.4045)
  const hw = 0.126;
  const r = 0.042;
  const s = new THREE.Shape(); // in (x, -z) so that the extrusion turned upright lands at +z
  s.moveTo(-hw, -z0);
  s.lineTo(hw, -z0);
  s.lineTo(hw, -(z1 - r));
  s.quadraticCurveTo(hw, -z1, hw - r, -z1);
  s.lineTo(-hw + r, -z1);
  s.quadraticCurveTo(-hw, -z1, -hw, -(z1 - r));
  s.closePath();
  const D = 0.05;
  const B = 0.007;
  const geo = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: true, bevelThickness: B, bevelSize: B - 0.0005, bevelSegments: 3, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2); // extrusion -> +y, shape y (-z) -> +z
  const bottom = (z) => {
    const t = (z - z0) / (z1 - z0);
    return -0.006 - 0.009 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.75) + 0.012 * Math.max(0, t - 0.75) * 4;
  };
  const top = (z) => RAIL_TOP + kickY(z) + 0.003;
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const f = (p.getY(i) + B) / (D + 2 * B);
    p.setY(i, bottom(z) + f * (top(z) - bottom(z)));
  }
  return smooth(geo);
}

/** Smooth normals across a curved part (faces that share a position and uv are welded first). */
function smooth(geo) {
  geo.deleteAttribute('normal');
  const g = mergeVertices(geo, 1e-5);
  g.computeVertexNormals();
  return g;
}

/**
 * A footpad (nose side, z > 0): a rounded rectangle, the top dished across (edges 2 mm up), kicking
 * up toward the end with a small lip there, a rounded top edge, sides down to the frame. Built in
 * rings from the centre out so the dish is real geometry; the underside is never seen and not built.
 */
function padGeo() {
  const z0 = PAD_IN + 0.002;
  const z1 = PAD_OUT;
  const cz = (z0 + z1) / 2;
  const hw = PAD_HW;
  const hl = (z1 - z0) / 2;
  // outline (x, z) with outward normals: four corners (bigger at the end), points along the straight runs
  const out = [];
  const corner = (cx, czz, r, a0) => {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      out.push({ x: cx + Math.cos(a) * r, z: czz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
    }
  };
  const run = (x0, zA, x1, zB, nx, nz, n) => {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      out.push({ x: x0 + (x1 - x0) * t, z: zA + (zB - zA) * t, nx, nz });
    }
  };
  const rE = 0.045; // end corners
  const rI = 0.014; // corners by the wheel
  corner(hw - rE, cz + hl - rE, rE, 0); // +x, end
  run(hw - rE, cz + hl, -hw + rE, cz + hl, 0, 1, 5);
  corner(-hw + rE, cz + hl - rE, rE, Math.PI / 2);
  run(-hw, cz + hl - rE, -hw, cz - hl + rI, -1, 0, 5);
  corner(-hw + rI, cz - hl + rI, rI, Math.PI);
  run(-hw + rI, cz - hl, hw - rI, cz - hl, 0, -1, 5);
  corner(hw - rI, cz - hl + rI, rI, -Math.PI / 2);
  run(hw, cz - hl + rI, hw, cz + hl - rE, 1, 0, 5);
  const N = out.length;
  const topY = (x, z) => FOOT_Y + (z - PAD_Z) * KICK + 0.002 * (x / hw) ** 2 + 0.005 * THREE.MathUtils.smoothstep(z, z1 - 0.05, z1);
  const bottomY = (z) => RAIL_TOP + kickY(z) + 0.001;
  const E = 0.004; // edge rounding
  const rings = [];
  const K = 4;
  for (let k = 1; k <= K; k++) rings.push({ s: k / K, inset: E, drop: 0 });
  rings.push({ s: 1, inset: E * (1 - Math.SQRT1_2), drop: E * (1 - Math.SQRT1_2) });
  rings.push({ s: 1, inset: 0, drop: E });
  rings.push({ s: 1, inset: 0, bottom: true });
  const pos = [];
  const uv = [];
  const push = (x, y, z) => {
    pos.push(x, y, z);
    uv.push(x * 4, z * 4);
  };
  push(0, topY(0, cz), cz); // the centre
  for (const r of rings) {
    for (const p of out) {
      const ox = p.x - p.nx * r.inset;
      const oz = p.z - p.nz * r.inset;
      const x = ox * r.s;
      const z = cz + (oz - cz) * r.s;
      push(x, r.bottom ? bottomY(z) : topY(x, z) - r.drop, z);
    }
  }
  const idx = [];
  // the outline runs counter-clockwise seen from above (+y): fan and strips wound so faces point out
  for (let j = 0; j < N; j++) idx.push(0, 1 + ((j + 1) % N), 1 + j);
  for (let k = 0; k < rings.length - 1; k++) {
    const a = 1 + k * N;
    const b = 1 + (k + 1) * N;
    for (let j = 0; j < N; j++) {
      const j1 = (j + 1) % N;
      idx.push(a + j, a + j1, b + j, a + j1, b + j1, b + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A round button standing out of the rail's outer face (+x side; mirrored by the caller). */
function button(r, depth, seg = 10) {
  const g = new THREE.CylinderGeometry(r, r * 1.08, depth, seg);
  g.rotateZ(-Math.PI / 2); // axis along +x
  return g;
}

/** Colour a board's rail guards for a character (the colours are in boardstyle.js). */
export function setGuardColor(board, name) {
  board.userData.guardMat.color.setHex(GUARD_COLORS[name] ?? GUARD_FALLBACK);
}
/** Colour a board's rail guards and bumpers (0xRRGGBB each): the player's style from the Workshop. */
export function setBoardColors(board, rail, bumper) {
  board.userData.guardMat.color.setHex(rail);
  board.userData.bumperMat.color.setHex(bumper);
}

/** @param opts.led how bright the light bars are, times (default: the time of day's; the Workshop's bench board passes 1) */
export function makeBoard(opts = {}) {
  const ledK = opts.led ?? TIME.led;
  const board = new THREE.Group();
  board.name = 'board';
  // `tilt` carries pitch/roll about the axle; the wheel spins inside it.
  const tilt = new THREE.Group();
  tilt.position.y = WHEEL_R;
  board.add(tilt);

  const rubberTex = noiseCanvas(64, 7, 150, 230);
  rubberTex.repeat.set(2, 2);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.93, metalness: 0, bumpMap: rubberTex, bumpScale: 0.4 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide });
  // the rail guards (the owner: "have the different riders have different coloured rail guards"): a coloured
  // rubber guard per rider; anything else in the rail colour (the pinline on the pads) shares this material
  const guardMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.55, metalness: 0.05 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.5, metalness: 0.2 });
  // the nose and tail bumpers: their own material so the Workshop can colour them (one more draw call)
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.7, metalness: 0.05 });
  // grip tape: dark, with a fine grit (the same seeded noise as colour and bump)
  const gripTex = noiseCanvas(128, 11, 175, 235, 0.04);
  gripTex.repeat.set(2.5, 2.5);
  const grip = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 1, map: gripTex, bumpMap: gripTex, bumpScale: 0.9 });

  // --- wheel -----------------------------------------------------------------
  const wheel = new THREE.Group();
  wheel.add(new THREE.Mesh(tyreCarcass(), rubber));
  wheel.add(new THREE.Mesh(tyreLugs(), rubber));
  wheel.add(new THREE.Mesh(rimGeo(), hubMat));
  // a ring of vents in the rim's dish each side, so the spin reads
  const vent = flat(new THREE.BoxGeometry(0.003, 0.017, 0.008));
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * Math.PI * 2;
      const v = new THREE.Mesh(vent, rubber);
      v.position.set(sx * 0.069, Math.cos(a) * 0.056, Math.sin(a) * 0.056);
      v.rotation.x = a;
      wheel.add(v);
    }
  }
  tilt.add(wheel);

  // --- frame -----------------------------------------------------------------
  // the rail: a dark spar (the frame itself, its lower edge shows) with the coloured guard over it
  const rail = railShape(0.009);
  const spar = railShape();
  const housingGeo = sideExtrude(housingShape(), -0.11, 0.11, 0.002, 1, 4);
  const bumper = bumperGeo();
  const pad = padGeo();
  const knob = flat(button(0.0062, 0.005));
  const port = flat(button(0.0085, 0.004, 12));
  const portCap = flat(button(0.0055, 0.006));
  const pin = new THREE.BoxGeometry(0.0015, 0.0025, PAD_OUT - PAD_IN - 0.07);
  const axleCap = flat(button(0.017, 0.004, 16));
  for (const sx of [-1, 1]) {
    // (built on each side rather than mirrored: a mirror would turn the faces inside out when merged)
    tilt.add(new THREE.Mesh(sx > 0 ? sideExtrude(rail, RAIL_X0, RAIL_X1, 0.0025) : sideExtrude(rail, -RAIL_X1, -RAIL_X0, 0.0025), guardMat));
    const s0 = RAIL_X0 + 0.0015;
    const s1 = RAIL_X1 - 0.0012;
    tilt.add(new THREE.Mesh(sx > 0 ? sideExtrude(spar, s0, s1, 0.002, 1, 3) : sideExtrude(spar, -s1, -s0, 0.002, 1, 3), plastic));
    // sensor buttons by the axle (toward the nose), the charge port toward the tail, the axle's cover
    for (const [g, z, y, out] of [
      [knob, 0.052, 0.011, 0.0015],
      [knob, 0.077, 0.011, 0.0015],
      [port, -0.122, 0.009, 0.001],
      [portCap, -0.122, 0.009, 0.002],
      [axleCap, 0, 0.002, 0.001],
    ]) {
      const b = new THREE.Mesh(g, plastic);
      b.position.set(sx * (RAIL_X1 + out), y, z);
      if (sx < 0) b.rotation.y = Math.PI; // facing -x
      tilt.add(b);
    }
  }
  for (const sz of [-1, 1]) {
    const rot = sz > 0 ? 0 : Math.PI; // the tail is the nose turned round
    const p = new THREE.Mesh(pad, grip);
    p.rotation.y = rot;
    tilt.add(p);
    // the housing under each footpad is part of the bumper colour (the owner: 'include the underneath part as well')
    const h = new THREE.Mesh(housingGeo, bumperMat);
    h.rotation.y = rot;
    tilt.add(h);
    // bumper: the rubbery tip a board rests on when nobody stands on it
    const b = new THREE.Mesh(bumper, bumperMat);
    b.rotation.y = rot;
    tilt.add(b);
    // a pinline in the rail colour along each side of the pad
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(pin, guardMat);
      const zc = (PAD_IN + PAD_OUT) / 2 + 0.01;
      l.position.set(sx * (PAD_HW + 0.0004), RAIL_TOP + kickY(zc) + 0.0052, sz * zc);
      l.rotation.x = -sz * KICK;
      tilt.add(l);
    }
    // light bar in the bumper's end
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.011, 0.004),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: sz > 0 ? 0xfff4d8 : 0xff1505, emissiveIntensity: (sz > 0 ? 3.0 : 2.2) * ledK }),
    );
    led.position.set(0, 0.021, sz * 0.4055);
    tilt.add(led);
  }

  // one mesh per material for the spinning wheel and for the rest of the deck
  mergeStatic(wheel);
  mergeStatic(tilt, [wheel]);
  board.userData = { tilt, wheel, guardMat, bumperMat };
  return board;
}

/** Place the board from the sim: position, heading, pitch / roll about the axle, wheel spin. */
export function poseBoard(board, sim) {
  const { tilt, wheel } = board.userData;
  board.position.set(sim.x, sim.y, sim.z);
  board.rotation.y = sim.yaw;
  // the tyre's round profile lets the deck roll a little less than the rider leans
  // ... and the board sits on the surface: on a berm's wall it is banked with it (sim.bank, +
  // where the ground rises toward board +X, which rolls the deck the way a lean toward -X does)
  const bank = sim.bank || 0;
  tilt.rotation.set(-sim.pitch, 0, bank - (sim.lean + (sim.wobbleRoll || 0) + bank) * 0.62, 'ZXY'); // (wobbleRoll: a knock's wobble, physics.js "Consequence")
  tilt.updateMatrix();
  wheel.rotation.x = sim.wheelAngle;
}
