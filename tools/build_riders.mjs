// Prepare the rigged rider characters:  node tools/build_riders.mjs <dir of source .glb> public/assets/rider
//
// Sources are the sample characters in the three.js repository
// (examples/models/gltf/{Soldier,Michelle,readyplayer.me,Xbot}.glb). Only the bind pose is
// used (the game poses the skeleton itself), so animations are stripped, textures are
// capped at 1K WebP and unused data is pruned.
//
// A rider can name a `restyle(doc)` step that changes the model before it is packed:
// "rootbeer" is the Ready Player Me character re-dressed as the owner from a photo (tools/rider_rootbeer.mjs);
// "bolt" is Mixamo's X Bot (Xbot.glb) repainted, "ranger" the Ready Player Me character and
// "pixie" Michelle re-dressed, "howlau" the Ready Player Me character in a friend's kit from a
// photo (tools/rider_<name>.mjs; shared helpers in tools/rider_kit.mjs).
// Pass rider names after the two directories to build only those.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { restyleAsOwner } from './rider_rootbeer.mjs';
import { restyleAsBolt } from './rider_bolt.mjs';
import { restyleAsRanger } from './rider_ranger.mjs';
import { restyleAsPixie } from './rider_pixie.mjs';
import { restyleAsHowLau } from './rider_howlau.mjs';

const [src, out, ...only] = process.argv.slice(2);
const RIDERS = {
  trooper: { file: 'Soldier.glb' },
  michelle: { file: 'Michelle.glb' },
  gent: { file: 'readyplayer.me.glb' },
  rootbeer: { file: 'readyplayer.me.glb', restyle: restyleAsOwner },
  bolt: { file: 'Xbot.glb', restyle: restyleAsBolt },
  ranger: { file: 'readyplayer.me.glb', restyle: restyleAsRanger },
  pixie: { file: 'Michelle.glb', restyle: restyleAsPixie },
  howlau: { file: 'readyplayer.me.glb', restyle: restyleAsHowLau },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(out, { recursive: true });
for (const [name, { file, restyle }] of Object.entries(RIDERS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read(path.join(src, file));
  // animations go, samplers and their keyframe accessors too (prune leaves those behind)
  for (const a of doc.getRoot().listAnimations()) {
    for (const s of a.listSamplers()) {
      s.getInput()?.dispose();
      s.getOutput()?.dispose();
      s.dispose();
    }
    for (const c of a.listChannels()) c.dispose();
    a.dispose();
  }
  if (restyle) await restyle(doc);
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }));
  const target = path.join(out, `${name}.glb`);
  await io.write(target, doc);
  const meshes = doc.getRoot().listMeshes();
  const tris = meshes.reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
  console.log(name, (fs.statSync(path.join(src, file)).size / 1e6).toFixed(2), 'MB ->', (fs.statSync(target).size / 1e6).toFixed(2), 'MB,', meshes.length, 'meshes,', tris, 'triangles,', doc.getRoot().listTextures().length, 'textures,', doc.getRoot().listSkins()[0].listJoints().length, 'joints');
}
