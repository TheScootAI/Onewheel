// Shared tools for re-dressing a rider character (see add-scanned-asset, "Re-dressing an
// existing character"). Used by the tools/rider_<name>.mjs restyle steps that
// tools/build_riders.mjs runs on a glTF document before packing it.
//
// Conventions: every source stands facing +z, y up, in metres (in the space its skinned
// mesh's vertices are stored in), its left is +x. Joint names may carry a `mixamorig:` prefix.
import sharp from 'sharp';

/** sRGB 0..1 -> linear, as glTF colour factors and vertex colours want. */
export const srgb = (r, g, b) => [r, g, b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
export const WHITE = [1, 1, 1];

// --- small geometry helpers ---------------------------------------------------------------

export function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      n[o] += nx;
      n[o + 1] += ny;
      n[o + 2] += nz;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

/** A grid of `rows` x `cols` points from f(u, v) -> [x, y, z], u and v in 0..1. Winding: u x v points out. */
export function grid(rows, cols, f, flip = false) {
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) pos.push(...f(c / cols, r / rows));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      if (flip) idx.push(a, d, b, b, d, e);
      else idx.push(a, b, d, b, e, d);
    }
  }
  return { pos, idx };
}

export function merge(parts) {
  const pos = [];
  const idx = [];
  for (const p of parts) {
    const base = pos.length / 3;
    pos.push(...p.pos);
    for (const i of p.idx) idx.push(i + base);
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

/** A closed box with centre c, half sizes h, rounded off by `round` (0 = a box, 1 = an ellipsoid). */
export function blob(c, h, round = 0.6, n = 8) {
  const parts = [];
  // six faces of a cube, each pushed toward the sphere by `round`
  const face = (axis, sign) =>
    grid(n, n, (u, v) => {
      const a = u * 2 - 1;
      const b = v * 2 - 1;
      const p = [0, 0, 0];
      const [i, j] = [(axis + 1) % 3, (axis + 2) % 3];
      p[axis] = sign;
      p[i] = a;
      p[j] = b;
      const l = Math.hypot(...p);
      return p.map((x, k) => c[k] + h[k] * (x * (1 - round) + (x / l) * round * 1.0));
    }, sign < 0);
  for (let axis = 0; axis < 3; axis++) for (const s of [1, -1]) parts.push(face(axis, s));
  return merge(parts);
}

// --- the document --------------------------------------------------------------------------

function invert4(m) {
  // column-major 4x4 inverse (general)
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ];
}

/** Everything a restyle step needs to reach into a document. */
export function kit(doc) {
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const skin = root.listSkins()[0];
  const joints = skin.listJoints();
  const jointIndex = (name) => {
    const i = joints.findIndex((j) => j.getName().replace(/^mixamorig:?/, '') === name);
    if (i < 0) throw new Error(`no joint ${name}`);
    return i;
  };
  const ibm = skin.getInverseBindMatrices().getArray();
  /** A joint's position in the bind pose, in the space of the skinned vertices. */
  const jointPos = (name) => {
    const k = jointIndex(name) * 16;
    const m = invert4(Array.from(ibm.subarray(k, k + 16)));
    return [m[12], m[13], m[14]];
  };
  const nodeOf = (name) => {
    const n = root.listNodes().find((x) => x.getName() === name);
    if (!n) throw new Error(`no mesh node ${name}`);
    return n;
  };
  const primOf = (name, i = 0) => nodeOf(name).getMesh().listPrimitives()[i];
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const setColors = (prim, fn) => {
    const pos = prim.getAttribute('POSITION');
    const col = new Float32Array(pos.getCount() * 3);
    const p = [];
    for (let i = 0; i < pos.getCount(); i++) col.set(fn(pos.getElement(i, p), i), i * 3);
    prim.setAttribute('COLOR_0', accessor('VEC3', col));
  };
  const texture = async (name, raw, size) => doc.createTexture(name).setMimeType('image/png').setImage(await sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer());
  /** The bounding box of the vertices weighted mostly (over `w`) to one joint. */
  const jointBox = (meshNode, name, w = 0.5) => {
    const ji = jointIndex(name);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const prim of nodeOf(meshNode).getMesh().listPrimitives()) {
      const P = prim.getAttribute('POSITION');
      const J = prim.getAttribute('JOINTS_0');
      const W = prim.getAttribute('WEIGHTS_0');
      const p = [];
      const j = [];
      const wt = [];
      for (let i = 0; i < P.getCount(); i++) {
        J.getElement(i, j);
        W.getElement(i, wt);
        let s = 0;
        for (let k = 0; k < 4; k++) if (j[k] === ji) s += wt[k];
        if (s < w) continue;
        P.getElement(i, p);
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], p[k]);
          max[k] = Math.max(max[k], p[k]);
        }
      }
    }
    return { min, max, centre: min.map((v, k) => (v + max[k]) / 2) };
  };
  /**
   * Add rigid gear: a new mesh skinned 100% to one joint, in the same space as `like`
   * (an existing skinned mesh node: the new node gets its parent and transform).
   */
  const addRigid = (name, { pos, idx }, material, joint, like) => {
    const ji = jointIndex(joint);
    const n = pos.length / 3;
    const J = new Uint16Array(n * 4);
    const W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      J[i * 4] = ji;
      W[i * 4] = 1;
    }
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', pos))
      .setAttribute('NORMAL', accessor('VEC3', vertexNormals(pos, idx)))
      .setAttribute('JOINTS_0', accessor('VEC4', J))
      .setAttribute('WEIGHTS_0', accessor('VEC4', W))
      .setIndices(accessor('SCALAR', idx))
      .setMaterial(material);
    const ref = nodeOf(like);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin);
    node.setTranslation(ref.getTranslation()).setRotation(ref.getRotation()).setScale(ref.getScale());
    (ref.getParentNode() || root.listScenes()[0]).addChild(node);
    return node;
  };
  /**
   * Rigid gear on several joints in ONE mesh (one draw call): `parts` is a list of
   * { pos, idx, joint, color } (color: sRGB 0..1, becomes a vertex colour over `material`).
   */
  const addRigidParts = (name, parts, material, like) => {
    const g = merge(parts);
    const n = g.pos.length / 3;
    const J = new Uint16Array(n * 4);
    const W = new Float32Array(n * 4);
    const C = new Float32Array(n * 3);
    let v = 0;
    for (const p of parts) {
      const ji = jointIndex(p.joint);
      const c = srgb(...(p.color || [1, 1, 1]));
      for (let i = 0; i < p.pos.length / 3; i++, v++) {
        J[v * 4] = ji;
        W[v * 4] = 1;
        C.set(c, v * 3);
      }
    }
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', g.pos))
      .setAttribute('NORMAL', accessor('VEC3', vertexNormals(g.pos, g.idx)))
      .setAttribute('JOINTS_0', accessor('VEC4', J))
      .setAttribute('WEIGHTS_0', accessor('VEC4', W))
      .setAttribute('COLOR_0', accessor('VEC3', C))
      .setIndices(accessor('SCALAR', g.idx))
      .setMaterial(material);
    const ref = nodeOf(like);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin);
    node.setTranslation(ref.getTranslation()).setRotation(ref.getRotation()).setScale(ref.getScale());
    (ref.getParentNode() || root.listScenes()[0]).addChild(node);
    return node;
  };
  /**
   * Add gear that bends with the body under it (a patch on cloth, a decal): a new mesh whose
   * every vertex takes the joints and weights of the nearest vertex of `like` (a skinned mesh
   * node). `uv` (optional) is a flat array of texture coordinates.
   */
  const addLike = (name, { pos, idx, uv }, material, like) => {
    const ref = nodeOf(like);
    const src = ref.getMesh().listPrimitives()[0];
    const RP = src.getAttribute('POSITION').getArray();
    const RJ = src.getAttribute('JOINTS_0');
    const RW = src.getAttribute('WEIGHTS_0');
    const n = pos.length / 3;
    const J = new Uint16Array(n * 4);
    const W = new Float32Array(n * 4);
    const j = [];
    const w = [];
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < RP.length; k += 3) {
        const d = (RP[k] - pos[i * 3]) ** 2 + (RP[k + 1] - pos[i * 3 + 1]) ** 2 + (RP[k + 2] - pos[i * 3 + 2]) ** 2;
        if (d < bd) {
          bd = d;
          best = k / 3;
        }
      }
      J.set(RJ.getElement(best, j), i * 4);
      W.set(RW.getElement(best, w), i * 4);
    }
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', pos instanceof Float32Array ? pos : new Float32Array(pos)))
      .setAttribute('NORMAL', accessor('VEC3', vertexNormals(pos, idx)))
      .setAttribute('JOINTS_0', accessor('VEC4', J))
      .setAttribute('WEIGHTS_0', accessor('VEC4', W))
      .setIndices(accessor('SCALAR', idx instanceof Uint16Array ? idx : new Uint16Array(idx)))
      .setMaterial(material);
    if (uv) prim.setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(uv)));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin);
    node.setTranslation(ref.getTranslation()).setRotation(ref.getRotation()).setScale(ref.getScale());
    (ref.getParentNode() || root.listScenes()[0]).addChild(node);
    return node;
  };
  const material = (name, rgb, { rough = 0.6, metal = 0, emissive = null, doubleSided = true } = {}) => {
    const m = doc.createMaterial(name).setBaseColorFactor([...srgb(...rgb), 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(doubleSided);
    if (emissive) m.setEmissiveFactor(srgb(...emissive));
    return m;
  };
  return { root, buffer, skin, joints, jointIndex, jointPos, nodeOf, primOf, accessor, setColors, texture, jointBox, addRigid, addRigidParts, addLike, material };
}

/**
 * The surface of a primitive, smoothed: near(p) gives the point and normal of the surface
 * closest to p, a Gaussian-weighted average (width `sigma` metres) of the vertices around the
 * nearest one. For laying straps and patches over a body without the jaggies of single vertices.
 */
export function surfaceOf(prim, sigma = 0.012) {
  const P = prim.getAttribute('POSITION').getArray();
  const N = prim.getAttribute('NORMAL').getArray();
  return (p) => {
    let bd = Infinity;
    let best = 0;
    for (let k = 0; k < P.length; k += 3) {
      const d = (P[k] - p[0]) ** 2 + (P[k + 1] - p[1]) ** 2 + (P[k + 2] - p[2]) ** 2;
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    const c = [P[best], P[best + 1], P[best + 2]];
    const sp = [0, 0, 0];
    const sn = [0, 0, 0];
    let sw = 0;
    for (let k = 0; k < P.length; k += 3) {
      const d2 = (P[k] - c[0]) ** 2 + (P[k + 1] - c[1]) ** 2 + (P[k + 2] - c[2]) ** 2;
      if (d2 > 9 * sigma * sigma) continue;
      const w = Math.exp(-d2 / (2 * sigma * sigma));
      for (let i = 0; i < 3; i++) {
        sp[i] += w * P[k + i];
        sn[i] += w * N[k + i];
      }
      sw += w;
    }
    const l = Math.hypot(...sn) || 1;
    return { p: sp.map((v) => v / sw), n: sn.map((v) => v / l) };
  };
}

/**
 * Where a ray from `o` along unit `d` first meets a primitive's triangles: the distance, or
 * Infinity. For laying a flat patch on a coarse mesh, where averaging vertices sinks it.
 */
export function rayHit(prim, o, d) {
  const P = prim.getAttribute('POSITION').getArray();
  const idx = prim.getIndices().getArray();
  let best = Infinity;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (dist > 0 && dist < best) best = dist;
  }
  return best;
}

/** A ribbon `width` wide along `pts` (surface points) lifted `lift` along their normals `nrm`. */
export function ribbon(pts, nrm, width, lift = 0.003) {
  const pos = [];
  const idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const n = nrm[i];
    let s = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
    const l = Math.hypot(...s) || 1;
    s = s.map((v) => (v / l) * width * 0.5);
    const c = pts[i].map((v, k) => v + n[k] * lift);
    pos.push(...c.map((v, k) => v - s[k]), ...c.map((v, k) => v + s[k]));
    if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, (i - 1) * 2 + 1, i * 2, i * 2 + 1);
  }
  return { pos, idx };
}

