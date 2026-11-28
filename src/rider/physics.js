// Onewheel dynamics.
//
// A Onewheel is an inverted pendulum on a single driven wheel: the rider's lean sets
// the traction force the motor must supply to keep the board level, so "lean = throttle".
// What the sim models:
//   * traction acceleration from fore/aft lean, limited by motor torque and power,
//   * coasting: gravity along the slope, rolling resistance (much higher off-trail), air drag,
//   * pushback near top speed and a nosedive if you keep demanding more than the motor has,
//   * carving: side lean -> coordinated turn (lateral accel limited by grip), pivot turns at low speed,
//   * ground following with launch/landing when the ground falls away faster than gravity,
//   * trunk collisions and wipe-outs.
//
// Conventions (the one place they are defined; other modules refer here):
//   * heading = (sin yaw, 0, cos yaw); yaw 0 points down +z. With y up this frame is
//     right-handed, so INCREASING yaw turns LEFT as seen from behind the rider.
//   * board frame: +Z nose, +Y up, +X the left of the nose (the rider's heel side).
//   * steer > 0 means "turn right relative to the direction of travel", riding forward
//     or switch, so yawRate = -steer * rate in both cases.
//   * lean > 0 tips toward board +X; latAccel is the acceleration along board +X.
//   * v is signed along the nose; travelSign is +1 riding forward, -1 riding switch.

import { groundHeight, nearestTrail, trailX, trailHeading, TRAIL_HALF_WIDTH } from '../world/land.js';
import { clamp, damp, smoothstep, wrapAngle } from '../util.js';
import { WHEEL_R } from './dims.js';

export const G = 9.81;
const A_LEAN = 3.3; // m/s^2 traction at full forward lean
const A_BRAKE = 4.2; // m/s^2 at full back lean
const A_PEAK = 4.4; // torque-limited acceleration
const POWER_PER_KG = 22; // W/kg -> power-limited acceleration = P/(m v); GT-S class motor
const DRAG = 0.0115; // 1/m  (a = DRAG * v^2)
const ROLL_TRAIL = 0.22; // m/s^2 rolling resistance on packed dirt
const ROLL_OFF = 1.15; // ... in duff, grass and roots
export const V_PUSHBACK = 9.83; // m/s (22 mph) where speed pushback begins on a GT-S
const V_REVERSE_MAX = 3.2;
const A_LAT_TRAIL = 6.0; // m/s^2 available cornering grip on the tread
const A_LAT_OFF = 4.2;
const PIVOT_RATE = 2.3; // rad/s yaw authority near standstill
const CRASH_IMPACT = 6.2; // m/s landing speed normal to ground that throws the rider
const SLOPE_HOLD = 0.72; // fraction of the slope a neutral rider holds without thinking
const CRASH_TREE = 3.2; // m/s into a trunk
const MIN_AIR_SPEED = 2.2; // m/s below which the board cannot take off

const _g = { h: 0, d: 0, s: 0 };
const _hit = { nx: 0, nz: 0, depth: 0 };

/** Steering input that turns the board toward a heading `yawError` radians away. */
export const steerToward = (yawError) => clamp(-yawError * 2.6, -1, 1);

export class BoardSim {
  /**
   * @param colliders objects with collide(x, z, radius, out) and a `kind` (crash cause)
   * @param s trail parameter to start at
   */
  constructor(colliders = [], s = 0) {
    this.colliders = colliders;
    this.slope = 0; // ground slope along heading (rad)
    this.accel = 0; // last longitudinal acceleration (m/s^2)
    this.traction = 0;
    this.latAccel = 0;
    this.yawRate = 0;
    this.onTrail = 1; // 0..1
    this.rough = 0; // 0..1 surface roughness felt by the rider
    this.wheelAngle = 0;
    this.distance = 0;
    this.battery = 1;
    this.crashCause = '';
    this.onCrash = null; // (cause, speedAtImpact)
    this.onLand = null; // (impactSpeed)
    this.reset(s);
  }

  /** Stand the board on the trail at parameter s, stationary and upright. */
  reset(s) {
    this.x = trailX(s);
    this.z = s;
    this.y = groundHeight(this.x, this.z);
    // free-fall body tracked alongside the ground (see _advance)
    this.fy = this.groundY = this.y;
    this.fvy = 0;
    this.yaw = trailHeading(s);
    this.v = 0; // signed speed along the nose (m/s)
    this.vy = 0;
    this.travelSign = 1;
    this.grounded = true;
    this.airTime = 0;
    this.thr = 0; // smoothed fore/aft lean -1..1
    this.steer = 0; // smoothed side lean -1..1
    this.lean = 0; // body roll into the turn (rad)
    this.pitch = 0; // board pitch, + = nose up (rad)
    this.pushback = 0; // 0..1
    this.overload = 0; // 0..1 -> nosedive at 1
    this.landing = 0; // decaying landing impulse for animation / camera
    this.crashed = false;
  }

