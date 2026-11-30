// "HowLau": a friend of the owner's, dressed from a photo of him on his board. Built from the
// Ready Player Me sample character (examples/models/gltf/readyplayer.me.glb in the three.js
// repository, the same source as Gent, Rootbeer and Ranger). Used by tools/build_riders.mjs.
//
// The outfit, the gear and the build come from the photo; the face is the base model's, with
// its own smile baked in, rounder cheeks and black hair. What he wears:
//   a matte charcoal skate helmet with vent holes, a small red emblem and a red chin strap;
//   a charcoal heathered long-sleeve quarter-zip with a stand collar, a small red crest and a
//   white wordmark on the left chest;
//   navy cargo shorts to just above the knee with a yellow and black checkered race plate,
//   number 59, on the LEFT thigh (where it is in the photo: the same side as the watch);
//   black elbow guards and knee pads (pad, hard cap, two straps), a black watch and a ring
//   on the left hand; black crew socks with a grey cuff, dark navy shoes.
//
// The pullover and the hard gear are MODELLED IN BLENDER: tools/rider_howlau_blender.py writes
// tools/data/howlau_parts.json (committed, so this step needs no Blender). The base's top is a
// blazer over a waistcoat and a bow tie; the pullover is a new shell made from its outline, a
// little stockier, with UVs of its own (nothing mirrored). This step swaps it in, paints it and
// adds the gear as ONE mesh with vertex colours.
//
// The model has no legs under its trousers (the body mesh stops at the hips and starts again
// at the ankles), so below the shorts the trouser legs ARE the shins: narrowed to a calf and
// repainted as knee-pad sleeve, bare skin (the base's own skin colour) and sock.
//
// The model stands in an A-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import fs from 'node:fs';
import sharp from 'sharp';
import { kit, neutral, paintThrough, grid, srgb, surfaceOf, ribbon, rayHit, alongArm, armWeight } from './rider_kit.mjs';

const PARTS = JSON.parse(fs.readFileSync(new URL('./data/howlau_parts.json', import.meta.url), 'utf8'));

const PLATE_SIDE = 1; // +1: the left thigh (as in the photo), -1: the right
const HEM = 0.645; // shorts hem (the knee joint is at 0.567)
const PAD_LOW = 0.465; // knee-pad sleeve from here up to the hem
const SOCK = 0.3; // crew socks up to here
const SMILE = 0.85; // how much of the base's own "mouthSmile" shape is baked in
const CHEEKS = 0.07; // rounder in the cheeks and jaw
const TAN = [0.98, 0.9, 0.8]; // the base's pink skin warmed (linear factors; head, hands and shins alike)

let seed = 1;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const hash = (a, b) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth 2D value noise, 0..1. */
const noise = (x, y) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * sx;
  const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
};
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Raw RGB pixels of an SVG drawing (paths only: no fonts, so it renders the same anywhere). */
async function svgPixels(svg, w, h) {
  const { data } = await sharp(Buffer.from(svg)).resize(w, h).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}

// The race plate: yellow with a checkered black and yellow border, a big white 59 outlined in black.
const PW = 256;
const PH = 240;
function plateSvg() {
  const Y = '#f2d21c';
  let checks = '';
  const q = 16;
  for (let y = 0; y < PH; y += q) {
    for (let x = 0; x < PW; x += q) {
      const edge = x < 2 * q || x >= PW - 2 * q || y < 2 * q || y >= PH - 2 * q;
      if (edge && ((x / q + y / q) & 1)) checks += `<rect x="${x}" y="${y}" width="${q}" height="${q}" fill="#141414"/>`;
    }
  }
  // the digits as strokes, each in a 64 x 104 box
  const five = 'M58 6 L14 6 L10 48 C22 40 38 39 48 45 C64 54 66 82 56 94 C45 106 20 106 7 94';
  const nine = 'M58 38 C58 18 46 6 33 6 C18 6 7 18 7 36 C7 54 19 64 33 64 C46 64 58 56 58 38 L58 66 C58 92 44 102 31 102 C21 102 13 98 8 92';
  const digit = (d, x) => `<g transform="translate(${x} 66) scale(1.05)"><path d="${d}" fill="none" stroke="#141414" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#ffffff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">
    <rect width="${PW}" height="${PH}" fill="${Y}"/>${checks}
    <rect x="${2 * q + 3}" y="${2 * q + 3}" width="${PW - 4 * q - 6}" height="${PH - 4 * q - 6}" rx="10" fill="${Y}" stroke="#141414" stroke-width="5"/>
    <rect x="${2 * q + 18}" y="${2 * q + 12}" width="${PW - 4 * q - 36}" height="10" rx="4" fill="#141414"/>
    <rect x="${2 * q + 18}" y="${PH - 2 * q - 22}" width="${PW - 4 * q - 36}" height="10" rx="4" fill="#141414"/>
    ${digit(five, 50)}${digit(nine, 136)}
  </svg>`;
}

