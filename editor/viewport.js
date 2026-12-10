// three.js: scene, camera, OrbitControls, drawing the trail, features, and live curve/height/terrain sculpt handles.
// Ground comes from the REAL world (src/world/land.js) modulated by editor/shaper.js inside the section zone.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  SECTION_BUILDS,
  TRAIL_HALF_WIDTH,
  CIRCUIT_SHAPE,
  pumpCircuits,
  sideToSign,
  trailX,
  waterAt,
} from './world.js';
import { createShaper } from './shaper.js';

// Terrain strip dimensions around the shaped centre line (~72 m wide so off-trail hills have room on both sides).
const STRIP_HALF_WIDTH = 36; // m each side of shapedX(z)
const X_STEP = 2; // m across the trail
// Beside a pump track's circuit the strip reaches this far past the lap's furthest point (the circuit's
// pad and the blend back to the land: land.js CIRCUIT_SHAPE pad + blend is 15.5 m), so the loop is never cut off.
const CIRCUIT_MARGIN = 16;
const SNAP_STEP = 0.5; // m grid snap along trail & lateral offsets
const HEIGHT_SNAP = 0.25; // m grid snap for vertical height edits

// Distinct muted palette for read-only real game features.
const REAL_COLORS = {
  berm: 0xd98a3c,
  pump: 0xc270d6,
  circuit: 0xc270d6,
  flow: 0x3ec2b8,
  steep: 0xd94848,
  long: 0xc93b6b,
  hill: 0xb83232,
  ruts: 0x9e7d52,
  drop: 0xe66a3c,
  obstacle: 0x7c868e,
  bridge: 0x62a8e5,
  longbridge: 0x458cd4,
  cabin: 0xa67c52,
  sign: 0xe0c84c,
  bend: 0xc4a23b,
  landmark: 0x8d82d6,
  lake: 0x3a82c4,
  skill: 0x6ac46a,
  beam: 0x58ad58,
  brush: 0x5e7d47,
  boulders: 0x8e867c,
  split: 0x76b09a,
  ford: 0x4fa4c8,
  bermjump: 0xe09f3e,
  burn: 0x5c534c,
  vista: 0x89c4e1,
};

// High-contrast vivid palette for authored section features (distinct from real game features).
export const SECTION_COLORS = {
  berm: 0xff9f1c,
  rock: 0x00e5ff,
  root: 0xc9a227,
  drop: 0xff3b5c,
  kicker: 0xff66d9,
  seesaw: 0x39ff14,
  beam: 0x7cff6b,
  log: 0xd4a373,
  boulder: 0x4cc9f0,
  ruts: 0xf77f00,
  sign: 0xffee32,
  tree: 0x16a34a,
};

const HANDLE_COLORS = {
  curve: 0x22d3ee,
  height: 0xf472b6,
  hill: 0x34d399,
  hollow: 0xa78bfa,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function snap(v, step = SNAP_STEP) {
  return Math.round(v / step) * step;
}

function makeLabelSprite(text, bgColor = 'rgba(20,24,28,0.82)', textColor = '#eef2f6', scale = 1) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSize = 24;
  ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
  const padX = 12;
  const padY = 6;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2);
  const h = fontSize + padY * 2;
  canvas.width = Math.max(2, w);
  canvas.height = Math.max(2, h);

  ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, 6);
  ctx.fill();

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, padX, canvas.height * 0.5 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  const worldH = 1.6 * scale;
  sprite.scale.set((canvas.width / canvas.height) * worldH, worldH, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function disposeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
  }
}

export class Viewport {
  constructor(container) {
    this.container = container;
    this.z0 = 0;
    this.z1 = 600;
    this.zone = null;
    this.doc = null;
    this.shaper = createShaper({ zone: { a: 0, b: 600 } });
    this.real = [];
    this.circuits = []; // editor/world.js pumpCircuits(z0, z1): drawn read-only
    this._realFocus = null; // a circuit picked from the Real trail list: F frames it while nothing is selected
    this.mine = [];
    this.blockers = [];
    this.startZ = null;
    this.mode = 'select'; // 'select' | 'feature' | 'curve' | 'height' | 'terrain'
    this.selected = null; // { kind: 'feature'|'curve'|'height'|'terrain', id }
    this.selectedId = null;
    this.showReal = true;
    this.showBlockers = true;
    this.showRealLabels = true;
    this.isTopDown = false;
    this._savedPersp = null;
    this._disposed = false;
    this._shapeSig = '';

    this._pickCbs = [];
    this._dragCbs = [];
    this._hoverCbs = [];
    this._selectCbs = [];

    // DOM layout inside #view: 3D canvas host + bottom side-elevation profile canvas.
    this.container.innerHTML = '';
    this._canvasWrap = document.createElement('div');
    this._canvasWrap.className = 'vp-3d';
    this._profileWrap = document.createElement('div');
    this._profileWrap.className = 'vp-profile';
    this._profileCanvas = document.createElement('canvas');
    this._profileWrap.appendChild(this._profileCanvas);
    this._hudBadge = document.createElement('div');
    this._hudBadge.className = 'vp-badge';
    this._canvasWrap.appendChild(this._hudBadge);
    this.container.appendChild(this._canvasWrap);
    this.container.appendChild(this._profileWrap);

    // Three.js scene, renderer, camera, controls.
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x182028);

