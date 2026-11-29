// Line timings for an ElevenLabs take: node tools/voices_align_el.mjs <character> <words.json> <out.align.json>
// <words.json> is the speech-to-text result (creative_transcribe_audio, eleven_scribe_v1) of the take: an array
// (or {words: [...]}) of {text, type: 'word', start, end}. The take must speak SCRIPTS[<character>].lines in order, so each
// line is the next run of as many words as the line has; its [start, end] goes to <out.align.json> for tools/voices.mjs.
// An optional [first line] says where in the script the take starts (a continuation take: 22), and the take then
// runs to the end of the script. An optional [take.mp3] snaps every line to the audio (needs ffmpeg): the word times
// of an eleven_v4 take come from aligning the prompt and can be 0.1 to 0.3 s out, which clipped the first or last
// sound of a line. Between two lines the cut goes at the quietest moment near the gap the words give, and each line
// then runs from its first to its last sound (30 dB under the take's peak) between its two cuts.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SCRIPTS } from './voices.mjs';

const [name, wordsFile, out, first = '0', audio] = process.argv.slice(2);

function snap(pairs, file) {
  const SR = 44100;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const F = 0.01; // s a frame
  const win = Math.round(F * SR);
  const e = [];
  for (let i = 0; i + win <= pcm.length; i += win) {
    let s = 0;
    for (let k = i; k < i + win; k++) s += pcm[k] * pcm[k];
    e.push(s / win);
  }
  const peak = Math.max(...e);
  const loud = (f) => e[f] > peak * 1e-3; // within 30 dB of the peak
  const smooth = (f) => (e[f - 1] ?? e[f]) + e[f] + (e[f + 1] ?? e[f]);
  const cuts = [0];
  for (let i = 0; i + 1 < pairs.length; i++) {
    const a = Math.max(0, Math.floor((pairs[i][1] - 0.3) / F));
    const b = Math.min(e.length - 1, Math.ceil((pairs[i + 1][0] + 0.3) / F));
    let best = a;
    for (let f = a; f <= b; f++) if (smooth(f) < smooth(best)) best = f;
    const db = 10 * Math.log10(e[best] / peak);
    if (db > -30) console.warn(`${name}: no quiet gap between lines ${i} and ${i + 1} (${db.toFixed(0)} dB at ${(best * F).toFixed(2)} s)`);
    cuts.push(best);
  }
  cuts.push(e.length);
  pairs.forEach((p, i) => {
    let s = cuts[i];
    let t = cuts[i + 1] - 1;
    while (s < t && !loud(s)) s++;
    while (t > s && !loud(t)) t--;
    p[0] = +(s * F).toFixed(3);
    p[1] = +((t + 1) * F).toFixed(3);
  });
}
let words = JSON.parse(readFileSync(wordsFile, 'utf8'));
if (!Array.isArray(words)) words = words.words;
words = words.filter((w) => w.type === 'word' || w.type === undefined);
// eleven_v4 direction tags ("[deadpan, flat robotic monotone]") come back as word tokens: drop them, however split
let inTag = false;
words = words.filter((w) => {
  const t = w.text.trim();
  const tag = inTag || t.startsWith('[');
  inTag = tag && !t.endsWith(']');
  return !tag;
});
const spoken = (t) => t.split(/\s+/).filter((x) => /[a-z0-9]/i.test(x)).length;
let at = 0;
const pairs = SCRIPTS[name].lines.slice(+first).map((line, i) => {
  const n = spoken(line);
  const run = words.slice(at, at + n);
  if (run.length < n) throw new Error(`${name}: ran out of words at line ${i} (${line})`);
  at += n;
  return [run[0].start, run[run.length - 1].end];
});
if (at !== words.length) console.warn(`${name}: ${words.length - at} words left over after the script`);
if (audio) snap(pairs, audio);
writeFileSync(out, JSON.stringify(pairs));
console.log(name, pairs.length, 'lines', pairs.map((p) => p.map((x) => x.toFixed(2)).join('-')).join(' '));
