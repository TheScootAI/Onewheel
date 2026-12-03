// Drawing the ambulance (src/ambulance.js decides where it is and what it is doing; docs/features/
// ambulance.md). Built on the first call that has one to show, so it costs nothing on a ride that
// never needs it, and thrown away again on "Ride again" or Menu (clear()). Nothing is downloaded.
//
// A van of plain boxes and cylinders in the style of the ranger's truck (folk.js): a white body
// with an orange-red stripe and red crosses (geometry, no writing), one merged vertex-coloured
// Lambert mesh; the light bar's red and blue halves and the small corner flashers are two unlit
// meshes that take turns; the headlights a third; and a soft red / blue wash on the ground round it
// (an additive patch of ground-following grid, not a real light, so nothing recompiles). It dithers
// in (alphaHash) as it sets off, from the fog. 5 draws and the body's shadow. The medics are
// hiker meshes through world/traffic.js (its `extra` list).

import * as THREE from 'three';
import { unitBox } from '../toon/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceHeight } from './land.js';
import { painted } from '../storybook/paint.js';
import { KIT } from '../styles.js';

const WHITE = 0xf2f2ee;
const STRIPE = 0xe0461e;
const CROSS = 0xd02020;
const GLASS = 0x22303a;
const DARK = 0x1a1b1d;
const GREY = 0x8a8e92;
const FLASH_HZ = 2.2; // the two halves swap this often a second
const GLOW_W = 4; // m either side of the middle the ground wash reaches ...
const GLOW_L = 5.5; // ... and fore and aft
const GLOW_N = 10; // its grid, a side

/** A box centred at c with half sizes h, vertex-coloured. */
function box(c, h, color) {
  // (the Pixar style: a toy van, every box rounded off; src/toon/kit.js)
  const g = KIT === 'pixar' ? unitBox(0.2).scale(h[0] * 2, h[1] * 2, h[2] * 2) : new THREE.BoxGeometry(h[0] * 2, h[1] * 2, h[2] * 2);
  g.translate(c[0], c[1], c[2]);
  return paint(g, color);
}
/** A wheel: a cylinder across the X axis. */
function wheel(x, z, r, w) {
  const g = new THREE.CylinderGeometry(r, r, w, 12);
  g.rotateZ(Math.PI / 2);
  g.translate(x, r, z);
  return paint(g, DARK);
}
function paint(g, color) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** A red cross on a face: centre c, `ax` the axis the face looks along (0 x, 1 y, 2 z), size m. */
function cross(c, ax, size) {
  const t = 0.012;
  const arm = size / 2;
  const bar = size * 0.15;
  const h1 = [0, 0, 0];
  const h2 = [0, 0, 0];
  h1[ax] = h2[ax] = t;
  // the two other axes: one runs "up" the face, the other across it
  const [u, v] = ax === 1 ? [0, 2] : [ax === 0 ? 2 : 0, 1];
  h1[u] = arm;
  h1[v] = bar;
  h2[u] = bar;
  h2[v] = arm;
  return [box(c, h1, CROSS), box(c, h2, CROSS)];
}

/** The van, model space as folk.js: faces +Z, +Y up, origin on the ground under its middle. */
function bodyGeometry() {
  const parts = [];
  const add = (...g) => parts.push(...g.flat());
  // the box at the back, the cab, the bonnet
  add(box([0, 1.62, -0.55], [1.06, 1.02, 1.8], WHITE));
  add(box([0, 1.32, 1.72], [0.98, 0.74, 0.47], WHITE));
  add(box([0, 0.98, 2.42], [0.96, 0.4, 0.24], WHITE));
  add(box([0, 0.6, 0.15], [1.0, 0.08, 2.4], DARK)); // the sill under it all
  // glass: windscreen, the cab's side windows, two little windows in the back doors
  add(box([0, 1.66, 2.2], [0.86, 0.3, 0.02], GLASS));
  add(box([0, 1.66, 1.76], [0.99, 0.27, 0.36], GLASS));
  add(box([0.42, 2.05, -2.355], [0.3, 0.26, 0.012], GLASS), box([-0.42, 2.05, -2.355], [0.3, 0.26, 0.012], GLASS));
  add(box([0, 1.55, -2.36], [0.012, 0.92, 0.012], DARK)); // the line between the back doors
  // the stripe all the way round
  add(box([0, 1.12, -0.55], [1.07, 0.1, 1.81], STRIPE));
  add(box([0, 1.12, 1.72], [0.99, 0.1, 0.48], STRIPE));
  add(box([0, 1.12, 2.42], [0.97, 0.1, 0.25], STRIPE));
  // red crosses on both sides, the back and the roof
  for (const sx of [1, -1]) add(cross([sx * 1.065, 1.86, -0.7], 0, 0.62));
  add(cross([-0.0, 1.86, -2.362], 2, 0.42));
  add(cross([0, 2.645, -0.6], 1, 0.9));
  // bumpers, mirrors
  add(box([0, 0.62, 2.68], [0.98, 0.1, 0.06], GREY), box([0, 0.62, -2.4], [1.0, 0.1, 0.06], GREY));
  for (const sx of [1, -1]) add(box([sx * 1.12, 1.6, 2.05], [0.06, 0.13, 0.05], DARK));
  // the light bar's base on the cab roof
  add(box([0, 2.1, 1.75], [0.78, 0.04, 0.16], DARK));
  for (const sx of [1, -1]) for (const z of [1.65, -1.6]) add(wheel(sx * 0.86, z, 0.4, 0.26));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  for (const p of parts) p.dispose();
  return g;
}

