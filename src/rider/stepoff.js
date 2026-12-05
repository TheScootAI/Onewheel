// Stepping off at a stop (the owner: "Is it possible that when a rider stops he steps off the board and the
// board drops to it's resting position. They can keep their rear foot on and take the other foot off and put
// their hands on their hips? Or maybe there is a button to do it, which would allow us to try to perform a
// quick stop. and then when I press forward he puts his front foot back on and goes.").
//
// Pure numbers, no three.js, no DOM (tests/stepoff.test.mjs). One StepOff per rider; main.js (the player)
// and friends.js (pose only) step it once a frame BEFORE the board is posed, then:
//   w         0..1 how far off the board the front foot is (eased): rider.js lifts the nose foot to the
//             ground and the hands to the hips by it, board.js poseBoard tips the board onto its tail by it
//   braking   true while a quick stop is wanted: main.js sets sim.quickStop from it before the physics step
//   state     'on' | 'stopping' | 'off'
//   end       +1 | -1: which end of the board goes down, relative to the board (+1 the tail, as ever). A quick stop
//             latches the TRAILING end as it starts (the owner: "When riding switch and i hit stop the back foot needs
//             to be the one to stop.  Right now it is making the front food slam down."): riding switch (v < 0) it is
//             the nose, -1, and the foot that comes off is the tail foot (the leading one), the nose foot stays on.
//             Kept until the next press, the next step-off by itself or a reset (all +1 but a switch quick stop), so
//             a board that has stopped (physics.js sets travelSign back to +1 at a standstill) does not swap ends.
// It is a look: the board's physics never read `w`. Only the quick stop (physics.js QS_*) brakes.
//
//   on        riding. Stood still (|v| under V_STOP, grounded, no stick, no jump) for DWELL: off (auto).
//             The button (press()): standing still, off at once; moving on the ground, 'stopping'; in the air,
//             nothing.
//   stopping  braking hard to a stop (physics.js quickStop: the tail slammed down, QS_SCRAPE). Under V_STOP: off. The
//             button again, or a fresh push of the stick toward the way of travel: back to riding. The front foot
//             comes off just before the board stops (the owner: "Then the foot comes off right before it stops and
//             you are so cool"): once the time left to a stop at this deceleration (speed / s.decel) is under
//             FOOT_LEAD, `w` starts to rise while still 'stopping', so the foot is down as the board stands still.
//   off       the front foot on the ground, hands on hips (also where a new ride starts: reset({ off: true })). ANY riding input (stick either way, steering,
//             jump), the button, rolling off (|v| over V_GO) or leaving the ground: on, at once. The input is
//             never held back: the board takes it the same frame; only the foot is still on its way back.
// A press that comes with the stick already held does not count that stick as a fresh push until it has
// gone back to the middle once (`armed`), so a rider holding W who taps X still stops.

import { clamp, smoothstep } from '../util.js';

export const STEP = {
  V_STOP: 0.3, // m/s: under this the board counts as stopped
  V_GO: 0.6, // m/s: rolling faster than this while off puts the foot back
  DWELL: 0.8, // s stood still with no input before stepping off by itself
  OFF_T: 0.45, // s the front foot takes to come off (and the board to settle onto its tail)
  ON_T: 0.3, // s it takes to go back on
  THR: 0.15, // |stick| past this is riding input (the sticks' dead zone is already gone: input.js)
  STEER: 0.3, // |steer| past this is riding input
  QUIET: 0.1, // ... and both back under this re-arm a stick held through a press
  CANCEL: 0.5, // a quick stop is called off by the stick pushed this far toward the way of travel
  FOOT_LEAD: 0.3, // s before a quick stop's standstill the front foot starts to come off ...
  DECEL_MIN: 2, // ... (m/s^2: the deceleration assumed at least, so without s.decel it is 0.6 m/s)
};

export class StepOff {
  constructor() {
    this.state = 'on';
    this.u = 0; // linear 0..1 (w is its smoothstep)
    this.w = 0;
    this.still = 0; // s stood still with no input
    this.armed = true; // the stick has been back in the middle since the last press
    this.braking = false;
    this.end = 1; // which end goes down (see the header): +1 the tail; -1 the nose, after a quick stop riding switch
    this.pressed = false; // a press waiting for the next step
    this.enabled = true; // false: never steps off (the title screen's backdrop); a new ride's standing-off pose is kept while stopped
    this.stops = 0; // quick stops started (tests)
  }

