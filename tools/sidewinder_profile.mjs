// Analyse the Sierra Sidewinder GPX track (tools/data/sidewinder.json: [x east, y north,
// elevation] in metres from the start) and print what src/world/sidewinder.js is built from:
//   node tools/sidewinder_profile.mjs            the analysis (length, grades, turns)
//   node tools/sidewinder_profile.mjs --table    the REAL elevation table to paste into sidewinder.js
// The game cannot copy the track's plan (its trail is x = f(z) and cannot double back), so what
// is taken from the GPX is the elevation against distance along the track, and how often it turns.
import fs from 'node:fs';

const file = new URL('./data/sidewinder.json', import.meta.url);
const P = JSON.parse(fs.readFileSync(file)).points;
const L = [0];
for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
const total = L[L.length - 1];
export const elevAt = (d) => {
  let i = 1;
  while (i < L.length - 1 && L[i] < d) i++;
  const t = Math.min(1, Math.max(0, (d - L[i - 1]) / (L[i] - L[i - 1])));
  return P[i - 1][2] + (P[i][2] - P[i - 1][2]) * t;
};
const STEP = 20;

if (process.argv.includes('--table')) {
  const out = [];
  for (let d = 0; d < total + STEP; d += STEP) out.push((elevAt(Math.min(d, total)) - P[0][2]).toFixed(1));
  console.log(`// metres above the start, every ${STEP} m of the real track (${total.toFixed(0)} m long); the last entry is its end`);
  console.log(`export const REAL_STEP = ${STEP};`);
  console.log(`export const REAL_LENGTH = ${total.toFixed(0)};`);
  console.log(`export const REAL = [${out.join(', ')}];`);
} else {
  const hi = Math.max(...P.map((p) => p[2]));
  console.log(`${P.length} points, ${total.toFixed(0)} m of track, ${P[0][2]} m -> ${P[P.length - 1][2]} m (drop ${(P[0][2] - P[P.length - 1][2]).toFixed(1)} m, high point ${hi} m)`);
  console.log(`net ${P[P.length - 1][1].toFixed(0)} m north, ${(-P[P.length - 1][0]).toFixed(0)} m west; mean grade ${(((P[0][2] - P[P.length - 1][2]) / total) * 100).toFixed(1)}%`);
  console.log('\ngrade per 50 m of track (%):');
  const row = [];
  for (let d = 0; d < total; d += 50) {
    const e = Math.min(d + 50, total);
    row.push(`${d}: ${(((elevAt(e) - elevAt(d)) / (e - d)) * 100).toFixed(1)}`);
  }
  console.log(row.join('   '));
  // turns: heading change at each point; a "sharp turn" is 90 degrees or more within 25 m of track
  const hd = [];
  for (let i = 1; i < P.length; i++) hd.push(Math.atan2(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const turn = (i) => {
    let t = hd[i] - hd[i - 1];
    while (t > Math.PI) t -= 2 * Math.PI;
    while (t < -Math.PI) t += 2 * Math.PI;
    return (t * 180) / Math.PI;
  };
  const sharp = [];
  let abs = 0;
  for (let i = 1; i < P.length - 1; i++) abs += Math.abs(turn(i));
  for (let i = 1; i < P.length - 1; i++) {
    // a switchback shows up as one big turn, or two or three on successive points the same way
    const t = turn(i);
    let sum = t;
    let j = i + 1;
    for (; j < P.length - 1 && L[j] - L[i] < 25 && Math.sign(turn(j)) === Math.sign(t); j++) sum += turn(j);
    if (Math.abs(sum) >= 90) {
      sharp.push([L[i], sum]);
      i = j - 1;
    }
  }
  console.log(`\ntotal heading change ${abs.toFixed(0)} degrees (${(abs / total).toFixed(1)} per metre of track)`);
  console.log(`${sharp.length} sharp turns (90 degrees or more within 25 m), at m of track (degrees, + = right):`);
  console.log(sharp.map(([d, t]) => `${d.toFixed(0)} (${t.toFixed(0)})`).join('  '));
  // the track is 79 points: a tight left-right-left reads as several turns. Turns within 45 m of track of each other are one group.
  const groups = [];
  for (const [d] of sharp) {
    const g = groups[groups.length - 1];
    if (g && d - g[1] < 45) g[1] = d;
    else groups.push([d, d]);
  }
  console.log(`${groups.length} groups of them: ${groups.map(([a, b]) => (a === b ? a.toFixed(0) : `${a.toFixed(0)}-${b.toFixed(0)}`)).join('  ')}`);
  console.log(`one turn every ${((sharp[sharp.length - 1][0] - sharp[0][0]) / (sharp.length - 1)).toFixed(0)} m and one group every ${((groups[groups.length - 1][0] - groups[0][0]) / (groups.length - 1)).toFixed(0)} m, from the first to the last`);
}
