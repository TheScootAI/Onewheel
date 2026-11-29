// "Pixie": Michelle re-dressed in loud colours, from the Michelle sample character
// (examples/models/gltf/Michelle.glb in the three.js repository). Used by tools/build_riders.mjs.
//
// Michelle is one mesh on one texture atlas, so the colours are changed texel by texel:
// every texel is classified by its own colour and by where on the body it is shown (painted
// through the mesh, see rider_kit.mjs paintThrough). Her yellow trousers become hot pink,
// the black crop top white, the black hair violet, the red glasses and headphones mint.
// White knee pads are added as rigid gear on the shins. From behind (the chase camera) she
// is violet, white and pink where Michelle is black and yellow.
//
// Her hair is her own ("Pixie is just a clone of Michelle. She needs a different hair style"):
// Michelle's two big puffs are pulled in onto the scalp (vertices collapsed inside the skull,
// so the mesh stays closed and the scalp keeps its violet), and a pixie cut is laid over it:
// one mesh of tapered, ridged locks rigid on the Head joint, combed out from a crown at the
// back of the head, short and close at the back and sides, longer and choppy on top, a fringe
// swept across the forehead to her left and a few wisps flicking out at the nape. Dark violet
// at the roots to lilac at the tips (vertex colours). The headphones' band is lifted to sit
// over the new hair.
//
// The model stands in a T-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';
import { kit, blob, merge, paintThrough, srgb } from './rider_kit.mjs';

function hsv(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, max ? d / max : 0, max / 255];
}

export async function restyleAsPixie(doc) {
  const K = kit(doc);
  const prim = K.primOf('Ch03');
  const mat = prim.getMaterial();
  const neck = K.jointPos('Neck');
  const hips = K.jointPos('Hips');

  const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const S = info.width;
  const src = Buffer.from(data);
  const hairCut = restyleHair(K, prim, src, S, neck);
  const done = new Uint8Array(S * S);
  const set = (o, rgb) => {
    data[o * 3] = Math.max(0, Math.min(255, Math.round(rgb[0])));
    data[o * 3 + 1] = Math.max(0, Math.min(255, Math.round(rgb[1])));
    data[o * 3 + 2] = Math.max(0, Math.min(255, Math.round(rgb[2])));
  };
  const PINK = [236, 52, 150];
  const VIOLET = [150, 80, 230];
  const MINT = [70, 225, 190];
  const every = () => true;
  paintThrough(prim, S, every, (x, y, z, o) => {
    if (done[o]) return;
    done[o] = 1;
    const r = src[o * 3];
    const g = src[o * 3 + 1];
    const b = src[o * 3 + 2];
    const [h, s, v] = hsv(r, g, b);
    const L = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const inHead = y > neck[1] + 0.02;
    if (!inHead && h > 38 && h < 75 && s > 0.35 && v > 0.25) {
      // yellow cloth: hot pink, keeping its shading
      return set(o, PINK.map((c) => c * Math.min(1.25, L / 0.62)));
    }
    // glasses and headphones: red to mint, their yellow stripes to white (bright, so never skin or blush)
    if (inHead && (h < 15 || h > 340) && s > 0.55 && v > 0.5) return set(o, MINT.map((c) => c * Math.min(1.2, v / 0.75)));
    if (inHead && h >= 15 && h < 75 && s > 0.45 && v > 0.62) return set(o, [245, 245, 250].map((c) => c * Math.min(1, v + 0.1)));
    if (inHead && v < 0.22) return set(o, VIOLET.map((c) => c * (0.32 + L * 3))); // hair
    if (!inHead && y > hips[1] + 0.08 && y < neck[1] && s < 0.25 && v < 0.6) return set(o, [235, 235, 240].map((c) => c * (0.55 + L * 0.9))); // crop top
  }, 0.03);
  mat.setBaseColorTexture(await K.texture('pixie', data, S));

  // knee pads: rigid on the shins, standing proud of the trousers
  const P = prim.getAttribute('POSITION').getArray();
  const pads = [];
  for (const side of ['Left', 'Right']) {
    const k = K.jointPos(side + 'Leg');
    let front = -Infinity;
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - k[0]) < 0.05 && Math.abs(P[i + 1] - k[1]) < 0.04) front = Math.max(front, P[i + 2]);
    pads.push([side + 'Leg', blob([k[0], k[1] - 0.01, front - 0.005], [0.062, 0.075, 0.03], 0.7)]);
  }
  const padMat = K.material('pads', [0.93, 0.93, 0.95], { rough: 0.5 });
  for (const [joint, g] of pads) K.addRigid(joint + 'Pad', merge([g]), padMat, joint, 'Ch03');

  // the pixie cut: one mesh, rigid on the head, vertex coloured
  const hairMat = K.material('pixieHair', [1, 1, 1], { rough: 0.72 });
  if (process.env.PIXIE_NOHAIR) return; // TEMP
  const node = K.addRigid('PixieHair', hairCut.geo, hairMat, 'Head', 'Ch03');
  K.setColors(node.getMesh().listPrimitives()[0], (p, i) => hairCut.col[i]);
}

