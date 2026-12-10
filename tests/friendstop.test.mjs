// Friends never put in front of the player stopped (the owner, 2026-12-10: "i was riding and the other riders suddenly appeared in
// front of me all stopped and I crashed into them"). docs/features/friends.md "Never stood in your way". The probe and its
// numbers: tests/friendstop-probe.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardSim, steerToward } from '../src/rider/physics.js';
import { Buddy, playerTrail, REJOIN_BACK } from '../src/rider/buddy.js';
import { nearestTrail, trailAhead, trailLength } from '../src/world/land.js';
import { sidePoint, sideTrailAt, trailSideTrails } from '../src/world/sidetrailplan.js';
import { wrapAngle } from '../src/util.js';
import { DT } from './helpers.mjs';
import { probe } from './friendstop-probe.mjs';

const side = trailSideTrails(0, 66000)[0];

test('on a side trail the player reads as their share of the main loop: no jump in the gap a friend sees', () => {
  // nearestTrail there reads whichever main leg is nearest: on the test trail it jumped about 300 m of trail at once
  const p = {};
  const q = {};
  let last = null;
  let worst = 0;
  for (let u = 0; u <= side.length; u += 0.5) {
    sidePoint(side.trail, u, p);
    playerTrail(p.x, p.z, q);
    if (last !== null) worst = Math.max(worst, Math.abs(trailLength(last, q.s)));
    last = q.s;
  }
  assert.ok(worst < 6, `at most ${worst.toFixed(1)} m of main trail per 0.5 m of side trail`);
  assert.ok(Math.abs(trailLength(side.a, last)) > 300, 'and it reads the far junction at the end');
});

test('riding the side trail down past friends waiting up top: none is ever put on the tread in front of the player', () => {
  // (before: at z 950 both friends were re-placed TOO_FAR, 5 and 8.5 m in front of the player, standing)
  let phase = 0;
  const at = {};
  const aim = {};
  const r = probe({
    start: 420,
    seconds: 200,
    mph: 18,
    input: (w) => {
      const pl = w.player;
      if (phase === 0 && pl.z > side.b + 10) phase = 1;
      if (phase !== 1 && phase !== 2) return null;
      const s = sideTrailAt(pl.x, pl.z, 8, at);
      const u = s ? s.u : side.length;
      if (phase === 2 && u < 3) {
        phase = 3;
        return null;
      }
      if (s && Math.abs(s.d) < 1.5 && u < side.length - 9) phase = 2;
      sidePoint(side.trail, Math.max(0, phase === 1 ? side.length - 12 : u - 1.6 - Math.abs(pl.v) * 0.3), aim);
      const err = wrapAngle(Math.atan2(aim.x - pl.x, aim.z - pl.z) - pl.yaw);
      const tgt = Math.abs(err) > 0.8 ? 1.2 : 8 / 2.237;
      return { thr: Math.max(-1, Math.min(0.85, (tgt - pl.v) * 0.7)), steer: steerToward(err) };
    },
  });
  assert.ok(phase === 3, 'the player rode down the side trail to the bottom fork');
  const front = r.jumps.filter((j) => j.to > 0 && j.to < 80);
  assert.equal(front.length, 0, `put in front: ${JSON.stringify(front)}`);
  assert.equal(r.w.falls.friends + r.w.falls.player, 0, 'nobody fell');
});

test('a friend left TOO_FAR behind rejoins out of sight behind the player, moving, never in front of them standing', () => {
  const player = new BoardSim([], 3000);
  player.v = 9;
  const b = new Buddy(0);
  b.place(player);
  b.sim.reset(trailAhead(3000, -440));
  b.step(DT, player);
  const nt = nearestTrail(b.sim.x, b.sim.z, {});
  const gap = trailLength(3000, nt.s);
  assert.ok(gap < -REJOIN_BACK + 2 && gap > -REJOIN_BACK - 2, `${gap.toFixed(1)} m behind`);
  assert.ok(b.sim.v > 8, `at the player's speed (${b.sim.v.toFixed(1)} m/s)`);
  assert.equal(b.state, 'chase');
});

test("a friend gets up after its own fall at its edge of the tread, not on the centre line", () => {
  const player = new BoardSim([], 2000);
  const b = new Buddy(1);
  b.thinks = false;
  b.yieldIn = Infinity;
  b.place(player);
  for (let t = 0; t < 2; t += DT) b.step(DT, player);
  b.sim.crash('rock');
  let up = null;
  b.onUp = () => (up = nearestTrail(b.sim.x, b.sim.z, {}).d);
  for (let t = 0; t < 5 && up === null; t += DT) b.step(DT, player);
  assert.ok(up !== null, 'it got up');
  assert.ok(Math.abs(Math.abs(up) - 0.9) < 0.1, `${up.toFixed(2)} m off the centre line`);
});

test("after the player's respawn a friend standing in their way does not hold its start wait there", () => {
  const player = new BoardSim([], 2000);
  const ahead = new Buddy(0);
  const edge = new Buddy(1);
  ahead.place(player);
  edge.place(player, 77); // (a new ride: stood at its edge with a wait, as ever)
  ahead.sim.reset(trailAhead(2000, 4)); // (came back to the fallen player: pulled up on the tread just in front)
  ahead.restart(123);
  assert.ok(ahead.starting && edge.starting);
  ahead.step(DT, player);
  edge.step(DT, player);
  assert.ok(!ahead.starting, 'the one in the middle of the tread sets off at once');
  assert.ok(edge.starting, 'the one at its edge keeps its wait');
});

test('friendly, with player falls and respawns over 900 s: nobody standing on the line in front of a player at speed', () => {
  const r = probe({ start: 420, seconds: 600, mph: 15, playerFalls: 45 });
  const bad = r.events.filter((e) => e.t > 3 && Math.abs(e.d) < 0.6 && Math.abs(e.v) < 1.5 && e.gap < 30);
  assert.equal(bad.length, 0, JSON.stringify(bad));
  assert.equal(r.jumps.filter((j) => j.to > 0).length, 0, 'nobody re-placed in front');
});
