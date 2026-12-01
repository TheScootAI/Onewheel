// Compare two sets of screenshots of the same views (tools/shotset.cjs output):
//   node tools/imgdiff.mjs <dirA> <dirB> [names...] [--out DIR]
// For each PNG in both: mean absolute difference (0..255, all channels), the share of pixels that
// changed by more than 10/255 in any channel, and the mean luminance of each. With --out it writes
// a difference picture (x4) per view. Without a GPU, shots of the same build differ only by noise
// that is seeded per pixel; two builds that render the same scene give near-zero numbers.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
const [a, b, ...names] = args;
if (!a || !b) {
  console.log('usage: node tools/imgdiff.mjs <dirA> <dirB> [names...] [--out DIR]');
  process.exit(1);
}
const list = names.length ? names : fs.readdirSync(a).filter((f) => f.endsWith('.png') && fs.existsSync(path.join(b, f))).map((f) => f.slice(0, -4));
if (out) fs.mkdirSync(out, { recursive: true });
for (const n of list) {
  const [A, B] = await Promise.all([a, b].map((d) => sharp(path.join(d, n + '.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) {
    console.log(`${n}: sizes differ`);
    continue;
  }
  const pa = A.data;
  const pb = B.data;
  let sum = 0;
  let changed = 0;
  let la = 0;
  let lb = 0;
  const diff = Buffer.alloc(pa.length);
  for (let i = 0; i < pa.length; i += 3) {
    let m = 0;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(pa[i + c] - pb[i + c]);
      sum += d;
      m = Math.max(m, d);
      diff[i + c] = Math.min(255, d * 4);
    }
    if (m > 10) changed++;
    la += 0.2126 * pa[i] + 0.7152 * pa[i + 1] + 0.0722 * pa[i + 2];
    lb += 0.2126 * pb[i] + 0.7152 * pb[i + 1] + 0.0722 * pb[i + 2];
  }
  const px = pa.length / 3;
  console.log(`${n.padEnd(16)} mean |d| ${(sum / pa.length).toFixed(2)}  changed ${((100 * changed) / px).toFixed(2)}%  luma ${(la / px).toFixed(1)} -> ${(lb / px).toFixed(1)}`);
  if (out) await sharp(diff, { raw: { width: A.info.width, height: A.info.height, channels: 3 } }).png().toFile(path.join(out, n + '.png'));
}
