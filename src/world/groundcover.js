// Understory detail near the camera: grass tufts, ferns, wildflowers, mossy rocks and
// fallen logs. Placement is deterministic per 12 m cell; everything is instanced and
// shrinks into the ground at the edge of its draw range so nothing pops.

import * as THREE from 'three';
import { groundHeight, nearestTrail, treeDensity, biome, TRAIL_HALF_WIDTH } from './land.js';
import { hash2i, makeRng, smoothstep } from '../util.js';
import { shared } from './env.js';
import { LEAF_LIGHTING } from './trees.js';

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

/** Three crossed quads, pivot at the base, 1 m wide x 1 m tall. */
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
      .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHTING)
      .replace('#include <map_fragment>', `#include <map_fragment>\n  diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.6, vOwH));`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif`);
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
    this.cap = cap;
    if (colors) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.n = 0;
  }
  begin() {
    this.n = 0;
  }
  push(mats, cols, count) {
    const room = Math.min(count, this.cap - this.n);
    if (room <= 0) return;
    this.mesh.instanceMatrix.array.set(room === count ? mats : mats.subarray(0, room * 16), this.n * 16);
    if (cols && this.mesh.instanceColor) this.mesh.instanceColor.array.set(room === count ? cols : cols.subarray(0, room * 3), this.n * 3);
    this.n += room;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class GroundCover {
  constructor(scene, textures, quality, assetBase, barkTextures) {
    this.q = quality;
    this.kind = 'rock';
    this.cells = new Map();
    this.group = new THREE.Group();
    this.group.name = 'groundcover';
    scene.add(this.group);
    this.range = { value: quality.coverRange };
    this.farRange = { value: Math.min(110, quality.coverRange * 2.2) };
    this.lastKey = '';
    this.queue = [];

    const d = quality.coverDensity;
    textures.grassCard.colorSpace = THREE.SRGBColorSpace;
    textures.grassCard.anisotropy = 4;
    this.grass = new Layer(crossCardGeometry(3), foliageMaterial(textures.grassCard, { alphaTest: 0.32, sway: 1, range: this.range }), Math.round(26000 * d));
    this.ferns = new Layer(fernGeometry(), foliageMaterial(fernTexture(), { alphaTest: 0.4, sway: 0.5, range: this.range }), Math.round(5000 * d));
    this.flowers = new Layer(crossCardGeometry(2), foliageMaterial(flowerTexture(), { alphaTest: 0.45, sway: 0.8, range: this.range }), Math.round(5000 * d));
    this.layers = [this.grass, this.ferns, this.flowers];

    // fallen logs borrow the pine bark
    const logGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1);
    logGeo.rotateX(Math.PI / 2); // length along +Z
    const uvA = logGeo.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 2, uvA.getY(i) * 5);
    const logMat = mossify(new THREE.MeshStandardMaterial({ map: barkTextures?.map || null, normalMap: barkTextures?.normalMap || null, color: 0x8d8880, roughness: 1 }), this.farRange, 0.85);
    this.logs = new Layer(logGeo, logMat, 400, { castShadow: true, colors: false });
    this.layers.push(this.logs);
    this.rocks = [];
    for (const l of this.layers) this.group.add(l.mesh);

    // rocks are a nicety: never let a failed model load stop the ride
    this.ready = this._loadRocks(assetBase).catch((err) => console.warn('rocks unavailable:', err));
  }

  async _loadRocks(base) {
    // Rock meshes (converted from the ez-tree demo's GLBs) are stored as plain JSON with
    // shared PBR textures, so no glTF loader is needed at runtime.
    const loader = new THREE.TextureLoader();
    const [res, map, normalMap, roughnessMap] = await Promise.all([
      fetch(base + 'rocks.json').then((r) => r.json()),
      loader.loadAsync(base + 'rock_color.webp'),
      loader.loadAsync(base + 'rock_normal.webp'),
      loader.loadAsync(base + 'rock_rough.webp'),
    ]);
    for (const t of [map, normalMap, roughnessMap]) {
      t.flipY = false; // glTF texture convention
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    }
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = mossify(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, metalness: 0, color: new THREE.Color(0.8, 0.78, 0.74) }), this.farRange, 0.7);
    for (const r of res) {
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
  }

  attachColliders(sim) {
    sim.colliders.push(this);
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

  _cell(cx, cz, create = true) {
    const key = cx + ':' + cz;
    let c = this.cells.get(key);
    if (!c && create) {
      c = this._genCell(cx, cz);
      this.cells.set(key, c);
      if (this.cells.size > 1400) {
        let k = 0;
        for (const kk of this.cells.keys()) {
          this.cells.delete(kk);
          if (++k > 350) break;
        }
      }
    }
    return c;
  }

  update(camera, sim, force = false) {
    const px = camera.position.x;
    const pz = camera.position.z;
    const ccx = Math.floor(px / CELL);
    const ccz = Math.floor(pz / CELL);
    const key = ccx + ':' + ccz;
    if (key !== this.lastKey || force) {
      this.lastKey = key;
      this.queue = [];
      const R = Math.ceil(this.farRange.value / CELL) + 1;
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (!this.cells.has(ccx + dx + ':' + (ccz + dz))) this.queue.push([ccx + dx, ccz + dz, dx * dx + dz * dz]);
      this.queue.sort((a, b) => b[2] - a[2]);
      this.dirty = true;
    }
    let budget = force ? Infinity : 6;
    while (this.queue.length && budget-- > 0) {
      const [cx, cz] = this.queue.pop();
      this._cell(cx, cz);
      this.dirty = true;
    }
    if (!this.dirty || (this.queue.length && !force && this._rebuilt === key)) return;
    if (this.queue.length === 0) this.dirty = false;
    this._rebuilt = key;

    for (const l of this.layers) l.begin();
    const near = this.range.value + CELL;
    const far = this.farRange.value + CELL;
    const R = Math.ceil(far / CELL);
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        const cell = this._cell(ccx + dx, ccz + dz, false);
        if (!cell) continue;
        const dist = Math.hypot((ccx + dx + 0.5) * CELL - px, (ccz + dz + 0.5) * CELL - pz);
        if (dist > far) continue;
        if (dist < near) {
          if (cell.grass.n) this.grass.push(cell.grass.mats, cell.grass.cols, cell.grass.n);
          if (cell.ferns.n) this.ferns.push(cell.ferns.mats, cell.ferns.cols, cell.ferns.n);
          if (cell.flowers.n) this.flowers.push(cell.flowers.mats, cell.flowers.cols, cell.flowers.n);
        }
        if (cell.logs.n) this.logs.push(cell.logs.mats, null, cell.logs.n);
        for (let i = 0; i < this.rocks.length; i++) if (cell.rocks[i].n) this.rocks[i].push(cell.rocks[i].mats, null, cell.rocks[i].n);
      }
    }
    for (const l of this.layers) l.end();
  }

  /** Same contract as Forest.collide */
  collide(x, z, radius, out) {
    const cx0 = Math.floor((x - 2) / CELL);
    const cx1 = Math.floor((x + 2) / CELL);
    const cz0 = Math.floor((z - 2) / CELL);
    const cz1 = Math.floor((z + 2) / CELL);
    let hit = null;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const cell = this._cell(cx, cz);
        const S = cell.solids;
        for (let i = 0; i < S.length; i += 3) {
          const dx = x - S[i];
          const dz = z - S[i + 1];
          const rr = S[i + 2] + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 1e-4;
            if (!hit || rr - d > hit.depth) {
              hit = out;
              hit.nx = dx / d;
              hit.nz = dz / d;
              hit.depth = rr - d;
            }
          }
        }
      }
    }
    return hit;
  }
}
