// Pile-ups (docs/features/pileups.md). The owner: "Build it on the main game and it is if anyone falls and
// anyone else hits that player or board, they go down too. Anyone could hit anyone...it can be funny
// actually. Should have dialogs for it as well."
//
// Headless (no three.js, no DOM; tests/pileup.test.mjs). The sim layer decides, the art never does: a rider
// whose BoardSim is `crashed` is a hazard until they get up (sim.respawn / place / reset clear `crashed`, so
// nothing here needs telling). The hazard is two shapes on the ground:
//   * the riderless board: a capsule along its nose (BOARD_HALF either side of its centre, BOARD_R thick)
//   * the body: a disc of BODY_R round where it lies. In the game that is the ragdoll's pelvis
//     (rider.root.position, passed in as `body`); headless, and for the body's velocity always, our own
//     deterministic stand-in: thrown on from the board at BODY_CARRY of its speed, sliding to a stop at BODY_DECEL.
// An upright rider is a capsule too (its board and feet: BOARD_HALF, RIDER_R). When it overlaps either shape
// of anyone else's fall, closing on it at PILE_V or more, it goes down: crash('pileup', its own speed).
// Slower is a nudge and nothing happens (a friend coming back to check on you eases to its stand-off, and within
// 12 m of anyone down creeps at buddy.js V_PAST, under PILE_V). Wheels more than CLEAR_H above the fallen rider's ground hop over them.
// Anyone can hit anyone: the player and every friend along, every pair, both ways, and one who went down in a
// pile-up is a hazard at once (chain reactions). Trail traffic is not in it (never solid, never in the way).

import { PAD_Z } from './rider/dims.js';

export const BOARD_HALF = PAD_Z + 0.13; // m: half a board's length (pads at +-0.245, bumpers 0.13 beyond: about 0.75 m long)
export const BOARD_R = 0.14; // m: half a fallen board's width with its tyre (the hazard capsule's radius)
export const RIDER_R = 0.22; // m: an upright rider's capsule radius round its board (the feet and shins over the rails)
export const BODY_R = 0.45; // m: a lying body round its pelvis (arms and legs sprawl about this far)
export const PILE_V = 3.0; // m/s (6.7 mph) of closing speed at the least: under it a nudge (a friend creeping past at buddy.js V_PAST, or pulling up beside you)
export const CLEAR_H = 0.4; // m: wheel this high above the fallen rider's ground: hopped over them, no pile-up
export const BODY_CARRY = 0.75; // the stand-in body leaves the board at this share of its speed ...
export const BODY_DECEL = 7; // ... and tumbles to a stop at this many m/s^2 (8 m/s: 4.6 m on)
export const BODY_AHEAD = 0.35; // m ahead of the board's centre the stand-in body starts (the rider stood over the pads)
export const KEEP_V = 0.4; // the share of its speed a board keeps after running into someone (the body is thrown at the full speed)
export const BUMP_GAP = 0.46; // m between two upright riders' board capsules: touching (2 x RIDER_R is 0.44: the boards and the feet over the rails). Was 0.6, which counted the body and elbows over the rails (the owner, 2026-12-05: "I think hitting arms should not count as collision with riders.  That alone would help a lots.")
export const TOUCH_GAP = 2 * RIDER_R; // m: with collide on, buddy.js separate holds the player's capsule and a friend's no nearer than this (feet over the rails), so they can touch (BUMP_GAP), side by side too
// How hard a contact has to be. History: 10 mph at first (with a softer bump, a speed trade and a wobble under it); then the owner,
// 2026-12-05: "i am running into others and no one is going down now.  maybe tweek it a bit." (3.5 mph, a bump from 1.3 mph); then the
// same day: "The rider collisions need a bit of forgiveness.  A bit." and "And then anything under 10mph should not count" (one line at
// 10 mph, nothing under it: separate's push alone, which shoved a friend along with neither speed changing). Then, 2026-12-08: "And the
// collisions with other riders is better, but now a little to forgiving.  I keep running into them and nothing happens." So now a fall
// from CRASH_V 7 mph closing, and a BUMP between BUMP_V and it: the one who rode in loses BUMP_TAKE of the closing, the one hit gains
// BUMP_GIVE (they part, no more shoving a friend along), both are rocked (the knock's wobble, physics.js wob) and the board's onBump
// fires (main.js: the knock's rumble). Speeds only, never positions (separate still holds them apart: no fling). Whoever rode in, the
// player or a friend (friends ride round everyone, buddy.js _noRam: the odd leak of that guard is the same contact).
export const BUMP_V = 1.3; // m/s closing (3 mph): from here a contact is a bump you feel; under it separate's push is all (abreast jostling, a friend creeping)
export const BUMP_TAKE = 0.65; // share of the closing speed the one who rode in loses ...
export const BUMP_GIVE = 0.35; // ... and the one it hit gains (together: they part closing at nothing)
export const BUMP_REARM = 0.4; // s: a pair that has bumped does not bump again sooner (a side contact's closing is across both boards' way, so the trade does not end it), unless it is a fall
export const STUMBLE_WOB = 0.65; // wobble severity per m/s of closing (physics.js WOB_ROLL: 1 is about 4.6 degrees) ...
export const STUMBLE_MAX = 1; // ... at most this (a few degrees; none with sim.consequence off, as a rail's knock)
export const CRASH_V = 3.1; // m/s closing (7 mph): the one who rode in goes down ...
export const KNOCK_V = CRASH_V; // ... and the one hit goes down too (the owner, 2026-12-05: "when I ride into another rider, they should go down too")
export const SCRAPE = 0.3; // share of the speed they slide along each other (across the line between them) added to how hard the one hit is thrown (health.js: its fall speed); it never makes a contact count
export const UP_GRACE = 1.5; // s after getting up (a respawn puts a rider back on the line, maybe right in front of someone) that it is not solid yet, counted only while it touches nobody
export const DAMAGE_FACTOR = 0.8; // health.js CAUSE_FACTOR.pileup: slapstick, someone soft to land on

