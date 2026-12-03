// Ruts (land.js "Long steeps" and "Rut sections"): grooves a third of a metre wide down a long
// steep's face, and along the tread of a rut section.
// The terrain mesh has a vertex every half metre at best, so it cannot show them; and the wheel
// rides them (they are in surfaceHeight, not groundHeight). So, like a bridge deck, they are drawn
// here: one fine strip per long steep (laid over the tread from the top of the face to the end of the
// ruts down the run-out) and per rut section (its whole length), its vertices sampled from surfaceHeight itself (what the wheel rides on)
// a couple of centimetres proud, so the ground under it stays whole at every detail level and
// nothing has to be cut out of it. It uses the ground's own material (terrain.js terrainVariant: the
// same textures and shader, the tread's look from the same distance to the centre line), with
// vertex colours that darken the grooves and dust the ridges, and a scatter of grit.
//
// Cost: one draw call and about 30k triangles per long steep, 15 to 30k per rut section, within BUILD
// of the camera (one or two at a time); receives shadows, casts none. A grand hill's ruts run 280 m: its
// strip is coarser (HILL_ALONG, HILL_ACROSS) and cut into HILL_CHUNK pieces the camera culls one by one
// (about 8k triangles each, 6 or 7 to a hill).

import * as THREE from 'three';
import { HILL_WORN, hillWeaveAt, hillWorn, biome, openness, rutHeight, sectionRuts, surfaceHeight, trailDX, trailGrandHills, trailLongSteeps, trailRutSections, trailX } from './land.js';
import { terrainVariant } from './terrain.js';
import { burnAt } from './burnplan.js';
import { vistaOpen } from './vistaplan.js';

const BUILD = 650; // m of world z: build a long steep's strip when its lip comes this close ...
const DROP = 800; // ... and drop it beyond this
const HALF = 1.45; // m either side of the centre line (the spoil ends by about 1.3)
const ACROSS = 0.06; // m between vertices across the tread: five or six to a groove
const ALONG = 0.2; // m of trail between rows
const LIFT = 0.025; // m the strip lies over the riding surface, so the terrain mesh never shows through
const T0 = -1.5; // m of trail from a long steep's lip where the strip begins (the ruts begin half a metre over it) ...
const T1 = 21; // ... and how far past the bottom of the face it runs (they fade out by 18)
const SEC = 1; // m of trail a rut section's strip runs beyond each of its ends (its grooves are gone by them)
const HILL_HALF = 3.0; // m either side on a grand hill (its grooves stand across the worn tread, which the line weaves about)
const HILL_ACROSS = 0.1;
const HILL_ALONG = 0.4; // (its grooves run straight down: a row every 0.4 m loses nothing that shows)
const HILL_CHUNK = 45; // m of trail per piece


