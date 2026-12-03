// The low-poly / papercraft look's own objects (world/paper.js, timeofday.js PAPER_STYLE; docs/features/style-lowpoly.md): every tree, shrub,
// fern, grass tuft, flower, rock, stump, log and branch as a few flat-coloured facets built here in code, and the
// helpers that turn the game's other models into paper (flat facets, palette colours, no photos; `papercraft`,
// and `decimate`, a vertex-clustering simplifier for the meshes that are too fine to read as folded paper).
// Geometry only: where things stand, how big their trunks are and what the wheel hits is land.js's,
// forest.js's and groundcover.js's as ever (treemetrics.js holds the numbers they plant by).
// Everything is non-indexed with one colour per triangle and is lit with `flatShading`, so a facet is a facet.

import * as THREE from 'three';
import { makeRng, clamp } from '../util.js';
import { PAPER, hex } from './paper.js';
import { TREE_METRICS, PROP_METRICS } from './treemetrics.js';

const PAL = {};
for (const [k, v] of Object.entries(PAPER)) if (Array.isArray(v)) PAL[k] = v.map(hex);
export const paperColor = (name, i) => PAL[name][clamp(i, 0, PAL[name].length - 1)];

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();

/** A triangle soup with a flat colour per face. */
export class Paper {
  constructor(seed = 1) {
    this.p = [];
    this.c = [];
    this.u = []; // uv: x = a part flag (0 stem .. 1 blossom), y = how free the vertex is to bend (0 root .. 1 tip)
    this.rng = makeRng(seed);
  }
  get tris() {
    return this.p.length / 9;
  }
  /** One face, wound as given. `col` is linear [r, g, b]; `k` a brightness; `uv` three [part, bend] pairs. */
  tri(a, b, c, col, k = 1, uv = null) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) this.c.push(col[0] * k, col[1] * k, col[2] * k);
    if (uv) this.u.push(uv[0][0], uv[0][1], uv[1][0], uv[1][1], uv[2][0], uv[2][1]);
    else this.u.push(0, 0, 0, 0, 0, 0);
  }
  /**
   * One face of a solid, wound to face away from `inside`, its colour picked from `pal` (dark to light) by
   * which way it faces and how high it is (`t` 0..1): tops light, undersides dark, like folded paper under a lamp.
   */
  face(a, b, c, pal, t, inside) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_a, _b).normalize();
    if (inside && _n.x * ((a[0] + b[0] + c[0]) / 3 - inside[0]) + _n.y * ((a[1] + b[1] + c[1]) / 3 - inside[1]) + _n.z * ((a[2] + b[2] + c[2]) / 3 - inside[2]) < 0) {
      const s = b;
      b = c;
      c = s;
      _n.negate();
    }
    const n = pal.length;
    const idx = clamp(Math.floor(((_n.y * 0.5 + 0.5) * 0.7 + t * 0.3) * n + (this.rng() - 0.5) * 0.9), 0, n - 1);
    this.tri(a, b, c, pal[idx], 0.95 + this.rng() * 0.1);
  }
  /** A lump: a jittered icosahedron (detail 0: 20 faces; 1: 80), radii rx, ry, rz about (cx, cy, cz). */
  blob(cx, cy, cz, rx, ry, rz, pal, { detail = 0, jitter = 0.18, flat = -2, y0 = cy - ry, y1 = cy + ry } = {}) {
    const g = ICO[detail] || (ICO[detail] = new THREE.IcosahedronGeometry(1, detail).attributes.position.array);
    const seed = Math.floor(this.rng() * 1e6);
    const pt = (i) => {
      const x = g[i * 3];
      const y = g[i * 3 + 1];
      const z = g[i * 3 + 2];
      // the same push for every copy of a corner (a hash of where it is), so the lump stays closed
      const h = makeRng(((Math.round(x * 50) * 73856093) ^ (Math.round(y * 50) * 19349663) ^ (Math.round(z * 50) * 83492791) ^ seed) >>> 0);
      const k = 1 + (h() - 0.5) * 2 * jitter;
      return [cx + x * k * rx, cy + Math.max(flat, y * k) * ry, cz + z * k * rz];
    };
    const inside = [cx, cy, cz];
    for (let i = 0; i < g.length / 3; i += 3) {
      const a = pt(i);
      const b = pt(i + 1);
      const c = pt(i + 2);
      this.face(a, b, c, pal, clamp(((a[1] + b[1] + c[1]) / 3 - y0) / (y1 - y0 || 1), 0, 1), inside);
    }
  }
  /** A cone or tier: a ring of `sides` corners at y0 (radius r0, jittered) to a ring at y1 (radius r1; 0 is a point), capped below. */
  cone(cx, cz, y0, y1, r0, r1, sides, pal, { jitter = 0.14, t0 = 0, t1 = 1, cap = true, capTop = false, lean = [0, 0], turn = this.rng() * 6.283 } = {}) {
    const ring = (y, r, j) => {
      const out = [];
      for (let i = 0; i < sides; i++) {
        const a = turn + (i / sides) * 6.283;
        const k = r * (1 + (this.rng() - 0.5) * 2 * j);
        out.push([cx + Math.cos(a) * k, y + (this.rng() - 0.5) * j * (y1 - y0) * 0.6, cz + Math.sin(a) * k]);
      }
      return out;
    };
    const A = ring(y0, r0, jitter);
    const tx = cx + lean[0];
    const tz = cz + lean[1];
    const inside = [(cx + tx) / 2, (y0 + y1) / 2, (cz + tz) / 2];
    if (r1 <= 0) {
      const top = [tx, y1, tz];
      for (let i = 0; i < sides; i++) this.face(A[i], A[(i + 1) % sides], top, pal, t0 + (t1 - t0) * 0.5, inside);
    } else {
      const B = ring(y1, r1, jitter * 0.5).map((p) => [p[0] + lean[0], p[1], p[2] + lean[1]]);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.face(A[i], A[j], B[j], pal, t0 + (t1 - t0) * 0.5, inside);
        this.face(A[i], B[j], B[i], pal, t0 + (t1 - t0) * 0.5, inside);
      }
      if (capTop) for (let i = 1; i < sides - 1; i++) this.face(B[0], B[i], B[i + 1], pal, 1, inside);
    }
    if (cap) for (let i = 1; i < sides - 1; i++) this.face(A[0], A[i], A[i + 1], pal, 0, inside);
  }
  /** A straight stick from a to b, radii ra and rb, `sides` faces round (ends open unless `caps`). */
  stick(a, b, ra, rb, sides, pal, { caps = false, capPal = pal, t = 0.5 } = {}) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    _b.set(Math.abs(_a.y) > 0.9 ? 1 : 0, Math.abs(_a.y) > 0.9 ? 0 : 1, 0);
    const u = new THREE.Vector3().crossVectors(_a, _b).normalize();
    const v = new THREE.Vector3().crossVectors(_a, u);
    const ring = (p, r) => {
      const out = [];
      for (let i = 0; i < sides; i++) {
        const an = (i / sides) * 6.283;
        out.push([p[0] + (u.x * Math.cos(an) + v.x * Math.sin(an)) * r, p[1] + (u.y * Math.cos(an) + v.y * Math.sin(an)) * r, p[2] + (u.z * Math.cos(an) + v.z * Math.sin(an)) * r]);
      }
      return out;
    };
    const A = ring(a, ra);
    const B = ring(b, rb);
    const inside = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.face(A[i], A[j], B[j], pal, t, inside);
      this.face(A[i], B[j], B[i], pal, t, inside);
    }
    if (caps) {
      for (let i = 1; i < sides - 1; i++) {
        this.face(A[0], A[i], A[i + 1], capPal, 1, inside);
        this.face(B[0], B[i], B[i + 1], capPal, 1, inside);
      }
    }
  }
  /** A box from min to max corners. */
  box(x0, y0, z0, x1, y1, z1, pal, t = 0.5) {
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    const inside = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    for (const [a, b, c, d] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      this.face(P[a], P[b], P[c], pal, t, inside);
      this.face(P[a], P[c], P[d], pal, t, inside);
    }
  }
  /** Move everything so the bottom centre of its bounds is the origin; returns the size [x, y, z]. */
  ground() {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.p.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], this.p[i]);
      hi[i % 3] = Math.max(hi[i % 3], this.p[i]);
    }
    for (let i = 0; i < this.p.length; i += 3) {
      this.p[i] -= (lo[0] + hi[0]) / 2;
      this.p[i + 1] -= lo[1];
      this.p[i + 2] -= (lo[2] + hi[2]) / 2;
    }
    return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals(); // (non-indexed: the face's own normal on each corner)
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
const ICO = {};

