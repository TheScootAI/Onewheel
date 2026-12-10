// Check a trail editor section the way the game would lay it (src/world/sections.js, land.js "Sections"):
//   node tools/section_check.mjs <section.json> [--ride] [--mph=N] [--lap[=<a>]] [--lean=0.2] [--json]
// Prints what was built, what was dropped and why, and sectionRidable's verdict (src/world/sectioncheck.js).
// --ride also rides it headless: the tests' autopilot holding a steady 13 mph, from LEAD m of trail
// before the zone to 30 m past it. --lap rides six laps of the first pump circuit the section's world edit changed
// (or the one whose pump track begins at <a>) with a steady lean (--lean, 0.2), tests/helpers.mjs lapCircuit. One document per process (physics.js keeps what it sampled), which is
// why this is a tool and tests/sections.test.mjs runs it as a child process. Exit code 1: not ridable.
import fs from 'node:fs';
import { sectionRidable } from '../src/world/sectioncheck.js';
import { setSection, setGrandHillEdits, trailX, trailAhead, nearestTrail, surfaceHeight, trailPumps, WORLD_EDIT_RANGE } from '../src/world/land.js';
import { parseSection, hillEditsOf } from '../src/world/sections.js';
import { BoardSim } from '../src/rider/physics.js';
import { holdThrottle } from '../src/controls.js';
import { LEAD } from '../src/checkpoints.js';
import { autopilotSteer, lapCircuit, DT } from '../tests/helpers.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const mph = Number((args.find((a) => a.startsWith('--mph=')) || '').slice(6)) || 0; // (--mph=8: the ride's speed, for ruts; 13 mph without it)
if (!file) {
  console.error('usage: node tools/section_check.mjs <section.json> [--ride] [--json]');
  process.exit(2);
}
const text = fs.readFileSync(file, 'utf8');
try {
  setGrandHillEdits(hillEditsOf(parseSection(text))); // (a grand hill edit is laid first, as the game's ?section= load does)
} catch (e) {
  console.error(`${file}: ${e.message}`);
  process.exit(1);
}
const check = sectionRidable(text, { keep: true });
const out = { file, ok: check.ok, name: check.report ? check.report.name : null, zone: check.report ? check.report.zone : null, applied: check.report ? check.report.applied : null, built: check.report ? check.report.built : [], reasons: check.reasons, stats: check.stats, ride: null };

if (args.includes('--ride') && check.report) {
  const { a, b } = check.report.zone;
  const start = trailAhead(a, -LEAD);
  const sim = new BoardSim([], start);
  const nt = {};
  const r = { start, seconds: 0, crashed: false, cause: null, at: null, maxOff: 0, maxStep: 0, end: null, trace: 0, decks: [], ruts: 0, maxMph: 0, air: 0 };
  const sf = {};
  let prevY = null;
  let n = 0;
  for (let t = 0; t < 600 && sim.z < b + 30; t += DT) {
    sim.step(DT, { thr: mph ? holdThrottle(sim.v, mph / 2.23694) : holdThrottle(sim.v), steer: autopilotSteer(sim), jump: false });
    nearestTrail(sim.x, sim.z, nt);
    if (sim.z > a && sim.z < b) {
      r.maxOff = Math.max(r.maxOff, Math.abs(nt.d));
      r.maxMph = Math.max(r.maxMph, Math.abs(sim.v) * 2.23694);
      if (!sim.grounded) r.air += DT;
    }
    if (sim.grounded && sim.z > a && sim.z < b) {
      const y = surfaceHeight(sim.x, sim.z);
      if (prevY !== null) r.maxStep = Math.max(r.maxStep, Math.abs(y - prevY));
      prevY = y;
    } else prevY = null;
    // (a fingerprint of the whole ride: the same document rides the same, bit for bit)
    if (n++ % 12 === 0) r.trace = (Math.imul(r.trace, 31) + Math.round(sim.x * 1e6) + Math.round(sim.z * 1e6) * 7 + Math.round(sim.y * 1e6) * 13) | 0;
    if (sim.grounded && sim.z > a && sim.z < b) {
      surfaceHeight(sim.x, sim.z, sf);
      r.ruts = Math.max(r.ruts, sf.r || 0); // (how far into ruts the wheel was, 0..1)
    }
    if (sim.deck && sim.deck.authored && !r.decks.includes(sim.deck.k)) r.decks.push(sim.deck.k); // (the section's own timber the wheel was on)
    r.seconds = t;
    if (sim.crashed) {
      r.crashed = true;
      r.cause = sim.crashCause ?? sim.cause ?? null;
      r.at = Math.round(sim.z * 10) / 10;
      break;
    }
  }
  r.end = Math.round(sim.z * 10) / 10;
  r.finished = !r.crashed && sim.z >= b + 30;
  r.x = trailX(sim.z) - sim.x;
  out.ride = r;
  if (!r.finished) out.ok = false;
}
const lapArg = args.find((q) => q === '--lap' || q.startsWith('--lap='));
if (lapArg && check.report) {
  const at = lapArg.includes('=') ? Number(lapArg.slice(6)) : null;
  const lean = Number((args.find((q) => q.startsWith('--lean=')) || '').slice(7)) || 0.2;
  const p = trailPumps(0, WORLD_EDIT_RANGE).find((q) => q.circuit && (at !== null ? Math.abs(q.a - at) < 1 : q.edited));
  if (!p) out.lap = { error: at !== null ? `no pump circuit at ${at}` : 'no pump circuit is edited' };
  else {
    const r = lapCircuit(p.circuit, { thr: lean });
    out.lap = { at: p.a, edited: !!p.edited, lap: p.circuit.lap, lean, laps: r.times.length, times: r.times.map((t) => Math.round(t * 10) / 10), off: r.off, air: r.air, crashed: r.sim.crashed, cause: r.sim.crashCause ?? null };
    if (r.sim.crashed || r.times.length < 6) out.ok = false;
  }
}
setSection(null);

