// Understory detail near the camera: grass tufts, ferns, wildflowers, mossy rocks and
// fallen logs. Placement is deterministic per 12 m cell; everything is instanced and
// shrinks into the ground at the edge of its draw range so nothing pops.

import * as THREE from 'three';
import { groundHeight, nearestTrail, treeDensity, biome, TRAIL_HALF_WIDTH } from './land.js';
import { hash2i, makeRng, smoothstep, CellCache, deepestOverlap } from '../util.js';
import { shared } from './env.js';
import { patchLeafLighting } from './trees.js';

const CELL = 12;
const _nt = { s: 0, d: 0 };
const UP = new THREE.Vector3(0, 1, 0);

// --- procedural textures ------------------------------------------------------------

function fernTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const rng = makeRng(77);
  const L = 492;
  const N = 30;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const y = 504 - t * L;
    const len = 122 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)), 0.7) * (1 - t * 0.35);
    const w = (L / N) * 0.62;
    for (const side of [-1, 1]) {
      const tipX = 128 + side * len;
      const tipY = y - len * 0.3 - 4;
      const hue = 92 + rng() * 22;
      const light = 15 + rng() * 10 + t * 5;
      g.fillStyle = `hsl(${hue}, ${34 + rng() * 12}%, ${light}%)`;
      g.beginPath();
      g.moveTo(128, y + w * 0.5);
      g.quadraticCurveTo(128 + side * len * 0.55, y + w * 0.55 - len * 0.1, tipX, tipY);
      g.quadraticCurveTo(128 + side * len * 0.45, y - w * 0.9 - len * 0.16, 128, y - w * 0.5);
      g.closePath();
      g.fill();
      // pinnule notches
      g.strokeStyle = `hsla(${hue + 6}, 35%, ${light - 7}%, 0.9)`;
      g.lineWidth = 1.4;
      const steps = Math.floor(len / 9);
      for (let k = 1; k < steps; k++) {
        const u = k / steps;
        const px = 128 + side * len * u;
        const py = y - len * 0.3 * u - 4 * u;
        g.beginPath();
        g.moveTo(px, py + w * 0.5 * (1 - u));
        g.lineTo(px + side * 3, py - w * 0.55 * (1 - u));
        g.stroke();
      }
      g.strokeStyle = `hsla(${hue + 10}, 38%, ${light + 8}%, 0.8)`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(128, y);
      g.lineTo(tipX, tipY);
      g.stroke();
    }
  }
  g.strokeStyle = 'hsl(80, 35%, 24%)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(128, 512);
  g.lineTo(128, 14);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function flowerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rng = makeRng(5);
  for (let i = 0; i < 9; i++) {
    const x = 28 + rng() * 200;
    const top = 30 + rng() * 120;
    g.strokeStyle = `hsl(${95 + rng() * 20}, 45%, ${26 + rng() * 10}%)`;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(128 + (x - 128) * 0.25, 256);
    g.quadraticCurveTo(x - 10 + rng() * 20, 180, x, top);
    g.stroke();
    // leaves
    for (let k = 0; k < 3; k++) {
      const ly = top + 40 + rng() * 120;
      const lx = 128 + (x - 128) * (0.25 + 0.75 * (1 - (ly - top) / (256 - top)));
      g.fillStyle = `hsl(${100 + rng() * 15}, 45%, ${24 + rng() * 10}%)`;
      g.beginPath();
      g.ellipse(lx + (rng() - 0.5) * 22, ly, 13, 4, rng() * 3, 0, 7);
      g.fill();
    }
    // blossom: white daisies (flowers are tinted per instance)
    const r = 9 + rng() * 7;
    for (let p = 0; p < 9; p++) {
      const a = (p / 9) * Math.PI * 2;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 0.62, top + Math.sin(a) * r * 0.62, r * 0.55, r * 0.24, a, 0, 7);
      g.fill();
    }
    g.fillStyle = '#ffd24a';
    g.beginPath();
    g.arc(x, top, r * 0.3, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// --- geometries -----------------------------------------------------------------------

/** `planes` crossed quads, pivot at the base, 1 m wide x 1 m tall. */
function crossCardGeometry(planes = 3) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let p = 0; p < planes; p++) {
    const a = (p / planes) * Math.PI + 0.3;
    const cx = Math.cos(a) * 0.5;
    const cz = Math.sin(a) * 0.5;
    // nudge each plane off centre so the tuft has volume
    const ox = Math.cos(a + 1.57) * 0.08 * (p - 1);
    const oz = Math.sin(a + 1.57) * 0.08 * (p - 1);
    const b = pos.length / 3;
    pos.push(-cx + ox, 0, -cz + oz, cx + ox, 0, cz + oz, cx + ox, 1, cz + oz, -cx + ox, 1, -cz + oz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  g.setIndex(idx);
  return g;
}

/** A shuttlecock of arching fronds, ~1 m across. */
function fernGeometry() {
  const rng = makeRng(123);
  const pos = [];
  const uv = [];
  const nor = [];
  const idx = [];
  const fronds = 8;
  const SEG = 6;
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + rng() * 0.5;
    const len = 0.62 + rng() * 0.42;
    const th0 = 1.05 + rng() * 0.3;
    const th1 = -0.55 + rng() * 0.4;
    dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    side.set(dir.z, 0, -dir.x);
    p.set(dir.x * 0.03, 0, dir.z * 0.03);
    const base = pos.length / 3;
    for (let s = 0; s <= SEG; s++) {
      const u = s / SEG;
      const th = th0 + (th1 - th0) * u;
      tan.copy(dir).multiplyScalar(Math.cos(th)).addScaledVector(UP, Math.sin(th));
      n.crossVectors(side, tan).normalize();
      if (n.y < 0) n.negate();
      const w = len * 0.2;
      for (const sd of [-1, 1]) {
        // slight V cross-section
        pos.push(p.x + side.x * w * sd, p.y + 0.04 * len, p.z + side.z * w * sd);
        uv.push(sd < 0 ? 0 : 1, u);
        nor.push(n.x * 0.5, n.y * 0.5 + 0.5, n.z * 0.5);
      }
      p.addScaledVector(tan, len / SEG);
    }
    for (let s = 0; s < SEG; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.normalizeNormals();
  return g;
}

// --- materials ---------------------------------------------------------------------------

function foliageMaterial(map, { alphaTest = 0.3, sway = 1, range }) {
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uWind = shared.uWind;
    shader.uniforms.uRange = range;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform vec4 uWind;\nuniform float uRange;\nvarying float vOwH;`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
  #include <begin_vertex>
  {
    vec3 o = instanceMatrix[3].xyz;
    float d = distance(o.xz, cameraPosition.xz);
    float s = 1.0 - smoothstep(uRange * 0.7, uRange * 0.98, d);
    transformed *= s;
    float ph = dot(o.xz, vec2(1.3, 1.7));
    float t = uTime * uWind.w;
    float w = sin(t * 1.9 + ph) * 0.6 + sin(t * 3.7 + ph * 1.3) * 0.4;
    float gust = 0.6 + 0.4 * sin(t * 0.31 + o.x * 0.05 + o.z * 0.07);
    float bend = uv.y * uv.y * ${sway.toFixed(2)};
    transformed.xz += uWind.xy * w * gust * bend * 0.09 * uWind.z + uWind.xy * bend * 0.05 * uWind.z;
    vOwH = uv.y;
  }
`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vOwH;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n  diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.6, vOwH));`);
    patchLeafLighting(shader);
  };
  mat.customProgramCacheKey = () => 'ow-cover-' + sway;
  return mat;
}

/** Adds moss on upward-facing surfaces + the distance shrink to a standard material. */
function mossify(mat, range, amount = 0.75) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRange = range;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uRange;\nvarying float vOwUp;`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
  #include <begin_vertex>
  {
    vec3 o = instanceMatrix[3].xyz;
    float d = distance(o.xz, cameraPosition.xz);
    transformed *= 1.0 - smoothstep(uRange * 0.8, uRange * 0.99, d);
    vOwUp = normalize(mat3(instanceMatrix) * normal).y;
  }
`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vOwUp;`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
  #include <map_fragment>
  {
    float m = smoothstep(0.25, 0.8, vOwUp + (owNoise(vWPos.xz * 3.1) - 0.5) * 0.9 + (owNoise(vWPos.xz * 11.0) - 0.5) * 0.4);
    vec3 moss = vec3(0.13, 0.2, 0.045) * (0.7 + 0.6 * owNoise(vWPos.xz * 23.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, moss, m * ${amount.toFixed(2)});
  }
`,
      );
  };
  mat.customProgramCacheKey = () => 'ow-moss-' + amount;
  return mat;
}

// ---------------------------------------------------------------------------------------------

class Layer {
  constructor(geometry, material, cap, { castShadow = false, colors = true } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cap = cap;
    if (colors) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.n = 0;
  }
  begin() {
    this.n = 0;
  }
  /** Append a cell's packed instances: { mats, cols, n }. */
  push(part) {
    const room = Math.min(part.n, this.cap - this.n);
    if (room <= 0) return;
    const all = room === part.n;
    this.mesh.instanceMatrix.array.set(all ? part.mats : part.mats.subarray(0, room * 16), this.n * 16);
    if (this.mesh.instanceColor) this.mesh.instanceColor.array.set(all ? part.cols : part.cols.subarray(0, room * 3), this.n * 3);
    this.n += room;
  }
  /** Upload what was pushed (only the used part of each buffer). */
  end() {
    const mesh = this.mesh;
    mesh.count = this.n;
    mesh.visible = this.n > 0;
    for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!a || !this.n) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/**
 * Download the rock meshes (plain JSON converted from the ez-tree demo's GLBs, so no
 * glTF loader is needed) and their shared PBR textures.
 */
export async function loadRockAssets(base, loader) {
  const [meshes, map, normalMap, roughnessMap] = await Promise.all([
    fetch(base + 'rocks.json').then((r) => r.json()),
    loader.loadAsync(base + 'rock_color.webp'),
    loader.loadAsync(base + 'rock_normal.webp'),
    loader.loadAsync(base + 'rock_rough.webp'),
  ]);
  return { meshes, map, normalMap, roughnessMap };
}

export class GroundCover {
  /** @param bark material whose map / normalMap the fallen logs borrow */
  constructor(scene, textures, quality, bark) {
    this.q = quality;
    this.kind = 'rock'; // crash cause reported by the physics (rocks and logs)
    this.cells = new CellCache((cx, cz) => this._genCell(cx, cz), 1400, 350);
    this.group = new THREE.Group();
    this.group.name = 'groundcover';
    scene.add(this.group);
    this.range = { value: quality.coverRange };
    this.farRange = { value: Math.min(110, quality.coverRange * 2.2) };
    this.lastX = NaN; // camera cell the instance buffers were last built around
    this.lastZ = NaN;
    this.queue = []; // cells still to generate, nearest last

    const d = quality.coverDensity;
    textures.grassCard.colorSpace = THREE.SRGBColorSpace;
    textures.grassCard.anisotropy = 2;
    this.grass = new Layer(crossCardGeometry(3), foliageMaterial(textures.grassCard, { alphaTest: 0.32, sway: 1, range: this.range }), Math.round(26000 * d));
    this.ferns = new Layer(fernGeometry(), foliageMaterial(fernTexture(), { alphaTest: 0.4, sway: 0.5, range: this.range }), Math.round(5000 * d));
    this.flowers = new Layer(crossCardGeometry(2), foliageMaterial(flowerTexture(), { alphaTest: 0.45, sway: 0.8, range: this.range }), Math.round(5000 * d));
    this.layers = [this.grass, this.ferns, this.flowers];

    // fallen logs borrow the pine bark
    const logGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1);
    logGeo.rotateX(Math.PI / 2); // length along +Z
    const uvA = logGeo.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 2, uvA.getY(i) * 5);
    const logMat = mossify(new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, color: 0x8d8880, roughness: 1 }), this.farRange, 0.85);
    this.logs = new Layer(logGeo, logMat, 400, { castShadow: true, colors: false });
    this.layers.push(this.logs);
    this.rocks = [];
    for (const l of this.layers) this.group.add(l.mesh);
  }

  /** Add the rock layers once their meshes and textures (see loadRockAssets) have arrived. */
  addRocks({ meshes, map, normalMap, roughnessMap }) {
    for (const t of [map, normalMap, roughnessMap]) {
      t.flipY = false; // glTF texture convention
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    }
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = mossify(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, metalness: 0, color: new THREE.Color(0.8, 0.78, 0.74) }), this.farRange, 0.7);
    for (const r of meshes) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(r.position, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(r.normal, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(r.uv, 2));
      geo.setIndex(r.index);
      geo.translate(0, -r.height * 0.22, 0); // sit partly buried
      const layer = new Layer(geo, mat, 500, { castShadow: true, colors: false });
      this.rocks.push(layer);
      this.layers.push(layer);
      this.group.add(layer.mesh);
    }
    this.lastX = NaN; // rebuild the instance buffers with the new layers
  }

  _genCell(cx, cz) {
    const rng = makeRng(hash2i(cx, cz, 4242));
    const x0 = cx * CELL;
    const z0 = cz * CELL;
    const d = this.q.coverDensity;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const q2 = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    const mk = () => ({ mats: [], cols: [] });
    const grass = mk();
    const ferns = mk();
    const flowers = mk();
    const logs = mk();
    const rocks = [mk(), mk(), mk()];
    const solids = []; // x, z, r triples

    const dens = treeDensity(x0 + CELL / 2, z0 + CELL / 2);
    const open = 1 - dens;
    const bio = biome(x0 + CELL / 2, z0 + CELL / 2);

    const place = (x, z, minTrail) => {
      nearestTrail(x, z, _nt);
      return Math.abs(_nt.d) >= minTrail;
    };
    const yawQ = (yaw) => q.setFromAxisAngle(UP, yaw);

    // grass: thick in clearings and along the sunny trail verge, thin under canopy
    const nGrass = Math.round((26 + open * 300) * d);
    for (let i = 0; i < nGrass; i++) {
      const x = x0 + rng() * CELL;
      const z = z0 + rng() * CELL;
      if (!place(x, z, TRAIL_HALF_WIDTH + 0.12)) continue;
      const ad = Math.abs(_nt.d);
      const verge = 1 - smoothstep(1.0, 3.5, ad);
      if (rng() > 0.25 + open * 0.75 + verge * 0.45) continue;
      const h = (0.28 + rng() * 0.42) * (0.7 + open * 0.6) * (1 - verge * 0.35 * (ad < 1.4 ? 1 : 0));
      const w = 0.55 + rng() * 0.5;
      yawQ(rng() * 6.283);
      m.compose(v.set(x, groundHeight(x, z) - 0.03, z), q, s.set(w, h, w));
      grass.mats.push(...m.elements);
      const dry = rng();
      col.setRGB(0.3 + dry * 0.3, 0.46 + dry * 0.16, 0.1 + dry * 0.07).multiplyScalar(0.85 + rng() * 0.5);
      grass.cols.push(col.r, col.g, col.b);
    }

    // ferns love the shade
    const nFern = Math.round((6 + dens * 26) * d * (bio < 0.3 ? 1 : 0.6));
    for (let i = 0; i < nFern; i++) {
      const x = x0 + rng() * CELL;
      const z = z0 + rng() * CELL;
      if (!place(x, z, TRAIL_HALF_WIDTH + 0.75)) continue;
      const sc = 0.5 + rng() * 0.55;
      yawQ(rng() * 6.283);
      m.compose(v.set(x, groundHeight(x, z) - 0.02, z), q, s.set(sc, sc * (0.8 + rng() * 0.4), sc));
      ferns.mats.push(...m.elements);
      col.setRGB(0.6 + rng() * 0.3, 0.7 + rng() * 0.25, 0.5 + rng() * 0.2);
      ferns.cols.push(col.r, col.g, col.b);
    }

    // wildflowers in the meadows
    const nFlower = Math.round(Math.max(0, open - 0.35) * 70 * d);
    const palette = [[1, 1, 1], [1, 0.86, 0.3], [0.78, 0.6, 1], [1, 0.62, 0.7]];
    const tint = palette[Math.floor(rng() * palette.length)];
    for (let i = 0; i < nFlower; i++) {
      const x = x0 + rng() * CELL;
      const z = z0 + rng() * CELL;
      if (!place(x, z, TRAIL_HALF_WIDTH + 0.3)) continue;
      const sc = 0.35 + rng() * 0.3;
      yawQ(rng() * 6.283);
      m.compose(v.set(x, groundHeight(x, z) - 0.01, z), q, s.set(sc, sc, sc));
      flowers.mats.push(...m.elements);
      const b = 0.85 + rng() * 0.3;
      flowers.cols.push(tint[0] * b, tint[1] * b, tint[2] * b);
    }

    // rocks: mostly small, the odd boulder
    const nRock = rng() < 0.75 ? Math.floor(rng() * 3.2) : 0;
    for (let i = 0; i < nRock; i++) {
      const x = x0 + rng() * CELL;
      const z = z0 + rng() * CELL;
      const big = rng() < 0.18;
      const size = big ? 1.2 + rng() * 1.6 : 0.25 + rng() * 0.6;
      if (!place(x, z, TRAIL_HALF_WIDTH + 0.35 + size * 0.6)) continue;
      q.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.5, rng() * 6.283, (rng() - 0.5) * 0.5));
      m.compose(v.set(x, groundHeight(x, z) - size * 0.04, z), q, s.set(size * (0.8 + rng() * 0.4), size * (0.7 + rng() * 0.5), size * (0.8 + rng() * 0.4)));
      rocks[Math.floor(rng() * 3)].mats.push(...m.elements);
      if (size > 0.5) solids.push(x, z, size * 0.4);
    }

    // fallen logs lie along the slope
    if (rng() < 0.16 + dens * 0.14) {
      const x = x0 + rng() * CELL;
      const z = z0 + rng() * CELL;
      const len = 3 + rng() * 6;
      const r = 0.13 + rng() * 0.2;
      if (place(x, z, TRAIL_HALF_WIDTH + 1 + len * 0.5)) {
        const yaw = rng() * 6.283;
        const dx = Math.sin(yaw);
        const dz = Math.cos(yaw);
        const hA = groundHeight(x - dx * len * 0.5, z - dz * len * 0.5);
        const hB = groundHeight(x + dx * len * 0.5, z + dz * len * 0.5);
        yawQ(yaw);
        q2.setFromAxisAngle(v.set(1, 0, 0), -Math.atan2(hB - hA, len));
        q.multiply(q2);
        m.compose(v.set(x, (hA + hB) / 2 + r * 0.55, z), q, s.set(r, r, len));
        logs.mats.push(...m.elements);
        const nSeg = Math.ceil(len / (r * 2.2));
        for (let k = 0; k <= nSeg; k++) {
          const t = k / nSeg - 0.5;
          solids.push(x + dx * len * t, z + dz * len * t, r * 0.9);
        }
      }
    }

    const pack = (o) => ({ mats: new Float32Array(o.mats), cols: new Float32Array(o.cols), n: o.mats.length / 16 });
    return { grass: pack(grass), ferns: pack(ferns), flowers: pack(flowers), logs: pack(logs), rocks: rocks.map(pack), solids: new Float32Array(solids) };
  }

  /** @param force generate every missing cell now (loading, screenshots) instead of a few per frame */
  update(camera, force = false) {
    const px = camera.position.x;
    const pz = camera.position.z;
    const ccx = Math.floor(px / CELL);
    const ccz = Math.floor(pz / CELL);
    const R = Math.ceil(this.farRange.value / CELL) + 1;
    // Rebuild the instance buffers when the camera enters a new cell, and once more
    // when the cells that were still missing have been generated.
    let rebuild = force || ccx !== this.lastX || ccz !== this.lastZ;
    if (rebuild) {
      this.lastX = ccx;
      this.lastZ = ccz;
      this.cells.tick++;
      this.queue.length = 0;
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (!this.cells.peek(ccx + dx, ccz + dz)) this.queue.push([ccx + dx, ccz + dz, dx * dx + dz * dz]);
      this.queue.sort((a, b) => b[2] - a[2]);
    }
    const pending = this.queue.length;
    for (let budget = force ? Infinity : 3; this.queue.length && budget > 0; budget--) {
      const [cx, cz] = this.queue.pop();
      this.cells.get(cx, cz);
    }
    if (pending && !this.queue.length) rebuild = true;
    if (!rebuild) return;

    for (const l of this.layers) l.begin();
    const near = this.range.value + CELL;
    const far = this.farRange.value + CELL;
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        const cell = this.cells.peek(ccx + dx, ccz + dz);
        if (!cell) continue;
        const dist = Math.hypot((ccx + dx + 0.5) * CELL - px, (ccz + dz + 0.5) * CELL - pz);
        if (dist > far) continue;
        if (dist < near) {
          this.grass.push(cell.grass);
          this.ferns.push(cell.ferns);
          this.flowers.push(cell.flowers);
        }
        this.logs.push(cell.logs);
        for (let i = 0; i < this.rocks.length; i++) this.rocks[i].push(cell.rocks[i]);
      }
    }
    for (const l of this.layers) l.end();
  }

  /** Rock / log collision; same contract as Forest.collide. */
  collide(x, z, radius, out) {
    let hit = null;
    for (let cz = Math.floor((z - 2) / CELL); cz <= Math.floor((z + 2) / CELL); cz++) {
      for (let cx = Math.floor((x - 2) / CELL); cx <= Math.floor((x + 2) / CELL); cx++) {
        hit = deepestOverlap(this.cells.get(cx, cz).solids, x, z, radius, out, hit);
      }
    }
    return hit;
  }
}
