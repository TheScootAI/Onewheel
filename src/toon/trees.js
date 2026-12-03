// The Pixar style's trees and bushes (docs/features/style-pixar.md): every prototype the forest plants,
// rebuilt as a fat tapered trunk with a root flare and a crown of smooth rounded shapes. Blob clusters for
// the oaks and ashes, gold ones on pale trunks for the aspens, stacked scalloped skirts for the pines,
// low mounds for the bushes.
//
// What the forest places, clears and collides by (height, crownRadius, lowReach, trunkRadius) is the grown
// prototype's own, untouched: `toonTrees(protos)` takes world/trees.js's prototypes and swaps only what is
// drawn (geometry and materials). So every tree stands where it stood and its trunk is the same collider.

import * as THREE from 'three';
import { patchTree, patchLeafLighting } from '../world/trees.js';
import { ART } from '../timeofday.js';
import { makeRng } from '../util.js';
import { blob, lathe, tube, join, paint, rgb, mixRgb, mulRgb } from './kit.js';

// [light (faces the sky), mid, shade (underneath)] per crown, and the bark's [light, dark]
const LEAF = {
  pine: [rgb('#6cc23a'), rgb('#27873f'), rgb('#0f5252')],
  pineB: [rgb('#84cc40'), rgb('#349544'), rgb('#145c50')],
  oak: [rgb('#a9dc3a'), rgb('#4aa02c'), rgb('#196a4c')],
  ash: [rgb('#d2ee58'), rgb('#74c238'), rgb('#268a58')],
  aspen: [rgb('#fff06a'), rgb('#f8c22a'), rgb('#d07a1a')],
  bushA: [rgb('#aee34a'), rgb('#4fae36'), rgb('#1a7458')],
  bushB: [rgb('#d6ee62'), rgb('#86c63a'), rgb('#2f8a50')],
  bushC: [rgb('#8fdc6a'), rgb('#2fa060'), rgb('#126466')],
};
const BARK = {
  conifer: [rgb('#c8683a'), rgb('#7a3320')],
  broadleaf: [rgb('#a97245'), rgb('#5e3a26')],
  aspen: [rgb('#cfc6ac'), rgb('#8f866f')],
  bush: [rgb('#7a5a3a'), rgb('#4a3424')],
};
const BERRY = { bushB: rgb('#ff5a8a'), bushC: rgb('#fff3a0') };

// what each prototype is drawn as
const LOOK = {
  pineA: { crown: 'tiers', leaf: 'pine', from: 0.4, tiers: 6, wide: 0.4 },
  pineB: { crown: 'tiers', leaf: 'pineB', from: 0.36, tiers: 5, wide: 0.42 },
  pineC: { crown: 'tiers', leaf: 'pine', from: 0.3, tiers: 5, wide: 0.5 },
  pineD: { crown: 'tiers', leaf: 'pineB', from: 0.24, tiers: 4, wide: 0.55 },
  oakA: { crown: 'blobs', leaf: 'oak', blobs: 9, at: 0.68, wide: 0.6, squash: 0.8 },
  oakB: { crown: 'blobs', leaf: 'oak', blobs: 8, at: 0.68, wide: 0.6, squash: 0.82 },
  ashA: { crown: 'blobs', leaf: 'ash', blobs: 8, at: 0.7, wide: 0.52, squash: 0.95 },
  ashB: { crown: 'blobs', leaf: 'ash', blobs: 7, at: 0.7, wide: 0.55, squash: 0.95 },
  aspenA: { crown: 'blobs', leaf: 'aspen', blobs: 7, at: 0.72, wide: 0.42, squash: 1.25 },
  aspenB: { crown: 'blobs', leaf: 'aspen', blobs: 6, at: 0.72, wide: 0.45, squash: 1.25 },
  aspenC: { crown: 'blobs', leaf: 'aspen', blobs: 5, at: 0.68, wide: 0.5, squash: 1.2 },
  bushA: { crown: 'mound', leaf: 'bushA', blobs: 4 },
  bushB: { crown: 'mound', leaf: 'bushB', blobs: 5 },
  bushC: { crown: 'mound', leaf: 'bushC', blobs: 4 },
  brush: { crown: 'mound', leaf: 'bushA', blobs: 3 },
};

