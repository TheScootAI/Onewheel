// Battery range of the autopilot over the real trail: drain per mile, regeneration, projected range.
//   node tools/battery_range.mjs <m/s> [z0] [z1] [flat|var]
// The battery is reset to 0.5 before every step so the figures are not clamped or fed back through the
// motor's power limit; gross drain and regeneration are summed separately.
import { BoardSim } from '../src/rider/physics.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from '../tests/helpers.mjs';

const MILE = 1609.344;

/** Returns { miles, netPerMile, grossPerMile, regenPerMile, rangeMiles, crashes } (drain as fraction of a full battery). */
export function measureRange(v0, z0 = 0, z1 = 3000, mode = 'flat') {
  let sim = new BoardSim([], z0);
  let gross = 0, regen = 0, dist = 0, crashes = 0, t = 0;
  while (sim.z < z1 && t < 30000) {
    const target = mode === 'var' ? v0 * (1 + 0.3 * Math.sin(t / 25) * Math.sin(t / 7.3 + 1)) : v0;
    sim.battery = 0.5;
    sim.step(DT, { thr: autopilotThrottle(sim, cruise(target)(sim)), steer: autopilotSteer(sim), jump: false });
    const d = 0.5 - sim.battery;
    if (d > 0) gross += d; else regen -= d;
    t += DT;
    if (sim.crashed) { // a fall: stand up a little further on
      crashes++;
      dist += sim.distance;
      sim = new BoardSim([], sim.z + 15);
    }
  }
  dist += sim.distance;
  const miles = dist / MILE;
  const net = (gross - regen) / miles;
  return { v0, mode, z0, z1, miles, netPerMile: net, grossPerMile: gross / miles, regenPerMile: regen / miles, rangeMiles: 0.97 / net, crashes };
}

if (process.argv[1] && process.argv[1].endsWith('battery_range.mjs')) {
  const [a, b, c, d] = process.argv.slice(2);
  const r = measureRange(+a, +(b ?? 0), +(c ?? 3000), d ?? 'flat');
  const f = (x) => Math.round(x * 1000) / 1000;
  console.log(JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? f(v) : v]))));
}
