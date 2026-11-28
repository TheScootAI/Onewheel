// "Rootbeer": the owner's riding kit, built from the Ready Player Me sample character.
//
// Used by tools/build_riders.mjs. The source model is a man in a long wedding coat and a
// cowboy hat; this turns it into what the owner wears on the trail (from a photo):
//   dark brimmed skate helmet, wrap-around sunglasses, black hoodie with a chest roundel,
//   olive trousers with black knee pads, fingerless wrist guards, blue canvas shoes with
//   white soles, greying moustache.
// Everything is done on the glTF document, so the result is an ordinary rigged character
// that skin.js / rider.js / ragdoll.js drive like any other (see add-scanned-asset).
//
// The model stands in an A-pose facing +z, y up, metres, soles at y = 0; its left is +x.
import sharp from 'sharp';

const srgb = (r, g, b) => [r, g, b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); // -> linear, as glTF wants
const WHITE = [1, 1, 1];

// --- small geometry helpers ---------------------------------------------------------------

function vertexNormals(pos, idx) {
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
function grid(rows, cols, f, flip = false) {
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

function merge(parts) {
  const pos = [];
  const idx = [];
  for (const p of parts) {
    const base = pos.length / 3;
    pos.push(...p.pos);
    for (const i of p.idx) idx.push(i + base);
  }
  return { pos: new Float32Array(pos), idx: new Uint16Array(idx) };
}

// --- the restyle --------------------------------------------------------------------------

export async function restyleAsOwner(doc) {
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const skin = root.listSkins()[0];
  const joints = skin.listJoints();
  const jointIndex = (name) => {
    const i = joints.findIndex((j) => j.getName() === name);
    if (i < 0) throw new Error(`no joint ${name}`);
    return i;
  };
  // joint positions in the bind pose, from the inverse bind matrices (column-major)
  const ibm = skin.getInverseBindMatrices().getArray();
  const jointPos = (name) => {
    const m = ibm.subarray(jointIndex(name) * 16, jointIndex(name) * 16 + 16);
    // inverse of a rigid-ish matrix: p = -R^T t (scale is uniform 1 for this model)
    const [tx, ty, tz] = [m[12], m[13], m[14]];
    return [-(m[0] * tx + m[1] * ty + m[2] * tz), -(m[4] * tx + m[5] * ty + m[6] * tz), -(m[8] * tx + m[9] * ty + m[10] * tz)];
  };
  const nodeOf = (name) => {
    const n = root.listNodes().find((x) => x.getName() === name);
    if (!n) throw new Error(`no mesh node ${name}`);
    return n;
  };
  const primOf = (name) => nodeOf(name).getMesh().listPrimitives()[0];
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const setColors = (prim, fn) => {
    const pos = prim.getAttribute('POSITION');
    const col = new Float32Array(pos.getCount() * 3);
    const p = [];
    for (let i = 0; i < pos.getCount(); i++) col.set(fn(pos.getElement(i, p), i), i * 3);
    prim.setAttribute('COLOR_0', accessor('VEC3', col));
  };
  const texture = async (name, raw, size) => doc.createTexture(name).setMimeType('image/png').setImage(await sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer());
  /** The model's own texture as neutral cloth: greyscale, mean brightness `mean` (0..255). */
  const neutral = async (tex, mean) => {
    const { data, info } = await sharp(Buffer.from(tex.getImage())).greyscale().raw().toBuffer({ resolveWithObject: true });
    let sum = 0;
    for (const v of data) sum += v;
    const k = mean / (sum / data.length);
    const out = Buffer.alloc(info.width * info.height * 3);
    for (let i = 0; i < data.length; i++) out.fill(Math.min(255, Math.round(data[i] * k)), i * 3, i * 3 + 3);
    return { out, size: info.width };
  };

  // 1. hat off (it carried the hair too; the helmet covers the head)
  nodeOf('Wolf3D_Headwear').dispose();

  // 2. hoodie: the coat cut off at the hip, in black, with a chest emblem
  {
    const prim = primOf('Wolf3D_Outfit_Top');
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const idx = prim.getIndices().getArray();
    const HEM = 0.9;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      if (P[idx[i] * 3 + 1] >= HEM || P[idx[i + 1] * 3 + 1] >= HEM || P[idx[i + 2] * 3 + 1] >= HEM) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    for (let i = 1; i < P.length; i += 3) if (P[i] < HEM - 0.03) P[i] = HEM - 0.03; // a level hem
    pos.setArray(P);
    prim.setIndices(accessor('SCALAR', new Uint16Array(kept)));

    // black cotton with a little weave noise
    const S = 1024;
    const img = Buffer.alloc(S * S * 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < S * S; i++) img.fill(22 + Math.floor(rnd() * 10), i * 3, i * 3 + 3);
    // One chest emblem, painted through the mesh: every texel of every front-facing chest
    // triangle is coloured by where it sits on the chest, so it survives the UV seams.
    // It is a plain roundel (red disc, white ring), centred, because this jacket's left
    // and right halves share texture space: anything off-centre shows up mirrored. Texels
    // that other parts of the garment also use are left alone.
    const emblem = { x: 0, y: 1.335, r: 0.045, paint: (d) => (d < 0.62 ? [176, 30, 34] : d < 0.78 ? [20, 20, 20] : d < 1 ? [226, 226, 226] : null) };
    const uv = prim.getAttribute('TEXCOORD_0').getArray();
    const inZone = (X, Y, Z) => Math.min(...Z) > 0.02 && Math.max(...X) > emblem.x - emblem.r && Math.min(...X) < emblem.x + emblem.r && Math.max(...Y) > emblem.y - emblem.r && Math.min(...Y) < emblem.y + emblem.r;
    const taken = new Uint8Array(S * S); // texels used by triangles away from the emblem
    for (const pass of ['mask', 'paint']) {
      for (let t = 0; t < kept.length; t += 3) {
        const v = [kept[t], kept[t + 1], kept[t + 2]];
        const X = v.map((i) => P[i * 3]);
        const Y = v.map((i) => P[i * 3 + 1]);
        const Z = v.map((i) => P[i * 3 + 2]);
        if (inZone(X, Y, Z) !== (pass === 'paint')) continue;
        const U = v.map((i) => uv[i * 2] * S);
        const V = v.map((i) => uv[i * 2 + 1] * S);
        const den = (V[1] - V[2]) * (U[0] - U[2]) + (U[2] - U[1]) * (V[0] - V[2]);
        if (Math.abs(den) < 1e-9) continue;
        for (let py = Math.floor(Math.min(...V)); py <= Math.ceil(Math.max(...V)); py++) {
          for (let px = Math.floor(Math.min(...U)); px <= Math.ceil(Math.max(...U)); px++) {
            const a = ((V[1] - V[2]) * (px + 0.5 - U[2]) + (U[2] - U[1]) * (py + 0.5 - V[2])) / den;
            const b = ((V[2] - V[0]) * (px + 0.5 - U[2]) + (U[0] - U[2]) * (py + 0.5 - V[2])) / den;
            const c = 1 - a - b;
            if (a < -0.02 || b < -0.02 || c < -0.02 || px < 0 || py < 0 || px >= S || py >= S) continue;
            if (pass === 'mask') {
              taken[py * S + px] = 1;
              continue;
            }
            if (taken[py * S + px]) continue;
            const dx = (a * X[0] + b * X[1] + c * X[2] - emblem.x) / emblem.r;
            const dy = (a * Y[0] + b * Y[1] + c * Y[2] - emblem.y) / emblem.r;
            const rgb = emblem.paint(Math.hypot(dx, dy));
            if (rgb) img.set(rgb, (py * S + px) * 3);
          }
        }
      }
    }
    const mat = prim.getMaterial();
    mat.setBaseColorTexture(await texture('hoodie', img, S)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.92).setDoubleSided(true);
  }

  // 3. olive trousers with black knee pads
  {
    const prim = primOf('Wolf3D_Outfit_Bottom');
    const mat = prim.getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 215);
    const olive = [0.47, 0.46, 0.33];
    for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = Math.round(out[i + k] * olive[k]);
    mat.setBaseColorTexture(await texture('trousers', out, size)).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
    const knees = [jointPos('LeftLeg'), jointPos('RightLeg')];
    const pad = srgb(0.07, 0.07, 0.075);
    const pos = prim.getAttribute('POSITION');
    const P = pos.getArray();
    const N = prim.getAttribute('NORMAL').getArray();
    const isPad = (p) => knees.some((k) => Math.abs(p[0] - k[0]) < 0.085 && p[1] > k[1] - 0.085 && p[1] < k[1] + 0.075 && p[2] > k[2] - 0.005);
    setColors(prim, (p, i) => {
      if (!isPad(p)) return WHITE;
      for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * 0.013; // pads stand proud of the cloth
      return pad;
    });
    pos.setArray(P);
  }

  // 4. blue canvas shoes, white rubber soles
  {
    const prim = primOf('Wolf3D_Outfit_Footwear');
    const mat = prim.getMaterial();
    const { out, size } = await neutral(mat.getBaseColorTexture(), 200);
    mat.setBaseColorTexture(await texture('shoes', out, size)).setRoughnessFactor(0.85);
    const canvas = srgb(0.2, 0.33, 0.6);
    const rubber = srgb(1, 1, 0.97);
    setColors(prim, (p) => (p[1] < 0.03 ? rubber : canvas));
  }

  // 5. fingerless wrist guards: the hand in black, a red strap at the wrist, fingers bare
  {
    const prim = primOf('Wolf3D_Body');
    const wrists = [jointPos('LeftHand'), jointPos('RightHand')];
    const knuckles = [jointPos('LeftHandMiddle1'), jointPos('RightHandMiddle1')];
    const guard = srgb(0.07, 0.07, 0.075);
    const strap = srgb(0.85, 0.1, 0.1);
    // the source tints a small skin texture with its colour factor: replace both with one skin tone
    prim.getMaterial().setBaseColorTexture(null).setBaseColorFactor([...srgb(0.84, 0.66, 0.57), 1]).setRoughnessFactor(0.75);
    const palm = Math.hypot(...knuckles[0].map((v, k) => v - wrists[0][k])); // wrist to knuckles
    setColors(prim, (p) => {
      const d = Math.min(...wrists.map((w) => Math.hypot(p[0] - w[0], p[1] - w[1], p[2] - w[2])));
      if (d > palm * 1.05) return WHITE; // fingers, and the ankles further down
      return d < palm * 0.3 ? strap : guard;
    });
  }

  // 5b. short greying hair on the scalp (the hat took the hair with it), painted through the mesh
  {
    const prim = primOf('Wolf3D_Head');
    const mat = prim.getMaterial();
    const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const S = info.width;
    const P = prim.getAttribute('POSITION').getArray();
    const uv = prim.getAttribute('TEXCOORD_0').getArray();
    const idx = prim.getIndices().getArray();
    const eye = primOf('EyeLeft').getAttribute('POSITION').getArray();
    let eyeY = 0;
    for (let i = 1; i < eye.length; i += 3) eyeY += eye[i] / (eye.length / 3);
    // 0..1 how much hair at a point of the head: the crown, the back, and down in front of the ears
    const hair = (x, y, z) => {
      const crown = (y - (eyeY + 0.045 - Math.max(0, z) * 0.1)) / 0.012;
      const back = Math.min((-0.005 - z) / 0.012, (y - (eyeY - 0.075)) / 0.012);
      const sideburn = Math.min((0.035 - z) / 0.01, (Math.abs(x) - 0.068) / 0.006, (y - (eyeY - 0.045)) / 0.01);
      return Math.max(0, Math.min(1, Math.max(crown, back, sideburn)));
    };
    let seed = 3;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]];
      const X = v.map((i) => P[i * 3]);
      const Y = v.map((i) => P[i * 3 + 1]);
      const Z = v.map((i) => P[i * 3 + 2]);
      if (!v.some((_, k) => hair(X[k], Y[k], Z[k]) > 0)) continue;
      const U = v.map((i) => uv[i * 2] * S);
      const V = v.map((i) => uv[i * 2 + 1] * S);
      const den = (V[1] - V[2]) * (U[0] - U[2]) + (U[2] - U[1]) * (V[0] - V[2]);
      if (Math.abs(den) < 1e-9) continue;
      for (let py = Math.floor(Math.min(...V)); py <= Math.ceil(Math.max(...V)); py++) {
        for (let px = Math.floor(Math.min(...U)); px <= Math.ceil(Math.max(...U)); px++) {
          const a = ((V[1] - V[2]) * (px + 0.5 - U[2]) + (U[2] - U[1]) * (py + 0.5 - V[2])) / den;
          const b = ((V[2] - V[0]) * (px + 0.5 - U[2]) + (U[0] - U[2]) * (py + 0.5 - V[2])) / den;
          const c = 1 - a - b;
          if (a < -0.03 || b < -0.03 || c < -0.03 || px < 0 || py < 0 || px >= S || py >= S) continue;
          const h = hair(a * X[0] + b * X[1] + c * X[2], a * Y[0] + b * Y[1] + c * Y[2], a * Z[0] + b * Z[1] + c * Z[2]);
          if (h <= 0) continue;
          const o = (py * S + px) * 3;
          const g = 70 + rnd() * 50; // salt and pepper
          const k = h * 0.92;
          data[o] = data[o] * (1 - k) + g * 1.02 * k;
          data[o + 1] = data[o + 1] * (1 - k) + g * 0.97 * k;
          data[o + 2] = data[o + 2] * (1 - k) + g * 0.93 * k;
        }
      }
    }
    mat.setBaseColorTexture(await texture('head', data, S));
  }

  // 6. moustache going grey
  primOf('Wolf3D_Beard').getMaterial().setBaseColorTexture(null).setBaseColorFactor([...srgb(0.34, 0.31, 0.29), 1]).setMetallicFactor(0).setRoughnessFactor(0.8);

  // 7. helmet and sunglasses, skinned rigidly to the head
  {
    const head = primOf('Wolf3D_Head').getAttribute('POSITION').getArray();
    let top = -Infinity;
    for (let i = 1; i < head.length; i += 3) top = Math.max(top, head[i]);
    const eyeL = primOf('EyeLeft').getAttribute('POSITION').getArray();
    let eyeY = 0;
    let eyeZ = -Infinity;
    for (let i = 0; i < eyeL.length; i += 3) {
      eyeY += eyeL[i + 1] / (eyeL.length / 3);
      eyeZ = Math.max(eyeZ, eyeL[i + 2]);
    }
    const headJoint = jointIndex('Head');
    const parent = nodeOf('Wolf3D_Head').getParentNode();
    const addRigid = (name, { pos, idx }, material) => {
      const n = pos.length / 3;
      const J = new Uint16Array(n * 4);
      const W = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        J[i * 4] = headJoint;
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
      const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setSkin(skin);
      (parent || root.listScenes()[0]).addChild(node);
    };

    // Skate helmet: an ellipsoid shell over the skull, cut along a plane that sits above the
    // brow and drops to the nape, with a short brim like a cap's.
    const C = [0, top - 0.1, 0.008]; // centre of the skull
    const R = [0.122, 0.132, 0.146];
    const rimY = (z) => eyeY + 0.05 - (0.14 - z) * 0.42; // the cut plane: above the brow, down to the nape
    const shellPoint = (phi, theta) => [C[0] + R[0] * Math.sin(theta) * Math.sin(phi), C[1] + R[1] * Math.cos(theta), C[2] + R[2] * Math.sin(theta) * Math.cos(phi)];
    const thetaMax = (phi) => {
      let lo = 0.3;
      let hi = Math.PI * 0.8;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2;
        const p = shellPoint(phi, mid);
        if (p[1] > rimY(p[2])) lo = mid;
        else hi = mid;
      }
      return lo;
    };
    const shell = grid(10, 28, (u, v) => {
      const phi = u * Math.PI * 2;
      return shellPoint(phi, 0.001 + v * (thetaMax(phi) - 0.001));
    }, true);
    const brim = grid(1, 10, (u, v) => {
      const phi = (u - 0.5) * 1.35; // about 39 degrees either side of straight ahead
      const p = shellPoint(phi, thetaMax(phi));
      const reach = 0.04 * Math.cos((u - 0.5) * Math.PI) * v;
      return [p[0] + Math.sin(phi) * reach, p[1] - reach * 0.3, p[2] + Math.cos(phi) * reach];
    });
    const helmetMat = doc.createMaterial('helmet').setBaseColorFactor([...srgb(0.075, 0.09, 0.13), 1]).setRoughnessFactor(0.55).setMetallicFactor(0).setDoubleSided(true);
    addRigid('Helmet', merge([shell, brim]), helmetMat);

    // Wrap-around sunglasses: one curved band across the eyes, notched for the nose, and two arms.
    const lensPoint = (phi, y) => [0.086 * Math.sin(phi), y, eyeZ - 0.074 + 0.094 * Math.cos(phi)];
    const span = 0.98;
    const eyePhi = 0.36; // where the eyes sit on that curve
    const lens = grid(4, 24, (u, v) => {
      const phi = (u - 0.5) * 2 * span;
      // each lens is tallest over its eye; the frame narrows over the nose and toward the temples
      const over = Math.exp(-(((Math.abs(phi) - eyePhi) / 0.34) ** 2));
      const high = eyeY + 0.012 + 0.008 * over;
      const low = eyeY - 0.006 - 0.02 * over;
      return lensPoint(phi, high + (low - high) * v);
    });
    const arm = (side) =>
      grid(1, 4, (u, v) => {
        const a = lensPoint(side * span, eyeY + 0.014 - v * 0.007);
        return [a[0] + side * 0.016 * u, a[1] + 0.004 * u, a[2] - 0.075 * u];
      }, side > 0);
    const glassMat = doc.createMaterial('sunglasses').setBaseColorFactor([...srgb(0.03, 0.03, 0.035), 1]).setRoughnessFactor(0.22).setMetallicFactor(0.4).setDoubleSided(true);
    addRigid('Sunglasses', merge([lens, arm(1), arm(-1)]), glassMat);
  }
}