/**
 * Michelle's hair is one surface: the scalp (which is also the back of her skull: the body mesh
 * stops behind the ears) with two big puffs grown out of it. The headphones are another surface.
 * Both are found by what they are (welded surfaces above the neck: the one mostly dark in the
 * texture is the hair, the largest of the rest that rises above the skin is the headphones).
 * The puffs are pulled in inside the skull, the band is lifted, and the geometry of a pixie cut
 * is returned ({ geo, col }) for the caller to add on the Head joint.
 */
function restyleHair(K, prim, tex, S, neck) {
  const posAcc = prim.getAttribute('POSITION');
  const P = posAcc.getArray();
  const N = prim.getAttribute('NORMAL').getArray();
  const UV = prim.getAttribute('TEXCOORD_0').getArray();
  const I = prim.getIndices().getArray();
  const n = P.length / 3;

  // welded surfaces (UV seams split vertices that share a position)
  const at = new Map();
  const wid = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    if (!at.has(k)) at.set(k, i);
    wid[i] = at.get(k);
  }
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = find(wid[I[t]]);
    up[find(wid[I[t + 1]])] = a;
    up[find(wid[I[t + 2]])] = a;
  }
  const comps = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const c = find(wid[I[t]]);
    let e = comps.get(c);
    if (!e) comps.set(c, (e = { c, tris: 0, dark: 0, minY: Infinity, maxY: -Infinity, maxX: 0 }));
    e.tris++;
    for (let k = 0; k < 3; k++) {
      const i = I[t + k];
      e.minY = Math.min(e.minY, P[i * 3 + 1]);
      e.maxY = Math.max(e.maxY, P[i * 3 + 1]);
      e.maxX = Math.max(e.maxX, Math.abs(P[i * 3]));
    }
    const u = (UV[I[t] * 2] + UV[I[t + 1] * 2] + UV[I[t + 2] * 2]) / 3;
    const v = (UV[I[t] * 2 + 1] + UV[I[t + 1] * 2 + 1] + UV[I[t + 2] * 2 + 1]) / 3;
    const o = (Math.min(S - 1, Math.floor(v * S)) * S + Math.min(S - 1, Math.floor(u * S))) * 3;
    if (Math.max(tex[o], tex[o + 1], tex[o + 2]) < 56) e.dark++;
  }
  const all = [...comps.values()];
  const body = all.reduce((a, b) => (b.tris > a.tris ? b : a));
  const headParts = all.filter((e) => e !== body && e.minY > neck[1] - 0.02 && e.tris > 1000);
  const hair = headParts.reduce((a, b) => (b.dark / b.tris > a.dark / a.tris ? b : a));
  const band = headParts.filter((e) => e !== hair && e.maxY > body.maxY).reduce((a, b) => (b.tris > a.tris ? b : a));
  const isHair = (i) => find(wid[i]) === hair.c;
  const isBand = (i) => find(wid[i]) === band.c;
  const isBody = (i) => find(wid[i]) === body.c;

  // the skull, as an ellipsoid (centred on x = 0) fitted to the skin of the head and the scalp
  const headY = neck[1] + 0.12;
  let skullX = 0;
  for (let i = 0; i < n; i++) if (isBody(i) && P[i * 3 + 1] > headY) skullX = Math.max(skullX, Math.abs(P[i * 3]));
  const fitPts = [];
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if ((isBody(i) && y > headY) || (isHair(i) && y > headY && Math.abs(P[i * 3]) < skullX + 0.005)) fitPts.push([P[i * 3], y, P[i * 3 + 2]]);
  }
  // x^2 A + y^2 B + z^2 C + y D + z E = 1, least squares
  const M = Array.from({ length: 5 }, () => new Float64Array(6));
  for (const [x, y, z] of fitPts) {
    const r = [x * x, y * y, z * z, y, z];
    for (let a = 0; a < 5; a++) {
      for (let b = 0; b < 5; b++) M[a][b] += r[a] * r[b];
      M[a][5] += r[a];
    }
  }
  for (let c = 0; c < 5; c++) {
    let piv = c;
    for (let r = c + 1; r < 5; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < 5; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 6; k++) M[r][k] -= f * M[c][k];
    }
  }
  const [A, B, Cc, D, E] = M.map((row, k) => row[5] / row[k]);
  const ctr = [0, -D / (2 * B), -E / (2 * Cc)];
  const g = 1 + (D * D) / (4 * B) + (E * E) / (4 * Cc);
  const rad = [Math.sqrt(g / A), Math.sqrt(g / B), Math.sqrt(g / Cc)];
  const ell = (d) => 1 / Math.hypot(d[0] / rad[0], d[1] / rad[1], d[2] / rad[2]); // radius of the ellipsoid along unit d

  // 1. the puffs: every hair vertex beside the skull, or standing well off it above the nape
  const puff = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!isHair(i)) continue;
    const q = [P[i * 3] - ctr[0], P[i * 3 + 1] - ctr[1], P[i * 3 + 2] - ctr[2]];
    const r = Math.hypot(...q);
    puff[i] = Math.abs(P[i * 3]) > skullX + 0.003 || (P[i * 3 + 1] > headY && r > ell(q.map((v) => v / r)) * 1.1) ? 1 : 0;
  }

  // the scalp and skin (puffs left out) as a radius per direction from the centre
  const surf = [];
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (!(isHair(i) && !puff[i]) && !(isBody(i) && y > headY - 0.04)) continue;
    const q = [P[i * 3] - ctr[0], y - ctr[1], P[i * 3 + 2] - ctr[2]];
    const r = Math.hypot(...q);
    surf.push(q[0] / r, q[1] / r, q[2] / r, r);
  }
  const COS = Math.cos((7 * Math.PI) / 180);
  /** the outermost scalp or skin within 7 degrees of d: what hair is laid on */
  const surface = (d) => {
    let best = 0;
    for (let k = 0; k < surf.length; k += 4) if (surf[k] * d[0] + surf[k + 1] * d[1] + surf[k + 2] * d[2] > COS) best = Math.max(best, surf[k + 3]);
    return best || ell(d);
  };
  /** the least radius of scalp or skin around d, looking wider until something is found */
  const under = (d) => {
    for (const deg of [8, 16, 28, 45]) {
      const c = Math.cos((deg * Math.PI) / 180);
      let best = Infinity;
      for (let k = 0; k < surf.length; k += 4) if (surf[k] * d[0] + surf[k + 1] * d[1] + surf[k + 2] * d[2] > c) best = Math.min(best, surf[k + 3]);
      if (best < Infinity) return best;
    }
    return ell(d);
  };
  // pulled in to just under the scalp around them: a flat patch, lit like the scalp, under the locks
  for (let i = 0; i < n; i++) {
    if (!puff[i]) continue;
    const q = [P[i * 3] - ctr[0], P[i * 3 + 1] - ctr[1], P[i * 3 + 2] - ctr[2]];
    const r = Math.hypot(...q);
    const d = q.map((v) => v / r);
    const k = Math.min(r, under(d) - 0.006) / r;
    for (let j = 0; j < 3; j++) {
      P[i * 3 + j] = ctr[j] + q[j] * k;
      N[i * 3 + j] = d[j];
    }
  }
  prim.getAttribute('NORMAL').setArray(N);

  // 2. the band over the head, lifted (radially, from about the middle of the skull) to clear
  //    the hair, easing in from the top of the ear cups
  let cupTop = -Infinity;
  for (let i = 0; i < n; i++) if (isBand(i) && Math.abs(P[i * 3]) > skullX + 0.02) cupTop = Math.max(cupTop, P[i * 3 + 1]);
  const LIFT = 0.024; // metres, at the top of the head
  const bandTop = band.maxY;
  for (let i = 0; i < n; i++) {
    if (!isBand(i)) continue;
    const y = P[i * 3 + 1];
    const w = Math.min(1, Math.max(0, (y - (cupTop - 0.025)) / 0.04));
    if (w <= 0) continue;
    const s = w * w * (3 - 2 * w);
    const q = [P[i * 3] - ctr[0], y - ctr[1], P[i * 3 + 2] - ctr[2]];
    const k = 1 + (s * LIFT) / (bandTop - ctr[1]);
    for (let j = 0; j < 3; j++) P[i * 3 + j] = ctr[j] + q[j] * k;
  }
  posAcc.setArray(P);

  // 3. the pixie cut
  const roots = [];
  const ROOTS = 175;
  for (let k = 0; k < ROOTS; k++) {
    // a Fibonacci sphere, kept where the scalp is (not the face, ears, cups or neck)
    const y = 1 - (2 * (k + 0.5)) / ROOTS;
    const rr = Math.sqrt(1 - y * y);
    const a = k * Math.PI * (3 - Math.sqrt(5));
    const d = [Math.cos(a) * rr, y, Math.sin(a) * rr];
    roots.push(d);
  }
  return buildPixieCut({ roots, ctr, surface, skullX, cupTop, neck, srgb });
}

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Locks of hair over the scalp. Each is a tapered strip with a raised ridge down its middle
 * (a tent in section, so it shades like a lock), walked over the surface along a comb
 * direction: away from a crown at the back of the head, the front swept to her left (+x).
 * Lengths by region: close at the back and sides, choppy on top, a long fringe, nape wisps.
 */
