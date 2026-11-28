// The rider: a procedurally posed figure standing sideways on the board (regular
// stance: left foot forward, chest facing the left of travel). Joint positions are
// solved analytically every frame from the sim state - legs by two-bone IK from the
// foot pads, a spine that angulates into carves, arms that balance - and simple
// tapered limbs are stretched between the joints.
//
// Base frame (yaw only): +Z nose, +X heel side (the left of travel), +Y up, origin at
// the contact patch.

import * as THREE from 'three';
import { WHEEL_R, PAD_TOP, PAD_Z } from './board.js';
import { clamp, damp } from '../util.js';
import { groundHeight } from '../world/land.js';
import { G } from './physics.js';

const THIGH = 0.45;
const SHIN = 0.45;
const UPPER = 0.3;
const FORE = 0.27;
const ANKLE_H = 0.1;
const COM_H = 0.98; // rider centre of mass above the contact patch
const Y = new THREE.Vector3(0, 1, 0);

const v = () => new THREE.Vector3();

function limbGeo(r0, r1) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 12, 1);
  g.translate(0, 0.5, 0);
  return g;
}
const _q = new THREE.Quaternion();
const _d = v();
function stretch(mesh, a, b) {
  _d.subVectors(b, a);
  const len = _d.length();
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(Y, _d.multiplyScalar(1 / (len || 1)));
  mesh.scale.set(1, len, 1);
}
const _m = new THREE.Matrix4();
function orient(obj, origin, xAxis, yAxis, zAxis) {
  _m.makeBasis(xAxis, yAxis, zAxis);
  obj.quaternion.setFromRotationMatrix(_m);
  obj.position.copy(origin);
}
/** Two-bone IK: joint position for root->end with segment lengths a, b bending toward pole. */
const _ik1 = v();
const _ik2 = v();
function solveIK(root, end, a, b, pole, out) {
  _ik1.subVectors(end, root);
  let d = _ik1.length();
  const maxD = (a + b) * 0.999;
  if (d > maxD) d = maxD;
  _ik1.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  // component of pole perpendicular to the limb axis
  _ik2.copy(pole).addScaledVector(_ik1, -pole.dot(_ik1));
  if (_ik2.lengthSq() < 1e-8) _ik2.set(1, 0, 0);
  _ik2.normalize();
  return out.copy(root).addScaledVector(_ik1, x).addScaledVector(_ik2, h);
}

export class Rider {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'rider';

