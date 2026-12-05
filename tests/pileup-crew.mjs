// Shared by tests/pileup.test.mjs: the player on autopilot and up to two friends (buddy.js), pushed clear of each other
// while up (separate) and tripping over each other while down (pileup.js), all headless, as main.js tick() runs them.
import { BoardSim } from '../src/rider/physics.js';
import { Buddy, separate } from '../src/rider/buddy.js';
import { PileUp, TOUCH_GAP } from '../src/pileup.js';
import { autopilotSteer, autopilotThrottle, cruise, DT } from './helpers.mjs';

/**
 * `crew({ start, friends, falls, getUp })`: `falls` false: the friends' planned falls are off; `getUp` s after a fall
 * the player is put back on the board (as main.js respawn(); null: stays down). `speed` m/s the autopilot holds.
 * `collide`: riders who are up are solid to each other (the Workshop's "Riders collide").
 * w.run(seconds, each(t)) steps at DT, everybody, then the pile-ups; w.hits lists every pile-up with its time.
 */
export function crew({ start = 420, friends = 2, falls = false, getUp = 3, speed = 6.2, player: steerPlayer = true, collide = false } = {}) {
  const player = new BoardSim([], start);
  player.obstacles = false;
  player.wobbleFalls = player.slowFalls = player.rutFalls = false; // (only pile-ups and the friends' own falls here)
  const buddies = [];
  for (let i = 0; i < friends; i++) {
    const b = new Buddy(i);
    b.skipOdds = 0; // (rides here are pinned by hashes and counts: every friend stops at a lip as before the random pass; steepdrop.test.mjs rolls it)
    b.place(player);
    if (!falls) b.nextFall = Infinity;
    buddies.push(b);
  }
  for (const b of buddies) b.mates = buddies.filter((o) => o !== b);
  const pile = new PileUp();
  pile.collide = collide; // (riders collide: pileup.js collide, buddy.js _noRam, as main.js sets them from the Workshop's switch)
  for (const b of buddies) b.collide = collide;
  const riders = [{ id: 'player', sim: player, body: null }, ...buddies.map((b, i) => ({ id: i, sim: b.sim, body: null }))];
  const w = { player, buddies, pile, riders, time: 0, hits: [], down: 0, speed, input: null, falls: { player: 0, friends: 0 } };
  for (const b of buddies) b.sim.onCrash = ((prev) => (cause, v) => (prev(cause, v), w.falls.friends++))(b.sim.onCrash);
  player.onCrash = () => w.falls.player++;
  w.run = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      if (!player.crashed) {
        const sp = typeof w.speed === 'function' ? w.speed(w.time) : w.speed;
        player.step(DT, w.input ? w.input(w.time) : { thr: autopilotThrottle(player, cruise(sp)(player)), steer: steerPlayer ? autopilotSteer(player) : 0 });
      } else {
        player.step(DT, { thr: 0, steer: 0 });
        if (getUp != null && (w.down += DT) > getUp) {
          player.respawn();
          w.down = 0;
        }
      }
      buddies.forEach((b, i) => {
        pile.hazardsFor(i, b.hazards);
        b.step(DT, player, player.crashed ? pileBody(pile, 'player', player) : player);
      });
      separate(player, buddies.map((b) => b.sim), undefined, pile.enabled && pile.collide ? TOUCH_GAP : 0, DT); // (as friends.js step)
      for (const h of pile.step(DT, riders)) w.hits.push({ ...h, t: w.time });
      w.time += DT;
      if (each && each(w.time) === false) return;
    }
  };
  return w;
}

/** Where pileup.js has a fallen rider lying (its stand-in body), as {x, z}. */
export function pileBody(pile, id, sim) {
  const st = pile.state.get(id);
  return st && st.down ? { x: st.px, z: st.pz } : sim;
}
