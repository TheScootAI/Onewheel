// The ambulance (docs/features/ambulance.md). The owner: "If you crash from a 30mph+ nosedive there
// should be an ambulance and the ride is over."
//
// The decision and the state machine, headless (no three.js, no DOM; tests/ambulance.test.mjs):
//   idle -> dispatched (DISPATCH_DELAY: the toast, the body comes to rest) -> arriving (drives in
//   along the trail toward the player from APPROACH metres ahead, slowing to a stop with its nose
//   STOP_GAP short of the body, SIDE off the centre line on the other side from it) -> stopped (lights
//   and siren for SHOW_TIME, two medics walk to the rider) -> over (main.js shows the Ride over screen).
// Only a fall that empties the health meter sends it (reason 'health': src/health.js, the owner: "And then
// the ambulance carts you off when you run out."). A 30 mph+ nosedive used to send it by itself; since
// 2026-12-01 it costs 60 to 78 health instead ("make it so falling at max speed just does a lot of damage,
// not instant kill anymore"), so it sends it only as the last fall; every other fall is a fall as before. One per ride: reset() is "Ride again" or Menu.
// Nothing here is solid and nothing samples anything but land.js (the trail line and surfaceHeight).

import { V_NOSE } from './rider/physics.js';
import { nearestTrail, surfaceHeight, trailAhead, trailDX, trailX } from './world/land.js';

export const AMBULANCE_V = V_NOSE; // m/s: 30 mph, from here a nosedive is 'a big one' (health.js KO_V); no longer sends it
export const DISPATCH_DELAY = 1.2; // s from the crash to the ambulance setting off
export const APPROACH = 80; // m of trail it drives in from (ahead of where the player was going: out of the fog, toward the camera)
export const DRIVE_V = 12; // m/s on the way
export const BRAKE = 3; // m/s^2 slowing to the stop
export const STOP_GAP = 4; // m from its front bumper to the body
export const NOSE = 2.65; // m from its middle to its front bumper (world/rescue.js)
export const TAIL = 2.35; // ... and to its back
export const SIDE = 1.35; // m its middle stands off the trail's centre line
export const FADE_IN = 1.5; // s it dithers in over as it sets off (it starts in the fog anyway)
export const SHOW_TIME = 4.5; // s of lights and siren at the stop before the ride is over
export const MEDIC_OUT = 0.5; // s after the stop the medics get out
export const MEDIC_V = 1.8; // m/s they walk at (briskly)
export const MEDIC_STAND = 0.85; // m from the body they stop at
// The van's footprint (world/rescue.js bodyGeometry, model space): half width to the mirrors, front and back bumpers
export const FOOT_HALF_W = 1.18;
export const FOOT_FRONT = 2.74;
export const FOOT_BACK = 2.46;
const MEDIC_R = 0.3; // m a walker keeps between their middle and the van's side
const MEDIC_CLEAR = 0.45; // m off the van a medic steps out to, and rounds its corners at

/** Does this crash send the ambulance by itself? Never now (only `out`, an emptied meter, does). cause from BoardSim.crash, v its signed speed as it crashed. */
export function needsAmbulance(cause, v) {
  return false; // (no instant send any more: the owner, "make it so falling at max speed just does a lot of damage, not instant kill anymore"; only an empty health meter sends it: health.js)
}

const _n = { s: 0, d: 0 };

/** Where the trail point s lies, `side` metres off it (+ to the trail's +x side), and the trail's heading there. */
function trailPoint(s, side, out) {
  const dx = trailDX(s);
  const k = 1 / Math.sqrt(1 + dx * dx);
  out.x = trailX(s) + side * k;
  out.z = s - side * dx * k;
  out.h = Math.atan2(dx, 1); // heading of increasing s: (sin h, cos h)
  return out;
}

export class Ambulance {
  constructor() {
    this.reset();
  }

  /** A new ride: nothing sent, nothing on the trail. */
  reset() {
    this.state = 'idle';
    this.t = 0; // s in the current state
    this.v = 0; // m/s along the trail
    this.speed = 0; // |v| of the fall that sent it
    this.reason = ''; // 'health' (the meter ran out; 'nosedive' is kept for old callers, never set now)
    this.cause = ''; // the crash cause of the fall that sent it
    this.dir = 1; // the way along the trail (increasing s) the player was going
    this.sStop = 0; // the trail point its middle stops at
    this.left = 0; // m of trail still to drive
    this.side = SIDE;
    this.fade = 0; // 0..1 dithered in
    this.lights = 0; // 0..1 the light bar on
    this.siren = 0; // 0..1 the siren's level (main.js adds distance)
    this.x = this.y = this.z = this.yaw = this.pitch = 0;
    this.medics = [];
  }

  /** The ride is in the ambulance's hands: no respawn, no getting up, the stick does nothing. */
  get holds() {
    return this.state !== 'idle';
  }
  get over() {
    return this.state === 'over';
  }
  /** On the trail to be drawn. */
  get shown() {
    return this.state === 'arriving' || this.state === 'stopped' || this.state === 'over';
  }

