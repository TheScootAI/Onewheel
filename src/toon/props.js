// The Pixar style's ground cover (docs/features/art-styles2.md): soft rounded boulders with moss caps, a
// chunky log and stumps with pale cut ends, arching ferns, grass tufts of a few curved blades, mushrooms
// on the forest floor and big friendly flowers. Built in code, a few dozen to a few hundred triangles each.
//
// `toonProps()` returns what world/groundcover.js's loadProps() does, so the placement code runs unchanged:
// the same kinds and the same number of variants of each (the cell's random draws pick a variant), and the
// sizes placement and the colliders are scaled by (a rock's extents, the log's length and radius) are the
// scans' own numbers, SIZES below, from public/assets/props/props.json. Origin: bottom centre.

import * as THREE from 'three';
import { makeRng } from '../util.js';
import { blob, lathe, tube, join, paint, rgb, mixRgb, mulRgb } from './kit.js';

/** The scans' extents [x, y, z] in metres (props.json `size`): what the world is fitted to. Never change one. */
export const SIZES = {
  fern_a: [0.552, 0.287, 0.613], fern_b: [0.989, 0.428, 0.894], fern_c: [0.874, 0.349, 0.759], fern_d: [0.573, 0.213, 0.593],
  grass_a: [0.161, 0.323, 0.159], grass_b: [0.15, 0.286, 0.135], grass_c: [0.153, 0.236, 0.128], grass_d: [0.168, 0.14, 0.155], grass_e: [0.187, 0.176, 0.2],
  rock_a: [2.238, 1.473, 3.364], rock_b: [2.108, 1.095, 2.078], rock_c: [1.814, 1.201, 2.997], rock_d: [1.202, 0.525, 0.975], rock_e: [2.199, 0.765, 1.552], rock_f: [1.577, 0.736, 1.441],
  stump_a: [1.426, 0.571, 1.589], stump_b: [1.52, 0.52, 1.39],
  log_a: [3.046, 0.287, 0.276],
  branch_a: [0.322, 0.34, 1.296], branch_b: [0.147, 0.14, 1.039], branch_c: [0.123, 0.142, 0.773],
};

const STONE = [rgb('#aaa4ba'), rgb('#7d7696'), rgb('#4c4872')]; // light, mid, shade: warm grey to violet
const STONE_WARM = [rgb('#b9aa9a'), rgb('#8d7b76'), rgb('#57496a')];
const MOSS = [rgb('#8cc63a'), rgb('#4a8f2c')];
const WOOD = [rgb('#9a5f3a'), rgb('#5c3424')];
const CUT = [rgb('#d8b878'), rgb('#b58a4c')];

/** Stretch a geometry so its bounding box is exactly `size`, standing on y = 0, centred in x and z. */
function fit(g, size) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(size[0] / (b.max.x - b.min.x), size[1] / (b.max.y - b.min.y), size[2] / (b.max.z - b.min.z));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** A boulder: a smooth lumpy stone, paler where it faces the sky, with a cap of moss on some. */
function rock(name, k) {
  const size = SIZES[name];
  const rng = makeRng(101 + k * 37);
  const g = fit(blob({ r: [1, 0.8, 1], detail: 2, lump: 0.2, seed: 40 + k * 11, flatBase: 0.55 }), size);
  const pal = k % 3 === 1 ? STONE_WARM : STONE;
  const mossy = k % 2 === 0 ? 0.62 + rng() * 0.1 : 2; // how steeply up a face must look before moss grows on it
  const ph = rng() * 6.283;
  return paint(g, (x, y, z, nx, ny) => {
    const c = ny > 0 ? mixRgb(pal[1], pal[0], Math.min(1, ny * 1.2)) : mixRgb(pal[1], pal[2], Math.min(1, -ny * 1.6));
    const foot = 0.72 + 0.28 * Math.min(1, y / (size[1] * 0.35)); // darker where it meets the ground
    const m = ny + 0.12 * Math.sin(x * 3.1 / size[0] * 2 + ph) * Math.cos(z * 2.7 / size[2] * 2 + ph);
    if (m > mossy) return mixRgb(MOSS[1], MOSS[0], Math.min(1, (m - mossy) * 4));
    return mulRgb(c, foot);
  });
}

