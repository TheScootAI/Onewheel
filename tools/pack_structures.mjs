// Textures for what people built (bridges, cabins):
//   node tools/pack_structures.mjs <dir with the Poly Haven jpgs> public/assets/structures
//
// Source (CC0, polyhaven.com): weathered_brown_planks, 1k, maps `diff` and `nor_gl`.
// Output: wood_col.webp (albedo) and wood_nrm.webp (tangent-space normal, OpenGL), 512 px.
// They are downloaded while the player is already riding and swapped into a material that
// started with a 1 px stand-in (see structures.js), so they must stay small.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
const ID = 'weathered_brown_planks';
fs.mkdirSync(out, { recursive: true });
for (const [map, name, quality] of [['diff', 'wood_col', 78], ['nor_gl', 'wood_nrm', 84]]) {
  const target = path.join(out, `${name}.webp`);
  await sharp(path.join(src, `${ID}_${map}_1k.jpg`)).resize(512, 512).webp({ quality, effort: 6 }).toFile(target);
  console.log(name, Math.round(fs.statSync(target).size / 1024), 'KB');
}
