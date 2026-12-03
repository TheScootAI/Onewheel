// The storybook's ground cover (docs/features/style-storybook.md): grass as tufts of pointed strokes,
// flowers as dabs on stems, ferns as arching fronds, stones as faceted lumps with a mossy cap, logs,
// stumps and windfall as simple painted forms. Built in code at boot: nothing is downloaded.
//
// world/groundcover.js places and culls them exactly as it does the scans. Each mesh is fitted into
// the box of the scan it stands in for (metrics.js PROP_SIZES: same extents, origin at the bottom
// centre, a log's length along +x), because the placement fits props to the trail by those numbers:
// a rock on the tread is stretched until its top is the height the wheel feels.

import * as THREE from 'three';
import { shared } from '../world/env.js';
import { patchLeafLighting, PUSH_GLSL } from '../world/trees.js';
import { SHRINK_PARS, WIND_PARS } from '../world/groundcover.js';
import { makeRng } from '../util.js';
import { PROP_SIZES } from './metrics.js';
import { INK, blob, tube, tint, merge, place, paintPatch, mulc, mixc, vnoise } from './paint.js';

/** Scale and move a geometry so its bounding box is exactly `size` (x, y, z), standing on y = 0, centred. */
export function fit(geo, size) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const sx = size[0] / Math.max(1e-6, b.max.x - b.min.x);
  const sy = size[1] / Math.max(1e-6, b.max.y - b.min.y);
  const sz = size[2] / Math.max(1e-6, b.max.z - b.min.z);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(sx, sy, sz);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** A strip of triangles from rows of [left, right] points, with a colour per row and uv.y = how far up it is. */
