// Tree prototypes. Each species variant is grown once with ez-tree (procedural
// branching + photo bark / leaf cards), converted to metres, and given our own
// materials: wind sway, backlit leaf translucency, soft "crown" normals and baked
// interior occlusion. The forest then instances these thousands of times.

import * as THREE from 'three';
import { Tree, TreePreset } from 'ez-tree';
import { shared } from './env.js';

/**
 * kind: conifer | broadleaf | aspen | bush
 * height: target height in metres; keepLevels: branch levels kept in the mid LOD
 */
export const TREE_DEFS = [
  { name: 'pineA', preset: 'Pine Large', seed: 4411, height: 31, kind: 'conifer', keepLevels: 0, tweak: (o) => { o.branch.children[0] = 84; o.leaves.count = 16; o.leaves.size *= 1.12; } },
  { name: 'pineB', preset: 'Pine Large', seed: 9127, height: 25, kind: 'conifer', keepLevels: 0, tweak: (o) => { o.branch.children[0] = 72; o.leaves.count = 16; o.leaves.size *= 1.15; o.branch.start[1] = 0.36; } },
  { name: 'pineC', preset: 'Pine Medium', seed: 733, height: 18, kind: 'conifer', keepLevels: 0, tweak: (o) => { o.branch.children[0] = 64; o.leaves.count = 20; o.leaves.size *= 1.3; } },
  { name: 'pineD', preset: 'Pine Small', seed: 2861, height: 8, kind: 'conifer', keepLevels: 0, tweak: (o) => { o.branch.children[0] = Math.round(o.branch.children[0] * 0.55); o.branch.segments[1] = 4; o.branch.sections[1] = 5; o.leaves.count = Math.round(o.leaves.count * 0.7); o.leaves.size *= 1.3; } },
  { name: 'oakA', preset: 'Oak Large', seed: 5150, height: 21, kind: 'broadleaf', keepLevels: 1, tweak: (o) => { o.branch.segments[0] = 9; o.branch.sections[0] = 10; } },
  { name: 'oakB', preset: 'Oak Medium', seed: 808, height: 15, kind: 'broadleaf', keepLevels: 1, tweak: (o) => { o.branch.segments[0] = 8; o.branch.sections[0] = 10; } },
  { name: 'ashA', preset: 'Ash Large', seed: 3090, height: 23, kind: 'broadleaf', keepLevels: 1 },
  { name: 'ashB', preset: 'Ash Medium', seed: 1207, height: 14, kind: 'broadleaf', keepLevels: 1 },
  { name: 'aspenA', preset: 'Aspen Large', seed: 6021, height: 21, kind: 'aspen', keepLevels: 1 },
  { name: 'aspenB', preset: 'Aspen Medium', seed: 1418, height: 15, kind: 'aspen', keepLevels: 1 },
  { name: 'aspenC', preset: 'Aspen Small', seed: 77, height: 8, kind: 'aspen', keepLevels: 1 },
  { name: 'bushA', preset: 'Bush 1', seed: 311, height: 2.3, kind: 'bush', keepLevels: 0, tweak: (o) => { o.leaves.count = Math.ceil(o.leaves.count * 0.55); o.leaves.size *= 1.3; o.branch.segments[1] = 3; o.branch.segments[2] = 3; o.branch.sections[2] = 4; o.branch.sections[3] = 3; } },
  { name: 'bushB', preset: 'Bush 2', seed: 2718, height: 1.7, kind: 'bush', keepLevels: 0, tweak: (o) => { o.leaves.count = Math.ceil(o.leaves.count * 0.55); o.leaves.size *= 1.3; o.branch.segments[1] = 3; o.branch.segments[2] = 3; o.branch.sections[2] = 4; o.branch.sections[3] = 3; } },
  { name: 'bushC', preset: 'Bush 3', seed: 6283, height: 2.8, kind: 'bush', keepLevels: 0, tweak: (o) => { o.leaves.count = Math.ceil(o.leaves.count * 0.55); o.leaves.size *= 1.3; o.branch.segments[1] = 3; o.branch.segments[2] = 3; o.branch.sections[2] = 4; o.branch.sections[3] = 3; } },
];

const WIND_PARS = /* glsl */ `
uniform float uTime;
uniform vec4 uWind;
uniform float uTreeH;
vec3 owSway(vec3 p, vec3 origin) {
  float ph = dot(origin.xz, vec2(0.37, 0.23));
  float hN = clamp(p.y / uTreeH, 0.0, 1.0);
  float bend = hN * hN;
  float t = uTime * uWind.w;
  float s = sin(t * 0.83 + ph) * 0.6 + sin(t * 1.97 + ph * 1.7) * 0.3 + sin(t * 3.1 + ph * 0.6) * 0.1;
  float amp = uWind.z * bend * uTreeH * 0.011;
  p.xz += uWind.xy * (s * amp + amp * 0.6);
  return p;
}
`;
const INSTANCE_ORIGIN = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 owOrigin = instanceMatrix[3].xyz;
#else
  vec3 owOrigin = modelMatrix[3].xyz;
