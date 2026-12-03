// Draws the trail skills features (seesaw, skinny, drop, log ride, wooden wave).
//
// world/skillplan.js owns where they stand, their shape and what the wheel rides on; this
// builds what you see when one comes within range and drops it again behind you, like the
// bridges and cabins: the Structures' timber material, a unit box and a unit log, stretched and
// tinted. A feature is two draws (boxes, logs), a seesaw three: its plank is a mesh of its own
// under a pivot, turned every frame by the same function of the player's position that the
// physics uses for the wheel (seesawSlope), so the plank is always under the board.
//
// Every piece's height comes from skillLineY (the riding line) and the ground at its own foot,
// so nothing floats or sinks where the ground slopes.

import * as THREE from 'three';
import { groundHeight, sectionSkills } from './land.js';
import { unitBox as toonBox, unitLog as toonLog } from '../toon/kit.js';
import { trailSkills, trailBeams, skillLineY, skillPoint, skillLocal, skillCollide, skillPanelCollide, seesawSlope, SEESAW_T } from './skillplan.js';
import { damp, makeRng } from '../util.js';
import { unitBox, unitLog } from '../storybook/paint.js';
import { KIT } from '../styles.js';


const RANGE = 230; // m of z: built inside this, dropped beyond it
const BOX = KIT === 'storybook' ? unitBox(17, 0.02) : KIT === 'pixar' ? toonBox(0.1) : new THREE.BoxGeometry(1, 1, 1); // (the storybook style: drawn by hand, src/storybook/paint.js)
const LOG = KIT === 'storybook' ? unitLog(7, 5) : KIT === 'pixar' ? toonLog() : new THREE.CylinderGeometry(0.5, 0.5, 1, 9).rotateZ(Math.PI / 2); // a unit log lying along x (the Pixar style: src/toon/kit.js)
const UPRIGHT = Math.PI / 2;
// Tints multiply the timber texture (a mid brown), so they run well over 1.
const TIMBER = [1.8, 1.55, 1.18];
const PAINT = [3.6, 1.35, 0.22]; // trail-marker orange, on the pegs at each end
const BRICK = [2.3, 0.95, 0.62]; // a split beam's cap (the owner's photo: a timber skinny capped with brick)
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _e = new THREE.Euler();
const _pt = [0, 0];
const _loc = { u: 0, w: 0 };
const PEG_W = 1.75; // m either side of a feature's line its marker pegs stand (the friends go round it nearer than this)

