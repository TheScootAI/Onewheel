// The storybook style's kit (docs/features/art-styles2.md): how its objects are made and painted.
// Everything the style draws is a small procedural mesh with its colour in the vertices, and one of
// the materials below: no photographs, no normal maps. A material is a Lambert material (so the
// style's banded light, painted shadows and haze from env.js apply as to everything else) plus
//   - a pooled edge: pigment gathers where a surface turns away from the eye, a soft dark line round
//     every form, as a wash dries;
//   - dabs: the colour settles into two or three flat tones in blotches fixed in the world, the
//     brush's marks.
// Only used when timeofday.js OBJECTS is set (never in Node, never in the default style); building
// anything here needs a browser.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../util.js';

// --- colour (linear working space, like timeofday.js) ----------------------------------------
/** A display (sRGB) hex as a linear [r, g, b]. */
export const hex = (h) => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/** The palette: every object's colours, in one place. */
export const INK = {
  // foliage (the forest multiplies these per tree)
  pine: hex('#3f8f6a'),
  pineDark: hex('#2f7a66'),
  oak: hex('#6fae3c'),
  ash: hex('#8fc24a'),
  aspen: hex('#d9c33a'),
  bush: hex('#5fa648'),
  bushBlue: hex('#4f9a78'),
  // wood
  barkPine: hex('#a8623c'),
  barkOak: hex('#7a5a44'),
  barkAspen: hex('#e6dcc0'),
  barkDark: hex('#4a3a3a'),
  timber: hex('#b9824e'),
  timberDark: hex('#7c5536'),
  timberPale: hex('#dcb47c'),
  roof: hex('#b4553f'),
  roofDark: hex('#8c3f38'),
  // stone
  stone: hex('#9c9aa8'),
  stoneWarm: hex('#b9ad98'),
  stoneDark: hex('#6c6a80'),
  moss: hex('#8fb04a'),
  // plants
  grass: hex('#8cc152'),
  grassDry: hex('#c9c75a'),
  fern: hex('#4f9f52'),
  // misc
  cream: hex('#f4ecd8'),
  ink: hex('#3a3350'),
  white: hex('#fbf7ee'),
  red: hex('#d6503c'),
  yellow: hex('#f2c744'),
  blue: hex('#4a7fc0'),
  violet: hex('#8a6fc4'),
  pink: hex('#e58aa8'),
  orange: hex('#ee8a3a'),
};

// --- noise (CPU, for shaping) -----------------------------------------------------------------
const h3 = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise in 3D, 0..1. */
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  zf = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf),
    zf,
  );
}

