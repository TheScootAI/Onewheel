// Ride an edited pump circuit (a section's world edit): node tests/worldedit-ride.mjs <section.json> [<a>]
// Lays the section, takes the first edited circuit (or the one whose pump track begins at <a>) and prints JSON:
// six laps at lean 0.2 (tests/helpers.mjs lapCircuit), a ride in from the trail along the spur at 5 m/s, and two
// friends who must wait on the trail by the spur while the player laps (tests/berms.test.mjs does the same on the
// world's own). One section per process: physics.js keeps what it sampled.
import fs from 'node:fs';
import { setSection, trailPumps, circuitNearest, circuitPoint, pumpCircuitAt, nearestTrail, trailAhead, trailLength, WORLD_EDIT_RANGE } from '../src/world/land.js';
import { BoardSim, steerToward } from '../src/rider/physics.js';
import { Buddy } from '../src/rider/buddy.js';
import { wrapAngle } from '../src/util.js';
import { autopilotSteer, cruise, lapCircuit, DT } from './helpers.mjs';

const file = process.argv[2];
const at = process.argv[3] !== undefined ? Number(process.argv[3]) : null;
setSection(fs.readFileSync(file, 'utf8'));
const p = trailPumps(0, WORLD_EDIT_RANGE).find((q) => q.circuit && (at !== null ? Math.abs(q.a - at) < 1 : q.edited));
const c = p.circuit;
const out = { a: p.a, edited: !!p.edited, lap: c.lap };

const r = lapCircuit(c, { thr: 0.2 });
out.laps = { n: r.times.length, times: r.times, off: r.off, air: r.air, onTrail: r.onTrail, crashed: r.sim.crashed, cause: r.sim.crashCause ?? null };

// in from the trail along the spur
{
  const sim = new BoardSim([], trailAhead(c.sJ, -12));
  const n = {};
  const a = {};
  let entered = -1;
  let air = 0;
  let wide = 0;
  let onTrail = 1;
  let crashed = null;
  for (let t = 0; t < 22 && !sim.crashed; t += DT) {
    circuitNearest(c, sim.x, sim.z, n);
    let steer;
    if (entered < 0 && sim.z < c.sJ - 1.5) steer = autopilotSteer(sim);
    else {
      if (entered < 0 && Math.abs(n.d) < 1.2) entered = t;
      if (entered >= 0) circuitPoint(c, n.t + 3.5, a);
      else [a.x, a.z] = [c.qx, c.qz];
      steer = steerToward(wrapAngle(Math.atan2(a.x - sim.x, a.z - sim.z) - sim.yaw));
    }
    sim.step(DT, { thr: cruise(5)(sim), steer });
    if (!sim.grounded) air += DT;
    if (entered >= 0 && t > entered + 2) wide = Math.max(wide, Math.abs(n.d));
    onTrail = Math.min(onTrail, sim.onTrail);
  }
  if (sim.crashed) crashed = sim.crashCause;
  out.spur = { entered, air, wide, onTrail, crashed };
}

// friends wait by the spur and never ride in
{
  const player = new BoardSim([], p.a - 30);
  player.obstacles = false;
  const buddies = [new Buddy(0), new Buddy(1)];
  for (const b of buddies) {
    b.place(player);
    b.nextFall = Infinity;
    b.yieldIn = Infinity;
  }
  let inCircuit = 0;
  let fell = null;
  const step = (input) => {
    player.step(DT, input);
    for (const b of buddies) {
      b.step(DT, player);
      if (b.sim.crashed) fell = b.sim.crashCause;
      if (pumpCircuitAt(b.sim.x, b.sim.z, 1)) inCircuit++;
    }
  };
  while (player.z < c.sJ - 3) step({ thr: cruise(5)(player), steer: autopilotSteer(player) });
  const n = {};
  const a = {};
  let entered = false;
  for (let t = 0; t < 45; t += DT) {
    circuitNearest(c, player.x, player.z, n);
    if (Math.abs(n.d) < 1.5) entered = true;
    if (entered) circuitPoint(c, n.t + 3.5, a);
    else [a.x, a.z] = [c.qx, c.qz];
    step({ thr: cruise(5)(player), steer: steerToward(wrapAngle(Math.atan2(a.x - player.x, a.z - player.z) - player.yaw)) });
  }
  const nt = {};
  out.friends = {
    lapping: entered && !!pumpCircuitAt(player.x, player.z),
    playerFell: player.crashed ? player.crashCause : null,
    inCircuit,
    fell,
    waiting: buddies.map((b) => {
      nearestTrail(b.sim.x, b.sim.z, nt);
      return { state: b.state, v: b.sim.v, d: nt.d, fromWait: trailLength(c.wait, nt.s) };
    }),
  };
}
console.log(JSON.stringify(out));
