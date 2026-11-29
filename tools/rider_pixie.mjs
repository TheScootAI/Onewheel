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
// The model stands in a T-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';
import { kit, blob, merge, paintThrough } from './rider_kit.mjs';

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
}