/** Collects the pieces of one feature in its own frame (u along, w across, y world height). */
class Parts {
  constructor(f) {
    this.f = f;
    this.boxes = [];
    this.logs = [];
    this.rng = makeRng(Math.round(f.s) * 7 + 3);
  }
  /** Height of the riding line at u, and its slope there (dy/du). */
  top(u) {
    return skillLineY(this.f, u);
  }
  slope(u) {
    return (skillLineY(this.f, u + 0.1) - skillLineY(this.f, u - 0.1)) / 0.2;
  }
  ground(u, w) {
    skillPoint(this.f, u, w, _pt);
    return groundHeight(_pt[0], _pt[1]);
  }
  shade(k = 1) {
    return k * (0.82 + this.rng() * 0.3);
  }
  /** A box `across` x `thick` x `along`, centred at (u, w, y), tipped to `slope` along u. */
  box(u, w, y, across, thick, along, shade, slope = 0) {
    skillPoint(this.f, u, w, _pt);
    this.boxes.push([_pt[0], y, _pt[1], across, thick, along, shade, -Math.atan(slope), this.f.yaw, 0]);
  }
  /** A log of length `len` and diameter `dia` lying along u, tipped to `slope`. */
  logAlong(u, w, y, len, dia, shade, slope = 0) {
    skillPoint(this.f, u, w, _pt);
    this.logs.push([_pt[0], y, _pt[1], len, dia, dia, shade, 0, this.f.yaw - Math.PI / 2, Math.atan(slope)]);
  }
  logAcross(u, w, y, len, dia, shade) {
    skillPoint(this.f, u, w, _pt);
    this.logs.push([_pt[0], y, _pt[1], len, dia, dia, shade, 0, this.f.yaw, 0]);
  }
  /** A round post from 0.25 m under the ground at (u, w) up to world height `y`. */
  post(u, w, y, dia, shade) {
    const g = this.ground(u, w) - 0.25;
    if (y - g < 0.3) return;
    skillPoint(this.f, u, w, _pt);
    this.logs.push([_pt[0], (y + g) / 2, _pt[1], y - g, dia, dia, shade, 0, 0, UPRIGHT]);
  }
  /**
   * A marker peg either side of each way on: a short stake with an orange top, what shows from
   * the trail (and round the rider, from the chase camera) where the thing starts. Looks only, so
   * they stand at the edge of the tread, out beyond where the friends ride round the timber.
   */
  pegs() {
    const f = this.f;
    if (f.beam) return; // (a split's beam: the path is 0.8 m wide, the island and the other path beside it)
    for (const u of f.oneWay ? [-0.9] : [-0.9, f.L + 0.9]) {
      for (const w of [-PEG_W, PEG_W]) {
        const g = this.ground(u, w);
        this.post(u, w, g + 0.5, 0.09, 0.75);
        skillPoint(f, u, w, _pt);
        this.logs.push([_pt[0], g + 0.56, _pt[1], 0.16, 0.105, 0.105, PAINT, 0, 0, UPRIGHT]);
      }
    }
  }
  /** Something `across` wide and `thick` deep following the riding line from u0 to u1 in pieces of about `piece` metres, its top `under` below the line. */
  run(u0, u1, piece, w, across, thick, under, shade) {
    const n = Math.max(1, Math.round((u1 - u0) / piece));
    const d = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      const u = u0 + (i + 0.5) * d;
      const sl = (this.top(u + d / 2) - this.top(u - d / 2)) / d;
      this.box(u, w, (this.top(u + d / 2) + this.top(u - d / 2)) / 2 - under - thick / 2, across, thick, d * Math.sqrt(1 + sl * sl) + 0.015, typeof shade === 'function' ? shade() : shade, sl);
    }
  }
  meshes(material) {
    const group = new THREE.Group();
    const instance = (geometry, list) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach(([x, y, z, sx, sy, sz, shade, rx, ry, rz], i) => {
        mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)));
        // fresh-sawn timber, a good deal paler than the bridges: under the trees a weathered plank is
        // the colour of the forest floor, and the feature is not seen until the wheel is on it
        if (Array.isArray(shade)) mesh.setColorAt(i, _c.setRGB(shade[0], shade[1], shade[2]));
        else mesh.setColorAt(i, _c.setRGB(TIMBER[0] * shade, TIMBER[1] * shade, TIMBER[2] * shade));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    };
    instance(BOX, this.boxes);
    instance(LOG, this.logs);
    return group;
  }
}

// A balance beam: one thick board up a ramp, along and down, on trestles.
function buildSkinny(P, f) {
  P.run(-0.9, f.L + 0.9, 0.7, 0, f.plank * 2, 0.13, 0, () => P.shade());
  for (let u = 2.4; u <= f.L - 2.3; u += (f.L - 4.8) / 3) {
    const y = P.top(u) - 0.13;
    for (const w of [-f.plank + 0.08, f.plank - 0.08]) P.post(u, w, y, 0.13, P.shade(0.7));
    P.box(u, 0, y - 0.05, f.plank * 2 + 0.18, 0.1, 0.14, P.shade(0.75));
  }
}

// A split's balance beam (the owner's photo): a timber box on posts, a deck capped with a course of
// brick-red pavers along its top (the riding line), dark fascia boards down both sides.
function buildBeam(P, f) {
  // the deck: a pale sawn board the riding line's height, a hair under the cap ...
  P.run(-0.9, f.L + 0.9, 0.7, 0, f.plank * 2 - 0.16, 0.08, 0.006, () => P.shade(1.1));
  // ... and a course of brick-red pavers along each edge, 0.25 m long, alternately lighter and darker
  for (const w of [-f.plank + 0.045, f.plank - 0.045]) {
    let k = 0;
    P.run(-0.9, f.L + 0.9, 0.25, w, 0.09, 0.07, 0, () => (k++ % 2 ? BRICK : BRICK.map((c) => c * 0.84)));
  }
  // a timber box under it: fascia down both sides, posts at the ends and every 1.6 m
  for (const w of [-f.plank + 0.03, f.plank - 0.03]) P.run(-0.6, f.L + 0.6, 0.9, w, 0.06, 0.22, 0.06, 0.55);
  for (let u = 1.2; u <= f.L - 1.1; u += (f.L - 2.3) / Math.max(1, Math.round((f.L - 2.3) / 1.6))) {
    for (const w of [-f.plank + 0.07, f.plank - 0.07]) P.post(u, w, P.top(u) - 0.06, 0.1, P.shade(0.62));
  }
}