function buildPixieCut({ roots, ctr, surface, skullX, cupTop, neck }) {
  const crown = norm([0, 0.8, -0.6]);
  const LEFT = [1, 0, 0];
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pos = [];
  const idx = [];
  const col = [];
  const ROOT = srgb(0.3, 0.13, 0.5);
  const MID = srgb(0.55, 0.3, 0.86);
  const TIP = srgb(0.8, 0.66, 0.98);
  const shade = (t, ridge) => {
    const c = t < 0.5 ? ROOT.map((v, k) => v + (MID[k] - v) * (t / 0.5)) : MID.map((v, k) => v + (TIP[k] - v) * ((t - 0.5) / 0.5));
    return c.map((v) => v * (ridge ? 1.08 : 0.82));
  };
  // the world point of a direction from the centre, `lift` above the scalp
  const onScalp = (d, lift) => {
    const r = surface(d) + lift;
    return [ctr[0] + d[0] * r, ctr[1] + d[1] * r, ctr[2] + d[2] * r];
  };
  const comb = (d) => {
    // away from the crown, along the surface
    let t = [d[0] * dot(d, crown) - crown[0], d[1] * dot(d, crown) - crown[1], d[2] * dot(d, crown) - crown[2]];
    if (Math.hypot(...t) < 1e-3) t = [0, 0, 1];
    t = norm(t);
    // a whorl at the crown, so the locks there lie over each other instead of parting
    const whorl = smooth(0.8, 0.98, dot(d, crown));
    const turn = norm(cross(crown, d).map((v) => v + 1e-6));
    t = t.map((v, k) => v * (1 - whorl * 0.7) + turn[k] * whorl * 1.4);
    // the fringe sweeps across the forehead to her left
    const sweep = smooth(-0.05, 0.45, d[2]) * smooth(-0.1, 0.35, d[1]);
    t = t.map((v, k) => v + sweep * 1.3 * LEFT[k]);
    t = t.map((v, k) => v - d[k] * dot(t, d));
    return norm(t);
  };
  const scalpOk = (p, d) => {
    if (p[1] < neck[1] + 0.03) return false; // the neck
    if (d[2] > 0.25 && p[1] < neck[1] + 0.205) return false; // the face, below the hairline
    if (Math.abs(p[0]) > skullX - 0.01 && p[1] < cupTop - 0.01 && p[2] > ctr[2] - 0.05 && d[1] < 0.35) return false; // ears and cups
    return true;
  };
  const lock = (d0, len, width, lift0, flick) => {
    const SEG = 4;
    let d = d0;
    const pts = [];
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const lift = lift0 + 0.012 * t + flick * t * t * t;
      const p = onScalp(d, lift);
      if (s > 1 && !scalpOk(p, d) && !(d[2] < 0 && Math.abs(p[0]) < skullX * 0.6 && p[1] < neck[1] + 0.05 && p[1] > neck[1] - 0.02)) break; // nape wisps may reach the neck
      pts.push({ p, d, t });
      // step along the surface
      const step = len / SEG / surface(d);
      const c = comb(d);
      d = norm(d.map((v, k) => v + c[k] * step));
    }
    if (pts.length < 3) return;
    const m = pts.length - 1;
    const base = pos.length / 3;
    for (let s = 0; s <= m; s++) {
      const { p, d, t } = pts[s];
      const tan = norm(s < m ? pts[s + 1].p.map((v, k) => v - p[k]) : p.map((v, k) => v - pts[s - 1].p[k]));
      const side = norm(cross(d, tan));
      const u = s / m;
      const w = width * (s === m ? 0 : Math.pow(1 - u, 0.7) * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, u * 2.5))));
      const ridge = 0.0045 * (1 - u * 0.6);
      const sink = 0.003;
      pos.push(...p.map((v, k) => v - side[k] * w - d[k] * sink));
      pos.push(...p.map((v, k) => v + d[k] * ridge));
      pos.push(...p.map((v, k) => v + side[k] * w - d[k] * sink));
      col.push(shade(u, false), shade(u, true), shade(u, false));
      if (s) {
        const a = base + (s - 1) * 3;
        const b = base + s * 3;
        idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
      }
    }
  };
  // the crown itself: a few locks fanning out of it, lying over the parting the roots below leave
  {
    const a = norm(cross(crown, [1, 0, 0]));
    const b = cross(crown, a);
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2;
      roots.push(norm(crown.map((v, i) => v + 0.12 * (Math.cos(ang) * a[i] + Math.sin(ang) * b[i]))));
    }
  }
  for (const d of roots) {
    const p0 = onScalp(d, 0);
    if (!scalpOk(p0, d)) continue;
    const top = smooth(0.35, 0.8, d[1]);
    const front = smooth(0.1, 0.5, d[2]) * smooth(-0.1, 0.3, d[1]);
    const nape = smooth(-0.1, -0.45, d[1]) * smooth(0, -0.4, d[2]);
    const j = 0.8 + rnd() * 0.4;
    const len = (0.045 + 0.035 * top + 0.05 * front + 0.02 * nape) * j;
    const width = (0.019 + 0.006 * top + 0.004 * front) * (0.85 + rnd() * 0.3);
    const lift0 = 0.002 + 0.004 * rnd() + 0.004 * top;
    const flick = 0.002 + 0.012 * top * rnd() + 0.012 * nape + 0.003 * rnd();
    lock(d, len, width, lift0, flick);
  }
  return { geo: { pos: new Float32Array(pos), idx: new Uint16Array(idx) }, col };
}
