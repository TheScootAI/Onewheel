// The forest: deterministic tree placement in world cells + three levels of detail.
//   LOD0  full ez-tree mesh (every branch)            - close to the rider
//   LOD1  trunk / main limbs + all foliage cards      - mid distance, still shadow casting
//   LOD2  camera-facing impostor baked from the mesh  - everything out to the fog
// LOD1 dithers out while the impostor dithers in, so there is no visible pop.

import * as THREE from 'three';
import { groundHeight, nearestTrail, biome, treeDensity, TRAIL_HALF_WIDTH } from './land.js';
import { hash2i, makeRng } from '../util.js';
import { shared, sunDir, COLORS, SUN_INTENSITY, HEMI_INTENSITY } from './env.js';

const CELL = 32;
const TILE_W = 256;
const TILE_H = 512;
const ATLAS_COLS = 8;
const IMP_STRIDE = 8;

const _nt = { s: 0, d: 0 };

function pick(rng, list) {
  let total = 0;
  for (let i = 0; i < list.length; i += 2) total += list[i + 1];
  let r = rng() * total;
  for (let i = 0; i < list.length; i += 2) {
    r -= list[i + 1];
    if (r <= 0) return list[i];
  }
  return list[0];
}

export class Forest {
  constructor(scene, renderer, protos, quality) {
    this.scene = scene;
    this.protos = protos;
    this.q = quality;
    this.kind = 'tree';
    this.cells = new Map();
    this.byName = Object.fromEntries(protos.map((p, i) => [p.name, i]));
    this.group = new THREE.Group();
    this.group.name = 'forest';
    scene.add(this.group);
    this.frustum = new THREE.Frustum();
    this._pm = new THREE.Matrix4();
    this._sphere = new THREE.Sphere();
    this.stats = { lod0: 0, lod1: 0, imp: 0 };

    const band = quality.lodBand;
    protos.forEach((p, i) => {
      const f = THREE.MathUtils.clamp(p.height / 16, 0.45, 1);
      p.index = i;
      p.lod0 = quality.lod0 * f;
      p.lod1 = quality.lod1 * f; // impostor fully in by here
      p.uniforms.uFade.value.set(p.lod1 - band, p.lod1);
      p.meshes = [0, 1].map((lod) => {
        const cap = lod === 0 ? quality.cap0 : quality.cap1;
        const bark = new THREE.InstancedMesh(p.bark[lod], p.barkMat, cap);
        const leaves = new THREE.InstancedMesh(p.leaves[lod], p.leafMat, cap);
        leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        for (const m of [bark, leaves]) {
          m.count = 0;
          m.frustumCulled = false;
          m.castShadow = true;
          m.receiveShadow = true;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.group.add(m);
        }
        leaves.instanceColor.setUsage(THREE.DynamicDrawUsage);
        bark.customDepthMaterial = p.barkDepth;
        leaves.customDepthMaterial = p.leafDepth;
        return { bark, leaves, cap };
      });
    });

    this._bakeImpostors(renderer);
    this._makeImpostorMesh();
  }

