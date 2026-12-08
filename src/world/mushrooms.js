// The mushroom trip's mushrooms and spores, as drawn (world/tripplan.js says where; groundcover.js places them per
// cell; docs/features/mushroom-trip.md). Built in code, nothing downloaded (the places rule).
//
// Three kinds, one mushroom each (a clump is several instances: tripMushrooms): 0 a red cap with pale spots, 1 a
// fat tan bolete, 2 a slender violet cap that glows a little. Each is 1 m tall at the origin (bottom centre; the
// instance scale is its height in metres) and its cap's radius is tripplan.js MUSH_CAP of that, which the tread
// clearance is worked out from. The paper look (Low-poly) has fewer sides and flat facets; the others the same
// shapes, smooth. 72 triangles each (36 in paper): the field's carpet is thousands of them.
//
// No collider: a mushroom here is never more than 40 cm (TRIP_GROW; ?tripscale previews more), decor like the
// flowers and ferns. The spores: one Points cloud near the camera inside a field, fixed to the world, drifting
// slowly; nothing screen-fixed moves (the owner, of the watercolour: "too trippy, it makes me sick").

import * as THREE from 'three';
import { lathe, paint, join, rgb, mixRgb, mulRgb } from '../toon/kit.js';
import { MUSH_CAP, MUSH_KINDS, fieldAlong, giantShape } from './tripplan.js';
import { hash2i, makeRng } from '../util.js';
import { shared } from './env.js';

// [cap colour, under-cap (gills), stalk, glow 0..1, spots] per kind and look
const LOOKS = {
  default: [
    ['#c8281c', '#efe0c4', '#f1e6d2', 0, true],
    ['#9a5a2c', '#d9c08e', '#e6d6b4', 0, false],
    ['#8a56c8', '#e8d8ff', '#e9e0f2', 1, true],
  ],
  vivid: [
    ['#ee3b2e', '#f3e2c2', '#fff1d8', 0, true],
    ['#d98a3c', '#f0d8a8', '#fbe9c8', 0, false],
    ['#a56be0', '#efe2ff', '#f6eefc', 1, true],
  ],
  paper: [
    ['#d8402c', '#f1e2c6', '#f4ead8', 0, true],
    ['#b8743c', '#e8cf9c', '#efe0c0', 0, false],
    ['#9a6ad8', '#ecdcff', '#efe6f8', 1, true],
  ],
};

/**
 * One kind's mushroom: { geometry (position, normal, color, aMush: glow and spot per vertex), tris }. `look`:
 * 'default' (Original), 'vivid' (Cartoon, Pixar), 'paper' (Low-poly: few sides, the material draws it flat).
 */
export function mushroomGeometry(kind, look = 'default') {
  const paper = look === 'paper';
  const [capHex, gillHex, stalkHex, glow, spots] = (LOOKS[look] || LOOKS.default)[kind];
  const R = MUSH_CAP[kind]; // the cap's radius at 1 m tall
  const sides = paper ? 5 : 8;
  const stalkSides = paper ? 4 : 6;
  // stalk: from the ground up into the cap; cap: a rim, a dome (kind 2: a cone), closed on top
  const st = kind === 1 ? [[R * 0.62, 0], [R * 0.7, 0.3], [R * 0.48, 0.66]] : [[R * 0.32, 0], [R * 0.26, 0.4], [R * 0.22, 0.72]];
  const capProfile = kind === 2
    ? [[R * 0.24, 0.6], [R, 0.62], [R * 0.55, 0.82], [0, 1]]
    : kind === 1
      ? [[R * 0.5, 0.6], [R, 0.66], [R * 0.85, 0.9], [0, 1]]
      : [[R * 0.24, 0.6], [R, 0.64], [R * 0.78, 0.88], [0, 1]];
  const stalk = paint(lathe(st, stalkSides), (x, y) => mulRgb(rgb(stalkHex), 0.8 + 0.25 * Math.min(1, y / 0.5)));
  const cap = lathe(paper ? [capProfile[0], capProfile[1], capProfile[3]] : capProfile, sides);
  const capCol = rgb(capHex);
  const gill = rgb(gillHex);
  paint(cap, (x, y, z, nx, ny) => (ny < -0.15 || y < 0.615 ? gill : mulRgb(mixRgb(capCol, mulRgb(capCol, 1.25), Math.max(0, ny)), 0.85 + 0.2 * ny)));
  const g = join([stalk, cap]);
  // aMush: x the glow (kind 2's cap and gills), y where the spots may be (the top of a spotted cap)
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const m = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const onCap = y >= 0.6;
    m[i * 2] = glow && onCap ? (n.getY(i) < 0 ? 1 : 0.55) : 0;
    m[i * 2 + 1] = spots && onCap && n.getY(i) > 0.1 ? 1 : 0;
  }
  g.setAttribute('aMush', new THREE.BufferAttribute(m, 2));
  return { geometry: g, tris: g.index.count / 3 };
}

