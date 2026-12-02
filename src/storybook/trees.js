// The storybook's trees (docs/features/art-styles2.md): every species drawn anew as a few big shapes.
// A pine is a red-brown trunk under ragged tiers; an oak or an ash a bent trunk, a few limbs and a
// crown of lumpy balls; an aspen a pale stem under a tall yellow column of them; a bush two or three
// on the ground. Colour is in the vertices (shade under each mass, light on top), no photographs.
//
// They are prototypes of the same record world/trees.js makes, so the forest (placement, levels of
// detail, impostors, shadow casters, wind, the rider pushing through, a burn's charred trees) treats
// them as it treats the grown ones. What placement and colliders read (height, crown radius, trunk
// radius, low reach) is the default game's, frozen in metrics.js: every tree stands where it stood,
// with the trunk collider it had.

import * as THREE from 'three';
import { shared } from '../world/env.js';
import { patchTree, patchLeafLighting } from '../world/trees.js';
import { makeRng, clamp, smoothstep } from '../util.js';
import { TREE_METRICS } from './metrics.js';
import { INK, blob, tube, tint, merge, place, paintPatch, mulc, mixc } from './paint.js';

// (the order of world/trees.js TREE_DEFS: the forest indexes prototypes by it)
const DEFS = [
  { name: 'pineA', seed: 11, leaf: INK.pine, bark: INK.barkPine, tiers: [8, 5] },
  { name: 'pineB', seed: 23, leaf: INK.pineDark, bark: INK.barkPine, tiers: [7, 5] },
  { name: 'pineC', seed: 37, leaf: INK.pine, bark: INK.barkPine, tiers: [6, 4] },
  { name: 'pineD', seed: 41, leaf: mixc(INK.pine, INK.ash, 0.35), bark: INK.barkPine, tiers: [5, 4] },
  { name: 'oakA', seed: 53, leaf: INK.oak, bark: INK.barkOak, puffs: 6 },
  { name: 'oakB', seed: 67, leaf: mixc(INK.oak, INK.pine, 0.3), bark: INK.barkOak, puffs: 5 },
  { name: 'ashA', seed: 71, leaf: INK.ash, bark: INK.barkOak, puffs: 6 },
  { name: 'ashB', seed: 83, leaf: mixc(INK.ash, INK.aspen, 0.3), bark: INK.barkOak, puffs: 4 },
  { name: 'aspenA', seed: 97, leaf: INK.aspen, bark: INK.barkAspen, puffs: 5 },
  { name: 'aspenB', seed: 101, leaf: mixc(INK.aspen, INK.orange, 0.25), bark: INK.barkAspen, puffs: 4 },
  { name: 'aspenC', seed: 113, leaf: mixc(INK.aspen, INK.ash, 0.4), bark: INK.barkAspen, puffs: 3 },
  { name: 'bushA', seed: 127, leaf: INK.bush, bark: INK.barkDark, puffs: 3 },
  { name: 'bushB', seed: 131, leaf: mixc(INK.bush, INK.aspen, 0.3), bark: INK.barkDark, puffs: 2 },
  { name: 'bushC', seed: 149, leaf: INK.bushBlue, bark: INK.barkDark, puffs: 4 },
  { name: 'brush', seed: 151, leaf: mixc(INK.bush, INK.ash, 0.4), bark: INK.barkDark, puffs: 2 },
];

/** A mass of leaves: a lumpy ball shaded dark underneath and light on top (grey: the forest tints each tree). */
function puff(x, y, z, rx, ry, rz, detail, seed, flatBottom = -2) {
  const rng = makeRng(seed);
  const g = blob(rx, ry, rz, detail, seed, { lobes: 16, lump: 0.36, rough: 0.09, flatBottom });
  const k = 0.9 + rng() * 0.22;
  const warm = 0.94 + rng() * 0.14;
  tint(g, (px, py, pz, nx, ny) => {
    const s = (0.5 + 0.62 * smoothstep(-0.55, 0.75, ny)) * k * (0.92 + 0.16 * smoothstep(-ry, ry, py));
    return [s * warm, s, s * (2 - warm) * 0.96];
  });
  return place(g, x, y, z, 0, rng() * 6.28, 0);
}