const _r = { r: 0, g: 0 };
const hash = (i, j) => {
  let h = Math.imul(i * 374761393 + j * 668265263, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** The strip of one long steep or rut section (or the piece of a grand hill's from t0 to t1, m of trail from its lip), in metres about (d.x, 0, d.z). */
function buildStrip(d, t0 = d.kind === 'long' ? T0 : -SEC, t1 = d.kind === 'long' ? d.len + T1 : d.len + SEC) {
  const hill = d.kind === 'hill';
  const HALF_ = hill ? HILL_HALF : HALF;
  const ACROSS_ = hill ? HILL_ACROSS : ACROSS;
  const ALONG_ = hill ? HILL_ALONG : ALONG;
  const cols = Math.round((2 * HALF_) / ACROSS_) + 1;
  const rows = Math.round((t1 - t0) / ALONG_) + 1;
  const pos = new Float32Array(rows * cols * 3);
  const col = new Float32Array(rows * cols * 3);
  const land = new Float32Array(rows * cols * 4); // (the fourth: the same signed distance, terrain.js reads it as the trail's)
  const berm = new Float32Array(rows * cols * 4); // (no berm here; the third: how burnt, burnplan.js, as the terrain under it; the fourth: a vista's valley, vistaplan.js)
  for (let j = 0; j < rows; j++) {
    const t = t0 + j * ALONG_;
    // the trail parameter t metres of trail from the lip (the start) (the record's arc-length table)
    const u = (t / d.STEP) + d.n0;
    const iu = Math.max(0, Math.min(d.S.length - 2, Math.floor(u)));
    const s = d.S[iu] + (d.S[iu + 1] - d.S[iu]) * (u - iu);
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const cx = trailX(s);
    const open = openness(cx, s);
    const bio = biome(cx, s);
    const worn = hill ? HILL_WORN * hillWorn(s) : 0; // (a grand hill's dirt is wider: land.js dirtDistance)
    const weave = hill ? hillWeaveAt(s) : 0; // (... and centred on the tread's middle, the line weaving about it)
    for (let i = 0; i < cols; i++) {
      const q = -HALF_ + i * ACROSS_;
      const x = cx + inv * q;
      const z = s - dx * inv * q;
      const k = j * cols + i;
      const y = surfaceHeight(x, z) + LIFT;
      pos[k * 3] = x - d.x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z - d.z;
      // grooves darker and browner, the ridges between them a touch paler and dustier, and grit
      rutHeight(x, z, _r);
      const g = _r.g;
      const ridge = _r.r * (1 - g) * (1 - Math.min(1, Math.max(0, (Math.abs(q) - 0.9) / 0.4)));
      const n = hash(i + 7919, j + Math.round(d.s));
      let c = 1 - 0.3 * g + 0.07 * ridge + (n - 0.5) * 0.08 * _r.r;
      if (n > 0.965) c *= 0.62 + 0.5 * hash(j, i); // a pebble, dark or pale
      pos[k * 3 + 1] = y;
      col[k * 3] = c;
      col[k * 3 + 1] = c * (1 - 0.05 * g);
      col[k * 3 + 2] = c * (1 - 0.1 * g);
      land[k * 4] = worn > 0 ? Math.sign(q + weave) * Math.max(0, Math.abs(q + weave) - worn) : q;
      land[k * 4 + 1] = open;
      land[k * 4 + 2] = bio;
      land[k * 4 + 3] = land[k * 4];
      berm[k * 4 + 2] = burnAt(x, z);
      berm[k * 4 + 3] = 1 - vistaOpen(x, z);
    }
  }
  const idx = new Uint32Array((rows - 1) * (cols - 1) * 6);
  let p = 0;
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const e = c + 1;
      idx[p++] = a;
      idx[p++] = c;
      idx[p++] = b;
      idx[p++] = b;
      idx[p++] = c;
      idx[p++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLand', new THREE.BufferAttribute(land, 4));
  geo.setAttribute('aBerm', new THREE.BufferAttribute(berm, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  // (the winding is the terrain's: a, c, b with rows running along +s; make sure the normals point up)
  const nrm = geo.attributes.normal.array;
  if (nrm[1] < 0) for (let k = 0; k < nrm.length; k++) nrm[k] = -nrm[k];
  geo.computeBoundingSphere();
  return geo;
}

export class Ruts {
  constructor(scene, terrainMaterial) {
    this.material = terrainVariant(terrainMaterial, 'ruts');
    this.group = new THREE.Group();
    this.group.name = 'ruts';
    scene.add(this.group);
    this.built = new Map(); // 'long 5816' / 'ruts 2755' -> mesh
    this.at = null;
  }

  update(camera) {
    const z = camera.position.z;
    if (this.at !== null && Math.abs(z - this.at) < 10) return;
    this.at = z;
    const pieces = [];
    for (const d of [...trailLongSteeps(z - BUILD, z + BUILD), ...trailRutSections(z - BUILD, z + BUILD)]) pieces.push([d]);
    for (const d of sectionRuts()) if (Math.abs(d.s - z) < BUILD) pieces.push([d]); // (an editor section's own: land.js "Sections")
    for (const d of trailGrandHills(z - BUILD, z + BUILD)) {
      for (let t = d.rut0 - 1; t < d.rut1 + 1; t += HILL_CHUNK) pieces.push([d, t, Math.min(t + HILL_CHUNK, d.rut1 + 1)]); // (where its ruts are: land.js rut0 to rut1)
    }
    for (const [d, t0, t1] of pieces) {
      const key = d.kind + ' ' + d.s + (t0 === undefined ? '' : ' ' + t0);
      if (this.built.has(key)) continue;
      const mesh = new THREE.Mesh(buildStrip(d, t0, t1), this.material);
      mesh.position.set(d.x, 0, d.z);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1; // (with the ground: after the trunks and undergrowth, so the depth test rejects what they hide)
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.name = 'ruts ' + key;
      mesh.userData.s = d.s;
      this.group.add(mesh);
      this.built.set(key, mesh);
    }
    for (const [key, mesh] of this.built) {
      if (Math.abs(mesh.userData.s - z) < DROP) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      this.built.delete(key);
    }
  }
}
