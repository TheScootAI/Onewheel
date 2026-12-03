// Things people built at the places along the trail: the bridges that carry the tread over
// streams and rivers, and log cabins in their clearings.
//
// land.js owns where they are (trailBridges, trailCabins) and what the wheel rides on
// (surfaceHeight); this builds what you see when a place comes within range and drops it
// again behind you. Everything is made of two instanced shapes, a unit box and a unit log,
// stretched and tinted: a bridge is one draw, a cabin three. A long bridge (land.js "Long bridges")
// is a trestle with hand rails, drawn in pieces of about 48 m so what is out of view is culled.
//
// The timber's texture is NOT needed to start: the material begins with a one-pixel
// stand-in and loadTextures() swaps the real planks in while the player is riding, with no
// shader recompile (the material has a map from the start).

import { PAPER_STYLE } from '../timeofday.js';
import { hex } from './paper.js';
import { paperMat } from './lowpoly.js';
import * as THREE from 'three';
import { cabinCollide, cabinParts, groundHeight, lookoutPlan, trailBridges, trailCabins, trailDX, trailHeight, trailHeading, trailPlaces, trailX, bridgeRails, BRIDGE_HALF_WIDTH, PLACE_PERIOD, RAIL_D, RAIL_POST, RAIL_TOP, CABIN_LOG } from './land.js';
import { makeRng } from '../util.js';
import { unitBox, unitLog } from '../storybook/paint.js';
import { storybookCabin, timberMaterial } from '../storybook/build.js';
import { KIT } from '../styles.js';
import { unitBox as toonBox, unitLog as toonLog } from '../toon/kit.js';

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
  // posts down into the bed, at both ends and every few metres between (a long bridge's carry its hand
  // rails, and stand where they do: land.js bridgeRails / RAIL_D, the lines physics.js runs into)
  const long = br.long;
  const rails = bridgeRails(br);
  const pa = rails ? rails.a : a;
  const pb = rails ? rails.b : b;
  const bays = Math.max(1, Math.round((pb - pa) / (long ? 4 : 3.5)));
  for (let i = 0; i <= bays; i++) {
    const s = pa + ((pb - pa) * i) / bays;
    for (const side of [-1, 1]) {
      const dx = trailDX(s);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const d = side * RAIL_D;
      const bed = groundHeight(trailX(s) + inv * d, s - dx * inv * d);
      const top = trailHeight(s) + (long ? RAIL_TOP + 0.03 : 0.42);
      const len = top - bed + 0.5;
      box(s, d, top - trailHeight(s) - len / 2, RAIL_POST * 2, len, RAIL_POST * 2, 0.6);
    }
    // a long bridge is a trestle: a cap beam across under the deck on each pair of posts, and a brace
    if (long) {
      box(s, 0, -0.36, BRIDGE_HALF_WIDTH * 2 + 0.5, 0.2, 0.22, 0.5);
      box(s, 0, -0.95, BRIDGE_HALF_WIDTH * 2 + 0.3, 0.12, 0.12, 0.5);
    }
  }
  if (rails) {
    // hand rails: a top rail and a mid rail along each side, post to post, and a short post between
    for (let i = 0; i < bays; i++) {
      const s0 = pa + ((pb - pa) * i) / bays;
      const s1 = pa + ((pb - pa) * (i + 1)) / bays;
      const sm = (s0 + s1) / 2;
      const len = Math.hypot(trailX(s1) - trailX(s0), s1 - s0) + 0.12;
      for (const side of [-1, 1]) {
        const d = side * RAIL_D;
        box(sm, d, RAIL_TOP - 0.045, 0.1, 0.09, len, 0.85);
        box(sm, d, 0.55, 0.07, 0.07, len, 0.75);
        box(sm, d, 0.5, 0.09, 1.05, 0.09, 0.65);
      }
    }
  }
  // a long bridge is drawn in pieces of about PIECE metres, so the ones out of view are culled
  const PIECE = 48;
  const pieces = long ? Math.max(1, Math.round((b - a) / PIECE)) : 1;
  const lists = Array.from({ length: pieces }, () => []);
  for (const part of parts) {
    // (which piece: by how far along the bridge it stands, from its world z, which is its trail parameter to within a metre)
    lists[Math.min(pieces - 1, Math.max(0, Math.floor(((part[2] - a) / (b - a)) * pieces)))].push(part);
  }
  const group = new THREE.Group();
  for (const list of lists) {
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(BOX, material, list.length);
    list.forEach(([x, y, z, yaw, sx, sy, sz, shade], i) => {
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz)));
      mesh.setColorAt(i, _c.setRGB(0.95 * shade, 0.84 * shade, 0.72 * shade)); // weathered timber
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

