// Probe (and shared harness for tests/friendstop.test.mjs): the player and friends as main.js tick() runs them, looking for a
// friend standing (or crawling) on the tread AHEAD of a player arriving at speed: "i was riding and the other riders suddenly
// appeared in front of me all stopped and I crashed into them" (the owner, 2026-12-10).
//
// An event: a friend 0 to AHEAD m of trail in front of the player, on the tread (|d| under TREAD m off the centre line), going
// under SLOW m/s, while the player goes over FAST m/s. `appeared` when that friend was not within AHEAD m in front 2 s
// earlier, else `stopped`. Each friend's step also logs teleports (moved over JUMP m in one step).
import { BoardSim, bendSpeed } from '../src/rider/physics.js';
import { Buddy, separate } from '../src/rider/buddy.js';
import { PileUp, TOUCH_GAP } from '../src/pileup.js';
import { nearestTrail, rutAhead, trailLength } from '../src/world/land.js';
import { fordNear, slowZone } from '../src/world/slowplan.js';
import { autopilotSteer, cruise, DT } from './helpers.mjs';
import { pileBody } from './pileup-crew.mjs';

export const AHEAD = 60;
export const TREAD = 1.0;
export const SLOW = 3;
export const FAST = 10 / 2.23694;
const JUMP = 3;
const HOLD_SLOW = 12 / 2.23694;

function throttle(player, sp) {
  const s = nearestTrail(player.x, player.z, {}).s;
  const sz = slowZone(s, 12);
  const slow = fordNear(s, 12) || rutAhead(s, 12) || (sz && sz.kind === 'boulders') ? HOLD_SLOW : Infinity;
  return cruise(Math.min(sp, bendSpeed(s), slow))(player);
}

/**
 * `probe({ start, seconds, mph, mode, falls, playerFalls, collide, salt, input })`: rides it and returns { events, jumps, w }.
 * `playerFalls` s between the player's own (forced) falls, null none; up again 3 s later with friends.restart(salt), as main.js respawn().
 * `input(w)`: the player's input instead of the holding autopilot (null: the autopilot this step).
 */
export function probe({ start = 420, seconds = 300, mph = 20, mode = 'friendly', friends = 2, falls = true, playerFalls = null, collide = false, salt = 0x5eed, input = null, each = null } = {}) {
  const player = new BoardSim([], start);
  player.obstacles = false;
  player.wobbleFalls = player.slowFalls = player.rutFalls = false;
  const buddies = [];
  for (let i = 0; i < friends; i++) buddies.push(new Buddy(i));
  for (const b of buddies) {
    b.mates = buddies.filter((o) => o !== b);
    b.collide = collide;
    b.place(player, salt + b.index);
    if (!falls) b.nextFall = Infinity;
    b.mode = mode;
  }
  const pile = new PileUp();
  pile.collide = collide;
  const riders = [{ id: 'player', sim: player, body: null }, ...buddies.map((b, i) => ({ id: i, sim: b.sim, body: null }))];
  const w = { player, buddies, time: 0, falls: { player: 0, friends: 0, pile: 0 } };
  player.onCrash = () => w.falls.player++;
  for (const b of buddies) b.sim.onCrash = ((prev) => (c, v) => (prev(c, v), w.falls.friends++))(b.sim.onCrash);
  const events = [];
  const jumps = [];
  const hist = buddies.map(() => []); // [time, gap] per friend, the last 2 s
  const open = buddies.map(() => false);
  let down = 0;
  let nextFall = playerFalls ?? Infinity;
  const pq = {};
  const bq = {};
  const sp = mph / 2.23694;
  for (let t = 0; t < seconds; t += DT) {
    if (!player.crashed) {
      const own = input && input(w);
      player.step(DT, own || { thr: throttle(player, sp), steer: autopilotSteer(player) });
      if ((nextFall -= DT) <= 0 && Math.abs(player.v) > 3) {
        player.crash('rock');
        nextFall = playerFalls;
      }
    } else {
      player.step(DT, { thr: 0, steer: 0 });
      if ((down += DT) > 3) {
        player.respawn();
        down = 0;
        for (const b of buddies) b.restart(((salt * 31 + Math.round(w.time)) | 1) >>> 0); // (main.js respawn: friends.restart(salt))
      }
    }
    const before = buddies.map((b) => [b.sim.x, b.sim.z, b.gap, b.state]);
    buddies.forEach((b, i) => {
      pile.hazardsFor(i, b.hazards);
      b.step(DT, player, player.crashed ? pileBody(pile, 'player', player) : player);
    });
    separate(player, buddies.map((b) => b.sim), undefined, pile.enabled && pile.collide ? TOUCH_GAP : 0, DT);
    for (const h of pile.step(DT, riders)) if (h.who === 'player') w.falls.pile++; // (the player went down in a pile-up: into anyone down, or an upright rider with collide on)
    w.time += DT;
    nearestTrail(player.x, player.z, pq);
    const pv = Math.abs(player.v);
    buddies.forEach((b, i) => {
      const [x0, z0, g0, st0] = before[i];
      if (Math.hypot(b.sim.x - x0, b.sim.z - z0) > JUMP) jumps.push({ t: +w.time.toFixed(2), i, from: g0, to: b.gap, stateBefore: st0, state: b.state, playerZ: +player.z.toFixed(0), pv: +pv.toFixed(1), crashed: player.crashed });
      nearestTrail(b.sim.x, b.sim.z, bq);
      const gap = trailLength(pq.s, bq.s);
      const h = hist[i];
      h.push([w.time, gap]);
      while (h.length && h[0][0] < w.time - 2) h.shift();
      const hit = !player.crashed && !b.sim.crashed && pv > FAST && gap > 0 && gap < AHEAD && Math.abs(bq.d) < TREAD && Math.abs(b.sim.v) < SLOW;
      if (hit && !open[i]) {
        const was = h[0][1] > 0 && h[0][1] < AHEAD;
        events.push({ t: +w.time.toFixed(2), i, kind: was ? 'stopped' : 'appeared', gap: +gap.toFixed(1), gap2sAgo: +h[0][1].toFixed(1), d: +bq.d.toFixed(2), v: +b.sim.v.toFixed(2), pv: +pv.toFixed(1), z: +player.z.toFixed(0), state: b.state, wait: +b.startWait.toFixed(1), ponder: b.ponder && b.ponder.phase, waiting: b.waiting, mode: b.mode });
      }
      open[i] = hit;
    });
    if (each && each(w) === false) break;
  }
  return { events, jumps, w };
}

// node tests/friendstop-probe.mjs [start] [seconds] [mph] [mode] [playerFalls] [collide]
if (import.meta.url === `file://${process.argv[1]}`) {
  const [start = 420, seconds = 300, mph = 20, mode = 'friendly', pf = 'null', col = '0'] = process.argv.slice(2);
  const r = probe({ start: +start, seconds: +seconds, mph: +mph, mode, playerFalls: pf === 'null' ? null : +pf, collide: col === '1' });
  console.log(JSON.stringify({ falls: r.w.falls, endZ: Math.round(r.w.player.z), events: r.events, jumps: r.jumps.slice(0, 40), jumpsN: r.jumps.length }, null, 0).replace(/\},\{/g, '},\n{'));
}