// --- trees ------------------------------------------------------------------------------------------------

// How each of the forest's fifteen prototypes (trees.js TREE_DEFS, by name) is folded. `crown` is the share of
// the classic crown radius the paper one reaches (the classic number is its longest twig; the planting, the
// crowding and the clear rule by the tread keep using it), `from` where up the trunk the foliage begins.
const RECIPES = {
  pineA: { form: 'conifer', pal: 'conifer', trunk: 'trunkRed', tiers: [5, 3], from: 0.42, crown: 0.4, stout: 1.5 },
  pineB: { form: 'conifer', pal: 'conifer2', trunk: 'trunkRed', tiers: [5, 3], from: 0.3, crown: 0.44, stout: 1.4 },
  pineC: { form: 'conifer', pal: 'conifer', trunk: 'trunkBrown', tiers: [4, 3], from: 0.16, crown: 0.46, stout: 1.3 },
  pineD: { form: 'conifer', pal: 'conifer2', trunk: 'trunkBrown', tiers: [3, 2], from: 0.1, crown: 0.72, stout: 1.6 },
  oakA: { form: 'round', pal: 'oak', trunk: 'trunkBrown', blobs: 4, from: 0.42, crown: 0.5, squash: 0.62, stout: 1.3 },
  oakB: { form: 'round', pal: 'oak', trunk: 'trunkBrown', blobs: 3, from: 0.4, crown: 0.5, squash: 0.66, stout: 1.4 },
  ashA: { form: 'round', pal: 'ash', trunk: 'trunkBrown', blobs: 4, from: 0.4, crown: 0.42, squash: 0.95, stout: 1.1 },
  ashB: { form: 'round', pal: 'ash', trunk: 'trunkBrown', blobs: 3, from: 0.38, crown: 0.46, squash: 0.9, stout: 1.3 },
  aspenA: { form: 'tall', pal: 'aspen', trunk: 'trunkPale', blobs: 3, from: 0.4, crown: 0.44, stout: 1.5 },
  aspenB: { form: 'tall', pal: 'aspen', trunk: 'trunkPale', blobs: 3, from: 0.38, crown: 0.44, stout: 1.7 },
  aspenC: { form: 'tall', pal: 'aspen', trunk: 'trunkPale', blobs: 2, from: 0.3, crown: 0.48, stout: 2 },
  bushA: { form: 'bush', pal: 'bush', trunk: 'trunkBrown', blobs: 3, crown: 0.5 },
  bushB: { form: 'bush', pal: 'bush', trunk: 'trunkBrown', blobs: 2, crown: 0.52 },
  bushC: { form: 'bush', pal: 'bush2', trunk: 'trunkBrown', blobs: 3, crown: 0.5 },
  brush: { form: 'bush', pal: 'brush', trunk: 'trunkBrown', blobs: 2, crown: 0.55, fat: 1.4 }, // (a brush run is a wall: each bush fills the reach forest.js gives it)
};

