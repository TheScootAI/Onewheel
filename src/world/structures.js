// Things people built at the places along the trail: so far, the bridges that carry the
// tread over streams and rivers.
//
// land.js owns where they are (trailBridges: the span, in trail parameters) and what the
// wheel rides on (surfaceHeight); this only builds what you see, when a place comes within
// range, and drops it again behind you. Every part of a bridge is the same unit box,
// stretched: one instanced draw per bridge.

import * as THREE from 'three';
import { groundHeight, trailBridges, trailDX, trailHeight, trailHeading, trailX, BRIDGE_HALF_WIDTH, PLACE_PERIOD } from './land.js';
import { makeRng } from '../util.js';

const RANGE = 300;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function buildBridge(br, material) {
  const parts = []; // [x, y, z, yaw, sx, sy, sz, shade]
  const rng = makeRng(Math.round(br.place.s0));
  /** A box centred `d` metres left of the trail at parameter s, `y` above the deck line. */
  const box = (s, d, y, sx, sy, sz, shade) => {
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    parts.push([trailX(s) + inv * d, trailHeight(s) + y, s - dx * inv * d, trailHeading(s), sx, sy, sz, shade]);
  };
  const a = br.sA - 0.4;
  const b = br.sB + 0.4;
  // deck planks, each a little different
  const PLANK = 0.23;
  for (let s = a; s < b; s += PLANK) box(s, (rng() - 0.5) * 0.04, -0.035, BRIDGE_HALF_WIDTH * 2 + 0.1 + rng() * 0.08, 0.05, PLANK - 0.025, 0.8 + rng() * 0.35);
  // stringers under them and a kerb along each edge, in metre lengths that follow the trail
  for (let s = a; s < b; s += 1) {
    for (const side of [-1, 1]) {
      box(s + 0.5, side * 0.85, -0.17, 0.14, 0.22, 1.04, 0.55);
      box(s + 0.5, side * (BRIDGE_HALF_WIDTH - 0.02), 0.045, 0.11, 0.11, 1.04, 0.7);
    }
  }
  // posts down into the bed, at both ends and every few metres between
  const bays = Math.max(1, Math.round((b - a) / 3.5));
  for (let i = 0; i <= bays; i++) {
    const s = a + ((b - a) * i) / bays;
    for (const side of [-1, 1]) {
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const d = side * (BRIDGE_HALF_WIDTH + 0.06);
      const bed = groundHeight(trailX(s) + inv * d, s - dx * inv * d);
      const top = trailHeight(s) + 0.42;
      const len = top - bed + 0.5;
      box(s, d, 0.42 - len / 2, 0.16, len, 0.16, 0.6);
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, parts.length);
  parts.forEach(([x, y, z, yaw, sx, sy, sz, shade], i) => {
    mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz)));
    mesh.setColorAt(i, _c.setRGB(0.36 * shade, 0.25 * shade, 0.15 * shade)); // weathered timber
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export class Structures {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'structures';
    scene.add(this.group);
    this.material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    this.built = new Map(); // place slot -> mesh
  }
  update(camera) {
    const z = camera.position.z;
    for (const br of trailBridges(z - RANGE - PLACE_PERIOD, z + RANGE + PLACE_PERIOD)) {
      const k = br.place.k;
      const near = Math.abs(br.place.s0 - z) < RANGE;
      if (near && !this.built.has(k)) {
        const mesh = buildBridge(br, this.material);
        this.built.set(k, mesh);
        this.group.add(mesh);
      } else if (!near && this.built.has(k)) {
        const mesh = this.built.get(k);
        this.group.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
        this.built.delete(k);
      }
    }
  }
}
