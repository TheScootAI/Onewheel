// Things people built at the places along the trail: the bridges that carry the tread over
// streams and rivers, log cabins in their clearings, and the Redwood Shores buildings.
//
// land.js owns where they are (trailBridges, trailCabins) and what the wheel rides on
// (surfaceHeight); this builds what you see when a place comes within range and drops it
// again behind you. Everything is made of two instanced shapes, a unit box and a unit log,
// stretched and tinted: a bridge is one draw, a cabin three.
//
// The timber's texture is NOT needed to start: the material begins with a one-pixel
// stand-in and loadTextures() swaps the real planks in while the player is riding, with no
// shader recompile (the material has a map from the start).

import * as THREE from 'three';
import { groundHeight, nearestTrail, trailBridges, trailBuildings, trailCabins, trailDX, trailHeight, trailHeading, trailPlaces, trailX, BRIDGE_HALF_WIDTH, PLACE_PERIOD } from './land.js';
import { makeRng } from '../util.js';

const RANGE = 300;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function buildBridge(br, material) {
  const parts = []; // [x, y, z, yaw, sx, sy, sz, shade]
  const rng = makeRng(Math.round(br.place.s0));
  /** A box centred `d` metres left of the trail at parameter s, `y` above the deck line. */
  const box = (s, d, y, sx, sy, sz, shade) => {
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    parts.push([trailX(s) + inv * d, trailHeight(s) + y, s - dx * inv * d, trailHeading(s), sx, sy, sz, shade]);
  };
  const a = br.sA - 0.4;
  const b = br.sB + 0.4;
  // deck planks, each a little different
  const PLANK = 0.23;
  for (let s = a; s < b; s += PLANK) box(s, (rng() - 0.5) * 0.04, -0.035, BRIDGE_HALF_WIDTH * 2 + 0.1 + rng() * 0.08, 0.05, PLANK - 0.025, 0.8 + rng() * 0.35);
  // stringers under them and a kerb along each edge, in metre lengths that follow the trail
  for (let s = a; s < b; s += 1) {
    for (const side of [-1, 1]) {
      box(s + 0.5, side * 0.85, -0.17, 0.14, 0.22, 1.04, 0.55);
      box(s + 0.5, side * (BRIDGE_HALF_WIDTH - 0.02), 0.045, 0.11, 0.11, 1.04, 0.7);
    }
  }
  // posts down into the bed, at both ends and every few metres between
  const bays = Math.max(1, Math.round((b - a) / 3.5));
  for (let i = 0; i <= bays; i++) {
    const s = a + ((b - a) * i) / bays;
    for (const side of [-1, 1]) {
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const d = side * (BRIDGE_HALF_WIDTH + 0.06);
      const bed = groundHeight(trailX(s) + inv * d, s - dx * inv * d);
      const top = trailHeight(s) + 0.42;
      const len = top - bed + 0.5;
      box(s, d, 0.42 - len / 2, 0.16, len, 0.16, 0.6);
    }
  }
  const mesh = new THREE.InstancedMesh(BOX, material, parts.length);
  parts.forEach(([x, y, z, yaw, sx, sy, sz, shade], i) => {
    mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz)));
    mesh.setColorAt(i, _c.setRGB(0.95 * shade, 0.84 * shade, 0.72 * shade)); // weathered timber
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const LOG = new THREE.CylinderGeometry(0.5, 0.5, 1, 9).rotateZ(Math.PI / 2); // a unit log lying along x
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20); // a unit column standing along y
// Tints multiply the timber texture (a mid brown), so they are pale: near white shows the wood as it is.
const TIMBER = [1.0, 0.86, 0.7];
const ROOF = [0.42, 0.4, 0.4];
const _e = new THREE.Euler();
const _w = new THREE.Matrix4();

