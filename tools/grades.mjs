#!/usr/bin/env node
// How steep does the trail get, and where? Walks the centre line every half metre of trail and measures
// the grade along it over a few spans, both ways of travel, and reports the steepest descent per kind of
// place: ordinary trail, a mountain (or a Sidewinder), a short steep drop, a long steep, a grand hill,
// pump tracks and flows, a trail drop (the ledges). What the tail drag's numbers (physics.js
// "Tail drag") were chosen from (docs/features/tail-drag.md):
//   node tools/grades.mjs [--from Z0] [--to Z1] [--over GRADE]
// --over lists every run (a stretch of trail) of ordinary trail or a mountain whose descent over the tail's own
// span (physics.js TAIL_SPAN) passes GRADE: there should be none at the threshold.
import { surfaceHeight, trailAhead, trailX, trailHeading, trailLongSteeps, trailGrandHills, trailSteepDrops, trailDrops, trailPumps, trailFlows, placeAt, PLACE_PERIOD, MTN_HALF } from '../src/world/land.js';
import { TAIL_SPAN, TAIL_TOUCH, TAIL_TRIM_BACK, TAIL_FACE } from '../src/rider/physics.js';
// (the grade at which the tail touches: a rider not braking, and one braking in full)
const TOUCH = Math.tan(TAIL_TOUCH);
const TOUCH_BRAKE = Math.tan(TAIL_TOUCH - TAIL_TRIM_BACK);

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? +argv[argv.indexOf(k) + 1] : d);
const Z0 = opt('--from', 0);
const Z1 = opt('--to', 31200);
const OVER = opt('--over', null);
const SPANS = [0.45, TAIL_SPAN, 2];

const longs = trailLongSteeps(Z0 - 300, Z1 + 300);
const hills = trailGrandHills(Z0 - 400, Z1 + 400);
const steeps = trailSteepDrops(Z0 - 100, Z1 + 100);
const drops = trailDrops(Z0 - 10, Z1 + 10);
const pumps = trailPumps(Z0 - 300, Z1 + 300);
const flows = trailFlows ? trailFlows(Z0 - 300, Z1 + 300) : [];

function kindAt(s) {
  for (const h of hills) if (s >= h.a && s <= h.b) return 'grand hill';
  for (const l of longs) if (s >= l.a && s <= l.b) return 'long steep';
  for (const d of steeps) if (s >= d.s - 40 && s <= d.end + 40) return 'steep drop';
  for (const d of drops) if (Math.abs(s - d.s) < 4) return 'trail drop (ledge)';
  for (const p of pumps) if (s >= (p.a ?? p.s) - 5 && s <= (p.b ?? p.s) + 5) return 'pump / flow';
  for (const f of flows) if (s >= f.a - 5 && s <= f.b + 5) return 'pump / flow';
  const p = placeAt(Math.round(s / PLACE_PERIOD));
  if (p && (p.type === 'mountain' || p.type === 'sidewinder') && Math.abs(s - p.s0) < (p.type === 'sidewinder' ? 2 * MTN_HALF : MTN_HALF)) return p.type;
  if (p && Math.abs(s - p.s0) < 90) return `by a ${p.type}`; // (the banks down to water, a cabin's clearing ...)
  return 'ordinary';
}

const best = new Map(); // kind -> { fwd: [per span], rev: [per span], at }
const runs = [];
let run = null;
for (let s = Z0; s < Z1; s = trailAhead(s, 0.5)) {
  const x = trailX(s);
  const yaw = trailHeading(s);
  const sn = Math.sin(yaw);
  const cs = Math.cos(yaw);
  const kind = kindAt(s);
  let b = best.get(kind);
  if (!b) best.set(kind, (b = { fwd: SPANS.map(() => 0), rev: SPANS.map(() => 0), at: SPANS.map(() => [0, 0]) }));
  SPANS.forEach((D, i) => {
    const g = (surfaceHeight(x + sn * D, s + cs * D) - surfaceHeight(x - sn * D, s - cs * D)) / (2 * D);
    if (-g > b.fwd[i]) {
      b.fwd[i] = -g;
      b.at[i][0] = s;
    }
    if (g > b.rev[i]) {
      b.rev[i] = g;
      b.at[i][1] = s;
    }
    if (OVER !== null && i === 1 && (kind === 'ordinary' || kind === 'mountain' || kind === 'pump / flow') && Math.abs(g) > OVER) {
      if (run && s - run.s1 < 3) run.s1 = s, (run.g = Math.max(run.g, Math.abs(g)));
      else runs.push((run = { kind, s0: s, s1: s, g: Math.abs(g), way: g < 0 ? 'fwd' : 'rev' }));
    }
  });
}

console.log(`Steepest descent (grade, fall per metre) z ${Z0} to ${Z1}, over spans of ${SPANS.map((d) => `+-${d} m`).join(', ')}; fwd = riding the trail the usual way, rev = the other way. the tail touches from ${TOUCH.toFixed(3)} (not braking), ${TOUCH_BRAKE.toFixed(3)} (braking in full); a face (the voices) is ${TAIL_FACE}.`);
for (const [kind, b] of [...best].sort()) {
  const f = (a) => a.map((v) => v.toFixed(2)).join(' / ');
  console.log(`${kind.padEnd(20)} fwd ${f(b.fwd)}  (at s ${b.at.map((a) => a[0].toFixed(0)).join(', ')})   rev ${f(b.rev)}  (at s ${b.at.map((a) => a[1].toFixed(0)).join(', ')})`);
}
if (OVER !== null) {
  console.log(`\n${runs.length} stretches of ordinary trail / mountain / pump steeper than ${OVER} over +-${TAIL_SPAN} m:`);
  for (const r of runs.slice(0, 40)) console.log(`  ${r.kind} s ${r.s0.toFixed(1)} to ${r.s1.toFixed(1)}: ${r.g.toFixed(2)} (${r.way})`);
}
