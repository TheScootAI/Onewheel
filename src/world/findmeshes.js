// Draws the finds (world/finds.js; docs/features/stoke.md "Finds"): a rail guard pair or a bumper in its colour, lying on
// the ground and slowly turning, with a faint column of its colour above it so it reads at a glance from down the trail.
// A small pool (POOL slots) re-assigned to the nearest finds a few times a second; nothing per frame is allocated.
// No collider, no shadow caster: the world is the same with them and without.
import * as THREE from 'three';
import { findsNear } from './finds.js';
import { surfaceHeight } from './land.js';

const POOL = 4; // finds drawn at once (they are hundreds of metres apart; a cabin's two are 4 m apart)
const NEAR = 160; // m of z: finds this near are drawn
const REFRESH = 0.25; // s between re-assignments
const BEAM_H = 2.6; // m: the column of light above one

function railGeometry() {
  // a pair of rail guards: two long low U-channels side by side (as found in the dirt: lying flat)
  const g = new THREE.BoxGeometry(0.07, 0.05, 0.62);
  const a = g.clone().translate(-0.09, 0.025, 0);
  const b = g.clone().translate(0.09, 0.025, 0);
  const lip = new THREE.BoxGeometry(0.07, 0.09, 0.05);
  const parts = [a, b, lip.clone().translate(-0.09, 0.045, 0.29), lip.clone().translate(0.09, 0.045, 0.29), lip.clone().translate(-0.09, 0.045, -0.29), lip.clone().translate(0.09, 0.045, -0.29)];
  return merge(parts);
}
function bumperGeometry() {
  // a bumper: a rounded end cap, about the width of the board
  const g = new THREE.CapsuleGeometry(0.07, 0.2, 4, 10);
  g.rotateZ(Math.PI / 2);
  g.scale(1, 0.85, 0.9);
  g.translate(0, 0.07, 0);
  const lug = new THREE.BoxGeometry(0.22, 0.05, 0.07).translate(0, 0.06, -0.07);
  return merge([g, lug]);
}
function merge(list) {
  // (a tiny merge: positions and normals, indexed)
  const pos = [];
  const nor = [];
  const idx = [];
  let base = 0;
  for (const g of list) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) pos.push(p[i]);
    for (let i = 0; i < n.length; i++) nor.push(n[i]);
    const ix = g.index ? g.index.array : [...Array(p.length / 3).keys()];
    for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
    base += p.length / 3;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

export class FindMeshes {
  constructor(scene) {
    this.rail = railGeometry();
    this.bumper = bumperGeometry();
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.3, BEAM_H, 12, 1, true).translate(0, BEAM_H / 2, 0);
    // the beam fades upward: a vertex alpha via colour (MeshBasicMaterial vertexColors, additive)
    const col = [];
    const p = beamGeo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const k = 1 - p[i + 1] / BEAM_H;
      col.push(k, k, k);
    }
    beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.slots = [];
    for (let i = 0; i < POOL; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.35 });
      const mesh = new THREE.Mesh(this.rail, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, fog: true });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      const g = new THREE.Group();
      g.add(mesh, beam);
      g.visible = false;
      g.matrixAutoUpdate = true;
      scene.add(g);
      this.slots.push({ g, mesh, beam, mat, beamMat, f: null });
    }
    this.near = [];
    this.wait = 0;
    this.t = 0;
    this.enabled = true;
  }

  /** Every frame: z of the board, dt (wall s), taken(f) true for a find already picked up or unlocked. */
  update(dt, z, taken) {
    this.t += dt;
    if ((this.wait -= dt) <= 0) {
      this.wait = REFRESH;
      const near = this.enabled ? findsNear(z, NEAR, this.near) : (this.near.length = 0, this.near);
      let n = 0;
      for (const f of near) {
        if (n >= POOL) break;
        if (taken(f)) continue;
        const s = this.slots[n++];
        if (s.f !== f) {
          s.f = f;
          if (f.y === undefined) f.y = surfaceHeight(f.x, f.z);
          s.mesh.geometry = f.part === 'rail' ? this.rail : this.bumper;
          s.mat.color.set(f.hex);
          s.mat.emissive.set(f.hex);
          s.beamMat.color.set(f.hex);
          s.g.position.set(f.x, f.y, f.z);
        }
        s.g.visible = true;
      }
      for (let i = n; i < POOL; i++) {
        this.slots[i].f = null;
        this.slots[i].g.visible = false;
      }
    }
    // slowly turning, a gentle pulse of its glow: (no allocation)
    for (let i = 0; i < POOL; i++) {
      const s = this.slots[i];
      if (!s.f) continue;
      s.mesh.rotation.y = this.t * 0.9 + i;
      s.mesh.position.y = 0.04 + 0.03 * Math.sin(this.t * 2.2 + i);
      s.mat.emissiveIntensity = 0.3 + 0.2 * Math.sin(this.t * 3 + i);
    }
  }
  /** A find just picked up: hidden at once. */
  hide(f) {
    for (const s of this.slots) {
      if (s.f === f) {
        s.f = null;
        s.g.visible = false;
      }
    }
  }
}
