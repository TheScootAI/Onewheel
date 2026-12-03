// Writes each speaker's sprite loudness into public/assets/voices/voices.json (`level`: { "44100": { rms, peak },
// "48000": ... }), which audio.js needs to play a line decoded on its own at the same level as before (src/voiceslice.js
// levelAt). tools/voices.mjs and tools/voice_add.mjs write it themselves; run this after changing a sprite any other way.
//   node tools/voice_levels.mjs            every speaker
//   node tools/voice_levels.mjs gent karen  only those
// Needs ffmpeg. Everything else in voices.json stays as it was.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spriteLevels } from './voices.mjs';

const dir = 'public/assets/voices';
const file = join(dir, 'voices.json');
const index = JSON.parse(readFileSync(file, 'utf8'));
const only = process.argv.slice(2);
for (const [id, e] of Object.entries(index)) {
  if (only.length && !only.includes(id)) continue;
  const level = spriteLevels(join('public/assets', e.file));
  index[id] = { file: e.file, level, ...Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'file' && k !== 'level')) };
  console.log(id.padEnd(11), Object.entries(level).map(([r, v]) => `${r}: rms ${v.rms} peak ${v.peak}`).join('  '));
}
writeFileSync(file, JSON.stringify(index, null, 1) + '\n');
