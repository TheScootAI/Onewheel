// Riding-straight motion: the small movements that keep a rider from looking frozen on a straight
// (the owner: "The riders need a bit of animation when they are riding straight. If they are turning
// it is ok, but when i have a straight line we are all so stiff. Just a little bending of the knees
// and raising and lowering a bit of the elbows would work. Maybe even a head turn back towards the
// camera as if they were checking what is behind them. Like i do.").
//
// Pure numbers, no three.js, no DOM (tested headless: tests/idle.test.mjs). One RiderMotion per rider;
// rider.js steps it from the real board state every frame and adds its outputs to the solved pose:
//   hip          m the hips drop (>= 0: the knees bend, the feet stay on the pads, the legs never stretch)
//   elL, elR     m the hands (and so the elbows) lift (+) or lower (-)
//   foreL, foreR m the hands sway fore and aft along the chest's facing
//   look         0..1 a head check: 1 = looking back over the trailing shoulder (rider.js turns it into
//                head yaw and chest twist, by travelSign, so switch and goofy follow by themselves)
//   w            0..1 how open the layer is (everything above is already scaled by it)
// Nothing here touches the board or the physics: it is the look of the body only.
//
// Gating: the layer closes (fades over FADE) when turning (|steer| low-passed, or lateral
// acceleration), in the air, for SETTLE after a landing or a fall, while the jump button is held or a
// preload / landing crouch is on, and while the body is busy (fallen, getting up, peering down a
// steep drop). Standing still it stays open at STILL of its size. Head checks need the layer fully
// open and some speed; a check the gate closes on eases out at once and never comes back.

import { clamp, makeRng, smoothstep } from '../util.js';

export const MOTION = {
  FADE: 0.3, // s the whole layer takes to fade in or out
  STEER: [0.15, 0.25], // |steer| (low-passed) over which it fades out
  STEER_LP: 5, // 1/s: the low-pass on |steer| (the autopilot's small corrections must not flicker it)
  LAT: [1.2, 2.5], // m/s2 lateral acceleration over which it fades out
  SETTLE: 0.8, // s on the ground (or back up) before it opens again
  STILL: 0.25, // standing still, everything is this fraction of its riding size
  // knee bob: two sines with incommensurate frequencies, so it never quite repeats
  BOB_HZ: [0.47, 0.71],
  BOB: 0.022, // m of hip drop at its deepest, cruising
  BOB_FAST: 0.6, // ... this much deeper at speed (smoothstep 3 to 11 m/s)
  BOB_ROUGH: 0.02, // m more on rough tread (sim.rough 1)
  EL_HZ: [0.31, 0.53],
  EL: 0.03, // m the hands (and elbows) lift and lower
  SWAY_HZ: 0.23,
  SWAY: 0.02, // m of fore / aft forearm sway
  // head checks
  GAP: [6, 14], // s of steady riding between checks (random per rider)
  IN: 0.45, // s turning the head back
  HOLD: 0.6, // s looking
  OUT: 0.55, // s turning forward again
  CHECK_V: 2, // m/s: no checks slower than this
  // Where a check looks: past square across the board (the chest's side: over the trailing shoulder)
  // toward behind, by this much. Riding forward that is about 77 degrees of neck from the twisted
  // chest and 124 degrees of sweep from the forward look; the face is about 35 degrees off the
  // chase camera's line, so it shows three-quarter on.
  HEAD_BACK: 0.95, // rad
  NECK: 1.45, // rad the head may turn from the chest's facing, at most
  TWIST: 0.22, // rad the chest twists toward behind with it (about 13 degrees)
};
const M = MOTION;
const TAU = Math.PI * 2;

let _seeds = 0;

export class RiderMotion {
  /** @param seed any integer: phases and check times (a different one per rider keeps them out of step) */
  constructor(seed = ++_seeds) {
    const rnd = makeRng(0x9e3779b9 ^ Math.imul(seed + 1, 2654435761));
    this._rnd = rnd;
    this.ph = Array.from({ length: 8 }, () => rnd() * TAU);
    this.t = rnd() * 100; // own clock
    this.g = 0; // linear gate 0..1 (w is its smoothstep)
    this.steerLP = 0;
    this.amp = M.STILL; // speed factor, smoothed
    this.bob = M.BOB; // knee-bob depth, smoothed
    this.settle = 0; // s since the body was last in the air / busy
    this.u = 0; // head check envelope 0..1 (look = smoothstep(u))
    this.phase = 'idle'; // idle | in | hold | out
    this.hold = 0;
    this.out = M.OUT; // s the current ease-out takes (FADE when cut short)
    this.next = M.GAP[0] * 0.5 + rnd() * (M.GAP[1] - M.GAP[0]); // the first check comes a little sooner
    this.checks = 0; // how many have started (tests)
    this.hip = this.elL = this.elR = this.foreL = this.foreR = this.look = this.w = 0;
  }

