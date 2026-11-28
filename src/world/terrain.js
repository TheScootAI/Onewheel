// Endless terrain: a quadtree of square tiles around the camera. Every tile has the
// same vertex grid, so near tiles resolve the trail bed at 0.5 m while far tiles span
// hundreds of metres. Skirts hide the cracks between detail levels.

import * as THREE from 'three';
import { groundHeight, biome, openness, TRAIL_HALF_WIDTH } from './land.js';
import { makeNoiseTexture } from './env.js';

const N = 32; // segments per tile side
const ROOT = 256;
const MIN = 16;
// A tile of size S is split when the camera is closer than SPLIT[S] to it.
const SPLIT = { 32: 30, 64: 70, 128: 160, 256: 330 };
const VIEW = 520;
const UV_TILE = 2.6; // metres per repeat of the ground photos

const _sample = { h: 0, d: 0, s: 0 };

function buildTileGeometry(x0, z0, size) {
  const cell = size / N;
  const G = N + 3; // height grid includes one extra ring for normals
  const heights = new Float32Array(G * G);
  const trail = new Float32Array(G * G);
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      groundHeight(x0 + (i - 1) * cell, z0 + (j - 1) * cell, _sample);
      heights[j * G + i] = _sample.h;
      trail[j * G + i] = _sample.d;
    }
  }
  // Vertex grid: (N+1)^2 real vertices + a skirt ring => (N+3)^2
  const V = N + 3;
  const pos = new Float32Array(V * V * 3);
  const nor = new Float32Array(V * V * 3);
  const uv = new Float32Array(V * V * 2);
  const land = new Float32Array(V * V * 3);
  const skirt = size * 0.03 + 0.4;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const ci = Math.min(Math.max(i - 1, 0), N);
      const cj = Math.min(Math.max(j - 1, 0), N);
      const isSkirt = ci !== i - 1 || cj !== j - 1;
      const gi = ci + 1;
      const gj = cj + 1;
      const h = heights[gj * G + gi];
      const k = j * V + i;
      const wx = x0 + ci * cell;
      const wz = z0 + cj * cell;
      pos[k * 3] = ci * cell;
      pos[k * 3 + 1] = isSkirt ? h - skirt : h;
      pos[k * 3 + 2] = cj * cell;
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
      const hx = heights[gj * G + gi + 1] - heights[gj * G + gi - 1];
      const hz = heights[(gj + 1) * G + gi] - heights[(gj - 1) * G + gi];
      const inv = 1 / Math.sqrt(hx * hx + hz * hz + 4 * cell * cell);
      nor[k * 3] = -hx * inv;
      nor[k * 3 + 1] = 2 * cell * inv;
      nor[k * 3 + 2] = -hz * inv;
      uv[k * 2] = wx / UV_TILE;
      uv[k * 2 + 1] = wz / UV_TILE;
      land[k * 3] = trail[gj * G + gi];
      land[k * 3 + 1] = openness(wx, wz);
      land[k * 3 + 2] = biome(wx, wz);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aLand', new THREE.BufferAttribute(land, 3));
  // the CPU copies are only needed for the upload
  for (const a of Object.values(geo.attributes)) a.onUpload(freeArray);
  geo.setIndex(sharedIndex());
  const cy = (minY + maxY) / 2;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, cy, size / 2), Math.hypot(size * 0.7072, (maxY - minY) / 2 + skirt));
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, minY - skirt, 0), new THREE.Vector3(size, maxY, size));
  return geo;
}

function freeArray() {
  this.array = null;
}

let _index = null;
function sharedIndex() {
  if (_index) return _index;
  const V = N + 3;
  const idx = new Uint16Array((V - 1) * (V - 1) * 6);
  let p = 0;
  for (let j = 0; j < V - 1; j++) {
    for (let i = 0; i < V - 1; i++) {
      const a = j * V + i;
      const b = a + 1;
      const c = a + V;
      const d = c + 1;
      idx[p++] = a;
      idx[p++] = c;
      idx[p++] = b;
      idx[p++] = b;
      idx[p++] = c;
      idx[p++] = d;
    }
  }
  _index = new THREE.BufferAttribute(idx, 1);
  return _index;
}