/**
 * One prototype's four meshes: { bark: [full, mid], leaves: [full, mid] } in metres, the stem at the origin.
 * `m` is its row of TREE_METRICS. The mid level is the same tree with fewer, plainer folds (it is also what
 * casts the shadow).
 */
export function lowPolyTree(m, index = 0) {
  const R = RECIPES[m.name] || { form: m.kind === 'conifer' ? 'conifer' : m.kind === 'bush' ? 'bush' : 'round', pal: 'oak', trunk: 'trunkBrown', blobs: 3, tiers: [4, 3], from: 0.3, crown: 0.45, stout: 1.3 };
  const H = m.height;
  const cr = m.crownRadius * R.crown;
  const tr = Math.max(m.trunkRadius * (R.stout || 1), 0.03);
  const out = { bark: [], leaves: [] };
  for (let lod = 0; lod < 2; lod++) {
    const seed = 9000 + index * 37; // (the same draws at both levels: the mid level is the same tree)
    const bark = new Paper(seed);
    const leaf = new Paper(seed + 1);
    const lp = PAL[R.pal];
    const tp = PAL[R.trunk];
    const sides = lod ? 4 : 5;
    if (R.form === 'conifer') {
      // a tapering trunk to near the top (a charred one stands as a spike), a root flare, stubs of dead limbs
      bark.cone(0, 0, -0.3, H * 0.12, tr * 1.7, tr, sides, tp, { jitter: 0.1, cap: false, turn: 0.4 });
      bark.cone(0, 0, H * 0.12, H * 0.93, tr, tr * 0.12, sides, tp, { jitter: 0.04, cap: false, turn: 0.4 });
      const rs = makeRng(seed + 5);
      for (let k = 0; k < (lod ? 2 : 4); k++) {
        const y = H * (0.3 + 0.5 * rs());
        const a = rs() * 6.283;
        const len = cr * (0.35 + 0.3 * rs()) * (1 - y / H);
        bark.stick([0, y, 0], [Math.cos(a) * len, y + len * 0.25, Math.sin(a) * len], tr * 0.28, tr * 0.06, 3, tp);
      }
      const n = R.tiers[lod];
      const y0 = H * R.from;
      const span = H - y0;
      for (let i = 0; i < n; i++) {
        const f0 = i / n;
        const yb = y0 + span * f0 * 0.94;
        const h = (span / n) * (i === n - 1 ? 1.06 : 1.75);
        const r = cr * (1 - 0.72 * f0) * (0.92 + 0.16 * leaf.rng());
        const s = lod ? 5 : i === 0 ? 7 : 6;
        const lean = [(leaf.rng() - 0.5) * r * 0.25, (leaf.rng() - 0.5) * r * 0.25];
        leaf.cone(0, 0, yb, Math.min(H, yb + h), r, 0, s, lp, { jitter: 0.16, t0: f0, t1: f0 + 1 / n, lean });
      }
    } else if (R.form === 'bush') {
      bark.cone(0, 0, -0.1, H * 0.4, Math.max(tr * 2, 0.03), Math.max(tr, 0.015), 3, tp, { cap: false, jitter: 0 });
      const n = lod ? Math.max(1, R.blobs - 1) : R.blobs;
      const rs = makeRng(seed + 7);
      for (let i = 0; i < n; i++) {
        const a = rs() * 6.283;
        const off = i === 0 ? 0 : cr * 0.42;
        const r = cr * (i === 0 ? 0.72 : 0.5 + 0.12 * rs()) * (R.fat || 1);
        const ry = Math.min(H * (i === 0 ? 0.56 : 0.42), r * 1.1);
        leaf.blob(Math.cos(a) * off, ry * 0.82, Math.sin(a) * off, r, ry, r, lp, { jitter: 0.2, flat: -0.75, y0: 0, y1: H });
      }
    } else {
      // a trunk that forks into limbs, each carrying a lump of crown
      const tall = R.form === 'tall';
      const y0 = H * R.from;
      const n = lod && R.blobs > 3 ? R.blobs - 1 : R.blobs;
      const rs = makeRng(seed + 7);
      const fork = tall ? H * 0.82 : y0 * 0.9;
      bark.cone(0, 0, -0.3, H * 0.1, tr * 1.6, tr, sides, tp, { jitter: 0.1, cap: false, turn: 0.4 });
      bark.cone(0, 0, H * 0.1, fork, tr, tr * (tall ? 0.3 : 0.7), sides, tp, { jitter: 0.04, cap: false, turn: 0.4 });
      if (tall) {
        // a slender column of foliage: lumps stacked up the stem
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n;
          const cy = y0 + (H - y0) * f;
          const r = cr * (1 - 0.35 * Math.abs(f - 0.4)) * (0.85 + 0.2 * rs());
          const ry = ((H - y0) / n) * 0.72;
          leaf.blob((rs() - 0.5) * r * 0.5, cy, (rs() - 0.5) * r * 0.5, r, ry, r, lp, { detail: !lod && i === 0 ? 1 : 0, jitter: 0.16, y0, y1: H });
        }
        if (!lod) for (let k = 0; k < 3; k++) bark.stick([0, H * (0.3 + 0.12 * k), 0], [Math.cos(k * 2.4) * cr * 0.5, H * (0.36 + 0.12 * k), Math.sin(k * 2.4) * cr * 0.5], tr * 0.3, tr * 0.08, 3, tp);
      } else {
        const ry0 = (H - y0) * 0.5;
        for (let i = 0; i < n; i++) {
          const main = i === 0;
          const a = (i / Math.max(1, n - 1)) * 6.283 + rs() * 0.8;
          const off = main ? 0 : cr * (0.5 + 0.15 * rs());
          const r = cr * (main ? 0.78 : 0.48 + 0.14 * rs());
          const ry = ry0 * R.squash * (main ? 1 : 0.62 + 0.2 * rs()) * (R.squash > 0.8 ? 1.25 : 1.15);
          const cx = Math.cos(a) * off;
          const cz = Math.sin(a) * off;
          const cy = main ? y0 + ry0 * 1.02 : y0 + ry0 * (0.55 + 0.5 * rs());
          leaf.blob(cx, cy, cz, r, Math.min(ry, H - cy), r, lp, { detail: !lod && main ? 1 : 0, jitter: 0.17, y0, y1: H });
          // its limb (a charred tree keeps them: bare forks against the sky)
          bark.stick([0, fork * 0.92, 0], [cx * 0.8, cy - ry * 0.15, cz * 0.8], tr * 0.55, tr * 0.2, lod ? 3 : 4, tp);
        }
      }
    }
    out.bark.push(bark.geometry());
    out.leaves.push(leaf.geometry());
  }
  return out;
}