#endif
`;
const BARK_VERT = /* glsl */ `
#include <begin_vertex>
${INSTANCE_ORIGIN}
transformed = owSway(transformed, owOrigin);
`;
const LEAF_VERT = /* glsl */ `
#include <begin_vertex>
${INSTANCE_ORIGIN}
{
  float t = uTime * uWind.w;
  float fl = dot(position, vec3(1.7, 2.3, 1.1)) + owOrigin.x;
  // leaf-card flutter, strongest at the free tip of each card
  vec3 flutter = vec3(sin(t * 3.7 + fl), sin(t * 2.9 + fl * 1.3), cos(t * 3.3 + fl * 0.7));
  transformed += flutter * (uWind.z * 0.05 * uFlutter);
  transformed = owSway(transformed, owOrigin);
}
`;

function patchWind(shader, uniforms, vertChunk) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${WIND_PARS}\nuniform float uFlutter;`)
    .replace('#include <begin_vertex>', vertChunk);
}

// Foliage lighting: wrap + transmitted light so backlit crowns glow.
export const LEAF_LIGHTING = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  /float dotNL = saturate[^;]*;\s*vec3 irradiance = dotNL \* directLight\.color;\s*reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert\( material\.diffuseColor \);/,
  /* glsl */ `
  float owNL = dot( geometryNormal, directLight.direction );
  float owFront = saturate( owNL * 0.75 + 0.25 );
  float owBack = saturate( -owNL * 0.7 + 0.15 );
  float owVL = saturate( dot( -geometryViewDir, directLight.direction ) );
  vec3 owTrans = vec3( 0.95, 1.05, 0.42 ) * ( owBack * 0.6 + pow( owVL, 3.0 ) * 0.75 );
  reflectedLight.directDiffuse += ( owFront + owTrans ) * directLight.color * BRDF_Lambert( material.diffuseColor );
`,
);
if (LEAF_LIGHTING === THREE.ShaderChunk.lights_lambert_pars_fragment) console.warn('leaf lighting patch did not apply');

const FADE_PARS = /* glsl */ `
uniform vec2 uFade; // x: start, y: end of dither fade-out distance
varying float vOwFade;
`;

function makeLeafMaterial(map, alphaTest, uniforms) {
  const mat = new THREE.MeshLambertMaterial({
    map,
    alphaTest: Math.min(alphaTest, 0.4),
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  mat.onBeforeCompile = (shader) => {
    patchWind(shader, uniforms, LEAF_VERT);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FADE_PARS}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\nvOwFade = 1.0 - smoothstep(uFade.x, uFade.y, length(mvPosition.xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_PARS}`)
      .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHTING)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
  #include <map_fragment>
  // textures are premultiplied; undo so cut-out edges keep their colour
  diffuseColor.rgb /= max( diffuseColor.a, 0.04 );
  // keep coverage as cards shrink with distance, then dither out into the impostor
  diffuseColor.a *= 1.0 + distance( vWPos, cameraPosition ) * 0.018;
  diffuseColor.a *= step( owHash( gl_FragCoord.xy ), vOwFade * 1.02 );
`,
      )
      // crown normals should not flip on back faces
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif`);
  };
  mat.customProgramCacheKey = () => 'ow-leaf';
  return mat;
}

function makeBarkMaterial(src, uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    map: src.map,
    normalMap: src.normalMap,
    roughnessMap: src.roughnessMap,
    roughness: 1,
    metalness: 0,
    color: new THREE.Color(0.82, 0.8, 0.78),
  });
  mat.normalScale.set(1.4, 1.4);
  mat.onBeforeCompile = (shader) => {
    patchWind(shader, uniforms, BARK_VERT);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FADE_PARS}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\nvOwFade = 1.0 - smoothstep(uFade.x, uFade.y, length(mvPosition.xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_PARS}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
  #include <map_fragment>
  if ( owHash( gl_FragCoord.xy ) > vOwFade * 1.02 ) discard;
  // moss + damp darkening toward the root flare
  {
    float owBase = 1.0 - smoothstep( 0.0, 2.2, vWPos.y - vOwBaseY );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.55, 0.78, 0.36 ) + vec3( 0.0, 0.012, 0.0 ), owBase * 0.55 );
  }
`,
      );
    // world-space base height of this instance for the moss gradient
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vOwBaseY;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n#ifdef USE_INSTANCING\n vOwBaseY = (modelMatrix * vec4(owOrigin, 1.0)).y;\n#else\n vOwBaseY = owOrigin.y;\n#endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vOwBaseY;`);
  };
  mat.customProgramCacheKey = () => 'ow-bark';
  return mat;
}