// (the storybook style, styles.js KIT: the same unit shapes drawn by hand, src/storybook/paint.js)
// (the Pixar style, KIT 'pixar': chunky rounded planks and logs with domed ends, the same extents; src/toon/kit.js)
const BOX = KIT === 'storybook' ? unitBox() : KIT === 'pixar' ? toonBox() : new THREE.BoxGeometry(1, 1, 1);
const LOG = KIT === 'storybook' ? unitLog() : KIT === 'pixar' ? toonLog() : new THREE.CylinderGeometry(0.5, 0.5, 1, PAPER_STYLE ? 6 : 9).rotateZ(Math.PI / 2); // a unit log lying along x (the low-poly: six sides)
// a cabin's lit window: one geometry and material for every cabin (Structures.update disposes only the
// instanced meshes when a cabin goes, so a pair made per cabin was never freed)
const GLASS_GEO = new THREE.PlaneGeometry(1.02, 0.46);
const GLASS_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.55) });
// Tints multiply the timber texture (a mid brown), so they are pale: near white shows the wood as it is.
const TIMBER = KIT === 'pixar' ? [1.25, 0.95, 0.62] : [1.0, 0.86, 0.7]; // (the Pixar style: honey timber, a red roof, a teal door)
const ROOF = KIT === 'pixar' ? [1.7, 0.42, 0.34] : PAPER_STYLE ? [2.3, 0.62, 0.42] : [0.42, 0.4, 0.4]; // (the low-poly style: a red paper roof)
const DOOR = KIT === 'pixar' ? [0.3, 1.25, 1.35] : [0.5, 0.32, 0.2];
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
  const DIA = CABIN_LOG;
  const solid = cabinParts(c); // walls, chimney, wood pile, porch posts: what a board runs into (land.js), placed from the same numbers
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
  add(boxes, -0.9, 1.0, front - 0.02, 0.92, 1.96, 0.08, DOOR);
  add(boxes, -0.9, 2.02, front, 1.12, 0.1, 0.12, shade(TIMBER, 0.7));
  for (const xs of [-1, 1]) add(boxes, -0.9 + xs * 0.51, 1.0, front, 0.1, 2.0, 0.12, shade(TIMBER, 0.7));
  add(boxes, 1.55, 1.5, front, 1.2, 0.1, 0.14, shade(TIMBER, 0.7));
  add(boxes, 1.55, 0.95, front, 1.2, 0.1, 0.14, shade(TIMBER, 0.7));
  for (const xs of [-1, 0, 1]) add(boxes, 1.55 + xs * 0.55, 1.22, front, 0.08, 0.6, 0.12, shade(TIMBER, 0.7));
  // porch: a plank deck, two posts and a step
  for (let i = 0; i < 7; i++) add(boxes, -0.9 + (i - 3) * 0.36, 0.1, front + 0.75, 0.33, 0.06, 1.4, shade(TIMBER, 0.7 + rng() * 0.3));
  add(boxes, -0.9, 0.03, front + 1.6, 1.6, 0.06, 0.3, shade(TIMBER, 0.6));
  for (const post of solid.slice(3)) add(boxes, post.lx, 1.15, post.lz, 0.12, 2.1, 0.12, shade(TIMBER, 0.75)); // (land.js cabinParts: where a board meets them)
  add(boxes, -0.9, 2.26, front + 0.72, 2.9, 0.08, 1.6, ROOF, 0.16);
  // a field-stone chimney up the left end wall
  const stone = [1.05, 1.1, 1.2]; // cools the brown texture toward grey field stone
  for (let y = 0; y < wallH + ridge + 0.5; y += 0.5) add(boxes, solid[1].lx, y + 0.25, solid[1].lz, 0.78 - (y > wallH ? 0.14 : 0), 0.52, 0.82 - (y > wallH ? 0.14 : 0), shade(stone, 0.8 + rng() * 0.4));
  // firewood stacked against the right end wall
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) add(logs, solid[2].lx, 0.11 + row * 0.2, -1.2 + (i + row * 0.5) * 0.23, 0.46, 0.21, 0.21, shade([1.25, 1.05, 0.8], 0.75 + rng() * 0.4));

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
  const glass = new THREE.Mesh(GLASS_GEO, GLASS_MAT);
  glass.position.set(1.55, 1.22, front - 0.03).applyMatrix4(world);
  glass.rotation.y = c.yaw;
  group.add(glass);
  return group;
}