  /** Respawn on the trail next to wherever the rider ended up. */
  respawn() {
    nearestTrail(this.x, this.z, _g);
    this.reset(_g.s);
  }

  crash(cause) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashCause = cause;
    if (this.onCrash) this.onCrash(cause, this.v);
  }

  step(dt, input) {
    if (this.crashed) {
      // the riderless board rolls on a little and stops
      this.v = damp(this.v, 0, this.crashCause === 'nosedive' ? 7 : 2.2, dt);
      this._advance(dt, false);
      this.pitch = damp(this.pitch, -0.28, 6, dt);
      this.lean = damp(this.lean, 0, 4, dt);
      this.landing = damp(this.landing, 0, 6, dt);
      return;
    }

    // --- rider input is a body lean, which takes time to develop
    this.thr = damp(this.thr, input.thr, Math.abs(input.thr) > Math.abs(this.thr) ? 4.5 : 7, dt);
    this.steer = damp(this.steer, input.steer, Math.abs(input.steer) > Math.abs(this.steer) ? 6 : 8, dt);

    // --- surface
    groundHeight(this.x, this.z, _g);
    const ad = Math.abs(_g.d);
    this.onTrail = 1 - smoothstep(TRAIL_HALF_WIDTH - 0.05, TRAIL_HALF_WIDTH + 0.7, ad);
    const sn = Math.sin(this.yaw);
    const cs = Math.cos(this.yaw);
    const e = 0.45;
    const hF = groundHeight(this.x + sn * e, this.z + cs * e);
    const hB = groundHeight(this.x - sn * e, this.z - cs * e);
    this.slope = Math.atan2(hF - hB, 2 * e);

    const speed = Math.abs(this.v);
    const dir = this.v >= 0 ? 1 : -1;
    // riding switch is decided once, with hysteresis, and shared with camera and rider
    if (this.v < -0.8) this.travelSign = -1;
    else if (this.v > -0.3) this.travelSign = 1;

    let ax = 0;
    if (this.grounded) {
      // what the motor can deliver right now: torque-limited at low speed, power-limited above
      const motorMax = Math.min(A_PEAK, (POWER_PER_KG * (0.55 + 0.45 * this.battery)) / Math.max(speed, 0.5));
      // Standing "neutral" the rider unconsciously holds most of the slope, so only part
      // of gravity is felt as coasting; the motor still has to supply all of that hold.
      const hold = SLOPE_HOLD * G * Math.sin(this.slope);

      // traction demanded by the lean
      let demand = this.thr >= 0 ? this.thr * A_LEAN : this.thr * A_BRAKE;

      // pushback: the nose lifts as the motor nears its limit (speed or duty), rocking the rider back
      const duty = (Math.max(0, demand) + Math.max(0, hold)) / motorMax;
      const pbTarget = Math.max(smoothstep(V_PUSHBACK, V_PUSHBACK + 1.3, this.v), this.v > 3 ? smoothstep(1.6, 2.2, duty) * 0.7 : 0);
      this.pushback = damp(this.pushback, pbTarget, 5, dt);
      demand -= this.pushback * 1.2;

      let traction = clamp(demand + hold, -A_PEAK, motorMax);
      if (this.v < -V_REVERSE_MAX && traction < hold) traction = hold;
      this.traction = traction;

      // nosedive: keep leaning hard through pushback and the nose eventually drops
      const pushing = input.thr > 0.8 && this.v > V_PUSHBACK + 0.45;
      const overspeed = this.v > V_PUSHBACK + 2.2 && input.thr > 0.2;
      if (pushing || overspeed) this.overload += dt * (overspeed ? 0.8 : 0.42);
      else this.overload -= dt * 0.9;
      this.overload = clamp(this.overload, 0, 1);
      if (this.overload >= 1) {
        this.crash('nosedive');
        return;
      }

      const roll = ROLL_TRAIL + (ROLL_OFF - ROLL_TRAIL) * (1 - this.onTrail);
      ax = traction - G * Math.sin(this.slope);
      const coastG = Math.abs((1 - SLOPE_HOLD) * G * Math.sin(this.slope));
      // resistances oppose motion
      const resist = roll + DRAG * speed * speed;
      if (speed > 0.05) ax -= dir * resist;
      else if (coastG < resist + 0.35 && Math.abs(this.thr) < 0.08) {
        // balanced at a standstill: the rider just holds the board there
        ax = 0;
        this.v = 0;
      }
      const vPrev = this.v;
      this.v += ax * dt;
      // resistance can't reverse the direction of travel within a step
      if (Math.abs(this.thr) < 0.08 && vPrev !== 0 && Math.sign(this.v) !== Math.sign(vPrev) && coastG < resist + 0.35) this.v = 0;
      this.accel = ax;

      // --- steering
      const grip = A_LAT_TRAIL + (A_LAT_OFF - A_LAT_TRAIL) * (1 - this.onTrail);
      const rate = Math.min(PIVOT_RATE, grip / Math.max(speed, 0.1));
      this.yawRate = -this.steer * rate;
      this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
      this.latAccel = this.yawRate * this.v;
      // carving scrubs a little speed
      this.v -= dir * Math.abs(this.latAccel) * 0.035 * dt * Math.min(1, speed);
    } else {
      // in the air: no drive, a touch of body-english yaw
      this.yawRate = -this.steer * 0.5;
      this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
      this.v -= dir * DRAG * speed * speed * dt;
      this.accel = 0;
      this.latAccel = 0;
      this.overload = Math.max(0, this.overload - dt);
    }

    this._advance(dt, true);
    if (this.crashed) return;

    // --- attitude
    const targetLean = clamp(Math.atan2(this.latAccel, G), -0.62, 0.62) - this.steer * this.travelSign * 0.05 * (1 - Math.min(1, speed / 2));
    this.lean = damp(this.lean, targetLean, 9, dt);
    let targetPitch = -this.thr * 0.085 + this.pushback * 0.11 + this.slope * 0.45 - this.overload * this.overload * 0.2;
    if (!this.grounded) targetPitch = clamp(this.vy * -0.03, -0.25, 0.2);
    this.pitch = damp(this.pitch, targetPitch, 10, dt);
    this.landing = damp(this.landing, 0, 5, dt);

    // --- surface feel + bookkeeping
    this.rough = (1 - this.onTrail) * Math.min(1, speed / 3.5);
    this.wheelAngle += (this.v * dt) / WHEEL_R;
    this.distance += speed * dt;
    // battery: drive power drains, braking regenerates a little
    const tr = this.grounded ? this.traction : 0;
    this.battery = clamp(this.battery - (tr > 0 ? 6e-5 * tr * speed + 1.2e-5 * speed : 2e-5 * tr * speed) * dt, 0.03, 1);
  }

  _advance(dt, canCrash) {
    const sn = Math.sin(this.yaw);
    const cs = Math.cos(this.yaw);
    const horiz = this.v * (this.grounded ? Math.cos(this.slope) : 1);
    let nx = this.x + sn * horiz * dt;
    let nz = this.z + cs * horiz * dt;

    // trunks, boulders and logs
    for (const c of this.colliders) {
      const hit = c.collide(nx, nz, 0.2, _hit);
      if (!hit) continue;
      const vn = -(sn * hit.nx + cs * hit.nz) * this.v; // closing speed
      nx += hit.nx * hit.depth;
      nz += hit.nz * hit.depth;
      if (canCrash && vn > CRASH_TREE) {
        this.x = nx;
        this.z = nz;
        this.crash(c.kind);
        this.v *= -0.15;
        return;
      }
      if (vn > 0) this.v *= vn > 1 ? -0.25 : 0.6;
    }

    // Vertical motion. A free-falling "body" (fy, fvy) is tracked alongside the ground:
    // while it would sink into the ground the board is simply pressed onto the trail;
    // when the ground falls away faster than gravity a gap opens. The rider's legs
    // absorb the first few centimetres, beyond that the board is airborne.
    const hNew = groundHeight(nx, nz);
    const groundVy = (hNew - this.groundY) / dt;
    this.fvy -= G * dt;
    this.fy += this.fvy * dt;
    let impact = 0;
    const wasGrounded = this.grounded;
    // a slow board never leaves the ground: the rider just rides the bump out
    if (this.fy <= hNew || (wasGrounded && Math.abs(this.v) < MIN_AIR_SPEED)) {
      impact = Math.max(0, groundVy - this.fvy);
      this.fy = hNew;
      this.fvy = groundVy;
    }
    this.grounded = this.fy - hNew < (wasGrounded ? 0.035 : 0.0005);
    if (this.grounded) {
      this.y = hNew;
      this.vy = groundVy;
      if (!wasGrounded) {
        // touchdown: closing speed along the ground normal
        impact *= Math.cos(this.slope);
        this.landing = Math.min(1.5, impact / 4);
        if (this.onLand) this.onLand(impact);
        if (canCrash && impact > CRASH_IMPACT) this.crash('landing');
        else this.v *= 1 - Math.min(0.25, impact * 0.02);
      }
    } else {
      if (wasGrounded) this.airTime = 0;
      this.airTime += dt;
      this.y = this.fy;
      this.vy = this.fvy;
    }
    this.groundY = hNew;
    this.x = nx;
    this.z = nz;
  }

  get speedMph() {
    return Math.abs(this.v) * 2.23694;
  }
  get speedKph() {
    return Math.abs(this.v) * 3.6;
  }
}