/** A trunk: a bent, tapering tube with a flare at the root, darker toward the ground, with a few rings of darker bark. */
function trunk(H, R, top, tipR, sides, rings, seed, bark, { bend = 1, marks = 0 } = {}) {
  const rng = makeRng(seed + 5);
  const ph = rng() * 6.28;
  const amp = Math.min(R * 0.9, 0.35) * bend;
  const pts = [];
  const radii = [];
  const cols = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const y = -0.35 + (top + 0.35) * t ** 1.25;
    const u = Math.max(0, y) / H;
    pts.push([Math.sin(ph + u * 5.1) * amp * u * 2.2, y, Math.cos(ph * 1.7 + u * 4.3) * amp * u * 2.2]);
    radii.push((R * (1 - u * 0.75) + R * 1.1 * Math.exp(-Math.max(0, y) / (0.5 + R))) * (1 - t) + tipR * t);
    const dark = marks > 0 && i > 1 && rng() < marks ? 0.45 : 1;
    cols.push(mulc(bark, (0.62 + 0.5 * smoothstep(0, 0.5, u)) * dark * (0.92 + rng() * 0.16)));
  }
  return { geo: tube(pts, radii, sides, { color: (i, k) => mulc(cols[i], 0.9 + 0.2 * ((k * 7 + i * 3) % 5) / 4) }), at: (y) => {
    const u = Math.max(0, y) / H;
    return [Math.sin(ph + u * 5.1) * amp * u * 2.2, y, Math.cos(ph * 1.7 + u * 4.3) * amp * u * 2.2];
  } };
}

