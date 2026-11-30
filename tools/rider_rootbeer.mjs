// "Rootbeer": the owner's riding kit, built from the Ready Player Me sample character
// (examples/models/gltf/readyplayer.me.glb in the three.js repository, the same source as Gent,
// Ranger and HowLau). Used by tools/build_riders.mjs; docs/features/rootbeer.md has the recipe.
//
// Only the outfit comes from the owner's photo; face, skin tone and proportions are the base's
// (with greying hair and a short grey-white beard; the base's big moustache is removed). What he wears:
//   a black brimmed skate helmet with vents, a few colourful stickers, a small black action
//   camera on the front and a black chin strap; dark wrap-around sunglasses;
//   a black short-sleeved T-shirt with a big grey italic "XR" across the chest, plain back;
//   black elbow guards (a hard cup, a forearm shell, straps), black fingerless wrist guards with a
//   red strap;
//   light grey cargo shorts to the knee with a yellow and black checkered race plate "51" on
//   the LEFT thigh (where it is in the photo: on the leg on the right of the picture);
//   black knee pads (a padded body, a hard cap, straps, a red label), white ankle socks, navy
//   high-top skate shoes with a yellow side
//   stripe and white soles.
//
// The model has no arms under its sleeves and no legs under its trousers (the body mesh is
// head, hands, hips and feet), so below the T-shirt's sleeves the coat sleeves ARE the arms
// and below the shorts the trouser legs ARE the shins: narrowed and repainted as pads, bare
// skin (the base's own skin colour, normal map flattened there) and socks.
//
// The model stands in an A-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { kit, neutral, paintThrough, grid, merge, blob, srgb, surfaceOf, ribbon, rayHit, svgPixels, lcg, noise2, alongArm, armWeight } from './rider_kit.mjs';

const PLATE_SIDE = 1; // +1: the left thigh (as in the photo), -1: the right
const TEE_HEM = 0.9; // the T-shirt's hem (height)
const NECK_FRONT = 1.54; // the crew neck's height at the front
const HEM = 0.655; // shorts hem (the knee joint is at 0.567)
const PAD_LOW = 0.465; // knee-pad sleeve from here up to the hem
const SOCK = 0.205; // white ankle socks up to here
const COLLAR = 0.152; // the high-tops' collar up to here
// along the arm, metres from the shoulder joint (elbow at 0.285, wrist at 0.537)
const SLEEVE = 0.208; // the T-shirt's sleeve ends here: past the armpit's crease (s 0.19), or the underarm shows skin
const ELBOW = [0.238, 0.456]; // the elbow guard's sleeve: from above the elbow down the forearm to the wrist guard (as in the photo)
const GUARD = 0.455; // wrist guard from here to the hand
const STRAP = [0.478, 0.502]; // its red strap

// the Blender-made pad parts (tools/data/rootbeer_pads.glb): the bone each is rigid on, its colour (sRGB)
const FABRIC = [0.05, 0.05, 0.056];
const SHELL = [0.14, 0.14, 0.155];
const WEB = [0.23, 0.23, 0.245];
const PAD_PARTS = {
  knee_body: { joint: 'Leg', color: FABRIC },
  knee_cap: { joint: 'Leg', color: SHELL },
  knee_rivets: { joint: 'Leg', color: [0.5, 0.5, 0.52] },
  knee_strap_low: { joint: 'Leg', color: WEB },
  knee_strap_top: { joint: 'UpLeg', color: WEB },
  knee_logo: { joint: 'UpLeg', color: [0.8, 0.1, 0.1] },
  elbow_cap: { joint: 'ForeArm', color: SHELL },
  elbow_guard: { joint: 'ForeArm', color: SHELL },
  elbow_strap_mid: { joint: 'ForeArm', color: WEB },
  elbow_strap_low: { joint: 'ForeArm', color: WEB },
  elbow_strap_up: { joint: 'Arm', color: WEB },
};

const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// The race plate: yellow with a checkered border, a white panel, a big black 51.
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
  const five = 'M58 6 L14 6 L10 48 C22 40 38 39 48 45 C64 54 66 82 56 94 C45 106 20 106 7 94';
  const one = 'M14 24 L36 6 L36 102';
  const digit = (d, x) => `<g transform="translate(${x} 66) scale(1.05)"><path d="${d}" fill="none" stroke="#ffffff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#141414" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">
    <rect width="${PW}" height="${PH}" fill="${Y}"/>${checks}
    <rect x="${2 * q + 3}" y="${2 * q + 3}" width="${PW - 4 * q - 6}" height="${PH - 4 * q - 6}" rx="10" fill="${Y}" stroke="#141414" stroke-width="5"/>
    <rect x="${2 * q + 18}" y="${2 * q + 12}" width="${PW - 4 * q - 36}" height="10" rx="4" fill="#141414"/>
    <rect x="${2 * q + 30}" y="${2 * q + 30}" width="${PW - 4 * q - 60}" height="${PH - 4 * q - 70}" rx="8" fill="#f4f4f0"/>
    <rect x="${2 * q + 18}" y="${PH - 2 * q - 22}" width="${PW - 4 * q - 36}" height="10" rx="4" fill="#141414"/>
    ${digit(five, 58)}${digit(one, 150)}
  </svg>`;
}