/** A trunk: fat, tapered, flaring into root toes at the ground, with painted grooves (aspens: dark notches). */
function trunk(p, top, r0, seg, rings, rng) {
  const [light, dark] = BARK[p.kind];
  const toes = 5;
  const ph = rng() * 6.283;
  const lean = (rng() - 0.5) * 0.04 * top;
  const prof = [];
  for (let k = 0; k <= rings; k++) {
    const f = k / rings;
    const y = -0.3 + (top + 0.3) * f ** 1.6; // (rings crowd the flare; it starts under the soil)
    const yy = Math.max(0, y);
    // (the flare stays inside the room the forest leaves a trunk beside the tread: at most 2.4 trunk radii with a toe, forest.js clears 0.55 m + 1.6)
    prof.push([r0 * (0.5 + 0.6 * (1 - yy / top)) * (1 + 0.7 * Math.exp(-yy / (0.02 * p.height + 0.15))), y]);
  }
  prof.push([0, top + r0 * 0.3]);
  const g = lathe(prof, seg, {
    wave: (th, k) => 1 + 0.15 * Math.exp(-Math.max(0, prof[k][1]) / (0.02 * p.height + 0.15)) * Math.cos(th * toes + ph),
    bend: (y) => [Math.sin((Math.max(0, y) / top) * Math.PI) * lean, 0],
  });
  return paint(g, (x, y, z) => {
    const th = Math.atan2(z, x);
    if (p.kind === 'aspen') {
      // pale, with dark eyes and a grey foot
      const notch = Math.sin(y * 2.9 + th * 1.3 + ph) > 0.82 && Math.cos(th * 2 + y) > 0.2 ? 0.28 : 1;
      return mulRgb(mixRgb(dark, light, Math.min(1, y / 1.2 + 0.25)), notch);
    }
    const groove = 0.5 + 0.5 * Math.cos(th * 7 + ph + y * 0.25);
    return mulRgb(mixRgb(dark, light, groove * 0.75 + 0.25), 0.72 + 0.28 * Math.min(1, y / 1.5));
  });
}

/** A limb from the trunk out into the crown. */
function limb(p, a, b, r, seg) {
  const [light, dark] = BARK[p.kind];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.12 * Math.hypot(b[0] - a[0], b[2] - a[2]), (a[2] + b[2]) / 2];
  const g = tube([[...a, r], [...mid, r * 0.75], [...b, r * 0.5]], seg, { cap: 0.4 });
  return paint(g, (x, y, z, nx, ny) => mixRgb(dark, light, 0.5 + 0.4 * ny));
}

/** A crown's colour on a vertex: the painted light by its normal, deeper toward the crown's own underside. */
function leafPaint(g, pal, yLow, yHigh) {
  const [light, mid, shade] = pal;
  return paint(g, (x, y, z, nx, ny) => {
    const up = ny > 0 ? mixRgb(mid, light, Math.min(1, ny * 1.15)) : mixRgb(mid, shade, Math.min(1, -ny * 1.5));
    const h = Math.min(1, Math.max(0, (y - yLow) / (yHigh - yLow || 1)));
    return mulRgb(up, (0.74 + 0.3 * h) * 0.78);
  });
}