/** The fallen trunk, long axis +x: a fat round log, a pale ringed cut at each end, a knot, a patch of moss. */
function log() {
  const [L, H, W] = SIZES.log_a;
  const r = 0.5;
  const prof = [[0, -1], [r * 0.55, -1], [r * 0.9, -1.0], [r, -0.97], [r * 0.96, -0.5], [r, 0], [r * 0.95, 0.5], [r, 0.97], [r * 0.9, 1.0], [r * 0.55, 1], [0, 1]];
  const g = lathe(prof, 10, { wave: (th, k) => (k > 2 && k < 8 ? 1 + 0.05 * Math.cos(th * 3 + k) : 1) });
  g.rotateZ(Math.PI / 2); // the lathe's +y along +x
  const body = fit(g, [L, H, W]);
  const R = H / 2;
  const knot = tube([[0.4, R * 1.2, R * 0.5, R * 0.34], [0.47, R * 1.5, R * 1.5, R * 0.24]], 6, { cap: 0.5 });
  const all = join([body, knot]);
  return paint(all, (x, y, z, nx, ny) => {
    if (Math.abs(nx) > 0.75) return Math.hypot(y - H / 2, z) < 0.07 ? CUT[1] : Math.sin(Math.hypot(y - H / 2, z) * 90) > 0.3 ? CUT[0] : CUT[1];
    if (ny > 0.75 && Math.sin(x * 2.4) > 0.3) return mixRgb(MOSS[1], MOSS[0], 0.5);
    return mixRgb(WOOD[1], WOOD[0], 0.5 + 0.5 * ny);
  });
}

/** A stump: a short flaring trunk with root toes and a pale cut top. */
function stump(name, k) {
  const size = SIZES[name];
  const ph = k * 2.1;
  const prof = [[1.0, 0], [0.8, 0.12], [0.56, 0.4], [0.5, 0.82], [0.47, 1.0], [0.4, 1.02], [0, 1.02]];
  const g = fit(lathe(prof, 12, { wave: (th, kk) => 1 + (kk < 2 ? 0.28 : 0.04) * Math.cos(th * 5 + ph) }), size);
  return paint(g, (x, y, z, nx, ny) => {
    if (ny > 0.8 && y > size[1] * 0.9) return Math.sin(Math.hypot(x, z) * 34) > 0.2 ? CUT[0] : CUT[1];
    if (ny > 0.55 && Math.sin(x * 5 + ph) > 0.2) return MOSS[1];
    return mulRgb(mixRgb(WOOD[1], WOOD[0], 0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 7)), 0.75 + 0.25 * Math.min(1, y / (size[1] * 0.5)));
  });
}

/**
 * A blade: a flat tapering ribbon from `a` arching out to `b`, `n` segments, `w` wide at the root. Colour
 * runs from `c0` at the root to `c1` at the tip. `notch` > 0 saws its edges (a fern's pinnae).
 */
function blade(pos, col, idx, a, b, lift, w, n, c0, c1, notch = 0) {
  const base = pos.length / 3;
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dz) || 1e-3;
  const sx = (-dz / len) * w * 0.5; // across the blade, level
  const sz = (dx / len) * w * 0.5;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const x = a[0] + dx * f;
    const z = a[2] + dz * f;
    const y = a[1] + (b[1] - a[1]) * f + lift * Math.sin(f * Math.PI) ;
    const taper = (1 - f) ** 0.7 * (notch && i % 2 ? 1 - notch : 1) * (i === 0 ? 0.45 : 1);
    const c = mixRgb(c0, c1, f);
    if (i === n) {
      pos.push(x, y, z);
      col.push(...c);
    } else {
      pos.push(x - sx * taper, y, z - sz * taper, x + sx * taper, y, z + sz * taper);
      col.push(...c, ...c);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const p = base + i * 2;
    idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
  }
  const p = base + (n - 1) * 2;
  idx.push(p, p + 1, p + 2);
}

