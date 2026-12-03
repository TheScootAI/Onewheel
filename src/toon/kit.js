// The Pixar style's modelling kit (docs/features/style-pixar.md): a few ways to make smooth, chunky, low
// triangle shapes with their colour painted on the vertices, and to weld them into one geometry (one draw).
// Nothing here knows about the world: positions are a model's own metres, +y up.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../util.js';

const _c = new THREE.Color();

/** A colour as linear [r, g, b] (vertex colours are linear). */
export function rgb(hex) {
  _c.set(hex);
  return [_c.r, _c.g, _c.b];
}
export const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulRgb = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/**
 * Paint a geometry: fn(x, y, z, nx, ny, nz, i) returns [r, g, b] for each vertex. Returns the geometry.
 */
export function paint(geo, fn) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), i);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** One flat colour. */
export const flat = (geo, c) => paint(geo, () => c);

/**
 * The painted light of the style: `shade` underneath, `mid` on the sides, `light` on what faces up, by the
 * vertex normal (so it turns with the shape, and an impostor baked without lights still reads as round).
 */
export function shadeUp(geo, light, mid, shade) {
  return paint(geo, (x, y, z, nx, ny) => (ny > 0 ? mixRgb(mid, light, Math.min(1, ny * 1.25)) : mixRgb(mid, shade, Math.min(1, -ny * 1.4))));
}

/** Smooth-shaded, indexed, without uvs. */
function welded(geo) {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const g = mergeVertices(geo, 1e-4);
  g.computeVertexNormals();
  return g;
}

/**
 * A lumpy rounded blob: an icosphere (`detail` 0: 20 triangles, 1: 80, 2: 320) of radii `r` ([x, y, z] or
 * one number) about `at`, pushed in and out by `lump` (a share of the radius) in broad waves from `seed`.
 * `flatBase` (0..1) presses the underside flat by that share: a stone sitting on the ground, a crown's skirt.
 */
