// Shared by tests/passersby.test.mjs: a player on autopilot, two friends (buddy.js, pushed clear
// of each other as in the game) and the trail traffic (world/passersby.js), all headless.
import { BoardSim, bendSpeed } from '../src/rider/physics.js';
import { nearestTrail, rutAhead } from '../src/world/land.js';
import { fordNear, slowZone } from '../src/world/slowplan.js';
import { Buddy, separate } from '../src/rider/buddy.js';
import { Passersby } from '../src/world/passersby.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

export const HOLD_SLOW = 12 / 2.23694; // m/s: what a `hold` player takes a ford, ruts or a boulder garden at (faster is a fall there: physics.js SLOW_CRASH, rutRide; the garden's weave clips a boulder at 18 mph)
/**
 * The player's throttle. The autopilot (default) slows for everything a follower does (trailSpeed: bends, steep drops,
 * ruts, slow areas), so it can never leave the friends behind at one. `hold` is a person holding a speed: slowing
 * for the bends (bendSpeed) and to HOLD_SLOW in a ford, ruts or a boulder garden, and through everything else (a split,
 * a steep drop, a grand hill, a long bridge) at the speed held, as the owner does.
 */
function playerThrottle(player, sp, hold) {
  if (!hold) return autopilotThrottle(player, cruise(sp)(player));
  const s = nearestTrail(player.x, player.z, {}).s;
  const sz = slowZone(s, 12);
  const slow = fordNear(s, 12) || rutAhead(s, 12) || (sz && sz.kind === 'boulders') ? HOLD_SLOW : Infinity;
  return cruise(Math.min(sp, bendSpeed(s), slow))(player);
}

/**
 * `run(seconds, speed, each)`: speed is m/s or (t) => m/s; each(t, riders) after every 1/60 s frame. `hold`: the player holds the speed (playerThrottle), is never thrown by a slow area, a rut or a wobble, and gets up 3 s after a fall.
 * `scale`: the speed scale (physics.js SPEED_SCALE), as main.js plays it: the boards get `scale` seconds a second of `run`,
 * the traffic the wall clock, its `pace` and the riders' speed over the ground (1: as it always was, two steps a frame).
 */
export function world({ start = 420, friends = 2, seed = 7, every, startAt, falls = false, hold = false, scale = 1 } = {}) {
  const player = new BoardSim([], start);
  player.obstacles = false;
  if (hold) player.wobbleFalls = player.slowFalls = player.rutFalls = false;
  const buddies = [];
  for (let i = 0; i < friends; i++) {
    const b = new Buddy(i);
    b.skipOdds = 0; // (traffic tests count meetings at steep drops: every friend stops at a lip as before the random pass)
    b.place(player);
    if (!falls) b.nextFall = Infinity;
    buddies.push(b);
  }
  if (hold) for (const b of buddies) b.mates = buddies.filter((o) => o !== b); // (as friends.js does: who to queue behind at a lip)
  const traffic = new Passersby({ seed, every, start: startAt });
  traffic.pace = scale;
  let acc = 0;
  const sims = () => [player, ...buddies.map((b) => b.sim)];
  const riders = sims().map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  const put = () =>
    sims().forEach((s, i) => {
      const v = s.crashed ? 0 : s.v * scale;
      Object.assign(riders[i], { x: s.x, z: s.z, vx: Math.sin(s.yaw) * v, vz: Math.cos(s.yaw) * v });
    });
  const w = { player, buddies, traffic, riders, time: 0, down: 0 };
  w.run = (seconds, speed, each) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      acc += scale === 1 ? 2 : (scale / 60) / DT;
      for (; acc >= 1 - 1e-9; acc--) {
        const sp = typeof speed === 'function' ? speed(w.time) : speed;
        if (!player.crashed) player.step(DT, { thr: playerThrottle(player, sp, hold), steer: autopilotSteer(player) });
        else {
          player.step(DT, { thr: 0, steer: 0 });
          if (hold && (w.down += DT) > 3) {
            player.respawn();
            w.down = 0;
          }
        }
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