// A log ride: a big log on cradles with a hewn top, a smaller one leaning on each end as the way up.
function buildLog(P, f) {
  const R = 3; // the ramps (skillplan.js SPECS.log)
  const DIA = 0.5;
  P.logAlong(f.L / 2, 0, P.top(f.L / 2) - DIA / 2 - 0.01, f.L - 2 * R + 1.5, DIA, P.shade(0.8), f.grade);
  for (const end of [0, 1]) {
    // from under the ground up to where the big log's top begins
    const a = end ? f.L + 1.0 : -1.0;
    const b = end ? f.L - R + 0.6 : R - 0.6;
    const sl = (P.top(b) - P.top(a)) / (b - a);
    P.logAlong((a + b) / 2, 0, (P.top(a) + P.top(b)) / 2 - 0.19, Math.abs(b - a) * Math.sqrt(1 + sl * sl), 0.36, P.shade(0.9), sl);
  }
  // the hewn strip the wheel rides: paler, and what tells you it is meant to be ridden
  P.run(-0.6, f.L + 0.6, 0.55, 0, f.plank * 2 - 0.04, 0.035, -0.012, () => P.shade(1.15));
  // cradles: a short log across under it, a stake either side
  for (let u = R + 0.3; u <= f.L - R - 0.2; u += (f.L - 2 * R - 0.6) / 2) {
    P.logAcross(u, 0, P.top(u) - DIA - 0.1, 1.15, 0.22, P.shade(0.7));
    for (const w of [-0.3, 0.3]) P.post(u, w, P.top(u) - 0.2, 0.1, P.shade(0.65));
  }
}

// A ladder drop: slats across two stringers up to a level deck on posts, which simply ends.
function buildDrop(P, f) {
  const end = f.L; // the lip
  for (let u = -0.5; u < end - 0.05; u += 0.24) P.box(u + 0.12, (P.rng() - 0.5) * 0.03, P.top(u + 0.12) - 0.028, f.plank * 2 + P.rng() * 0.05, 0.05, 0.205, P.shade(), P.slope(u + 0.12));
  for (const w of [-0.36, 0.36]) P.run(-0.6, end, 0.9, w, 0.1, 0.17, 0.05, 0.62);
  for (const u of [3.2, 5.0, 6.6, end - 0.12]) {
    for (const w of [-0.42, 0.42]) P.post(u, w, P.top(u) - 0.05, 0.14, P.shade(0.68));
    P.box(u, 0, P.top(u) - 0.3, 1.0, 0.1, 0.1, 0.6);
  }
  P.box(end - 0.04, 0, P.top(end - 0.1) - 0.11, f.plank * 2 + 0.08, 0.2, 0.09, 0.7); // the lip's edge board
}

// A wooden wave: boardwalk slats over two humps.
function buildWave(P, f) {
  for (let u = -0.7; u < f.L + 0.7; u += 0.22) P.box(u + 0.11, (P.rng() - 0.5) * 0.03, P.top(u + 0.11) - 0.028, f.plank * 2 + P.rng() * 0.05, 0.05, 0.19, P.shade(), P.slope(u + 0.11));
  for (const w of [-0.33, 0.33]) P.run(-0.8, f.L + 0.8, 0.55, w, 0.09, 0.15, 0.05, 0.62);
  for (let u = 2.6; u <= f.L - 2.5; u += 2.1) {
    for (const w of [-0.37, 0.37]) P.post(u, w, P.top(u) - 0.06, 0.12, P.shade(0.68));
  }
}

// A seesaw: the trestle and its axle here; the plank is built by plankMesh, about the pivot.
const PIVOT_UNDER = 0.13; // the axle's centre is this far under the plank's top
function buildSeesaw(P, f) {
  const u = f.L / 2;
  const y = P.top(u) - PIVOT_UNDER;
  P.logAcross(u, 0, y - 0.02, 1.2, 0.12, 0.55);
  for (const w of [-0.5, 0.5]) {
    P.post(u, w, y + 0.1, 0.15, P.shade(0.7));
    // a brace fore and aft of each post
    for (const e of [-1, 1]) {
      const g = P.ground(u + e * 0.42, w);
      const h = y - 0.05 - g;
      skillPoint(f, u + e * 0.21, w, _pt);
      P.boxes.push([_pt[0], g + h / 2, _pt[1], 0.07, Math.hypot(h, 0.42) + 0.1, 0.09, 0.6, -e * Math.atan2(0.42, h), f.yaw, 0]);
    }
  }
  P.box(u, 0, P.ground(u, 0) + 0.03, 1.5, 0.1, 0.22, 0.55); // a sleeper under it all
}
/** The seesaw's plank, in the pivot's own frame: +z along the feature, the pivot at the origin, the plank's top PIVOT_UNDER above it. */
function plankMesh(f, material) {
  const rng = makeRng(Math.round(f.s) * 5 + 1);
  const parts = [[0, PIVOT_UNDER - 0.03, 0, f.plank * 2, 0.06, f.L, 0.95]];
  for (const w of [-0.25, 0.25]) parts.push([w, PIVOT_UNDER - 0.11, 0, 0.08, 0.1, f.L - 0.5, 0.6]);
  // battens across the top, like the rungs of a ladder bridge: what shows it tipping from the saddle
  for (let z = -f.L / 2 + 0.25; z < f.L / 2; z += 0.5) parts.push([0, PIVOT_UNDER + 0.008, z, f.plank * 2 + 0.02, 0.018, 0.07, 0.7 + rng() * 0.2]);
  const mesh = new THREE.InstancedMesh(BOX, material, parts.length);
  parts.forEach(([x, y, z, sx, sy, sz, shade], i) => {
    mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz)));
    mesh.setColorAt(i, _c.setRGB(TIMBER[0] * shade, TIMBER[1] * shade, TIMBER[2] * shade));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const BUILD = { beam: buildBeam, beamShort: buildBeam, skinny: buildSkinny, log: buildLog, drop: buildDrop, wave: buildWave, seesaw: buildSeesaw };

