// Shared helpers for the headless tests: everything here runs in plain Node, with no
// browser and no three.js, because physics / land / ragdoll / util are kept free of both.
import { BoardSim, steerToward } from '../src/rider/physics.js';
import { trailX, nearestTrail } from '../src/world/land.js';
import { wrapAngle } from '../src/util.js';

export const DT = 1 / 120;
export const MPH = 2.23694;

/** The same trail-following autopilot the game uses for its menu backdrop. */
export function autopilotSteer(sim) {
  const nt = nearestTrail(sim.x, sim.z, {});
  const tz = nt.s + 3.5 + Math.abs(sim.v) * 0.75;
  return steerToward(wrapAngle(Math.atan2(trailX(tz) - sim.x, tz - sim.z) - sim.yaw));
}

/**
 * Ride the trail on autopilot. `throttle(sim, t)` returns the lean (-1..1).
 * Returns stats; stops early on a crash.
 */
export function ride({ start = 0, seconds, throttle }) {
  const sim = new BoardSim([], start);
  const stats = { sim, maxV: 0, maxOffTrail: 0, jumps: [], pushbackAt: null, crashedAt: null };
  sim.onLand = (impact) => stats.jumps.push({ z: sim.z, air: sim.airTime, impact });
  for (let t = 0; t < seconds; t += DT) {
    sim.step(DT, { thr: throttle(sim, t), steer: autopilotSteer(sim) });
    stats.maxV = Math.max(stats.maxV, sim.v);
    stats.maxOffTrail = Math.max(stats.maxOffTrail, Math.abs(nearestTrail(sim.x, sim.z, {}).d));
    if (stats.pushbackAt === null && sim.pushback > 0.25) stats.pushbackAt = sim.v;
    if (sim.crashed) {
      stats.crashedAt = t;
      break;
    }
  }
  return stats;
}

/** Hold a target speed (m/s), as a rider feathering the lean would. */
export const cruise = (target) => (sim) => Math.max(-1, Math.min(0.85, (target - sim.v) * 0.7));