/** One level of detail of a prototype: { bark, leaves } geometries. `d`: 0 full, 1 mid, 2 what the sun sees. */
function build(p, d) {
  const L = LOOK[p.name];
  const rng = makeRng(p.name.length * 7919 + p.name.charCodeAt(p.name.length - 1) * 31 + 5);
  const h = p.height;
  const R = p.crownRadius;
  const pal = LEAF[L.leaf];
  const seg = [12, 7, 5][d];
  const detail = [2, 1, 0][d];
  const bark = [];
  const leaves = [];

  if (L.crown === 'tiers') {
    const r0 = p.trunkRadius * 1.12;
    bark.push(trunk(p, h * 0.93, r0, seg, [9, 5, 3][d], rng));
    const y0 = h * L.from;
    const n = d === 2 ? Math.ceil(L.tiers / 2) : L.tiers;
    const Rm = Math.min(R * L.wide, h * 0.21);
    const step = (h * 1.02 - y0) / (n + 0.6);
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1 || 1);
      const rad = Rm * (1 - 0.74 * f) * (0.92 + rng() * 0.16);
      const H = step * (1.75 + 0.5 * f);
      const base = y0 + step * i;
      const top = Math.min(h * 1.03, base + H);
      const lobes = 4 + Math.floor(rng() * 3);
      const ph = rng() * 6.283;
      const droop = 0.16 * H;
      // a skirt: a rounded shoulder falling to a scalloped hem, tucked in underneath
      const prof = [
        [0, top],
        [rad * 0.3, top - (top - base) * 0.3],
        [rad * 0.68, top - (top - base) * 0.68],
        [rad * 0.96, base + 0.06 * H],
        [rad, base - droop * 0.5],
        [rad * 0.8, base - droop],
        [rad * 0.36, base - droop * 0.3],
        [0, base + 0.05 * H],
      ];
      const tier = lathe(d === 0 ? prof : [prof[0], prof[2], prof[4], prof[5], prof[7]], [lobes * 4, lobes * 2, 6][d], {
        wave: (th, k) => 1 + (k >= 2 ? 0.13 : 0.04) * Math.cos(th * lobes + ph) + 0.05 * Math.sin(th * 2 + ph * 1.7),
      });
      leaves.push(leafPaint(tier, pal, base - droop, top));
    }
    // a few bare stubs low on the trunk: what a charred pine keeps, and a perch for the eye
    if (d === 0) for (let i = 0; i < 3; i++) {
      const a = rng() * 6.283;
      const y = h * (0.16 + 0.07 * i);
      bark.push(limb(p, [0, y, 0], [Math.cos(a) * r0 * 3.2, y + r0 * 1.2, Math.sin(a) * r0 * 3.2], r0 * 0.22, 5));
    }
  } else if (L.crown === 'blobs') {
    const r0 = p.trunkRadius * (p.kind === 'aspen' ? 1.05 : 1.15);
    const yc = h * L.at;
    const Rc = Math.min(R * L.wide, h * 0.34);
    const Ry = Rc * L.squash;
    bark.push(trunk(p, yc - Ry * 0.1, r0, seg, [9, 5, 3][d], rng));
    const n = d === 2 ? Math.min(4, L.blobs) : L.blobs;
    // one big heart, the rest clustered round and over it
    const put = (x, y, z, r, k) => {
      const g = blob({ r: [r, r * (0.82 + 0.1 * L.squash), r], at: [x, y, z], detail, lump: 0.14, seed: k * 13 + p.name.length, flatBase: 0.25, yaw: k });
      leaves.push(leafPaint(g, pal, yc - Ry, yc + Ry));
    };
    put(0, yc + Ry * 0.12, 0, Rc * 0.66, 0);
    for (let k = 1; k < n; k++) {
      const a = (k / (n - 1)) * 6.283 + rng() * 0.7;
      const up = k % 3 === 0 ? 0.55 : (rng() - 0.6) * 0.5;
      const out = Rc * (0.52 + rng() * 0.14) * (k % 3 === 0 ? 0.45 : 1);
      const r = Rc * (0.4 + rng() * 0.14);
      const x = Math.cos(a) * out;
      const z = Math.sin(a) * out;
      const y = yc + up * Ry;
      put(x, y, z, r, k);
      if (d < 2 && k % 2 === 1 && k < 6) bark.push(limb(p, [0, yc - Ry * (0.9 + 0.25 * rng()), 0], [x * 0.8, y - r * 0.5, z * 0.8], r0 * 0.4, d === 0 ? 6 : 4));
    }
  } else {
    // a bush: a mound of blobs sitting on the ground (soft: no trunk to hit)
    const w = Math.min(R * 0.6, h * 0.62);
    const n = d === 2 ? 2 : L.blobs;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + rng();
      const out = k === 0 ? 0 : w * (0.5 + rng() * 0.2);
      const r = k === 0 ? w * 0.78 : w * (0.45 + rng() * 0.2);
      const ry = k === 0 ? h * 0.56 : Math.min(h * 0.44, r * 1.05);
      const g = blob({ r: [r, ry, r], at: [Math.cos(a) * out, ry * 0.72, Math.sin(a) * out], detail, lump: 0.16, seed: k * 17 + p.name.charCodeAt(4), flatBase: 0.35, yaw: k * 2 });
      leaves.push(leafPaint(g, pal, 0, h));
    }
    const berry = BERRY[p.name];
    if (berry && d === 0) for (let k = 0; k < 9; k++) {
      const a = rng() * 6.283;
      const e = 0.35 + rng() * 0.9;
      const rr = w * 0.95;
      const g = blob({ r: 0.07 + 0.03 * rng(), at: [Math.cos(a) * Math.cos(e) * rr * 0.9, h * 0.42 + Math.sin(e) * h * 0.42, Math.sin(a) * Math.cos(e) * rr * 0.9], detail: 0 });
      leaves.push(paint(g, () => mulRgb(berry, 1.25)));
    }
    // a stub of stem, so the bark mesh is never empty
    bark.push(paint(tube([[0, -0.1, 0, 0.05], [0, h * 0.3, 0, 0.03]], 4, { cap: 0 }), () => BARK.bush[1]));
  }
  return { bark: join(bark), leaves: join(leaves) };
}