/** Closest points of segments p1-q1 and p2-q2 (2D, x/z): writes them to out {ax, az, bx, bz}, returns the distance. */
export function segDist(p1x, p1z, q1x, q1z, p2x, p2z, q2x, q2z, out) {
  const d1x = q1x - p1x;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const rz = p1z - p2z;
  const a = d1x * d1x + d1z * d1z;
  const e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s;
  let t;
  if (a < 1e-12 && e < 1e-12) s = t = 0;
  else if (a < 1e-12) {
    s = 0;
    t = clamp01(f / e);
  } else {
    const c = d1x * rx + d1z * rz;
    if (e < 1e-12) {
      t = 0;
      s = clamp01(-c / a);
    } else {
      const b = d1x * d2x + d1z * d2z;
      const den = a * e - b * b;
      s = den > 1e-12 ? clamp01((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }
  out.ax = p1x + d1x * s;
  out.az = p1z + d1z * s;
  out.bx = p2x + d2x * t;
  out.bz = p2z + d2z * t;
  return Math.hypot(out.ax - out.bx, out.az - out.bz);
}
function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** A board's velocity over the ground (m/s): along the way it travels (moveYaw; the nose's on the ground), signed speed. */
function velOf(sim) {
  const yaw = sim.moveYaw ?? sim.yaw;
  return { x: Math.sin(yaw) * sim.v, z: Math.cos(yaw) * sim.v };
}

const _c = { ax: 0, az: 0, bx: 0, bz: 0 };

export class PileUp {
  constructor() {
    this.enabled = true; // ?pileup=off: nobody trips over anybody (main.js)
    this.state = new Map(); // id -> { down, bx, bz, vx, vz, x, z, y } the stand-in body and the hazard as of the last step
    this.count = 0; // pile-ups so far (tests, __tf)
    this.collide = false; // riders who are up are solid to each other (the Workshop's "Riders collide", ?collide=1: main.js)
    this.bumps = 0; // upright contacts that were a fall (for both) so far (collide; tests, __tf)
    this.soft = 0; // upright bumps under CRASH_V so far (a speed trade and a wobble, no fall) (collide; tests, __tf)
    this.time = 0; // s of steps (collide: BUMP_REARM)
    this.bumped = new Map(); // 'a|b' -> time of that pair's last bump (collide: BUMP_REARM)
  }

  /** Forget every fall (a new ride, a reset): who is down is read again from the sims on the next step. */
  reset() {
    this.state.clear();
    this.bumped.clear();
  }

  /**
   * The fallen riders other than `id`, as points a friend steers round (buddy.js): [{ who, x, z, r }], the board's two
   * ends and its centre (r BOARD_R) and the body (r BODY_R). As of the last step.
   */
  hazardsFor(id, out = []) {
    out.length = 0;
    for (const [who, st] of this.state) {
      if (who === id || !st.down) continue;
      const ex = Math.sin(st.yaw) * BOARD_HALF;
      const ez = Math.cos(st.yaw) * BOARD_HALF;
      out.push({ who, x: st.x + ex, z: st.z + ez, r: BOARD_R }, { who, x: st.x, z: st.z, r: BOARD_R }, { who, x: st.x - ex, z: st.z - ez, r: BOARD_R }, { who, x: st.px, z: st.pz, r: BODY_R });
    }
    return out;
  }

  /**
   * One physics step, after everybody has stepped.
   * @param riders [{ id: 'player' | 0 | 1, sim: BoardSim, body: {x, z} where the fallen rider lies (the ragdoll), or null }]
   * @returns [{ who, into, v, closing }]: the pile-ups this step (each `who` has been crashed: cause 'pileup', sim.pileInto = into)
   */
  step(dt, riders) {
    // the hazards: every rider who is down, as of the start of this step (one no longer on the ride is nobody's hazard)
    for (const [id, st] of this.state) if (!riders.some((r) => r.id === id)) st.down = false;
    for (const r of riders) {
      const s = r.sim;
      let st = this.state.get(r.id);
      if (!st) this.state.set(r.id, (st = { down: false, bx: 0, bz: 0, vx: 0, vz: 0, x: 0, z: 0, y: 0, yaw: 0, px: 0, pz: 0, hvx: 0, hvz: 0 }));
      if (!s.crashed) {
        // (collide: just up again, put back on the line. Its grace runs only while it touches nobody: a rider respawned a
        // metre in front of the one who knocked it down was ridden into again as soon as the grace ran out, and again)
        st.risen = st.down ? UP_GRACE : st.risen > 0 && this.collide && touching(r.sim, riders) ? st.risen : Math.max(0, (st.risen || 0) - dt);
        st.down = false;
        continue;
      }
      if (!st.down) {
        // just fell: the stand-in body leaves the board the way it was going
        st.down = true;
        const v = velOf(s);
        const sp = Math.hypot(v.x, v.z);
        const ux = sp > 1e-6 ? v.x / sp : Math.sin(s.yaw);
        const uz = sp > 1e-6 ? v.z / sp : Math.cos(s.yaw);
        st.bx = s.x + ux * BODY_AHEAD;
        st.bz = s.z + uz * BODY_AHEAD;
        st.vx = v.x * BODY_CARRY;
        st.vz = v.z * BODY_CARRY;
      } else {
        const sp = Math.hypot(st.vx, st.vz);
        const k = sp > 0 ? Math.max(0, sp - BODY_DECEL * dt) / sp : 0;
        st.vx *= k;
        st.vz *= k;
        st.bx += st.vx * dt;
        st.bz += st.vz * dt;
      }
      st.x = s.x;
      st.z = s.z;
      st.y = s.y;
      st.yaw = s.yaw;
      st.px = r.body ? r.body.x : st.bx;
      st.pz = r.body ? r.body.z : st.bz;
      const hv = velOf(s);
      st.hvx = hv.x;
      st.hvz = hv.z;
    }
    const hits = [];
    if (!this.enabled) return hits;
    this.time += dt;
    if (this.collide) this._collide(riders, hits);
    for (const u of riders) {
      const s = u.sim;
      if (s.crashed) continue;
      let best = null;
      const ex = Math.sin(s.yaw) * BOARD_HALF;
      const ez = Math.cos(s.yaw) * BOARD_HALF;
      const uv = velOf(s);
      for (const f of riders) {
        if (f === u) continue;
        const st = this.state.get(f.id);
        if (!st || !st.down) continue;
        if (!s.grounded && s.y - st.y > CLEAR_H) continue; // jumped over them
        // the riderless board
        const fx = Math.sin(st.yaw) * BOARD_HALF;
        const fz = Math.cos(st.yaw) * BOARD_HALF;
        let d = segDist(s.x - ex, s.z - ez, s.x + ex, s.z + ez, st.x - fx, st.z - fz, st.x + fx, st.z + fz, _c);
        if (d < RIDER_R + BOARD_R) best = closer(best, f.id, d, _c, uv.x - st.hvx, uv.z - st.hvz);
        // the body
        d = segDist(s.x - ex, s.z - ez, s.x + ex, s.z + ez, st.px, st.pz, st.px, st.pz, _c);
        if (d < RIDER_R + BODY_R) best = closer(best, f.id, d, _c, uv.x - st.vx, uv.z - st.vz);
      }
      if (best && best.closing >= PILE_V) hits.push({ who: u.id, into: best.into, v: Math.abs(s.v), closing: best.closing, sim: s });
    }
    for (let k = 0; k < hits.length; k++) {
      const h = hits[k];
      const s = h.sim;
      if (s.crashed) {
        hits.splice(k--, 1); // (already down this step, collide's and a pile-up's both: one fall each)
        continue;
      }
      s.pileInto = h.into; // (main.js reads it in onCrash: who they ran into, for the chatter and the toast)
      s.pileBump = !!h.upright; // (rode into someone who was UP: collide; chatter.js says it differently)
      s.pileStruck = !!h.struck; // (collide: knocked down by `into`, who rode into it)
      s.crash('pileup', h.upright ? h.v : s.v);
      s.v *= KEEP_V; // the board is stopped short by what it hit; the body (thrown in onCrash, before this) carries on over them
      this.count++;
      delete h.sim;
    }
    return hits;
  }

  /**
   * Riders collide (see the header): every pair of upright riders, once a step, before the pile-ups' check. Boards touching
   * (BUMP_GAP) and closing at CRASH_V or more: both are pushed to `hits` ({ upright: true }) for step() to crash; from BUMP_V a bump
   * (speeds traded, both rocked, onBump); under it, nothing.
   */
  _collide(riders, hits) {
    for (let i = 0; i < riders.length; i++) {
      const a = riders[i].sim;
      if (a.crashed || this.state.get(riders[i].id)?.risen > 0) continue;
      for (let j = i + 1; j < riders.length; j++) {
        const b = riders[j].sim;
        if (b.crashed || this.state.get(riders[j].id)?.risen > 0) continue;
        if ((!a.grounded || !b.grounded) && Math.abs(a.y - b.y) > CLEAR_H) continue; // (one jumped over the other)
        const ax = Math.sin(a.yaw) * BOARD_HALF;
        const az = Math.cos(a.yaw) * BOARD_HALF;
        const bx = Math.sin(b.yaw) * BOARD_HALF;
        const bz = Math.cos(b.yaw) * BOARD_HALF;
        const d = segDist(a.x - ax, a.z - az, a.x + ax, a.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz, _c);
        if (d >= BUMP_GAP) continue;
        // n: from a toward b (dead centre: between their centres)
        let nx = _c.bx - _c.ax;
        let nz = _c.bz - _c.az;
        let nl = Math.hypot(nx, nz);
        if (nl < 1e-4) {
          nx = b.x - a.x;
          nz = b.z - a.z;
          nl = Math.hypot(nx, nz);
          if (nl < 1e-4) continue;
        }
        nx /= nl;
        nz /= nl;
        const va = velOf(a);
        const vb = velOf(b);
        const inA = va.x * nx + va.z * nz; // a's own speed toward b ...
        const inB = -(vb.x * nx + vb.z * nz); // ... and b's toward a
        const closing = inA + inB;
        if (closing < BUMP_V) continue; // (a touch: separate's push is all)
        // how hard the one hit is thrown: the closing, plus SCRAPE of the sliding (a side swipe, a nose clipping a tail while passing)
        const tx = va.x - vb.x - closing * nx;
        const tz = va.z - vb.z - closing * nz;
        const hard = closing + SCRAPE * Math.hypot(tx, tz);
        // the one who rode in: closing the more of it (a rear-ender, or the faster of two head on)
        const [rin, hit, rid, hid] = inA >= inB ? [a, b, riders[i].id, riders[j].id] : [b, a, riders[j].id, riders[i].id];
        if (closing < CRASH_V) {
          // a bump (see the header): once per BUMP_REARM for a pair still in the same contact
          const key = `${riders[i].id}|${riders[j].id}`;
          if (this.time - (this.bumped.get(key) ?? -Infinity) < BUMP_REARM) continue;
          this.bumped.set(key, this.time);
          const sg = rin === a ? 1 : -1; // n as seen from the one who rode in
          const yr = rin.moveYaw ?? rin.yaw;
          const yh = hit.moveYaw ?? hit.yaw;
          rin.v -= BUMP_TAKE * closing * sg * (Math.sin(yr) * nx + Math.cos(yr) * nz);
          hit.v += BUMP_GIVE * closing * sg * (Math.sin(yh) * nx + Math.cos(yh) * nz);
          const sev = Math.min(STUMBLE_MAX, STUMBLE_WOB * closing);
          for (const s of [rin, hit]) {
            if (s.consequence !== false && !s.swA && sev >= (s.wob || 0)) {
              s.wob = sev;
              s.wobT = 0;
              s.wobSign = (s === rin ? 1 : -1) * (Math.sign(Math.sin((s.moveYaw ?? s.yaw) - Math.atan2(nx, nz))) || 1); // (away from the side it was struck on)
            }
            if (s.onBump) s.onBump(closing, 'rider'); // (main.js: the knock's rumble for the player)
          }
          this.soft++;
          this.lastSoft = closing; // (m/s: tests, __tf)
          continue;
        }
        this.bumps++;
        this.lastBump = hard; // (m/s: tests, __tf)
        hits.push({ who: rid, into: hid, v: Math.abs(rin.v), closing: hard, sim: rin, upright: true });
        if (hard >= KNOCK_V) hits.push({ who: hid, into: rid, v: hard, closing: hard, sim: hit, upright: true, struck: true }); // (knocked down BY `into`: it did not ride in)
      }
    }
  }
}

/** Whether upright rider `s` touches (BUMP_GAP between board capsules) any other upright rider in `riders`. */
function touching(s, riders) {
  const ax = Math.sin(s.yaw) * BOARD_HALF;
  const az = Math.cos(s.yaw) * BOARD_HALF;
  for (const o of riders) {
    const b = o.sim;
    if (b === s || b.crashed) continue;
    const bx = Math.sin(b.yaw) * BOARD_HALF;
    const bz = Math.cos(b.yaw) * BOARD_HALF;
    if (segDist(s.x - ax, s.z - az, s.x + ax, s.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz, _t) < BUMP_GAP) return true;
  }
  return false;
}
const _t = { ax: 0, az: 0, bx: 0, bz: 0 };

/** The contact closing fastest so far. rx, rz: the upright rider's velocity relative to what it touches. */
function closer(best, into, d, c, rx, rz) {
  // along the line from the rider's contact point to the hazard's; touching dead centre, the whole relative speed
  const nx = c.bx - c.ax;
  const nz = c.bz - c.az;
  const closing = d > 1e-4 ? (rx * nx + rz * nz) / d : Math.hypot(rx, rz);
  if (!best || closing > best.closing) return { into, closing };
  return best;
}