/** A log cabin: stacked log walls with crossed corners, a pitched roof, a door, a lit window, a chimney, a porch and a wood pile. */
export function buildCabin(c, material) {
  const boxes = [];
  const logs = [];
  const rng = makeRng(Math.round(c.s0) + 7);
  // local frame: origin on the pad under the middle of the cabin, +z out of the front door, +x to its right
  const add = (list, x, y, z, sx, sy, sz, rgb, rx = 0, ry = 0) => list.push([x, y, z, sx, sy, sz, rgb, rx, ry]);
  const shade = (rgb, k) => rgb.map((v) => v * k);
  const W = c.w;
  const D = c.d;
  const DIA = 0.28;
  const COURSES = 9;
  const wallH = COURSES * DIA * 0.93;
  for (let k = 0; k < COURSES; k++) {
    const y = (k + 0.5) * DIA * 0.93;
    for (const zs of [-1, 1]) add(logs, 0, y, (zs * D) / 2, W + 0.55, DIA, DIA, shade(TIMBER, 0.85 + rng() * 0.3));
    // the end walls sit half a log higher, so the corners lock together
    for (const xs of [-1, 1]) add(logs, (xs * W) / 2, y + DIA * 0.46, 0, D + 0.55, DIA, DIA, shade(TIMBER, 0.85 + rng() * 0.3), 0, Math.PI / 2);
  }
  // gables: shorter and shorter logs up to the ridge
  const PITCH = 0.66; // radians, about 38 degrees
  const ridge = (D / 2) * Math.tan(PITCH);
  for (let y = wallH + DIA * 0.9; y < wallH + ridge - 0.1; y += DIA * 0.93) {
    const len = D * (1 - (y - wallH) / ridge);
    for (const xs of [-1, 1]) add(logs, (xs * W) / 2, y, 0, len + 0.2, DIA, DIA, shade(TIMBER, 0.85 + rng() * 0.3), 0, Math.PI / 2);
  }
  // roof: two slabs with an overhang, and a ridge board
  const EAVE = 0.55;
  const slope = (D / 2 + EAVE) / Math.cos(PITCH);
  for (const zs of [-1, 1]) {
    const mid = (D / 2 + EAVE) / 2;
    add(boxes, 0, wallH + ridge - mid * Math.tan(PITCH) + 0.16, zs * mid, W + 1.1, 0.1, slope, ROOF, zs * PITCH);
  }
  add(boxes, 0, wallH + ridge + 0.2, 0, W + 1.14, 0.1, 0.22, shade(ROOF, 0.8));
  // floor, door with its frame, a window with a warm light behind it (drawn separately)
  add(boxes, 0, 0.06, 0, W - 0.2, 0.12, D - 0.2, shade(TIMBER, 0.6));
  const front = D / 2 + DIA / 2;
  add(boxes, -0.9, 1.0, front - 0.02, 0.92, 1.96, 0.08, [0.5, 0.32, 0.2]);
  add(boxes, -0.9, 2.02, front, 1.12, 0.1, 0.12, shade(TIMBER, 0.7));
  for (const xs of [-1, 1]) add(boxes, -0.9 + xs * 0.51, 1.0, front, 0.1, 2.0, 0.12, shade(TIMBER, 0.7));
  add(boxes, 1.55, 1.5, front, 1.2, 0.1, 0.14, shade(TIMBER, 0.7));
  add(boxes, 1.55, 0.95, front, 1.2, 0.1, 0.14, shade(TIMBER, 0.7));
  for (const xs of [-1, 0, 1]) add(boxes, 1.55 + xs * 0.55, 1.22, front, 0.08, 0.6, 0.12, shade(TIMBER, 0.7));
  // porch: a plank deck, two posts and a step
  for (let i = 0; i < 7; i++) add(boxes, -0.9 + (i - 3) * 0.36, 0.1, front + 0.75, 0.33, 0.06, 1.4, shade(TIMBER, 0.7 + rng() * 0.3));
  add(boxes, -0.9, 0.03, front + 1.6, 1.6, 0.06, 0.3, shade(TIMBER, 0.6));
  for (const xs of [-1, 1]) add(boxes, -0.9 + xs * 1.2, 1.15, front + 1.35, 0.12, 2.1, 0.12, shade(TIMBER, 0.75));
  add(boxes, -0.9, 2.26, front + 0.72, 2.9, 0.08, 1.6, ROOF, 0.16);
  // a field-stone chimney up the left end wall
  const stone = [1.05, 1.1, 1.2]; // cools the brown texture toward grey field stone
  for (let y = 0; y < wallH + ridge + 0.5; y += 0.5) add(boxes, -W / 2 - 0.42, y + 0.25, -0.5, 0.78 - (y > wallH ? 0.14 : 0), 0.52, 0.82 - (y > wallH ? 0.14 : 0), shade(stone, 0.8 + rng() * 0.4));
  // firewood stacked against the right end wall
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) add(logs, W / 2 + 0.55, 0.11 + row * 0.2, -1.2 + (i + row * 0.5) * 0.23, 0.46, 0.21, 0.21, shade([1.25, 1.05, 0.8], 0.75 + rng() * 0.4));

  const world = new THREE.Matrix4().compose(_p.set(c.cx, c.level, c.cz), _q.setFromAxisAngle(UP, c.yaw), _s.set(1, 1, 1));
  const group = new THREE.Group();
  const instance = (geometry, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, sx, sy, sz, rgb, rx, ry], i) => {
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ')), _s.set(sx, sy, sz));
      mesh.setMatrixAt(i, _w.multiplyMatrices(world, _m));
      mesh.setColorAt(i, _c.setRGB(rgb[0], rgb[1], rgb[2]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  instance(BOX, boxes);
  instance(LOG, logs);
  // lamplight in the window: brighter than white, so it blooms where bloom is on
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.46), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.55) }));
  glass.position.set(1.55, 1.22, front - 0.03).applyMatrix4(world);
  glass.rotation.y = c.yaw;
  group.add(glass);
  return group;
}