export function makeTerrainMaterial(textures, renderer) {
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  for (const t of [textures.dirt, textures.dirtNormal, textures.grass]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
  }
  textures.dirt.colorSpace = THREE.SRGBColorSpace;
  textures.grass.colorSpace = THREE.SRGBColorSpace;
  const noiseTex = makeNoiseTexture(256);

  const mat = new THREE.MeshStandardMaterial({
    map: textures.dirt,
    normalMap: textures.dirtNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 1,
    metalness: 0,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tGrass = { value: textures.grass };
    shader.uniforms.tNoise = { value: noiseTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aLand;\nvarying vec3 vLand;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLand = aLand;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
uniform sampler2D tGrass;
uniform sampler2D tNoise;
varying vec3 vLand;
float owTread = 0.0;`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
  {
    vec2 wuv = vMapUv;
    vec4 nzL = texture2D(tNoise, wuv * 0.031);
    vec4 nzM = texture2D(tNoise, wuv * 0.23);
    vec4 nzS = texture2D(tNoise, wuv * 1.9);
    // de-tiled dirt + grass photos
    vec3 dirtA = texture2D(map, wuv).rgb;
    vec3 dirtB = texture2D(map, wuv * 0.29 + vec2(0.37, 0.11)).rgb;
    vec3 dirt = mix(dirtA, dirtB, 0.35 + 0.3 * nzM.b);
    vec3 grassA = texture2D(tGrass, wuv * 1.3).rgb;
    vec3 grassB = texture2D(tGrass, wuv * 0.21 + vec2(0.13, 0.57)).rgb;
    vec3 grass = mix(grassA, grassB, 0.4);

    float open = vLand.y;
    float biomeV = vLand.z;

    // forest floor: needle / leaf litter with moss and grass creeping in
    vec3 litterC = dirt * mix(vec3(1.45, 1.08, 0.78), vec3(1.75, 1.36, 0.82), smoothstep(-0.2, 0.5, biomeV)) + vec3(0.01, 0.007, 0.003);
    litterC *= 0.75 + 0.6 * nzM.r;
    vec3 mossC = grass * mix(vec3(1.0, 1.25, 0.6), vec3(1.5, 1.65, 0.8), nzM.g);
    float verge = (1.0 - smoothstep(1.0, 4.0, abs(vLand.x))) * 0.22;
    float mossAmt = smoothstep(0.42, 0.62, nzM.g * 0.55 + nzL.r * 0.35 + nzS.g * 0.25 + open * 0.55 - 0.08 + verge);
    vec3 floorC = mix(litterC, mossC, mossAmt);
    // twiggy speckle
    floorC *= 0.82 + 0.36 * nzS.b;

    // trail tread: lighter, drier, packed
    float dl = dot(dirt, vec3(0.3, 0.5, 0.2));
    vec3 treadC = mix(dirt, vec3(dl), 0.3) * vec3(2.95, 2.5, 1.95) * (0.82 + 0.4 * nzM.a) + vec3(0.04, 0.032, 0.022);
    float edge = ${TRAIL_HALF_WIDTH.toFixed(2)} + (nzS.r - 0.5) * 0.45 + (nzM.g - 0.5) * 0.3;
    float td = abs(vLand.x);
    owTread = 1.0 - smoothstep(edge - 0.22, edge + 0.3, td);
    // worn centre line a touch paler
    treadC *= 1.0 + 0.12 * (1.0 - smoothstep(0.0, 0.45, td));
    // scuffed bare-dirt shoulders
    float shoulder = (1.0 - smoothstep(edge, edge + 1.6, td)) * 0.55 * nzS.a;
    vec3 col = mix(floorC, dirt * vec3(1.9, 1.55, 1.2), shoulder);
    col = mix(col, treadC, owTread);
    diffuseColor.rgb *= col;
  }
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(1.0, 0.86, owTread);`,
      );
  };
  mat.customProgramCacheKey = () => 'ow-terrain';
  return mat;
}

class Tile {
  constructor(x, z, size) {
    this.x = x;
    this.z = z;
    this.size = size;
    this.mesh = null;
    this.lastUsed = 0;
  }
}

export class Terrain {
  constructor(scene, material) {
    this.material = material;
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    scene.add(this.group);
    this.tiles = new Map();
    this.visible = [];
    this.wanted = [];
    this.pending = [];
    this.lastX = Infinity;
    this.lastZ = Infinity;
    this.dirty = false; // the wanted tile set differs from what is on screen
    this.frame = 0;
  }

  _collect(x, z, size, cx, cz, out) {
    const dx = Math.max(x - cx, 0, cx - (x + size));
    const dz = Math.max(z - cz, 0, cz - (z + size));
    const dist = Math.hypot(dx, dz);
    if (dist > VIEW) return;
    if (size > MIN && dist < SPLIT[size]) {
      const h = size / 2;
      this._collect(x, z, h, cx, cz, out);
      this._collect(x + h, z, h, cx, cz, out);
      this._collect(x, z + h, h, cx, cz, out);
      this._collect(x + h, z + h, h, cx, cz, out);
    } else {
      out.push(x, z, size, dist);
    }
  }

  _tile(x, z, size) {
    const key = `${size}:${x}:${z}`;
    let t = this.tiles.get(key);
    if (!t) {
      t = new Tile(x, z, size);
      this.tiles.set(key, t);
    }
    return t;
  }

  _build(t) {
    const geo = buildTileGeometry(t.x, t.z, t.size);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(t.x, 0, t.z);
    mesh.receiveShadow = true;
    // The ground shader is the costliest in the scene and most of the ground is hidden
    // behind trunks and undergrowth: draw it after them so the depth test rejects it.
    mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.visible = false;
    this.group.add(mesh);
    t.mesh = mesh;
  }

  /** @param {boolean} sync build everything needed right now (used while loading) */
  update(camX, camZ, sync = false) {
    this.frame++;
    if (Math.hypot(camX - this.lastX, camZ - this.lastZ) > 3 || sync) {
      this.lastX = camX;
      this.lastZ = camZ;
      const list = [];
      const r0x = Math.floor((camX - VIEW) / ROOT);
      const r1x = Math.floor((camX + VIEW) / ROOT);
      const r0z = Math.floor((camZ - VIEW) / ROOT);
      const r1z = Math.floor((camZ + VIEW) / ROOT);
      for (let rz = r0z; rz <= r1z; rz++) for (let rx = r0x; rx <= r1x; rx++) this._collect(rx * ROOT, rz * ROOT, ROOT, camX, camZ, list);
      this.wanted = [];
      this.pending = [];
      for (let i = 0; i < list.length; i += 4) {
        const t = this._tile(list[i], list[i + 1], list[i + 2]);
        t.dist = list[i + 3];
        this.wanted.push(t);
        if (!t.mesh) this.pending.push(t);
      }
      this.pending.sort((a, b) => b.dist - a.dist); // pop() takes nearest
      this.dirty = true;
    }
    // Build a few tiles per frame; swap the visible set once the new one is complete.
    const budget = sync ? Infinity : 1; // ~1 ms per tile on the main thread
    let built = 0;
    while (this.pending.length && built < budget) {
      this._build(this.pending.pop());
      built++;
    }
    if (this.dirty && this.pending.length === 0) {
      for (const t of this.visible) t.mesh.visible = false;
      for (const t of this.wanted) {
        t.mesh.visible = true;
        t.lastUsed = this.frame;
      }
      this.visible = this.wanted;
      this.dirty = false;
      this._evict();
    }
  }

  _evict() {
    if (this.tiles.size < 700) return;
    const old = [...this.tiles.entries()].filter(([, t]) => t.lastUsed !== this.frame && t.mesh).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (let i = 0; i < old.length - 250; i++) {
      const [key, t] = old[i];
      this.group.remove(t.mesh);
      t.mesh.geometry.setIndex(null); // index buffer is shared between tiles
      t.mesh.geometry.dispose();
      this.tiles.delete(key);
    }
  }
}