/**
 * A giant (phase 2; tripplan.js giantShape, treeLook): the mushroom a forest tree of metrics `m` (treemetrics.js) is
 * drawn as, on the tree's own trunk collider: the stalk the trunk's radius (a little flare at the foot), the cap
 * GIANT_CAP of its crown, its underside GIANT_LOW up. Which kind by the tree's: a conifer a violet cone, an aspen a
 * tan parasol, a broadleaf a red toadstool with pale spots; bushes one of the three. Two levels of detail as the
 * forest draws trees: `bark` the stalk, `leaves` the cap (the mid level is also the shadow caster).
 * `look`: 'paper' (few sides, the material flat) or 'vivid' (smooth).
 */
export function giantGeometry(m, look = 'paper') {
  const G = giantShape(m);
  const paper = look === 'paper';
  const kind = m.kind === 'conifer' ? 2 : m.kind === 'aspen' ? 1 : m.kind === 'bush' ? { bushA: 0, bushB: 1 }[m.name] ?? 2 : 0;
  const [capHex, gillHex, stalkHex, glow, spotted] = (LOOKS[look] || LOOKS.paper)[kind];
  const H = G.h;
  const R = G.cap;
  const L = G.low;
  const rs = G.bush ? Math.max(0.05, R * 0.14) : m.trunkRadius * 1.08; // (the collider is m.trunkRadius times the tree's scale: the stalk is drawn on it)
  const top = kind === 1 ? L + 0.24 * H : H;
  const capProfile = kind === 2
    ? [[rs * 0.8, L], [R, L + 0.04 * H], [R * 0.62, L + 0.16 * H], [R * 0.28, L + 0.28 * H], [0, top]]
    : kind === 1
      ? [[rs * 0.8, L], [R, L + 0.03 * H], [R * 0.82, L + 0.1 * H], [R * 0.4, L + 0.19 * H], [0, top]]
      : [[rs * 0.8, L], [R * 0.96, L + 0.04 * H], [R, L + 0.09 * H], [R * 0.78, L + 0.22 * H], [R * 0.42, L + 0.33 * H], [0, top]];
  const stalkCol = rgb(stalkHex);
  const capCol = rgb(capHex);
  const gill = rgb(gillHex);
  const shine = glow ? 1.2 : 1; // (kind 2's glow, without an emissive pass: a little brighter)
  const build = (capSides, stalkSides, spots) => {
    const foot = Math.min(0.6, H * 0.05);
    const stalk = paint(lathe([[rs * 1.45, 0], [rs * 1.12, foot], [rs, L * 0.5], [rs * 0.92, L + 0.02 * H]], stalkSides), (x, y) => mulRgb(stalkCol, 0.72 + 0.3 * Math.min(1, y / L)));
    const cap = paint(lathe(paper ? capProfile.filter((_, i) => i !== 2 || capProfile.length < 6) : capProfile, capSides), (x, y, z, nx, ny) =>
      ny < -0.2 || y < L + 0.02 * H ? mulRgb(gill, shine) : mulRgb(mixRgb(capCol, mulRgb(capCol, 1.2), Math.max(0, ny)), (0.85 + 0.2 * ny) * shine),
    );
    const parts = [cap];
    if (spots && spotted) {
      // pale spots: small flat bosses on the dome, fixed to the cap
      const rng = makeRng(hash2i(Math.round(H * 10), kind, 4243));
      for (let i = 0; i < spots; i++) {
        const k = 1 + Math.floor(rng() * (capProfile.length - 2)); // between the rim and the top
        const f = rng();
        const [r0, y0] = capProfile[k];
        const [r1, y1] = capProfile[k + 1];
        const r = r0 + (r1 - r0) * f;
        const y = y0 + (y1 - y0) * f;
        const th = rng() * Math.PI * 2;
        const s = R * (0.07 + 0.05 * rng());
        const spot = paint(lathe([[s, 0], [s * 0.6, s * 0.35], [0, s * 0.45]], paper ? 5 : 7), () => [0.95, 0.92, 0.86]);
        spot.rotateZ(-Math.atan2(y1 - y0, -(r1 - r0))); // the dome's outward normal there: the spot lies on it
        spot.rotateY(-th);
        spot.translate(Math.cos(th) * r * 0.99, y, Math.sin(th) * r * 0.99);
        parts.push(spot);
      }
    }
    return { stalk: join([stalk]), cap: join(parts) };
  };
  const full = build(paper ? 9 : 18, paper ? 6 : 10, 9);
  const mid = build(paper ? 6 : 10, paper ? 4 : 6, 0);
  const tris = (b) => (b.stalk.index.count + b.cap.index.count) / 3;
  // as the forest draws a tree: `bark` the stalk, `leaves` the cap (and its spots), each at the two levels
  return { kind, h: H, cap: R, bark: [full.stalk, mid.stalk], leaves: [full.cap, mid.cap], tris: [tris(full), tris(mid)] };
}