export { TREE_METRICS };

// --- ground cover -----------------------------------------------------------------------------------------

const W = [1, 1, 1];

/** A tuft of paper blades, 1 m wide and 1 m tall (the grass layer scales it per instance). uv.y is how free a corner is. */
export function bladeTuft(blades = 4, seed = 3, spread = 0.42, lean = 0.3) {
  const g = new Paper(seed);
  const rs = g.rng;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rs() * 0.9;
    const d = spread * (0.25 + 0.75 * rs());
    const bx = Math.cos(a) * d;
    const bz = Math.sin(a) * d;
    const w = 0.07 + 0.06 * rs();
    const h = 0.6 + 0.4 * rs();
    const px = -Math.sin(a + rs());
    const pz = Math.cos(a + rs());
    const tx = bx + Math.cos(a) * lean * h * (0.5 + rs());
    const tz = bz + Math.sin(a) * lean * h * (0.5 + rs());
    const k = 0.85 + 0.3 * rs();
    g.tri([bx - px * w, 0, bz - pz * w], [bx + px * w, 0, bz + pz * w], [tx, h, tz], W, k, [[0, 0], [0, 0], [0, 1]]);
  }
  return g.geometry();
}

/** A clump of paper flowers in a 1 m square: thin stems (part 0) and folded blossoms (part 1, tinted per instance). */
export function flowerClump(stems = 3, seed = 11) {
  const g = new Paper(seed);
  const rs = g.rng;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * 6.283 + rs();
    const d = 0.1 + 0.25 * rs();
    const bx = Math.cos(a) * d * 0.4;
    const bz = Math.sin(a) * d * 0.4;
    const h = 0.55 + 0.4 * rs();
    const tx = Math.cos(a) * d;
    const tz = Math.sin(a) * d;
    const w = 0.022;
    g.tri([bx - w, 0, bz], [bx + w, 0, bz], [tx, h, tz], W, 1, [[0, 0], [0, 0], [0, 1]]);
    g.tri([bx, 0, bz - w], [bx, 0, bz + w], [tx, h, tz], W, 1, [[0, 0], [0, 0], [0, 1]]);
    // a leaf
    const ly = h * 0.35;
    g.tri([bx + (tx - bx) * 0.35, ly, bz + (tz - bz) * 0.35], [bx + (tx - bx) * 0.35 + 0.16 * Math.cos(a + 2), ly + 0.1, bz + (tz - bz) * 0.35 + 0.16 * Math.sin(a + 2)], [bx + (tx - bx) * 0.5, ly + 0.14, bz + (tz - bz) * 0.5], W, 1.1, [[0, 0.4], [0, 0.5], [0, 0.5]]);
    // the blossom: a shallow five-petal cup of folded triangles round a centre
    const r = 0.17 + 0.07 * rs();
    const n = 5;
    for (let p = 0; p < n; p++) {
      const a0 = (p / n) * 6.283;
      const a1 = ((p + 1) / n) * 6.283;
      const am = (a0 + a1) / 2;
      const k = 0.9 + 0.2 * (p % 2);
      g.tri([tx, h, tz], [tx + Math.cos(a0) * r * 0.55, h + r * 0.25, tz + Math.sin(a0) * r * 0.55], [tx + Math.cos(am) * r, h + r * 0.5, tz + Math.sin(am) * r], W, k, [[1, 1], [1, 1], [1, 1]]);
      g.tri([tx, h, tz], [tx + Math.cos(am) * r, h + r * 0.5, tz + Math.sin(am) * r], [tx + Math.cos(a1) * r * 0.55, h + r * 0.25, tz + Math.sin(a1) * r * 0.55], W, k * 0.82, [[1, 1], [1, 1], [1, 1]]);
    }
    // its eye
    g.tri([tx - r * 0.2, h + r * 0.3, tz - r * 0.12], [tx + r * 0.2, h + r * 0.3, tz - r * 0.12], [tx, h + r * 0.3, tz + r * 0.22], W, 1, [[2, 1], [2, 1], [2, 1]]);
  }
  return g.geometry();
}