/** Raw pixels of an SVG drawing (paths only: no fonts, so it renders the same anywhere); RGB, or RGBA with `alpha`. */
export async function svgPixels(svg, w, h, alpha = false) {
  let img = sharp(Buffer.from(svg)).resize(w, h);
  img = alpha ? img.ensureAlpha() : img.removeAlpha();
  const { data } = await img.raw().toBuffer({ resolveWithObject: true });
  return data;
}

/** Seeded random numbers, 0..1 (a small LCG: the same sequence on every build). */
export function lcg(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Smooth 2D value noise, 0..1. */
export function noise2(x, y) {
  const hash = (a, b) => {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const sx = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const sy = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * sx;
  const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
}

/**
 * Where a point sits along an arm (shoulder joint `a`, elbow `e`, wrist `h`): `s` metres from the
 * shoulder along the bones, `r` from the bone, and the closest point on the bone (`c`).
 */
export function alongArm(p, a, e, h) {
  const onSeg = (p0, p1) => {
    const d = p1.map((v, k) => v - p0[k]);
    const L = Math.hypot(...d);
    const u = d.map((v) => v / L);
    const q = p.map((v, k) => v - p0[k]);
    const t = q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
    const tc = Math.max(0, t);
    const c = p0.map((v, k) => v + u[k] * tc);
    return { t, L, c, r: Math.hypot(...p.map((v, k) => v - c[k])) };
  };
  const up = onSeg(a, e);
  const fore = onSeg(e, h);
  if (fore.t > 0) return { s: up.L + fore.t, r: fore.r, c: fore.c, fore: true };
  return { s: up.t, r: up.r, c: up.c, fore: false };
}

/**
 * How much each vertex of `prim` follows the arm bones (upper arm, forearm, hand and fingers,
 * either side), 0..1 from its skin weights. Use it, not the distance from the arm's axis, to
 * tell a sleeve from the side of the torso: near the armpit the torso's side panel is as close
 * to the axis as the sleeve's underside (Rootbeer's tee was painted skin there).
 */
export function armWeight(doc, prim) {
  const names = doc.getRoot().listSkins()[0].listJoints().map((j) => j.getName());
  const isArm = names.map((n) => /(Left|Right)(Arm|ForeArm|Hand)/.test(n));
  const J = prim.getAttribute('JOINTS_0').getArray();
  const W = prim.getAttribute('WEIGHTS_0').getArray();
  const out = new Float32Array(J.length / 4);
  for (let i = 0; i < out.length; i++) for (let k = 0; k < 4; k++) if (isArm[J[i * 4 + k]]) out[i] += W[i * 4 + k];
  return out;
}

/** A texture as neutral cloth: greyscale, mean brightness `mean` (0..255). Returns raw RGB. */
export async function neutral(tex, mean) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const v of data) sum += v;
  const k = mean / (sum / data.length);
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < data.length; i++) out.fill(Math.min(255, Math.round(data[i] * k)), i * 3, i * 3 + 3);
  return { out, size: info.width };
}

