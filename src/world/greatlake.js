// Great lakes: what you see of them. land.js owns the lake (its shore, the trail round its end,
// the island, the beach: greatLake / waterAt) and lakeplan.js says what stands where (the dock,
// the boats, the birds); this lays one sheet of water over each lake and draws the things.
//
// One sheet a lake, one draw call: the ordinary water (water.js) is a mesh per 32 m cell at 1 m
// a vertex, which for 8 hectares would be eighty draw calls and 160k triangles. Here the open
// water is 8 m blocks of two triangles and only the blocks the shore runs through are cut finer.

import * as THREE from 'three';
import { trailGreatLakes, waterAt, PLACE_PERIOD } from './land.js';
import { makeWaterMaterial } from './water.js';

const BUILD = 520; // a lake is built when the camera is within this of its middle along the route ...
const DROP = 600; // ... and dropped beyond this
const BLOCK = 8; // m: open water
const FINE = 2; // m: along the shore

/** One sheet over the whole lake: coarse where it is deep on every side, fine where the shore runs. */
function buildSheet(p) {
  const pos = [];
  const shore = [];
  const idx = [];
  const sd = (u, v) => waterAt(p.xc + p.side * u, p.s0 + v);
  const vert = (u, v, d) => {
    pos.push(p.xc + p.side * u, p.water, p.s0 + v);
    shore.push(Math.min(d, 4));
    return pos.length / 3 - 1;
  };
  const quad = (a, b, c, d) => (p.side > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c)); // (u runs the other way on the other side: keep the faces up)
  const n = BLOCK / FINE;
  const row = new Float32Array((n + 1) * (n + 1));
  const ids = new Int32Array((n + 1) * (n + 1));
  for (let v0 = -176; v0 < 176; v0 += BLOCK) {
    for (let u0 = -Math.ceil((p.len + 8) / BLOCK) * BLOCK; u0 < p.bulge + 8; u0 += BLOCK) {
      const c = [sd(u0, v0), sd(u0 + BLOCK, v0), sd(u0, v0 + BLOCK), sd(u0 + BLOCK, v0 + BLOCK)];
      const mid = sd(u0 + BLOCK / 2, v0 + BLOCK / 2);
      if (Math.min(...c, mid) > BLOCK) continue; // dry
      if (Math.max(...c, mid) < -5) {
        quad(vert(u0, v0, c[0]), vert(u0 + BLOCK, v0, c[1]), vert(u0, v0 + BLOCK, c[2]), vert(u0 + BLOCK, v0 + BLOCK, c[3]));
        continue;
      }
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) row[j * (n + 1) + i] = sd(u0 + i * FINE, v0 + j * FINE);
      ids.fill(-1);
      const at = (i, j) => {
        const k = j * (n + 1) + i;
        if (ids[k] < 0) ids[k] = vert(u0 + i * FINE, v0 + j * FINE, row[k]);
        return ids[k];
      };
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const k = j * (n + 1) + i;
          // the sheet runs a little past the shore, so the waterline is where it meets the ground
          if (Math.min(row[k], row[k + 1], row[k + n + 1], row[k + n + 2]) > 1.5) continue;
          quad(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

export class GreatLakes {
  /** @param timber the structures' shared timber material (its textures arrive later and swap in) */
  constructor(scene, timber) {
    this.kind = 'cabin'; // crash cause reported by the physics for the things here that are solid
    this.timber = timber;
    this.water = makeWaterMaterial(true);
    this.group = new THREE.Group();
    this.group.name = 'greatlakes';
    scene.add(this.group);
    this.built = new Map(); // slot -> { place, group, ... }
  }

  _build(p) {
    const group = new THREE.Group();
    const sheet = new THREE.Mesh(buildSheet(p), this.water);
    sheet.renderOrder = 2; // after the ground (1), which it blends over
    group.add(sheet);
    return { place: p, group, sheet };
  }

  /** @param time game time in seconds (boats bob and birds paddle on it; it stands still while paused) */
  update(camera, time) {
    const z = camera.position.z;
    for (const [k, e] of this.built) {
      if (Math.abs(e.place.s0 - z) <= DROP) continue;
      this.group.remove(e.group);
      e.group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        else if (o === e.sheet) o.geometry.dispose();
      });
      this.built.delete(k);
    }
    for (const p of trailGreatLakes(z - BUILD - PLACE_PERIOD, z + BUILD + PLACE_PERIOD)) {
      if (Math.abs(p.s0 - z) >= BUILD || this.built.has(p.k)) continue;
      const e = this._build(p);
      this.built.set(p.k, e);
      this.group.add(e.group);
    }
    this.time = time;
  }

  /** Same contract as Forest.collide. */
  collide() {
    return null;
  }
}