/** One tier of a pine: a ragged cone, its skirt drooping, shaded dark underneath. */
function tier(cx, y0, cz, r, h, segs, seed) {
  const rng = makeRng(seed);
  const pos = [cx, y0 + h, cz];
  const col = [1.12, 1.12, 1.05];
  const idx = [];
  const k = 0.9 + rng() * 0.2;
  const spin = rng() * 6.28;
  for (let s = 0; s < segs; s++) {
    const a = spin + (s / segs) * Math.PI * 2;
    const out = 0.8 + 0.4 * rng() * (s % 2 ? 1 : 0.55);
    const rr = r * out;
    // a shoulder half way down, then the rim, which hangs
    pos.push(cx + Math.cos(a) * rr * 0.56, y0 + h * 0.52, cz + Math.sin(a) * rr * 0.56);
    col.push(1.0 * k, 1.0 * k, 0.98 * k);
    pos.push(cx + Math.cos(a) * rr, y0 - h * (0.06 + 0.16 * rng()), cz + Math.sin(a) * rr);
    col.push(0.74 * k, 0.8 * k, 0.86 * k);
  }
  const under = pos.length / 3;
  pos.push(cx, y0 + h * 0.3, cz);
  col.push(0.34, 0.4, 0.46);
  for (let s = 0; s < segs; s++) {
    const a = 1 + s * 2, b = 1 + ((s + 1) % segs) * 2;
    idx.push(0, b, a, a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, under);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(outward(pos, idx, cx, y0 + h * 0.4, cz));
  g.computeVertexNormals();
  return g;
}

/** Wind every triangle so it faces away from (cx, cy, cz). */
function outward(pos, idx, cx, cy, cz) {
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (pos[a] + pos[b] + pos[c]) / 3 - cx, my = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3 - cy, mz = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - cz;
    if (nx * mx + ny * my + nz * mz < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  return idx;
}

/** One species at one level of detail (0 near, 1 mid, 2 what the sun sees): { bark, leaves, radius }. */
function grow(def, lod) {
  const M = TREE_METRICS[def.name];
  const H = M.height;
  const R = M.trunkRadius;
  const rng = makeRng(def.seed * 101);
  const bark = [];
  const leaves = [];
  const sides = lod === 0 ? 7 : 5;
  const det = lod === 0 ? 3 : lod === 1 ? 2 : 1;
  let radius = 0;
  if (M.kind === 'conifer') {
    const n = def.tiers[lod === 0 ? 0 : 1] - (lod === 2 ? 1 : 0);
    const Rc = clamp(M.crownRadius * 0.5, H * 0.15, H * 0.2);
    const yb = H * (def.name === 'pineD' ? 0.14 : 0.3);
    const t = trunk(H, R, H * 0.96, R * 0.12, sides, lod === 0 ? 7 : 4, def.seed, def.bark, { bend: 0.5 });
    bark.push(t.geo);
    const step = (H - yb) / n;
    for (let i = 0; i < n; i++) {
      const y0 = yb + step * i;
      const r = Rc * (1 - i / n) ** 0.8 + (0.12 + 0.02 * H) * 0.6;
      const c = t.at(y0);
      leaves.push(tier(c[0] + (rng() - 0.5) * r * 0.16, y0, c[2] + (rng() - 0.5) * r * 0.16, r, step * (i === n - 1 ? 1.25 : 2.0), lod === 0 ? 9 : 6, def.seed * 31 + i));
      radius = Math.max(radius, r * 1.25);
    }
  } else if (M.kind === 'bush') {
    const Rc = M.crownRadius * 0.72;
    bark.push(tube([[0, -0.2, 0], [0.03, H * 0.35, 0.02]], [Math.max(R * 2.5, 0.03), 0.012], 3, { color: mulc(def.bark, 0.7) }));
    for (let i = 0; i < def.puffs; i++) {
      const a = (i / def.puffs) * 6.28 + rng();
      const d = i === 0 ? 0 : Rc * (0.42 + 0.2 * rng());
      const r = (i === 0 ? 0.74 : 0.5 + 0.14 * rng()) * Rc;
      const ry = Math.min(H * 0.56, r * 0.95) * (i === 0 ? 1 : 0.8);
      leaves.push(puff(Math.cos(a) * d, ry * 0.86 + (i === 0 ? H - ry * 1.9 : 0), Math.sin(a) * d, r, ry, r, det, def.seed * 17 + i, -0.8));
      radius = Math.max(radius, d + r * 1.2);
    }
  } else if (M.kind === 'aspen') {
    const Rc = clamp(M.crownRadius * 0.5, H * 0.12, H * 0.17);
    const t = trunk(H, Math.max(R, 0.05), H * 0.9, 0.025, sides, lod === 0 ? 9 : 5, def.seed, def.bark, { bend: 0.8, marks: 0.4 });
    bark.push(t.geo);
    const y0 = H * 0.42;
    for (let i = 0; i < def.puffs; i++) {
      const u = (i + 0.5) / def.puffs;
      const y = y0 + (H - y0 - Rc * 0.5) * u;
      const c = t.at(y);
      const r = Rc * (1 - 0.45 * Math.abs(u - 0.4) * 2) * (0.85 + rng() * 0.3);
      const a = rng() * 6.28;
      leaves.push(puff(c[0] + Math.cos(a) * r * 0.4, y, c[2] + Math.sin(a) * r * 0.4, r, r * 1.15, r, det, def.seed * 13 + i));
      radius = Math.max(radius, r * 1.75);
    }
  } else {
    // oak, ash: a trunk to the fork, limbs out to a crown of big masses
    const Rc = Math.min(M.crownRadius * 0.52, H * 0.3);
    const fork = H * 0.44;
    const t = trunk(H, R, fork + H * 0.12, R * 0.4, sides, lod === 0 ? 6 : 4, def.seed, def.bark, { bend: 1.2 });
    bark.push(t.geo);
    const top = t.at(fork);
    const yc = H * 0.7;
    leaves.push(puff(top[0], yc + Rc * 0.1, top[2], Rc * 0.82, H * 0.26, Rc * 0.82, det, def.seed * 19));
    radius = Rc * 0.95;
    for (let i = 1; i < def.puffs; i++) {
      const a = (i / (def.puffs - 1)) * 6.28 + rng() * 0.7;
      const d = Rc * (0.56 + 0.14 * rng());
      const r = Rc * (0.46 + 0.16 * rng());
      const y = yc + (rng() - 0.62) * H * 0.2;
      const px = top[0] + Math.cos(a) * d;
      const pz = top[2] + Math.sin(a) * d;
      leaves.push(puff(px, y, pz, r, r * 0.82, r, det, def.seed * 19 + i));
      radius = Math.max(radius, d + r * 1.2);
      // a limb reaching into it (near and mid levels: every other one at mid)
      if (lod === 0 || (lod === 1 && i % 2)) {
        const b = mulc(def.bark, 0.8);
        bark.push(tube([[top[0], fork - H * 0.04, top[2]], [top[0] + Math.cos(a) * d * 0.45, fork + (y - fork) * 0.55, top[2] + Math.sin(a) * d * 0.45], [px, y - r * 0.2, pz]], [R * 0.5, R * 0.3, R * 0.1], lod === 0 ? 5 : 4, { color: b }));
      }
    }
  }
  return { bark: merge(bark), leaves: merge(leaves), radius };
}

// --- materials: the forest's own vertex work (world/trees.js patchTree: sway, push, the fade between levels) and the paint
function leafMaterial(uniforms, rows) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    patchTree(shader, uniforms, true, true);
    patchLeafLighting(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
  { float owH = owHash( gl_FragCoord.xy ); if ( owH > vOwFade * 1.02 || owH < vOwFadeIn ) discard; }
  { // leaves in rows: scalloped bands, each lit along its top and dark where it tucks under the one above
    vec2 owS = vec2( vWPos.x + vWPos.z * 0.62, vWPos.y - vOwBaseY ) * ${rows.toFixed(2)};
    float owRow = owS.y + 0.2 * cos( owS.x * 6.2832 + floor( owS.y ) * 2.4 ) + 0.1 * owNoise( owS * 1.7 );
    float owF = fract( owRow );
    diffuseColor.rgb *= mix( 0.7, 1.06, smoothstep( 0.08, 0.26, owF ) ) * mix( 1.0, 1.1, smoothstep( 0.7, 0.9, owF ) );
  }`,
    );
    paintPatch(shader, { edge: 0.34, dab: 0.16, dabScale: 0.9 });
  };
  mat.defines = { OW_FOLIAGE_SHADOW: '', OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => 'sb-leaf-' + rows;
  return mat;
}

function barkMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.burnFrom = { value: 1e9 }; // (a burnt forest: forest.js sets it to the first charred instance)
  mat.onBeforeCompile = (shader) => {
    patchTree(shader, uniforms, false, true);
    shader.uniforms.uBurnFrom = mat.userData.burnFrom;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBurnFrom;\nvarying float vOwBurnt;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_INSTANCING\nvOwBurnt = step( uBurnFrom, float( gl_InstanceID ) );\n#else\nvOwBurnt = 0.0;\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOwBurnt;').replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
  { float owH = owHash( gl_FragCoord.xy ); if ( owH > vOwFade * 1.02 || owH < vOwFadeIn ) discard; }
  // charred: an ink-black trunk, greyer up high
  if ( vOwBurnt > 0.5 ) diffuseColor.rgb = mix( vec3( 0.03, 0.028, 0.04 ), vec3( 0.09, 0.08, 0.1 ), smoothstep( 3.0, 14.0, vWPos.y - vOwBaseY ) ) * ( 0.7 + 0.6 * dot( diffuseColor.rgb, vec3( 0.333 ) ) );`,
    );
    paintPatch(shader, { edge: 0.5, dab: 0.16, dabScale: 2.2 });
  };
  mat.defines = { OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => 'sb-bark';
  return mat;
}

function depthMaterial(uniforms, leaf) {
  const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => patchTree(shader, uniforms, leaf, false);
  mat.customProgramCacheKey = () => (leaf ? 'sb-leaf-depth' : 'sb-bark-depth');
  return mat;
}

function prototype(def) {
  const M = TREE_METRICS[def.name];
  const g = [grow(def, 0), grow(def, 1), grow(def, 2)];
  const rows = M.kind === 'bush' ? 3.2 : M.kind === 'conifer' ? 1.1 : M.height > 16 ? 0.8 : 1.3; // rows of leaves a metre
  const uniforms = {
    uTime: shared.uTime,
    uWind: shared.uWind,
    uTreeH: { value: M.height },
    uFlutter: { value: 0.25 }, // (a mass of leaves, not cards: it only breathes)
    uBarkFlex: { value: M.kind === 'bush' ? 0.8 : M.height < 10 ? 0.35 : 0 },
    uRider: shared.uRider,
    uWake: shared.uWake,
    uRiderDir: shared.uRiderDir,
    uFade: { value: new THREE.Vector2(1e5, 1e5 + 1) },
    uFadeIn: { value: new THREE.Vector2(-2, -1) },
    uShadowCap: { value: new THREE.Vector2(1e5, 1e5 + 1) },
    uEye: shared.uEye,
  };
  const uniforms0 = { ...uniforms, uFade: { value: new THREE.Vector2(1e5, 1e5 + 1) }, uFadeIn: { value: new THREE.Vector2(-2, -1) } };
  return {
    name: def.name,
    kind: M.kind,
    height: M.height,
    crownRadius: M.crownRadius, // (the default game's: placement, crowding and culling read it)
    drawRadius: g[0].radius, // how wide it is drawn (the impostor's tile)
    lowReach: Float32Array.from(M.lowReach),
    trunkRadius: M.trunkRadius,
    uniforms,
    uniforms0,
    bark: [g[0].bark, g[1].bark],
    leaves: [g[0].leaves, g[1].leaves],
    shadowBark: g[2].bark,
    shadowLeaves: g[2].leaves,
    barkMat: barkMaterial(uniforms),
    leafMat: leafMaterial(uniforms, rows),
    barkMat0: barkMaterial(uniforms0),
    leafMat0: leafMaterial(uniforms0, rows),
    barkDepth: depthMaterial(uniforms, false),
    leafDepth: depthMaterial(uniforms, true),
    leafTint: new THREE.Color(def.leaf[0], def.leaf[1], def.leaf[2]),
    painted: true, // (forest.js bakes its impostor from the vertex colours)
  };
}

/** Every prototype, in the forest's order. `onProgress(fraction)` is awaited after each, as world/trees.js does. */
export async function buildStorybookTrees(onProgress) {
  const out = [];
  for (const def of DEFS) {
    out.push(prototype(def));
    if (onProgress) await onProgress(out.length / DEFS.length);
  }
  return out;
}
