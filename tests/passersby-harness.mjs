// Shared by tests/passersby.test.mjs: a player on autopilot, two friends (buddy.js, pushed clear
// of each other as in the game) and the trail traffic (world/passersby.js), all headless.
import { BoardSim } from '../src/rider/physics.js';
import { Buddy, separate } from '../src/rider/buddy.js';
import { Passersby } from '../src/world/passersby.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

/** `run(seconds, speed, each)`: speed is m/s or (t) => m/s; each(t, riders) after every 1/60 s frame. */
export function world({ start = 420, friends = 2, seed = 7, every, startAt, falls = false } = {}) {
  const player = new BoardSim([], start);
  player.obstacles = false;
  const buddies = [];
  for (let i = 0; i < friends; i++) {
    const b = new Buddy(i);
    b.place(player);
    if (!falls) b.nextFall = Infinity;
    buddies.push(b);
  }
  const traffic = new Passersby({ seed, every, start: startAt });
  const sims = () => [player, ...buddies.map((b) => b.sim)];
  const riders = sims().map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  const put = () =>
    sims().forEach((s, i) => {
      const v = s.crashed ? 0 : s.v;
      Object.assign(riders[i], { x: s.x, z: s.z, vx: Math.sin(s.yaw) * v, vz: Math.cos(s.yaw) * v });
    });
  const w = { player, buddies, traffic, riders, time: 0 };
  w.run = (seconds, speed, each) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      for (let k = 0; k < 2; k++) {
        const sp = typeof speed === 'function' ? speed(w.time) : speed;
        if (!player.crashed) player.step(DT, { thr: autopilotThrottle(player, cruise(sp)(player)), steer: autopilotSteer(player) });
        else player.step(DT, { thr: 0, steer: 0 });
        for (const b of buddies) b.step(DT, player, player);
        separate(player, buddies.map((b) => b.sim));
      }
      w.time += 1 / 60;
      put();
      traffic.step(1 / 60, riders, true);
      if (each) each(w.time, riders);
    }
  };
  put();
  traffic.step(0, riders, false);
  return w;
}