function bladesGeometry(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // lit like the ground they stand on (as the old cards were): a soft, even field, no black backs
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** A fern: a rosette of arching, saw-edged fronds. */
function fern(name, k) {
  const [sx, sy, sz] = SIZES[name];
  const rng = makeRng(300 + k * 19);
  const pos = [];
  const col = [];
  const idx = [];
  const n = 7 + (k % 2) * 2;
  const c0 = rgb('#1c6e38');
  const c1 = rgb('#6cc03c');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.4;
    const out = 0.42 + rng() * 0.08;
    blade(pos, col, idx, [0, 0, 0], [Math.cos(a) * out * sx, sy * (0.05 + rng() * 0.25), Math.sin(a) * out * sz], sy * (0.85 + rng() * 0.3), 0.2 * Math.max(sx, sz), 8, c0, c1, 0.45);
  }
  return bladesGeometry(pos, col, idx);
}

/** A grass clump: a tuft of curved blades. `tall`: the unit card (1 m x 1 m) the far grass is drawn as. */
function tuft(size, k, blades, card = false) {
  const [sx, sy, sz] = size;
  const rng = makeRng(500 + k * 23);
  const pos = [];
  const col = [];
  const idx = [];
  // (multipliers: the instance carries the grass colour, as it did for the cards and the scans)
  const c0 = card ? [0.25, 0.36, 0.22] : [0.17, 0.25, 0.15];
  const c1 = card ? [0.3, 0.6, 0.24] : [0.22, 0.44, 0.17];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rng() * 0.8;
    const r0 = (card ? 0.22 : 0.12) * rng();
    const lean = 0.25 + rng() * 0.25;
    const h = sy * (0.6 + rng() * 0.4);
    const a0 = [Math.cos(a) * r0 * sx, 0, Math.sin(a) * r0 * sz];
    blade(pos, col, idx, a0, [a0[0] + Math.cos(a) * lean * sx, h, a0[2] + Math.sin(a) * lean * sz], h * 0.12, (card ? 0.1 : 0.15) * Math.max(sx, sz), card ? 2 : 3, c0, c1);
  }
  return bladesGeometry(pos, col, idx);
}

/** A mushroom: a fat pale stalk under a domed cap with spots (the forest floor's windfall, in this style). */
function mushroomParts(x, z, h, capR, capCol, spots, seed) {
  const stalk = paint(lathe([[capR * 0.4, 0], [capR * 0.3, h * 0.3], [capR * 0.26, h * 0.7], [0, h * 0.72]], 7), () => rgb('#fff1d8'));
  const cap = lathe([[capR * 0.5, h * 0.62], [capR, h * 0.66], [capR * 0.92, h * 0.82], [capR * 0.55, h * 0.97], [0, h]], 9);
  const rng = makeRng(seed);
  const ph = rng() * 6.283;
  paint(cap, (px, py, pz, nx, ny) => {
    if (ny < -0.2) return rgb('#f3e2c2'); // the gills
    if (spots && Math.sin(Math.atan2(pz, px) * 3 + ph) * Math.cos(py * 40 / h + ph) > 0.55) return rgb('#fff8ea');
    return mulRgb(capCol, 0.8 + 0.3 * ny);
  });
  stalk.translate(x, 0, z);
  cap.translate(x, 0, z);
  return [stalk, cap];
}
function mushrooms(k) {
  const red = rgb('#ee3b2e');
  const tan = rgb('#d98a3c');
  const violet = rgb('#a56be0');
  const sets = [
    [[0, 0, 0.3, 0.17, red, true], [0.17, 0.1, 0.17, 0.1, red, true], [-0.12, 0.16, 0.11, 0.07, red, true]],
    [[0, 0, 0.2, 0.13, tan, false], [0.13, -0.08, 0.13, 0.09, tan, false]],
    [[0, 0, 0.24, 0.1, violet, true], [0.1, 0.12, 0.16, 0.07, violet, true], [-0.1, -0.05, 0.1, 0.05, violet, false]],
  ];
  return join(sets[k].flatMap((m, i) => mushroomParts(m[0], m[1], m[2], m[3], m[4], m[5], 700 + k * 10 + i)));
}

/**
 * The flower clump the meadows are sown with, in a 1 m box (drawn 0.35 to 0.65 m): two or three stalks,
 * each a big open flower of rounded petals round a golden heart, and a pair of leaves. `aTint` is 1 on
 * the petals: only they take the instance's colour (the cell's palette pick), so stalks stay green.
 */