  /** Back to closed, as after a fall: nothing carries over. */
  reset() {
    this.g = this.w = this.u = this.look = this.settle = 0;
    this.hip = this.elL = this.elR = this.foreL = this.foreR = 0;
    if (this.phase !== 'idle') this._idle();
  }

  _idle() {
    this.phase = 'idle';
    this.next = M.GAP[0] + this._rnd() * (M.GAP[1] - M.GAP[0]);
  }

  /** What the gate wants (0..1) for this board state. */
  open(s) {
    if (s.busy || !s.grounded || s.jumpHeld || (s.preload || 0) > 0.02 || (s.absorb || 0) > 0.02 || (s.landing || 0) > 0.15) return 0;
    if (this.settle < M.SETTLE) return 0;
    return (1 - smoothstep(M.STEER[0], M.STEER[1], this.steerLP)) * (1 - smoothstep(M.LAT[0], M.LAT[1], Math.abs(s.latAccel || 0)));
  }

  /**
   * @param dt seconds of game time (0 while paused: nothing moves)
   * @param s { v, steer, latAccel, grounded, landing, preload, absorb, jumpHeld, rough, busy }
   */
  step(dt, s) {
    if (!(dt > 0)) return this;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const k = 1 - Math.exp(-M.STEER_LP * dt);
    this.steerLP += (Math.abs(s.steer || 0) - this.steerLP) * k;
    this.settle = s.busy || !s.grounded ? 0 : this.settle + dt;
    const target = this.open(s);
    this.g += clamp(target - this.g, -dt / M.FADE, dt / M.FADE);
    const w = (this.w = smoothstep(0, 1, this.g));

    const v = Math.abs(s.v || 0);
    const ka = 1 - Math.exp(-2 * dt);
    this.amp += (M.STILL + (1 - M.STILL) * smoothstep(0.5, 3, v) - this.amp) * ka;
    this.bob += (M.BOB * (1 + M.BOB_FAST * smoothstep(3, 11, v)) + M.BOB_ROUGH * clamp(s.rough || 0, 0, 1) - this.bob) * ka;

    const t = this.t;
    const P = this.ph;
    const a = w * this.amp;
    const bob = 0.5 + 0.5 * (0.62 * Math.sin(TAU * M.BOB_HZ[0] * t + P[0]) + 0.38 * Math.sin(TAU * M.BOB_HZ[1] * t + P[1]));
    this.hip = a * this.bob * bob;
    const el = (p, q) => M.EL * (0.7 * Math.sin(TAU * M.EL_HZ[0] * t + p) + 0.3 * Math.sin(TAU * M.EL_HZ[1] * t + q));
    this.elL = a * el(P[2], P[3]);
    this.elR = a * el(P[4], P[5]);
    this.foreL = a * M.SWAY * Math.sin(TAU * M.SWAY_HZ * t + P[6]);
    this.foreR = a * M.SWAY * Math.sin(TAU * M.SWAY_HZ * 1.13 * t + P[7]);

    // head check: idle -> in -> hold -> out -> idle; the gate closing cuts it short (out over FADE)
    const steady = target > 0.9;
    if (this.phase === 'idle') {
      if (w > 0.95 && v > M.CHECK_V) this.next -= dt;
      if (this.next <= 0) {
        this.phase = 'in';
        this.checks++;
      }
    } else if (!steady && this.phase !== 'out') {
      this.phase = 'out';
      this.out = M.FADE;
    }
    if (this.phase === 'in') {
      this.u = Math.min(1, this.u + dt / M.IN);
      if (this.u >= 1) {
        this.phase = 'hold';
        this.hold = M.HOLD;
      }
    } else if (this.phase === 'hold') {
      this.hold -= dt;
      if (this.hold <= 0) {
        this.phase = 'out';
        this.out = M.OUT;
      }
    } else if (this.phase === 'out') {
      this.u = Math.max(0, this.u - dt / this.out);
      if (this.u <= 0) this._idle();
    }
    this.look = w * smoothstep(0, 1, this.u);
    return this;
  }
}