/**
 * Paint through the mesh: for every texel covered by a triangle of `prim` (rasterised in UV
 * space, size S), call texel(x, y, z, offset) with the 3D point it shows. `want(X, Y, Z)`
 * (the three corners' coordinates) skips triangles early. Shared or mirrored UVs mean a
 * texel can be visited from several places on the body: the last call wins.
 * `attr` (optional, one number per vertex, e.g. `armWeight`) is interpolated too: want gets
 * the corners' values as a fourth argument, texel the texel's as a fifth.
 */
export function paintThrough(prim, S, want, texel, slack = 0.02, attr = null) {
  const P = prim.getAttribute('POSITION').getArray();
  const uv = prim.getAttribute('TEXCOORD_0').getArray();
  const idx = prim.getIndices().getArray();
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]];
    const X = v.map((i) => P[i * 3]);
    const Y = v.map((i) => P[i * 3 + 1]);
    const Z = v.map((i) => P[i * 3 + 2]);
    const E = attr ? v.map((i) => attr[i]) : null;
    if (!want(X, Y, Z, E)) continue;
    const U = v.map((i) => uv[i * 2] * S);
    const V = v.map((i) => uv[i * 2 + 1] * S);
    const den = (V[1] - V[2]) * (U[0] - U[2]) + (U[2] - U[1]) * (V[0] - V[2]);
    if (Math.abs(den) < 1e-9) continue;
    for (let py = Math.floor(Math.min(...V)); py <= Math.ceil(Math.max(...V)); py++) {
      for (let px = Math.floor(Math.min(...U)); px <= Math.ceil(Math.max(...U)); px++) {
        const a = ((V[1] - V[2]) * (px + 0.5 - U[2]) + (U[2] - U[1]) * (py + 0.5 - V[2])) / den;
        const b = ((V[2] - V[0]) * (px + 0.5 - U[2]) + (U[0] - U[2]) * (py + 0.5 - V[2])) / den;
        const c = 1 - a - b;
        if (a < -slack || b < -slack || c < -slack || px < 0 || py < 0 || px >= S || py >= S) continue;
        texel(a * X[0] + b * X[1] + c * X[2], a * Y[0] + b * Y[1] + c * Y[2], a * Z[0] + b * Z[1] + c * Z[2], py * S + px, E && a * E[0] + b * E[1] + c * E[2]);
      }
    }
  }
}