/** The kinds, for groundcover.js: one geometry each. */
export const mushroomGeometries = (look) => Array.from({ length: MUSH_KINDS }, (_, k) => mushroomGeometry(k, look));

/**
 * The mushrooms' material: vertex colours times the instance tint, smooth (or flat for paper), shrinking at the edge
 * of each one's own range (`shrinkPars`: groundcover.js SHRINK_PARS, ranked, so they never appear in a wave), pale
 * spots on a spotted cap (a pattern in the cap's own space, fixed to it), and kind 2's soft glow.
 */
export function mushroomMaterial(range, shrinkPars, { flat = false } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: flat });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRange = range;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${shrinkPars}\nattribute vec2 aMush;\nvarying vec2 vOwMush;\nvarying vec3 vOwCap;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= owShrink(instanceMatrix[3].xyz);\n  vOwMush = aMush;\n  vOwCap = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOwMush;\nvarying vec3 vOwCap;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
  if (vOwMush.y > 0.5) {
    // spots: the nearest of a jittered lattice over the cap (its own metres at 1 m tall)
    vec3 q = vOwCap * vec3(9.0, 7.0, 9.0);
    vec3 c = floor(q);
    vec3 j = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float d = length(q - c - 0.25 - 0.5 * j);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.84), 1.0 - smoothstep(0.2, 0.28, d));
  }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vOwMush.x * 0.45;');
  };
  mat.defines = { OW_RANKED: '' };
  mat.customProgramCacheKey = () => 'ow-mushroom' + (flat ? '-flat' : '');
  return mat;
}

// --- spores ---------------------------------------------------------------------------------------------------------

const SPORES = 320;
const TILE = 36; // m: the spores repeat on a world grid this wide, so each one is fixed to a place (no swimming with the camera)
/**
 * Glowing motes drifting near the ground inside a field (where tripplan.js fieldAlong at the camera is over 0). One
 * Points draw, hidden outside; additive, small, fading with distance and as the field thins. World-anchored: a mote's
 * place is base + a whole number of TILEs, picked so it is within half a tile of the camera; at that edge it has
 * faded out, so the wrap never shows.
 */
export class Spores {
  constructor(look = 'default') {
    const rng = makeRng(hash2i(7, 11, 9001));
    const pos = new Float32Array(SPORES * 3);
    const ph = new Float32Array(SPORES);
    for (let i = 0; i < SPORES; i++) {
      pos.set([rng() * TILE, 0.2 + rng() * rng() * 3.2, rng() * TILE], i * 3);
      ph[i] = rng() * 6.283;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.strength = { value: 0 };
    this.ground = { value: 0 };
    const mat = new THREE.PointsMaterial({ color: look === 'paper' ? 0xfff0a0 : 0xe8ffb0, size: 0.07, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: shared.uTime, uStrength: this.strength, uGround: this.ground });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uStrength;\nuniform float uGround;\nattribute float aPhase;\nvarying float vOwA;`)
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
  {
    vec2 c = cameraPosition.xz;
    vec2 b = transformed.xz + ${TILE.toFixed(1)} * floor((c - transformed.xz) / ${TILE.toFixed(1)} + 0.5);
    float t = uTime * 0.25 + aPhase;
    transformed = vec3(b.x + 0.35 * sin(t * 0.7), uGround + transformed.y + 0.25 * sin(t), b.y + 0.35 * cos(t * 0.6));
    float d = distance(transformed.xz, c);
    vOwA = uStrength * (1.0 - smoothstep(${(TILE * 0.3).toFixed(1)}, ${(TILE * 0.48).toFixed(1)}, d)) * (0.55 + 0.45 * sin(t * 2.3));
  }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vOwA;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  { vec2 pc = gl_PointCoord - 0.5; float r = dot(pc, pc) * 4.0; if (r > 1.0) discard; diffuseColor.a *= vOwA * (1.0 - r); }');
    };
    mat.customProgramCacheKey = () => 'ow-spores';
    this.points = new THREE.Points(g, mat);
    this.points.name = 'spores';
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
  /** Each frame: the field's share where the camera is (0 hides the draw), and the ground under it (motes hang over it). */
  update(camera, groundAt) {
    this.strength.value = fieldAlong(camera.position.z); // (by place only, never eased in time: smooth along z already)
    this.points.visible = this.strength.value > 0.005;
    if (this.points.visible) this.ground.value = groundAt(camera.position.x, camera.position.z);
  }
}
