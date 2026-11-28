// Turn Poly Haven photoscans (CC0) into the compact prop set the game loads:
//
//   node tools/build_props.mjs <dir of downloaded models> public/assets/props
//
// <dir>/<asset id>/<asset id>.gltf (+ .bin and textures/), exactly as Poly Haven's glTF
// download lays them out. For every mesh listed in PROPS this welds and simplifies the
// scan to a game-sized triangle budget, recentres it on its base, and writes
//   props.json            quantised geometry, base64 (int16 positions, int8 normals, uint16 uvs)
//   <material>_col.webp   albedo
//   <material>_nrm.webp   normal x,y (OpenGL) in R,G and roughness in B
// The format is JSON + images on purpose: every static host serves those.

import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage: node tools/build_props.mjs <models dir> <out dir>');

// asset -> texture size, and per node: output name, triangle budget
const PROPS = {
  fern_02: { tex: 1024, nodes: { fern_02_a: ['fern_a', 600], fern_02_b: ['fern_b', 1100], fern_02_c: ['fern_c', 1000], fern_02_d: ['fern_d', 600] } },
  grass_medium_01: {
    tex: 1024,
    nodes: {
      grass_medium_01_tall_a_LOD0: ['grass_a', 260], grass_medium_01_tall_b_LOD0: ['grass_b', 260], grass_medium_01_tall_c_LOD0: ['grass_c', 260],
      grass_medium_01_small_a_LOD0: ['grass_d', 320], grass_medium_01_mid_b_LOD0: ['grass_e', 420],
    },
  },
  rock_moss_set_01: { tex: 1024, nodes: { rock_moss_set_01_rock01: ['rock_a', 1400], rock_moss_set_01_rock03: ['rock_b', 1000], rock_moss_set_01_rock05: ['rock_c', 1400] } },
  rock_moss_set_02: { tex: 1024, nodes: { rock_moss_set_02_rock08: ['rock_d', 800], rock_moss_set_02_rock10: ['rock_e', 1000], rock_moss_set_02_rock12: ['rock_f', 1000] } },
  tree_stump_01: { tex: 1024, nodes: { tree_stump_01: ['stump_a', 2600] } },
  tree_stump_02: { tex: 1024, nodes: { tree_stump_02: ['stump_b', 2600] } },
  dead_tree_trunk: { tex: 1024, nodes: { dead_tree_trunk: ['log_a', 2400] } },
  dry_branches_medium_01: { tex: 512, nodes: { dry_branches_medium_01_a: ['branch_a', 700], dry_branches_medium_01_b: ['branch_b', 600], dry_branches_medium_01_c: ['branch_c', 600] } },
  pine_roots: { tex: 1024, nodes: { pine_roots_a: ['roots_a', 2600] } },
};

const b64 = (typed) => Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
fs.mkdirSync(out, { recursive: true });
const manifest = { materials: {}, meshes: {} };

// each mesh is processed in its own document so it can be simplified to its own budget
for (const [id, spec] of Object.entries(PROPS)) {
  const dir = path.join(src, id);
  for (const [nodeName, [name, budget]] of Object.entries(spec.nodes)) {
    const doc = await io.read(path.join(dir, `${id}.gltf`));
    const root = doc.getRoot();
    for (const node of root.listNodes()) if (node.getMesh() && node.getName() !== nodeName) node.dispose();
    await doc.transform(dedup(), weld());
    const node = root.listNodes().find((n) => n.getName() === nodeName);
    const prim = node.getMesh().listPrimitives()[0];
    const before = prim.getIndices().getCount() / 3;
    if (before > budget * 1.15) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: 0.08, lockBorder: false }));
    const pos = prim.getAttribute('POSITION').getArray();
    const nrm = prim.getAttribute('NORMAL').getArray();
    const uv = prim.getAttribute('TEXCOORD_0').getArray();
    const idx = prim.getIndices().getArray();
    const n = pos.length / 3;
    const sc = node.getScale();

    // recentre: x/z on the bounding-box centre, y on the lowest point
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i++) {
      const v = pos[i] * sc[i % 3];
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    }
    const centre = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    const half = Math.max(max[0] - centre[0], max[1] - centre[1], max[2] - centre[2], centre[2] - min[2], centre[0] - min[0]);
    const P = new Int16Array(n * 3);
    const N = new Int8Array(n * 3);
    const U = new Uint16Array(n * 2);
    for (let i = 0; i < n * 3; i++) {
      P[i] = Math.round(((pos[i] * sc[i % 3] - centre[i % 3]) / half) * 32767);
      N[i] = Math.round(Math.max(-1, Math.min(1, nrm[i])) * 127);
    }
    for (let i = 0; i < n; i++) {
      // glTF v runs down the image; three's default textures run up
      U[i * 2] = Math.round(Math.max(0, Math.min(1, uv[i * 2])) * 65535);
      U[i * 2 + 1] = Math.round(Math.max(0, Math.min(1, 1 - uv[i * 2 + 1])) * 65535);
    }
    const I = n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx);
    const material = prim.getMaterial().getName();
    manifest.meshes[name] = {
      material,
      scale: +half.toFixed(5), // metres per 32767 position units
      size: max.map((v, i) => +(v - min[i]).toFixed(3)),
      verts: n,
      tris: I.length / 3,
      index32: n > 65535,
      position: b64(P),
      normal: b64(N),
      uv: b64(U),
      index: b64(I),
    };
    console.log(name.padEnd(10), `${before} -> ${I.length / 3} tris, ${n} verts, ${max.map((v, i) => (v - min[i]).toFixed(2)).join(' x ')} m`);

    if (!manifest.materials[material]) {
      const mat = prim.getMaterial();
      const file = (t) => path.join(dir, t.getURI());
      const size = spec.tex;
      await sharp(file(mat.getBaseColorTexture())).resize(size, size).webp({ quality: 84 }).toFile(path.join(out, `${material}_col.webp`));
      // pack normal.xy + roughness (G of the ARM / roughness map) into one image
      const nor = await sharp(file(mat.getNormalTexture())).resize(size, size).removeAlpha().raw().toBuffer();
      const arm = await sharp(file(mat.getMetallicRoughnessTexture())).resize(size, size).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
      const ch = arm.info.channels;
      const packed = Buffer.alloc(size * size * 3);
      for (let i = 0; i < size * size; i++) {
        packed[i * 3] = nor[i * 3];
        packed[i * 3 + 1] = nor[i * 3 + 1];
        packed[i * 3 + 2] = arm.data[i * ch + (ch >= 3 ? 1 : 0)];
      }
      await sharp(packed, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 88 }).toFile(path.join(out, `${material}_nrm.webp`));
      manifest.materials[material] = { col: `${material}_col.webp`, nrm: `${material}_nrm.webp` };
    }
  }
}

fs.writeFileSync(path.join(out, 'props.json'), JSON.stringify(manifest));
const kb = (f) => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0);
console.log(`props.json ${kb('props.json')} KB;`, fs.readdirSync(out).filter((f) => f.endsWith('.webp')).map((f) => `${f} ${kb(f)} KB`).join(', '));