export function blob({ r = 1, at = [0, 0, 0], detail = 1, lump = 0, seed = 1, flatBase = 0, yaw = 0 } = {}) {
  const g = welded(new THREE.IcosahedronGeometry(1, detail));
  const R = typeof r === 'number' ? [r, r, r] : r;
  const rng = makeRng(seed);
  const ph = [rng() * 6.283, rng() * 6.283, rng() * 6.283, rng() * 6.283];
  const p = g.attributes.position;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    if (lump) {
      const k = 1 + lump * (0.5 * Math.sin(x * 2.3 + ph[0]) * Math.cos(z * 2.1 + ph[1]) + 0.3 * Math.sin(y * 3.1 + ph[2]) + 0.2 * Math.sin((x + z) * 4.3 + ph[3]));
      x *= k;
      y *= k;
      z *= k;
    }
    if (flatBase && y < 0) y *= 1 - flatBase;
    x *= R[0];
    y *= R[1];
    z *= R[2];
    p.setXYZ(i, at[0] + x * cy + z * sy, at[1] + y, at[2] - x * sy + z * cy);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A shape turned about +y from a profile of [radius, y] pairs (bottom to top or top to bottom), `seg`
 * sides. `wave(theta, k)` (k: the profile point's index) scales the radius: scallops, root toes, flutes.
 * `bend(y)` returns [dx, dz] for a lean. Smooth normals; a profile point of radius 0 closes an end.
 */
export function lathe(profile, seg = 10, { wave = null, bend = null } = {}) {
  const pos = [];
  const idx = [];
  const n = profile.length;
  for (let k = 0; k < n; k++) {
    const [r, y] = profile[k];
    const b = bend ? bend(y) : null;
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const rr = r * (wave ? wave(th, k) : 1);
      pos.push(Math.cos(th) * rr + (b ? b[0] : 0), y, Math.sin(th) * rr + (b ? b[1] : 0));
    }
  }
  const up = profile[n - 1][1] > profile[0][1];
  for (let k = 0; k < n - 1; k++) {
    for (let j = 0; j < seg; j++) {
      const a = k * seg + j;
      const b = k * seg + ((j + 1) % seg);
      const c = a + seg;
      const d = b + seg;
      if (up) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = mergeVertices(g, 1e-5); // (a closed end's ring of coincident points becomes one)
  out.computeVertexNormals();
  return out;
}

/**
 * A round tube through `pts` ([x, y, z, radius] each), `seg` sides, both ends closed with a rounded cap.
 * Limbs, logs, rails, stalks.
 */
export function tube(pts, seg = 8, { cap = 0.6 } = {}) {
  const pos = [];
  const idx = [];
  const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const rings = [];
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const ref = new THREE.Vector3();
  // a rounded cap is two extra rings beyond each end
  const ring = (c, dir, r, ux, vx) => rings.push({ c: c.clone(), r, u: ux.clone(), v: vx.clone() });
  for (let i = 0; i < P.length; i++) {
    t.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
    ref.set(0, 1, 0);
    if (Math.abs(t.y) > 0.9) ref.set(1, 0, 0);
    u.crossVectors(ref, t).normalize();
    v.crossVectors(t, u).normalize();
    const r = pts[i][3];
    if (i === 0 && cap > 0) {
      ring(P[0].clone().addScaledVector(t, -r * cap), t, 0, u, v);
      ring(P[0].clone().addScaledVector(t, -r * cap * 0.7), t, r * 0.7, u, v);
    }
    ring(P[i], t, r, u, v);
    if (i === P.length - 1 && cap > 0) {
      ring(P[i].clone().addScaledVector(t, r * cap * 0.7), t, r * 0.7, u, v);
      ring(P[i].clone().addScaledVector(t, r * cap), t, 0, u, v);
    }
  }
  for (const g of rings) {
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const cx = Math.cos(th) * g.r;
      const sx = Math.sin(th) * g.r;
      pos.push(g.c.x + g.u.x * cx + g.v.x * sx, g.c.y + g.u.y * cx + g.v.y * sx, g.c.z + g.u.z * cx + g.v.z * sx);
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    for (let j = 0; j < seg; j++) {
      const a = k * seg + j;
      const b = k * seg + ((j + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = mergeVertices(g, 1e-5);
  out.computeVertexNormals();
  return out;
}

/**
 * A chunky bevelled box, `w` x `h` x `d` about `at`, its edges rounded by `r`: a plank, a beam, a sign's
 * board. 44 triangles: a box whose 8 corners and 12 edges are chamfered, shaded smooth.
 */
export function chunk(w, h, d, r = 0.03, at = [0, 0, 0]) {
  const pos = [];
  const idx = [];
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  r = Math.min(r, hx * 0.9, hy * 0.9, hz * 0.9);
  // three points per corner, each pulled in along one axis
  const id = (sx, sy, sz, axis) => ((sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0)) * 3 + axis;
  for (let c = 0; c < 8; c++) {
    const sx = c & 1 ? 1 : -1;
    const sy = c & 2 ? 1 : -1;
    const sz = c & 4 ? 1 : -1;
    // axis 0: on the +-x face, 1: +-y, 2: +-z
    pos.push(sx * hx, sy * (hy - r), sz * (hz - r));
    pos.push(sx * (hx - r), sy * hy, sz * (hz - r));
    pos.push(sx * (hx - r), sy * (hy - r), sz * hz);
  }
  const quad = (a, b, c, d, flip) => (flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  for (const s of [-1, 1]) {
    // faces
    quad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0), s < 0);
    quad(id(-1, s, -1, 1), id(-1, s, 1, 1), id(1, s, 1, 1), id(1, s, -1, 1), s < 0);
    quad(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2), s < 0);
    for (const t of [-1, 1]) {
      // edges: along z (between x and y faces), along x (y and z), along y (x and z)
      quad(id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, 1, 1), id(s, t, -1, 1), s * t < 0);
      quad(id(-1, s, t, 1), id(1, s, t, 1), id(1, s, t, 2), id(-1, s, t, 2), s * t < 0);
      quad(id(s, -1, t, 2), id(s, 1, t, 2), id(s, 1, t, 0), id(s, -1, t, 0), s * t < 0);
      for (const q of [-1, 1]) {
        // corners
        const a = id(s, t, q, 0);
        const b = id(s, t, q, 1);
        const c = id(s, t, q, 2);
        if (s * t * q > 0) idx.push(a, b, c);
        else idx.push(a, c, b);
      }
    }
  }
  // (the shape is convex about its centre: turn every triangle to face out)
  for (let i = 0; i < idx.length; i += 3) {
    const [A, B, C] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
    const vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (pos[A] + pos[B] + pos[C]) + ny * (pos[A + 1] + pos[B + 1] + pos[C + 1]) + nz * (pos[A + 2] + pos[B + 2] + pos[C + 2]) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  const g = new THREE.BufferGeometry();
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] += at[0];
    pos[i + 1] += at[1];
    pos[i + 2] += at[2];
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Move / turn / scale a geometry in place and return it. `rot` is [x, y, z] Euler radians. */
export function place(geo, { at = null, rot = null, scale = null } = {}) {
  if (scale) typeof scale === 'number' ? geo.scale(scale, scale, scale) : geo.scale(scale[0], scale[1], scale[2]);
  if (rot) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    geo.applyMatrix4(m);
  }
  if (at) geo.translate(at[0], at[1], at[2]);
  return geo;
}

/**
 * Weld painted geometries into one (position, normal, color; indexed). Unpainted ones are white. With
 * `uv` every part must have uvs (a sign's face).
 */
export function join(list, { uv = false } = {}) {
  const parts = list.filter(Boolean).map((g) => {
    if (!g.index) g = mergeVertices(g, 1e-5);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) flat(g, [1, 1, 1]);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color' && !(uv && name === 'uv')) g.deleteAttribute(name);
    return g;
  });
  const out = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/** Triangles in a geometry. */
export const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * The style's plain solid material: painted vertex colours under the game's own light (the warm sun, the
 * teal shade and the rim of light come from env.js for every Lambert material). No textures.
 */
export function toonMaterial(opts = {}) {
  return new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
}

/** Give a geometry the (empty) uvs a textured material's shader reads. */
function withUv(g) {
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

/**
 * The unit shapes the built things are instanced from (bridges, cabins, the lookout, skills features,
 * docks, landmarks), in this style: a 1 m box with every edge and corner rounded off (a chunky plank, beam
 * or stone at whatever it is stretched to) and a 1 m log along +x with domed ends. The same extents as the
 * plain box and cylinder they stand in for, so nothing built from them moves.
 */
export const unitBox = (r = 0.14) => withUv(chunk(1, 1, 1, r));
export function unitLog(seg = 10) {
  const g = lathe([[0, -0.5], [0.3, -0.5], [0.46, -0.47], [0.5, -0.4], [0.5, 0.4], [0.46, 0.47], [0.3, 0.5], [0, 0.5]], seg);
  g.rotateZ(Math.PI / 2);
  g.computeVertexNormals();
  return withUv(g);
}
/** A unit cylinder / cone / taper, axis +y, with a rounded shoulder: a tower's drum, a silo, a mast. */
export function unitRound(top = 0.5, seg = 14) {
  const prof = top <= 0.001 ? [[0, -0.5], [0.44, -0.5], [0.5, -0.44], [0.06, 0.46], [0, 0.5]] : [[0, -0.5], [0.44, -0.5], [0.5, -0.45], [top, 0.45], [top * 0.88, 0.5], [0, 0.5]];
  return withUv(lathe(prof, seg));
}