  // --- impostor atlas ---------------------------------------------------------------
  _bakeImpostors(renderer) {
    const rows = Math.ceil(this.protos.length / ATLAS_COLS);
    const rt = new THREE.WebGLRenderTarget(TILE_W * ATLAS_COLS, TILE_H * rows, {
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    rt.texture.anisotropy = 2;
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(rt);
    // clear to a dark foliage colour with zero alpha so mip-mapped edges don't fringe
    renderer.setClearColor(new THREE.Color(0.05, 0.075, 0.03), 0);
    renderer.clear();

    const cam = new THREE.OrthographicCamera();
    const bakeScene = new THREE.Scene();
    this.tileInfo = [];
    this.protos.forEach((p, i) => {
      const w = Math.max(p.crownRadius * 2.15, p.trunkRadius * 4);
      const h = p.height * 1.04;
      const leafMat = new THREE.MeshBasicMaterial({ map: p.leafMat.map, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true });
      leafMat.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb /= max(diffuseColor.a, 0.04);`);
      };
      const barkMat = new THREE.MeshBasicMaterial({ map: p.barkMat.map, color: 0xb8b4ae });
      const a = new THREE.Mesh(p.bark[0], barkMat);
      const b = new THREE.Mesh(p.leaves[0], leafMat);
      bakeScene.add(a, b);
      cam.left = -w / 2;
      cam.right = w / 2;
      cam.bottom = -h * 0.01;
      cam.top = h * 0.99;
      cam.near = 0.1;
      cam.far = 200;
      cam.position.set(0, 0, 100);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const tx = i % ATLAS_COLS;
      const ty = Math.floor(i / ATLAS_COLS);
      rt.viewport.set(tx * TILE_W + 2, ty * TILE_H + 2, TILE_W - 4, TILE_H - 4);
      rt.scissor.copy(rt.viewport);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(bakeScene, cam);
      bakeScene.remove(a, b);
      leafMat.dispose();
      barkMat.dispose();
      this.tileInfo.push({ w, h, u0: (tx * TILE_W + 2) / rt.width, v0: (ty * TILE_H + 2) / rt.height, du: (TILE_W - 4) / rt.width, dv: (TILE_H - 4) / rt.height });
    });
    rt.scissorTest = false;
    rt.viewport.set(0, 0, rt.width, rt.height);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.autoClear = prevAuto;
    this.atlas = rt;
  }

  _makeImpostorMesh() {
    const cap = this.q.capImp;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.impData = new Float32Array(cap * IMP_STRIDE);
    this.impBuffer = new THREE.InstancedInterleavedBuffer(this.impData, IMP_STRIDE);
    this.impBuffer.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.impBuffer, 4, 0));
    geo.setAttribute('iData', new THREE.InterleavedBufferAttribute(this.impBuffer, 4, 4));
    geo.instanceCount = 0;
    this.impCap = cap;

    const n = this.protos.length;
    const tiles = [];
    const sizes = [];
    this.tileInfo.forEach((t, i) => {
      tiles.push(new THREE.Vector4(t.u0, t.v0, t.du, t.dv));
      sizes.push(new THREE.Vector4(t.w, t.h, this.protos[i].lod1 - this.q.lodBand, this.protos[i].kind === 'conifer' ? 0.3 : 0.5));
    });
    const hemiI = HEMI_INTENSITY;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tAtlas: { value: this.atlas.texture },
        uTiles: { value: tiles },
        uSizes: { value: sizes },
        uTime: shared.uTime,
        uWind: shared.uWind,
        uBand: { value: this.q.lodBand },
        uSunColor: { value: COLORS.sun.clone().multiplyScalar(SUN_INTENSITY) },
        uSkyColor: { value: COLORS.hemiSky.clone().multiplyScalar(hemiI) },
        uGroundColor: { value: COLORS.hemiGround.clone().multiplyScalar(hemiI) },
        fogColor: { value: COLORS.fog },
        fogDensity: { value: this.q.fogDensity },
      },
      vertexShader: /* glsl */ `
        attribute vec4 iPos;   // xyz, scale
        attribute vec4 iData;  // proto index, tint, phase, unused
        uniform vec4 uTiles[${n}];
        uniform vec4 uSizes[${n}];
        uniform float uTime;
        uniform vec4 uWind;
        uniform float uBand;
        varying vec2 vUv;
        varying vec2 vQuad;
        varying vec3 vWPos;
        varying vec3 vRight;
        varying vec3 vToCam;
        varying float vFade;
        varying float vTint;
        varying float vCy;
        varying float vFogDepth;
        void main() {
          int idx = int(iData.x + 0.5);
          vec4 tile = uTiles[idx];
          vec4 size = uSizes[idx];
          vec3 base = iPos.xyz;
          vec3 toCam = cameraPosition - base;
          float dist = length(toCam);
          toCam.y = 0.0;
          toCam = normalize(toCam);
          vec3 right = vec3(toCam.z, 0.0, -toCam.x);
          float w = size.x * iPos.w;
          float h = size.y * iPos.w;
          vec3 wp = base + right * (position.x * w) + vec3(0.0, position.y * h - h * 0.01, 0.0);
          float t = uTime * uWind.w;
          float ph = dot(base.xz, vec2(0.37, 0.23));
          float s = sin(t * 0.83 + ph) * 0.6 + sin(t * 1.97 + ph * 1.7) * 0.3;
          wp.xz += uWind.xy * (s + 0.6) * uWind.z * position.y * position.y * h * 0.011;
          vUv = tile.xy + vec2(position.x + 0.5, position.y) * tile.zw;
          vQuad = vec2(position.x * 2.0, position.y);
          vWPos = wp;
          vRight = right;
          vToCam = toCam;
          vFade = smoothstep(size.z, size.z + uBand, dist);
          vTint = iData.y;
          vCy = size.w;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tAtlas;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uGroundColor;
        uniform vec3 fogColor;
        uniform float fogDensity;
        varying vec2 vUv;
        varying vec2 vQuad;
        varying vec3 vWPos;
        varying vec3 vRight;
        varying vec3 vToCam;
        varying float vFade;
        varying float vTint;
        varying float vCy;
        varying float vFogDepth;
        float owHash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float owNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(owHash(i), owHash(i + vec2(1.0, 0.0)), f.x), mix(owHash(i + vec2(0.0, 1.0)), owHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec4 tex = texture2D(tAtlas, vUv);
          if (tex.a < 0.42) discard;
          if (owHash(gl_FragCoord.xy) > vFade * 1.02) discard;
          vec3 sun = vec3(${sunDir.x.toFixed(5)}, ${sunDir.y.toFixed(5)}, ${sunDir.z.toFixed(5)});
          // rounded crown normal reconstructed from the billboard
          vec3 n = normalize(vRight * vQuad.x * 0.9 + vec3(0.0, (vQuad.y - vCy) * 1.3 + 0.25, 0.0) + vToCam * 0.75);
          float nl = dot(n, sun);
          vec3 viewDir = normalize(cameraPosition - vWPos);
          float vl = clamp(dot(-viewDir, sun), 0.0, 1.0);
          float front = clamp(nl * 0.75 + 0.25, 0.0, 1.0);
          vec3 trans = vec3(0.95, 1.05, 0.42) * (clamp(-nl * 0.7 + 0.15, 0.0, 1.0) * 0.6 + pow(vl, 3.0) * 0.75);
          // canopy self shadowing: lit tops, shaded skirts, plus cloud-like dapple
          vec2 q = (vWPos.xz - sun.xz / sun.y * vWPos.y) * 0.13;
          float dapple = smoothstep(0.5, 0.74, owNoise(q) * 0.62 + owNoise(q * 2.9 + 7.3) * 0.38);
          float shade = mix(dapple * 0.5, 0.55 + 0.45 * dapple, smoothstep(0.25, 0.85, vQuad.y));
          vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5) * mix(0.55, 1.0, vQuad.y);
          vec3 col = tex.rgb * vTint * 0.31831 * (hemi + uSunColor * (front + trans) * shade);
          float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          float sunAmt = pow(max(dot(-viewDir, sun), 0.0), 6.0);
          vec3 fogC = mix(fogColor, vec3(${COLORS.fogSun.r.toFixed(4)}, ${COLORS.fogSun.g.toFixed(4)}, ${COLORS.fogSun.b.toFixed(4)}), sunAmt * 0.55);
          gl_FragColor = vec4(mix(col, fogC, fogF), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'impostors';
    this.impMesh = mesh;
    this.group.add(mesh);
  }

  // --- placement ----------------------------------------------------------------------
  _genCell(cx, cz) {
    const rng = makeRng(hash2i(cx, cz, 911));
    const trees = [];
    const x0 = cx * CELL;
    const z0 = cz * CELL;
    const B = this.byName;

    const tryPlace = (x, z, understory) => {
      const dens = treeDensity(x, z);
      const b = biome(x, z);
      nearestTrail(x, z, _nt);
      const ad = Math.abs(_nt.d);
      let name;
      if (understory) {
        // shrubs + saplings; they also fringe the clearings
        if (rng() > 0.25 + dens * 0.5) return;
        name = b < -0.1 ? pick(rng, ['bushA', 3, 'bushB', 3, 'bushC', 2, 'pineD', 4]) : b < 0.3 ? pick(rng, ['bushA', 3, 'bushB', 3, 'bushC', 3, 'pineD', 2, 'aspenC', 1]) : pick(rng, ['bushA', 2, 'bushB', 3, 'bushC', 3, 'aspenC', 4]);
      } else {
        if (rng() > dens * this.q.treeDensity) return;
        if (b < -0.12) name = pick(rng, ['pineA', 4, 'pineB', 4, 'pineC', 3, 'ashB', 0.4]);
        else if (b < 0.28) name = pick(rng, ['pineA', 1.5, 'pineB', 2, 'pineC', 2, 'oakA', 2, 'oakB', 2, 'ashA', 2, 'ashB', 1.5, 'aspenB', 1]);
        else name = pick(rng, ['aspenA', 5, 'aspenB', 5, 'aspenC', 2, 'oakB', 1, 'pineC', 0.6]);
      }
      const pi = B[name];
      const p = this.protos[pi];
      const scale = 0.78 + rng() * 0.5;
      const clear = TRAIL_HALF_WIDTH + (p.kind === 'bush' ? 0.5 + p.crownRadius * scale * 0.55 : 0.55 + p.trunkRadius * scale * 1.6);
      if (ad < clear) return;
      const y = groundHeight(x, z) - 0.12 * scale;
      trees.push({ x, y, z, rot: rng() * Math.PI * 2, scale, pi, tint: 0.8 + rng() * 0.4, hue: rng(), r: p.trunkRadius * scale });
    };

    const G1 = 6; // canopy trees: jittered 6x6 grid
    for (let j = 0; j < G1; j++) for (let i = 0; i < G1; i++) tryPlace(x0 + ((i + 0.15 + rng() * 0.7) / G1) * CELL, z0 + ((j + 0.15 + rng() * 0.7) / G1) * CELL, false);
    const G2 = 5; // understory
    for (let j = 0; j < G2; j++) for (let i = 0; i < G2; i++) tryPlace(x0 + ((i + rng()) / G2) * CELL, z0 + ((j + rng()) / G2) * CELL, true);

    const n = trees.length;
    const cell = {
      n,
      cx: x0 + CELL / 2,
      cz: z0 + CELL / 2,
      cy: 0,
      trees,
      mats: new Float32Array(n * 16),
      cols: new Float32Array(n * 3),
      imp: new Float32Array(n * IMP_STRIDE),
      pi: new Uint8Array(n),
      xs: new Float32Array(n),
      zs: new Float32Array(n),
      rs: new Float32Array(n),
    };
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const c = new THREE.Color();
    let ySum = 0;
    trees.forEach((t, i) => {
      // slight random lean
      e.set((t.hue - 0.5) * 0.08, t.rot, (t.tint - 1) * 0.12);
      q.setFromEuler(e);
      m.compose(v.set(t.x, t.y, t.z), q, sc.setScalar(t.scale));
      m.toArray(cell.mats, i * 16);
      const p = this.protos[t.pi];
      // per-tree foliage colour variation (yellower / bluer / darker)
      c.copy(p.leafTint).multiplyScalar(t.tint);
      c.r *= 0.9 + t.hue * 0.3;
      c.b *= 0.85 + (1 - t.hue) * 0.3;
      c.toArray(cell.cols, i * 3);
      cell.imp.set([t.x, t.y, t.z, t.scale, t.pi, t.tint * (0.9 + t.hue * 0.2), 0, 0], i * IMP_STRIDE);
      cell.pi[i] = t.pi;
      cell.xs[i] = t.x;
      cell.zs[i] = t.z;
      cell.rs[i] = p.kind === 'bush' ? 0 : t.r;
      ySum += t.y;
    });
    cell.cy = n ? ySum / n : groundHeight(cell.cx, cell.cz);
    return cell;
  }

  _cell(cx, cz) {
    const key = cx + ':' + cz;
    let c = this.cells.get(key);
    if (!c) {
      c = this._genCell(cx, cz);
      this.cells.set(key, c);
      if (this.cells.size > 2600) {
        // drop the oldest ~quarter (Map keeps insertion order)
        let k = 0;
        for (const kk of this.cells.keys()) {
          this.cells.delete(kk);
          if (++k > 600) break;
        }
      }
    }
    return c;
  }

  /** Rebuild instance buffers for the current camera. Cheap enough to run every frame. */
  update(camera) {
    const q = this.q;
    const px = camera.position.x;
    const pz = camera.position.z;
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this._pm);
    const far = q.treeRange;
    const c0x = Math.floor((px - far) / CELL);
    const c1x = Math.floor((px + far) / CELL);
    const c0z = Math.floor((pz - far) / CELL);
    const c1z = Math.floor((pz + far) / CELL);
    const protos = this.protos;
    for (const p of protos) {
      p.meshes[0].n = 0;
      p.meshes[1].n = 0;
    }
    let ni = 0;
    const imp = this.impData;
    const impCap = this.impCap;
    const nearLimit = q.lod1 + CELL * 0.75;
    const band = q.lodBand;
    const sphere = this._sphere;
    for (let cz = c0z; cz <= c1z; cz++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const ccx = cx * CELL + CELL / 2;
        const ccz = cz * CELL + CELL / 2;
        const dc = Math.hypot(ccx - px, ccz - pz);
        if (dc > far + CELL * 0.7) continue;
        const cell = this._cell(cx, cz);
        if (cell.n === 0) continue;
        if (dc > nearLimit) {
          sphere.center.set(ccx, cell.cy + 12, ccz);
          sphere.radius = 44;
          if (!this.frustum.intersectsSphere(sphere)) continue;
          if (ni + cell.n > impCap) continue;
          imp.set(cell.imp, ni * IMP_STRIDE);
          ni += cell.n;
        } else {
          for (let i = 0; i < cell.n; i++) {
            const p = protos[cell.pi[i]];
            const d = Math.hypot(cell.xs[i] - px, cell.zs[i] - pz);
            if (d < p.lod1) {
              const lm = p.meshes[d < p.lod0 ? 0 : 1];
              if (lm.n < lm.cap) {
                const o = lm.n * 16;
                const src = i * 16;
                const ba = lm.bark.instanceMatrix.array;
                const la = lm.leaves.instanceMatrix.array;
                for (let k = 0; k < 16; k++) ba[o + k] = la[o + k] = cell.mats[src + k];
                const ca = lm.leaves.instanceColor.array;
                ca[lm.n * 3] = cell.cols[i * 3];
                ca[lm.n * 3 + 1] = cell.cols[i * 3 + 1];
                ca[lm.n * 3 + 2] = cell.cols[i * 3 + 2];
                lm.n++;
              }
            }
            if (d > p.lod1 - band && ni < impCap) {
              const o = ni * IMP_STRIDE;
              const src = i * IMP_STRIDE;
              for (let k = 0; k < IMP_STRIDE; k++) imp[o + k] = cell.imp[src + k];
              ni++;
            }
          }
        }
      }
    }
    let n0 = 0;
    let n1 = 0;
    for (const p of protos) {
      for (let l = 0; l < 2; l++) {
        const lm = p.meshes[l];
        lm.bark.count = lm.leaves.count = lm.n;
        lm.bark.visible = lm.leaves.visible = lm.n > 0;
        if (lm.n) {
          for (const a of [lm.bark.instanceMatrix, lm.leaves.instanceMatrix, lm.leaves.instanceColor]) {
            a.clearUpdateRanges();
            a.addUpdateRange(0, lm.n * a.itemSize);
            a.needsUpdate = true;
          }
        }
        if (l === 0) n0 += lm.n;
        else n1 += lm.n;
      }
    }
    this.impMesh.geometry.instanceCount = ni;
    this.impBuffer.clearUpdateRanges();
    this.impBuffer.addUpdateRange(0, ni * IMP_STRIDE);
    this.impBuffer.needsUpdate = true;
    this.stats.lod0 = n0;
    this.stats.lod1 = n1;
    this.stats.imp = ni;
  }

  /**
   * Trunk collision test for a circle at (x, z). Returns null or
   * { nx, nz, depth } pushing the circle out of the trunk.
   */
  collide(x, z, radius, out) {
    const cx0 = Math.floor((x - 3) / CELL);
    const cx1 = Math.floor((x + 3) / CELL);
    const cz0 = Math.floor((z - 3) / CELL);
    const cz1 = Math.floor((z + 3) / CELL);
    let hit = null;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const cell = this._cell(cx, cz);
        for (let i = 0; i < cell.n; i++) {
          const r = cell.rs[i];
          if (r <= 0) continue;
          const dx = x - cell.xs[i];
          const dz = z - cell.zs[i];
          const rr = r + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 1e-4;
            const depth = rr - d;
            if (!hit || depth > hit.depth) {
              hit = out;
              hit.nx = dx / d;
              hit.nz = dz / d;
              hit.depth = depth;
            }
          }
        }
      }
    }
    return hit;
  }

  /** Is there a trunk blocking the segment a->b (used by the chase camera)? Returns t in 0..1 or 1. */
  segmentBlock(ax, az, bx, bz, pad = 0.25) {
    const minx = Math.min(ax, bx) - 2;
    const maxx = Math.max(ax, bx) + 2;
    const minz = Math.min(az, bz) - 2;
    const maxz = Math.max(az, bz) + 2;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1e-6;
    let best = 1;
    for (let cz = Math.floor(minz / CELL); cz <= Math.floor(maxz / CELL); cz++) {
      for (let cx = Math.floor(minx / CELL); cx <= Math.floor(maxx / CELL); cx++) {
        const cell = this._cell(cx, cz);
        for (let i = 0; i < cell.n; i++) {
          const r = cell.rs[i];
          if (r <= 0) continue;
          const t = ((cell.xs[i] - ax) * dx + (cell.zs[i] - az) * dz) / len2;
          if (t <= 0.05 || t >= 1.15) continue;
          const qx = ax + dx * t - cell.xs[i];
          const qz = az + dz * t - cell.zs[i];
          const rr = r + pad;
          if (qx * qx + qz * qz < rr * rr) {
            const tt = Math.max(0, t - rr / Math.sqrt(len2));
            if (tt < best) best = tt;
          }
        }
      }
    }
    return best;
  }
}