/** The mountains whose lookouts lie in [s0, s1). */
export function trailMountains(s0, s1, out = []) {
  for (const p of trailPlaces(s0, s1)) if (p.type === 'mountain') out.push(p);
  return out;
}

/**
 * The lookout at the end of a mountain's crest: a bench facing out over the drop, a low log
 * rail along the edge so the eye reads "edge, view beyond", and a signpost beside a cairn
 * that stands taller than a rider, so the spot reads from the approach. Where every piece is
 * comes from land.js lookoutPlan, which also lists what a board runs into (LOOKOUTS): this
 * only gives the pieces the style's colours.
 */
function buildLookout(p, material) {
  const { boxes, logs } = lookoutPlan(p);
  const stone = [0.8, 1.0, 1.35]; // cooler than the chimney's tint: a stack of small boxes in brown reads as a pile of wood blocks
  const group = new THREE.Group();
  const instance = (geometry, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, sx, sy, sz, tone, k, yaw, rz], i) => {
      const rgb = tone === 'stone' ? stone : TIMBER;
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, rz, 'YXZ')), _s.set(sx, sy, sz)));
      mesh.setColorAt(i, _c.setRGB(rgb[0] * k, rgb[1] * k, rgb[2] * k));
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
    this.map = KIT === 'pixar' ? standIn(150, 104, 66, true) : standIn(96, 75, 57, true); // the average colour of the planks, so the swap changes detail, not tone
    this.normalMap = standIn(128, 128, 255, false);
    this.material = KIT === 'storybook' ? timberMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, map: this.map, normalMap: this.normalMap }); // (the storybook's timber is painted: no planks to download)
    // (the low-poly style: flat paper timber, no photo; every instance's own tone is its colour. Shared with the landmarks, skills and docks.)
    if (PAPER_STYLE) paperMat(this.material, hex(PAPER_STYLE.paper.timber[1]));
    this.built = new Map(); // "b<slot>" / "c<slot>" -> { object, cabin? }
  }

  /** Fetch the timber textures and swap them in. Safe to call any time; the ride never waits for it. */
  async loadTextures(base, loader) {
    if (KIT === 'storybook') return;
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
        for (const g of have.object.userData.own || []) g.dispose(); // (a storybook cottage's own geometry)
        this.built.delete(key);
      }
    };
    const z0 = z - RANGE - PLACE_PERIOD;
    const z1 = z + RANGE + PLACE_PERIOD;
    // (a bridge is near by its nearer end: a long one is 200 m and more)
    for (const br of trailBridges(z0, z1)) sync('b' + br.place.k, Math.max(br.sA - z, z - br.sB, 0) < RANGE, () => ({ object: buildBridge(br, this.material) }));
    for (const c of trailCabins(z0, z1)) sync('c' + c.k, Math.abs(c.s0 - z) < RANGE, () => ({ object: KIT === 'storybook' ? storybookCabin(c) : buildCabin(c, this.material), cabin: c }));
    for (const m of trailMountains(z0, z1)) sync('m' + m.k, Math.abs(m.s0 - z) < RANGE, () => ({ object: buildLookout(m, this.material) }));
  }

  /** Cabin walls, chimney, porch posts and wood pile (land.js cabinCollide); same contract as Forest.collide (writes the deepest hit's outward normal and depth). */
  collide(x, z, radius, out) {
    let hit = null;
    for (const { cabin: c } of this.built.values()) if (c) hit = cabinCollide(c, x, z, radius, out, hit);
    return hit;
  }

  /** collide for a body part at world height y (physics.js "Body"): only what stands above y (the walls and the chimney are taller than anyone). */
  collideAbove(x, z, radius, y, out) {
    let hit = null;
    for (const { cabin: c } of this.built.values()) if (c) hit = cabinCollide(c, x, z, radius, out, hit, y);
    return hit;
  }
}
