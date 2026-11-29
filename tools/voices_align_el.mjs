// Line timings for an ElevenLabs take: node tools/voices_align_el.mjs <character> <words.json> <out.align.json>
// <words.json> is the speech-to-text result (creative_transcribe_audio, eleven_scribe_v1) of the take: an array
// (or {words: [...]}) of {text, type: 'word', start, end}. The take must speak SCRIPTS[<character>].lines in order, so each
// line is the next run of as many words as the line has; its [start, end] goes to <out.align.json> for tools/voices.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { SCRIPTS } from './voices.mjs';

const [name, wordsFile, out] = process.argv.slice(2);
let words = JSON.parse(readFileSync(wordsFile, 'utf8'));
if (!Array.isArray(words)) words = words.words;
words = words.filter((w) => w.type === 'word' || w.type === undefined);
const spoken = (t) => t.split(/\s+/).filter((x) => /[a-z0-9]/i.test(x)).length;
let at = 0;
const pairs = SCRIPTS[name].lines.map((line, i) => {
  const n = spoken(line);
  const run = words.slice(at, at + n);
  if (run.length < n) throw new Error(`${name}: ran out of words at line ${i} (${line})`);
  at += n;
  return [run[0].start, run[run.length - 1].end];
});
if (at !== words.length) console.warn(`${name}: ${words.length - at} words left over after the script`);
writeFileSync(out, JSON.stringify(pairs));
console.log(name, pairs.length, 'lines', pairs.map((p) => p.map((x) => x.toFixed(2)).join('-')).join(' '));
