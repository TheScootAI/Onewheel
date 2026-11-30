// The board: a self-balancing single-wheel electric skateboard, modelled from
// primitives. Local frame: +Z nose, +X rider's heel side, +Y up, origin at the
// tyre's contact patch.

import * as THREE from 'three';

import { WHEEL_R, PAD_TOP } from './dims.js';
import { mergeStatic } from './merge.js';
import { GUARD_COLORS, GUARD_FALLBACK } from '../boardstyle.js';
import { TIME } from '../timeofday.js';

export { GUARD_COLORS };

function treadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 64);
  // chevron knobs
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    g.fillStyle = '#d8d8d8';
    g.beginPath();
    g.moveTo(x + 2, 0);
    g.lineTo(x + 9, 32);
    g.lineTo(x + 2, 64);
    g.lineTo(x + 8, 64);
    g.lineTo(x + 15, 32);
    g.lineTo(x + 8, 0);
    g.fill();
  }
  g.fillStyle = '#404040';
  g.fillRect(0, 30, 256, 4);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

function gripTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 110;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function roundedBox(w, h, d, r = 0.012, seg = 3) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + d - r);
  shape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  shape.lineTo(x + r, y + d);
  shape.quadraticCurveTo(x, y + d, x, y + d - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: seg });
  geo.rotateX(-Math.PI / 2); // extrude along +Y
  geo.translate(0, -h / 2 + 0.003, 0);
  return geo;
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

  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92, metalness: 0, bumpMap: treadTexture(), bumpScale: 2.5 });
  const sidewall = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.8 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.38, metalness: 0.9 });
  // the rail guards (the owner: "have the different riders have different coloured rail guards"): a coloured rubber bumper per rider
  const guardMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.55, metalness: 0.05 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.6, metalness: 0.1 });
  // the nose and tail bumpers: their own material so the Workshop can colour them (one more draw call)
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.7, metalness: 0.05 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 1, bumpMap: gripTexture(), bumpScale: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x1fb6c4, roughness: 0.45, metalness: 0.2 });

  // --- wheel -----------------------------------------------------------------
  const wheel = new THREE.Group();
  const halfW = 0.083;
  const prof = [];
  const rIn = 0.082;
  const rOut = WHEEL_R;
  // rounded go-kart tyre cross-section (lathe around Y, then laid on its side)
  prof.push(new THREE.Vector2(rIn, -halfW * 0.92));
  prof.push(new THREE.Vector2(rOut - 0.03, -halfW));
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    prof.push(new THREE.Vector2(rOut - 0.026 + Math.cos(a) * 0.026, Math.sin(a) * (halfW - 0.004) * (0.68 + 0.32 * Math.abs(Math.sin(a)))));
  }
  prof.push(new THREE.Vector2(rOut - 0.03, halfW));
  prof.push(new THREE.Vector2(rIn, halfW * 0.92));
  const tyreGeo = new THREE.LatheGeometry(prof, 40);
  tyreGeo.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(tyreGeo, rubber);
  wheel.add(tyre);
  const hubGeo = new THREE.CylinderGeometry(rIn + 0.004, rIn + 0.004, halfW * 1.9, 28);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, hubMat));
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.012, 24), railMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = sx * (halfW + 0.004);
    wheel.add(cap);
    // spokes so the spin reads
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.06), sidewall);
      const a = (i / 5) * Math.PI * 2;
      sp.position.set(sx * (halfW * 0.96), Math.cos(a) * 0.05, Math.sin(a) * 0.05);
      sp.rotation.x = -a + Math.PI / 2;
      wheel.add(sp);
    }
  }
  tilt.add(wheel);

  // --- frame -----------------------------------------------------------------
  const railShape = new THREE.Shape();
  const L = 0.375;
  const hh = 0.024;
  railShape.moveTo(-L, -hh * 0.2);
  railShape.lineTo(-L + 0.05, -hh);
  railShape.lineTo(L - 0.05, -hh);
  railShape.lineTo(L, -hh * 0.2);
  railShape.lineTo(L, hh);
  railShape.lineTo(-L, hh);
  railShape.closePath();
  const railGeo = new THREE.ExtrudeGeometry(railShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
  railGeo.rotateY(-Math.PI / 2); // shape X -> board Z
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, guardMat);
    rail.position.set(sx * 0.112 + 0.006, 0.006, 0);
    tilt.add(rail);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.008, 0.5), accent);
    stripe.position.set(sx * 0.1205, 0.012, 0);
    tilt.add(stripe);
    // axle block
    const blk = new THREE.Mesh(roundedBox(0.02, 0.06, 0.09, 0.008), plastic);
    blk.position.set(sx * 0.1, 0.0, 0);
    tilt.add(blk);
  }

  const padGeo = roundedBox(0.238, 0.022, 0.225, 0.03, 5);
  const boxGeo = roundedBox(0.21, 0.05, 0.2, 0.02, 4);
  for (const sz of [-1, 1]) {
    const kick = new THREE.Group();
    kick.position.set(0, PAD_TOP - WHEEL_R - 0.011, sz * 0.14);
    kick.rotation.x = -sz * 0.045; // slight concave kick toward nose and tail
    const pad = new THREE.Mesh(padGeo, grip);
    pad.position.set(0, 0, sz * 0.118);
    kick.add(pad);
    tilt.add(kick);
    const box = new THREE.Mesh(boxGeo, bumperMat); // the housing under each footpad is part of the bumper colour (the owner: 'include the underneath part as well')
    box.position.set(0, -0.004, sz * 0.262);
    tilt.add(box);
    // bumper: the rubbery end cap a board rests on when nobody stands on it
    const bump = new THREE.Mesh(roundedBox(0.236, 0.046, 0.034, 0.014), bumperMat);
    bump.position.set(0, -0.002, sz * 0.373);
    bump.rotation.x = sz * 0.5;
    tilt.add(bump);
    // light bar
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.012, 0.006),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: sz > 0 ? 0xfff4d8 : 0xff1505, emissiveIntensity: (sz > 0 ? 3.0 : 2.2) * ledK }),
    );
    led.position.set(0, 0.012, sz * 0.392);
    tilt.add(led);
  }

  // (no fender: real riders don't run one, the owner said)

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
