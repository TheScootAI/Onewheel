// "HowLau": a friend of the owner's, dressed from a photo of him on his board. Built from the
// Ready Player Me sample character (examples/models/gltf/readyplayer.me.glb in the three.js
// repository, the same source as Gent, Rootbeer and Ranger). Used by tools/build_riders.mjs.
//
// Only the outfit and gear come from the photo; the face, skin tone and proportions are the
// base model's. What he wears:
//   a round blue skate helmet with vent holes, a small red emblem and a red chin strap;
//   a blue-grey heathered long-sleeve quarter-zip with a red roundel on the left chest;
//   navy cargo shorts to just above the knee with a yellow and black checkered race plate,
//   number 59, on the LEFT thigh (where it is in the photo: the same side as the watch);
//   black hard-cap knee pads and elbow pads, a black watch on the left wrist;
//   black crew socks, navy low-top shoes with pale soles; short black hair, clean shaven.
//
// The model has no legs under its trousers (the body mesh stops at the hips and starts again
// at the ankles), so below the shorts the trouser legs ARE the shins: narrowed to a calf and
// repainted as knee-pad sleeve, bare skin (the base's own skin colour) and sock.
//
// The model stands in an A-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';
import { kit, neutral, paintThrough, grid, merge, blob, srgb, surfaceOf, ribbon, rayHit } from './rider_kit.mjs';

const PLATE_SIDE = 1; // +1: the left thigh (as in the photo), -1: the right
const HEM = 0.645; // shorts hem (the knee joint is at 0.567)
const PAD_LOW = 0.465; // knee-pad sleeve from here up to the hem
const SOCK = 0.3; // crew socks up to here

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

