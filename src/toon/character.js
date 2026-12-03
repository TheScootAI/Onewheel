// The Pixar style's riders (docs/features/style-pixar.md): every character redrawn as a stylised figure
// with a big round head, big eyes, tousled hair or a chunky helmet, a pear of a body, fat limbs and
// oversized hands and shoes. Built in code from src/toon/kit.js shapes, coloured on the vertices.
//
// A ToonSkin stands where a rigged character (rider/skin.js Skin) does: it has `object`, `dims` and
// `apply(J, head, feet)`, so the pose solver, the idle motion, the goofy stance, the ragdoll and the
// physics are the ones the game has. Its proportions (`dims`) are the mannequin's: the joints the solver
// and the ragdoll work with are where they were for it; only what is hung on them is new.

import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, lathe, tube, chunk, join, paint, place, rgb, mixRgb, mulRgb } from './kit.js';

const DIMS = {
  thigh: 0.45, shin: 0.45, upper: 0.3, fore: 0.27, ankleH: 0.1, chestLen: 0.3, neckLen: 0.51, headLen: 0.155,
  hip: [0.1, -0.03, 0], sh: [0.178, -0.075, 0],
};
const K = 0.82; // every colour's exposure: the game's light is strong, a pure white would bloom
const col = (hex) => {
  const c = rgb(hex);
  return mulRgb(c, Math.min(K, 0.46 / Math.max(c[0], c[1], c[2], 1e-3))); // (and nothing brighter than a light grey: white cloth glows)
};

/**
 * Who wears what. skin / hair / eye colours; `head`: what is on it; `top`: [colour, stripe colour or
 * null, sleeves 'long' | 'short']; `legs`: [colour, 'shorts' | 'long']; pads, socks, shoes; `plate`: a
 * race number on the LEFT thigh; `extras`: small things only this one has.
 */
export const CAST = {
  rootbeer: { skin: '#e2a27a', hair: '#b9b9b6', eye: '#5b8fd0', head: 'skate', helmet: '#232328', stickers: true, shades: true, beard: '#d9d9d6', top: ['#26262c', null, 'short'], mark: '#9a9ca2', fore: '#1d1d22', strap: '#d42a2a', legs: ['#b4b7bc', 'shorts'], pads: '#1c1c20', socks: '#f2f2ee', shoes: ['#24345e', '#f2f2ee'], plate: '51' },
  howlau: { skin: '#d79c68', hair: '#17171a', eye: '#4a3020', head: 'skate', helmet: '#5d636b', top: ['#7b838c', null, 'long'], collar: true, mark: '#e8c23a', legs: ['#1f2a48', 'shorts'], pads: '#1c1c20', socks: '#1c1c20', shoes: ['#e9e9e4', '#c9c9c4'], plate: '59' },
  michelle: { skin: '#8f5a3a', hair: '#2a1712', eye: '#3a2416', head: 'puffs', top: ['#e2572e', '#2a2230', 'short'], legs: ['#f2c81e', 'long'], shoes: ['#f2f2ee', '#e2572e'], lashes: true },
  trooper: { skin: '#cdb48c', hair: '#cdb48c', eye: '#ffb14a', head: 'robot', helmet: '#cdb48c', glow: '#ffb14a', top: ['#cdb48c', '#4a4336', 'long'], legs: ['#b9a078', 'long'], joints: '#4a4336', pads: '#4a4336', shoes: ['#4a4336', '#cdb48c'] }, // (a sand-coloured armoured suit)
  gent: { skin: '#f0c09a', hair: '#5a3a22', eye: '#4a6a8a', head: 'bowler', helmet: '#2c2622', tash: '#5a3a22', top: ['#d8a08a', null, 'long'], bow: '#8a2f2a', legs: ['#c99480', 'long'], shoes: ['#5a3620', '#3a2416'] },
  bolt: { skin: '#eef1f4', hair: '#eef1f4', eye: '#35c8ff', head: 'robot', helmet: '#eef1f4', glow: '#35c8ff', top: ['#eef1f4', '#1e90ff', 'long'], legs: ['#e4e8ec', 'long'], joints: '#1e90ff', shoes: ['#eef1f4', '#1e90ff'] },
  ranger: { skin: '#e2a87c', hair: '#6a4426', eye: '#4a6a3a', head: 'campaign', helmet: '#b48f58', top: ['#c8302a', '#3a2020', 'long'], legs: ['#b9a070', 'long'], shoes: ['#6a4426', '#4a2e1a'], pack: ['#c89a2e', '#2f6fc8'] },
  pixie: { skin: '#8f5a3a', hair: '#9b59ff', eye: '#35b89a', head: 'pixie', glasses: '#7ee8c4', phones: '#7ee8c4', top: ['#f4f4f0', null, 'short'], legs: ['#ff3f9a', 'long'], pads: '#f4f4f0', shoes: ['#f4f4f0', '#7ee8c4'], lashes: true },
  mannequin: { skin: '#e6caa2', hair: '#e6caa2', eye: '#3a3a40', head: 'skate', helmet: '#ecebe4', top: ['#d2561e', null, 'long'], hood: true, legs: ['#353f58', 'long'], shoes: ['#2a2a2e', '#e9e6dc'], pack: ['#2a2e34', null] },
};