function strip(rows, cols, up = null) {
  const pos = [];
  const col = [];
  const uv = [];
  const nor = [];
  const idx = [];
  rows.forEach((r, i) => {
    const t = i / (rows.length - 1);
    for (const p of r) {
      pos.push(p[0], p[1], p[2]);
      col.push(cols[i][0], cols[i][1], cols[i][2]);
      uv.push(0.5, t);
      const n = up ? up(p, t) : [0, 1, 0];
      nor.push(n[0], n[1], n[2]);
    }
    if (i) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const mergeUv = (list) => {
  // (plants keep their uv: the wind reads uv.y)
  for (const g of list) if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const pos = [], nor = [], col = [], uv = [], idx = [];
  let base = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    col.push(...g.attributes.color.array);
    uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + base);
    base += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
};

/** One pointed stroke of grass: wide at the foot, bending over to a point. */
function blade(bx, bz, ang, h, w, lean, shade = 1, bent = false) {
  const dx = Math.cos(ang), dz = Math.sin(ang); // the way it leans
  const sx = -dz * w * 0.5, sz = dx * w * 0.5; // across it
  const at = (t, k) => [bx + dx * lean * t * t + sx * k * (1 - t * 0.75), h * t * (1 - 0.12 * t), bz + dz * lean * t * t + sz * k * (1 - t * 0.75)];
  const tip = [bx + dx * lean, h * 0.9, bz + dz * lean];
  const c0 = mulc([0.3, 0.52, 0.46], shade), c1 = mulc([0.55, 0.82, 0.55], shade), c2 = mulc([0.8, 1.02, 0.6], shade); // (the placement's tint is a yellow green: these lean it back to green)
  // (its normal leans a little the way it does, mostly up: it takes the light as the ground does)
  const up = () => [dx * 0.25, 0.94, dz * 0.25];
  if (!bent) return strip([[at(0, -1), at(0, 1)], [tip, tip]], [c0, c2], up); // (a straight stroke: one triangle and a sliver)
  return strip([[at(0, -1), at(0, 1)], [at(0.55, -1), at(0.55, 1)], [tip, tip]], [c0, c1, c2], up);
}

/** A tuft: `n` strokes fanning from a patch 1 m wide and 1 m tall (the grass card's box; the placement scales it). */
export function tuftGeometry(n = 8, seed = 1, spread = 0.45, width = 0.07) {
  const rng = makeRng(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 1.2;
    const d = spread * (0.25 + 0.75 * rng());
    parts.push(blade(Math.cos(a) * d * 0.7, Math.sin(a) * d * 0.7, a + (rng() - 0.5), 0.3 + 0.55 * rng(), width * (0.7 + 0.6 * rng()), 0.05 + 0.2 * rng(), 0.8 + 0.4 * rng(), i % 4 === 0));
  }
  return mergeUv(parts);
}

/** Wildflowers: three stems in a 1 m box, each a dab of petals round a centre, a couple of leaves at the foot. */
export function flowerGeometry(seed = 3) {
  const rng = makeRng(seed);
  const parts = [];
  const green = [0.2, 0.5, 0.16];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + rng();
    const bx = Math.cos(a) * 0.2, bz = Math.sin(a) * 0.2;
    const h = 0.55 + 0.4 * rng();
    const lx = (rng() - 0.5) * 0.25, lz = (rng() - 0.5) * 0.25;
    // stem
    parts.push(strip([[[bx - 0.02, 0, bz], [bx + 0.02, 0, bz]], [[bx + lx - 0.012, h, bz + lz], [bx + lx + 0.012, h, bz + lz]]], [mulc(green, 0.7), green]));
    parts.push(strip([[[bx, 0, bz - 0.02], [bx, 0, bz + 0.02]], [[bx + lx, h, bz + lz - 0.012], [bx + lx, h, bz + lz + 0.012]]], [mulc(green, 0.7), green]));
    // the head: a dab seen from any side (a squat bud of five petals round a warm heart)
    const r = 0.1 + 0.05 * rng();
    const pos = [bx + lx, h + r * 0.75, bz + lz];
    const col = [1.25, 0.95, 0.35];
    const uv = [0.5, 1];
    const idx = [];
    const P = 5;
    for (let k = 0; k < P; k++) {
      const pa = (k / P) * 6.283 + i;
      const px = Math.cos(pa) * r, pz = Math.sin(pa) * r;
      pos.push(bx + lx + px, h + r * 0.35 * (k % 2 ? 1 : 0.4), bz + lz + pz);
      col.push(1.3, 1.3, 1.3);
      uv.push(0.5, 1);
      idx.push(0, 1 + ((k + 1) % P), 1 + k);
    }
    pos.push(bx + lx, h - r * 0.5, bz + lz);
    col.push(0.9, 0.9, 0.9);
    uv.push(0.5, 1);
    for (let k = 0; k < P; k++) idx.push(P + 1, 1 + k, 1 + ((k + 1) % P));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    parts.push(g);
  }
  for (let i = 0; i < 3; i++) parts.push(blade(0, 0, i * 2.1 + rng(), 0.3, 0.12, 0.2, 0.5));
  return mergeUv(parts);
}

/** A fern: fronds arching out of a crown, each a tapering leaf with a darker foot. Fitted to a scan's box. */
function fernGeometry(size, seed) {
  const rng = makeRng(seed);
  const parts = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.5;
    const dx = Math.cos(a), dz = Math.sin(a);
    const len = 0.75 + 0.25 * rng();
    const rows = [];
    const cols = [];
    const S = 4;
    for (let k = 0; k <= S; k++) {
      const t = k / S;
      const out = len * t;
      const y = Math.sin(t * 2.3) * 0.85 * (0.8 + 0.2 * rng());
      const w = 0.2 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) * len;
      rows.push([[dx * out - dz * w, y, dz * out + dx * w], [dx * out + dz * w, y, dz * out - dx * w]]);
      cols.push(mulc(mixc(mulc(INK.fern, 0.9), mulc(INK.grass, 1.5), t), (0.9 + 0.2 * rng()) * 1.5)); // (the placement's tint is the scan's: nearly grey)
    }
    parts.push(strip(rows, cols, (p, t) => [dx * 0.3, 0.9, dz * 0.3]));
  }
  const g = mergeUv(parts);
  // uv.y is height in the wind's eyes: the tips move, the crown stays
  const p = g.attributes.position;
  fit(g, size);
  for (let i = 0; i < p.count; i++) g.attributes.uv.setY(i, Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / (Math.max(size[0], size[2]) * 0.5)));
  const nor = g.attributes.normal;
  for (let i = 0; i < p.count; i++) nor.setXYZ(i, p.getX(i) * 0.6, 0.9, p.getZ(i) * 0.6);
  g.normalizeNormals();
  return g;
}