    const w = Math.max(1, this._canvasWrap.clientWidth);
    const h = Math.max(1, this._canvasWrap.clientHeight);
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.5, 4500);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this._canvasWrap.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 2400;

    // Lighting: warm directional sun + cool sky/ground hemisphere.
    const hemi = new THREE.HemisphereLight(0xdbe8f7, 0x3b4838, 0.85);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4dd, 1.15);
    sun.position.set(120, 220, 80);
    this.scene.add(sun);

    // Scene groups.
    this._terrainGroup = new THREE.Group();
    this._waterGroup = new THREE.Group();
    this._blockerGroup = new THREE.Group();
    this._trailGroup = new THREE.Group();
    this._zoneGroup = new THREE.Group();
    this._realGroup = new THREE.Group();
    this._mineGroup = new THREE.Group();
    this._handleGroup = new THREE.Group();
    this._cursorGroup = new THREE.Group();
    this.scene.add(
      this._terrainGroup,
      this._waterGroup,
      this._blockerGroup,
      this._trailGroup,
      this._zoneGroup,
      this._realGroup,
      this._mineGroup,
      this._handleGroup,
      this._cursorGroup,
    );

    // Trail / terrain hover cursor ring.
    const ringGeo = new THREE.RingGeometry(0.65, 0.95, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this._cursorMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    this._cursorMesh.visible = false;
    this._cursorGroup.add(this._cursorMesh);

    this._terrainMesh = null;
    this._pickableMeshes = new Map(); // key `${kind}:${id}` -> { kind, id, group, mesh, ring }
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._dragging = null;
    this._profileDrag = null;
    this._pointerDownPos = null;
    this._profilePts = [];
    this._profileBounds = { minH: 0, maxH: 10 };
    this._profileLayout = null;

    this._updateBadge();

    // Bind input & resize events.
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onProfileDown = this._handleProfileDown.bind(this);
    this._onProfileDblClick = this._handleProfileDblClick.bind(this);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this._profileCanvas.addEventListener('pointerdown', this._onProfileDown);
    this._profileCanvas.addEventListener('dblclick', this._onProfileDblClick);

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(this.container);
    this._resize();

    this._raf = 0;
    const loop = () => {
      if (this._disposed) return;
      this._raf = requestAnimationFrame(loop);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    this._raf = requestAnimationFrame(loop);
  }

  _updateBadge() {
    const viewTxt = this.isTopDown ? 'Top-Down · T: 3D orbit' : '3D Orbit · T: top-down';
    const modeHint =
      this.mode === 'select'
        ? 'Select (Esc): click items to select & drag (no accidental adds)'
        : this.mode === 'curve'
          ? 'Curve: click trail to add · drag cyan diamond left/right · Esc: select'
          : this.mode === 'height'
            ? 'Height: click trail to add · drag pink sphere UP/DOWN · Esc: select'
            : this.mode === 'terrain'
              ? 'Terrain: click anywhere for hill (Shift+click: hollow) · Esc: select'
              : 'Place feature: click trail to add · Esc: select mode';
    this._hudBadge.textContent = `${viewTxt} · F: frame · ${modeHint}`;
  }

  setMode(mode) {
    this.mode = mode;
    this.renderer.domElement.style.cursor = mode === 'select' ? 'default' : 'crosshair';
    this._updateBadge();
    this._drawProfile();
  }

  _resize() {
    if (this._disposed) return;
    const w = Math.max(1, this._canvasWrap.clientWidth);
    const h = Math.max(1, this._canvasWrap.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this._drawProfile();
  }

  /** Set the visible world z range [z0, z1], rebuilding terrain & trail meshes. */
  setRange(z0, z1, refitCamera = false) {
    const a = Math.min(z0, z1);
    const b = Math.max(z0, z1);
    const changed = a !== this.z0 || b !== this.z1 || !this._terrainMesh;
    this.z0 = a;
    this.z1 = b;
    if (changed) {
      this.circuits = pumpCircuits(a, b);
      this._buildTerrain();
      this._buildTrailLine();
      this._drawProfile();
      if (refitCamera || !this._hasFramedOnce) {
        this._hasFramedOnce = true;
        this.frameRange();
      }
    }
  }

  /** Apply the full section document's curve, height, and terrain hills to the 3D viewport. */
  setDocument(doc, real = [], refitCamera = false) {
    this.doc = doc;
    this.zone = doc?.zone ? { a: doc.zone.a, b: doc.zone.b } : null;
    this.real = real;
    this.mine = doc?.features ?? [];
    this.shaper = createShaper(doc);

    const sig = JSON.stringify({
      z0: this.z0,
      z1: this.z1,
      zone: this.zone,
      curve: doc?.curve ?? [],
      height: doc?.height ?? [],
      terrain: doc?.terrain ?? [],
      hills: (doc?.world ?? []).filter((w) => w.kind === 'grandHill'), // (a reshaped grand hill moves the ground: shaper.js hillAt)
    });
    if (sig !== this._shapeSig || !this._terrainMesh) {
      this._shapeSig = sig;
      this._buildTerrain();
      this._buildTrailLine();
    }
    this._buildZoneGates();
    this._buildBlockerOverlay();
    this._buildRealMarkers();
    this._buildMineAndHandles();
    this._drawProfile();
    if (refitCamera || !this._hasFramedOnce) {
      this._hasFramedOnce = true;
      this.frameRange();
    }
  }

  /**
   * The world edits (editor/world.js layWorldEdits) changed: read the circuits again and redraw what stands on
   * them (the ground, the loops, their handles). Before the first range is drawn there is nothing to redraw.
   */
  refreshWorld() {
    if (!this._terrainMesh) return;
    this.circuits = pumpCircuits(this.z0, this.z1);
    this._buildTerrain();
    this._buildRealMarkers();
    this._buildMineAndHandles();
    this._drawProfile();
  }

  /** Legacy helper kept for compatibility with earlier steps. */
  setZone(zone) {
    this.zone = zone ? { a: zone.a, b: zone.b } : null;
    this._buildZoneGates();
    this._drawProfile();
  }

  /** Legacy helper kept for compatibility with earlier steps. */
  setFeatures(real = [], mine = []) {
    this.real = real;
    this.mine = mine;
    this._buildRealMarkers();
    this._buildMineAndHandles();
    this._drawProfile();
  }

  setShowReal(show) {
    this.showReal = !!show;
    this._realGroup.visible = this.showReal;
    this._drawProfile();
  }

  /** Set sectionBlockers(zone.a, zone.b) intervals to shade on the trail and elevation profile. */
  setBlockers(blockers = []) {
    this.blockers = blockers;
    this._buildBlockerOverlay();
    this._drawProfile();
  }

  /**
   * Shade where the active tool would be laid (green) and where the game would leave it out (red): runs from
   * placement.js placementBand, [{ s0, s1, ok, reason }], or null to clear. Drawn as a strip either side of the tread.
   */
  setPlacementBand(runs) {
    if (!this._bandGroup) {
      this._bandGroup = new THREE.Group();
      this.scene.add(this._bandGroup);
    }
    disposeGroup(this._bandGroup);
    this.band = runs || null;
    if (!runs) return;
    for (const r of runs) {
      if (r.s1 - r.s0 < 0.2) continue;
      const ss = [];
      const step = Math.max(1, Math.min(3, (r.s1 - r.s0) / 6));
      for (let s = r.s0; s < r.s1; s += step) ss.push(s);
      ss.push(r.s1);
      for (const side of [1, -1]) {
        const verts = new Float32Array(ss.length * 6);
        const idx = [];
        for (let i = 0; i < ss.length; i++) {
          const pIn = this.shaper.pointAt(ss[i], side * 2.0);
          const pOut = this.shaper.pointAt(ss[i], side * 2.9);
          verts.set([pIn.x, pIn.y + 0.14, pIn.z, pOut.x, pOut.y + 0.14, pOut.z], i * 6);
          if (i < ss.length - 1) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: r.ok ? 0x22c55e : 0xef4444, transparent: true, opacity: r.ok ? 0.55 : 0.35, side: THREE.DoubleSide, depthWrite: false }));
        mesh.renderOrder = 3;
        this._bandGroup.add(mesh);
      }
    }
  }

  /** The hover ring's colour: true green (it would be laid there), false red (left out), null white (no verdict). */
  setGhost(ok) {
    this._cursorMesh.material.color.setHex(ok === true ? 0x22c55e : ok === false ? 0xef4444 : 0xffffff);
  }

  setShowBlockers(show) {
    this.showBlockers = !!show;
    this._blockerGroup.visible = this.showBlockers;
    this._drawProfile();
  }

  /** Set optional custom spawn z for Test ride so a green SPAWN flag is shown on the trail & profile. */
  setStartZ(z) {
    this.startZ = Number.isFinite(z) ? z : null;
    this._buildZoneGates();
    this._drawProfile();
  }

  /** Approximate trail z currently targeted by the camera. */
  focusTargetS() {
    const t = this.controls.target;
    const nt = { s: this.z0, d: 0 };
    this.shaper.nearestAt(t.x, t.z, nt);
    return nt.s;
  }

  /** Highlight any selected item: either string featureId or { kind, id }. */
  select(sel) {
    if (sel) this._realFocus = null;
    if (typeof sel === 'string') {
      this.selected = { kind: 'feature', id: sel };
      this.selectedId = sel;
    } else if (sel && sel.id) {
      this.selected = { kind: sel.kind || 'feature', id: sel.id };
      this.selectedId = sel.kind === 'feature' ? sel.id : null;
    } else {
      this.selected = null;
      this.selectedId = null;
    }
    this._buildMineAndHandles(); // (the selected one's ring, a circuit's handles)
    this._drawProfile();
  }

  toggleTopDown() {
    this.isTopDown = !this.isTopDown;
    const t = this.controls.target.clone();
    if (this.isTopDown) {
      this._savedPersp = { pos: this.camera.position.clone(), target: t.clone() };
      const span = Math.max(40, Math.min(400, (this.z1 - this.z0) * 0.55));
      this.camera.position.set(t.x, t.y + span, t.z - 0.1);
      this.controls.enableRotate = false;
    } else {
      this.controls.enableRotate = true;
      if (this._savedPersp) {
        this.camera.position.copy(this._savedPersp.pos);
        this.controls.target.copy(this._savedPersp.target);
      } else {
        this.camera.position.set(t.x - 45, t.y + 45, t.z - 65);
      }
    }
    this._updateBadge();
    this.controls.update();
    return this.isTopDown;
  }

  frameSelection() {
    if (!this.selected) {
      if (this._realFocus) return this.focusCircuit(this._realFocus);
      this.frameRange();
      return;
    }
    const { kind, id } = this.selected;
    if (kind === 'feature') {
      const feat = this.mine.find((f) => f.id === id);
      if (feat) return this.focusS(feat.s, 36);
    } else if (kind === 'curve') {
      const pt = (this.doc?.curve ?? []).find((p) => p.id === id);
      if (pt) return this.focusS(pt.s, 55);
    } else if (kind === 'height') {
      const pt = (this.doc?.height ?? []).find((p) => p.id === id);
      if (pt) return this.focusS(pt.s, 55);
    } else if (kind === 'terrain') {
      const pt = (this.doc?.terrain ?? []).find((p) => p.id === id);
      if (pt) return this.focusPoint(this.shaper.pointAt(pt.s, pt.offset), Math.max(40, pt.radius * 3.2));
    } else if (kind === 'world') {
      const c = this._worldCircuit();
      if (c) return this.focusCircuit(c);
    } else if (kind === 'hill') {
      const h = this.real.find((f) => f.kind === 'hill' && f.data.k === id);
      if (h) return this.focusHill(h);
    }
    this.frameRange();
  }

  /** Frame a grand hill (its Real trail entry): from the side, the whole face from the crest to the foot. */
  focusHill(h) {
    const s = (h.data.s + h.data.end) / 2;
    const p = this.shaper.pointAt(s, 0);
    const dist = Math.max(120, (h.data.end - h.data.s) * 0.95);
    this.controls.target.set(p.x, p.y, p.z);
    if (this.isTopDown) this.camera.position.set(p.x, p.y + dist * 1.4, p.z - 0.1);
    else this.camera.position.set(p.x + dist * 0.95, p.y + dist * 0.12, p.z - dist * 0.08); // (low, from the side: the fall shows)
    this.controls.update();
  }

  frameRange() {
    const midS = (this.z0 + this.z1) * 0.5;
    const span = Math.max(60, this.z1 - this.z0);
    this.focusS(midS, Math.min(550, span * 0.65));
  }

  /** Frame a pump track's circuit (an entry of this.circuits, or its k) and remember it for F. */
  focusCircuit(c) {
    if (typeof c === 'number') c = this.circuits.find((q) => q.k === c);
    if (!c) return;
    this._realFocus = c;
    const { x0, x1, z0, z1 } = c.bounds;
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    this.focusPoint({ x, y: this.shaper.groundAt(x, z), z }, Math.max(x1 - x0, z1 - z0) * 1.05);
  }

  /** The circuit a world selection's handles are on: the one picked last, else the one nearest the zone's middle. */
  _worldCircuit() {
    if (!this.circuits.length) return null;
    if (this._worldK !== undefined) {
      const c = this.circuits.find((q) => q.k === this._worldK);
      if (c) return c;
    }
    const mid = this.zone ? (this.zone.a + this.zone.b) / 2 : (this.z0 + this.z1) / 2;
    let best = null;
    for (const c of this.circuits) if (!best || Math.abs(c.centre.z - mid) < Math.abs(best.centre.z - mid)) best = c;
    return best;
  }

  /**
   * A circuit's frame for its handles: the far end of each turn (apex1, the one the near straight runs into;
   * apex2), the axis u from apex2 to apex1, the middle of the far straight, and how far that is from the axis.
   */
  _circuitFrame(c) {
    const at = (t) => c.line[Math.round(t / (c.lap / c.line.length)) % c.line.length];
    const [t1, t2] = c.turns;
    const a1 = at((t1.t0 + t1.t1) / 2);
    const a2 = at((t2.t0 + t2.t1) / 2);
    const mf = at((t1.t1 + t2.t0) / 2);
    const len = Math.hypot(a1.x - a2.x, a1.z - a2.z) || 1;
    const u = { x: (a1.x - a2.x) / len, z: (a1.z - a2.z) / len };
    const side = Math.abs((mf.x - a2.x) * u.z - (mf.z - a2.z) * u.x);
    return { a1, a2, mf, u, len, side };
  }

  focusS(s, dist = 60) {
    this.focusPoint(this.shaper.pointAt(s, 0), dist);
  }

  focusPoint(p, dist = 60) {
    this.controls.target.set(p.x, p.y, p.z);
    if (this.isTopDown) {
      this.camera.position.set(p.x, p.y + dist * 1.4, p.z - 0.1);
    } else {
      this.camera.position.set(p.x - dist * 0.55, p.y + dist * 0.55, p.z - dist * 0.75);
    }
    this.controls.update();
  }

  onPick(fn) {
    this._pickCbs.push(fn);
    return () => {
      this._pickCbs = this._pickCbs.filter((cb) => cb !== fn);
    };
  }

  onDrag(fn) {
    this._dragCbs.push(fn);
    return () => {
      this._dragCbs = this._dragCbs.filter((cb) => cb !== fn);
    };
  }

  onHover(fn) {
    this._hoverCbs.push(fn);
    return () => {
      this._hoverCbs = this._hoverCbs.filter((cb) => cb !== fn);
    };
  }

  onSelect(fn) {
    this._selectCbs.push(fn);
    return () => {
      this._selectCbs = this._selectCbs.filter((cb) => cb !== fn);
    };
  }

  _buildTerrain() {
    disposeGroup(this._terrainGroup);
    disposeGroup(this._waterGroup);
    this._terrainMesh = null;

    const span = Math.max(10, this.z1 - this.z0);
    const zStep = span > 1800 ? 4 : span > 900 ? 3 : 2;
    const nz = Math.max(2, Math.ceil(span / zStep) + 1);
    // The strip is STRIP_HALF_WIDTH each side, wider on a circuit's side along it: every row has the same
    // nx vertices, spread evenly over its own [-halfR(z), halfL(z)] (X_STEP apart in the widest row, closer
    // in the others; with no circuit in view exactly the old strip).
    const halfAt = (z, sideSign) => {
      let h = STRIP_HALF_WIDTH;
      for (const c of this.circuits) {
        if (Math.sign(c.side) !== sideSign) continue;
        const want = c.far + CIRCUIT_MARGIN;
        const outZ = Math.max(0, c.bounds.z0 - z, z - c.bounds.z1);
        const w = 1 - Math.min(1, outZ / 12); // eased back to the plain strip over 12 m of z
        h = Math.max(h, STRIP_HALF_WIDTH + (want - STRIP_HALF_WIDTH) * w);
      }
      return h;
    };
    let maxL = STRIP_HALF_WIDTH;
    let maxR = STRIP_HALF_WIDTH;
    for (const c of this.circuits) {
      if (c.side > 0) maxL = Math.max(maxL, c.far + CIRCUIT_MARGIN);
      else maxR = Math.max(maxR, c.far + CIRCUIT_MARGIN);
    }
    const nx = Math.ceil((maxL + maxR) / X_STEP) + 1;
    const inCircuit = (x, z) => this.circuits.some((c) => x >= c.bounds.x0 && x <= c.bounds.x1 && z >= c.bounds.z0 && z <= c.bounds.z1);
    const latAt = new Float32Array(nz * nx);

    const positions = new Float32Array(nz * nx * 3);
    const colors = new Float32Array(nz * nx * 3);
    const heights = new Float32Array(nz * nx);
    const waterSd = new Float32Array(nz * nx);
    const waterLevel = new Float32Array(nz * nx);
    const isTread = new Uint8Array(nz * nx); // the trail's tread or a circuit's (left out of the elevation shading)
    const col = new THREE.Color();
    const out = {};
    const wOut = {};

    let minH = Infinity;
    let maxH = -Infinity;
    let hasWater = false;

    for (let iz = 0; iz < nz; iz++) {
      const z = iz === nz - 1 ? this.z1 : this.z0 + iz * zStep;
      const cx = this.shaper.xAt(z);
      const dx = this.shaper.dxAt(z);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const th = this.shaper.heightAt(z);
      const hl = halfAt(z, 1);
      const hr = halfAt(z, -1);

      for (let ix = 0; ix < nx; ix++) {
        const lat = -hr + ((hl + hr) * ix) / (nx - 1);
        const x = cx + inv * lat;
        const wz = z - dx * inv * lat;
        const y = this.shaper.groundAt(x, wz, out);
        const idx = iz * nx + ix;
        latAt[idx] = lat;
        heights[idx] = y;
        if (y < minH) minH = y;
        if (y > maxH) maxH = y;

        const sd = waterAt(x, wz, wOut);
        waterSd[idx] = sd;
        waterLevel[idx] = sd < 6 && Number.isFinite(wOut.level) ? wOut.level : NaN;
        if (sd < 0) hasWater = true;

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;

        const ad = Math.abs(lat);
        if (ad <= TRAIL_HALF_WIDTH + 0.35) {
          col.setHex(0xc9a87a);
          isTread[idx] = 1;
        } else if (ad > 2.4 && sd >= 0 && inCircuit(x, wz) && out.t <= TRAIL_HALF_WIDTH + 0.35) {
          // a circuit's tread or its spur (land.js groundHeight out.t: distance to the nearest tread)
          col.setHex(out.q > 0 && out.b > 0.05 ? 0xb8864c : 0xc9a87a);
          isTread[idx] = 1;
        } else if (ad > 2.4 && sd >= 0 && out.q > 0 && out.b > 0.05 && inCircuit(x, wz)) {
          col.setHex(0xb8864c); // a circuit's berm wall
          isTread[idx] = 1;
        } else if (sd < 0) {
          col.setHex(0x3a5159); // submerged lake/river bed
        } else if (sd < 3.5) {
          col.setHex(0x9e9274); // sandy/damp shoreline
        } else if (ad <= 3.2 && y - th > 0.25) {
          col.setHex(0xb8864c);
        } else if (ad <= 2.4) {
          col.setHex(0x6e5d47);
        } else {
          col.setRGB(0.21, 0.31, 0.22);
        }
        colors[idx * 3] = col.r;
        colors[idx * 3 + 1] = col.g;
        colors[idx * 3 + 2] = col.b;
      }
    }

    // Subtle elevation shading on forest floor so sculpted hills & gullies read sharply in 3D and Top-Down.
    const hSpan = Math.max(1, maxH - minH);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const lat = Math.abs(latAt[iz * nx + ix]);
        const idx = iz * nx + ix;
        if (lat > 2.4 && waterSd[idx] >= 3.5 && !isTread[idx]) {
          const t = (heights[idx] - minH) / hSpan;
          colors[idx * 3] = 0.16 + t * 0.2;
          colors[idx * 3 + 1] = 0.24 + t * 0.24;
          colors[idx * 3 + 2] = 0.17 + t * 0.14;
        }
      }
    }

    const indices = [];
    const waterIndices = [];
    for (let iz = 0; iz < nz - 1; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = iz * nx + ix;
        const b = a + 1;
        const c = (iz + 1) * nx + ix;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
        if (
          hasWater &&
          (waterSd[a] < 1.2 || waterSd[b] < 1.2 || waterSd[c] < 1.2 || waterSd[d] < 1.2) &&
          Number.isFinite(waterLevel[a]) &&
          Number.isFinite(waterLevel[b]) &&
          Number.isFinite(waterLevel[c]) &&
          Number.isFinite(waterLevel[d])
        ) {
          waterIndices.push(a, c, b, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this._terrainMesh = new THREE.Mesh(geo, mat);
    this._terrainMesh.name = 'terrain';
    this._terrainGroup.add(this._terrainMesh);

    // Translucent water sheet for lakes, great lakes, rivers, streams, and fords.
    if (waterIndices.length > 0) {
      const wPos = new Float32Array(positions);
      for (let i = 0; i < nz * nx; i++) {
        if (Number.isFinite(waterLevel[i])) wPos[i * 3 + 1] = waterLevel[i];
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      wGeo.setIndex(waterIndices);
      wGeo.computeVertexNormals();
      const wMat = new THREE.MeshPhongMaterial({
        color: 0x2684bf,
        emissive: 0x0b2a40,
        shininess: 65,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const waterMesh = new THREE.Mesh(wGeo, wMat);
      waterMesh.renderOrder = 1;
      this._waterGroup.add(waterMesh);
    }
  }

  _buildTrailLine() {
    disposeGroup(this._trailGroup);
    const pts = this.shaper.centreLineAt(this.z0, this.z1, 2);
    this._profilePts = pts;

    let minH = Infinity;
    let maxH = -Infinity;
    const centerVerts = [];
    const leftVerts = [];
    const rightVerts = [];
    const ghostVerts = [];

    for (const p of pts) {
      if (p.h < minH) minH = p.h;
      if (p.h > maxH) maxH = p.h;
      if (p.baseH < minH) minH = p.baseH;
      if (p.baseH > maxH) maxH = p.baseH;

      const sy = this.shaper.surfaceAt(p.x, p.z) + 0.15;
      centerVerts.push(p.x, sy, p.z);

      const inv = 1 / Math.sqrt(1 + p.dx * p.dx);
      const lx = p.x + inv * TRAIL_HALF_WIDTH;
      const lz = p.z - p.dx * inv * TRAIL_HALF_WIDTH;
      const rx = p.x - inv * TRAIL_HALF_WIDTH;
      const rz = p.z + p.dx * inv * TRAIL_HALF_WIDTH;
      leftVerts.push(lx, this.shaper.surfaceAt(lx, lz) + 0.1, lz);
      rightVerts.push(rx, this.shaper.surfaceAt(rx, rz) + 0.1, rz);

      if (this.shaper.hasCurve) {
        ghostVerts.push(p.baseX, this.shaper.groundAt(p.baseX, p.z) + 0.25, p.z);
      }
    }
    this._profileBounds = { minH, maxH };

    const addLine = (verts, color, opacity = 1) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const m = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
      this._trailGroup.add(new THREE.Line(g, m));
    };

    addLine(centerVerts, 0xffe082, 0.96);
    addLine(leftVerts, 0xd8c3a5, 0.45);
    addLine(rightVerts, 0xd8c3a5, 0.45);

    if (ghostVerts.length > 0) {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(ghostVerts, 3));
      const gm = new THREE.LineDashedMaterial({ color: 0x67e8f9, dashSize: 2, gapSize: 2, transparent: true, opacity: 0.45 });
      const line = new THREE.Line(gg, gm);
      line.computeLineDistances();
      this._trailGroup.add(line);
    }
  }

  _buildZoneGates() {
    disposeGroup(this._zoneGroup);
    if (!this.zone) return;
    const drawGate = (s, color, tag) => {
      if (s < this.z0 - 50 || s > this.z1 + 50) return;
      const pL = this.shaper.pointAt(s, 2.2);
      const pR = this.shaper.pointAt(s, -2.2);
      const postGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8);
      const mat = new THREE.MeshLambertMaterial({ color });
      for (const p of [pL, pR]) {
        const post = new THREE.Mesh(postGeo, mat);
        post.position.set(p.x, p.y + 1.6, p.z);
        this._zoneGroup.add(post);
      }
      const mid = this.shaper.pointAt(s, 0);
      const barGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pL.x, pL.y + 3.0, pL.z),
        new THREE.Vector3(pR.x, pR.y + 3.0, pR.z),
      ]);
      this._zoneGroup.add(new THREE.Line(barGeo, new THREE.LineBasicMaterial({ color })));
      const label = makeLabelSprite(`${tag} z=${s}`, 'rgba(18,32,26,0.88)', '#9ef0c0', 0.9);
      label.position.set(mid.x, mid.y + 4.0, mid.z);
      this._zoneGroup.add(label);
    };
    drawGate(this.zone.a, 0x4ade80, 'ZONE START');
    drawGate(this.zone.b, 0xf87171, 'ZONE END');
    if (Number.isFinite(this.startZ)) {
      const p = this.shaper.pointAt(this.startZ, 0);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 3.0, 8),
        new THREE.MeshLambertMaterial({ color: 0x22c55e }),
      );
      pole.position.set(p.x, p.y + 1.5, p.z);
      this._zoneGroup.add(pole);
      const flag = makeLabelSprite(`RIDE START z=${Math.round(this.startZ)}`, 'rgba(20,83,45,0.94)', '#bbf7d0', 0.9);
      flag.position.set(p.x, p.y + 3.6, p.z);
      this._zoneGroup.add(flag);
    }
  }

  _buildBlockerOverlay() {
    disposeGroup(this._blockerGroup);
    this._blockerGroup.visible = this.showBlockers;
    if (!this.blockers.length || !this.zone) return;

    const za = this.zone.a;
    const zb = this.zone.b;

    for (const b of this.blockers) {
      const lo = Math.max(za, b.a);
      const hi = Math.min(zb, b.b);
      if (hi - lo < 0.5) continue;

      const halfW = b.timber ? 1.25 : b.curve ? 2.2 : 1.75;
      const yLift = b.timber ? 0.12 : b.curve ? 0.09 : 0.06;
      const color = b.timber ? 0xf43f5e : b.curve ? 0xfbbf24 : 0xf97316;
      const opacity = b.timber ? 0.36 : b.curve ? 0.2 : 0.24;

      const step = Math.max(2, Math.min(4, (hi - lo) / 8));
      const ss = [];
      for (let s = lo; s < hi; s += step) ss.push(s);
      ss.push(hi);

      const verts = new Float32Array(ss.length * 2 * 3);
      const indices = [];
      for (let i = 0; i < ss.length; i++) {
        const s = ss[i];
        const pL = this.shaper.pointAt(s, halfW);
        const pR = this.shaper.pointAt(s, -halfW);
        const k = i * 6;
        verts[k] = pL.x;
        verts[k + 1] = pL.y + yLift;
        verts[k + 2] = pL.z;
        verts[k + 3] = pR.x;
        verts[k + 4] = pR.y + yLift;
        verts[k + 5] = pR.z;
        if (i < ss.length - 1) {
          const a = i * 2;
          indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.setIndex(indices);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      this._blockerGroup.add(mesh);
    }
  }

  _buildRealMarkers() {
    disposeGroup(this._realGroup);
    this._realGroup.visible = this.showReal;
    this._buildCircuits();
    if (!this.real.length) return;

    const smallGeo = new THREE.SphereGeometry(0.45, 8, 8);
    const dotGeo = new THREE.BoxGeometry(0.35, 0.25, 0.35);

    for (const f of this.real) {
      if (f.s < this.z0 || f.s > this.z1) continue;
      if (f.kind === 'circuit') continue; // (drawn whole by _buildCircuits)
      const color = REAL_COLORS[f.kind] ?? 0x9aa8b6;
      const lateral = f.side ? sideToSign(f.side) * 2.1 : 0;
      const p = this.shaper.pointAt(f.s, lateral);

      if (f.kind === 'obstacle') {
        const m = new THREE.Mesh(dotGeo, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.65 }));
        m.position.set(p.x, p.y + 0.18, p.z);
        this._realGroup.add(m);
        continue;
      }

      const mat = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.8 });
      const marker = new THREE.Mesh(smallGeo, mat);
      marker.position.set(p.x, p.y + 0.85, p.z);
      this._realGroup.add(marker);

      const pinGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(p.x, p.y, p.z),
        new THREE.Vector3(p.x, p.y + 0.85, p.z),
      ]);
      this._realGroup.add(new THREE.Line(pinGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.5 })));

      if (this.showRealLabels) {
        const sprite = makeLabelSprite(f.label, 'rgba(18,22,28,0.72)', '#cbd5e1', 0.72);
        sprite.position.set(p.x, p.y + 2.0, p.z);
        this._realGroup.add(sprite);
      }
    }
  }

  /**
   * Each pump track's circuit, read-only (editor/world.js pumpCircuits, from land.js's own record): the lap's
   * centre line, the spur to the trail, the berm walls in the two turns, a tick per roller crest, a label.
   * Heights are the game's ground (shaper.groundAt is land.js groundHeight outside a sculpt).
   */
  _buildCircuits() {
    const S = CIRCUIT_SHAPE;
    const color = REAL_COLORS.circuit;
    const ground = (x, z) => this.shaper.groundAt(x, z);
    // a flat band draped on the ground between offsets d0 and d1 (along each point's normal)
    const band = (pts, d0, d1, lift, hex, opacity, closed = false) => {
      const n = pts.length;
      const verts = new Float32Array(n * 6);
      const idx = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const ax = p.x + p.nx * d0;
        const az = p.z + p.nz * d0;
        const bx = p.x + p.nx * d1;
        const bz = p.z + p.nz * d1;
        verts.set([ax, ground(ax, az) + lift, az, bx, ground(bx, bz) + lift, bz], i * 6);
        if (i < n - 1 || closed) {
          const j = (i + 1) % n;
          idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
      );
      mesh.renderOrder = 4;
      this._realGroup.add(mesh);
    };
    for (const c of this.circuits) {
      if (c.bounds.z1 < this.z0 || c.bounds.z0 > this.z1) continue;
      // the lap's centre line: a 0.5 m band, closed
      band(c.line, -0.25, 0.25, 0.14, color, 0.95, true);
      // the berm walls on the turns' outside, from the foot of the face to the crest
      for (const tr of c.turns) {
        const pts = c.line.filter((p) => p.t >= tr.t0 - 0.01 && p.t <= tr.t1 + 0.01);
        band(pts, 0.6, S.crest, 0.12, REAL_COLORS.berm, 0.6);
      }
      // a tick across the lap at each roller's crest
      const tickGeo = new THREE.BoxGeometry(3.2, 0.22, 0.45);
      const tickMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9, depthWrite: false });
      for (const t of c.rollers) {
        const i = Math.round(t / (c.lap / c.line.length)) % c.line.length;
        const p = c.line[i];
        const m = new THREE.Mesh(tickGeo, tickMat);
        m.position.set(p.x, ground(p.x, p.z) + 0.2, p.z);
        m.rotation.y = p.yaw;
        m.renderOrder = 5;
        this._realGroup.add(m);
      }
      // the spur, from the trail's centre line to the near straight
      const [j, q] = c.spur;
      const len = Math.hypot(q.x - j.x, q.z - j.z);
      const ux = (q.x - j.x) / len;
      const uz = (q.z - j.z) / len;
      const spur = [];
      for (let d = 0; d <= len; d += 1) spur.push({ x: j.x + ux * d, z: j.z + uz * d, nx: uz, nz: -ux });
      spur.push({ x: q.x, z: q.z, nx: uz, nz: -ux });
      band(spur, -0.25, 0.25, 0.14, color, 0.95);
      // (its label is the pick target's, _buildMineAndHandles: the loop is clicked to edit every circuit)
    }
  }

  _featureLateral(f) {
    // (a sided kind's offset is a distance to its side, as the game reads it: land.js setSection)
    if (typeof f.offset === 'number') return (f.side === 'left' || f.side === 'right') ? sideToSign(f.side) * Math.abs(f.offset) : f.offset;
    if (f.side === 'left' || f.side === 'right') {
      const dist = f.kind === 'berm' ? 2.4 : f.kind === 'sign' ? 1.8 : 1.6;
      return sideToSign(f.side) * dist;
    }
    return 0;
  }

  _buildMineAndHandles() {
    disposeGroup(this._mineGroup);
    disposeGroup(this._handleGroup);
    this._pickableMeshes.clear();
    const selKey = this.selected ? `${this.selected.kind}:${this.selected.id}` : null;

    // 1. Authored section features (on the shaped trail).
    for (const f of this.mine) {
      const color = SECTION_COLORS[f.kind] ?? 0xffffff;
      const lat = this._featureLateral(f);
      const p = this.shaper.pointAt(f.s, lat);

      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = p.yaw;

      let geo;
      let yOff = 0.7;
      if (f.kind === 'berm') {
        const h = f.height ?? 1.0;
        geo = new THREE.BoxGeometry(1.4, h, 8.0);
        yOff = h * 0.5;
      } else if (f.kind === 'ruts') {
        const len = f.length ?? 25;
        geo = new THREE.BoxGeometry(1.6, 0.25, len);
        yOff = 0.16;
      } else if (f.kind === 'drop') {
        const h = f.height ?? 0.8;
        geo = new THREE.BoxGeometry(2.0, h, 1.4);
        yOff = h * 0.5;
      } else if (f.kind === 'seesaw' || f.kind === 'beam' || f.kind === 'log') {
        const tb = SECTION_BUILDS[f.kind]; // (the game's own size: land.js SECTION_BUILDS)
        geo = new THREE.BoxGeometry(tb.plank * 2, tb.top, tb.L);
        yOff = tb.top * 0.5 + 0.1;
      } else if (f.kind === 'sign') {
        geo = new THREE.CylinderGeometry(0.18, 0.18, 2.4, 8);
        yOff = 1.2;
      } else if (f.kind === 'tree') {
        // a cone on a trunk: tall enough to read from above, sized by `size` (a bush squat)
        const sz = f.size ?? 1;
        const bush = f.species === 'bush';
        const h = (bush ? 1.6 : 6) * sz;
        geo = new THREE.ConeGeometry((bush ? 1.0 : 1.6) * sz, h, 10);
        geo.translate(0, bush ? 0 : 1.2 * sz, 0);
        yOff = h * 0.5;
      } else {
        const sz = f.size ?? 0.45;
        geo = new THREE.OctahedronGeometry(Math.max(0.55, sz * 1.4), 0);
        yOff = 0.75;
      }

      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.28,
        roughness: 0.35,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = yOff;
      mesh.userData = { pickKind: 'feature', pickId: f.id };
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(1.15, 1.55, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      ring.position.y = 0.22;
      const isSel = selKey === `feature:${f.id}`;
      ring.visible = isSel;
      if (isSel) mesh.scale.setScalar(1.25);
      group.add(ring);

      const tag = makeLabelSprite(`${f.id} · ${f.kind} (${f.s.toFixed(1)})`, 'rgba(15,23,42,0.92)', '#ffffff', 0.88);
      tag.position.set(0, Math.max(2.4, yOff + 1.5), 0);
      tag.userData = { pickKind: 'feature', pickId: f.id };
      group.add(tag);

      this._mineGroup.add(group);
      this._pickableMeshes.set(`feature:${f.id}`, { kind: 'feature', id: f.id, group, mesh, ring, tag });
    }

    // 2. Curve control handles (cyan diamonds + tether back to original trailX).
    for (const c of this.doc?.curve ?? []) {
      const p = this.shaper.pointAt(c.s, 0);
      const baseX = trailX(c.s);
      const baseY = this.shaper.groundAt(baseX, c.s);

      // Tether line from original unedited centre line to shifted handle.
      if (Math.abs(c.dx) > 0.1) {
        const tetherGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(baseX, baseY + 0.5, c.s),
          new THREE.Vector3(p.x, p.y + 1.1, p.z),
        ]);
        this._handleGroup.add(
          new THREE.Line(tetherGeo, new THREE.LineBasicMaterial({ color: HANDLE_COLORS.curve, transparent: true, opacity: 0.7 })),
        );
      }

      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.95, 0),
        new THREE.MeshStandardMaterial({ color: HANDLE_COLORS.curve, emissive: HANDLE_COLORS.curve, emissiveIntensity: 0.4 }),
      );
      mesh.position.y = 1.1;
      mesh.userData = { pickKind: 'curve', pickId: c.id };
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(1.3, 1.75, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      ring.position.y = 0.25;
      const isSel = selKey === `curve:${c.id}`;
      ring.visible = isSel;
      if (isSel) mesh.scale.setScalar(1.25);
      group.add(ring);

      const sign = c.dx >= 0 ? '+' : '';
      const span = c.span > 0 ? c.span : 30;
      const tag = makeLabelSprite(`${c.id} · curve ${sign}${c.dx.toFixed(1)}m (±${span}m)`, 'rgba(8,47,73,0.92)', '#a5f3fc', 0.85);
      tag.position.set(0, 2.7, 0);
      tag.userData = { pickKind: 'curve', pickId: c.id };
      group.add(tag);

      // Highlight the exact local stretch [c.s - span, c.s + span] affected by this curve handle when selected.
      if (isSel) {
        const segVerts = [];
        const sLo = Math.max(this.zone ? this.zone.a : this.z0, c.s - span);
        const sHi = Math.min(this.zone ? this.zone.b : this.z1, c.s + span);
        for (let ss = sLo; ss <= sHi; ss += 2) {
          const sp = this.shaper.pointAt(ss, 0);
          segVerts.push(sp.x, sp.y + 0.35, sp.z);
        }
        if (segVerts.length >= 6) {
          const sg = new THREE.BufferGeometry();
          sg.setAttribute('position', new THREE.Float32BufferAttribute(segVerts, 3));
          this._handleGroup.add(new THREE.Line(sg, new THREE.LineBasicMaterial({ color: HANDLE_COLORS.curve })));
        }
      }

      this._handleGroup.add(group);
      this._pickableMeshes.set(`curve:${c.id}`, { kind: 'curve', id: c.id, group, mesh, ring, tag });
    }

    // 3. Trail height control handles (magenta spheres on trail; drag UP/DOWN in 3D or in elevation profile).
    for (const h of this.doc?.height ?? []) {
      const p = this.shaper.pointAt(h.s, 0);
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 12, 12),
        new THREE.MeshStandardMaterial({ color: HANDLE_COLORS.height, emissive: HANDLE_COLORS.height, emissiveIntensity: 0.42 }),
      );
      mesh.position.y = 1.2;
      mesh.userData = { pickKind: 'height', pickId: h.id };
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(1.25, 1.65, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      ring.position.y = 0.25;
      const isSel = selKey === `height:${h.id}`;
      ring.visible = isSel;
      if (isSel) mesh.scale.setScalar(1.25);
      group.add(ring);

      const sign = h.dy >= 0 ? '+' : '';
      const span = h.span > 0 ? h.span : 30;
      const tag = makeLabelSprite(`${h.id} · height ${sign}${h.dy.toFixed(1)}m (±${span}m)`, 'rgba(80,7,36,0.92)', '#fbcfe8', 0.85);
      tag.position.set(0, 2.7, 0);
      tag.userData = { pickKind: 'height', pickId: h.id };
      group.add(tag);

      if (isSel) {
        const segVerts = [];
        const sLo = Math.max(this.zone ? this.zone.a : this.z0, h.s - span);
        const sHi = Math.min(this.zone ? this.zone.b : this.z1, h.s + span);
        for (let ss = sLo; ss <= sHi; ss += 2) {
          const sp = this.shaper.pointAt(ss, 0);
          segVerts.push(sp.x, sp.y + 0.35, sp.z);
        }
        if (segVerts.length >= 6) {
          const sg = new THREE.BufferGeometry();
          sg.setAttribute('position', new THREE.Float32BufferAttribute(segVerts, 3));
          this._handleGroup.add(new THREE.Line(sg, new THREE.LineBasicMaterial({ color: HANDLE_COLORS.height })));
        }
      }

      this._handleGroup.add(group);
      this._pickableMeshes.set(`height:${h.id}`, { kind: 'height', id: h.id, group, mesh, ring, tag });
    }

    // 4. Terrain hill / hollow handles anywhere on the terrain strip (cone + ground footprint ring).
    for (const t of this.doc?.terrain ?? []) {
      const p = this.shaper.pointAt(t.s, t.offset);
      const isHill = t.dy >= 0;
      const color = isHill ? HANDLE_COLORS.hill : HANDLE_COLORS.hollow;

      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);

      const cone = new THREE.ConeGeometry(1.0, 2.1, 10);
      if (!isHill) cone.rotateX(Math.PI);
      const mesh = new THREE.Mesh(
        cone,
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }),
      );
      mesh.position.y = 1.25;
      mesh.userData = { pickKind: 'terrain', pickId: t.id };
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(1.35, 1.85, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      ring.position.y = 0.28;
      const isSel = selKey === `terrain:${t.id}`;
      ring.visible = isSel;
      if (isSel) mesh.scale.setScalar(1.25);
      group.add(ring);

      // Ground-conforming radius outline ring showing the hill's exact falloff footprint.
      const radVerts = [];
      const segs = 36;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const wx = p.x + Math.cos(ang) * t.radius;
        const wz = p.z + Math.sin(ang) * t.radius;
        const wy = this.shaper.groundAt(wx, wz) + 0.25;
        radVerts.push(wx - p.x, wy - p.y, wz - p.z);
      }
      const radGeo = new THREE.BufferGeometry();
      radGeo.setAttribute('position', new THREE.Float32BufferAttribute(radVerts, 3));
      group.add(
        new THREE.Line(radGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: isSel ? 0.95 : 0.45 })),
      );

      const sign = t.dy >= 0 ? '+' : '';
      const tag = makeLabelSprite(
        `${t.id} · ${isHill ? 'hill' : 'hollow'} ${sign}${t.dy.toFixed(1)}m (r=${t.radius}m)`,
        isHill ? 'rgba(6,78,59,0.92)' : 'rgba(59,7,100,0.92)',
        isHill ? '#a7f3d0' : '#e9d5ff',
        0.85,
      );
      tag.position.set(0, 3.0, 0);
      tag.userData = { pickKind: 'terrain', pickId: t.id };
      group.add(tag);

      this._handleGroup.add(group);
      this._pickableMeshes.set(`terrain:${t.id}`, { kind: 'terrain', id: t.id, group, mesh, ring, tag });
    }

    // 5. The pump circuits (the world's own, every one edited at once: a document's `world`): the loop is
    // picked to select them; selected, two handles: the far end of a turn (longer straights) and the middle
    // of the far straight (a wider loop).
    const worldSel = this.selected?.kind === 'world';
    for (const c of this.circuits) {
      if (c.bounds.z1 < this.z0 || c.bounds.z0 > this.z1) continue;
      const ground = (x, z) => this.shaper.groundAt(x, z);
      const cy = ground(c.centre.x, c.centre.z);
      const group = new THREE.Group();
      group.position.set(c.centre.x, cy, c.centre.z);
      // a band 4 m wide along the lap: what a click on the loop hits (see-through; drawn bright when selected)
      const n = c.line.length;
      const verts = new Float32Array(n * 6);
      const idx = [];
      for (let i = 0; i < n; i++) {
        const q = c.line[i];
        const ax = q.x - q.nx * 2;
        const az = q.z - q.nz * 2;
        const bx = q.x + q.nx * 2;
        const bz = q.z + q.nz * 2;
        verts.set([ax - c.centre.x, ground(ax, az) + 0.3 - cy, az - c.centre.z, bx - c.centre.x, ground(bx, bz) + 0.3 - cy, bz - c.centre.z], i * 6);
        const j = (i + 1) % n;
        idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: worldSel ? 0.55 : 0.0, side: THREE.DoubleSide, depthWrite: false }),
      );
      mesh.renderOrder = 6;
      mesh.userData = { pickKind: 'world', pickId: 'pumpCircuit', circuitK: c.k };
      group.add(mesh);
      const ring = new THREE.Group(); // (select() toggles a ring: the band above is the selection's look)
      group.add(ring);
      const tag = makeLabelSprite(
        worldSel ? `Pump circuit ${Math.round(c.lap)} m${c.edited ? ' · edited' : ''} (drag the white handles)` : `Pump circuit ${Math.round(c.lap)} m${c.edited ? ' · edited' : ''} · click the loop to edit it`,
        worldSel ? 'rgba(113,63,18,0.92)' : 'rgba(40,18,48,0.85)',
        worldSel ? '#fef9c3' : '#f0d4f7',
        1.2,
      );
      tag.position.set(0, 9, 0);
      tag.userData = { pickKind: 'world', pickId: 'pumpCircuit', circuitK: c.k };
      group.add(tag);
      this._handleGroup.add(group);
      this._pickableMeshes.set(`world:pumpCircuit#${c.k}`, { kind: 'world', id: 'pumpCircuit', group, mesh, ring, tag });

      if (!worldSel || c !== this._worldCircuit()) continue;
      const f = this._circuitFrame(c);
      const handle = (name, q, text) => {
        const hg = new THREE.Group();
        hg.position.set(q.x, ground(q.x, q.z), q.z);
        const hm = new THREE.Mesh(
          new THREE.SphereGeometry(1.1, 14, 14),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfde047, emissiveIntensity: 0.55 }),
        );
        hm.position.y = 1.4;
        hm.userData = { pickKind: 'worldHandle', pickId: name, circuitK: c.k };
        hg.add(hm);
        const ht = makeLabelSprite(text, 'rgba(15,23,42,0.92)', '#fef9c3', 0.85);
        ht.position.set(0, 3.2, 0);
        ht.userData = { pickKind: 'worldHandle', pickId: name, circuitK: c.k };
        hg.add(ht);
        this._handleGroup.add(hg);
        this._pickableMeshes.set(`worldHandle:${name}#${c.k}`, { kind: 'worldHandle', id: name, group: hg, mesh: hm, ring: new THREE.Group(), tag: ht });
      };
      handle('straight', f.a1, 'drag: longer / shorter straights');
      handle('radius', f.mf, 'drag: wider / narrower loop');
    }
  }

  _updatePointer(ev) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastTerrain() {
    if (!this._terrainMesh) return null;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObject(this._terrainMesh, false);
    if (!hits.length) return null;
    const pt = hits[0].point;
    const nt = { s: 0, d: 0 };
    this.shaper.nearestAt(pt.x, pt.z, nt);
    const snappedS = snap(nt.s, SNAP_STEP);
    const snappedD = snap(nt.d, SNAP_STEP);
    const rawDx = clamp(snap(pt.x - trailX(snappedS), SNAP_STEP), -30, 30);
    return { point: pt, s: snappedS, rawS: nt.s, d: nt.d, snappedD, rawDx };
  }

  _raycastPickables(clientX = null, clientY = null) {
    const targets = [];
    for (const entry of this._pickableMeshes.values()) {
      targets.push(entry.mesh);
      if (entry.tag) targets.push(entry.tag);
    }
    if (!targets.length) return null;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length) {
      // (a circuit's handle before anything over it: the loop's own label may hang in front of one)
      const ud = (hits.find((h) => h.object.userData?.pickKind === 'worldHandle') ?? hits[0]).object.userData;
      if (ud?.pickId) return ud.circuitK !== undefined ? { kind: ud.pickKind, id: ud.pickId, circuitK: ud.circuitK } : { kind: ud.pickKind, id: ud.pickId };
    }
    // Forgiving screen-space proximity fallback (22 px) so zoomed-out small markers are easy to click.
    if (clientX !== null && clientY !== null) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const v = new THREE.Vector3();
      let best = null;
      let bestDist = 22;
      for (const entry of this._pickableMeshes.values()) {
        entry.mesh.getWorldPosition(v);
        v.project(this.camera);
        if (v.z < -1 || v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * rect.width;
        const sy = (-v.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(mx - sx, my - sy);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: entry.kind, id: entry.id };
          if (entry.mesh.userData?.circuitK !== undefined) best.circuitK = entry.mesh.userData.circuitK;
        }
      }
      if (best) return best;
    }
    return null;
  }

  _raycastHorizontalPlane(planeY) {
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    const pt = new THREE.Vector3();
    return this._raycaster.ray.intersectPlane(plane, pt) ? pt : null;
  }

  _handlePointerDown(ev) {
    if (ev.button !== 0) return;
    this._updatePointer(ev);
    this._pointerDownPos = { x: ev.clientX, y: ev.clientY, shiftKey: ev.shiftKey };

    const hit = this._raycastPickables(ev.clientX, ev.clientY);
    if (hit && hit.kind === 'worldHandle') {
      // a circuit's handle: dragged on a level plane at its height, measured on the loop as it was at the press
      const c = this._worldCircuit();
      if (c) {
        const f = this._circuitFrame(c);
        const q = hit.id === 'straight' ? f.a1 : f.mf;
        this._dragging = { kind: 'world', id: hit.id, frame: f, circuit: c, startY: this.shaper.groundAt(q.x, q.z) + 1.4, lastPatch: null, moved: false };
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
      }
      return;
    }
    if (hit) {
      if (hit.kind === 'world' && hit.circuitK !== undefined) this._worldK = hit.circuitK;
      this.select(hit);
      for (const cb of this._selectCbs) cb(hit);
      this.renderer.domElement.style.cursor = 'grabbing';
      let startS = 0;
      let startY = 0;
      let startDy = 0;
      if (hit.kind === 'curve') {
        const c = (this.doc?.curve ?? []).find((p) => p.id === hit.id);
        if (c) {
          startS = c.s;
          startY = this.shaper.pointAt(c.s, 0).y;
        }
      } else if (hit.kind === 'height') {
        const h = (this.doc?.height ?? []).find((p) => p.id === hit.id);
        if (h) {
          startS = h.s;
          startDy = h.dy;
          startY = this.shaper.pointAt(h.s, 0).y;
        }
      } else if (hit.kind === 'terrain') {
        const t = (this.doc?.terrain ?? []).find((p) => p.id === hit.id);
        if (t) {
          startS = t.s;
          startDy = t.dy;
          startY = this.shaper.pointAt(t.s, t.offset).y;
        }
      }
      this._dragging = {
        kind: hit.kind,
        id: hit.id,
        startS,
        startY,
        startDy,
        startClientY: ev.clientY,
        shiftKey: ev.shiftKey,
        lastPatch: null,
        moved: false,
      };
      this.controls.enabled = false;
    }
  }

  _handlePointerMove(ev) {
    // Handle vertical/horizontal dragging of height points inside the elevation profile first.
    if (this._profileDrag) {
      this._handleProfileMove(ev);
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    const inside =
      ev.clientX >= rect.left &&
      ev.clientX <= rect.right &&
      ev.clientY >= rect.top &&
      ev.clientY <= rect.bottom;
    if (!inside && !this._dragging) {
      this._cursorMesh.visible = false;
      return;
    }

    this._updatePointer(ev);

    if (this._dragging) {
      const { kind, id, startS, startY, startDy, startClientY, shiftKey } = this._dragging;
      const entry = this._pickableMeshes.get(`${kind}:${id}`);
      let patch = null;

      if (kind === 'height') {
        // Drag pink height sphere UP/DOWN directly in 3D to raise or lower that local stretch!
        const dyDelta = (startClientY - ev.clientY) * 0.08;
        const nextDy = clamp(snap(startDy + dyDelta, HEIGHT_SNAP), -20, 25);
        patch = { dy: nextDy };
      } else if (kind === 'terrain' && (shiftKey || ev.shiftKey)) {
        // Shift+drag a terrain hill cone UP/DOWN in 3D to raise or lower its height!
        const dyDelta = (startClientY - ev.clientY) * 0.1;
        const nextDy = clamp(snap(startDy + dyDelta, HEIGHT_SNAP), -20, 30);
        patch = { dy: nextDy };
      } else if (kind === 'curve') {
        // Intersect flat horizontal plane at handle elevation so dragging sideways never jitters as terrain rebuilds.
        const pt = this._raycastHorizontalPlane(startY);
        if (pt) {
          const useS = ev.shiftKey ? clamp(snap(pt.z), this.zone ? this.zone.a + 2 : pt.z, this.zone ? this.zone.b - 2 : pt.z) : startS;
          const nextDx = clamp(snap(pt.x - trailX(useS), SNAP_STEP), -30, 30);
          patch = ev.shiftKey ? { s: useS, dx: nextDx } : { dx: nextDx };
        }
      } else if (kind === 'terrain') {
        const pt = this._raycastHorizontalPlane(startY);
        if (pt) {
          const nt = { s: 0, d: 0 };
          this.shaper.nearestAt(pt.x, pt.z, nt);
          const clampedS = this.zone ? clamp(snap(nt.s), this.zone.a + 2, this.zone.b - 2) : snap(nt.s);
          const off = clamp(snap(nt.d), -28, 28);
          patch = { s: clampedS, offset: off };
        }
      } else if (kind === 'world' && this._dragging.frame) {
        // the far end of the turn follows the pointer along the loop's axis (the other turn stays): the straights;
        // the middle of the far straight follows it across: the turns' radius (the second turn's taper kept)
        const pt = this._raycastHorizontalPlane(startY);
        const { frame: f, circuit: c } = this._dragging;
        if (pt) {
          const along = (pt.x - f.a2.x) * f.u.x + (pt.z - f.a2.z) * f.u.z;
          if (id === 'straight') {
            const h = Math.max(0, along - c.R - c.R2); // between the turns' centres
            const dR = c.R - c.R2;
            patch = { straight: Math.round(Math.sqrt(Math.max(0, h * h - dR * dR))) };
          } else {
            const across = Math.abs((pt.x - f.a2.x) * f.u.z - (pt.z - f.a2.z) * f.u.x);
            patch = { radius: Math.round((across + (c.R - c.R2) / 2) * 2) / 2 };
          }
        }
      } else if (kind === 'feature') {
        const hit = this._raycastTerrain();
        if (hit) {
          patch = { s: hit.s };
          const feat = this.mine.find((f) => f.id === id);
          if (feat && entry) {
            const p = this.shaper.pointAt(hit.s, this._featureLateral(feat));
            entry.group.position.set(p.x, p.y, p.z);
            entry.group.rotation.y = p.yaw;
          }
        }
      }

      if (patch && JSON.stringify(patch) !== JSON.stringify(this._dragging.lastPatch)) {
        this._dragging.lastPatch = patch;
        this._dragging.moved = true;
        for (const cb of this._dragCbs) cb(kind, id, patch, false);
      }
      return;
    }

    const overPick = this._raycastPickables(ev.clientX, ev.clientY);
    this.renderer.domElement.style.cursor = overPick ? 'grab' : this.mode === 'select' ? 'default' : 'crosshair';

    const hit = this._raycastTerrain();
    if (hit) {
      const off = this.mode === 'feature' && (this.featureReach ?? 6) > 6; // (a tree: the ring where the pointer is, not on the centre line)
      const show = this.mode !== 'select' && (this.mode === 'terrain' || this.mode === 'curve' || Math.abs(hit.d) <= (this.featureReach ?? 6));
      if (this.mode === 'terrain' || this.mode === 'curve' || off) {
        this._cursorMesh.position.set(hit.point.x, hit.point.y + 0.2, hit.point.z);
      } else {
        const p = this.shaper.pointAt(hit.s, 0);
        this._cursorMesh.position.set(p.x, p.y + 0.16, p.z);
      }
      this._cursorMesh.visible = show;
      for (const cb of this._hoverCbs) cb({ s: hit.s, d: hit.d, onTrail: Math.abs(hit.d) <= 6 });
    } else {
      this._cursorMesh.visible = false;
      for (const cb of this._hoverCbs) cb(null);
    }
  }

  _handlePointerUp(ev) {
    if (this._profileDrag) {
      const drag = this._profileDrag;
      this._profileDrag = null;
      if (drag.moved && drag.lastPatch) {
        for (const cb of this._dragCbs) cb('height', drag.id, drag.lastPatch, true);
      }
      return;
    }

    if (this._dragging) {
      const { kind, id, lastPatch, moved } = this._dragging;
      this._dragging = null;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = this.mode === 'select' ? 'default' : 'crosshair';
      if (moved && lastPatch) {
        for (const cb of this._dragCbs) cb(kind, id, lastPatch, true);
      }
      this._pointerDownPos = null;
      return;
    }

    if (!this._pointerDownPos || ev.button !== 0) return;
    const dist = Math.hypot(ev.clientX - this._pointerDownPos.x, ev.clientY - this._pointerDownPos.y);
    const shiftKey = this._pointerDownPos.shiftKey;
    this._pointerDownPos = null;
    if (dist > 5) return;

    this._updatePointer(ev);
    if (this._raycastPickables(ev.clientX, ev.clientY)) return;
    if (this.mode === 'select') return;
    const hit = this._raycastTerrain();
    if (!hit) return;

    if (this.mode === 'feature') {
      if (Math.abs(hit.d) <= (this.featureReach ?? 6)) {
        for (const cb of this._pickCbs) cb({ mode: 'feature', s: hit.s, d: hit.d });
      }
    } else if (this.mode === 'curve') {
      const s = this.zone ? clamp(hit.s, this.zone.a + 2, this.zone.b - 2) : hit.s;
      for (const cb of this._pickCbs) cb({ mode: 'curve', s: snap(s), dx: hit.rawDx });
    } else if (this.mode === 'height') {
      if (Math.abs(hit.d) <= 12) {
        const s = this.zone ? clamp(hit.s, this.zone.a + 2, this.zone.b - 2) : hit.s;
        for (const cb of this._pickCbs) cb({ mode: 'height', s: snap(s), dy: shiftKey ? -2 : 2 });
      }
    } else if (this.mode === 'terrain') {
      const s = this.zone ? clamp(hit.s, this.zone.a + 2, this.zone.b - 2) : hit.s;
      const offset = clamp(hit.snappedD, -28, 28);
      for (const cb of this._pickCbs) cb({ mode: 'terrain', s: snap(s), offset, dy: shiftKey ? -4 : 4, radius: 10 });
    }
  }

  _drawProfile() {
    const canvas = this._profileCanvas;
    const rect = this._profileWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width;
    const H = rect.height;

    ctx.fillStyle = '#11161b';
    ctx.fillRect(0, 0, W, H);

    const pts = this._profilePts;
    if (!pts || pts.length < 2) return;

    const padL = 46;
    const padR = 14;
    const padT = 18;
    const padB = 20;
    const plotW = Math.max(1, W - padL - padR);
    const plotH = Math.max(1, H - padT - padB);

    const spanZ = Math.max(1, this.z1 - this.z0);
    const { minH, maxH } = this._profileBounds;
    const hMargin = Math.max(2.5, (maxH - minH) * 0.16);
    const loH = minH - hMargin;
    const hiH = maxH + hMargin;
    const spanH = Math.max(1, hiH - loH);

    const toX = (s) => padL + ((s - this.z0) / spanZ) * plotW;
    const toY = (y) => padT + (1 - (y - loH) / spanH) * plotH;
    this._profileLayout = { padL, padR, padT, padB, plotW, plotH, loH, hiH, spanH, spanZ, toX, toY };

    // Zone highlight band.
    if (this.zone) {
      const za = Math.max(this.z0, this.zone.a);
      const zb = Math.min(this.z1, this.zone.b);
      if (zb > za) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
        ctx.fillRect(toX(za), padT, toX(zb) - toX(za), plotH);
      }

      // Shade sectionBlockers inside the zone so open buildable stretches stand out immediately.
      if (this.showBlockers && this.blockers.length) {
        for (const b of this.blockers) {
          const lo = Math.max(za, b.a);
          const hi = Math.min(zb, b.b);
          if (hi <= lo) continue;
          ctx.fillStyle = b.timber
            ? 'rgba(244, 63, 94, 0.24)'
            : b.curve
              ? 'rgba(251, 191, 36, 0.14)'
              : 'rgba(249, 115, 22, 0.14)';
          ctx.fillRect(toX(lo), padT, toX(hi) - toX(lo), plotH);
        }
      }
    }

    // Highlight the local ±span reach of the selected height point in the elevation profile.
    if (this.selected?.kind === 'height') {
      const hp = (this.doc?.height ?? []).find((p) => p.id === this.selected.id);
      if (hp) {
        const span = hp.span > 0 ? hp.span : 30;
        const a = Math.max(this.z0, hp.s - span);
        const b = Math.min(this.z1, hp.s + span);
        if (b > a) {
          ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
          ctx.fillRect(toX(a), padT, toX(b) - toX(a), plotH);
        }
      }
    }

    // The selected grand hill: its zone, and the lip and the foot of its face as the edit makes them.
    if (this.selected?.kind === 'hill') {
      const h = this.real.find((f) => f.kind === 'hill' && f.data.k === this.selected.id);
      if (h) {
        const a = Math.max(this.z0, h.data.a);
        const b = Math.min(this.z1, h.data.b);
        if (b > a) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.10)';
          ctx.fillRect(toX(a), padT, toX(b) - toX(a), plotH);
        }
        const foot = this.hillFoot ?? h.data.end;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
        ctx.setLineDash([2, 3]);
        for (const z of [h.data.s, foot]) {
          if (z < this.z0 || z > this.z1) continue;
          ctx.beginPath();
          ctx.moveTo(toX(z), padT);
          ctx.lineTo(toX(z), padT + plotH);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }

    // Horizontal elevation gridlines.
    ctx.strokeStyle = '#242c35';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#8b98a6';
    ctx.font = '10px monospace';
    for (let i = 0; i <= 2; i++) {
      const yVal = loH + (spanH * i) / 2;
      const py = toY(yVal);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(W - padR, py);
      ctx.stroke();
      ctx.fillText(`${yVal.toFixed(0)}m`, 4, py + 3);
    }

    // Dashed original baseline elevation when trail height or mounds modify the tread.
    if (this.shaper.hasHeight || this.shaper.hasMounds || this.shaper.hasHill) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 180, 140, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const px = toX(p.z);
        const py = toY(p.baseH);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Fill under shaped elevation curve.
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = toX(p.z);
      const py = toY(p.h);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.lineTo(toX(pts[pts.length - 1].z), padT + plotH);
    ctx.lineTo(toX(pts[0].z), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(201, 168, 122, 0.16)';
    ctx.fill();

    // Shaped trail height curve.
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = toX(p.z);
      const py = toY(p.h);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Real feature ticks.
    if (this.showReal) {
      for (const f of this.real) {
        if (f.kind === 'obstacle' || f.s < this.z0 || f.s > this.z1) continue;
        const px = toX(f.s);
        const py = toY(this.shaper.heightAt(f.s));
        ctx.fillStyle = '#' + (REAL_COLORS[f.kind] ?? 0x9aa8b6).toString(16).padStart(6, '0');
        ctx.fillRect(px - 1.5, py - 5, 3, 5);
      }
    }

    // Authored section feature dots.
    for (const f of this.mine) {
      if (f.s < this.z0 || f.s > this.z1) continue;
      const px = toX(f.s);
      const py = toY(this.shaper.heightAt(f.s));
      const sel = this.selected?.kind === 'feature' && this.selected.id === f.id;
      ctx.fillStyle = '#' + (SECTION_COLORS[f.kind] ?? 0xffffff).toString(16).padStart(6, '0');
      ctx.beginPath();
      ctx.arc(px, py, sel ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Interactive trail height handles (drag vertically to sculpt elevation!).
    for (const hp of this.doc?.height ?? []) {
      if (hp.s < this.z0 || hp.s > this.z1) continue;
      const px = toX(hp.s);
      const py = toY(this.shaper.heightAt(hp.s));
      const sel = this.selected?.kind === 'height' && this.selected.id === hp.id;
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(px, py, sel ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffffff' : '#500724';
      ctx.lineWidth = sel ? 2 : 1.5;
      ctx.stroke();
    }

    // Custom Test ride spawn marker on the elevation profile.
    if (Number.isFinite(this.startZ) && this.startZ >= this.z0 && this.startZ <= this.z1) {
      const sx = toX(this.startZ);
      ctx.save();
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(sx, padT);
      ctx.lineTo(sx, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`START ${Math.round(this.startZ)}`, Math.min(W - padR - 64, sx + 4), padT + 12);
      ctx.restore();
    }

    // Axis labels.
    ctx.fillStyle = '#9aa8b6';
    ctx.font = '11px system-ui, sans-serif';
    const hint = this.mode === 'height'
      ? 'Elevation profile (click to add height point · drag pink dots up/down)'
      : 'Elevation profile (click to focus · double-click to add height point · drag pink dots)';
    ctx.fillText(`${hint} · z ${this.z0}..${this.z1} · ${minH.toFixed(1)}m to ${maxH.toFixed(1)}m`, padL, 12);
    ctx.fillText(`${this.z0}`, padL, H - 5);
    const midS = Math.round((this.z0 + this.z1) * 0.5);
    ctx.fillText(`${midS}`, toX(midS) - 12, H - 5);
    ctx.fillText(`${this.z1}`, W - padR - 28, H - 5);
  }

  _profileCoords(ev) {
    const lay = this._profileLayout;
    if (!lay) return null;
    const rect = this._profileCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const tx = clamp((x - lay.padL) / lay.plotW, 0, 1);
    const ty = clamp(1 - (y - lay.padT) / lay.plotH, 0, 1);
    const s = this.z0 + tx * lay.spanZ;
    const worldY = lay.loH + ty * lay.spanH;
    return { x, y, s, worldY };
  }

  _hitProfileHeightHandle(x, y) {
    const lay = this._profileLayout;
    if (!lay) return null;
    for (const hp of this.doc?.height ?? []) {
      const px = lay.toX(hp.s);
      const py = lay.toY(this.shaper.heightAt(hp.s));
      if (Math.hypot(x - px, y - py) <= 10) return hp;
    }
    return null;
  }

  _handleProfileDown(ev) {
    if (ev.button !== 0) return;
    const c = this._profileCoords(ev);
    if (!c) return;

    const hitHp = this._hitProfileHeightHandle(c.x, c.y);
    if (hitHp) {
      ev.preventDefault();
      this.select({ kind: 'height', id: hitHp.id });
      for (const cb of this._selectCbs) cb({ kind: 'height', id: hitHp.id });
      this._profileDrag = { id: hitHp.id, lastPatch: null, moved: false };
      return;
    }

    if (this.mode === 'height') {
      const s = this.zone ? clamp(snap(c.s), this.zone.a + 2, this.zone.b - 2) : snap(c.s);
      const baseH = this.shaper.centreLineAt(s, s, 1)[0].baseH;
      const dy = clamp(snap(c.worldY - baseH, HEIGHT_SNAP), -20, 25);
      for (const cb of this._pickCbs) cb({ mode: 'height', s, dy });
      return;
    }

    this.focusS(c.s, 55);
  }

  _handleProfileMove(ev) {
    const c = this._profileCoords(ev);
    if (!c || !this._profileDrag) return;
    const s = this.zone ? clamp(snap(c.s), this.zone.a + 2, this.zone.b - 2) : snap(c.s);
    const baseH = this.shaper.centreLineAt(s, s, 1)[0].baseH;
    const dy = clamp(snap(c.worldY - baseH, HEIGHT_SNAP), -20, 25);
    const patch = { s, dy };
    if (JSON.stringify(patch) !== JSON.stringify(this._profileDrag.lastPatch)) {
      this._profileDrag.lastPatch = patch;
      this._profileDrag.moved = true;
      for (const cb of this._dragCbs) cb('height', this._profileDrag.id, patch, false);
    }
  }

  _handleProfileDblClick(ev) {
    const c = this._profileCoords(ev);
    if (!c) return;
    if (this._hitProfileHeightHandle(c.x, c.y)) return;
    const s = this.zone ? clamp(snap(c.s), this.zone.a + 2, this.zone.b - 2) : snap(c.s);
    const baseH = this.shaper.centreLineAt(s, s, 1)[0].baseH;
    const dy = clamp(snap(c.worldY - baseH, HEIGHT_SNAP), -20, 25);
    for (const cb of this._pickCbs) cb({ mode: 'height', s, dy });
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this._profileCanvas.removeEventListener('pointerdown', this._onProfileDown);
    this._profileCanvas.removeEventListener('dblclick', this._onProfileDblClick);
    disposeGroup(this._terrainGroup);
    disposeGroup(this._waterGroup);
    disposeGroup(this._blockerGroup);
    disposeGroup(this._trailGroup);
    disposeGroup(this._zoneGroup);
    disposeGroup(this._realGroup);
    disposeGroup(this._mineGroup);
    disposeGroup(this._handleGroup);
    disposeGroup(this._cursorGroup);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