/** A limb of unit length along +y (the instance stretches it): radius r0 at the root, r1 at the end. */
function limb(r0, r1, paintFn, seg = 10, cuts = []) {
  // (a pair of rings at each `cut`, so a colour changes on a line, not across a long face)
  const ys = [0.03, 0.5, 0.97, ...cuts.flatMap((c) => [c - 0.006, c + 0.006])].sort((a, b) => a - b);
  const rad = (y) => (r0 + (r1 - r0) * y) * (1 + 0.16 * Math.sin(Math.PI * y));
  const g = lathe([[r0 * 0.6, -0.02], ...ys.map((y) => [rad(y), y]), [r1 * 0.6, 1.02]], seg);
  return paint(g, paintFn);
}

/** A race plate: yellow, a checkered edge, a white panel, the number in black. */
function plateTexture(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd21f';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#151515';
  for (let i = 0; i < 8; i++) if (i % 2) (g.fillRect(i * 16, 0, 16, 12), g.fillRect((i - 1) * 16, 116, 16, 12));
  g.fillStyle = '#ffffff';
  g.fillRect(12, 22, 104, 84);
  g.fillStyle = '#151515';
  g.font = '900 78px Arial, Helvetica, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const DEG = Math.PI / 180;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Hair as ONE smooth shell on the skull (the owner: "some of the chararacters hair on the back is just like
 * three clumps. Need to fix that, it looks weird"): a grid wrapped round the back of the head, `half`
 * radians either side of the nape (PI: all the way round, a cap), from the latitude `top` (PI / 2: the crown;
 * lower: where a hat sits, the shell ends under it) down to the hairline `line(phi)`, a latitude for each
 * azimuth (phi 0 is the nape, +-PI the brow). The last row tucks into the scalp, so the hairline is a clean
 * edge of the mesh, never a facet's zigzag. `thick` is the hair's depth in skull radii, `bulge` the extra at
 * the back of the head, `wave` a tousle. Symmetric left to right (a goofy rider's head is the same head).
 */
export function hairShell(R, at, { half = Math.PI, top = Math.PI / 2, line, thick = 0.06, bulge = 0.5, wave = 0, cols = 20, rows = 6, color }) {
  const pos = [];
  const rgbs = [];
  const idx = [];
  const full = half >= Math.PI - 1e-6;
  for (let j = 0; j <= cols; j++) {
    const phi = -half + (2 * half * j) / cols;
    const a = Math.abs(phi);
    const lb = Math.min(top, line(a));
    const back = Math.max(0, Math.cos(phi));
    const edge = full ? 1 : 1 - 0.85 * ss(half - 28 * DEG, half, a); // (an open shell thins out to its ends)
    for (let i = 0; i <= rows + 1; i++) {
      const v = Math.min(1, i / rows);
      const lat = top + (lb - top) * v;
      let r = 1 + thick * edge * (1 + bulge * back * Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 2 + wave * Math.cos(a * 7 + 1.3) * Math.sin(v * 5 + a * 2));
      if (i === rows) r = 1 + (r - 1) * 0.72; // a rounded lip,
      if (i === rows + 1) r = 0.955; // then under the scalp
      const cl = Math.cos(lat);
      pos.push(at[0] + R * 0.97 * r * cl * Math.sin(phi), at[1] + R * r * Math.sin(lat), at[2] - R * 0.98 * r * cl * Math.cos(phi));
      rgbs.push(...color(v, back));
      if (j < cols && i <= rows) {
        const k = j * (rows + 2) + i;
        idx.push(k, k + rows + 2, k + 1, k + 1, k + rows + 2, k + rows + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgbs, 3));
  g.setIndex(idx);
  const out = mergeVertices(g, 1e-5); // (the crown's fan and a cap's seam at the brow become one)
  out.computeVertexNormals();
  return out;
}

/** The head, local +z the face, origin the head joint (the base of the skull). */
export function headGeometry(C) {
  const skin = col(C.skin);
  const hair = col(C.hair);
  const parts = [];
  const R = 0.235; // the skull: more than twice the mannequin's
  const cy = 0.12;
  const robot = C.head === 'robot';
  // skull, with rosy cheeks painted in
  const skull = blob({ r: [R * 0.97, R, R * 0.98], at: [0, cy, 0.01], detail: 2 });
  paint(skull, (x, y, z) => {
    if (robot) return skin;
    const cheek = Math.max(0, 1 - Math.hypot(Math.abs(x) - 0.115, y - (cy - 0.055), z - 0.185) / 0.07);
    let c = mixRgb(skin, mulRgb(col('#ff7a6a'), 1), cheek * 0.45);
    if (C.beard && y < cy - 0.085 - 0.6 * Math.max(0, z - 0.1) + 0.05 * Math.abs(x) / 0.2 && z > -0.03) c = mixRgb(c, col(C.beard), 0.9); // round the jaw, under the smile
    return c;
  });
  parts.push(skull);
  if (!robot) {
    // ears, a button nose
    for (const s of [-1, 1]) parts.push(paint(blob({ r: [0.03, 0.045, 0.035], at: [s * R * 0.96, cy - 0.01, 0], detail: 1 }), () => mulRgb(skin, 0.92)));
    parts.push(paint(blob({ r: [0.03, 0.026, 0.03], at: [0, cy - 0.04, R * 0.98 + 0.014], detail: 1 }), () => mixRgb(skin, col('#ff8a70'), 0.25)));
    // big eyes: white, a coloured iris, a pupil, a spark of light
    for (const s of [-1, 1]) {
      const ex = s * 0.085;
      const ey = cy + 0.025;
      const ez = 0.205;
      parts.push(paint(blob({ r: [0.054, 0.06, 0.03], at: [ex, ey, ez], detail: 2 }), () => [0.8, 0.8, 0.78]));
      parts.push(paint(blob({ r: [0.03, 0.034, 0.012], at: [ex - s * 0.006, ey - 0.004, ez + 0.027], detail: 1 }), () => mulRgb(rgb(C.eye), 1.3)));
      parts.push(paint(blob({ r: [0.014, 0.017, 0.008], at: [ex - s * 0.006, ey - 0.004, ez + 0.036], detail: 0 }), () => [0.01, 0.01, 0.012]));
      parts.push(paint(blob({ r: 0.008, at: [ex - s * 0.006 + 0.012, ey + 0.012, ez + 0.042], detail: 0 }), () => [1.6, 1.6, 1.6]));
      // a brow (and lashes: a darker, longer one hugging the eye)
      const bc = C.beard ? col(C.beard) : mulRgb(hair, C.head === 'pixie' ? 0.6 : 0.8);
      parts.push(paint(tube([[ex - 0.04, ey + 0.068, ez + 0.012, 0.009], [ex, ey + 0.082, ez + 0.022, 0.011], [ex + 0.04, ey + 0.07, ez + 0.012, 0.008]], 5), () => bc));
      if (C.lashes) parts.push(paint(tube([[ex + s * 0.03, ey + 0.05, ez + 0.02, 0.006], [ex + s * 0.058, ey + 0.056, ez + 0.005, 0.004]], 4), () => [0.02, 0.02, 0.02]));
    }
    // a smile
    parts.push(paint(tube([[-0.06, cy - 0.09, 0.192, 0.008], [0, cy - 0.115, 0.207, 0.011], [0.06, cy - 0.09, 0.192, 0.008]], 5), () => col('#8a2f2a')));
    if (C.tash) parts.push(paint(tube([[-0.1, cy - 0.055, 0.18, 0.008], [-0.045, cy - 0.072, 0.218, 0.022], [0, cy - 0.062, 0.228, 0.016], [0.045, cy - 0.072, 0.218, 0.022], [0.1, cy - 0.055, 0.18, 0.008]], 6), () => col(C.tash)));
  } else {
    // a robot: a glowing visor band and two antenna nubs
    parts.push(paint(blob({ r: [0.17, 0.055, 0.07], at: [0, cy + 0.03, R * 0.8], detail: 1 }), () => mulRgb(rgb(C.glow), 2.6)));
    for (const s of [-1, 1]) parts.push(paint(blob({ r: [0.03, 0.05, 0.05], at: [s * R, cy, 0], detail: 1 }), () => col(C.joints)));
  }

  // --- what is on the head
  const dome = (r, colr, from = 0.02, squash = 1, at = [0, cy, 0]) => {
    // a cap of a sphere: everything above `from` (in radii above the centre)
    const g = blob({ r: [r, r * squash, r * 1.03], at: [at[0], at[1], at[2]], detail: 2 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < at[1] + from * r) p.setY(i, at[1] + from * r - (at[1] + from * r - p.getY(i)) * 0.06);
    g.computeVertexNormals();
    return paint(g, typeof colr === 'function' ? colr : () => colr);
  };
  const tuft = (x, y, z, r, c = hair, s = 1) => parts.push(paint(blob({ r: [r, r * 0.8, r * 1.1], at: [x, y, z], detail: 1, lump: 0.25, seed: Math.round(x * 97 + z * 61 + 9) }), () => mulRgb(c, s)));
  // hair's own shade: a little darker down the back of the head, towards the hairline
  const shade = (c = hair) => (v, back) => mulRgb(c, 1 - 0.2 * v * v * back);
  /** A hairline: `nape` at the back, `side` over the ears, (an open shell's) up to `top` at its ends. */
  const hairline = (nape, side, { top = side, half = Math.PI, points = 0 } = {}) => (a) =>
    (nape + points * Math.abs(Math.sin(a * 5.5)) * Math.max(0, Math.cos(a))) * (1 - ss(38 * DEG, 76 * DEG, a)) + side * ss(38 * DEG, 76 * DEG, a) + (top - side) * ss(half - 20 * DEG, half, a);
  const fringe = (top, half, { nape = -40 * DEG, side = 9 * DEG, thick = 0.07, bulge = 0.5, wave = 0.12, c = hair } = {}) => {
    // hair showing under a brim: tousled clumps across the brow, and ONE mass round the back of the head
    // from under the hat down to the nape
    for (const [x, y, z, r] of [[-0.12, 0.085, 0.15, 0.055], [-0.04, 0.1, 0.19, 0.06], [0.06, 0.095, 0.185, 0.055], [0.135, 0.08, 0.13, 0.05]]) tuft(x, cy + y, z, r, c);
    parts.push(hairShell(R, [0, cy, 0.01], { half, top, line: hairline(nape, Math.min(side, top), { top, half }), thick, bulge, wave, cols: 16, rows: 5, color: shade(c) }));
  };
  if (C.head === 'skate' || C.head === 'army') {
    const hc = col(C.helmet);
    const stick = [col('#ff5a3c'), col('#ffd21f'), col('#35c8ff'), col('#8fdc2a'), col('#f4f4f0'), col('#ff3f9a')];
    parts.push(dome(R * 1.17, (x, y, z) => {
      if (C.stickers) {
        // stickers: round patches of colour scattered over the shell
        const u = Math.atan2(z, x) * 2.2;
        const w = y * 28;
        const cell = Math.floor(u) * 7 + Math.floor(w) * 3;
        if (Math.hypot((u % 1 + 1) % 1 - 0.5, (w % 1 + 1) % 1 - 0.5) < 0.24 && ((cell % 3) + 3) % 3 === 0) return stick[((cell % 6) + 6) % 6]; // (a black helmet with stickers on it, not a coloured one)
      }
      return mulRgb(hc, 0.85 + 0.6 * Math.max(0, y - cy) / R);
    }, C.head === 'army' ? 0.1 : 0.16, C.head === 'army' ? 0.92 : 1));
    // a brim (the army one runs all round)
    if (C.head === 'army') parts.push(paint(lathe([[R * 1.1, cy + 0.02], [R * 1.34, cy + 0.0], [R * 1.3, cy + 0.03], [R * 1.1, cy + 0.045]], 14), () => mulRgb(hc, 0.85)));
    else parts.push(paint(place(chunk(0.26, 0.03, 0.1, 0.014), { rot: [0.12, 0, 0], at: [0, cy + 0.07, R * 1.1] }), () => mulRgb(hc, 0.8)));
    if (C.shades) {
      // sunglasses, pushed up on the helmet's front
      parts.push(paint(place(chunk(0.24, 0.05, 0.03, 0.012), { rot: [-0.5, 0, 0], at: [0, cy + 0.14, R * 1.05] }), () => [0.02, 0.022, 0.03]));
    }
    // chin strap
    parts.push(paint(tube([[-R * 0.98, cy + 0.02, 0.02, 0.008], [-R * 0.8, cy - 0.12, 0.06, 0.008], [0, cy - R * 1.0, 0.07, 0.008], [R * 0.8, cy - 0.12, 0.06, 0.008], [R * 0.98, cy + 0.02, 0.02, 0.008]], 4), () => [0.03, 0.03, 0.035]));
    if (C.head === 'skate' && C.hair !== C.skin) fringe(15 * DEG, 100 * DEG, { nape: -36 * DEG, side: 9 * DEG, thick: 0.065 }); // (it starts inside the helmet)
  } else if (C.head === 'bowler') {
    const hc = col(C.helmet);
    parts.push(dome(R * 1.02, () => hc, 0.42, 1.08));
    parts.push(paint(lathe([[R * 0.98, cy + 0.085], [R * 1.42, cy + 0.07], [R * 1.46, cy + 0.085], [R * 1.4, cy + 0.1], [R * 0.98, cy + 0.11]], 16), () => mulRgb(hc, 0.9)));
    parts.push(paint(lathe([[R * 1.03, cy + 0.1], [R * 1.03, cy + 0.125]], 16), () => col('#8a2f2a')));
    fringe(21 * DEG, 122 * DEG, { nape: -40 * DEG, side: 9 * DEG, thick: 0.06, bulge: 0.7, wave: 0.06 }); // (neat, up to the brim)
  } else if (C.head === 'campaign') {
    const hc = col(C.helmet);
    // a campaign hat: a wide flat brim, a tall pinched crown, a dark band
    parts.push(paint(lathe([[0, cy + 0.1], [R * 1.75, cy + 0.085], [R * 1.78, cy + 0.1], [R * 1.72, cy + 0.112], [R * 0.95, cy + 0.12], [R * 0.86, cy + 0.2], [R * 0.6, cy + 0.27], [R * 0.2, cy + 0.26], [0, cy + 0.235]], 16, { wave: (th, k) => (k >= 5 && k <= 6 ? 1 - 0.12 * Math.abs(Math.cos(th * 2)) : 1) }), (x, y) => (y > cy + 0.118 && y < cy + 0.15 ? col('#5a3620') : hc)));
    fringe(24 * DEG, 122 * DEG, { nape: -47 * DEG, side: 4 * DEG, thick: 0.085, bulge: 0.6, wave: 0.2 }); // (shaggier, over the collar)
  } else if (C.head === 'puffs') {
    // a cap of tight curls and two big puffs
    parts.push(hairShell(R, [0, cy, 0], { line: hairline(-40 * DEG, 14.5 * DEG), thick: 0.06, bulge: 0.35, wave: 0.1, cols: 24, rows: 6, color: shade() })); // (down to the nape: the back of her head was bare)
    for (const s of [-1, 1]) {
      parts.push(paint(blob({ r: 0.115, at: [s * 0.2, cy + 0.21, -0.03], detail: 2, lump: 0.22, seed: 5 + s }), (x, y, z, nx, ny) => mulRgb(hair, 0.9 + 0.5 * Math.max(0, ny))));
      parts.push(paint(blob({ r: [0.03, 0.02, 0.03], at: [s * 0.15, cy + 0.15, -0.02], detail: 0 }), () => col('#e0457e')));
    }
    tuft(-0.06, cy + 0.125, 0.18, 0.055);
    tuft(0.06, cy + 0.13, 0.18, 0.055);
  } else if (C.head === 'pixie') {
    // a spiky pixie cut: a cap and a crown of short spikes swept forward
    parts.push(hairShell(R, [0, cy, 0], { line: hairline(-33 * DEG, 17.5 * DEG, { points: 9 * DEG }), thick: 0.05, bulge: 0.5, wave: 0.12, cols: 32, rows: 5, color: shade() })); // (cropped to points at the nape)
    const spikes = [[-0.12, 0.13, 0.08, -0.5], [-0.05, 0.19, 0.1, -0.2], [0.04, 0.2, 0.09, 0.15], [0.12, 0.14, 0.07, 0.5], [-0.09, 0.2, -0.02, -0.4], [0.02, 0.24, -0.02, 0], [0.11, 0.2, -0.04, 0.4], [-0.06, 0.18, -0.12, -0.2], [0.07, 0.18, -0.12, 0.3], [0, 0.11, 0.16, 0]];
    for (const sp of spikes) for (let k = 0; k < 3; k++) sp[k] *= 1.22;
    for (const [x, y, z, lean] of spikes) parts.push(paint(tube([[x, cy + y - 0.05, z, 0.04], [x + lean * 0.05, cy + y + 0.02, z + 0.02, 0.022], [x + lean * 0.09, cy + y + 0.07, z + 0.05, 0.004]], 5, { cap: 0.2 }), (px, py) => mulRgb(hair, 0.85 + 4 * Math.max(0, py - cy - y))));
  }
  if (C.glasses) {
    const gc = col(C.glasses);
    for (const s of [-1, 1]) parts.push(paint(lathe([[0.056, 0], [0.07, 0.004], [0.07, 0.016], [0.056, 0.02]], 10), () => gc).rotateX(Math.PI / 2).translate(s * 0.085, cy + 0.025, 0.222));
    parts.push(paint(tube([[-0.02, cy + 0.03, 0.242, 0.006], [0.02, cy + 0.03, 0.242, 0.006]], 4), () => gc));
  }
  if (C.phones) {
    const pc = col(C.phones);
    parts.push(paint(tube([[-R * 1.02, cy, 0, 0.014], [-R * 0.8, cy + R * 0.85, -0.02, 0.014], [0, cy + R * 1.17, -0.03, 0.016], [R * 0.8, cy + R * 0.85, -0.02, 0.014], [R * 1.02, cy, 0, 0.014]], 5), () => mulRgb(pc, 0.8)));
    for (const s of [-1, 1]) parts.push(paint(blob({ r: [0.035, 0.065, 0.06], at: [s * R * 1.05, cy - 0.01, 0], detail: 1 }), () => pc));
  }
  return join(parts);
}

/** The body from the pelvis up, local +y the spine, +z the chest: a soft pear with painted stripes. */
function torsoGeometry(C) {
  const top = col(C.top[0]);
  const stripe = C.top[1] ? col(C.top[1]) : null;
  const parts = [];
  const key = [[0.14, -0.03], [0.168, 0.03], [0.178, 0.13], [0.17, 0.26], [0.172, 0.36], [0.158, 0.44], [0.11, 0.495], [0.06, 0.52]];
  const prof = [[0, -0.03]];
  // (a ring every 2 cm, so the stripes are bands with clean edges)
  for (let y = -0.03; y <= 0.5201; y += 0.0196) {
    let k = 0;
    while (k < key.length - 2 && key[k + 1][1] < y) k++;
    const f = Math.min(1, Math.max(0, (y - key[k][1]) / (key[k + 1][1] - key[k][1])));
    prof.push([key[k][0] + (key[k + 1][0] - key[k][0]) * f, y]);
  }
  prof.push([0, 0.525]);
  const g = lathe(prof, 14);
  g.scale(1.28, 1, 0.9);
  paint(g, (x, y, z) => {
    if (stripe && Math.floor((y + 0.03) / 0.0392) % 2 === 1 && y > 0.02 && y < 0.46) return stripe;
    if (C.mark && z > 0.1 && Math.hypot(x, y - 0.33) < 0.062) return col(C.mark);
    return top;
  });
  parts.push(g);
  if (C.hood) parts.push(paint(blob({ r: [0.13, 0.075, 0.1], at: [0, 0.5, -0.09], detail: 1 }), () => mulRgb(top, 0.9)));
  if (C.collar) parts.push(paint(lathe([[0.075, 0.49], [0.085, 0.5], [0.082, 0.55], [0.07, 0.555]], 10), () => mulRgb(top, 0.85)));
  if (C.bow) for (const s of [-1, 1]) parts.push(paint(blob({ r: [0.04, 0.028, 0.02], at: [s * 0.04, 0.475, 0.115], detail: 0 }), () => col(C.bow)));
  if (C.pack) {
    parts.push(paint(blob({ r: [0.14, 0.17, 0.085], at: [0, 0.27, -0.17], detail: 1, lump: 0.08, seed: 3 }), () => col(C.pack[0])));
    if (C.pack[1]) parts.push(paint(tube([[-0.16, 0.47, -0.17, 0.05], [0.16, 0.47, -0.17, 0.05]], 8), (x) => (Math.abs(Math.abs(x) - 0.1) < 0.012 ? col('#f4f4f0') : col(C.pack[1]))));
  }
  return join(parts);
}

/** A chunky shoe, local +z the toes, origin on the sole under the ankle. */
function shoeGeometry(C) {
  const up = col(C.shoes[0]);
  const trim = col(C.shoes[1]);
  const body = blob({ r: [0.072, 0.07, 0.165], at: [0, 0.062, 0.045], detail: 2, flatBase: 0.75 });
  paint(body, (x, y, z) => (y < 0.032 ? trim : z > 0.14 && y < 0.075 ? trim : up));
  const cuff = paint(lathe([[0.058, 0.07], [0.068, 0.1], [0.062, 0.14], [0.045, 0.145]], 10), () => mulRgb(up, 0.85)).translate(0, 0, -0.03);
  return join([body, cuff]).scale(1.18, 1.12, 1.12);
}

/** A mitten of a hand, local +y along the forearm's line. */
function handGeometry(c) {
  return join([paint(blob({ r: [0.062, 0.082, 0.05], at: [0, 0.05, 0], detail: 1 }), () => c), paint(blob({ r: [0.025, 0.042, 0.025], at: [0.055, 0.04, 0.015], detail: 1 }), () => c)]);
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _mid = new THREE.Vector3();
/** Stretch a unit limb from a to b, its +z turned toward `hint` (a point the limb bends to): pads face the right way. */
function stretch(mesh, a, b, hint) {
  _y.subVectors(b, a);
  const len = _y.length() || 1e-4;
  _y.multiplyScalar(1 / len);
  _z.copy(hint).addScaledVector(_y, -hint.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z);
  mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  mesh.position.copy(a);
  mesh.scale.set(1, len, 1);
}
function orient(obj, origin, xAxis, yAxis, zAxis) {
  obj.quaternion.setFromRotationMatrix(_m.makeBasis(xAxis, yAxis, zAxis));
  obj.position.copy(origin);
}

export class ToonSkin {
  /** @param name a key of CAST (anything else is drawn as the mannequin) */
  constructor(name) {
    const C = CAST[name] || CAST.mannequin;
    this.name = name;
    this.dims = DIMS;
    this.object = new THREE.Group();
    this.object.name = 'toon-' + name;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // One draw call a rider: every part's geometry goes into one skinned mesh, each part rigid on a bone of
    // its own (13 of them). `apply` moves, turns and stretches the bones as it would separate meshes.
    const geos = [];
    const bones = [];
    const add = (geo) => {
      const b = new THREE.Bone();
      this.object.add(b);
      geos.push(geo);
      bones.push(b);
      return b;
    };
    // a ball or a hand baked onto a limb that is stretched to `len`: squashed first, so it comes out round
    const onLimb = (geo, len, at = 0) => geo.scale(1, 1 / len, 1).translate(0, at, 0);
    const skin = col(C.skin);
    const top = col(C.top[0]);
    const stripe = C.top[1] ? col(C.top[1]) : null;
    const legs = col(C.legs[0]);
    const pads = C.pads ? col(C.pads) : null;
    const joints = C.joints ? (C.glow === C.joints || name === 'bolt' ? mulRgb(rgb(C.joints), 1.3) : col(C.joints)) : null;
    const shorts = C.legs[1] === 'shorts';
    const short = C.top[2] === 'short';
    const sleeve = (y) => (stripe && Math.floor(y * 4.17 + 0.92) % 2 === 1 ? stripe : top); // (bands change at the limb's cuts)

    const pair = (make) => [0, 1].map(() => add(make()));
    this.m = {
      // thigh: shorts stop above the knee
      thigh: pair(() => limb(0.118, 0.098, (x, y) => (shorts && y > 0.72 ? skin : legs), 10, shorts ? [0.72] : [])),
      // shin: a knee pad's cup on the front of its top, a sock at the bottom
      shin: pair(() => join([limb(0.096, 0.076, (x, y, z) => (pads && y < 0.3 ? pads : C.socks && y > 0.78 ? col(C.socks) : shorts ? skin : legs), 10, [0.3, 0.78]), onLimb(paint(blob({ r: 0.105, detail: 1 }), () => joints || pads || (shorts ? skin : legs)), DIMS.shin)])),
      upper: pair(() => join([limb(0.082, 0.07, (x, y) => (short && y > 0.55 ? skin : sleeve(y)), 10, short ? [0.55] : stripe ? [0.02, 0.26, 0.5, 0.74] : []), onLimb(paint(blob({ r: 0.09, detail: 1 }), () => joints || top), DIMS.upper)])),
      fore: pair(() => join([limb(0.07, 0.06, (x, y) => (C.fore ? (C.strap && y > 0.82 ? col(C.strap) : col(C.fore)) : short ? skin : y > 0.88 ? mulRgb(top, 0.8) : sleeve(y + 0.96)), 10, C.fore ? [0.82] : short ? [] : stripe ? [0.02, 0.26, 0.5, 0.74, 0.88] : [0.88]), onLimb(paint(blob({ r: 0.074, detail: 1 }), () => joints || (C.fore ? col(C.fore) : short ? skin : top)), DIMS.fore), onLimb(handGeometry(C.head === 'robot' ? col(C.top[0]) : C.fore ? col(C.fore) : skin), DIMS.fore, 1)])),
      foot: pair(() => shoeGeometry(C)),
      hips: add(paint(blob({ r: [0.215, 0.14, 0.165], detail: 1 }), () => legs)),
      torso: add(join([torsoGeometry(C), paint(tube([[0, 0.49, 0, 0.055], [0, 0.72, 0.01, 0.05]], 8, { cap: 0 }), () => (C.head === 'robot' ? col(C.joints) : skin))])), // (and the neck)
      head: add(headGeometry(C)),
    };
    if (C.plate) {
      // the race plate on the LEFT thigh's front, bent round it (in the limb's unit space: it stretches with the thigh)
      const g = new THREE.PlaneGeometry(0.13, 0.3, 4, 1);
      const p = g.attributes.position;
      // (the thigh's +y runs hip to knee: the quad is turned half round so the number reads the right way up)
      for (let i = 0; i < p.count; i++) p.setXYZ(i, -p.getX(i), 0.42 - p.getY(i), 0.125 - p.getX(i) * p.getX(i) * 4.2);
      g.computeVertexNormals();
      const plate = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: plateTexture(C.plate) }));
      plate.frustumCulled = false;
      this.m.thigh[0].add(plate);
    }
    const g = join(geos);
    const n = g.attributes.position.count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    let v = 0;
    geos.forEach((part, k) => {
      for (let e = v + part.attributes.position.count; v < e; v++) {
        si[v * 4] = k;
        sw[v * 4] = 1;
      }
    });
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.object.add(mesh);
    this.object.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
  }

  /**
   * Hang the parts on the solved joints (rider.js `_place` for the mannequin, with limbs turned so knees and
   * elbows face the way they bend). Everything is in the space of this.object's parent.
   */
  apply(J, head, feet) {
    const M = this.m;
    const L = ['L', 'R'];
    for (let i = 0; i < 2; i++) {
      const s = L[i];
      const hip = J['hip' + s];
      const knee = J['knee' + s];
      const ank = J['ank' + s];
      // the front of a leg is the way the knee points; of an arm, away from where the elbow points
      _mid.addVectors(hip, ank).multiplyScalar(-0.5).add(knee);
      if (_mid.lengthSq() < 1e-6) _mid.copy(J.rP).cross(J.spine).negate();
      stretch(M.thigh[i], hip, knee, _mid);
      stretch(M.shin[i], knee, ank, _mid);
      const sh = J['sh' + s];
      const el = J['el' + s];
      const ha = J['ha' + s];
      _mid.addVectors(sh, ha).multiplyScalar(0.5).sub(el);
      if (_mid.lengthSq() < 1e-6) _mid.set(0, 0, 1);
      stretch(M.upper[i], sh, el, _mid);
      stretch(M.fore[i], el, ha, _mid);
      M.foot[i].quaternion.copy(feet[i]);
      M.foot[i].position.copy(ank).addScaledVector(_y.set(0, 1, 0).applyQuaternion(feet[i]), -this.dims.ankleH);
    }
    _z.copy(J.rP).cross(J.spine).normalize().negate();
    _x.copy(J.spine).cross(_z).normalize();
    orient(M.hips, J.pelvis, _x, J.spine, _z);
    _z.copy(J.rC).cross(J.spine).normalize().negate();
    _x.copy(J.spine).cross(_z).normalize();
    orient(M.torso, J.pelvis, _x, J.spine, _z);
    _x.crossVectors(head.y, head.z);
    orient(M.head, J.head, _x, head.y, head.z);
  }
}

/** A character for a body. Every call makes its own (rider/skin.js disposeSkin frees it). */
export const toonSkin = (name) => new ToonSkin(name);