function clumpGeometry(size, seed) {
  const g = tuftGeometry(8, seed, 0.5, 0.16);
  const uv = g.attributes.uv.array.slice();
  const nor = g.attributes.normal.array.slice();
  fit(g, size);
  g.attributes.uv.array.set(uv);
  g.attributes.normal.array.set(nor); // (the strokes' own up-leaning normals, not the faces')
  return g;
}

/** A stone: a faceted lump, cool grey in its hollows, warm on top, a cap of moss on some. */
function rockGeometry(size, seed, detail) {
  const rng = makeRng(seed);
  const g = blob(1, 0.8 + 0.3 * rng(), 0.9 + 0.3 * rng(), detail, seed, { lobes: 6, lump: 0.34, rough: 0.12, flatBottom: -0.55 });
  fit(g, size);
  const mossy = rng() < 0.35 ? 0.8 + 0.15 * rng() : 2;
  const top = size[1];
  const a = mixc(INK.stone, INK.stoneWarm, rng() * 0.6);
  return tint(g, (x, y, z, nx, ny) => {
    const h = y / top;
    const n = vnoise(x * 2.1 + seed, y * 2.1, z * 2.1);
    if (ny > mossy - n * 0.2 && h > 0.75) return mulc(mixc(INK.moss, INK.grass, n), 0.8 + 0.3 * n);
    return mulc(mixc(INK.stoneDark, a, Math.min(1, 0.25 + h * 0.6 + ny * 0.35)), 0.85 + 0.3 * n);
  });
}

/** A stump: flared roots, a ring of bark, a pale sawn top with a darker heart. */
function stumpGeometry(size, seed) {
  const rng = makeRng(seed);
  const sides = 9;
  const lump = Array.from({ length: sides }, () => 0.82 + 0.36 * rng());
  const ring = (y, r, c, k = 1) => ({ y, r, c, k });
  const rings = [ring(0, 1.0, mulc(INK.barkDark, 0.9), 1), ring(0.3, 0.7, INK.barkOak, 0.5), ring(1, 0.62, mulc(INK.barkOak, 1.15), 0.25), ring(1, 0.56, INK.timberPale, 0.25), ring(1.0, 0.2, mulc(INK.timber, 0.9), 0.1)];
  const pos = [], col = [], idx = [];
  rings.forEach((R, i) => {
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * 6.283;
      const r = R.r * (1 + (lump[s] - 1) * R.k);
      pos.push(Math.cos(a) * r, R.y, Math.sin(a) * r);
      col.push(...R.c);
    }
    if (i) for (let s = 0; s < sides; s++) {
      const a = (i - 1) * sides + s, b = (i - 1) * sides + ((s + 1) % sides);
      idx.push(a, a + sides, b, b, a + sides, b + sides);
    }
  });
  const c = pos.length / 3;
  pos.push(0, 1, 0);
  col.push(...mulc(INK.timber, 0.75));
  for (let s = 0; s < sides; s++) idx.push((rings.length - 1) * sides + s, c, (rings.length - 1) * sides + ((s + 1) % sides));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return fit(g, size);
}

/** A fallen trunk lying along +x: bark with darker bands, pale sawn ends. */
function logGeometry(size, seed) {
  const rng = makeRng(seed);
  const n = 7;
  const pts = [], radii = [], cols = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([-1.5 + 3 * t, (rng() - 0.5) * 0.02, (rng() - 0.5) * 0.02]);
    radii.push(0.14 * (1 - 0.18 * t) * (0.94 + 0.12 * rng()));
    cols.push(mulc(mixc(INK.barkOak, INK.barkPine, rng() * 0.5), i % 3 === 1 ? 0.7 : 1));
  }
  const body = tube(pts, radii, 8, { color: (i) => cols[i], open: true });
  const end = (x, r, flip) => {
    const g = new THREE.CircleGeometry(r * 0.98, 8);
    g.rotateY(flip ? -Math.PI / 2 : Math.PI / 2);
    g.translate(x, 0, 0);
    return tint(g, (px, py, pz) => mixc(mulc(INK.timber, 0.8), INK.timberPale, Math.min(1, Math.hypot(py, pz) / r)));
  };
  return fit(merge([body, end(1.5, radii[n], false), end(-1.5, radii[0], true)]), size);
}