function fern(seed, fronds, reach, lift) {
  const g = new Paper(seed);
  const rs = g.rng;
  const pal = PAL.fern;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * 6.283 + rs() * 0.5;
    const L = reach * (0.75 + 0.25 * rs());
    const w = L * 0.2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const m = [dx * L * 0.5, lift * (0.9 + 0.3 * rs()), dz * L * 0.5]; // the spine's high point
    const t = [dx * L, lift * 0.25, dz * L];
    const l = [m[0] - dz * w, m[1] - lift * 0.3, m[2] + dx * w];
    const r = [m[0] + dz * w, m[1] - lift * 0.3, m[2] - dx * w];
    const o = [0, 0, 0];
    const c0 = pal[1 + (i % 2)];
    const c1 = pal[i % 2];
    // folded along the spine: a light half and a dark half
    g.tri(o, l, m, c0, 1.05);
    g.tri(l, t, m, c0, 1.12);
    g.tri(o, m, r, c1, 0.95);
    g.tri(m, t, r, c1, 1);
  }
  const size = g.ground();
  // how free a corner is to bend: its height in the plant
  for (let i = 0; i < g.p.length / 3; i++) g.u[i * 2 + 1] = clamp(g.p[i * 3 + 1] / (size[1] || 1), 0, 1);
  return { geometry: g.geometry(), size };
}

