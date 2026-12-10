#!/usr/bin/env node
// The tail drag (physics.js "Tail drag"; docs/features/tail-drag.md) against the trail: rides the autopilot (the menu's
// and the tests' trail follower: trailSpeed's pace, `--speed` m/s cruise elsewhere) over z FROM..TO on a board with
// `tailDrag` on, and lists every scrape and every fall with where it was (the kind of place, as tools/grades.mjs names
// them) and the face's grade. A fall starts again where the game would (respawn) and rides on.
//   node tools/tailride.mjs [--from Z0] [--to Z1] [--speed 6.2] [--commit] [--letgo]
// --commit: on a face the throttle is at least the lean the face asks for (sim.tailNeed) plus 0.1: a rider who commits.
// Each scrape lists how many times the turn locked and the autopilot's largest steer while locked and how long it was past TAIL_TURN_FREE and
// TAIL_TURN_BAIL (the turn lock: the stick turns nothing while the tail drags, and pushed hard it throws the rider);
// a fall to that is listed 'tail, turned'. --letgo: the autopilot lets go of the stick while the tail drags.
import { BoardSim, trailSpeed, TAIL_TURN_FREE, TAIL_TURN_BAIL } from '../src/rider/physics.js';
import { trailAhead, nearestTrail, trailLongSteeps, trailGrandHills, trailSteepDrops, placeAt, PLACE_PERIOD, MTN_HALF } from '../src/world/land.js';
import { autopilotSteer } from '../tests/helpers.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? +argv[argv.indexOf(k) + 1] : d);
const Z0 = opt('--from', 0);
const Z1 = opt('--to', 31200);
const SPEED = opt('--speed', 6.2);
const COMMIT = argv.includes('--commit');
const LETGO = argv.includes('--letgo');
const DT = 1 / 120;
const MPH = 2.23694;

const longs = trailLongSteeps(Z0 - 300, Z1 + 300);
const hills = trailGrandHills(Z0 - 400, Z1 + 400);
const steeps = trailSteepDrops(Z0 - 100, Z1 + 100);
function kindAt(s) {
  for (const h of hills) if (s >= h.a && s <= h.b) return `grand hill ${h.s.toFixed(0)}`;
  for (const l of longs) if (s >= l.a && s <= l.b) return `long steep ${l.s.toFixed(0)}`;
  for (const d of steeps) if (s >= d.s - 40 && s <= d.end + 40) return `steep drop ${d.s.toFixed(0)}`;
  const p = placeAt(Math.round(s / PLACE_PERIOD));
  if (p && (p.type === 'mountain' || p.type === 'sidewinder') && Math.abs(s - p.s0) < MTN_HALF) return p.type;
  if (p && Math.abs(s - p.s0) < 90) return `by a ${p.type}`;
  return 'ordinary';
}

const sim = new BoardSim([], Z0);
sim.tailDrag = true;
const events = [];
const nt = {};
sim.onTail = (phase) => events.push({ phase, s: nearestTrail(sim.x, sim.z, nt).s, v: sim.v, g: sim.tailGrade });
let falls = 0;
let maxScrape = 0;
let t = 0;
let down = 0;
let lastFall = -Infinity;
let ep = null; // the scrape going on
while (true) {
  const s = nearestTrail(sim.x, sim.z, nt).s;
  if (s > Z1) break;
  if (sim.crashed) {
    if ((down += DT) > 1) {
      // (falling again where it fell last: it rides on from 80 m further, so a face it cannot ride is listed once)
      if (Math.abs(s - lastFall) < 30) sim.reset(trailAhead(s, 80));
      else sim.respawn();
      lastFall = s;
      down = 0;
    }
  } else {
    const limit = Math.min(SPEED, trailSpeed(s));
    let thr = Math.max(-1, Math.min(0.85, (limit - sim.v) * 0.7));
    if (COMMIT && sim.tailGrade > 0.2) thr = Math.max(thr, Math.min(1, sim.tailNeed + 0.1));
    const steer = LETGO && sim.tailTurnLock > 0 ? 0 : autopilotSteer(sim);
    sim.step(DT, { thr, steer, jump: false });
    if (sim.tailScrape > maxScrape) maxScrape = sim.tailScrape;
    // every scrape, whether or not it was on a face the voices count: where it began, how long, how deep, the most load
    if (sim.tailScrape >= 0.15 && !ep) ep = { phase: 'scraping', s, v: sim.v, g: sim.tailGrade, t: 0, dig: 0, load: 0, lean: 1, steer: 0, free: 0, bail: 0, strain: 0, locks: 0, wasLock: false };
    if (ep) {
      ep.t += DT;
      ep.g = Math.max(ep.g, sim.tailGrade);
      ep.dig = Math.max(ep.dig, sim.tailScrape);
      ep.load = Math.max(ep.load, sim.tailLoad);
      ep.lean = Math.min(ep.lean, sim.thr * sim.travelSign);
      const locked = sim.tailTurnLock > 0;
      if (locked && !ep.wasLock) ep.locks++;
      ep.wasLock = locked;
      if (locked) {
        // (the stick while the turn is locked: physics.js TAIL_TURN_*)
        ep.steer = Math.max(ep.steer, Math.abs(steer));
        if (Math.abs(steer) > TAIL_TURN_FREE) ep.free += DT;
        if (Math.abs(steer) > TAIL_TURN_BAIL) ep.bail += DT;
        ep.strain = Math.max(ep.strain, sim.tailTurnStrain);
      }
      if (sim.tailScrape < 0.05 || sim.crashed) {
        ep.phase = `scraped ${ep.t.toFixed(1)} s, deepest ${ep.dig.toFixed(2)}, load ${ep.load.toFixed(2)}, lean ${ep.lean.toFixed(2)}, locked ${ep.locks}x, steer ${ep.steer.toFixed(2)} (${ep.free.toFixed(1)} / ${ep.bail.toFixed(1)} s past free / bail), strain ${ep.strain.toFixed(2)}`;
        events.push(ep);
        ep = null;
      }
    }
    if (sim.crashed) {
      falls++;
      events.push({ phase: `FALL (${sim.crashCause}${sim.tailTurnFall && sim.crashCause === 'tail' ? ', turned' : ''})`, s, v: sim.v, g: sim.tailGrade });
    }
  }
  if ((t += DT) > 4 * 3600) break;
}
const scrapes = events.filter((e) => e.phase.startsWith('scraped'));
console.log(`autopilot ${COMMIT ? 'committing' : 'at its pace'}${LETGO ? ', letting go while it drags' : ''} (cruise ${SPEED} m/s, trailSpeed) z ${Z0}..${Z1}: ${scrapes.length} scrapes, ${falls} falls, ${events.filter((e) => e.phase === 'clear').length} faces ridden out; largest scrape ${maxScrape.toFixed(2)}`);
for (const e of events) console.log(`  ${e.phase.padEnd(100)} s ${e.s.toFixed(1).padStart(8)}  ${kindAt(e.s).padEnd(18)} ${(Math.abs(e.v) * MPH).toFixed(1).padStart(5)} mph  face ${e.g.toFixed(2)}`);