export function flowerGeometry() {
  const pos = [];
  const col = [];
  const tint = [];
  const idx = [];
  const rng = makeRng(77);
  const green = rgb('#3e9a38');
  const gold = rgb('#f2a60c');
  const v = (x, y, z, c, t) => (pos.push(x, y, z), col.push(c[0], c[1], c[2]), tint.push(t), pos.length / 3 - 1);
  const stalks = [[0, 0, 0.92, 0.2], [0.3, 0.1, 0.62, 0.15], [-0.22, -0.2, 0.74, 0.17]];
  for (const [x, z, h, r] of stalks) {
    const lx = (rng() - 0.5) * 0.16;
    const lz = (rng() - 0.5) * 0.16;
    // the stalk: a thin three-sided spike
    const top = v(x + lx, h, z + lz, green, 0);
    const a = v(x - 0.025, 0, z - 0.015, mulRgb(green, 0.6), 0);
    const b = v(x + 0.025, 0, z - 0.015, mulRgb(green, 0.6), 0);
    const c = v(x, 0, z + 0.03, mulRgb(green, 0.6), 0);
    idx.push(a, b, top, b, c, top, c, a, top);
    // a leaf either side
    for (const s of [-1, 1]) {
      const l0 = v(x, h * 0.2, z, green, 0);
      const l1 = v(x + s * 0.2, h * 0.42, z + 0.06, mulRgb(green, 1.5), 0);
      const l2 = v(x + s * 0.09, h * 0.22, z - 0.07, green, 0);
      idx.push(l0, l1, l2);
    }
    // the flower: six rounded petals tilted to the sky and a little to one side, a raised golden heart
    const cx = x + lx;
    const cz = z + lz;
    const tx = (rng() - 0.5) * 0.5;
    const tz = (rng() - 0.5) * 0.5;
    const up = (px, pz) => h + px * tx + pz * tz;
    const heart = v(cx, h + 0.05, cz, gold, 0);
    const N = 12;
    const ring = [];
    const inner = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * 6.283;
      const rr = r * (i % 2 ? 0.62 : 1);
      const px = Math.cos(th) * rr;
      const pz = Math.sin(th) * rr;
      ring.push(v(cx + px, up(px, pz) + (i % 2 ? 0 : 0.03), cz + pz, [0.7, 0.7, 0.7], 1));
      inner.push(v(cx + px * 0.3, up(px * 0.3, pz * 0.3) + 0.02, cz + pz * 0.3, i % 2 ? gold : mulRgb(gold, 0.8), 0));
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(heart, inner[j], inner[i]);
      idx.push(inner[i], inner[j], ring[j], inner[i], ring[j], ring[i]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The far grass: a tuft in a 1 m box (the instance scales it, as it did the card). */
export const grassGeometry = () => tuft([1, 1, 1], 0, 7, true);

/**
 * Every prop, as loadProps() returns them: { meshes: { name: { geometry, material, size } }, materials }.
 * A material here is { toon: true }: groundcover.js gives it the style's own (no textures).
 */
export function toonProps() {
  const meshes = {};
  const add = (name, geometry, material) => (meshes[name] = { geometry, material, size: SIZES[name] });
  ['fern_a', 'fern_b', 'fern_c', 'fern_d'].forEach((n, k) => add(n, fern(n, k), 'toon_plant'));
  ['grass_a', 'grass_b', 'grass_c', 'grass_d', 'grass_e'].forEach((n, k) => add(n, tuft(SIZES[n], k + 1, 8), 'toon_plant'));
  ['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e', 'rock_f'].forEach((n, k) => add(n, rock(n, k), 'toon_solid'));
  ['stump_a', 'stump_b'].forEach((n, k) => add(n, stump(n, k), 'toon_solid'));
  add('log_a', log(), 'toon_solid');
  ['branch_a', 'branch_b', 'branch_c'].forEach((n, k) => add(n, mushrooms(k), 'toon_solid'));
  return { meshes, materials: { toon_plant: { toon: true }, toon_solid: { toon: true } } };
}