function grassClump(seed, blades, w, h) {
  const g = new Paper(seed);
  const rs = g.rng;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rs();
    const d = w * 0.5 * rs();
    const bx = Math.cos(a) * d * 0.5;
    const bz = Math.sin(a) * d * 0.5;
    const bw = w * 0.14;
    const hh = h * (0.55 + 0.45 * rs());
    const px = -Math.sin(a);
    const pz = Math.cos(a);
    g.tri([bx - px * bw, 0, bz - pz * bw], [bx + px * bw, 0, bz + pz * bw], [bx + Math.cos(a) * d, hh, bz + Math.sin(a) * d], W, 0.8 + 0.4 * rs(), [[0, 0], [0, 0], [0, 1]]);
  }
  const size = g.ground();
  return { geometry: g.geometry(), size };
}

function rock(seed, sx, sy, sz, detail = 0) {
  const g = new Paper(seed);
  // an angular block: a jittered icosahedron sat on its flattened base, its crown planed nearly flat (a rock on
  // the tread is fitted by the top of its bounds, which is the height the wheel meets: groundcover.js)
  g.blob(0, 0, 0, sx / 2, sy * 0.62, sz / 2, PAL.rock, { detail, jitter: 0.22, flat: -0.45 });
  for (let i = 1; i < g.p.length; i += 3) g.p[i] = Math.min(g.p[i], sy * 0.5);
  const size = g.ground();
  return { geometry: g.geometry(), size };
}

function stump(seed, r, h) {
  const g = new Paper(seed);
  g.cone(0, 0, 0, h * 0.35, r * 1.5, r, 6, PAL.trunkBrown, { cap: false, jitter: 0.18 });
  g.cone(0, 0, h * 0.35, h, r, r * 0.9, 6, PAL.trunkBrown, { cap: false, jitter: 0.06 });
  // the cut: pale, a little crooked
  const top = new Paper(seed + 1);
  top.cone(0, 0, h, h + 0.001, r * 0.9, r * 0.9, 6, [PAL.wood[3]], { cap: false, capTop: true, jitter: 0.06 });
  g.p.push(...top.p);
  g.c.push(...top.c);
  g.u.push(...top.u);
  const size = g.ground();
  return { geometry: g.geometry(), size };
}

function log(L, r) {
  // along +x, lying on y = 0 (the classic scan's frame: groundcover.js lays, pitches and stands it by that)
  const g = new Paper(41);
  g.stick([-L / 2, r, 0], [L / 2, r, 0], r, r * 0.92, 6, PAL.wood.slice(0, 3), { caps: true, capPal: [PAL.wood[3]] });
  g.stick([L * 0.12, r * 1.5, 0], [L * 0.2, r * 2.6, r * 1.6], r * 0.3, r * 0.2, 3, PAL.wood.slice(0, 3), { caps: true, capPal: [PAL.wood[3]] }); // a snapped limb
  // (no ground(): the stub must not move the trunk off the line the colliders run along)
  return { geometry: g.geometry(), size: [L, 2 * r, 2 * r] };
}

function branch(seed, L) {
  const g = new Paper(seed);
  const rs = g.rng;
  const pal = PAL.wood.slice(0, 3);
  g.stick([0, 0.03, -L / 2], [0.04, 0.05, L / 2], 0.03, 0.012, 3, pal);
  for (let k = 0; k < 2; k++) {
    const z = -L * 0.2 + L * 0.35 * k;
    const side = k ? 1 : -1;
    g.stick([0.01, 0.04, z], [side * L * (0.18 + 0.1 * rs()), 0.1 + 0.06 * rs(), z + L * 0.25], 0.016, 0.006, 3, pal);
  }
  const size = g.ground();
  return { geometry: g.geometry(), size };
}

/**
 * The style's props, in the shape groundcover.js addProps takes from the scanned ones (loadProps):
 * { meshes: { name: { geometry, material, size } }, materials }. The log is the scan's length and radius
 * (PROP_METRICS): a fallen trunk's colliders are laid out by them.
 */