/** Windfall: a forked twig lying along z. */
function twigGeometry(size, seed) {
  const rng = makeRng(seed);
  const c = mulc(INK.barkOak, 0.85 + 0.3 * rng());
  const main = tube([[0, 0.03, -0.5], [0.03, 0.05, -0.1], [-0.02, 0.04, 0.3], [0, 0.03, 0.5]], [0.03, 0.026, 0.02, 0.008], 4, { color: c });
  const f1 = tube([[0.03, 0.05, -0.1], [0.14, 0.14, 0.1], [0.2, 0.22, 0.3]], [0.018, 0.012, 0.004], 3, { color: mulc(c, 1.15) });
  const f2 = tube([[-0.02, 0.04, 0.2], [-0.12, 0.1, 0.36]], [0.014, 0.004], 3, { color: mulc(c, 0.9) });
  return fit(merge([main, f1, f2]), size);
}

// --- materials ----------------------------------------------------------------------------------
/** A plant: tinted per instance, swaying, lying down under the board, lit as leaves are; its range per plant (groundcover.js). */
export function plantMaterial(range, { sway = 1, edge = 0.0, key = '' } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: shared.uTime, uWind: shared.uWind, uRange: range, uRider: shared.uRider, uWake: shared.uWake, uRiderDir: shared.uRiderDir });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHRINK_PARS}${WIND_PARS}${PUSH_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
  #include <begin_vertex>
  {
    vec3 o = instanceMatrix[3].xyz;
    transformed *= owShrink(o);
    transformed.xz += owGroundWind(o, uv.y * uv.y * ${sway.toFixed(2)});
    transformed += owPushLocal(transformed, uv.y * uv.y);
  }
`,
      );
    patchLeafLighting(shader);
    paintPatch(shader, { edge, dab: 0.12, dabScale: 2.4 });
  };
  mat.defines = { OW_RANKED: '', OW_FOLIAGE_SHADOW: '', OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => 'sb-plant-' + sway + '-' + edge + key;
  return mat;
}

/** A solid prop (stone, log, stump, twig): faceted paint, shrinking away at the edge of its range. */
export function solidMaterial(range) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRange = range;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHRINK_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed *= owShrink(instanceMatrix[3].xyz);`);
    paintPatch(shader, { edge: 0.3, dab: 0.16, dabScale: 3.2 });
  };
  mat.defines = { OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => 'sb-solid';
  return mat;
}

/**
 * Everything groundcover.js addProps takes, in the scans' names and boxes: { meshes, materials }.
 * A material here is { paint(range, plant) } instead of a pair of photographs.
 */
export function storybookProps() {
  const S = PROP_SIZES;
  const meshes = {};
  const add = (name, geometry, material) => (meshes[name] = { geometry, material, size: S[name] });
  ['fern_a', 'fern_b', 'fern_c', 'fern_d'].forEach((n, i) => add(n, fernGeometry(S[n], 40 + i), 'plant'));
  ['grass_a', 'grass_b', 'grass_c', 'grass_d', 'grass_e'].forEach((n, i) => add(n, clumpGeometry(S[n], 60 + i), 'plant'));
  ['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e', 'rock_f'].forEach((n, i) => add(n, rockGeometry(S[n], 80 + i, i < 3 ? 2 : 1), 'solid'));
  ['stump_a', 'stump_b'].forEach((n, i) => add(n, stumpGeometry(S[n], 100 + i), 'solid'));
  add('log_a', logGeometry(S.log_a, 110), 'solid');
  ['branch_a', 'branch_b', 'branch_c'].forEach((n, i) => add(n, twigGeometry(S[n], 120 + i), 'solid'));
  return {
    meshes,
    materials: {
      plant: { paint: (range) => plantMaterial(range, { sway: 0.5, key: 'p' }) },
      solid: { paint: (range) => solidMaterial(range) },
    },
  };
}