export class Skills {
  /** @param material the Structures' timber material (its texture arrives while riding) */
  constructor(scene, material) {
    this.kind = 'sign'; // crash cause for the one thing here that is a collider: a feature's sign (its post, and its panel: panel())
    this.material = material;
    this.group = new THREE.Group();
    this.group.name = 'skills';
    scene.add(this.group);
    this.built = new Map(); // slot -> { f, object, pivot (a seesaw's), slope }
    this.near = []; // the features drawn now
  }

  _build(f) {
    const P = new Parts(f);
    BUILD[f.kind](P, f);
    P.pegs();
    const object = P.meshes(this.material);
    const entry = { f, object, pivot: null, slope: SEESAW_T };
    if (f.kind === 'seesaw') {
      const pivot = new THREE.Group();
      skillPoint(f, f.L / 2, 0, _pt);
      pivot.position.set(_pt[0], skillLineY(f, f.L / 2) - PIVOT_UNDER, _pt[1]);
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = f.yaw;
      pivot.add(plankMesh(f, this.material));
      object.add(pivot);
      entry.pivot = pivot;
      entry.slope = seesawSlope(f, 0); // at rest the near end is down
      pivot.rotation.x = -Math.atan(f.grade + entry.slope);
    }
    return entry;
  }

  /**
   * Stream the features about the camera and tip the seesaws. `sim` is the player's board:
   * on a plank its slope is seesawSlope at the wheel, exactly what the wheel is riding; off it
   * the plank settles with the end nearer the rider down, if they are lined up with it.
   */
  update(camera, sim, dt = 0) {
    const z = camera.position.z;
    this.near.length = 0;
    trailSkills(z - RANGE - 60, z + RANGE + 60, this.near);
    trailBeams(z - RANGE - 60, z + RANGE + 60, this.near); // (a split's balance beams: skillplan.js splitBeams)
    for (const f of sectionSkills()) this.near.push(f); // (an editor section's own: land.js "Sections")
    for (const f of this.near) {
      if (Math.abs(f.zc - z) < RANGE && !this.built.has(f.k)) {
        const entry = this._build(f);
        this.built.set(f.k, entry);
        this.group.add(entry.object);
      }
    }
    for (const [k, entry] of this.built) {
      if (Math.abs(entry.f.zc - z) >= RANGE + 20) {
        this.group.remove(entry.object);
        entry.object.traverse((o) => o.isInstancedMesh && o.dispose());
        this.built.delete(k);
        continue;
      }
      if (!entry.pivot || !sim) continue;
      const f = entry.f;
      skillLocal(f, sim.x, sim.z, _loc);
      if (sim.deck === f || (sim.grounded === false && Math.abs(_loc.w) < f.hw && _loc.u > 0 && _loc.u < f.L)) {
        entry.slope = seesawSlope(f, _loc.u);
      } else if (Math.abs(_loc.w) < 2.2 && _loc.u > -14 && _loc.u < f.L + 14) {
        entry.slope = damp(entry.slope, _loc.u < f.L / 2 ? SEESAW_T : -SEESAW_T, 7, dt || 1 / 60);
      }
      entry.pivot.rotation.x = -Math.atan(f.grade + entry.slope);
    }
  }

  /** The sign posts; same contract as Forest.collide. */
  collide(x, z, radius, out) {
    return skillCollide(x, z, radius, out);
  }

  /** The sign panels, for a rider's body (physics.js; skillplan.js skillPanelCollide). */
  panel(x, z, radius, y0, y1, out, px, pz) {
    return skillPanelCollide(x, z, radius, y0, y1, out, px, pz);
  }
}