export function lowPolyProps() {
  const meshes = {};
  const add = (name, m, material) => (meshes[name] = { geometry: m.geometry, size: m.size, material });
  add('fern_a', fern(101, 6, 0.26, 0.2), 'plant');
  add('fern_b', fern(102, 7, 0.4, 0.3), 'plant');
  add('fern_c', fern(103, 6, 0.36, 0.26), 'plant');
  add('fern_d', fern(104, 5, 0.26, 0.16), 'plant');
  add('grass_a', grassClump(111, 7, 0.17, 0.32), 'plant');
  add('grass_b', grassClump(112, 6, 0.16, 0.29), 'plant');
  add('grass_c', grassClump(113, 6, 0.15, 0.24), 'plant');
  add('grass_d', grassClump(114, 7, 0.19, 0.15), 'plant');
  add('grass_e', grassClump(115, 8, 0.2, 0.19), 'plant');
  // (rocks and stumps report the scans' extents, PROP_METRICS, not their own: groundcover.js scales a rock and sets
  // every rock's and stump's collider top by `size`, and a style's colliders must be the default's to the number)
  PROP_METRICS.rockSize.forEach((s, i) => add(`rock_${'abcdef'[i]}`, { ...rock(121 + i, s[0], s[1], s[2], i === 0 || i === 2 ? 1 : 0), size: s }, 'solid'));
  add('stump_a', { ...stump(131, 0.34, 0.55), size: PROP_METRICS.stumpSize[0] }, 'solid');
  add('stump_b', { ...stump(132, 0.3, 0.42), size: PROP_METRICS.stumpSize[1] }, 'solid');
  add('log_a', log(PROP_METRICS.logLength, PROP_METRICS.logRadius), 'solid');
  add('branch_a', branch(141, 1.3), 'solid');
  add('branch_b', branch(142, 1.0), 'solid');
  add('branch_c', branch(143, 0.77), 'solid');
  return { meshes, materials: { plant: null, solid: null }, paper: true };
}

// --- turning the other models into paper -----------------------------------------------------------------

const _c = new THREE.Color();
const _hsl = {};
/** A colour pulled toward the paper look: a little more saturated, mid-tones lifted, in place. */
export function paperTone(color) {
  color.getHSL(_hsl);
  return color.setHSL(_hsl.h, Math.min(1, _hsl.s * 1.15 + 0.03), clamp(_hsl.l * 1.08 + 0.02, 0, 1));
}

function averageColor(tex) {
  // the mean colour of a texture (a canvas the size of a thumbnail), linear
  try {
    const img = tex.image;
    if (!img || !(img.width > 0)) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 8;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, 8, 8);
    const d = cx.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    return n ? _c.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace).clone() : null;
  } catch {
    return null;
  }
}

/** A texture's pixels on a small canvas, for reading a colour at a uv. */
function sampler(tex, size = 64) {
  try {
    const img = tex && tex.image;
    if (!img || !(img.width > 0)) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, size, size);
    const d = cx.getImageData(0, 0, size, size).data;
    const flip = tex.flipY;
    return (u, v, out) => {
      u -= Math.floor(u);
      v -= Math.floor(v);
      const x = Math.min(size - 1, Math.floor(u * size));
      const y = Math.min(size - 1, Math.floor((flip ? 1 - v : v) * size));
      const i = (y * size + x) * 4;
      return out.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
    };
  } catch {
    return null;
  }
}

/**
 * Vertex clustering: every corner snaps to the mean of the corners sharing its cell of a `cell`-metre grid,
 * triangles that collapse go. What is left is far fewer, bigger facets (a character of 30,000 triangles
 * becomes a few hundred folds). Skin weights ride along (a cluster takes those of its first corner), so a
 * rigged mesh still bends. Returns a new non-indexed geometry with a flat colour per face: the mean of the
 * texture `sample`d at its corners, or of the corners' own colours, or white.
 */
