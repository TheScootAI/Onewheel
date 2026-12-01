// Riding a berm jump (src/world/bermjumps.js) for tests/bermjump.test.mjs and tools: plain Node.
import { BoardSim, steerToward } from '../src/rider/physics.js';
import { surfaceHeight, trailAhead, trailDX, trailX, trailHeading, nearestTrail, trailLength } from '../src/world/land.js';
import { wrapAngle } from '../src/util.js';

export const DT = 1 / 120;

/** The point d metres to the +x side of the centre line at trail parameter s. */
export function trailPoint(s, d) {
  const dx = trailDX(s);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  return [trailX(s) + inv * d, s - dx * inv * d];
}

/**
 * Ride at jump j along the way it launches (j.dir along s) on the line `d` (default its middle),
 * `ride` 'forward' (nose first) or 'switch' (nose behind), held at `speed` m/s until `hold` metres
 * of trail before the lip (default: the ramp's foot), then hands off (lean 0) unless `thr` says
 * otherwise; `jump` (sim, t, togo) is the jump button's held state, `pull` pulls the stick back for each landing. `against` rides it the other way
 * (into its far side). Returns { sim, air, peak, dist, impact, crashed, cause, airborne }.
 */
export function rideJump(j, speed, { ride = 'forward', d = j.c, hold = null, jump = () => false, pull = false, against = false, obstacles = false, before = 30, after = 40, sim: given = null } = {}) {
  const way = against ? -j.dir : j.dir; // which way along s we travel
  const sw = ride === 'forward' ? 1 : -1;
  const s0 = trailAhead(j.lip, -way * before);
  const sim = given || new BoardSim([], s0);
  sim.obstacles = obstacles;
  const [x0, z0] = trailPoint(s0, d);
  sim.x = x0;
  sim.z = z0;
  sim.y = sim.fy = sim.groundY = surfaceHeight(x0, z0);
  sim.fvy = 0;
  const yaw = trailHeading(s0) + (way * sw > 0 ? 0 : Math.PI);
  sim.yaw = sim.moveYaw = yaw;
  sim.travelSign = sw;
  sim.measureGrade?.();
  const holdUntil = hold ?? (against ? before - 10 : j.L + 1); // metres of trail before the lip
  // every flight that leaves the ground from 6 m of trail before the lip to 2 m after it; the longest is the jump
  const out = { sim, air: 0, peak: 0, dist: 0, impact: 0, crashed: false, cause: '', airborne: false, launchV: 0, landV: 0, landed: false, maxImpact: 0, maxD: 0 };
  let cur = null;
  sim.onLand = (imp) => {
    out.maxImpact = Math.max(out.maxImpact, imp);
    if (!cur) return;
    const nt = nearestTrail(sim.x, sim.z, {});
    cur.impact = imp;
    cur.air = sim.airTime;
    cur.dist = Math.abs(trailLength(cur.from, nt.s));
    cur.landD = nt.d;
    cur.landV = Math.abs(sim.v);
    if (cur.air > out.air) Object.assign(out, cur, { landed: true });
    cur = null;
  };
  const nt = { s: 0, d: 0 };
  let t = 0;
  for (; t < 12; t += DT) {
    nearestTrail(sim.x, sim.z, nt);
    const togo = trailLength(nt.s, j.lip) * way; // metres of trail to the lip (negative past it)
    if (togo < -after) break;
    if (togo > holdUntil) sim.v = speed * sw;
    const ts = trailAhead(nt.s, way * (4 + Math.abs(sim.v) * 0.5));
    const [tx, tz] = trailPoint(ts, d);
    const travelYaw = sim.yaw + (sw > 0 ? 0 : Math.PI);
    let steer = steerToward(wrapAngle(Math.atan2(tx - sim.x, tz - sim.z) - travelYaw));
    if (!sim.grounded) steer = Math.sign(steer) === Math.sign(sim.steer0) ? Math.sign(steer) * Math.min(Math.abs(steer), Math.abs(sim.steer0)) : 0;
    const tail = pull && !sim.grounded && sim.fvy < 0 ? -sw : 0; // the stick pulled back for the landing (physics.js LAND_PULL)
    sim.step(DT, { thr: 0, steer, jump: jump(sim, t, togo), kick: tail });
    out.maxD = Math.max(out.maxD, Math.abs(nt.d - d));
    if (!sim.grounded) {
      if (!cur && sim.airTime <= DT * 1.5 && togo < 6 && togo > -2) {
        cur = { from: nt.s, launchV: Math.abs(sim.v), peak: 0 };
        out.airborne = true;
      }
      if (cur) cur.peak = Math.max(cur.peak, sim.y - surfaceHeight(sim.x, sim.z));
    }
    if (sim.crashed) {
      out.crashed = true;
      out.cause = sim.crashCause;
      break;
    }
  }
  out.endS = nearestTrail(sim.x, sim.z, nt).s;
  return out;
}
