// Shared helpers for the headless tests: everything here runs in plain Node, with no
// browser and no three.js, because physics / land / ragdoll / util are kept free of both.
import { aimOffset, BoardSim, steerToward, trailAim, trailSpeed } from '../src/rider/physics.js';
import { trailAhead, trailDX, trailX, nearestTrail, groundHeight } from '../src/world/land.js';
import { wrapAngle } from '../src/util.js';

export const DT = 1 / 120;
export const MPH = 2.23694;

/** The same trail-following autopilot the game uses for its menu backdrop (main.js autopilot()). */
export function autopilotSteer(sim) {
  const nt = nearestTrail(sim.x, sim.z, {});
  const aim = trailAim(nt.s, sim.v); // look-ahead in metres of trail
  const tz = trailAhead(nt.s, aim);
  const dx = trailDX(tz);
  const off = aimOffset(nt.s, tz, sim.v, aim) / Math.sqrt(1 + dx * dx); // (outward in a bend, or it cuts the inside)
  return steerToward(wrapAngle(Math.atan2(trailX(tz) + off - sim.x, tz - dx * off - sim.z) - sim.yaw));
}

/** ... and its throttle: whatever lean `thr` asks for, but never faster than the bends ahead allow (trailSpeed). */
export function autopilotThrottle(sim, thr) {
  const limit = trailSpeed(nearestTrail(sim.x, sim.z, {}).s);
  return limit < Infinity ? Math.min(thr, cruise(limit)(sim)) : thr;
}

/**
 * Ride the trail on autopilot. `throttle(sim, t)` returns the lean (-1..1) and
 * `jump(sim, t)` whether the jump button is held. `obstacles: false` sweeps the rocks and
 * roots off the trail, for tests of the motor alone. Like the menu's autopilot it slows for a
 * mountain's hairpins whatever `throttle` says. Returns stats; stops early on a crash.
 */
export function ride({ start = 0, seconds, throttle, jump = () => false, obstacles = true }) {
  const sim = new BoardSim([], start);
  sim.obstacles = obstacles;
  const stats = { sim, maxV: 0, maxOffTrail: 0, maxAir: 0, jumps: [], bonks: [], pushbackAt: null, crashedAt: null };
  sim.onBonk = (h) => stats.bonks.push({ z: sim.z, h });
  sim.onLand = (impact) => stats.jumps.push({ z: sim.z, air: sim.airTime, impact });
  for (let t = 0; t < seconds; t += DT) {
    sim.step(DT, { thr: autopilotThrottle(sim, throttle(sim, t)), steer: autopilotSteer(sim), jump: jump(sim, t) });
    stats.maxV = Math.max(stats.maxV, sim.v);
    if (!sim.grounded) stats.maxAir = Math.max(stats.maxAir, sim.y - groundHeight(sim.x, sim.z));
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

/** Steer straight at an obstacle until the board is on it, then follow the trail again. */
function aimAt(sim, ob) {
  if (sim.z > ob.z - 0.5) return autopilotSteer(sim);
  return steerToward(wrapAngle(Math.atan2(ob.x - sim.x, ob.z - sim.z) - sim.yaw));
}

/**
 * Ride at a rock or root at `speed` and press jump `offset` seconds after the wheel meets
 * it (negative = before, null = never). Returns what happened: whether the rider was
 * knocked (`bonked`), the launch speed and bonk quality reported by onPop, the air time
 * and peak height of the jump, and the speed just before and just after contact.
 */
export function hitObstacle(ob, speed, offset) {
  const run = (pressAt, contactAt) => {
    const sim = new BoardSim([], ob.s - speed * 4);
    const r = { sim, contactAt: null, bonked: false, up: 0, bonk: 0, air: 0, peak: 0, vBefore: 0, vAfter: 0 };
    let live = false; // ignore whatever the trail did on the way in
    sim.onBonk = () => (r.bonked = r.bonked || live);
    sim.onPop = (up, bonk) => Object.assign(r, { up, bonk });
    sim.onLand = () => live && r.air === 0 && (r.air = sim.airTime);
    for (let t = 0; t < 12; t += DT) {
      if (contactAt !== undefined && t >= contactAt - 0.4) live = true;
      const vWas = sim.v;
      const jump = pressAt != null && t >= pressAt && t < pressAt + 0.08;
      sim.step(DT, { thr: cruise(speed)(sim), steer: aimAt(sim, ob), jump });
      if (r.contactAt === null && sim.contactAge === 0 && Math.abs(sim.z - ob.z) < 1.5) {
        r.contactAt = t;
        r.vBefore = vWas; // speed on the step before the wheel met it ...
        r.vAfter = sim.v; // ... and on the step it did
        if (contactAt === undefined) return r; // the dry run only wanted this
      }
      if (live && !sim.grounded) r.peak = Math.max(r.peak, sim.y - groundHeight(sim.x, sim.z));
      if (sim.z > ob.z + 12 || sim.crashed) break;
    }
    return r;
  };
  const contactAt = run(null).contactAt;
  if (contactAt === null) throw new Error(`never reached the ${ob.type} at ${ob.s.toFixed(0)}`);
  return run(offset === null ? null : contactAt + offset, contactAt);
}