export function decimate(geo, cell, sample = null, useColors = true) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const colA = useColors ? geo.attributes.color : null; // (a colour attribute its material never read is not its colour)
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const index = geo.index ? geo.index.array : null;
  const n = pos.count;
  const key = new Map();
  const cl = new Int32Array(n);
  const sum = [];
  const first = [];
  const inv = 1 / cell;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = `${Math.floor(x * inv)},${Math.floor(y * inv)},${Math.floor(z * inv)}`;
    let c = key.get(k);
    if (c === undefined) {
      c = sum.length / 4;
      key.set(k, c);
      sum.push(0, 0, 0, 0);
      first.push(i);
    }
    cl[i] = c;
    sum[c * 4] += x;
    sum[c * 4 + 1] += y;
    sum[c * 4 + 2] += z;
    sum[c * 4 + 3]++;
  }
  const P = [];
  const C = [];
  const SI = [];
  const SW = [];
  // any other per-corner data (a baked animal's bones, a part flag) rides along with a cluster's first corner
  const extra = Object.entries(geo.attributes).filter(([k]) => !['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].includes(k)).map(([k, a]) => ({ k, a, out: [] }));
  const col = new THREE.Color();
  const acc = new THREE.Color();
  const count = index ? index.length : n;
  const at = (j) => (index ? index[j] : j);
  for (let j = 0; j < count; j += 3) {
    const i0 = at(j);
    const i1 = at(j + 1);
    const i2 = at(j + 2);
    const a = cl[i0];
    const b = cl[i1];
    const c = cl[i2];
    if (a === b || b === c || a === c) continue;
    acc.setRGB(0, 0, 0);
    for (const i of [i0, i1, i2]) {
      if (sample && uv) sample(uv.getX(i), uv.getY(i), col);
      else if (colA) col.setRGB(colA.getX(i), colA.getY(i), colA.getZ(i));
      else col.setRGB(1, 1, 1);
      acc.r += col.r / 3;
      acc.g += col.g / 3;
      acc.b += col.b / 3;
    }
    for (const q of [a, b, c]) {
      const w = sum[q * 4 + 3];
      P.push(sum[q * 4] / w, sum[q * 4 + 1] / w, sum[q * 4 + 2] / w);
      C.push(acc.r, acc.g, acc.b);
      if (si) {
        const f = first[q];
        SI.push(si.getX(f), si.getY(f), si.getZ(f), si.getW(f));
        SW.push(sw.getX(f), sw.getY(f), sw.getZ(f), sw.getW(f));
      }
      for (const e of extra) for (let d = 0; d < e.a.itemSize; d++) e.out.push(e.a.array[first[q] * e.a.itemSize + d]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  if (si) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  }
  for (const e of extra) g.setAttribute(e.k, new THREE.BufferAttribute(new e.a.array.constructor(e.out), e.a.itemSize, e.a.normalized));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** One shared material made paper: no photos, a flat colour (`color`: linear [r, g, b], or null to keep its own). */
export function paperMat(m, color = null) {
  m.map = m.normalMap = m.roughnessMap = null;
  if (color) m.color.setRGB(color[0], color[1], color[2]);
  if (m.isMeshStandardMaterial) {
    m.roughness = 1;
    m.metalness = 0;
  }
  m.needsUpdate = true;
  return m;
}

/**
 * Make a built model paper, in place: every lit material loses its photos (a mapped one takes the photo's
 * mean colour, or with `cell` each face its own colour sampled from it), is shaded per facet and has its
 * colour toned to the palette's mood. With `cell` (m, in the mesh's own space) meshes are also simplified by
 * `decimate`. Shader and unlit materials (lights, glass, water) are left alone. Safe to call twice.
 */
export function papercraft(root, { cell = 0, cellFrac = 0, tone = true, skip = null, thinCells = 2 } = {}) {
  const seen = new Set();
  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));
  // `cellFrac`: the cell as a share of the model's own height (a character's file may be in centimetres)
  if (cellFrac > 0) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const o of meshes) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      lo = Math.min(lo, 0);
      hi = Math.max(hi, b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    }
    if (hi > 0) cell = hi * cellFrac;
  }
  meshes.forEach((o) => {
    if (skip && skip(o)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let sample = null;
    for (const m of mats) {
      if (!m || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshPhysicalMaterial)) continue;
      if (cell > 0 && m.map && !sample) sample = sampler(m.map);
      if (seen.has(m) || m.userData.paper) continue;
      seen.add(m);
      m.userData.paper = true;
      if (m.map) {
        if (!(cell > 0 && sample)) {
          const avg = averageColor(m.map);
          if (avg) m.color.multiply(avg);
        }
        m.map = null;
      }
      m.normalMap = m.roughnessMap = m.metalnessMap = m.aoMap = m.bumpMap = null;
      if (m.emissiveMap && !m.userData.keepEmissive) m.emissiveMap = null;
      m.flatShading = true;
      if (m.isMeshStandardMaterial) {
        m.roughness = Math.max(m.roughness, 0.85);
        m.metalness = Math.min(m.metalness, 0.1);
      }
      if (tone) paperTone(m.color);
      m.needsUpdate = true;
    }
    // (a part thinner than `thinCells` cells, a rail guard's 2.5 mm plate, would fold flat and sink into what it lies on: left as built)
    if (cell > 0 && o.geometry && !o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry && o.geometry.boundingBox;
    const thin = bb ? Math.min(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) < cell * thinCells : true;
    if (cell > 0 && o.geometry && !thin && !o.geometry.userData.paper && !o.isInstancedMesh && !Array.isArray(o.material)) {
      const g = decimate(o.geometry, cell, sample, mats.some((m) => m && m.vertexColors));
      g.userData.paper = true;
      if (g.attributes.position.count >= 9) {
        o.geometry = g;
        for (const m of mats) {
          if (m && 'vertexColors' in m && !m.isShaderMaterial) {
            m.vertexColors = true;
            if (sample) m.color.setRGB(1, 1, 1);
            m.needsUpdate = true;
          }
        }
      }
    }
  });
  return root;
}