// The chest logo: a sporty italic "XR" in grey, drawn with paths (no fonts), on transparent.
const LW = 512;
const LH = 200;
function logoSvg() {
  const g = '#6a6a6e';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LW}" height="${LH}" viewBox="0 0 240 94">
    <g fill="${g}">
      <polygon points="40,8 70,8 112,86 82,86"/>
      <polygon points="6,86 38,86 132,8 100,8"/>
      <polygon points="118,86 146,86 166,8 138,8"/>
      <path d="M138 8 L206 8 C238 8 236 54 200 56 L150 56 L154 40 L198 40 C212 40 212 24 200 24 L142 24 Z"/>
      <polygon points="172,56 202,56 230,86 198,86"/>
    </g>
  </svg>`;
}

export async function restyleAsOwner(doc) {
  const K = kit(doc);
  const rnd = lcg(51);
  // all the rigid gear (helmet, stickers, camera, strap, sunglasses, the pads) goes
  // into one vertex-coloured mesh at the end: one draw call instead of eight
  const gear = [];
  const addGear = (g, joint, color) => gear.push({ pos: g.pos, idx: g.idx, joint, color });

  // the hat goes (it carried the hair too; the helmet covers the head)
  K.nodeOf('Wolf3D_Headwear').dispose();

  const eyeL = K.primOf('EyeLeft').getAttribute('POSITION').getArray();
  let eyeY = 0;
  let eyeZ = -Infinity;
  for (let i = 0; i < eyeL.length; i += 3) {
    eyeY += eyeL[i + 1] / (eyeL.length / 3);
    eyeZ = Math.max(eyeZ, eyeL[i + 2]);
  }
  const headP = K.primOf('Wolf3D_Head').getAttribute('POSITION').getArray();
  let top = -Infinity;
  for (let i = 1; i < headP.length; i += 3) top = Math.max(top, headP[i]);

  // the base's own skin colour (its body texture is one flat colour), for bare arms and shins
  const bodyMat = K.primOf('Wolf3D_Body').getMaterial();
  const skinRGB = await (async () => {
    const { data } = await sharp(Buffer.from(bodyMat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const f = bodyMat.getBaseColorFactor();
    const m = [0, 0, 0];
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) m[k] += data[i + k] / (data.length / 3);
    return m.map((v, k) => v * f[k]);
  })();
  const flatNormals = async (mat, prim, where, attr = null) => {
    const nt = mat.getNormalTexture();
    if (!nt) return;
    const { data, info } = await sharp(Buffer.from(nt.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    paintThrough(prim, info.width, () => true, (x, y, z, o, e) => {
      if (where(x, y, z, e)) data.set([128, 128, 255], o * 3);
    }, 0.03, attr);
    mat.setNormalTexture(await K.texture(nt.getName() + '_flat', data, info.width));
  };

  // 1. the T-shirt: the coat cut off at the hip, plain black cotton. Its sleeves end halfway
  //    down the upper arm; below that the sleeve is the arm: bare skin, a black elbow-pad sleeve,
  //    skin again, then the wrist guard (black, red strap). The coat's halves share texture
  //    space, so everything painted on it is symmetric in x (both arms alike).
  //    What is arm and what is torso is decided by the skin weights (`armWeight`), not by the
  //    distance from the arm's axis: near the armpit the torso's side panel is as close to the
  //    axis as the sleeve, and painting / narrowing it as arm cut the shirt away under the arms.
  const arm = [K.jointPos('LeftArm'), K.jointPos('LeftForeArm'), K.jointPos('LeftHand')];
  const ARM_W = 0.5; // interpolated arm weight from which a point is arm, not torso
  const onArm = (x, y, z, w) => {
    if (!(w > ARM_W)) return null;
    const a = alongArm([Math.abs(x), y, z], ...arm);
    return a.r < 0.16 && a.s > SLEEVE - 0.03 ? a : null;
  };
  {
    const prim = K.primOf('Wolf3D_Outfit_Top');
    const armW = armWeight(doc, prim);
    {
      // the armpit's crease: the farthest point along the arm where the cloth is still part torso
      const P0 = prim.getAttribute('POSITION').getArray();
      let crease = 0;
      for (let i = 0; i < armW.length; i++) {
        if (armW[i] < 0.2 || armW[i] > 0.9) continue;
        const a = alongArm([Math.abs(P0[i * 3]), P0[i * 3 + 1], P0[i * 3 + 2]], ...arm);
        if (a.r < 0.16) crease = Math.max(crease, a.s);
      }
      if (crease > SLEEVE - 0.01) console.warn('rootbeer: the sleeve ends at', SLEEVE, 'but the armpit crease reaches', crease.toFixed(3));
    }
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const idx = prim.getIndices().getArray();
    // a crew neck: the coat's high collar and bow tie go (above a line low at the front of the
    // neck, higher at the back), the neck under them is the head mesh's own
    const neckline = (z) => NECK_FRONT + smooth(0.06, -0.02, z) * 0.05;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      const v = [idx[i], idx[i + 1], idx[i + 2]];
      if (!v.some((j) => P[j * 3 + 1] >= TEE_HEM)) continue;
      if (v.every((j) => P[j * 3 + 1] > neckline(P[j * 3 + 2]))) continue;
      // the coat's button (its texels are shared with the forearms)
      if (v.every((j) => Math.abs(P[j * 3]) < 0.025 && Math.abs(P[j * 3 + 1] - 1.32) < 0.025 && P[j * 3 + 2] > 0.145)) continue;
      kept.push(...v);
    }
    for (let i = 1; i < P.length; i += 3) if (P[i] < TEE_HEM - 0.03) P[i] = TEE_HEM - 0.03;
    for (const j of kept) P[j * 3 + 1] = Math.min(P[j * 3 + 1], neckline(P[j * 3 + 2])); // a level neckline
    prim.setIndices(K.accessor('SCALAR', new Uint16Array(kept)));

    const S = 1024;
    const img = Buffer.alloc(S * S * 3);
    for (let i = 0; i < S * S; i++) img.fill(24, i * 3, i * 3 + 3);
    const neckY = K.jointPos('Neck')[1];
    // the arms first, the body last: a few texels are shared between them, and a fleck of skin
    // on the chest shows more than a fleck of black on an arm
    const armTri = (X, Y, Z, E) => {
      const a = onArm((X[0] + X[1] + X[2]) / 3, (Y[0] + Y[1] + Y[2]) / 3, (Z[0] + Z[1] + Z[2]) / 3, (E[0] + E[1] + E[2]) / 3);
      return !!a && a.s >= SLEEVE;
    };
    let torsoSkin = 0; // skin painted where the cloth follows the torso: must stay 0
    for (const arms of [true, false]) paintThrough(
      prim,
      S,
      (X, Y, Z, E) => armTri(X, Y, Z, E) === arms,
      (x, y, z, o, w) => {
        const a = onArm(x, y, z, w);
        if (a && a.s >= SLEEVE && a.s < ELBOW[0] && w < 0.85) torsoSkin++;
        let c;
        if (!a || a.s < SLEEVE) {
          // black cotton with a little weave; a ribbed collar and a sleeve hem a shade darker
          const n = 0.6 * noise2(x * 900, y * 900) + 0.4 * rnd();
          c = [22, 22, 24].map((v) => v + n * 9);
          if (y > neckY + 0.012 && Math.hypot(x, z) < 0.09) c = c.map((v) => v * 0.7);
          if (a && a.s > SLEEVE - 0.012) c = c.map((v) => v * 0.65);
        } else if (a.s < ELBOW[0] || (a.s > ELBOW[1] && a.s < GUARD)) c = skinRGB;
        else if (a.s <= ELBOW[1]) {
          // elbow-pad sleeve: black neoprene, a grey strap line near each end
          const strap = Math.abs(a.s - ELBOW[0] - 0.018) < 0.007 || Math.abs(a.s - ELBOW[1] + 0.018) < 0.007;
          c = strap ? [62, 62, 66] : [18, 18, 20].map((v) => v + rnd() * 6);
        } else if (a.s > STRAP[0] && a.s < STRAP[1]) c = [178, 26, 30].map((v) => v * (0.92 + rnd() * 0.08));
        else c = [16, 16, 18].map((v) => v + rnd() * 6); // the guard's black sleeve
        img[o * 3] = Math.min(255, Math.round(c[0]));
        img[o * 3 + 1] = Math.min(255, Math.round(c[1]));
        img[o * 3 + 2] = Math.min(255, Math.round(c[2]));
      },
      0.03,
      armW,
    );
    if (torsoSkin) console.warn('rootbeer: skin painted on', torsoSkin, 'texels that follow the torso (the armpit)');
    const mat = prim.getMaterial();
    mat.setBaseColorTexture(await K.texture('tee', img, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.92).setDoubleSided(true);
    await flatNormals(mat, prim, (x, y, z, w) => {
      const a = onArm(x, y, z, w);
      return a && a.s > SLEEVE + 0.005;
    }, armW);

    // below the sleeve the arm is narrower than the coat's sleeve (the pads a little less so);
    // just above the hem the sleeve flares a little and then drops to the arm: a cuff with an
    // edge, not a flat cut. Only vertices that follow the arm move (blended ones at the armpit
    // fade out), so the torso's side panel stays where it is and the seam stays closed.
    const Q = Float32Array.from(P);
    let torsoMoved = 0;
    for (let i = 0; i < P.length; i += 3) {
      const side = Math.sign(P[i]) || 1;
      const p = [Math.abs(P[i]), P[i + 1], P[i + 2]];
      const a = alongArm(p, ...arm);
      const w = armW[i / 3];
      if (a.r > 0.16 || a.s < SLEEVE - 0.02 || w < 0.85) continue;
      const pad = Math.min(smooth(ELBOW[0] - 0.02, ELBOW[0], a.s), 1 - smooth(ELBOW[1], ELBOW[1] + 0.02, a.s));
      const guard = smooth(GUARD - 0.02, GUARD, a.s);
      const bare = a.fore ? 0.7 : 0.78;
      const cuff = smooth(SLEEVE - 0.02, SLEEVE - 0.008, a.s) * (1 - smooth(SLEEVE + 0.001, SLEEVE + 0.01, a.s));
      const k0 = (1 + 0.05 * cuff) * (1 - smooth(SLEEVE + 0.001, SLEEVE + 0.016, a.s) * (1 - Math.max(bare, pad * 0.9, guard * 0.86)));
      const k = 1 + (k0 - 1) * smooth(0.85, 0.95, w);
      if (k !== 1 && w < 0.9) torsoMoved++;
      Q[i] = side * (a.c[0] + (p[0] - a.c[0]) * k);
      Q[i + 1] = a.c[1] + (p[1] - a.c[1]) * k;
      Q[i + 2] = a.c[2] + (p[2] - a.c[2]) * k;
    }
    if (torsoMoved) console.warn('rootbeer:', torsoMoved, 'vertices that partly follow the torso were narrowed');
    pos.setArray(Q);
  }

  // 2. the shorts, and below them the shins: light grey cargo shorts to the knee, a black
  //    knee-pad sleeve, bare skin, white ankle socks, the navy collar of the high-tops. The race
  //    plate is painted on the left thigh (the trouser legs have texture space of their own,
  //    apart from a few seam texels).
  {
    const prim = K.primOf('Wolf3D_Outfit_Bottom');
    const mat = prim.getMaterial();
    const { out, size: S } = await neutral(mat.getBaseColorTexture(), 215);
    const grey = [0.57, 0.57, 0.565];
    for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = Math.round(out[i + k] * grey[k]);
    const plate = await svgPixels(plateSvg(), PW, PH);
    const hip = [K.jointPos('LeftUpLeg'), K.jointPos('RightUpLeg')];
    const knee = [K.jointPos('LeftLeg'), K.jointPos('RightLeg')];
    const axisAt = (side, y) => {
      const a = hip[side > 0 ? 0 : 1];
      const b = knee[side > 0 ? 0 : 1];
      const t = (y - a[1]) / (b[1] - a[1]);
      return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
    };
    const other = new Uint8Array(S * S); // texels the other leg also uses (seams)
    paintThrough(prim, S, (X) => Math.min(...X) * PLATE_SIDE < 0, (x, y, z, o) => (other[o] = 1), 0.02);
    const PLATE = { y: 0.745, h: 0.13, w: 0.14, phi: 0.62 };
    let plateTexels = 0;
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const side = x >= 0 ? 1 : -1;
        let c = null;
        if (y < COLLAR) c = [26, 34, 70].map((v) => v + rnd() * 5); // the high-tops' padded collar
        else if (y < SOCK) c = y > SOCK - 0.012 ? [222, 222, 218] : [238, 238, 234].map((v) => v - rnd() * 10);
        else if (y < PAD_LOW) c = skinRGB;
        else if (y < HEM - 0.012) {
          const strap = Math.abs(y - (PAD_LOW + 0.028)) < 0.008 || Math.abs(y - (HEM - 0.04)) < 0.007;
          c = strap ? [58, 58, 62] : [18, 18, 20].map((v) => v + rnd() * 5);
        } else if (y < HEM) c = skinRGB;
        else if (y < 0.98) {
          const [cx, cz] = axisAt(side, y);
          const phi = Math.atan2((x - cx) * side, z - cz); // 0 at the front, +pi/2 on the outside
          const r = Math.hypot(x - cx, z - cz);
          const base = [out[o * 3], out[o * 3 + 1], out[o * 3 + 2]];
          if (y < HEM + 0.016) c = base.map((v) => v * 0.78); // the rolled hem
          // a big cargo pocket on the outside of each thigh, a flap over it and a seam down the side
          const pu = (phi - 1.75) * r;
          if (Math.abs(pu) < 0.065 && y > 0.69 && y < 0.87) {
            c = base.map((v) => v * 0.94);
            if (Math.abs(pu) > 0.058 || Math.abs(y - 0.69) < 0.006) c = base.map((v) => v * 0.62);
            if (y > 0.82) c = base.map((v) => v * (Math.abs(y - 0.82) < 0.006 ? 0.55 : 1.04));
            if (Math.abs(pu) < 0.004 && y > 0.7 && y < 0.81) c = base.map((v) => v * 0.8); // the box pleat
          }
          if (Math.abs(phi - 1.75) * r > 0.065 && Math.abs(phi - 1.55) < 0.025) c = base.map((v) => v * 0.7);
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
    if (plateTexels < 3000) console.warn('rootbeer: the race plate has only', plateTexels, 'texels');
    mat.setBaseColorTexture(await K.texture('shorts', out, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
    await flatNormals(mat, prim, (x, y) => y < HEM);

    // the legs below the knee pad narrowed from baggy trouser to a calf, the collar of the shoe
    // a little fuller again
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const Q = Float32Array.from(P);
    const k = (y) => {
      const t = smooth(PAD_LOW + 0.01, PAD_LOW - 0.05, y);
      const calf = y < 0.2 ? 0.34 : 0.27;
      return 1 - t * calf + smooth(SOCK, COLLAR - 0.01, y) * 0.12;
    };
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1];
      if (y > PAD_LOW + 0.01) continue;
      const side = Math.sign(P[i]);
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

  // 3. the body: hands in fingerless wrist guards (black, the red strap at the wrist, fingers
  //    bare); the ankles the navy of the shoe collar
  {
    const prim = K.primOf('Wolf3D_Body');
    const wrists = [K.jointPos('LeftHand'), K.jointPos('RightHand')];
    const knuckles = [K.jointPos('LeftHandMiddle1'), K.jointPos('RightHandMiddle1')];
    const palm = Math.hypot(...knuckles[0].map((v, k) => v - wrists[0][k]));
    const guard = srgb(0.07, 0.07, 0.075);
    const strap = srgb(0.7, 0.1, 0.12);
    const collar = srgb(0.1, 0.13, 0.27);
    // vertex colours multiply the skin texture: lift dark gear to the colour wanted
    const skinLin = srgb(...skinRGB.map((v) => v / 255));
    const tint = (c) => c.map((v, k) => Math.min(1, v / Math.max(0.05, skinLin[k])));
    K.setColors(prim, (p) => {
      // (the sock band stays the skin texture: white is out of reach of a multiplier, and the
      // trouser leg painted as sock covers it)
      if (p[1] < 0.4) return p[1] < COLLAR ? tint(collar) : [1, 1, 1];
      const d = Math.min(...wrists.map((w) => Math.hypot(p[0] - w[0], p[1] - w[1], p[2] - w[2])));
      if (d > palm * 1.05) return [1, 1, 1];
      return tint(d < palm * 0.3 ? strap : guard);
    });
  }

  // 4. navy high-top skate shoes: white rubber soles and toe band, a yellow stripe along each
  //    side, white laces, painted through the shoe's texture
  {
    const prim = K.primOf('Wolf3D_Outfit_Footwear');
    const mat = prim.getMaterial();
    const { out, size: S } = await neutral(mat.getBaseColorTexture(), 200);
    const foot = [K.jointPos('LeftFoot'), K.jointPos('RightFoot')];
    const NAVY = [30, 40, 82];
    const YEL = [228, 186, 40];
    const WHT = [236, 236, 230];
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const f = foot[x >= 0 ? 0 : 1];
        const lat = Math.abs(x - f[0]); // from the middle of the shoe
        const g = out[o * 3] / 200;
        let c = NAVY;
        // the side stripe: low at the heel, sweeping up to the laces
        const t = (z + 0.1) / 0.2;
        const sy = 0.032 + 0.062 * Math.max(0, Math.min(1, t)) ** 1.4;
        if (t > 0 && t < 1.02 && lat > 0.028 && Math.abs(y - sy) < 0.0075 + 0.003 * t) c = YEL;
        if (y < 0.03 || (z > 0.17 && y < 0.04)) c = WHT; // sole and toe band
        if (lat < 0.024 && z > 0.02 && z < 0.17 && y > 0.055 && Math.sin(z * 260) > 0.1) c = WHT; // laces
        out.set(c.map((v) => Math.min(255, Math.round(v * (0.85 + 0.15 * g)))), o * 3);
      },
      0.03,
    );
    mat.setBaseColorTexture(await K.texture('shoes', out, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);
  }

  // 5. short greying hair on the scalp and a short grey-white beard, painted through the mesh
  {
    const prim = K.primOf('Wolf3D_Head');
    const mat = prim.getMaterial();
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // blend from the untouched texture: a texel under two triangles is painted twice, and
    // blending the blend drew every triangle's edge as a paler line
    const skin0 = Buffer.from(data);
    const hair = (x, y, z) => {
      const crown = (y - (eyeY + 0.045 - Math.max(0, z) * 0.1)) / 0.012;
      const back = Math.min((-0.005 - z) / 0.012, (y - (eyeY - 0.075)) / 0.012);
      const sideburn = Math.min((0.035 - z) / 0.01, (Math.abs(x) - 0.068) / 0.006, (y - (eyeY - 0.045)) / 0.01);
      return Math.max(0, Math.min(1, Math.max(crown, back, sideburn)));
    };
    // a short grey-white beard (the photo: close-cropped, whitest on the chin and the upper lip,
    // thinner up the cheeks to the sideburns): everything from the nose's base down to the
    // jaw line, but the lips. Returns [cover, heavy]: how much of the skin it hides, and how
    // much of that is the dense chin / moustache part. (Mouth line at eyeY - 0.07, nose base
    // at eyeY - 0.048, chin's underside at eyeY - 0.122: measured in Blender.)
    const stubble = (x, y, z) => {
      const ax = Math.abs(x);
      const cheekTop = eyeY - 0.032 - 0.3 * Math.min(0.1, Math.max(0, z - 0.02));
      const tache = smooth(0.05, 0.03, ax) * smooth(eyeY - 0.046, eyeY - 0.053, y) * smooth(eyeY - 0.082, eyeY - 0.07, y);
      const below = Math.max(smooth(cheekTop, cheekTop - 0.014, y), tache);
      const jaw = eyeY - 0.124 + 0.25 * Math.max(0, 0.11 - z); // the jaw line, rising to the ear
      const above = smooth(jaw - 0.012, jaw + 0.004, y);
      const front = smooth(-0.015, 0.012, z);
      const lips = smooth(1, 0.72, Math.hypot(ax / 0.029, (y - (eyeY - 0.07)) / 0.0125)) * smooth(0.09, 0.1, z);
      const cover = Math.min(below, above, front) * (1 - lips);
      const chin = smooth(0.06, 0.03, ax) * smooth(eyeY - 0.07, eyeY - 0.088, y);
      return [cover, Math.max(tache, chin)];
    };
    paintThrough(
      prim,
      info.width,
      (X, Y, Z) => [0, 1, 2].some((k) => hair(X[k], Y[k], Z[k]) > 0 || stubble(X[k], Y[k], Z[k])[0] > 0),
      (x, y, z, o) => {
        const h = hair(x, y, z);
        const [s, heavy] = stubble(x, y, z);
        if (h > 0) {
          const g = 70 + rnd() * 50; // salt and pepper
          const k = h * 0.92;
          data[o * 3] = skin0[o * 3] * (1 - k) + g * 1.02 * k;
          data[o * 3 + 1] = skin0[o * 3 + 1] * (1 - k) + g * 0.97 * k;
          data[o * 3 + 2] = skin0[o * 3 + 2] * (1 - k) + g * 0.93 * k;
        } else if (s > 0) {
          // patchy at the scale of a few millimetres (per-texel speckle alone is lost in the
          // 1K WebP), whiter and denser where it is heavy
          const patch = 0.55 * noise2(x * 420 + 7, y * 420 + z * 300) + 0.45 * noise2(x * 1100, y * 1100 + z * 800);
          const g = 116 + 34 * heavy + 30 * patch + rnd() * 14;
          const k = s * (0.44 + 0.2 * heavy) * (0.6 + 0.4 * patch) * (0.88 + 0.12 * rnd());
          data[o * 3] = skin0[o * 3] * (1 - k) + g * 1.01 * k;
          data[o * 3 + 1] = skin0[o * 3 + 1] * (1 - k) + g * k;
          data[o * 3 + 2] = skin0[o * 3 + 2] * (1 - k) + g * 0.985 * k;
        }
      },
      0.03,
    );
    mat.setBaseColorTexture(await K.texture('head', data, info.width));
  }

  // 6. the base's handlebar moustache goes (a mesh of its own): the photo has only the short beard
  K.nodeOf('Wolf3D_Beard').dispose();

  // 7. the helmet: a round black skate shell rigid on the head, with a lip at the rim, a short
  //    brim, vents, stickers, an action camera on the front and a black chin strap
  {
    const C = [0, top - 0.094, 0.006];
    const R = [0.128, 0.128, 0.147];
    const rimY = (phi) => eyeY + 0.046 - 0.1 * ((1 - Math.cos(phi)) / 2) ** 1.2;
    const at = (phi, theta, grow = 1) => [C[0] + R[0] * grow * Math.sin(theta) * Math.sin(phi), C[1] + R[1] * grow * Math.cos(theta), C[2] + R[2] * grow * Math.sin(theta) * Math.cos(phi)];
    const normalAt = (phi, theta) => {
      const p = at(phi, theta);
      const n = [(p[0] - C[0]) / R[0] ** 2, (p[1] - C[1]) / R[1] ** 2, (p[2] - C[2]) / R[2] ** 2];
      const l = Math.hypot(...n);
      return n.map((v) => v / l);
    };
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
    const lip = grid(1, 36, (u, v) => {
      const phi = u * Math.PI * 2;
      const p = at(phi, thetaMax(phi));
      const k = 1 - v * 0.13;
      return [C[0] + (p[0] - C[0]) * k, p[1] + v * 0.004, C[2] + (p[2] - C[2]) * k];
    });
    // a short visor lip over the brow
    const brim = grid(1, 12, (u, v) => {
      const phi = (u - 0.5) * 1.2;
      const p = at(phi, thetaMax(phi));
      const reach = 0.026 * Math.cos((u - 0.5) * Math.PI) * v;
      return [p[0] + Math.sin(phi) * reach, p[1] - reach * 0.25, p[2] + Math.cos(phi) * reach];
    });
    addGear(merge([shell, lip, brim]), 'Head', [0.045, 0.048, 0.055]);

    // vents (dark ovals) and stickers (bright patches, some with a second colour in the middle)
    const add = (g, c) => addGear(g, 'Head', c);
    const patch = (phi0, theta0, a, b, grow, square = 0) =>
      grid(1, 16, (u, v) => {
        const ang = u * Math.PI * 2;
        // a rounded square when `square` > 0
        const sq = 1 + square * (Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang))) ** -1 - 1);
        return at(phi0 + (v * sq * b * Math.sin(ang)) / (R[0] * Math.sin(theta0)), theta0 + (v * sq * a * Math.cos(ang)) / R[1], grow);
      }, true);
    for (const s of [1, -1]) {
      add(patch(s * 0.42, 0.62, 0.011, 0.009, 1.008), [0.012, 0.012, 0.014]);
      add(patch(s * 0.35, 0.26, 0.012, 0.009, 1.008), [0.012, 0.012, 0.014]);
      add(patch(Math.PI + s * 0.45, 0.8, 0.011, 0.009, 1.008), [0.012, 0.012, 0.014]);
    }
    const sticker = (phi, theta, a, b, c1, c2, square = 0) => {
      add(patch(phi, theta, a, b, 1.01, square), c1);
      if (c2) add(patch(phi, theta, a * 0.55, b * 0.55, 1.013, square), c2);
    };
    // the wearer's left side (+x, phi > 0)
    sticker(1.25, 0.95, 0.016, 0.022, [0.92, 0.92, 0.9], [0.12, 0.3, 0.75], 0.8);
    sticker(1.75, 0.62, 0.013, 0.013, [0.85, 0.15, 0.15], [0.95, 0.95, 0.92]);
    sticker(0.9, 0.5, 0.01, 0.016, [0.98, 0.82, 0.12], null, 0.7);
    sticker(2.25, 1.05, 0.012, 0.012, [0.2, 0.65, 0.35], [0.95, 0.95, 0.92]);
    // his right side
    sticker(-1.2, 0.9, 0.014, 0.024, [0.95, 0.95, 0.92], [0.85, 0.15, 0.2], 0.85);
    sticker(-1.8, 0.55, 0.013, 0.013, [0.15, 0.4, 0.85], [0.98, 0.82, 0.12]);
    sticker(-0.85, 0.42, 0.012, 0.012, [0.95, 0.5, 0.12], null);
    sticker(-2.3, 1.0, 0.011, 0.017, [0.6, 0.25, 0.7], null, 0.7);
    // the back
    sticker(Math.PI - 0.38, 0.72, 0.015, 0.015, [0.98, 0.84, 0.1], [0.15, 0.15, 0.15]);
    sticker(Math.PI + 0.3, 0.6, 0.012, 0.018, [0.2, 0.45, 0.9], [0.95, 0.95, 0.92], 0.8);
    sticker(Math.PI + 0.05, 1.08, 0.01, 0.026, [0.92, 0.92, 0.9], null, 0.9);
    // the front, either side of the camera
    sticker(0.5, 0.95, 0.011, 0.015, [0.95, 0.95, 0.92], [0.1, 0.1, 0.1], 0.8);
    sticker(-0.45, 0.88, 0.012, 0.02, [0.95, 0.95, 0.92], [0.15, 0.35, 0.8], 0.85);
    // a few more, crowding the sides as on a well-used lid
    sticker(1.45, 0.38, 0.012, 0.016, [0.1, 0.7, 0.85], null, 0.6);
    sticker(2.0, 0.85, 0.011, 0.011, [0.98, 0.95, 0.9], [0.9, 0.3, 0.1]);
    sticker(-1.5, 0.35, 0.013, 0.013, [0.9, 0.2, 0.5], [0.98, 0.95, 0.9]);
    sticker(-2.05, 0.8, 0.012, 0.018, [0.98, 0.82, 0.12], [0.1, 0.1, 0.1], 0.8);
    sticker(Math.PI - 0.1, 0.35, 0.012, 0.012, [0.85, 0.15, 0.15], null);

    // the action camera: a small black box on a mount at the front of the crown, lens forward
    {
      const th = 0.8; // far enough forward that its top stays under the shell's (skin.js scales by full height)
      const base = at(0, th);
      const n = normalAt(0, th);
      const fwd = [0, 0, 1];
      const up = [0, 1, 0];
      const place = (g, o) => {
        for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) g.pos[i + k] += o[k];
        return g;
      };
      const mount = place(blob([0, 0, 0], [0.014, 0.004, 0.016], 0.5, 4), base.map((v, k) => v + n[k] * 0.003));
      const cpos = base.map((v, k) => v + n[k] * 0.006 + up[k] * 0.017 + fwd[k] * 0.004);
      const body = place(blob([0, 0, 0], [0.02, 0.016, 0.014], 0.35, 4), cpos);
      const lens = place(blob([0, 0, 0], [0.0075, 0.0075, 0.004], 0.9, 4), cpos.map((v, k) => v + fwd[k] * 0.014 + [0.006, 0.002, 0][k]));
      const glass = place(blob([0, 0, 0], [0.005, 0.005, 0.0015], 0.9, 3), cpos.map((v, k) => v + fwd[k] * 0.018 + [0.006, 0.002, 0][k]));
      add(mount, [0.05, 0.05, 0.055]);
      add(body, [0.03, 0.03, 0.034]);
      add(lens, [0.22, 0.22, 0.24]);
      add(glass, [0.02, 0.03, 0.06]);
    }

    // the black chin strap: in front of and behind each ear, meeting below it, under the chin
    const head = surfaceOf(K.primOf('Wolf3D_Head'), 0.01);
    const strapParts = [];
    const onHead = (guides) => {
      const pts = [];
      for (let i = 0; i < guides.length - 1; i++) {
        for (let t = 0; t < 1; t += 0.1) pts.push(guides[i].map((v, k) => v + (guides[i + 1][k] - v) * t));
      }
      pts.push(guides[guides.length - 1]);
      let o = pts.map((p) => head(p));
      for (let pass = 0; pass < 3; pass++) {
        o = o.map((q, i) => {
          if (i === 0 || i === o.length - 1) return q;
          const avg = (f) => [0, 1, 2].map((k) => (f(o[i - 1])[k] + 2 * f(q)[k] + f(o[i + 1])[k]) / 4);
          return { p: avg((w) => w.p), n: avg((w) => w.n) };
        });
      }
      return ribbon(o.map((q) => q.p), o.map((q) => q.n.map((v, _, a) => v / Math.hypot(...a))), 0.012, 0.005);
    };
    for (const s of [1, -1]) {
      const below = [s * 0.07, eyeY - 0.06, 0.03];
      strapParts.push(onHead([[s * 0.076, eyeY + 0.02, 0.05], [s * 0.072, eyeY - 0.02, 0.045], below]));
      strapParts.push(onHead([[s * 0.078, eyeY + 0.01, -0.035], [s * 0.074, eyeY - 0.04, -0.005], below]));
      strapParts.push(onHead([below, [s * 0.055, eyeY - 0.09, 0.06], [s * 0.03, eyeY - 0.112, 0.088], [0, eyeY - 0.118, 0.092]]));
    }
    addGear(merge(strapParts), 'Head', [0.05, 0.05, 0.055]);

    // wrap-around sunglasses: one curved band across the eyes and two arms
    const lensPoint = (phi, y) => [0.086 * Math.sin(phi), y, eyeZ - 0.074 + 0.094 * Math.cos(phi)];
    const span = 0.98;
    const eyePhi = 0.36;
    const band = grid(4, 24, (u, v) => {
      const phi = (u - 0.5) * 2 * span;
      const over = Math.exp(-(((Math.abs(phi) - eyePhi) / 0.34) ** 2));
      const high = eyeY + 0.012 + 0.008 * over;
      const low = eyeY - 0.006 - 0.02 * over;
      return lensPoint(phi, high + (low - high) * v);
    });
    const armOf = (side) =>
      grid(1, 4, (u, v) => {
        const a = lensPoint(side * span, eyeY + 0.014 - v * 0.007);
        return [a[0] + side * 0.016 * u, a[1] + 0.004 * u, a[2] - 0.075 * u];
      }, side > 0);
    addGear(merge([band, armOf(1), armOf(-1)]), 'Head', [0.03, 0.03, 0.035]);
  }

  // 8. the XR logo: a patch laid over the T-shirt's chest (wider than the centre strip the
  //    coat's mirrored halves allow), every vertex dropped onto the cloth under it, so it
  //    follows the chest; skinned like the cloth beneath. Cut out by its alpha.
  {
    const tee = K.primOf('Wolf3D_Outfit_Top');
    const W = 0.235;
    const H = (W * 94) / 240;
    const cy = 1.39;
    const uv = [];
    const pts = grid(6, 16, (u, v) => {
      const x = (u - 0.5) * W;
      const y = cy + (0.5 - v) * H;
      uv.push(u, v);
      // the frontmost cloth within a centimetre, so the patch never sinks into a fold
      let near = Infinity;
      for (const [dx, dy] of [[0, 0], [0.01, 0], [-0.01, 0], [0, 0.01], [0, -0.01]]) near = Math.min(near, rayHit(tee, [x + dx, y + dy, 0.5], [0, 0, -1]));
      return [x, y, 0.5 - near + 0.004];
    });
    const { data } = await sharp(Buffer.from(logoSvg())).resize(LW, LH).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const tex = doc.createTexture('xr').setMimeType('image/png').setImage(await sharp(data, { raw: { width: LW, height: LH, channels: 4 } }).png().toBuffer());
    const m = K.material('xr', [1, 1, 1], { rough: 0.85 }).setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5);
    K.addLike('ChestLogo', { ...pts, uv }, m, 'Wolf3D_Outfit_Top');
  }

  // 9. the pads' hard parts, modelled in Blender (tools/rootbeer_pads.py -> tools/data/rootbeer_pads.glb,
  //    fitted there to this model's own limbs): on each knee a padded body, a hard cap with
  //    rivets, a strap above (on the thigh, with a small red logo) and below; on each elbow a cap,
  //    a forearm shell and three straps. The file holds the LEFT side; the right is its mirror.
  //    Each part is rigid on the bone named here; what wraps the limb is painted (steps 1 and 2).
  if (!process.env.ROOTBEER_NO_PADS) {
    const io = new NodeIO();
    const pads = await io.read(new URL('./data/rootbeer_pads.glb', import.meta.url).pathname);
    for (const node of pads.getRoot().listNodes()) {
      const part = PAD_PARTS[node.getName()];
      if (!node.getMesh()) continue;
      if (!part) throw new Error('rootbeer_pads.glb: no entry in PAD_PARTS for ' + node.getName());
      const prim = node.getMesh().listPrimitives()[0];
      const pos = Float32Array.from(prim.getAttribute('POSITION').getArray());
      const idx = Uint16Array.from(prim.getIndices().getArray());
      addGear({ pos, idx }, 'Left' + part.joint, part.color);
      const mp = Float32Array.from(pos);
      for (let k = 0; k < mp.length; k += 3) mp[k] = -mp[k];
      const mi = Uint16Array.from(idx);
      for (let k = 0; k < mi.length; k += 3) [mi[k + 1], mi[k + 2]] = [mi[k + 2], mi[k + 1]];
      addGear({ pos: mp, idx: mi }, 'Right' + part.joint, part.color);
    }
  }

  // every node here shares the Head mesh's parent and transform (the identity for this model)
  K.addRigidParts('Gear', gear, K.material('gear', [1, 1, 1], { rough: 0.42 }), 'Wolf3D_Head');
}