  /** The step-off button (gamepad X / Square, key X): handled on the next step. */
  press() {
    this.pressed = true;
  }

  /**
   * Straight back on the board, no easing (a fall, a respawn). With { off: true }: straight to standing off, no easing
   * (a NEW ride starts stopped with the foot down: the owner, "And they should start in this position when the game
   * starts."); the first riding input puts the foot back on as ever.
   */
  reset({ off = false } = {}) {
    this.state = off ? 'off' : 'on';
    this.u = this.w = off ? 1 : 0;
    this.still = 0;
    this.braking = this.pressed = false;
    this.end = 1;
    this.armed = true;
  }

  /**
   * @param dt seconds of game time (0 while paused: nothing changes, a press waits)
   * @param s { v, grounded, busy, thr, steer, jump, decel }: the board's speed (signed, m/s), on the ground, down / getting
   *   up / not riding, this frame's input (the player's sticks, or a friend's own lean), and (optional) how fast the
   *   board is slowing (m/s^2, + slowing): it times the foot at the end of a quick stop (FOOT_LEAD)
   */
  step(dt, s) {
    if (!(dt > 0)) return this;
    const press = this.pressed;
    this.pressed = false;
    const speed = Math.abs(s.v || 0);
    if (s.busy || !this.enabled) {
      // disabled (the title screen's backdrop): never steps off, but a rider a new ride put down standing off
      // (reset({ off: true })) stays so while the board stands still, so Ride starts from that very pose
      if (s.busy || this.state !== 'off' || speed > STEP.V_GO || !s.grounded) this.reset();
      return this;
    }
    const thr = s.thr || 0;
    const steer = s.steer || 0;
    const input = Math.abs(thr) > STEP.THR || Math.abs(steer) > STEP.STEER || !!s.jump;
    if (Math.abs(thr) < STEP.QUIET && Math.abs(steer) < STEP.QUIET) this.armed = true;
    const go = input && this.armed;
    const stopped = speed < STEP.V_STOP && s.grounded;

    if (this.state === 'on') {
      this.still = stopped && !input ? this.still + dt : 0;
      if (press && s.grounded) {
        this.armed = !input;
        this.still = 0;
        if (stopped) {
          this.state = 'off';
          if (this.u === 0) this.end = 1; // (a foot still on its way back keeps its end: no swap in one frame)
        } else {
          this.state = 'stopping';
          this.stops++;
          this.end = (s.v || 0) < 0 ? -1 : 1; // (the trailing end: riding switch, the nose)
        }
      } else if (this.still >= STEP.DWELL) {
        this.state = 'off';
        this.end = 1;
      }
    } else if (this.state === 'stopping') {
      const fwd = thr * Math.sign(s.v || 0); // toward the way of travel
      if (press || (this.armed && fwd > STEP.CANCEL)) this.state = 'on';
      else if (stopped) this.state = 'off';
    } else if (press || go || speed > STEP.V_GO || !s.grounded) {
      this.state = 'on';
      this.still = 0;
    }
    this.braking = this.state === 'stopping';

    // (a quick stop about to end: the foot is on its way while the board still rolls the last few centimetres)
    const due = this.braking && s.grounded && speed / Math.max(s.decel || 0, STEP.DECEL_MIN) < STEP.FOOT_LEAD;
    const off = this.state === 'off' || due;
    this.u = clamp(this.u + (off ? dt / STEP.OFF_T : -dt / STEP.ON_T), 0, 1);
    this.w = smoothstep(0, 1, this.u);
    return this;
  }
}

/**
 * How far the board is tipped nose-up (rad, poseBoard's `rest`) by stepping off and a quick stop's slam: the step-off's
 * resting angle on the end that goes down (`end`, StepOff.end: +1 the tail, -1 the nose), and the slam (physics.js
 * qsSlam, `slam` already faded out by the step-off's w) taking the deck from its riding pitch to that end on the dirt.
 * main.js poses the player's board with it (tests/stepoff.test.mjs reads the same function).
 */
export function boardRest(offW, slam, end, rest, slope, pitch) {
  return offW * rest * end + (slam > 0 ? slam * (slope + end * rest - pitch) : 0);
}
