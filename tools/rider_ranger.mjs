// "Ranger": a backcountry ranger, built from the Ready Player Me sample character
// (examples/models/gltf/readyplayer.me.glb in the three.js repository, the same source as
// Gent and Rootbeer). Used by tools/build_riders.mjs.
//
// What makes him read from behind on the trail, where the chase camera sees him: a wide flat
// brimmed campaign hat with a pinched crown, a red and black buffalo-check flannel shirt, and
// an ochre day pack. Khaki trousers, brown boots, short brown hair, clean shaven.
//
// The model stands in an A-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';
import { kit, neutral, paintThrough, grid, merge, blob, srgb } from './rider_kit.mjs';

export async function restyleAsRanger(doc) {
  const K = kit(doc);

  // hat (with the hair) and moustache off
  K.nodeOf('Wolf3D_Headwear').dispose();
  K.nodeOf('Wolf3D_Beard').dispose();

  const eyeL = K.primOf('EyeLeft').getAttribute('POSITION').getArray();
  let eyeY = 0;
  for (let i = 1; i < eyeL.length; i += 3) eyeY += eyeL[i] / (eyeL.length / 3);
  const headP = K.primOf('Wolf3D_Head').getAttribute('POSITION').getArray();
  let top = -Infinity;
  for (let i = 1; i < headP.length; i += 3) top = Math.max(top, headP[i]);

  // 1. flannel shirt: the coat cut off at the hip, in buffalo check
  {
    const prim = K.primOf('Wolf3D_Outfit_Top');
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const idx = prim.getIndices().getArray();
    const HEM = 0.88;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      if (P[idx[i] * 3 + 1] >= HEM || P[idx[i + 1] * 3 + 1] >= HEM || P[idx[i + 2] * 3 + 1] >= HEM) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    for (let i = 1; i < P.length; i += 3) if (P[i] < HEM - 0.03) P[i] = HEM - 0.03;
    pos.setArray(P);
    prim.setIndices(K.accessor('SCALAR', new Uint16Array(kept)));

    const S = 1024;
    const img = Buffer.alloc(S * S * 3);
    const RED = [150, 22, 24];
    const DARK = [78, 14, 16];
    const BLACK = [22, 16, 16];
    for (let i = 0; i < S * S; i++) img.set(RED, i * 3);
    let seed = 11;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    // The check is laid out on the body, symmetric in x (this coat's halves share texture space):
    // around the torso by arc length, along the arms by distance from the middle.
    const SQ = 0.075;
    paintThrough(
      prim,
      S,
      () => true,
      (x, y, z, o) => {
        const ax = Math.abs(x);
        const h = ax > 0.24 ? ax : 0.16 * Math.atan2(ax, z + 0.01);
        const v = ax > 0.24 ? y + z : y;
        const a = (((h / SQ) % 1) + 1) % 1 < 0.5;
        const b = (((v / SQ) % 1) + 1) % 1 < 0.5;
        const c = a && b ? BLACK : a || b ? DARK : RED;
        const n = 0.9 + rnd() * 0.2;
        img[o * 3] = Math.min(255, c[0] * n);
        img[o * 3 + 1] = Math.min(255, c[1] * n);
        img[o * 3 + 2] = Math.min(255, c[2] * n);
      },
      0.03,
    );
    prim.getMaterial().setBaseColorTexture(await K.texture('flannel', img, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.95).setDoubleSided(true);
  }

  // 2. khaki trousers
  {
    const mat = K.primOf('Wolf3D_Outfit_Bottom').getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 215);
    const khaki = [0.66, 0.56, 0.4];
    for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = Math.round(out[i + k] * khaki[k]);
    mat.setBaseColorTexture(await K.texture('trousers', out, size)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
  }

  // 3. brown leather boots, dark soles
  {
    const prim = K.primOf('Wolf3D_Outfit_Footwear');
    const mat = prim.getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 200);
    mat.setBaseColorTexture(await K.texture('boots', out, size)).setRoughnessFactor(0.7);
    const leather = srgb(0.4, 0.24, 0.12);
    const sole = srgb(0.1, 0.08, 0.07);
    K.setColors(prim, (p) => (p[1] < 0.03 ? sole : leather));
  }

  // 4. short brown hair painted on the scalp (under the hat it shows at the back and sides)
  {
    const prim = K.primOf('Wolf3D_Head');
    const mat = prim.getMaterial();
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const hair = (x, y, z) => {
      const crown = (y - (eyeY + 0.045 - Math.max(0, z) * 0.1)) / 0.012;
      const back = Math.min((-0.005 - z) / 0.012, (y - (eyeY - 0.08)) / 0.012);
      const sideburn = Math.min((0.035 - z) / 0.01, (Math.abs(x) - 0.068) / 0.006, (y - (eyeY - 0.04)) / 0.01);
      return Math.max(0, Math.min(1, Math.max(crown, back, sideburn)));
    };
    let seed = 5;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    paintThrough(
      prim,
      info.width,
      (X, Y, Z) => [0, 1, 2].some((k) => hair(X[k], Y[k], Z[k]) > 0),
      (x, y, z, o) => {
        const h = hair(x, y, z);
        if (h <= 0) return;
        const g = 0.8 + rnd() * 0.4;
        const k = h * 0.95;
        data[o * 3] = data[o * 3] * (1 - k) + 82 * g * k;
        data[o * 3 + 1] = data[o * 3 + 1] * (1 - k) + 54 * g * k;
        data[o * 3 + 2] = data[o * 3 + 2] * (1 - k) + 34 * g * k;
      },
      0.03,
    );
    mat.setBaseColorTexture(await K.texture('head', data, info.width));
  }

  // 5. campaign hat: a wide flat brim and a crown pinched to a peak (the "Montana pinch")
  {
    const yb = eyeY + 0.062; // brim, level all round, just above the brow
    const cz = 0.012; // skull centre in z
    const base = [0.112, 0.132]; // crown half widths at the brim (x, z): clears the head
    const peak = top + 0.03; // the hat may not add much height: skin.js scales the rider by its full height
    const crown = grid(10, 32, (u, v) => {
      const phi = u * Math.PI * 2;
      const dent = Math.cos(2 * phi) ** 2; // four dents, front, back and sides... between them, ridges
      const t = v;
      const r = 1 - t ** 2.2 * (0.82 + 0.1 * dent);
      const y = yb + (peak - yb) * (t * (1 - 0.18 * dent * t));
      return [base[0] * r * Math.sin(phi), y, cz + base[1] * r * Math.cos(phi)];
    }, true);
    const brim = grid(2, 32, (u, v) => {
      const phi = u * Math.PI * 2;
      const k = 1 + v * 0.95; // out to about 23 cm
      return [base[0] * k * Math.sin(phi) * 1.04, yb - 0.004 * v, cz + base[1] * k * Math.cos(phi)];
    });
    const band = grid(1, 32, (u, v) => {
      const phi = u * Math.PI * 2;
      return [(base[0] + 0.002) * Math.sin(phi), yb + 0.004 + v * 0.016, cz + (base[1] + 0.002) * Math.cos(phi)];
    }, true);
    K.addRigid('Hat', merge([crown, brim]), K.material('felt', [0.5, 0.4, 0.26], { rough: 0.95 }), 'Head', 'Wolf3D_Head');
    K.addRigid('HatBand', merge([band]), K.material('hatband', [0.18, 0.12, 0.08], { rough: 0.8 }), 'Head', 'Wolf3D_Head');
  }

  // 6. a day pack on the back, rigid on the upper spine, with a rolled mat on top
  {
    const sp = K.jointPos('Spine2');
    const P = K.primOf('Wolf3D_Outfit_Top').getAttribute('POSITION').getArray();
    let back = Infinity;
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 0.1 && Math.abs(P[i + 1] - sp[1]) < 0.12) back = Math.min(back, P[i + 2]);
    const cy = sp[1] - 0.11; // low enough that the mat on top clears the head
    const pack = blob([0, cy, back - 0.07], [0.15, 0.19, 0.065], 0.55);
    const lid = blob([0, cy + 0.17, back - 0.075], [0.135, 0.045, 0.06], 0.7);
    K.addRigid('Pack', merge([pack, lid]), K.material('pack', [0.78, 0.55, 0.14], { rough: 0.85 }), 'Spine2', 'Wolf3D_Outfit_Top');
    const roll = grid(4, 16, (u, v) => {
      const a = u * Math.PI * 2;
      const x = (v - 0.5) * 0.3;
      const end = 1 - Math.max(0, Math.abs(v - 0.5) * 2 - 0.85) * 4; // rounded ends
      return [x, cy + 0.255 + 0.045 * Math.sin(a) * end, back - 0.07 + 0.045 * Math.cos(a) * end];
    }, true);
    K.addRigid('Bedroll', merge([roll]), K.material('bedroll', [0.12, 0.3, 0.45], { rough: 0.9 }), 'Spine2', 'Wolf3D_Outfit_Top');
  }
}