// The chest mark: a red crest (a plain roundel with a shield outline, nobody's real arms) over a
// white wordmark and a short red rule. Strokes only (no fonts), on a transparent ground.
function crestSvg() {
  const L = {
    J: 'M8 0 V10 Q8 14 4.5 14 Q1.5 14 1 11',
    O: 'M5 0 C0.5 0 0.5 14 5 14 C9.5 14 9.5 0 5 0 Z',
    H: 'M1 0 V14 M9 0 V14 M1 7 H9',
    N: 'M1 14 V0 L9 14 V0',
    S: 'M9 2.6 C8 -0.6 1.4 -0.6 1.4 3.6 C1.4 7 9 7 9 10.6 C9 14.6 1.6 14.6 1 11.4',
  };
  const word = [...'JOHNSON'].map((ch, i) => `<path transform="translate(${i * 12})" d="${L[ch]}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <circle cx="128" cy="78" r="64" fill="#b3262c"/>
    <circle cx="128" cy="78" r="52" fill="none" stroke="#e3b9b6" stroke-width="3"/>
    <circle cx="128" cy="78" r="36" fill="#8f1a20"/>
    <path d="M110 62 H146 V84 Q146 100 128 106 Q110 100 110 84 Z" fill="none" stroke="#e3b9b6" stroke-width="4" stroke-linejoin="round"/>
    <g transform="translate(13 160) scale(2.75)" fill="none" stroke="#f4f4f2" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${word}</g>
    <rect x="58" y="216" width="140" height="12" rx="3" fill="#b3262c"/>
  </svg>`;
}

/** Vertex normals, smooth across vertices that share a position (UV seams split them). */
function weldedNormals(pos, idx) {
  const key = (i) => `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
  const sum = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    const u = b.map((v, k) => v - a[k]);
    const w = c.map((v, k) => v - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const i of [idx[t], idx[t + 1], idx[t + 2]]) {
      const k = key(i);
      if (!sum.has(k)) sum.set(k, [0, 0, 0]);
      const s = sum.get(k);
      for (let q = 0; q < 3; q++) s[q] += n[q];
    }
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) {
    const s = sum.get(key(i)) || [0, 1, 0];
    const l = Math.hypot(...s) || 1;
    out.set(s.map((v) => v / l), i * 3);
  }
  return out;
}

export async function restyleAsHowLau(doc) {
  const K = kit(doc);
  seed = 59;

  // hat (with the hair) and moustache off: clean shaven, short black hair under a helmet
  K.nodeOf('Wolf3D_Headwear').dispose();
  K.nodeOf('Wolf3D_Beard').dispose();

  // 0. the face: the base's own smile baked into the head and the teeth (the game never drives
  //    morph targets, so they go), then a little more cheek and jaw
  for (const name of ['Wolf3D_Head', 'Wolf3D_Teeth', 'EyeLeft', 'EyeRight']) {
    const mesh = K.nodeOf(name).getMesh();
    const names = (mesh.getExtras() || {}).targetNames || [];
    for (const prim of mesh.listPrimitives()) {
      const targets = prim.listTargets();
      const smile = targets[names.indexOf('mouthSmile')];
      if (smile && smile.getAttribute('POSITION')) {
        const D = smile.getAttribute('POSITION').getArray();
        const pos = prim.getAttribute('POSITION');
        const P = Float32Array.from(pos.getArray());
        for (let i = 0; i < P.length; i++) P[i] += D[i] * SMILE;
        pos.setArray(P);
      }
      for (const t of targets) prim.removeTarget(t);
    }
    mesh.setWeights([]).setExtras({});
  }

  const eyeL = K.primOf('EyeLeft').getAttribute('POSITION').getArray();
  let eyeY = 0;
  for (let i = 1; i < eyeL.length; i += 3) eyeY += eyeL[i] / (eyeL.length / 3);
  {
    const pos = K.primOf('Wolf3D_Head').getAttribute('POSITION');
    const P = Float32Array.from(pos.getArray());
    for (let i = 0; i < P.length; i += 3) {
      const t = (P[i + 1] - (eyeY - 0.075)) / 0.05;
      P[i] *= 1 + CHEEKS * Math.exp(-t * t) * smooth((P[i + 2] + 0.02) / 0.05);
    }
    pos.setArray(P);
  }

  // the base's own skin colour (its body texture is one flat colour), for the bare shins
  const bodyMat = K.primOf('Wolf3D_Body').getMaterial();
  bodyMat.setBaseColorFactor(bodyMat.getBaseColorFactor().map((v, k) => v * (TAN[k] ?? 1)));
  const skinRGB = await (async () => {
    const { data } = await sharp(Buffer.from(bodyMat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const f = bodyMat.getBaseColorFactor();
    const m = [0, 0, 0];
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) m[k] += data[i + k] / (data.length / 3);
    return m.map((v, k) => v * f[k]);
  })();

  // 1. the quarter-zip: the Blender-made shell in place of the blazer (same node, same material
  //    slot), then painted: charcoal heather, a dark zip down from the collar, black elbow-guard
  //    sleeves round both elbows
  {
    const prim = K.primOf('Wolf3D_Outfit_Top');
    const T = PARTS.top;
    const pos = Float32Array.from(T.pos, (v) => v * PARTS.unit);
    const idx = Uint16Array.from(T.idx);
    const map = T.joints.map((n) => K.jointIndex(n));
    const n = pos.length / 3;
    const J = new Uint16Array(n * 4);
    const W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += T.w[i * 4 + k];
      for (let k = 0; k < 4; k++) {
        J[i * 4 + k] = map[T.j[i * 4 + k]];
        W[i * 4 + k] = T.w[i * 4 + k] / s;
      }
    }
    for (const s of prim.listSemantics()) prim.setAttribute(s, null);
    prim
      .setAttribute('POSITION', K.accessor('VEC3', pos))
      .setAttribute('NORMAL', K.accessor('VEC3', weldedNormals(pos, idx)))
      .setAttribute('TEXCOORD_0', K.accessor('VEC2', Float32Array.from(T.uv, (v) => v / PARTS.uvUnit)))
      .setAttribute('JOINTS_0', K.accessor('VEC4', J))
      .setAttribute('WEIGHTS_0', K.accessor('VEC4', W))
      .setIndices(K.accessor('SCALAR', idx));

    const S = 1024;
    const img = Buffer.alloc(S * S * 3);
    const DARK = [47, 47, 49]; // the charcoal fibre (neutral: the forest's light already blues it)
    const LIGHT = [142, 142, 143]; // the pale grey fibre
    for (let i = 0; i < S * S; i++) img.set(mix(DARK, LIGHT, 0.4).map(Math.round), i * 3);
    const neckY = K.jointPos('Neck')[1];
    const [sh, el, wr] = ['LeftArm', 'LeftForeArm', 'LeftHand'].map((j) => K.jointPos(j));
    const upper = Math.hypot(...el.map((v, k) => v - sh[k]));
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o, aw) => {
        const ax = Math.abs(x);
        // space-dyed heather: streaks long around the body, short up it
        const along = ax > 0.24 ? ax * 9 : Math.atan2(ax, z + 0.01) * 2.2;
        const h = 0.4 * noise(along * 9, y * 700) + 0.3 * noise(along * 20, y * 1500 + 7) + 0.3 * rnd();
        let c = mix(DARK, LIGHT, Math.min(1, Math.max(0, (h - 0.24) * 1.5)));
        const arm = aw > 0.5 ? alongArm([ax, y, z], sh, el, wr) : null; // by skin weight: the body's side is as near the bone
        const d = arm ? arm.s - upper : 0; // metres past the elbow
        if (arm && d > -0.08 && d < 0.105 && arm.r < 0.13) {
          c = [19, 19, 21].map((v) => v + rnd() * 6); // elbow-guard sleeve: black neoprene
        } else if (ax < 0.0042 && z > 0.03 && y > neckY - 0.17) {
          c = [24, 25, 29]; // the zip
        } else if (ax < 0.011 && z > 0.03 && y > neckY - 0.175) {
          c = c.map((v) => v * 0.72); // its tape
        }
        img[o * 3] = Math.min(255, c[0]);
        img[o * 3 + 1] = Math.min(255, c[1]);
        img[o * 3 + 2] = Math.min(255, c[2]);
      },
      0.06,
      armWeight(doc, prim),
    );
    prim.getMaterial().setBaseColorTexture(await K.texture('pullover', img, S)).setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(true);
  }

  // 2. the shorts, and below them the shins: navy cargo shorts to the hem, a black knee-pad
  //    sleeve, bare skin, black crew socks. The race plate is painted on the left thigh (the
  //    trouser legs have texture space of their own, apart from a few seam texels).
  {
    const prim = K.primOf('Wolf3D_Outfit_Bottom');
    const mat = prim.getMaterial();
    const { out, size: S } = await neutral(mat.getBaseColorTexture(), 215);
    const navy = [0.14, 0.17, 0.31];
    for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = Math.round(out[i + k] * navy[k]);
    const plate = await svgPixels(plateSvg(), PW, PH);
    const hip = [K.jointPos('LeftUpLeg'), K.jointPos('RightUpLeg')];
    const knee = [K.jointPos('LeftLeg'), K.jointPos('RightLeg')];
    const axisAt = (side, y) => {
      const a = hip[side > 0 ? 0 : 1];
      const b = knee[side > 0 ? 0 : 1];
      const t = (y - a[1]) / (b[1] - a[1]);
      return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
    };
    // texels the other leg also uses (seams): the plate leaves them alone
    const other = new Uint8Array(S * S);
    paintThrough(prim, S, (X) => Math.min(...X) * PLATE_SIDE < 0, (x, y, z, o) => (other[o] = 1), 0.02);
    // on the front of the thigh, a little to the outside, its foot just over the hem
    const PLATE = { y: 0.722, h: 0.135, w: 0.145, phi: 0.12 };
    let plateTexels = 0;
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const side = x >= 0 ? 1 : -1;
        let c = null;
        if (y < SOCK) c = y > SOCK - 0.024 && y < SOCK - 0.006 ? [128, 128, 132] : [16, 16, 18].map((v) => v + rnd() * 6); // a grey cuff
        else if (y < PAD_LOW) c = skinRGB;
        else if (y < HEM) c = [18, 18, 20].map((v) => v + rnd() * 5);
        else if (y < 0.98) {
          const [cx, cz] = axisAt(side, y);
          const phi = Math.atan2((x - cx) * side, z - cz); // 0 at the front, +pi/2 on the outside
          const r = Math.hypot(x - cx, z - cz);
          const base = [out[o * 3], out[o * 3 + 1], out[o * 3 + 2]];
          if (y < HEM + 0.014) c = base.map((v) => v * 0.7); // the hem
          // cargo pocket on the outside of each thigh, a flap over it and a snap
          const pu = (phi - 1.85) * r;
          if (Math.abs(pu) < 0.06 && y > 0.7 && y < 0.86) {
            c = base.map((v) => v * 0.9);
            if (Math.abs(pu) > 0.054 || Math.abs(y - 0.7) < 0.005) c = base.map((v) => v * 0.6);
            if (y > 0.815) c = base.map((v) => v * (Math.abs(y - 0.815) < 0.005 ? 0.55 : 1.05));
            if (Math.hypot(pu, y - 0.835) < 0.007) c = [150, 150, 155];
          }
          if (side === PLATE_SIDE && !other[o]) {
            const u = (phi - PLATE.phi) * r;
            const v = y - PLATE.y;
            if (Math.abs(u) < PLATE.w / 2 && Math.abs(v) < PLATE.h / 2) {
              // u grows toward the outside, which is to the right as you face the left thigh
              const px = Math.min(PW - 1, Math.floor((u / PLATE.w + 0.5) * PW));
              const py = Math.min(PH - 1, Math.floor((0.5 - v / PLATE.h) * PH));
              const k = (py * PW + px) * 3;
              c = [plate[k], plate[k + 1], plate[k + 2]];
              plateTexels++;
            }
          }
        }
        if (!c) return;
        out[o * 3] = Math.min(255, Math.round(c[0]));
        out[o * 3 + 1] = Math.min(255, Math.round(c[1]));
        out[o * 3 + 2] = Math.min(255, Math.round(c[2]));
      },
      0.03,
    );
    if (plateTexels < 3000) console.warn('howlau: the race plate has only', plateTexels, 'texels');
    mat.setBaseColorTexture(await K.texture('shorts', out, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.88);
    // no cloth folds on the skin and socks: flatten the normal map below the hem
    const nt = mat.getNormalTexture();
    if (nt) {
      const { data, info } = await sharp(Buffer.from(nt.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      paintThrough(prim, info.width, (X, Y) => Math.min(...Y) < HEM, (x, y, z, o) => {
        if (y < HEM) data.set([128, 128, 255], o * 3);
      }, 0.03);
      mat.setNormalTexture(await K.texture('shorts_normal', data, info.width));
    }

    // the legs below the knee pad narrowed from baggy trouser to a calf
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const Q = Float32Array.from(P);
    const k = (y) => {
      const t = Math.min(1, Math.max(0, (PAD_LOW + 0.01 - y) / 0.06));
      return 1 - t * t * (3 - 2 * t) * (y < 0.2 ? 0.34 : 0.27);
    };
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1];
      if (y > PAD_LOW + 0.01) continue;
      const side = Math.sign(P[i]);
      // the leg's own centre at this height: the mean of its vertices within 3 cm
      let cx = 0;
      let cz = 0;
      let n = 0;
      for (let j = 0; j < P.length; j += 3) {
        if (Math.sign(P[j]) !== side || Math.abs(P[j + 1] - y) > 0.03) continue;
        cx += P[j];
        cz += P[j + 2];
        n++;
      }
      cx /= n;
      cz /= n;
      Q[i] = cx + (P[i] - cx) * k(y);
      Q[i + 2] = cz + (P[i + 2] - cz) * k(y);
    }
    pos.setArray(Q);
  }

  // 3. bare ankles under the socks: the body's ankles painted sock black
  K.setColors(K.primOf('Wolf3D_Body'), (p) => (p[1] < SOCK ? srgb(0.07, 0.07, 0.075) : [1, 1, 1]));

  // 4. dark navy low-top shoes, a pale midsole
  {
    const prim = K.primOf('Wolf3D_Outfit_Footwear');
    const mat = prim.getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 205);
    mat.setBaseColorTexture(await K.texture('shoes', out, size)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);
    const upper = srgb(0.1, 0.13, 0.26);
    const sole = srgb(0.84, 0.85, 0.86);
    K.setColors(prim, (p) => (p[1] < 0.028 ? sole : upper));
  }

  // 5. short black hair painted on the scalp (it shows under the helmet at the back and sides)
  {
    const prim = K.primOf('Wolf3D_Head');
    const mat = prim.getMaterial();
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // the same tan as the body (its factor is linear, this texture is sRGB)
    for (let i = 0; i < data.length; i++) data[i] = Math.round(data[i] * TAN[i % 3] ** (1 / 2.2));
    // black eyebrows: the base's brown ones darkened where the texture is darker than skin
    paintThrough(
      prim,
      info.width,
      (X, Y, Z) => Math.min(...Z) > 0.05 && Math.max(...Y) > eyeY && Math.min(...Y) < eyeY + 0.045,
      (x, y, z, o) => {
        if (y < eyeY + 0.006 || y > eyeY + 0.036 || Math.abs(x) > 0.058 || Math.abs(x) < 0.006) return;
        const lum = (data[o * 3] + data[o * 3 + 1] + data[o * 3 + 2]) / 3;
        const k = Math.min(1, Math.max(0, (125 - lum) / 35)) * 0.85;
        for (let c = 0; c < 3; c++) data[o * 3 + c] = data[o * 3 + c] * (1 - k) + [30, 26, 24][c] * k;
      },
      0,
    );
    const hair = (x, y, z) => {
      const crown = (y - (eyeY + 0.045 - Math.max(0, z) * 0.1)) / 0.012;
      const back = Math.min((-0.005 - z) / 0.012, (y - (eyeY - 0.08)) / 0.012);
      const sideburn = Math.min((0.035 - z) / 0.01, (Math.abs(x) - 0.068) / 0.006, (y - (eyeY - 0.035)) / 0.01);
      return Math.max(0, Math.min(1, Math.max(crown, back, sideburn)));
    };
    paintThrough(
      prim,
      info.width,
      (X, Y, Z) => [0, 1, 2].some((k) => hair(X[k], Y[k], Z[k]) > 0),
      (x, y, z, o) => {
        const h = hair(x, y, z);
        if (h <= 0) return;
        const g = 0.8 + rnd() * 0.4;
        const k = h * 0.96;
        data[o * 3] = data[o * 3] * (1 - k) + 24 * g * k;
        data[o * 3 + 1] = data[o * 3 + 1] * (1 - k) + 21 * g * k;
        data[o * 3 + 2] = data[o * 3 + 2] * (1 - k) + 20 * g * k;
      },
      0.03,
    );
    mat.setBaseColorTexture(await K.texture('head', data, info.width));
  }

  // 6. the gear, one mesh: the Blender-made parts (helmet, liner, emblem, elbow guards, knee
  //    pads, straps, watch, ring), each rigid on its joint, and a red chin strap laid on the head
  {
    const parts = PARTS.gear.map((g) => ({ pos: g.pos.map((v) => v * PARTS.unit), idx: g.idx, joint: g.joint, color: g.color }));
    // the strap: from inside the rim in front of and behind each ear, meeting below the ear,
    // along the jaw and under the chin
    const head = surfaceOf(K.primOf('Wolf3D_Head'), 0.01);
    const onHead = (guides) => {
      const pts = [];
      for (let i = 0; i < guides.length - 1; i++) {
        for (let t = 0; t < 1; t += 0.1) pts.push(guides[i].map((v, k) => v + (guides[i + 1][k] - v) * t));
      }
      pts.push(guides[guides.length - 1]);
      let out = pts.map((p) => head(p));
      // smooth the laid line (single vertices make it wander), keeping its ends
      for (let pass = 0; pass < 3; pass++) {
        out = out.map((o, i) => {
          if (i === 0 || i === out.length - 1) return o;
          const avg = (f) => [0, 1, 2].map((k) => (f(out[i - 1])[k] + 2 * f(o)[k] + f(out[i + 1])[k]) / 4);
          return { p: avg((q) => q.p), n: avg((q) => q.n) };
        });
      }
      return ribbon(out.map((o) => o.p), out.map((o) => o.n.map((v, _, a) => v / Math.hypot(...a))), 0.012, 0.005);
    };
    for (const s of [1, -1]) {
      // the ear is at about x 0.09, y eyeY - 0.02, z 0; the jaw's corner at y eyeY - 0.085
      const below = [s * 0.07, eyeY - 0.06, 0.03];
      const strap = [
        onHead([[s * 0.076, eyeY + 0.02, 0.05], [s * 0.072, eyeY - 0.02, 0.045], below]),
        onHead([[s * 0.078, eyeY + 0.01, -0.035], [s * 0.074, eyeY - 0.04, -0.005], below]),
        onHead([below, [s * 0.055, eyeY - 0.09, 0.06], [s * 0.03, eyeY - 0.112, 0.088], [0, eyeY - 0.118, 0.092]]),
      ];
      for (const g of strap) parts.push({ ...g, joint: 'Head', color: [0.68, 0.12, 0.13] });
    }
    K.addRigidParts('Gear', parts, K.material('gear', [1, 1, 1], { rough: 0.55 }), 'Wolf3D_Head');
  }

  // 7. the crest and wordmark on the left chest: a small patch laid on the pullover point by
  //    point (so it follows the chest) and skinned like the cloth under it; the cloth shows
  //    through its transparent ground
  {
    const top = K.primOf('Wolf3D_Outfit_Top');
    const nl = Math.hypot(0.2, 0.05, 1);
    const n = [0.2 / nl, 0.05 / nl, 1 / nl]; // facing out of the chest, a little to his left and up
    const ex = [n[2], 0, -n[0]].map((v, _, a) => v / Math.hypot(a[0], a[2])); // across, to his left (the viewer's right)
    const ey = [n[1] * ex[2] - n[2] * ex[1], n[2] * ex[0] - n[0] * ex[2], n[0] * ex[1] - n[1] * ex[0]]; // up
    const SIZE = 0.088;
    const c0 = [0.158, 1.403, 0.4]; // where the rays start: they land about x 0.105, y 1.39
    const uv = [];
    let last = 0.2;
    const patch = grid(6, 6, (u, v) => {
      const g = c0.map((c, k) => c + ex[k] * (u - 0.5) * SIZE + ey[k] * (0.5 - v) * SIZE);
      const t = rayHit(top, g, n.map((x) => -x));
      if (Number.isFinite(t)) last = t;
      // ex points to his LEFT (the viewer's right when facing him), so u reads left to right
      uv.push(u, v);
      return g.map((c, k) => c - n[k] * (last - 0.0035));
    }, true);
    const png = await sharp(Buffer.from(crestSvg())).resize(256, 256).png().toBuffer();
    const tex = doc.createTexture('crest').setMimeType('image/png').setImage(png);
    const m = K.material('crest', [1, 1, 1], { rough: 0.8 }).setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5);
    K.addLike('ChestCrest', { ...patch, uv }, m, 'Wolf3D_Outfit_Top');
  }
}