if (args.includes('--json')) console.log(JSON.stringify(out));
else {
  console.log(`${out.name ?? file}: ${out.ok ? 'ridable' : 'NOT ridable'}`);
  if (out.zone) console.log(`  zone ${out.zone.a} to ${out.zone.b}; laid: ${out.applied.curve} curve, ${out.applied.height} height, ${out.applied.terrain} terrain, ${out.applied.features} features (${out.built.join(', ') || 'none'})`);
  for (const q of out.reasons) console.log(`  ${q.severity}: [${q.rule}] ${q.message}`);
  if (out.stats) console.log(`  tightest bend ${Number.isFinite(out.stats.tightest) ? out.stats.tightest.toFixed(1) + ' m' : 'none'}, steepest ${(out.stats.steepest * 100).toFixed(0)}%, largest step ${out.stats.step.toFixed(2)} m`);
  for (const w of check.report?.world ?? []) if (w.kind === 'grandHill' && w.stats) console.log(`  grand hill ${w.k}${w.live ? ' (laid)' : ''}: ${w.stats.h.toFixed(1)} m drop over ${w.stats.len.toFixed(0)} m of trail (the world's own: ${w.own.h.toFixed(1)} m over ${w.own.len.toFixed(0)}), steepest ${(w.stats.steepest * 100).toFixed(0)}%, plunge ${w.stats.plungeLen.toFixed(1)} m falling ${w.stats.plungeFall.toFixed(1)} m; the land beyond lies ${(w.own.fall - w.stats.fall).toFixed(1)} m lower than now`);
  if (out.ride) console.log(`  ride: ${out.ride.finished ? 'through' : out.ride.crashed ? `fell (${out.ride.cause}) at ${out.ride.at}` : `stopped at ${out.ride.end}`} in ${out.ride.seconds.toFixed(1)} s, ${out.ride.maxOff.toFixed(2)} m off the line at most, ${out.ride.maxMph.toFixed(1)} mph at most, ${out.ride.air.toFixed(2)} s in the air${out.ride.decks.length ? `; rode ${out.ride.decks.map((k) => k.slice(4)).join(', ')}` : ''}${out.ride.ruts > 0 ? `; in ruts (${out.ride.ruts.toFixed(2)})` : ''}`);
  if (out.lap) console.log(out.lap.error ? `  lap: ${out.lap.error}` : `  lap: the ${out.lap.edited ? 'edited' : "world's own"} circuit at ${out.lap.at} (${out.lap.lap.toFixed(0)} m), lean ${out.lap.lean}: ${out.lap.crashed ? `fell (${out.lap.cause}) after ${out.lap.laps} laps` : `${out.lap.laps} laps`} ${out.lap.times.join(' / ')} s, ${out.lap.off.toFixed(2)} m off its line at most, ${out.lap.air.toFixed(1)} s of air`);
}
process.exit(out.ok ? 0 : 1);