// The chest emblem: a plain red roundel with a thin inner ring, no lettering.
function roundelSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
    <rect width="128" height="128" fill="#b3262c"/>
    <circle cx="64" cy="64" r="63" fill="#b3262c"/>
    <circle cx="64" cy="64" r="47" fill="none" stroke="#7c1519" stroke-width="5"/>
    <circle cx="64" cy="64" r="30" fill="#c63a40"/>
    <circle cx="64" cy="64" r="16" fill="none" stroke="#7c1519" stroke-width="4"/>
  </svg>`;
}

export async function restyleAsHowLau(doc) {
  const K = kit(doc);
  seed = 59;

  // hat (with the hair) and moustache off: clean shaven, short black hair under a helmet
  K.nodeOf('Wolf3D_Headwear').dispose();
  K.nodeOf('Wolf3D_Beard').dispose();

  const eyeL = K.primOf('EyeLeft').getAttribute('POSITION').getArray();
  let eyeY = 0;
  for (let i = 1; i < eyeL.length; i += 3) eyeY += eyeL[i] / (eyeL.length / 3);
  const headP = K.primOf('Wolf3D_Head').getAttribute('POSITION').getArray();
  let top = -Infinity;
  for (let i = 1; i < headP.length; i += 3) top = Math.max(top, headP[i]);

  // the base's own skin colour (its body texture is one flat colour), for the bare shins
  const bodyMat = K.primOf('Wolf3D_Body').getMaterial();
  const skinRGB = await (async () => {
    const { data } = await sharp(Buffer.from(bodyMat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const f = bodyMat.getBaseColorFactor();
    const m = [0, 0, 0];
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) m[k] += data[i + k] / (data.length / 3);
    return m.map((v, k) => v * f[k]);
  })();

  // 1. the quarter-zip: the coat cut off at the hip, blue-grey heather, dark collar and zip,
  //    black elbow-pad sleeves (painted round both elbows: this coat's halves share texture
  //    space, so everything painted on it is symmetric in x)
  const elbows = [K.jointPos('LeftForeArm'), K.jointPos('RightForeArm')];
  const foreAxis = (() => {
    const a = K.jointPos('LeftForeArm');
    const b = K.jointPos('LeftHand');
    const d = b.map((v, k) => v - a[k]);
    const l = Math.hypot(...d);
    return d.map((v) => v / l);
  })();
  {
    const prim = K.primOf('Wolf3D_Outfit_Top');
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const idx = prim.getIndices().getArray();
    const CUT = 0.88;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      if (P[idx[i] * 3 + 1] >= CUT || P[idx[i + 1] * 3 + 1] >= CUT || P[idx[i + 2] * 3 + 1] >= CUT) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    for (let i = 1; i < P.length; i += 3) if (P[i] < CUT - 0.03) P[i] = CUT - 0.03;
    pos.setArray(P);
    prim.setIndices(K.accessor('SCALAR', new Uint16Array(kept)));

    const S = 1024;
    const img = Buffer.alloc(S * S * 3);
    const DARK = [62, 70, 86]; // the navy-grey fibre
    const LIGHT = [132, 138, 148]; // the pale grey fibre
    for (let i = 0; i < S * S; i++) img.set(mix(DARK, LIGHT, 0.45).map(Math.round), i * 3);
    const neckY = K.jointPos('Neck')[1];
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const ax = Math.abs(x);
        // space-dyed heather: streaks long around the body, short up it
        const along = ax > 0.24 ? ax * 9 : Math.atan2(ax, z + 0.01) * 2.2;
        const h = 0.4 * noise(along * 9, y * 700) + 0.3 * noise(along * 20, y * 1500 + 7) + 0.3 * rnd();
        let c = mix(DARK, LIGHT, Math.min(1, Math.max(0, (h - 0.2) * 1.5)));
        const p = [ax, y, z];
        const e = elbows[0];
        const d = p.map((v, k) => v - e[k]);
        const al = d[0] * foreAxis[0] + d[1] * foreAxis[1] + d[2] * foreAxis[2];
        const rad = Math.hypot(d[0] - al * foreAxis[0], d[1] - al * foreAxis[1], d[2] - al * foreAxis[2]);
        if (al > -0.075 && al < 0.1 && rad < 0.1) {
          // elbow-pad sleeve: black neoprene with a grey strap line near each end
          const strap = Math.abs(al + 0.055) < 0.008 || Math.abs(al - 0.08) < 0.008;
          c = strap ? [70, 72, 76] : [20, 20, 22].map((v) => v + rnd() * 6);
        } else if (y > neckY + 0.015 && Math.hypot(x, z - 0.0) < 0.085) {
          c = c.map((v) => v * 0.55); // a thin darker collar
        } else if (ax < 0.0045 && z > 0.04 && y > neckY - 0.15) {
          c = [30, 32, 38]; // the zip
        }
        img[o * 3] = Math.min(255, c[0]);
        img[o * 3 + 1] = Math.min(255, c[1]);
        img[o * 3 + 2] = Math.min(255, c[2]);
      },
      0.03,
    );
    prim.getMaterial().setBaseColorTexture(await K.texture('pullover', img, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(true);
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
    const PLATE = { y: 0.728, h: 0.14, w: 0.155, phi: 0.72 };
    let plateTexels = 0;
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const side = x >= 0 ? 1 : -1;
        let c = null;
        if (y < SOCK) c = y > SOCK - 0.022 && y < SOCK - 0.012 ? [70, 70, 72] : [16, 16, 18].map((v) => v + rnd() * 6);
        else if (y < PAD_LOW) c = skinRGB;
        else if (y < HEM) c = Math.abs(y - (PAD_LOW + 0.03)) < 0.008 ? [64, 64, 68] : [18, 18, 20].map((v) => v + rnd() * 5);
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

  // 4. navy low-top shoes, pale grey soles
  {
    const prim = K.primOf('Wolf3D_Outfit_Footwear');
    const mat = prim.getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 205);
    mat.setBaseColorTexture(await K.texture('shoes', out, size)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);
    const upper = srgb(0.12, 0.17, 0.32);
    const sole = srgb(0.86, 0.87, 0.88);
    K.setColors(prim, (p) => (p[1] < 0.032 ? sole : upper));
  }

  // 5. short black hair painted on the scalp (it shows under the helmet at the back and sides)
  {
    const prim = K.primOf('Wolf3D_Head');
    const mat = prim.getMaterial();
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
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

  // 6. the helmet: a round skate shell over the skull, rigid on the head, with a lip at the
  //    rim, vent holes, a small red emblem at the front and a red chin strap
  {
    const C = [0, top - 0.094, 0.006]; // centre of the shell
    const R = [0.128, 0.128, 0.147];
    // the rim: just above the brow in front, over the tops of the ears, down to the nape
    const rimY = (phi) => eyeY + 0.042 - 0.1 * ((1 - Math.cos(phi)) / 2) ** 1.2;
    const at = (phi, theta, grow = 1) => [C[0] + R[0] * grow * Math.sin(theta) * Math.sin(phi), C[1] + R[1] * grow * Math.cos(theta), C[2] + R[2] * grow * Math.sin(theta) * Math.cos(phi)];
    const thetaMax = (phi) => {
      let lo = 0.2;
      let hi = Math.PI * 0.85;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2;
        if (at(phi, mid)[1] > rimY(phi)) lo = mid;
        else hi = mid;
      }
      return lo;
    };
    const shell = grid(12, 36, (u, v) => {
      const phi = u * Math.PI * 2;
      return at(phi, 0.001 + v * (thetaMax(phi) - 0.001));
    }, true);
    // a lip turning in under the rim, so the shell has a thickness from below
    const lip = grid(1, 36, (u, v) => {
      const phi = u * Math.PI * 2;
      const p = at(phi, thetaMax(phi));
      const k = 1 - v * 0.13;
      return [C[0] + (p[0] - C[0]) * k, p[1] + v * 0.004, C[2] + (p[2] - C[2]) * k];
    });
    K.addRigid('Helmet', merge([shell, lip]), K.material('helmet', [0.23, 0.34, 0.47], { rough: 0.75 }), 'Head', 'Wolf3D_Head');

    // vents: dark ovals on the shell, a pair at the front, a pair on top, a pair at the back
    const vent = (phi0, theta0, a = 0.012, b = 0.01) =>
      grid(1, 14, (u, v) => {
        const ang = u * Math.PI * 2;
        return at(phi0 + (v * b * Math.sin(ang)) / (R[0] * Math.sin(theta0)), theta0 + (v * a * Math.cos(ang)) / R[1], 1.012);
      }, true);
    const vents = [];
    for (const s of [1, -1]) vents.push(vent(s * 0.42, 0.78), vent(s * 0.5, 0.3), vent(Math.PI + s * 0.45, 0.8));
    K.addRigid('HelmetVents', merge(vents), K.material('vents', [0.03, 0.035, 0.04], { rough: 0.9 }), 'Head', 'Wolf3D_Head');

    // a small red emblem at the front: three linked dots (generic, no lettering)
    const dots = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const ph = (0.0085 * Math.cos(a)) / R[0];
      const th = 0.98 - (0.0085 * Math.sin(a)) / R[1];
      dots.push(grid(1, 12, (u, v) => {
        const g = u * Math.PI * 2;
        return at(ph + (v * 0.0062 * Math.sin(g)) / R[0], th + (v * 0.0062 * Math.cos(g)) / R[1], 1.014);
      }, true));
    }
    K.addRigid('HelmetLogo', merge(dots), K.material('helmetlogo', [0.8, 0.12, 0.16], { rough: 0.6 }), 'Head', 'Wolf3D_Head');

    // red chin strap: from inside the rim in front of and behind each ear, meeting below the
    // ear, along the jaw and under the chin
    const head = surfaceOf(K.primOf('Wolf3D_Head'), 0.01);
    const strapParts = [];
    const onHead = (guides) => {
      let pts = [];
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
      strapParts.push(onHead([[s * 0.076, eyeY + 0.02, 0.05], [s * 0.072, eyeY - 0.02, 0.045], below]));
      strapParts.push(onHead([[s * 0.078, eyeY + 0.01, -0.035], [s * 0.074, eyeY - 0.04, -0.005], below]));
      strapParts.push(onHead([below, [s * 0.055, eyeY - 0.09, 0.06], [s * 0.03, eyeY - 0.112, 0.088], [0, eyeY - 0.118, 0.092]]));
    }
    K.addRigid('ChinStrap', merge(strapParts), K.material('strap', [0.68, 0.12, 0.13], { rough: 0.7 }), 'Head', 'Wolf3D_Head');
  }

  // 7. the red roundel on the left chest: a patch laid on the pullover (off-centre, so not
  //    painted: the coat's halves share texture space), bending with it
  {
    const top = K.primOf('Wolf3D_Outfit_Top');
    const nl = Math.hypot(0.12, 0.05, 1);
    const n = [0.12 / nl, 0.05 / nl, 1 / nl]; // facing out of the chest, a little to his left and up
    const ex = [n[2], 0, -n[0]].map((v, _, a) => v / Math.hypot(a[0], a[2])); // across, to the viewer's right
    const ey = [n[1] * ex[2] - n[2] * ex[1], n[2] * ex[0] - n[0] * ex[2], n[0] * ex[1] - n[1] * ex[0]]; // up
    const RAD = 0.034;
    const c0 = [0.088, 1.415, 0.35];
    // the coat here is a few big triangles with a lapel step: lay the patch flat, on the
    // frontmost point the cloth reaches under it, so no part of it sinks in
    let near = Infinity;
    for (let a = 0; a < 6.28; a += 0.5) {
      for (const r of [0, RAD * 0.5, RAD]) {
        const g = c0.map((c, k) => c + (ex[k] * Math.cos(a) + ey[k] * Math.sin(a)) * r);
        near = Math.min(near, rayHit(top, g, n.map((v) => -v)));
      }
    }
    const uv = [];
    const disc = grid(1, 24, (u, v) => {
      const a = u * Math.PI * 2;
      uv.push(0.5 + 0.5 * v * Math.cos(a), 0.5 - 0.5 * v * Math.sin(a));
      return c0.map((c, k) => c + (ex[k] * Math.cos(a) + ey[k] * Math.sin(a)) * v * RAD - n[k] * (near - 0.004));
    });
    const tex = await K.texture('roundel', await svgPixels(roundelSvg(), 128, 128), 128);
    const m = K.material('roundel', [1, 1, 1], { rough: 0.8 }).setBaseColorTexture(tex);
    K.addLike('ChestRoundel', { ...disc, uv }, m, 'Wolf3D_Outfit_Top');
  }

  // 8. knee pads: hard black caps rigid on the shins, over the painted sleeves
  {
    const P = K.primOf('Wolf3D_Outfit_Bottom').getAttribute('POSITION').getArray();
    const caps = [];
    for (const side of ['Left', 'Right']) {
      const k = K.jointPos(side + 'Leg');
      let front = -Infinity;
      for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - k[0]) < 0.05 && Math.abs(P[i + 1] - k[1]) < 0.05) front = Math.max(front, P[i + 2]);
      caps.push([side + 'Leg', blob([k[0], k[1] - 0.012, front - 0.012], [0.07, 0.088, 0.038], 0.72)]);
    }
    const capMat = K.material('kneecaps', [0.07, 0.07, 0.075], { rough: 0.45 });
    for (const [joint, g] of caps) K.addRigid(joint + 'Cap', merge([g]), capMat, joint, 'Wolf3D_Outfit_Bottom');
  }

  // 9. elbow pads: hard caps on the point of each elbow (the forearm bends forward, so the
  //    point faces back), over the painted sleeves
  {
    const T = K.primOf('Wolf3D_Outfit_Top').getAttribute('POSITION').getArray();
    const capMat = K.material('elbowcaps', [0.07, 0.07, 0.075], { rough: 0.45 });
    for (const side of ['Left', 'Right']) {
      const e = K.jointPos(side + 'ForeArm');
      const h = K.jointPos(side + 'Hand');
      const ax = h.map((v, k) => v - e[k]);
      const al = Math.hypot(...ax);
      const up = ax.map((v) => v / al); // along the forearm
      // the back of the elbow: -z, square to the forearm
      let bk = [0, 0, -1].map((v, k) => v - -up[2] * up[k]);
      const bl = Math.hypot(...bk);
      bk = bk.map((v) => v / bl);
      const across = [up[1] * bk[2] - up[2] * bk[1], up[2] * bk[0] - up[0] * bk[2], up[0] * bk[1] - up[1] * bk[0]];
      let depth = 0;
      for (let i = 0; i < T.length; i += 3) {
        const d = [T[i] - e[0], T[i + 1] - e[1], T[i + 2] - e[2]];
        if (Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) > 0.03) continue;
        if (Math.hypot(...d) > 0.12) continue;
        depth = Math.max(depth, d[0] * bk[0] + d[1] * bk[1] + d[2] * bk[2]);
      }
      const c = e.map((v, k) => v + up[k] * 0.012 + bk[k] * (depth - 0.008));
      const cap = blob([0, 0, 0], [0.042, 0.06, 0.026], 0.72);
      const pos = [];
      for (let i = 0; i < cap.pos.length; i += 3) {
        const [x, y, z] = [cap.pos[i], cap.pos[i + 1], cap.pos[i + 2]];
        for (let k = 0; k < 3; k++) pos.push(c[k] + across[k] * x + up[k] * y + bk[k] * z);
      }
      K.addRigid(side + 'ElbowCap', { pos: new Float32Array(pos), idx: cap.idx }, capMat, side + 'ForeArm', 'Wolf3D_Outfit_Top');
    }
  }

  // 10. a black sports watch on the left wrist, at the end of the sleeve
  {
    const T = K.primOf('Wolf3D_Outfit_Top').getAttribute('POSITION').getArray();
    const e = K.jointPos('LeftForeArm');
    const h = K.jointPos('LeftHand');
    const ax = h.map((v, k) => v - e[k]);
    const al = Math.hypot(...ax);
    const up = ax.map((v) => v / al);
    const at = h.map((v, k) => v - up[k] * 0.035);
    // snug on the cuff: the sleeve's typical radius there (its largest is the cuff's flare)
    const rs = [];
    for (let i = 0; i < T.length; i += 3) {
      const d = [T[i] - at[0], T[i + 1] - at[1], T[i + 2] - at[2]];
      const a = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
      if (Math.abs(a) > 0.015) continue;
      const rr = Math.hypot(d[0] - a * up[0], d[1] - a * up[1], d[2] - a * up[2]);
      if (rr < 0.09) rs.push(rr);
    }
    rs.sort((p, q) => p - q);
    const r = rs[Math.floor(rs.length * 0.7)] + 0.002;
    // a frame around the forearm: out = the back of the wrist (+x, away from the body)
    let out = [1, 0, 0].map((v, k) => v - up[0] * up[k]);
    const ol = Math.hypot(...out);
    out = out.map((v) => v / ol);
    const side = [up[1] * out[2] - up[2] * out[1], up[2] * out[0] - up[0] * out[2], up[0] * out[1] - up[1] * out[0]];
    const band = grid(1, 20, (u, v) => {
      const a = u * Math.PI * 2;
      const w = (v - 0.5) * 0.018;
      return at.map((c, k) => c + (out[k] * Math.cos(a) + side[k] * Math.sin(a)) * r + up[k] * w);
    });
    const face = blob([0, 0, 0], [0.02, 0.019, 0.007], 0.5);
    const pos = [];
    for (let i = 0; i < face.pos.length; i += 3) {
      const [x, y, z] = [face.pos[i], face.pos[i + 1], face.pos[i + 2]];
      for (let k = 0; k < 3; k++) pos.push(at[k] + out[k] * (r + 0.004 + z) + side[k] * x + up[k] * y);
    }
    K.addRigid('Watch', merge([band, { pos, idx: face.idx }]), K.material('watch', [0.06, 0.06, 0.065], { rough: 0.4 }), 'LeftForeArm', 'Wolf3D_Outfit_Top');
  }
}