// --- geometry ---------------------------------------------------------------------------------
/** Give a geometry a `color` attribute from fn(x, y, z, nx, ny, nz) -> [r, g, b]. Returns it. */
export function tint(geo, fn) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = typeof fn === 'function' ? fn(p.getX(i), p.getY(i), p.getZ(i), n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0) : fn;
    c[i * 3] = v[0];
    c[i * 3 + 1] = v[1];
    c[i * 3 + 2] = v[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

/** Keep only position, normal and colour (what the paint materials read), indexed: geometries then merge. */
export function clean(geo) {
  for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(name)) geo.deleteAttribute(name);
  if (!geo.attributes.color) tint(geo, [1, 1, 1]);
  if (!geo.index) {
    const idx = new Uint32Array(geo.attributes.position.count);
    for (let i = 0; i < idx.length; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  geo.morphAttributes = {};
  return geo;
}

/** Merge painted geometries into one (16-bit indices when they fit). */
export function merge(list) {
  const g = mergeGeometries(list.map(clean), false);
  if (g.attributes.position.count < 65536 && g.index.array.BYTES_PER_ELEMENT !== 2) g.setIndex(new THREE.BufferAttribute(Uint16Array.from(g.index.array), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** A hand's line: every vertex moved a little by a smooth noise of where it is (welded vertices stay welded). */
export function wobble(geo, amount, freq = 1.3, seed = 0) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(
      i,
      x + (vnoise(x * freq + seed, y * freq, z * freq) - 0.5) * 2 * amount,
      y + (vnoise(x * freq, y * freq + seed + 31.7, z * freq) - 0.5) * 2 * amount,
      z + (vnoise(x * freq, y * freq, z * freq + seed + 77.3) - 0.5) * 2 * amount,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A lumpy ball: an icosphere whose surface swells into a few lobes (a crown of leaves, a bush, a boulder,
 * a cloud). `detail` 0: 20 triangles, 1: 80, 2: 180, 3: 320. Radii (rx, ry, rz), centre at the origin.
 * `lobes` how many, `lump` how far they stand out (a share of the radius), `flatBottom` cuts it level below
 * that share of ry (a boulder sits, a bush stands on the ground).
 */
export function blob(rx, ry, rz, detail, seed, { lobes = 7, lump = 0.22, rough = 0.06, flatBottom = -2 } = {}) {
  const rng = makeRng(seed * 7919 + 13);
  const dirs = [];
  for (let k = 0; k < lobes; k++) {
    const u = rng() * 2 - 1;
    const a = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    dirs.push([s * Math.cos(a), u * 0.8 + 0.2, s * Math.sin(a), 0.55 + rng() * 0.35, 0.6 + rng() * 0.6]);
  }
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    let r = 1 - lump * 0.5;
    for (const d of dirs) {
      const c = x * d[0] + y * d[1] + z * d[2];
      if (c > d[3]) r += lump * d[4] * ((c - d[3]) / (1 - d[3])) ** 0.7;
    }
    r += (vnoise(x * 2.3 + seed, y * 2.3, z * 2.3) - 0.5) * 2 * rough;
    let py = y * r * ry;
    if (py < flatBottom * ry) py = flatBottom * ry;
    p.setXYZ(i, x * r * rx, py, z * r * rz);
  }
  geo.computeVertexNormals();
  return geo;
}

const _t = new THREE.Vector3();
const _n = new THREE.Vector3();
const _b = new THREE.Vector3();
/**
 * A tapered tube along `pts` ([x, y, z] each) with a radius at each point: a trunk, a limb, a log, a rail,
 * a post. `sides` round; the last ring closes to a point unless `open`; `capStart` closes the first with a
 * flat disc. `color(i, k)` -> [r, g, b] for ring i, side k (or one colour).
 */
export function tube(pts, radii, sides = 6, { color = [1, 1, 1], open = false, capStart = false, twist = 0 } = {}) {
  const n = pts.length;
  const pos = [];
  const col = [];
  const idx = [];
  _n.set(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const c = pts[Math.min(n - 1, i + 1)];
    _t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    // carry the frame along: the last normal, made square to the new tangent
    _n.addScaledVector(_t, -_n.dot(_t));
    if (_n.lengthSq() < 1e-6) _n.set(_t.y, -_t.x, 0);
    if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0);
    _n.normalize();
    _b.crossVectors(_t, _n);
    const r = typeof radii === 'number' ? radii : radii[i];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2 + twist * i;
      const cx = Math.cos(ang) * r, sx = Math.sin(ang) * r;
      pos.push(pts[i][0] + _n.x * cx + _b.x * sx, pts[i][1] + _n.y * cx + _b.y * sx, pts[i][2] + _n.z * cx + _b.z * sx);
      const cc = typeof color === 'function' ? color(i, k) : color;
      col.push(cc[0], cc[1], cc[2]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k, b = i * sides + ((k + 1) % sides), c = a + sides, d = b + sides;
      idx.push(a, b, c, b, d, c);
    }
  }
  const cap = (ring, pt, flip) => {
    const at = pos.length / 3;
    pos.push(pt[0], pt[1], pt[2]);
    const cc = typeof color === 'function' ? color(ring, 0) : color;
    col.push(cc[0], cc[1], cc[2]);
    for (let k = 0; k < sides; k++) {
      const a = ring * sides + k, b = ring * sides + ((k + 1) % sides);
      if (flip) idx.push(a, at, b);
      else idx.push(a, b, at);
    }
  };
  if (!open) cap(n - 1, pts[n - 1], false);
  if (capStart) cap(0, pts[0], true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A box that is not quite square: bevelled a touch by pinching its corners, wobbled, coloured. Centre at the origin. */
export function crate(w, h, d, color = [1, 1, 1], { pinch = 0.06, seed = 1, wob = 0.012, seg = 1 } = {}) {
  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  geo.deleteAttribute('uv');
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // corners drawn in a little: no line is quite straight
    const kx = 1 - pinch * (Math.abs(y) / (h / 2 + 1e-6)) * (Math.abs(z) / (d / 2 + 1e-6));
    const kz = 1 - pinch * (Math.abs(y) / (h / 2 + 1e-6)) * (Math.abs(x) / (w / 2 + 1e-6));
    p.setXYZ(i, x * kx, y, z * kz);
  }
  if (wob > 0) {
    const s = Math.max(w, h, d);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, x + (vnoise(x * 3 + seed, y * 3, z * 3) - 0.5) * wob * s, y + (vnoise(x * 3, y * 3 + seed, z * 3) - 0.5) * wob * s, z + (vnoise(x * 3, y * 3, z * 3 + seed) - 0.5) * wob * s);
    }
  }
  geo.computeVertexNormals();
  return tint(geo, color);
}

/** Move / turn / scale a geometry in place and return it (chaining). */
export function place(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  if (s !== 1) Array.isArray(s) ? geo.scale(s[0], s[1], s[2]) : geo.scale(s, s, s);
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  if (ry) geo.rotateY(ry);
  return geo.translate(x, y, z);
}

// --- materials --------------------------------------------------------------------------------
/**
 * The paint: add the pooled edge and the dabs to a Lambert or Standard material's shader.
 * `edge` 0..1 how dark the pooled line is; `dab` how far apart the tones are; `dabScale` blotches per metre.
 */
export function paintPatch(shader, { edge = 0.42, dab = 0.14, dabScale = 1.6 } = {}) {
  const f = (n) => n.toFixed(3);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
  { // dabs: flat tones in blotches fixed in the world
    float owD = owNoise(vWPos.xz * ${f(dabScale)} + vWPos.y * ${f(dabScale * 0.83)}) * 0.65 + owNoise(vWPos.zx * ${f(dabScale * 2.7)} - vWPos.y * ${f(dabScale * 1.9)}) * 0.35;
    diffuseColor.rgb *= 1.0 + ${f(dab)} * (smoothstep(0.36, 0.42, owD) + smoothstep(0.58, 0.64, owD) - 1.0);
  }`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `#include <emissivemap_fragment>
  { // the pooled edge: pigment gathers where the form turns away
    float owE = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.rgb *= 1.0 - ${f(edge)} * smoothstep(0.5, 0.92, owE);
  }`,
    );
}

/**
 * A painted solid: vertex colours times `color`. `flat` for faceted things (stones, timber).
 * `patch(shader)` runs before the paint (wind, instancing extras).
 */
export function paintMaterial({ color = 0xffffff, flat = false, side = THREE.FrontSide, edge = 0.42, dab = 0.14, dabScale = 1.6, key = '', patch = null, defines = null, vertexColors = true, emissive = 0x000000 } = {}) {
  const mat = new THREE.MeshLambertMaterial({ color, vertexColors, flatShading: flat, side, emissive });
  mat.onBeforeCompile = (shader) => {
    if (patch) patch(shader);
    paintPatch(shader, { edge, dab, dabScale });
  };
  mat.defines = { OW_NO_MOTTLE: '', ...defines };
  mat.customProgramCacheKey = () => `sb-paint-${edge}-${dab}-${dabScale}-${key}`;
  return mat;
}

/** A canvas texture (sRGB) painted by fn(ctx, size). */
export function canvasTexture(size, fn, { repeat = false, mips = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  fn(cv.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = mips;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Add the paint (pooled edge, dabs) to a material another module made, keeping whatever its own
 * onBeforeCompile does: for the things that are already simple coloured shapes (landmarks, skills
 * features, boats, animals, passers-by). Returns the material.
 */
export function painted(mat, opts = {}) {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (shader, renderer) => {
    if (before) before.call(mat, shader, renderer);
    paintPatch(shader, opts);
  };
  mat.defines = { ...mat.defines, OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => `${key}|sb-painted-${opts.edge ?? ''}-${opts.dab ?? ''}-${opts.dabScale ?? ''}`;
  return mat;
}

// --- the unit shapes other modules stretch into planks, posts, logs and masts, drawn by hand -----
// (the same sizes and axes as the plain three.js ones they stand in for, so every builder works as it did)
/** A unit box, centred: its corners a little out of true. */
export function unitBox(seed = 5, wob = 0.035) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const p = g.attributes.position;
  const j = (a, b, c) => (h3(a * 3.1 + seed, b * 5.3, c * 7.7) - 0.5) * wob;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + j(x, y, z), y + j(y, z, x), z + j(z, x, y));
  }
  g.computeVertexNormals();
  // darker at the foot: a wash laid top to bottom
  return tint(g, (x, y) => {
    const s = 0.86 + 0.2 * (y + 0.5);
    return [s, s, s];
  });
}

/** Wind every triangle of an indexed geometry to face away from the x axis (its end faces away from the middle). */
function outwardX(g) {
  const P = g.attributes.position.array, I = g.index.array;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (P[a] + P[b] + P[c]) / 3, my = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const end = Math.abs(P[a]) > 0.499 && Math.abs(P[b]) > 0.499 && Math.abs(P[c]) > 0.499 && P[a] * P[b] > 0 && P[a] * P[c] > 0;
    if ((end ? nx * mx : ny * my + nz * mz) < 0) {
      const t = I[i + 1];
      I[i + 1] = I[i + 2];
      I[i + 2] = t;
    }
  }
  return g;
}

/** A unit log lying along x (diameter 1, length 1): not quite round, its sawn ends pale. */
export function unitLog(sides = 7, seed = 3) {
  const rng = makeRng(seed);
  const r = Array.from({ length: sides }, () => 0.5 * (0.9 + 0.14 * rng()));
  const pos = [], col = [], idx = [];
  for (const x of [-0.5, 0.5]) {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      pos.push(x, Math.cos(a) * r[k], Math.sin(a) * r[k]);
      const s = k % 3 === 0 ? 0.78 : 1;
      col.push(s, s, s);
    }
  }
  for (let k = 0; k < sides; k++) {
    const a = k, b = (k + 1) % sides, c = a + sides, d = b + sides;
    idx.push(a, c, b, b, c, d);
  }
  for (const x of [-0.5, 0.5]) {
    const at = pos.length / 3;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      pos.push(x, Math.cos(a) * r[k] * 0.96, Math.sin(a) * r[k] * 0.96);
      col.push(1.45, 1.3, 1.05);
    }
    pos.push(x, 0, 0);
    col.push(1.1, 0.95, 0.75);
    for (let k = 0; k < sides; k++) idx.push(at + k, at + ((k + 1) % sides), at + sides);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  outwardX(g).computeVertexNormals();
  return g;
}

/** A unit upright cylinder (radius 0.5, height 1), a little out of round. `top`: the top's radius as a share of the foot's (0: a cone). */
export function unitRound(sides = 9, top = 1, seed = 9) {
  const g = new THREE.CylinderGeometry(0.5 * top, 0.5, 1, sides);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (h3(Math.round(Math.atan2(z, x) * 10) + seed, Math.round(y * 2), 1) - 0.5) * 0.07;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return tint(g, (x, y) => {
    const s = 0.84 + 0.24 * (y + 0.5);
    return [s, s, s];
  });
}
