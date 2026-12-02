// Third-person chase camera. It trails the rider on a damped arm, swings to stay
// behind the direction of travel, widens its field of view with speed, slides in
// front of tree trunks that would block the view and never dips below the ground.
// Sign conventions (yaw, lean, travelSign) are defined at the top of rider/physics.js.

import * as THREE from 'three';
import { groundHeight } from './world/land.js';
import { clamp, damp, wrapAngle } from './util.js';

const FALL_FOLLOW = 2.5; // 1/s: how quickly the camera drifts after a tumbling rider

// Look behind (the owner: "i want to press a button to have a look behind me camera. r1 on the
// controller."; "R2 should be jump. R1 should be lookback. I am using a PS5 controller"). While it is
// held (gamepad RB / R1, key B; main.js gates it to riding, not crashed, no fall, no ambulance) the
// arm swings round the rider to the front of the board, a little higher, and looks back down the
// trail past the rider. Still third person: only the arm's yaw, height and look-at point change.
// The blend is a linear ramp eased by smoothstep: no overshoot, no shake while back.
export const LOOK_IN = 0.25; // s to swing fully round
export const LOOK_OUT = 0.25; // s to swing back once let go
export const LOOK_CRASH_OUT = 1.5; // s: back the slow way in a wipe-out (the camera stays calm, FALL_FOLLOW)
export const LOOK_RISE = 0.45; // m: extra height when fully back, so what follows shows over the rider
export const LOOK_BEHIND = 1.5; // m: the look-at point sits at least this far behind the rider when fully back

export const LOOK_CLEAR = 0.7; // m: a rider this close to the swung arm's line shortens it ...
export const LOOK_SHORT = 0.9; // m: ... to stop this far short of them (friends lead 4 to 8.5 m ahead: buddy.js)

/**
 * How long the arm may be (up to `want`) from the rider at (fx, fz) along -(sn, cs) without ending
 * in or beyond someone in `others` ([{x, z}], friends): the camera never sits inside a friend.
 */
export function armClear(fx, fz, sn, cs, want, others) {
  let allowed = want;
  for (const o of others) {
    const dx = o.x - fx;
    const dz = o.z - fz;
    const along = -(dx * sn + dz * cs); // metres out along the arm
    if (along <= 0 || along > want + LOOK_CLEAR) continue;
    if (Math.abs(dx * cs - dz * sn) > LOOK_CLEAR) continue;
    allowed = Math.min(allowed, along - LOOK_SHORT);
  }
  return allowed;
}

/** The blend ramp (0 ahead .. 1 fully back), linear in time. */
export function stepLook(b, held, dt, outTime = LOOK_OUT) {
  return held ? Math.min(1, b + dt / LOOK_IN) : Math.max(0, b - dt / outTime);
}
/** Smoothstep of the ramp: zero speed at both ends, never past 0 or 1. */
export const easeLook = (b) => b * b * (3 - 2 * b);

/**
 * Where the arm ends and what it looks at, for a blend e (eased) of look-back. armYaw is the chase
 * yaw (behind the way of travel at e 0); travelYaw is the way of travel (riding switch included:
 * physics.js travelSign), so behind is always opposite the travel. lead (m) is how far ahead the
 * look-at point leads at e 0. Pure, for tests/lookback.test.mjs.
 */
export function lookBackPose(fx, fz, armYaw, travelYaw, e, dist, lead) {
  const yaw = armYaw + Math.PI * e;
  const l = lead - e * (2 * lead + LOOK_BEHIND); // +lead ahead at e 0, lead + LOOK_BEHIND behind at e 1
  return {
    yaw,
    px: fx - Math.sin(yaw) * dist,
    pz: fz - Math.cos(yaw) * dist,
    tx: fx + Math.sin(travelYaw) * l,
    tz: fz + Math.cos(travelYaw) * l,
    rise: LOOK_RISE * e,
  };
}

export class ChaseCamera {
  constructor(camera, forest) {
    this.camera = camera;
    this.forest = forest;
    this.yaw = 0;
    this.orbit = 0; // user look-around offset
    this.orbitPitch = 0;
    this.orbitHold = 0;
    this.distBase = 3.7;
    this.dist = 3.7;
    this.rise = 0.62; // camera height above the point it looks at: high enough to see the trail past the rider
    this.lift = 0; // extra height while friends ride ahead, so they show over the rider's shoulders (set by main.js)
    this.lifted = 0;
    this.target = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.focus = new THREE.Vector3(); // what the arm hangs from: the rider, or a calm point near a tumbling body
    this.shake = 0;
    this.t = 0;
    this.baseFov = camera.fov;
    this._v = new THREE.Vector3();
    this.inited = false;
    this.lookBack = false; // held: look behind (set by main.js tick() each frame)
    this.lookRamp = 0; // 0..1, linear (stepLook)
    this.look = 0; // eased blend (easeLook)
    this.others = []; // [{x, z}]: friends, kept off the swung arm (set by main.js)
  }

  cycleDistance() {
    const opts = [3.7, 5.5, 2.6];
    this.distBase = opts[(opts.indexOf(this.distBase) + 1) % opts.length];
  }

  snap(sim) {
    this.yaw = sim.yaw;
    this.orbit = 0;
    this.orbitPitch = 0;
    this.lookRamp = this.look = 0; // (a respawn or a new ride never starts mid-swing)
    this.inited = false;
  }