function makeDepthMaterial(map, alphaTest, uniforms, leaf) {
  const mat = new THREE.MeshDepthMaterial({ map: map || null, alphaTest: map ? Math.min(alphaTest, 0.4) : 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => patchWind(shader, uniforms, leaf ? LEAF_VERT : BARK_VERT);
  mat.customProgramCacheKey = () => (leaf ? 'ow-leaf-depth' : 'ow-bark-depth');
  return mat;
}

/** Grow one prototype and return geometry (in metres) + materials. */
function buildPrototype(def) {
  const tree = new Tree();
  const opts = structuredClone(TreePreset[def.preset]);
  if (def.tweak) def.tweak(opts);
  opts.seed = def.seed;
  tree.options.copy(opts);

  // record where each branch level ends in the index buffer (generation is breadth first)
  const levelEnd = [];
  const origGen = tree.generateBranch.bind(tree);
  tree.generateBranch = (branch) => {
    origGen(branch);
    levelEnd[branch.level] = tree.branches.indices.length;
  };
  tree.generate();

  const bGeo = tree.branchesMesh.geometry;
  const lGeo = tree.leavesMesh.geometry;
  bGeo.computeBoundingBox();
  lGeo.computeBoundingBox();
  const rawH = Math.max(bGeo.boundingBox.max.y, lGeo.boundingBox.max.y);
  const s = def.height / rawH;
  bGeo.scale(s, s, s);
  lGeo.scale(s, s, s);

  // --- crown profile for occlusion + soft normals
  const lp = lGeo.attributes.position;
  const BINS = 16;
  const rmax = new Float32Array(BINS).fill(0.01);
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < lp.count; i++) {
    const y = lp.getY(i);
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  const binOf = (y) => Math.min(BINS - 1, Math.max(0, Math.floor(((y - yMin) / (yMax - yMin + 1e-5)) * BINS)));
  let crownR = 0;
  for (let i = 0; i < lp.count; i++) {
    const r = Math.hypot(lp.getX(i), lp.getZ(i));
    const b = binOf(lp.getY(i));
    if (r > rmax[b]) rmax[b] = r;
    if (r > crownR) crownR = r;
  }
  const cy = def.kind === 'conifer' ? yMin + (yMax - yMin) * 0.3 : (yMin + yMax) * 0.5;
  const normals = lGeo.attributes.normal;
  const colors = new Float32Array(lp.count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const y = lp.getY(i);
    const z = lp.getZ(i);
    const r = Math.hypot(x, z);
    const rel = r / rmax[binOf(y)];
    const hN = (y - yMin) / (yMax - yMin + 1e-5);
    let ao = 0.34 + 0.66 * THREE.MathUtils.smoothstep(rel, 0.1, 0.95);
    ao *= 0.72 + 0.28 * hN;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = ao;
    v.set(x, (y - cy) * (def.kind === 'conifer' ? 0.35 : 0.9), z).normalize();
    if (def.kind === 'conifer') v.y += 0.45;
    n.set(normals.getX(i), normals.getY(i), normals.getZ(i));
    if (n.y < 0) n.negate();
    v.multiplyScalar(0.72).addScaledVector(n, 0.28).normalize();
    normals.setXYZ(i, v.x, v.y, v.z);
  }
  lGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  lGeo.computeBoundingSphere();
  bGeo.computeBoundingSphere();

  // --- mid LOD: trunk (+ main limbs) only, all foliage
  const bLow = new THREE.BufferGeometry();
  bLow.setAttribute('position', bGeo.attributes.position);
  bLow.setAttribute('normal', bGeo.attributes.normal);
  bLow.setAttribute('uv', bGeo.attributes.uv);
  const cut = levelEnd[Math.min(def.keepLevels, levelEnd.length - 1)];
  bLow.setIndex(new THREE.BufferAttribute(bGeo.index.array.slice(0, cut), 1));
  bLow.boundingSphere = bGeo.boundingSphere;

  // --- mid LOD foliage: every other leaf card, enlarged to keep the crown's density
  const perLeafVerts = opts.leaves.billboard === 'double' ? 8 : 4;
  const perLeafIdx = opts.leaves.billboard === 'double' ? 12 : 6;
  const leafCount = Math.floor(lp.count / perLeafVerts);
  const keep = Math.ceil(leafCount / 2);
  const lLow = new THREE.BufferGeometry();
  {
    const P = new Float32Array(keep * perLeafVerts * 3);
    const Nn = new Float32Array(keep * perLeafVerts * 3);
    const U = new Float32Array(keep * perLeafVerts * 2);
    const C = new Float32Array(keep * perLeafVerts * 3);
    const I = new Uint16Array(keep * perLeafIdx);
    const srcI = lGeo.index.array;
    const uvA = lGeo.attributes.uv;
    const GROW = 1.38;
    for (let k = 0; k < keep; k++) {
      const src = k * 2 * perLeafVerts;
      const dst = k * perLeafVerts;
      let cxs = 0, cys = 0, czs = 0;
      for (let j = 0; j < perLeafVerts; j++) { cxs += lp.getX(src + j); cys += lp.getY(src + j); czs += lp.getZ(src + j); }
      cxs /= perLeafVerts; cys /= perLeafVerts; czs /= perLeafVerts;
      for (let j = 0; j < perLeafVerts; j++) {
        const a = src + j, b = dst + j;
        P[b * 3] = cxs + (lp.getX(a) - cxs) * GROW;
        P[b * 3 + 1] = cys + (lp.getY(a) - cys) * GROW;
        P[b * 3 + 2] = czs + (lp.getZ(a) - czs) * GROW;
        Nn[b * 3] = normals.getX(a); Nn[b * 3 + 1] = normals.getY(a); Nn[b * 3 + 2] = normals.getZ(a);
        U[b * 2] = uvA.getX(a); U[b * 2 + 1] = uvA.getY(a);
        C[b * 3] = colors[a * 3]; C[b * 3 + 1] = colors[a * 3 + 1]; C[b * 3 + 2] = colors[a * 3 + 2];
      }
      for (let j = 0; j < perLeafIdx; j++) I[k * perLeafIdx + j] = srcI[k * 2 * perLeafIdx + j] - src + dst;
    }
    lLow.setAttribute('position', new THREE.BufferAttribute(P, 3));
    lLow.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    lLow.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    lLow.setAttribute('color', new THREE.BufferAttribute(C, 3));
    lLow.setIndex(new THREE.BufferAttribute(I, 1));
    lLow.boundingSphere = lGeo.boundingSphere;
  }

  const srcBark = tree.branchesMesh.material;
  const srcLeaf = tree.leavesMesh.material;
  const uniforms = {
    uTime: shared.uTime,
    uWind: shared.uWind,
    uTreeH: { value: def.height },
    uFlutter: { value: def.kind === 'conifer' ? 0.5 : 1.0 },
    uFade: { value: new THREE.Vector2(1e5, 1e5 + 1) },
  };
  // ez-tree shares bark textures between trees and stores the per-preset tiling in
  // texture.repeat; bake that tiling into this prototype's UVs instead.
  const barkTex = { map: srcBark.map, normalMap: srcBark.normalMap, roughnessMap: srcBark.roughnessMap };
  if (srcBark.map) {
    const rx = srcBark.map.repeat.x;
    const ry = srcBark.map.repeat.y;
    const uvA = bGeo.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * rx, uvA.getY(i) * ry);
    for (const t of Object.values(barkTex)) {
      if (!t) continue;
      t.repeat.set(1, 1);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    }
  }
  const leafMap = srcLeaf.map;
  leafMap.anisotropy = 4;

  const trunkRadius = (opts.branch.radius[0] || 1) * s * (def.kind === 'bush' ? 0.3 : 0.92);
  return {
    def,
    name: def.name,
    kind: def.kind,
    height: def.height,
    crownRadius: crownR,
    trunkRadius,
    uniforms,
    bark: [bGeo, bLow],
    leaves: [lGeo, lLow],
    barkMat: makeBarkMaterial(barkTex, uniforms),
    leafMat: makeLeafMaterial(leafMap, srcLeaf.alphaTest, uniforms),
    barkDepth: makeDepthMaterial(null, 0, uniforms, false),
    leafDepth: makeDepthMaterial(leafMap, srcLeaf.alphaTest, uniforms, true),
    leafTint: new THREE.Color(srcLeaf.color),
    tris: [(bGeo.index.count + lGeo.index.count) / 3, (cut + lLow.index.count) / 3],
  };
}

export function buildPrototypes(onProgress) {
  const out = [];
  TREE_DEFS.forEach((def, i) => {
    out.push(buildPrototype(def));
    if (onProgress) onProgress((i + 1) / TREE_DEFS.length);
  });
  return out;
}

/** Resolve once every bark / leaf photo used by the prototypes has finished loading. */
export async function texturesReady(protos, timeoutMs = 30000) {
  const texs = new Set();
  for (const p of protos) for (const t of [p.barkMat.map, p.barkMat.normalMap, p.barkMat.roughnessMap, p.leafMat.map]) if (t) texs.add(t);
  const t0 = performance.now();
  for (;;) {
    let ok = true;
    for (const t of texs) if (!t.image || t.image.complete === false || !t.image.width) ok = false;
    if (ok) return;
    if (performance.now() - t0 > timeoutMs) throw new Error('Timed out loading tree textures');
    await new Promise((r) => setTimeout(r, 40));
  }
}