const NEAR = ART ? ` if ( owH > smoothstep( ${ART.foliage.near[0].toFixed(1)}, ${ART.foliage.near[1].toFixed(1)}, distance( vWPos, cameraPosition ) ) * 1.02 ) discard;` : '';

function leafMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    patchTree(shader, uniforms, true, true);
    patchLeafLighting(shader);
    // dithered into the next level of detail, and away from a camera that is inside the crown
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `{ float owH = owHash( gl_FragCoord.xy ); if ( owH > vOwFade * 1.02 || owH < vOwFadeIn ) discard;${NEAR} }`);
  };
  mat.defines = { OW_FOLIAGE_SHADOW: '' };
  mat.customProgramCacheKey = () => 'ow-toon-leaf';
  return mat;
}

function barkMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.burnFrom = { value: 1e9 }; // (a burnt forest: forest.js sets the first charred instance)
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
  // charred: charcoal, a ghost of the painted grooves left in it
  if ( vOwBurnt > 0.5 ) diffuseColor.rgb = vec3( 0.04, 0.036, 0.04 ) * ( 0.7 + 1.2 * dot( diffuseColor.rgb, vec3( 0.333 ) ) );`,
    );
  };
  mat.customProgramCacheKey = () => 'ow-toon-bark';
  return mat;
}

function depthMaterial(uniforms, leaf) {
  const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => patchTree(shader, uniforms, leaf, false);
  mat.customProgramCacheKey = () => (leaf ? 'ow-toon-leaf-depth' : 'ow-toon-bark-depth');
  return mat;
}

/**
 * The forest's prototypes redrawn. `protos` are world/trees.js's (grown, measured); each keeps its name,
 * kind, height, crownRadius, lowReach, trunkRadius and uniforms and gets new geometry and materials.
 */
export function toonTrees(protos) {
  return protos.map((p) => {
    for (const g of [...p.bark, ...p.leaves, p.shadowLeaves]) g.dispose();
    const lods = [0, 1, 2].map((d) => build(p, d));
    for (const l of lods) l.bark.boundingSphere = l.leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, p.height / 2, 0), Math.max(p.height * 0.6, p.crownRadius));
    p.uniforms.uFlutter.value = p.uniforms0.uFlutter.value = 0.22; // (a crown breathes a little; it is a solid shape, not loose cards)
    return {
      ...p,
      toon: true,
      bark: [lods[0].bark, lods[1].bark],
      leaves: [lods[0].leaves, lods[1].leaves],
      shadowBark: lods[2].bark,
      shadowLeaves: lods[2].leaves,
      barkMat: barkMaterial(p.uniforms),
      leafMat: leafMaterial(p.uniforms),
      barkMat0: barkMaterial(p.uniforms0),
      leafMat0: leafMaterial(p.uniforms0),
      barkDepth: depthMaterial(p.uniforms, false),
      leafDepth: depthMaterial(p.uniforms, true),
      leafTint: new THREE.Color(1, 1, 1),
    };
  });
}