  /**
   * The player crashed. `travel` is the way they were going over the ground ({x, z}, any length);
   * `out` true when this fall emptied the health meter (health.js): it comes whatever the cause.
   * @returns true if this sent the ambulance (only from idle: one per ride)
   */
  crash(cause, v, travel, out = false) {
    if (this.state !== 'idle') return false;
    if (!out && !needsAmbulance(cause, v)) return false;
    this.reason = out ? 'health' : 'nosedive';
    this.cause = cause;
    this.state = 'dispatched';
    this.t = 0;
    this.speed = Math.abs(v);
    this._travel = travel ? { x: travel.x, z: travel.z } : { x: 0, z: 1 };
    return true;
  }

  /** Advance dt seconds of game time; body is where the fallen rider is ({x, z}). */
  step(dt, body) {
    if (this.state === 'idle') return;
    this.t += dt;
    if (this.state === 'dispatched') {
      if (this.t >= DISPATCH_DELAY) this._setOff(body);
      return;
    }
    if (this.state === 'arriving') {
      // it closes on a stop STOP_GAP + NOSE along the trail from wherever the body is now (it may still be sliding)
      nearestTrail(body.x, body.z, _n);
      this.sStop = trailAhead(_n.s, this.dir * (STOP_GAP + NOSE));
      this.v = Math.min(DRIVE_V, Math.sqrt(2 * BRAKE * this.left));
      this.left = Math.max(0, this.left - this.v * dt);
      this.fade = Math.min(1, this.fade + dt / FADE_IN);
      if (this.left < 0.02) {
        this.left = 0;
        this.v = 0;
        this.state = 'stopped';
        this.t = 0;
      }
      this._place(trailAhead(this.sStop, this.dir * this.left));
    } else if (this.state === 'stopped') {
      if (this.t >= MEDIC_OUT && !this.medics.length) this._medicsOut(body);
      if (this.t >= SHOW_TIME) {
        this.state = 'over';
        this.t = 0;
      }
    }
    this.lights = this.state === 'arriving' ? Math.min(1, this.fade * 2) : 1;
    this.siren = this.state === 'over' ? Math.max(0, 1 - this.t / 1.5) : this.lights;
    for (const m of this.medics) this._walk(m, dt, body);
  }

  _setOff(body) {
    nearestTrail(body.x, body.z, _n);
    const sb = _n.s;
    // which way along the trail the player was heading: it comes the other way, from ahead
    const dx = trailDX(sb);
    const tr = this._travel;
    this.dir = tr.x * dx + tr.z >= 0 ? 1 : -1;
    // the other side of the centre line from the body (the body lies at d, + on the trail's +x side)
    this.side = _n.d > 0 ? -SIDE : SIDE;
    this.sStop = trailAhead(sb, this.dir * (STOP_GAP + NOSE));
    this.left = APPROACH; // m of trail still to drive
    this.v = DRIVE_V;
    this.fade = 0;
    this.state = 'arriving';
    this.t = 0;
    this._place(trailAhead(this.sStop, this.dir * this.left));
  }

  /** Stand it on the ground at trail point s, facing the way it drives (against dir). */
  _place(s) {
    const p = trailPoint(s, this.side, {});
    const yaw = p.h + (this.dir > 0 ? Math.PI : 0);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const hF = surfaceHeight(p.x + fx * 1.7, p.z + fz * 1.7);
    const hB = surfaceHeight(p.x - fx * 1.7, p.z - fz * 1.7);
    this.x = p.x;
    this.z = p.z;
    this.y = (hF + hB) / 2;
    this.yaw = yaw;
    this.pitch = Math.atan2(hF - hB, 3.4);
  }