    const skin = new THREE.MeshStandardMaterial({ color: 0xc58c6a, roughness: 0.7 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0xc8501e, roughness: 0.85 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x323d52, roughness: 0.92 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.8 });
    const sole = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.9 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.8 });
    const helmet = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.35 });
    const pack = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.9 });

    const add = (mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      return mesh;
    };
    const sphere = (r, mat, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
      m.scale.set(sx, sy, sz);
      return add(m);
    };

    this.m = {
      thigh: [add(new THREE.Mesh(limbGeo(0.098, 0.07), pants)), add(new THREE.Mesh(limbGeo(0.098, 0.07), pants))],
      shin: [add(new THREE.Mesh(limbGeo(0.068, 0.052), pants)), add(new THREE.Mesh(limbGeo(0.068, 0.052), pants))],
      knee: [sphere(0.07, pants), sphere(0.07, pants)],
      upper: [add(new THREE.Mesh(limbGeo(0.062, 0.05), jacket)), add(new THREE.Mesh(limbGeo(0.062, 0.05), jacket))],
      fore: [add(new THREE.Mesh(limbGeo(0.05, 0.04), jacket)), add(new THREE.Mesh(limbGeo(0.05, 0.04), jacket))],
      elbow: [sphere(0.05, jacket), sphere(0.05, jacket)],
      shoulder: [sphere(0.064, jacket), sphere(0.064, jacket)],
      hand: [sphere(0.047, glove, 0.85, 1.15, 0.7), sphere(0.047, glove, 0.85, 1.15, 0.7)],
      foot: [new THREE.Group(), new THREE.Group()],
      hips: sphere(0.165, pants, 1.05, 0.72, 0.8),
      neck: add(new THREE.Mesh(limbGeo(0.045, 0.042), skin)),
      head: new THREE.Group(),
      torso: new THREE.Group(),
    };
    // torso: lathe profile from waist to shoulders, flattened front-to-back
    const prof = [
      [0.0, -0.02], [0.118, -0.02], [0.128, 0.04], [0.132, 0.14], [0.15, 0.27], [0.162, 0.36], [0.15, 0.43], [0.1, 0.485], [0.055, 0.51], [0.0, 0.515],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), jacket);
    torsoMesh.scale.set(1.2, 1, 0.78);
    torsoMesh.castShadow = torsoMesh.receiveShadow = true;
    this.m.torso.add(torsoMesh);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), pack);
    bag.scale.set(0.95, 1.25, 0.55);
    bag.position.set(0, 0.27, -0.14);
    bag.castShadow = true;
    this.m.torso.add(bag);
    // hoodie hood bunched behind the neck, and a hem band so the jacket doesn't read as a cone
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), jacket);
    hood.scale.set(1.15, 0.6, 0.8);
    hood.position.set(0, 0.5, -0.07);
    hood.castShadow = true;
    this.m.torso.add(hood);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.022, 8, 20), jacket);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.2, 0.78, 1);
    hem.position.y = -0.01;
    this.m.torso.add(hem);
    this.root.add(this.m.torso);

    // head + helmet (local +Z = face)
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), skin);
    skull.scale.set(0.9, 1.08, 1);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), helmet);
    shell.scale.set(0.96, 1.05, 1.08);
    shell.position.y = 0.012;
    shell.rotation.x = -0.12;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 16, 1, false, -Math.PI / 2.4, Math.PI / 1.2), helmet);
    brim.position.set(0, 0.035, 0.07);
    brim.rotation.x = 0.18;
    const dark = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.25, metalness: 0.3 });
    const shades = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.103, 0.036, 20, 1, true, -1.05, 2.1), dark);
    shades.material.side = THREE.DoubleSide;
    shades.scale.set(0.9, 1, 1);
    shades.position.set(0, 0.014, 0.002);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), skin);
    nose.position.set(0, -0.012, 0.098);
    nose.rotation.x = 0.5;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10, Math.PI, Math.PI, Math.PI * 0.42, Math.PI * 0.3), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }));
    hair.scale.set(0.95, 1.05, 1.04);
    hair.position.set(0, 0.0, -0.012);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.006, 6, 20, Math.PI), dark);
    strap.rotation.set(0, Math.PI / 2, Math.PI);
    strap.position.set(0, 0.0, 0.01);
    for (const o of [skull, shell, brim, shades, nose, strap, hair]) {
      o.castShadow = true;
      this.m.head.add(o);
    }
    this.root.add(this.m.head);

    // shoes (local +Z = toes)
    for (const f of this.m.foot) {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.27), shoe);
      upper.position.set(0, 0.055, 0.035);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), shoe);
      toe.scale.set(1, 0.7, 1.1);
      toe.position.set(0, 0.045, 0.165);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), shoe);
      cuff.position.set(0, 0.1, -0.04);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.022, 0.29), sole);
      s.position.set(0, 0.011, 0.04);
      for (const o of [upper, toe, cuff, s]) {
        o.castShadow = true;
        f.add(o);
      }
      this.root.add(f);
    }

    // joint scratch space
    this.j = {};
    for (const k of ['pelvis', 'chest', 'neck', 'head', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'up', 'spine', 'fP', 'rP', 'fC', 'rC', 'fH', 'rH', 'pole', 'tmp', 'tmp2', 'zc']) this.j[k] = v();
    this.boardM = new THREE.Matrix4();
    this.crouch = 0.08;
    this.crouchV = 0;
    this.headLook = 1.2;
    this.t = 0;
    this.armL = v();
    this.armR = v();

    // wipe-out state
    this.fall = { active: false, contact: false, pos: v(), vel: v(), rot: 0, rotV: 0, axis: v() };
  }

  /** Throw the rider: the body becomes a tumbling projectile about its centre of mass. */
  startFall(sim, cause) {
    const f = this.fall;
    f.active = true;
    f.contact = false;
    const sn = Math.sin(sim.yaw);
    const cs = Math.cos(sim.yaw);
    f.pos.set(sim.x, sim.y + COM_H, sim.z);
    const bounced = cause === 'tree' || cause === 'rock';
    // on a bounce sim.v has already been reflected and damped by the impact
    const sp = bounced ? Math.abs(sim.v) * 2.2 : Math.abs(sim.v) * 0.9;
    const dir = Math.sign(sim.v || 1);
    f.vel.set(sn * sp * dir, 1.3 + Math.abs(sim.v) * 0.1, cs * sp * dir);
    f.rot = 0;
    f.rotV = (bounced ? 3.2 : 4.6) * dir; // pitch over the nose (or back off a trunk)
    f.axis.set(cs, 0, -sn); // board's lateral axis in world space
  }

  /**
   * @param sim BoardSim  @param board THREE.Group (the board model)  @param dt seconds
   */
  update(sim, board, dt) {
    this.t += dt;
    const J = this.j;
    const M = this.m;
    const t = this.t;
    const speed = Math.abs(sim.v);

    if (this.fall.active) {
      this._updateFall(sim, dt);
    } else {
      this.root.position.set(sim.x, sim.y, sim.z);
      this.root.rotation.set(0, sim.yaw, 0);
    }

    // --- board attitude (also drives the feet)
    const tilt = board.userData.tilt;
    const roll = sim.lean * 0.62;
    tilt.rotation.set(-sim.pitch, 0, -roll, 'ZXY');
    board.userData.wheel.rotation.x = sim.wheelAngle;
    tilt.updateMatrix();
    this.boardM.copy(tilt.matrix); // base frame -> pad points

    const sprawl = this.fall.active ? 1 : 0;

    // --- crouch: a damped spring driven by vertical load, landings and carving
    const loadTarget = 0.07 + Math.min(0.06, speed * 0.007) + Math.abs(sim.lean) * 0.22 + sim.landing * 0.2 + (sim.grounded ? 0 : -0.05) + Math.abs(sim.thr) * 0.03;
    const k = 90;
    const c = 14;
    this.crouchV += (k * (loadTarget - this.crouch) - c * this.crouchV) * dt;
    this.crouch = clamp(this.crouch + this.crouchV * dt, 0, 0.36);
    const jitter = sim.rough * (Math.sin(t * 31) * 0.012 + Math.sin(t * 47.3) * 0.008);
    const crouch = this.crouch + jitter;

    // --- feet on the pads
    const footY = PAD_TOP - WHEEL_R + 0.002;
    J.ankL.set(0.005, footY + ANKLE_H, PAD_Z).applyMatrix4(this.boardM);
    J.ankR.set(0.005, footY + ANKLE_H, -PAD_Z).applyMatrix4(this.boardM);

    // --- body axes. `lean` tips the legs into the turn; the spine angulates back upright.
    const lean = sim.lean;
    J.up.set(Math.sin(lean), Math.cos(lean), 0);
    const pelvisH = PAD_TOP + ANKLE_H + 0.93 - crouch * 1.15;
    const fore = sim.thr * 0.075 - sim.pushback * 0.05 + (sim.grounded ? 0 : 0.02);
    J.pelvis.copy(J.up).multiplyScalar(pelvisH);
    J.pelvis.z += fore;
    // toe side (-X) carves push the hips over the toes, heel side sits back
    J.pelvis.x += 0.0 + lean * 0.06 + crouch * 0.1;

    const facing = (beta, f, r) => {
      f.set(-Math.cos(beta), 0, Math.sin(beta));
      r.set(-f.z, 0, f.x); // f x up
      return f;
    };
    const reversing = sim.v < -0.6 ? 1 : 0;
    this.headLook = damp(this.headLook, reversing ? -1.15 : 1.22, 5, dt);
    facing(0.32 - sim.steer * 0.1, J.fP, J.rP);
    facing(0.62 - sim.steer * 0.22 + sim.yawRate * 0.12, J.fC, J.rC);
    facing(this.headLook + sim.yawRate * 0.25, J.fH, J.rH);

    // spine direction
    const bend = 0.1 + crouch * 0.8 + speed * 0.007;
    J.spine.set(Math.sin(lean * 0.45), Math.cos(lean * 0.45), 0);
    J.spine.addScaledVector(J.fP, bend).addScaledVector(J.zc.set(0, 0, 1), sim.thr * 0.14 - sim.pushback * 0.08).normalize();
    J.chest.copy(J.pelvis).addScaledVector(J.spine, 0.3);
    J.neck.copy(J.pelvis).addScaledVector(J.spine, 0.51);
    // head stays level-ish and looks down the trail
    J.tmp.copy(J.spine).multiplyScalar(0.4).add(Y).normalize();
    J.head.copy(J.neck).addScaledVector(J.tmp, 0.155);

    // --- legs
    J.hipL.copy(J.pelvis).addScaledVector(J.rP, -0.1).addScaledVector(J.spine, -0.03);
    J.hipR.copy(J.pelvis).addScaledVector(J.rP, 0.1).addScaledVector(J.spine, -0.03);
    J.pole.copy(J.fP).multiplyScalar(1).add(J.tmp.set(0, 0.15, 0.35));
    solveIK(J.hipL, J.ankL, THIGH, SHIN, J.pole, J.kneeL);
    J.pole.copy(J.fP).multiplyScalar(1).add(J.tmp.set(0, 0.15, -0.35));
    solveIK(J.hipR, J.ankR, THIGH, SHIN, J.pole, J.kneeR);

    // --- arms: loose, low and wide; they lift and counter-rotate in carves
    J.shL.copy(J.neck).addScaledVector(J.rC, -0.178).addScaledVector(J.spine, -0.075);
    J.shR.copy(J.neck).addScaledVector(J.rC, 0.178).addScaledVector(J.spine, -0.075);
    const sway = Math.sin(t * 1.7) * 0.02;
    const lift = Math.min(0.2, speed * 0.012) + Math.abs(lean) * 0.35 + (sim.grounded ? 0 : 0.25) + sim.landing * 0.1 + sprawl * 0.3;
    J.tmp.copy(J.shL).addScaledVector(J.rC, -0.1 - lift * 0.6).addScaledVector(J.fC, 0.2).add(J.tmp2.set(0, -0.43 + lift * 0.8 + sway, 0.1 + sim.thr * 0.06));
    this.armL.lerp(J.tmp, this.armL.lengthSq() === 0 ? 1 : 1 - Math.exp(-12 * dt));
    J.tmp.copy(J.shR).addScaledVector(J.rC, 0.1 + lift * 0.6).addScaledVector(J.fC, 0.16).add(J.tmp2.set(0, -0.44 + lift * 0.8 - sway, -0.08 + sim.thr * 0.06));
    this.armR.lerp(J.tmp, this.armR.lengthSq() === 0 ? 1 : 1 - Math.exp(-12 * dt));
    J.haL.copy(this.armL);
    J.haR.copy(this.armR);
    J.pole.copy(J.fC).multiplyScalar(-0.6).add(J.tmp.set(0, -1, 0)).addScaledVector(J.rC, -0.5);
    solveIK(J.shL, J.haL, UPPER, FORE, J.pole, J.elL);
    J.pole.copy(J.fC).multiplyScalar(-0.6).add(J.tmp.set(0, -1, 0)).addScaledVector(J.rC, 0.5);
    solveIK(J.shR, J.haR, UPPER, FORE, J.pole, J.elR);
    // IK clamps reach; keep the hands on the end of the forearm
    const clampHand = (sh, el, ha) => {
      J.tmp.subVectors(ha, el);
      if (J.tmp.length() > FORE) ha.copy(el).addScaledVector(J.tmp.normalize(), FORE);
    };
    clampHand(J.shL, J.elL, J.haL);
    clampHand(J.shR, J.elR, J.haR);

    // --- place meshes
    stretch(M.thigh[0], J.hipL, J.kneeL);
    stretch(M.thigh[1], J.hipR, J.kneeR);
    stretch(M.shin[0], J.kneeL, J.ankL);
    stretch(M.shin[1], J.kneeR, J.ankR);
    M.knee[0].position.copy(J.kneeL);
    M.knee[1].position.copy(J.kneeR);
    stretch(M.upper[0], J.shL, J.elL);
    stretch(M.upper[1], J.shR, J.elR);
    stretch(M.fore[0], J.elL, J.haL);
    stretch(M.fore[1], J.elR, J.haR);
    M.elbow[0].position.copy(J.elL);
    M.elbow[1].position.copy(J.elR);
    M.shoulder[0].position.copy(J.shL);
    M.shoulder[1].position.copy(J.shR);
    M.hand[0].position.copy(J.haL);
    M.hand[1].position.copy(J.haR);
    M.hand[0].quaternion.copy(M.fore[0].quaternion);
    M.hand[1].quaternion.copy(M.fore[1].quaternion);

    // hips + torso share a frame built from the spine and the chest facing
    J.tmp.copy(J.rP).cross(J.spine).normalize().negate(); // forward, orthogonal to spine
    J.tmp2.copy(J.spine).cross(J.tmp).normalize(); // right
    orient(M.hips, J.pelvis, J.tmp2, J.spine, J.tmp);
    M.hips.scale.set(1.05, 0.72, 0.8);
    J.tmp.copy(J.rC).cross(J.spine).normalize().negate();
    J.tmp2.copy(J.spine).cross(J.tmp).normalize();
    orient(M.torso, J.pelvis, J.tmp2, J.spine, J.tmp);
    stretch(M.neck, J.neck, J.head);
    // head: look direction, kept upright
    J.tmp.copy(J.fH);
    J.tmp.y = -0.12;
    J.tmp.normalize();
    J.tmp2.copy(Y).cross(J.tmp).normalize(); // right-handed x axis
    J.zc.copy(J.tmp).cross(J.tmp2).normalize();
    orient(M.head, J.head, J.tmp2, J.zc, J.tmp);

    // feet follow the board: toes point to -X, front foot ducked toward the nose
    for (let i = 0; i < 2; i++) {
      const foot = M.foot[i];
      const z = i === 0 ? PAD_Z : -PAD_Z;
      foot.position.set(0.005, footY, z).applyMatrix4(this.boardM);
      foot.rotation.set(0, -Math.PI / 2 + (i === 0 ? 0.26 : -0.1), 0);
      // tilt with the board
      _q.setFromRotationMatrix(this.boardM);
      foot.quaternion.premultiply(_q);
    }
  }

  _updateFall(sim, dt) {
    const f = this.fall;
    f.vel.y -= G * dt;
    f.pos.addScaledVector(f.vel, dt);
    // clearance the body needs: tall when upright, low when lying down
    const minH = groundHeight(f.pos.x, f.pos.z) + 0.24 + (COM_H - 0.24) * Math.abs(Math.cos(f.rot));
    if (f.pos.y <= minH) {
      f.pos.y = minH;
      if (f.vel.y < 0) f.vel.y *= -0.15;
      const fr = Math.exp(-3.8 * dt);
      f.vel.x *= fr;
      f.vel.z *= fr;
      f.contact = true;
    }
    if (f.contact) {
      // settle onto front or back, whichever the tumble is closest to
      const k = Math.round((f.rot - Math.PI / 2) / Math.PI);
      f.rot = damp(f.rot, Math.PI / 2 + k * Math.PI, 7, dt);
    } else f.rot += f.rotV * dt;
    this.root.quaternion.setFromAxisAngle(f.axis, f.rot);
    _q.setFromAxisAngle(Y, sim.yaw);
    this.root.quaternion.multiply(_q);
    // root origin sits at the feet: place it so the centre of mass follows the arc
    _d.set(0, COM_H, 0).applyQuaternion(this.root.quaternion);
    this.root.position.copy(f.pos).sub(_d);
  }

  /** Where the camera should look: the feet normally, the body while falling. */
  focusPoint(sim, out) {
    if (this.fall.active) return out.copy(this.fall.pos).setY(this.fall.pos.y - 0.75);
    return out.set(sim.x, sim.y, sim.z);
  }

  endFall() {
    this.fall.active = false;
    this.armL.set(0, 0, 0);
    this.armR.set(0, 0, 0);
    this.crouch = 0.12;
    this.crouchV = 0;
  }
}
