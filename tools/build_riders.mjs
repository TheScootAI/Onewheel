// Prepare the rigged rider characters:  node tools/build_riders.mjs <dir of source .glb> public/assets/rider
//
// Sources are the sample characters in the three.js repository
// (examples/models/gltf/{Soldier,Michelle,readyplayer.me}.glb). Only the bind pose is
// used (the game poses the skeleton itself), so animations are stripped, textures are
// capped at 1K WebP and unused data is pruned.
//
// A rider can name a `restyle(doc)` step that changes the model before it is packed:
// "rootbeer" is the Ready Player Me character re-dressed as the owner (tools/rider_rootbeer.mjs).
// Pass rider names after the two directories to build only those.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { restyleAsOwner } from './rider_rootbeer.mjs';

const [src, out, ...only] = process.argv.slice(2);
const RIDERS = {
  trooper: { file: 'Soldier.glb' },
  michelle: { file: 'Michelle.glb' },
  gent: { file: 'readyplayer.me.glb' },
  rootbeer: { file: 'readyplayer.me.glb', restyle: restyleAsOwner },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(out, { recursive: true });
for (const [name, { file, restyle }] of Object.entries(RIDERS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read(path.join(src, file));
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  if (restyle) await restyle(doc);
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }));
  const target = path.join(out, `${name}.glb`);
  await io.write(target, doc);
  const meshes = doc.getRoot().listMeshes().length;
  console.log(name, (fs.statSync(path.join(src, file)).size / 1e6).toFixed(2), 'MB ->', (fs.statSync(target).size / 1e6).toFixed(2), 'MB,', meshes, 'meshes,', doc.getRoot().listTextures().length, 'textures,', doc.getRoot().listSkins()[0].listJoints().length, 'joints');
}
