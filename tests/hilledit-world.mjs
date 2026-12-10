// The world with a grand hill edit laid (land.js setGrandHillEdits, as the game's ?section= load lays it), as numbers:
//   node tests/hilledit-world.mjs [section.json] [--preview=section.json]
// One world per process (an edit is laid before anything samples the world). tests/hilledit.test.mjs compares runs:
// with no edit, with one equal to the world's own, with a real one, and the editor's preview (--preview: the edit's
// grandHillDelta added to this process's own world, never laid).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as L from '../src/world/land.js';
import * as K from '../src/world/skillplan.js';
import * as W from '../src/world/slowplan.js';
import { parseSection, hillEditsOf } from '../src/world/sections.js';

const file = process.argv.slice(2).find((q) => !q.startsWith('--'));
const prev = (process.argv.find((q) => q.startsWith('--preview=')) || '').slice(10);
if (file) L.setGrandHillEdits(hillEditsOf(parseSection(fs.readFileSync(file, 'utf8'))));
const delta = prev ? L.grandHillDelta(hillEditsOf(parseSection(fs.readFileSync(prev, 'utf8')))) : () => 0;

const OFF = [0, 9, -26, 60];
const row = (s) => {
  const x = L.trailX(s);
  const dy = delta(s);
  return [s, x, L.trailHeight(s) + dy, ...OFF.map((d) => L.groundHeight(x + d, s) + dy)];
};
// the hill at k 13 and well past it (the mountain after it, the trail on to 9 km); the second hill (k 61) with its own range
const rows = [];
for (let s = 5800; s <= 9000; s += s < 7100 ? 1 : 3) rows.push(row(s));
// what stands along the trail past the first hill, where it stands (heights left out: they are all one constant lower)
const PLACE = /^(s|s0|s1|a|b|a0|b0|k|kind|type|x|z|apex|lip|sA|sB|side|len|w0|w1|start|end|foot|back|dir|radius|severity|pattern)$/;
const where = (v) => JSON.stringify(v, (key, q) => (key === '' || Array.isArray(q) || PLACE.test(key) || /^\d+$/.test(key) ? (typeof q === 'function' ? undefined : q) : undefined));
const lists = {};
for (const k of Object.keys(L).filter((q) => /^trail[A-Z]/.test(q) && !['trailAhead', 'trailLength', 'trailPoint', 'trailX', 'trailDX', 'trailCurvature', 'trailHeading', 'trailHeight'].includes(q)).sort()) {
  try {
    const r = L[k](7100, 12000, []);
    if (Array.isArray(r)) lists[k] = createHash('sha256').update(where(r)).digest('hex');
  } catch (e) {
    lists[k] = 'threw: ' + e.message;
  }
}
lists.skills = createHash('sha256').update(JSON.stringify(K.trailSkills(0, 40000).map((f) => [f.k, f.kind, f.s, f.x0, f.z0]))).digest('hex');
lists.boulders = createHash('sha256').update(JSON.stringify(W.trailBoulders(0, 40000).map((q) => [q.a0, q.b0, q.rocks.map((r) => [r.x, r.z, r.r])]))).digest('hex');
const hills = L.trailGrandHills(0, 40000).map((d) => ({ k: d.k, s: d.s, h: d.h, len: d.len, grade: d.grade, fall: d.fall, end: d.end, ruts: d.ruts.length, params: d.params }));
console.log(JSON.stringify({ edits: L.grandHillEdits(), rows, lists, hills }));