/**
 * A Redwood Shores segment's buildings (land.js redwoodBuildings owns where they stand):
 * glass towers, houses, the library, offices, a hotel, radio masts, a dog-park fence and
 * lagoon docks, all from the same instanced box and column in three materials — plain,
 * glass, and lit windows (brighter than white, so they bloom where bloom is on). Each
 * building is laid out in its own frame (+z the front, facing the trail) on its pad:
 * groundHeight at its centre, which land.js levels for it (a dock rides its `base`).
 */
function buildCity(p, buildings, mats) {
  const lists = { plainB: [], glassB: [], litB: [], plainC: [], glassC: [] };
  const shade = (rgb, k) => rgb.map((v) => v * k);
  for (const b of buildings) {
    const base = b.base !== undefined ? b.base : groundHeight(b.x, b.z) - (b.kind === 'tower' ? 0.5 : 0.3);
    const world = new THREE.Matrix4().compose(_p.set(b.x, base, b.z), _q.setFromAxisAngle(UP, b.yaw), _s.set(1, 1, 1));
    const add = (list, x, y, z, sx, sy, sz, rgb, rx = 0, ry = 0) => {
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ')), _s.set(sx, sy, sz));
      list.push({ m: new THREE.Matrix4().multiplyMatrices(world, _m), rgb });
    };
    if (b.kind === 'tower') {
      add(lists.glassC, 0, b.h / 2, 0, b.r * 2, b.h, b.r * 2, b.tint);
      add(lists.plainC, 0, b.h + 0.15, 0, b.r * 2.08, 0.3, b.r * 2.08, [0.3, 0.35, 0.36]); // the cap
      add(lists.plainC, 0, 0.7, 0, b.r * 2.06, 1.4, b.r * 2.06, shade(b.tint, 0.55)); // the podium band
    } else if (b.kind === 'house') {
      add(lists.plainB, 0, 1.55, 0, b.w, 3.1, b.d, b.tint);
      // a pitched roof: a box turned 45 degrees about its long axis, its lower point sunk in the walls
      add(lists.plainB, 0, 3.1 + (b.d + 0.9) * 0.19, 0, b.w + 0.7, (b.d + 0.9) * 0.62, b.d + 0.9, shade(b.tint, 0.52), Math.PI / 4);
      add(lists.plainB, 0, 1.0, b.d / 2 + 0.05, 0.9, 2.0, 0.1, shade(b.tint, 0.6)); // the door
      if (b.shore === 'far') add(lists.litB, 1.6, 1.7, b.d / 2 + 0.05, 1.1, 0.8, 0.08, [2.2, 1.4, 0.55]); // a lit window over the lagoon
    } else if (b.kind === 'library') {
      add(lists.plainB, 0, b.h / 2, 0, b.w, b.h, b.d, b.tint);
      add(lists.glassB, 0, b.h * 0.52, b.d / 2 + 0.06, b.w * 0.92, b.h * 0.7, 0.12, [0.5, 0.68, 0.7]); // the glass front, looking at the slough
      add(lists.plainB, 0, b.h + 0.15, 0, b.w + 1.2, 0.3, b.d + 1.2, shade(b.tint, 0.6));
    } else if (b.kind === 'office') {
      add(lists.glassB, 0, b.h / 2, 0, b.w, b.h, b.d, b.tint);
      add(lists.plainB, 0, 0.5, 0, b.w + 0.2, 1.0, b.d + 0.2, shade(b.tint, 0.7));
      add(lists.plainB, 0, b.h + 0.17, 0, b.w + 0.8, 0.35, b.d + 0.8, shade(b.tint, 0.55));
    } else if (b.kind === 'hotel') {
      add(lists.plainB, 0, b.h / 2, 0, b.w, b.h, b.d, b.tint);
      for (let y = 2.8; y < b.h - 1.2; y += 3) for (const f of [1, -1]) add(lists.litB, 0, y, f * (b.d / 2 + 0.06), b.w * 0.9, 0.55, 0.1, [2.0, 1.3, 0.55]); // lit windows, both faces
      add(lists.plainB, 0, b.h + 0.2, 0, b.w + 1, 0.4, b.d + 1, shade(b.tint, 0.65));
    } else if (b.kind === 'mast') {
      add(lists.plainC, 0, b.h / 2, 0, 0.8, b.h, 0.8, b.tint);
      for (const [fy, len] of [[0.55, 6], [0.75, 4.5], [0.92, 3]]) {
        add(lists.plainB, 0, b.h * fy, 0, len, 0.18, 0.18, shade(b.tint, 0.85));
        add(lists.plainB, 0, b.h * fy, 0, len * 0.7, 0.18, 0.18, shade(b.tint, 0.85), 0, Math.PI / 2);
      }
    } else if (b.kind === 'fence') {
      // Shore Dogs Park: posts and two rails round a flat rectangle
      const post = (x, z) => add(lists.plainB, x, 0.55, z, 0.12, 1.1, 0.12, b.tint);
      for (let x = -b.w / 2; x <= b.w / 2; x += 3.2) { post(x, -b.d / 2); post(x, b.d / 2); }
      for (let z = -b.d / 2 + 3.2; z < b.d / 2; z += 3.2) { post(-b.w / 2, z); post(b.w / 2, z); }
      for (const y of [0.35, 0.85]) {
        add(lists.plainB, 0, y, -b.d / 2, b.w, 0.07, 0.05, shade(b.tint, 1.1));
        add(lists.plainB, 0, y, b.d / 2, b.w, 0.07, 0.05, shade(b.tint, 1.1));
        add(lists.plainB, -b.w / 2, y, 0, 0.05, 0.07, b.d, shade(b.tint, 1.1));
        add(lists.plainB, b.w / 2, y, 0, 0.05, 0.07, b.d, shade(b.tint, 1.1));
      }
    } else if (b.kind === 'dock') {
      add(lists.plainB, 0, 0, 0, b.w, 0.18, b.d, b.tint);
      for (const xs of [-1, 1]) for (const zs of [-1, 1]) add(lists.plainB, xs * (b.w / 2 - 0.2), -0.55, zs * (b.d / 2 - 0.4), 0.14, 1.1, 0.14, shade(b.tint, 0.7));
    }
  }
  const group = new THREE.Group();
  const instance = (geometry, material, list) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(({ m, rgb }, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, _c.setRGB(rgb[0], rgb[1], rgb[2]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  instance(BOX, mats.plain, lists.plainB);
  instance(BOX, mats.glass, lists.glassB);
  instance(BOX, mats.lit, lists.litB);
  instance(CYL, mats.plain, lists.plainC);
  instance(CYL, mats.glass, lists.glassC);
  return group;
}

/** The mountains whose lookouts lie in [s0, s1). */
export function trailMountains(s0, s1, out = []) {
  for (const p of trailPlaces(s0, s1)) if (p.type === 'mountain') out.push(p);
  return out;
}

const LOOK_CLEAR = 2.6; // nothing nearer the centre line than this: the tread is 0.8 m, the rider leans over it
const LOOK_BEND = 8.8; // radius of the hairpin at the lookout (land.js: MTN_A * MTN_W^2, inverted)
const _nt = { s: 0, d: 0 };

/**
 * The lookout at the end of a mountain's crest: a bench facing out over the drop, a low log
 * rail along the edge so the eye reads "edge, view beyond", and a signpost beside a cairn
 * that stands taller than a rider, so the spot reads from the approach.
 */
function buildLookout(p, material) {
  const boxes = [];
  const logs = [];
  const rng = makeRng(Math.round(p.s0) + 13);
  const shade = (rgb, k) => rgb.map((v) => v * k);
  const out = p.side; // world x direction of the view
  // a local frame on the lookout: u outward over the drop, v along the edge (world z); y is
  // taken from the ground at each piece's own foot, so nothing floats or sinks where it slopes
  const X = (u) => p.lx + out * u;
  const ground = (u, v) => groundHeight(X(u), p.lz + v);
  const clear = (u, v) => Math.abs(nearestTrail(X(u), p.lz + v, _nt).d) >= LOOK_CLEAR;
  // yaw that turns local +x (the long axis of a LOG) to run along world direction (du, dv)
  const yawAlong = (du, dv) => Math.atan2(-dv, du * out);
  /** A piece centred at (u, v), `y` above the ground there. rz tilts a log's axis up before the yaw. */
  const add = (list, u, v, y, sx, sy, sz, rgb, yaw = 0, rz = 0, base = ground(u, v)) => {
    if (clear(u, v)) list.push([X(u), base + y, p.lz + v, sx, sy, sz, rgb, yaw, rz]);
  };
  const UPRIGHT = Math.PI / 2; // a LOG on end

  // Bench, its back to the trail, looking out. The seat is level; each leg reaches its own ground.
  const bu = 4.2;
  const bv = -0.6;
  const seatY = Math.max(ground(bu, bv - 0.6), ground(bu, bv + 0.6)) + 0.46;
  for (const e of [-0.6, 0.6]) {
    const g = ground(bu, bv + e);
    add(logs, bu, bv + e, (seatY - 0.04 - g + 0.1) / 2 - 0.1, seatY - 0.04 - g + 0.1, 0.32, 0.32, shade(TIMBER, 0.8 + rng() * 0.2), 0, UPRIGHT);
  }
  // seat: a split log, flat face up (a plank on a half-sunk log reads the same at a few metres)
  add(boxes, bu, bv, 0, 0.4, 0.08, 1.7, shade(TIMBER, 0.95), 0, 0, seatY);
  add(logs, bu - 0.02, bv, -0.11, 1.62, 0.2, 0.34, shade(TIMBER, 0.75), yawAlong(0, 1), 0, seatY);
  // back rest: two uprights behind the seat carry a log at shoulder height
  for (const e of [-0.62, 0.62]) {
    const g = ground(bu - 0.24, bv + e);
    const h = seatY + 0.5 - g + 0.1;
    add(boxes, bu - 0.24, bv + e, h / 2 - 0.1, 0.1, h, 0.1, shade(TIMBER, 0.7));
  }
  add(logs, bu - 0.24, bv, 0.36, 1.65, 0.17, 0.17, shade(TIMBER, 0.9), yawAlong(0, 1), 0, seatY);

  // Edge rail: posts and two rails on a shallow arc about the hairpin's centre, so it runs
  // the same distance outside the bend all along it.
  const R = LOOK_BEND + 6.6;
  const ARC = 0.68; // radians either side of straight out
  const POSTS = 9;
  const at = (a) => [R * Math.cos(a) - LOOK_BEND, R * Math.sin(a)]; // (u, v) on the arc
  const pts = [];
  for (let i = 0; i < POSTS; i++) {
    const a = -ARC + (2 * ARC * i) / (POSTS - 1) + (rng() - 0.5) * 0.03;
    const [u, v] = at(a);
    const h = 1.0 + (rng() - 0.5) * 0.12;
    pts.push([u, v, ground(u, v), clear(u, v)]);
    add(logs, u, v, (h + 0.35) / 2 - 0.35, h + 0.35, 0.15, 0.15, shade(TIMBER, 0.7 + rng() * 0.2), 0, UPRIGHT);
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    const [u0, v0, g0_, c0] = pts[i];
    const [u1, v1, g1, c1] = pts[i + 1];
    if (!c0 || !c1) continue;
    const du = u1 - u0;
    const dv = v1 - v0;
    const len = Math.hypot(du, dv);
    const tilt = Math.atan2(g1 - g0_, len);
    for (const [y, dia] of [[0.48, 0.1], [0.88, 0.12]]) {
      add(logs, (u0 + u1) / 2, (v0 + v1) / 2, y, len / Math.cos(tilt) + 0.18, dia, dia, shade(TIMBER, 0.8 + rng() * 0.25), yawAlong(du, dv), tilt, (g0_ + g1) / 2);
    }
  }

  // Signpost: a square post with two boards, faced back toward the trail so arriving riders read it
  const su = 3.0;
  const sv = 3.2;
  const POST_H = 2.35;
  add(boxes, su, sv, (POST_H + 0.4) / 2 - 0.4, 0.16, POST_H + 0.4, 0.16, shade(TIMBER, 0.75));
  add(boxes, su, sv, POST_H + 0.05, 0.24, 0.1, 0.24, shade(TIMBER, 0.6)); // cap
  add(boxes, su - 0.1, sv, POST_H - 0.3, 0.05, 0.3, 1.0, shade(TIMBER, 1.05), 0.08);
  add(boxes, su - 0.1, sv - 0.1, POST_H - 0.68, 0.05, 0.26, 0.8, shade(TIMBER, 0.95), -0.1);
  // Cairn: field stones stacked to a point. Cooler than the chimney's tint: a stack of small
  // boxes in brown reads as a pile of wood blocks.
  const stone = [0.8, 1.0, 1.35];
  const cu = 3.6;
  const cv = 4.4;
  const cg = ground(cu, cv);
  let y = -0.08;
  for (let i = 0; i < 7; i++) {
    const w = 0.95 - i * 0.12 + (rng() - 0.5) * 0.06;
    const h = 0.26 - i * 0.012;
    add(boxes, cu + (rng() - 0.5) * 0.1, cv + (rng() - 0.5) * 0.1, y + h / 2, w, h, w * (0.85 + rng() * 0.2), shade(stone, 0.7 + rng() * 0.45), rng() * Math.PI, 0, cg);
    y += h * 0.94;
  }

  const group = new THREE.Group();
  const instance = (geometry, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, sx, sy, sz, rgb, yaw, rz], i) => {
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, rz, 'YXZ')), _s.set(sx, sy, sz)));
      mesh.setColorAt(i, _c.setRGB(rgb[0], rgb[1], rgb[2]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  instance(BOX, boxes);
  instance(LOG, logs);
  return group;
}

export class Structures {
  constructor(scene) {
    this.kind = 'cabin'; // crash cause reported by the physics for walls
    this.group = new THREE.Group();
    this.group.name = 'structures';
    scene.add(this.group);
    // one-pixel stand-ins, replaced by loadTextures()
    const standIn = (r, g, b, srgb) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      const g2 = cv.getContext('2d');
      g2.fillStyle = `rgb(${r}, ${g}, ${b})`;
      g2.fillRect(0, 0, 1, 1);
      const t = new THREE.Texture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    this.map = standIn(96, 75, 57, true); // the average colour of the planks, so the swap changes detail, not tone
    this.normalMap = standIn(128, 128, 255, false);
    this.material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, map: this.map, normalMap: this.normalMap });
    // the Redwood Shores buildings' materials: plain walls, glass, and lit windows
    this.cityMats = {
      plain: new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }),
      glass: new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.55 }),
      lit: new THREE.MeshBasicMaterial({}),
    };
    this.built = new Map(); // "b<slot>" / "c<slot>" / "m<slot>" / "r<slot>" -> { object, cabin?, buildings? }
  }

  /** Fetch the timber textures and swap them in. Safe to call any time; the ride never waits for it. */
  async loadTextures(base, loader) {
    const [col, nrm] = await Promise.all([loader.loadAsync(base + 'wood_col.webp'), loader.loadAsync(base + 'wood_nrm.webp')]);
    for (const [target, loaded] of [[this.map, col], [this.normalMap, nrm]]) {
      target.image = loaded.image;
      target.anisotropy = 4;
      target.needsUpdate = true;
    }
  }

  update(camera) {
    const z = camera.position.z;
    const sync = (key, near, build) => {
      const have = this.built.get(key);
      if (near && !have) {
        const entry = build();
        this.built.set(key, entry);
        this.group.add(entry.object);
      } else if (!near && have) {
        this.group.remove(have.object);
        have.object.traverse((o) => o.isInstancedMesh && o.dispose());
        this.built.delete(key);
      }
    };
    const z0 = z - RANGE - PLACE_PERIOD;
    const z1 = z + RANGE + PLACE_PERIOD;
    for (const br of trailBridges(z0, z1)) sync('b' + br.place.k, Math.abs(br.place.s0 - z) < RANGE, () => ({ object: buildBridge(br, this.material) }));
    for (const c of trailCabins(z0, z1)) sync('c' + c.k, Math.abs(c.s0 - z) < RANGE, () => ({ object: buildCabin(c, this.material), cabin: c }));
    for (const m of trailMountains(z0, z1)) sync('m' + m.k, Math.abs(m.s0 - z) < RANGE, () => ({ object: buildLookout(m, this.material) }));
    for (const p of trailPlaces(z0, z1)) if (p.type === 'redwood') sync('r' + p.k, Math.abs(p.s0 - z) < RANGE, () => { const bs = trailBuildings(p.s0 - 1, p.s0 + 1); return { object: buildCity(p, bs, this.cityMats), buildings: bs }; });
  }

  /** Cabin and Redwood Shores building walls; same contract as Forest.collide (writes the deepest hit's outward normal and depth). */
  collide(x, z, radius, out) {
    let hit = null;
    for (const entry of this.built.values()) if (entry.buildings) {
      for (const c of entry.buildings) {
        if (c.kind === 'dock' || c.kind === 'fence') continue; // a deck you can step to, a fence you can hop: neither is a wall
        if (Math.abs(x - c.x) > 32 || Math.abs(z - c.z) > 32) continue;
        const sn = Math.sin(c.yaw);
        const cs = Math.cos(c.yaw);
        const lx = (x - c.x) * cs - (z - c.z) * sn;
        const lz = (x - c.x) * sn + (z - c.z) * cs;
        const hx = c.w / 2 + 0.2 + radius;
        const hz = c.d / 2 + 0.2 + radius;
        if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
        const px = hx - Math.abs(lx);
        const pz = hz - Math.abs(lz);
        const depth = Math.min(px, pz);
        if (hit && depth <= out.depth) continue;
        const nxl = px < pz ? Math.sign(lx) || 1 : 0;
        const nzl = px < pz ? 0 : Math.sign(lz) || 1;
        out.nx = nxl * cs + nzl * sn;
        out.nz = -nxl * sn + nzl * cs;
        out.depth = depth;
        hit = out;
      }
    }
    for (const { cabin: c } of this.built.values()) {
      if (!c || Math.abs(x - c.cx) > 8 || Math.abs(z - c.cz) > 8) continue;
      // into the cabin's frame: +z out of the front, +x to its right
      const sn = Math.sin(c.yaw);
      const cs = Math.cos(c.yaw);
      const lx = (x - c.cx) * cs - (z - c.cz) * sn;
      const lz = (x - c.cx) * sn + (z - c.cz) * cs;
      const hx = c.w / 2 + 0.25 + radius;
      const hz = c.d / 2 + 0.25 + radius;
      if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
      // push out through the nearest wall
      const px = hx - Math.abs(lx);
      const pz = hz - Math.abs(lz);
      const depth = Math.min(px, pz);
      if (hit && depth <= out.depth) continue;
      const nxl = px < pz ? Math.sign(lx) || 1 : 0;
      const nzl = px < pz ? 0 : Math.sign(lz) || 1;
      out.nx = nxl * cs + nzl * sn;
      out.nz = -nxl * sn + nzl * cs;
      out.depth = depth;
      hit = out;
    }
    return hit;
  }
}