  /** p in the van's own frame: x to its +x model side, z forward. */
  _local(x, z) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const dx = x - this.x;
    const dz = z - this.z;
    return { x: dx * fz - dz * fx, z: dx * fx + dz * fz };
  }
  _world(lx, lz) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    return { x: this.x + lx * fz + lz * fx, z: this.z - lx * fx + lz * fz };
  }

  /**
   * Two medics step out on the side of the van nearest the rider (the owner, 2026-12-03: "just have them start
   * on the side that is closest to the player. Right now they come walking through the ambulance"): the cab
   * door and the side door, just clear of its footprint, then round its front corner to the rider (_walk).
   */
  _medicsOut(body) {
    const near = this._local(body.x, body.z).x >= 0 ? 1 : -1; // the rider's side of the van
    const lx = near * (FOOT_HALF_W + MEDIC_R + 0.05);
    for (const [k, lz] of [[1, 1.55], [-1, 0.2]]) {
      const p = this._world(lx, lz);
      // (facing forward as they step out; _walk turns them the way they go)
      const m = { kind: 'medic', k, x: p.x, z: p.z, x0: p.x, z0: p.z, y: this.y, yaw: this.yaw, v: 0, dist: 0, size: 1, look: 0, look0: k > 0 ? 11 : 29, hat: 1, pole: false, point: 0, cross: false, wave: 0, karen: false };
      this.medics.push(m);
    }
  }

  /** Where medic m heads next: its spot beside the rider (kept off the van), or first the van's near corner when the straight line would cross the van. */
  _goal(m, body) {
    // each to a spot beside the rider, either side of the line from the ambulance
    const ax = body.x - this.x;
    const az = body.z - this.z;
    const a = Math.atan2(ax, az) + Math.PI + m.k * 0.75; // from the body back toward the ambulance, fanned out
    const t = this._local(body.x + Math.sin(a) * MEDIC_STAND, body.z + Math.cos(a) * MEDIC_STAND);
    const W = FOOT_HALF_W + MEDIC_R;
    const F = FOOT_FRONT + MEDIC_R;
    const B = FOOT_BACK + MEDIC_R;
    // a spot that would be in (or against) the van: out to its nearest face
    if (Math.abs(t.x) < W && t.z < F && t.z > -B) {
      const out = [W - Math.abs(t.x), F - t.z, t.z + B];
      const i = out.indexOf(Math.min(...out));
      if (i === 0) t.x = (t.x >= 0 ? 1 : -1) * (W + 0.02);
      else if (i === 1) t.z = F + 0.02;
      else t.z = -B - 0.02;
    }
    const p = this._local(m.x, m.z);
    if (segmentHitsBox(p, t, W, F, B)) {
      // round the corner on the medic's own side, toward the spot (ahead or behind the van)
      const sx = p.x >= 0 ? 1 : -1;
      const C = FOOT_HALF_W + MEDIC_CLEAR;
      const cz = t.z >= 0 ? FOOT_FRONT + MEDIC_CLEAR : -FOOT_BACK - MEDIC_CLEAR;
      const c = this._world(sx * C, cz);
      c.via = true;
      return c;
    }
    return this._world(t.x, t.z);
  }

  _walk(m, dt, body) {
    const g = this._goal(m, body);
    const tx = g.x;
    const tz = g.z;
    const dx = tx - m.x;
    const dz = tz - m.z;
    const far = Math.hypot(dx, dz);
    const want = far > 0.05 ? Math.min(MEDIC_V, far * 2 + (g.via ? 1 : 0)) : 0; // (no slowing for a corner)
    m.v += (want - m.v) * Math.min(1, dt * 4);
    const go = Math.min(far, m.v * dt);
    if (far > 1e-6) {
      m.x += (dx / far) * go;
      m.z += (dz / far) * go;
    }
    m.dist += go;
    // face the way they walk, then the rider
    const face = far > 0.15 ? Math.atan2(dx, dz) : Math.atan2(body.x - m.x, body.z - m.z);
    let d = face - m.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    m.yaw += d * Math.min(1, dt * 6);
    m.y = surfaceHeight(m.x, m.z);
  }
}

/** Does the segment p -> q (the van's frame) pass through the box |x| < W, -B < z < F? (slab test) */
function segmentHitsBox(p, q, W, F, B) {
  let t0 = 0;
  let t1 = 1;
  for (const [a, d, lo, hi] of [[p.x, q.x - p.x, -W, W], [p.z, q.z - p.z, -B, F]]) {
    if (Math.abs(d) < 1e-9) {
      if (a <= lo || a >= hi) return false;
      continue;
    }
    let u0 = (lo - a) / d;
    let u1 = (hi - a) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0);
    t1 = Math.min(t1, u1);
    if (t0 >= t1) return false;
  }
  return true;
}

// --- the Ride over screen's numbers ------------------------------------------------------------

const MPH = 2.23694;

/** "12:05" from seconds. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * The ride's numbers, as the HUD shows them. distance m, time s, top and nose m/s, metric as the HUD's unit;
 * falls and taken (damage points) from health.js; reason the ambulance's ('nosedive' shows the nosedive
 * speed, 'health' the fall that emptied the meter, lastFall its name; the default).
 * @returns [[label, value], ...]
 */
export function rideStats({ distance, time, top, nose, metric, falls = 0, taken = 0, reason = 'health', lastFall = '' }) {
  const speed = (v) => (metric ? (v * 3.6).toFixed(1) + ' km/h' : (v * MPH).toFixed(1) + ' mph');
  return [
    ['Distance', metric ? (distance / 1000).toFixed(2) + ' km' : (distance / 1609.344).toFixed(2) + ' mi'],
    ['Ride time', clock(time)],
    ['Top speed', speed(top)],
    reason === 'health' ? ['Last fall', bare(lastFall) || 'Wipe-out'] : ['Nosedive at', speed(nose)],
    ['Falls', String(falls)],
    ['Damage taken', String(Math.round(taken))],
  ];
}

/** "a hard landing" -> "Hard landing" (health.js FALL_NAME, for a tile). */
const bare = (name) => name.replace(/^(a|the) /, '').replace(/^./, (c) => c.toUpperCase());

/** The Ride over screen's line under the title. */
export function rideOverLine(reason, lastFall) {
  return reason === 'health' ? `Out of health after ${lastFall || 'one fall too many'}. The paramedics have you.` : 'A big nosedive. The paramedics have you.';
}