  /** @param at world point to look at (the rider's chest, or the body while it tumbles) */
  update(sim, at, input, dt) {
    this.t += dt;
    const speed = Math.abs(sim.v);
    // A tumbling body flicks about and the camera must not follow every flick: in a wipe-out the
    // arm hangs from a point that drifts after the body. The owner: "when I fall the camera does a
    // lot of jiggling. It should not."
    const focus = this.focus;
    if (!this.inited || !sim.crashed) focus.copy(at);
    else focus.set(damp(focus.x, at.x, FALL_FOLLOW, dt), damp(focus.y, at.y, FALL_FOLLOW, dt), damp(focus.z, at.z, FALL_FOLLOW, dt));

    // user orbit, easing back behind the rider once they let go and are moving
    if (input.orbitX !== 0 || input.orbitY !== 0) this.orbitHold = 1.6;
    this.orbit = wrapAngle(this.orbit + input.orbitX);
    this.orbitPitch = clamp(this.orbitPitch + input.orbitY, -0.5, 0.9);
    input.orbitX = input.orbitY = 0;
    this.distBase = clamp(this.distBase + input.zoom, 2.2, 11);
    input.zoom = 0;
    this.orbitHold -= dt;
    if (this.orbitHold <= 0 && speed > 1) {
      this.orbit = damp(this.orbit, 0, 2.2, dt);
      this.orbitPitch = damp(this.orbitPitch, 0, 2.2, dt);
    }

    // follow the direction of travel (so riding switch keeps the trail in view)
    // (in the air that is the flight path, moveYaw, so a twist of the nose does not swing the view)
    const my = sim.moveYaw ?? sim.yaw;
    const travelYaw = sim.travelSign < 0 ? my + Math.PI : my;
    const rate = sim.crashed ? 0.6 : 2.4 + Math.min(2.5, speed * 0.3);
    this.yaw += wrapAngle(travelYaw - this.yaw) * (1 - Math.exp(-rate * dt));
    // look behind: the arm swings round to the front (never while crashed; a crash returns slowly)
    this.lookRamp = stepLook(this.lookRamp, this.lookBack && !sim.crashed, dt, sim.crashed ? LOOK_CRASH_OUT : LOOK_OUT);
    const e = (this.look = easeLook(this.lookRamp));
    // lead the look-at point a little into the direction of travel (behind the rider when looking back)
    const lead = Math.min(2.2, speed * 0.22);
    const lp = lookBackPose(focus.x, focus.z, this.yaw + this.orbit, travelYaw, e, 1, lead);
    const yaw = lp.yaw;

    const wantDist = this.distBase + speed * 0.05;
    const sn = Math.sin(yaw);
    const cs = Math.cos(yaw);

    const tx = lp.tx;
    const tz = lp.tz;
    const ty = focus.y;
    if (!this.inited) this.target.set(tx, ty, tz);
    this.target.x = damp(this.target.x, tx, 14, dt);
    this.target.z = damp(this.target.z, tz, 14, dt);
    this.target.y = damp(this.target.y, ty, 8, dt);

    // keep trunks out of the line of sight by shortening the arm
    const block = this.forest.segmentBlock(focus.x, focus.z, focus.x - sn * wantDist, focus.z - cs * wantDist, 0.3);
    let allowed = Math.max(1.6, wantDist * block);
    if (e > 0) allowed = Math.max(1.6, Math.min(allowed, armClear(focus.x, focus.z, sn, cs, wantDist, this.others))); // (looking back: not inside a friend ahead)
    this.dist = allowed < this.dist ? damp(this.dist, allowed, 14, dt) : damp(this.dist, allowed, 2.2, dt);

    this.lifted = this.inited ? damp(this.lifted, this.lift, 2, dt) : this.lift;
    const pitchUp = this.rise + this.lifted + lp.rise + this.orbitPitch * this.dist * 0.6;
    let px = focus.x - sn * this.dist;
    let pz = focus.z - cs * this.dist;
    let py = focus.y + pitchUp + (this.dist - 3.7) * 0.2;
    // terrain clearance at the camera and halfway along the arm
    const floor = Math.max(groundHeight(px, pz), groundHeight((px + focus.x) / 2, (pz + focus.z) / 2) - 0.4) + 0.55;
    if (py < floor) py = floor;
    if (!this.inited) {
      this.pos.set(px, py, pz);
      this.inited = true;
    }
    this.pos.x = px;
    this.pos.z = pz;
    this.pos.y = damp(this.pos.y, py, 7, dt);
    if (this.pos.y < floor - 0.25) this.pos.y = floor - 0.25;

    // vibration: rough ground, landings and crashes
    this.shake = damp(this.shake, 0, 5, dt);
    const s = sim.crashed ? 0 : (this.shake + sim.rough * 0.012 + Math.max(0, speed - 6) * 0.0012) * (1 - e); // (none while looking back)
    const t = this.t;
    const jx = (Math.sin(t * 37.1) + Math.sin(t * 59.3)) * s;
    const jy = (Math.sin(t * 43.7) + Math.sin(t * 71.9)) * s;

    this.camera.position.set(this.pos.x + cs * jx, this.pos.y + jy, this.pos.z - sn * jx);
    this._v.copy(this.target);
    this._v.y += jy * 0.5;
    this.camera.lookAt(this._v);
    // a touch of roll into the carve
    this.camera.rotateZ(sim.lean * sim.travelSign * 0.12 * (1 - e)); // (faded out looking back: from the front it would read mirrored)

    const fov = this.baseFov + Math.min(11, speed * 1.1);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = damp(this.camera.fov, fov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }
}