/** Lights: 'a' the light bar's left (red) half and the flashers; 'b' its right (blue) half; 'head' the headlights. */
function lightGeometry(which) {
  const parts = [];
  if (which === 'a') {
    parts.push(box([0.4, 2.22, 1.75], [0.36, 0.08, 0.13], 0xffffff));
    parts.push(box([0.98, 2.56, 1.24], [0.07, 0.07, 0.03], 0xffffff), box([-0.98, 2.56, -2.38], [0.07, 0.07, 0.03], 0xffffff));
  } else if (which === 'b') {
    parts.push(box([-0.4, 2.22, 1.75], [0.36, 0.08, 0.13], 0xffffff));
    parts.push(box([-0.98, 2.56, 1.24], [0.07, 0.07, 0.03], 0xffffff), box([0.98, 2.56, -2.38], [0.07, 0.07, 0.03], 0xffffff));
  } else {
    for (const sx of [1, -1]) parts.push(box([sx * 0.7, 1.02, 2.665], [0.14, 0.07, 0.02], 0xffffff));
    for (const sx of [1, -1]) parts.push(box([sx * 0.82, 1.15, -2.42], [0.09, 0.12, 0.02], 0xffffff)); // tail lights (tinted red below)
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  for (const p of parts) p.dispose();
  return g;
}

const RED = new THREE.Color(1, 0.015, 0.01).multiplyScalar(2.4);
const BLUE = new THREE.Color(0.06, 0.2, 1).multiplyScalar(2.4);
const OFF_RED = new THREE.Color(0x3a0806);
const OFF_BLUE = new THREE.Color(0x060a30);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

export class Rescue {
  /** @param traffic world/traffic.js: draws the medics as hikers */
  constructor(scene, traffic) {
    this.scene = scene;
    this.traffic = traffic;
    this.group = null;
    this.time = 0;
    this.stats = { built: false, calls: 0 };
  }

  _build() {
    const g = (this.group = new THREE.Group());
    g.name = 'ambulance';
    g.matrixAutoUpdate = false;
    this.bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true, alphaHash: true });
    if (KIT === 'storybook') painted(this.bodyMat, { edge: 0.4, dab: 0.1, dabScale: 2 }); // (the storybook style: painted, src/storybook/paint.js)
    this.body = new THREE.Mesh(bodyGeometry(), this.bodyMat);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    const unlit = () => new THREE.MeshBasicMaterial({ vertexColors: true, alphaHash: true, fog: true });
    this.matA = unlit();
    this.matB = unlit();
    this.matHead = unlit();
    this.lightA = new THREE.Mesh(lightGeometry('a'), this.matA);
    this.lightB = new THREE.Mesh(lightGeometry('b'), this.matB);
    this.head = new THREE.Mesh(lightGeometry('head'), this.matHead);
    // the headlights warm white, the tail lights red: by vertex colour
    const col = this.head.geometry.attributes.color;
    for (let i = 0; i < col.count; i++) if (this.head.geometry.attributes.position.getZ(i) < 0) col.setXYZ(i, 1, 0.08, 0.05);
    this.matHead.color.setScalar(1.6);
    for (const m of [this.body, this.lightA, this.lightB, this.head]) {
      m.matrixAutoUpdate = false;
      g.add(m);
    }
    // the wash on the ground: a grid in world space, heights from the ground, a soft edge
    const n = GLOW_N + 1;
    const geo = new THREE.BufferGeometry();
    this.glowPos = new Float32Array(n * n * 3);
    const shade = new Float32Array(n * n * 3);
    const idx = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const u = (i / GLOW_N) * 2 - 1;
        const v = (j / GLOW_N) * 2 - 1;
        const k = Math.max(0, 1 - Math.hypot(u, v)) ** 1.6;
        shade.set([k, k, k], (j * n + i) * 3);
        if (i < GLOW_N && j < GLOW_N) {
          const a = j * n + i;
          idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        }
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    geo.setIndex(idx);
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.glow = new THREE.Mesh(geo, this.glowMat);
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 2;
    this.glow.name = 'ambulance-glow';
    this.scene.add(this.glow); // (in world space, beside the group)
    this.glowAt = { x: NaN, z: NaN, yaw: NaN };
    this.scene.add(g);
    this.stats.built = true;
  }

  /** Draw the ambulance as `amb` (src/ambulance.js) has it; dt game seconds for the lights. */
  update(amb, dt) {
    this.time += dt;
    if (!amb.shown) {
      if (this.group) this.group.visible = this.glow.visible = false;
      this.traffic.extra.length = 0;
      return;
    }
    if (!this.group) this._build();
    const g = this.group;
    g.visible = this.glow.visible = true;
    _q.setFromEuler(_e.set(-amb.pitch, amb.yaw, 0, 'YXZ'));
    _m.compose(_p.set(amb.x, amb.y, amb.z), _q, _one);
    g.matrix.copy(_m);
    g.matrixWorldNeedsUpdate = true;
    g.updateMatrixWorld(true);
    const fade = amb.fade;
    for (const m of [this.bodyMat, this.matA, this.matB, this.matHead]) m.opacity = fade;
    this.body.castShadow = fade > 0.6;
    // the bar's halves take turns, each with a double flash
    const ph = (this.time * FLASH_HZ) % 1;
    const flash = (p) => (p < 0.5 && (p < 0.18 || (p > 0.26 && p < 0.44)) ? 1 : 0);
    const on = amb.lights;
    const a = flash(ph) * on;
    const b = flash((ph + 0.5) % 1) * on;
    this.matA.color.copy(OFF_RED).lerp(RED, a);
    this.matB.color.copy(OFF_BLUE).lerp(BLUE, b);
    // the wash: red, then blue, never both; fainter by day
    this.glowMat.color.setRGB(0.55 * a + 0.05 * b, 0.04 * (a + b), 0.08 * a + 0.6 * b).multiplyScalar(0.55 * fade);
    this._glow(amb);
    // the medics: hikers in white and navy with a red bag (traffic.js)
    this.traffic.extra.length = 0;
    for (const m of amb.medics) this.traffic.extra.push(m);
    this.stats.calls = 5;
  }

  /** Lay the wash's grid on the ground round the ambulance (only when it has moved). */
  _glow(amb) {
    const at = this.glowAt;
    if (Math.abs(at.x - amb.x) < 0.05 && Math.abs(at.z - amb.z) < 0.05 && Math.abs(at.yaw - amb.yaw) < 0.01) return;
    at.x = amb.x;
    at.z = amb.z;
    at.yaw = amb.yaw;
    const fx = Math.sin(amb.yaw);
    const fz = Math.cos(amb.yaw);
    const n = GLOW_N + 1;
    const pos = this.glowPos;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const u = ((i / GLOW_N) * 2 - 1) * GLOW_W;
        const v = ((j / GLOW_N) * 2 - 1) * GLOW_L;
        const x = amb.x + fz * u + fx * v;
        const z = amb.z - fx * u + fz * v;
        pos.set([x, surfaceHeight(x, z) + 0.04, z], (j * n + i) * 3);
      }
    }
    this.glow.geometry.attributes.position.needsUpdate = true;
  }

  /** Gone: "Ride again" or Menu. Frees it all; the next ambulance builds it again. */
  clear() {
    this.traffic.extra.length = 0;
    if (!this.group) return;
    this.scene.remove(this.group);
    this.scene.remove(this.glow);
    for (const m of [this.body, this.lightA, this.lightB, this.head, this.glow]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.group = null;
    this.stats.built = false;
  }
}
