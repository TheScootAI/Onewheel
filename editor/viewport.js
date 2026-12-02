// three.js: scene, camera, OrbitControls, drawing the trail and the features. DOM allowed.
// Imports: 'three' and 'three/addons/controls/OrbitControls.js' (already installed, no new dependency).
// Ground comes from the REAL world: sample groundHeight() on a coarse 2 to 4 m grid in a ~60 m wide strip
// around the centre line and rebuild when the z window moves. Never invent ground.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  TRAIL_HALF_WIDTH,
  centreLine,
  groundHeight,
  nearestTrail,
  sideToSign,
  surfaceHeight,
  trailDX,
  trailHeight,
  trailPoint,
  trailX,
} from './world.js';

// Terrain strip dimensions around the centre line (handoff section 5 step 2: ~60 m wide, 2 to 4 m grid).
const STRIP_HALF_WIDTH = 30; // m each side of trailX(z) -> 60 m total strip
const X_STEP = 2; // m across the trail
const SNAP_STEP = 0.5; // m grid snap for dragging markers along the trail (handoff step 4)

// Distinct muted palette for read-only real game features.
const REAL_COLORS = {
  berm: 0xd98a3c,
  pump: 0xc270d6,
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
};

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
    this.real = [];
    this.mine = [];
    this.selectedId = null;
    this.showReal = true;
    this.showRealLabels = true;
    this.isTopDown = false;
    this._savedPersp = null;
    this._disposed = false;

    this._pickCbs = [];
    this._dragCbs = [];
    this._hoverCbs = [];
    this._selectCbs = [];

    // DOM layout inside #view: 3D canvas host + bottom side-profile canvas.
    this.container.innerHTML = '';
    this._canvasWrap = document.createElement('div');
    this._canvasWrap.className = 'vp-3d';
    this._profileWrap = document.createElement('div');
    this._profileWrap.className = 'vp-profile';
    this._profileCanvas = document.createElement('canvas');
    this._profileWrap.appendChild(this._profileCanvas);
    this._hudBadge = document.createElement('div');
    this._hudBadge.className = 'vp-badge';
    this._hudBadge.textContent = '3D Orbit · T: top-down · F: frame';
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
    this._trailGroup = new THREE.Group();
    this._zoneGroup = new THREE.Group();
    this._realGroup = new THREE.Group();
    this._mineGroup = new THREE.Group();
    this._cursorGroup = new THREE.Group();
    this.scene.add(
      this._terrainGroup,
      this._trailGroup,
      this._zoneGroup,
      this._realGroup,
      this._mineGroup,
      this._cursorGroup,
    );

    // Subtle trail cursor ring shown when hovering the trail.
    const ringGeo = new THREE.RingGeometry(0.65, 0.95, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this._cursorMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    );
    this._cursorMesh.visible = false;
    this._cursorGroup.add(this._cursorMesh);

    this._terrainMesh = null;
    this._mineMeshes = new Map();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._dragging = null;
    this._pointerDownPos = null;
    this._profilePts = [];
    this._profileBounds = { minH: 0, maxH: 10 };

    // Bind input & resize events.
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onProfileClick = this._handleProfileClick.bind(this);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this._profileCanvas.addEventListener('click', this._onProfileClick);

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

  _resize() {
    if (this._disposed) return;
    const w = Math.max(1, this._canvasWrap.clientWidth);
    const h = Math.max(1, this._canvasWrap.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this._drawProfile();
  }

  /** Set the visible world z range [z0, z1], rebuilding terrain & trail meshes from land.js. */
  setRange(z0, z1, refitCamera = false) {
    const a = Math.min(z0, z1);
    const b = Math.max(z0, z1);
    const changed = a !== this.z0 || b !== this.z1 || !this._terrainMesh;
    this.z0 = a;
    this.z1 = b;
    if (changed) {
      this._buildTerrain();
      this._buildTrailLine();
      this._drawProfile();
      if (refitCamera || !this._hasFramedOnce) {
        this._hasFramedOnce = true;
        this.frameRange();
      }
    }
  }

  /** Set the authored section zone { a, b } to render start/end gate markers. */
  setZone(zone) {
    this.zone = zone ? { a: zone.a, b: zone.b } : null;
    this._buildZoneGates();
    this._drawProfile();
  }

  /** Set both real game features and user-authored section features. */
  setFeatures(real = [], mine = []) {
    this.real = real;
    this.mine = mine;
    this._buildRealMarkers();
    this._buildMineMarkers();
    this._drawProfile();
  }

  /** Toggle visibility of real game feature markers. */
  setShowReal(show) {
    this.showReal = !!show;
    this._realGroup.visible = this.showReal;
    this._drawProfile();
  }

  /** Highlight a selected section feature id (or null). */
  select(id) {
    this.selectedId = id ?? null;
    for (const [fid, entry] of this._mineMeshes.entries()) {
      const sel = fid === this.selectedId;
      entry.ring.visible = sel;
      entry.mesh.scale.setScalar(sel ? 1.25 : 1.0);
    }
    this._drawProfile();
  }

  /** Toggle top-down view (key T). */
  toggleTopDown() {
    this.isTopDown = !this.isTopDown;
    const t = this.controls.target.clone();
    if (this.isTopDown) {
      this._savedPersp = { pos: this.camera.position.clone(), target: t.clone() };
      const span = Math.max(40, Math.min(400, (this.z1 - this.z0) * 0.55));
      // Offset -0.1 m in z so screen UP is +z and screen LEFT is +x (matching physics.js).
      this.camera.position.set(t.x, t.y + span, t.z - 0.1);
      this.controls.enableRotate = false;
      this._hudBadge.textContent = 'Top-Down · T: 3D orbit · F: frame';
    } else {
      this.controls.enableRotate = true;
      if (this._savedPersp) {
        this.camera.position.copy(this._savedPersp.pos);
        this.controls.target.copy(this._savedPersp.target);
      } else {
        this.camera.position.set(t.x - 45, t.y + 45, t.z - 65);
      }
      this._hudBadge.textContent = '3D Orbit · T: top-down · F: frame';
    }
    this.controls.update();
    return this.isTopDown;
  }

  /** Frame the currently selected feature (or whole z range if none selected; key F). */
  frameSelection() {
    const feat = this.mine.find((f) => f.id === this.selectedId);
    if (feat) {
      this.focusS(feat.s, 36);
    } else {
      this.frameRange();
    }
  }

  /** Frame the current z0..z1 window. */
  frameRange() {
    const midS = (this.z0 + this.z1) * 0.5;
    const span = Math.max(60, this.z1 - this.z0);
    this.focusS(midS, Math.min(550, span * 0.65));
  }

  /** Move camera target to trail position `s` at viewing distance `dist`. */
  focusS(s, dist = 60) {
    const p = trailPoint(s, 0);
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
    this._terrainMesh = null;

    const span = Math.max(10, this.z1 - this.z0);
    // Keep grid coarse (2 to 4 m) so rebuilding stays fast even on multi-km windows.
    const zStep = span > 1800 ? 4 : span > 900 ? 3 : 2;
    const nz = Math.max(2, Math.ceil(span / zStep) + 1);
    const nx = Math.round((STRIP_HALF_WIDTH * 2) / X_STEP) + 1;

    const positions = new Float32Array(nz * nx * 3);
    const colors = new Float32Array(nz * nx * 3);
    const col = new THREE.Color();
    const out = {};

    let minH = Infinity;
    let maxH = -Infinity;
    const heights = new Float32Array(nz * nx);

    for (let iz = 0; iz < nz; iz++) {
      const z = iz === nz - 1 ? this.z1 : this.z0 + iz * zStep;
      const cx = trailX(z);
      const dx = trailDX(z);
      const inv = 1 / Math.sqrt(1 + dx * dx);
      const th = trailHeight(z);

      for (let ix = 0; ix < nx; ix++) {
        const lat = -STRIP_HALF_WIDTH + ix * X_STEP;
        // Sample along perpendicular to the trail so the 60 m strip hugs switchbacks & curves.
        const x = cx + inv * lat;
        const wz = z - dx * inv * lat;
        const y = groundHeight(x, wz, out);
        const idx = iz * nx + ix;
        heights[idx] = y;
        if (y < minH) minH = y;
        if (y > maxH) maxH = y;

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;

        // Colour vertices by lateral distance to the tread so the trail reads at a glance.
        const ad = Math.abs(lat);
        if (ad <= TRAIL_HALF_WIDTH + 0.35) {
          col.setHex(0xc9a87a); // packed dirt tread
        } else if (ad <= 3.2 && y - th > 0.25) {
          col.setHex(0xb8864c); // berm bank
        } else if (ad <= 2.4) {
          col.setHex(0x6e5d47); // trail shoulder
        } else {
          // Forest floor slightly brightened with elevation
          col.setRGB(0.21, 0.31, 0.22);
        }
        colors[idx * 3] = col.r;
        colors[idx * 3 + 1] = col.g;
        colors[idx * 3 + 2] = col.b;
      }
    }

    // Subtle elevation tinting on forest floor so ridges and gullies read even from top-down.
    const hSpan = Math.max(1, maxH - minH);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const lat = Math.abs(-STRIP_HALF_WIDTH + ix * X_STEP);
        if (lat > 2.4) {
          const idx = iz * nx + ix;
          const t = (heights[idx] - minH) / hSpan;
          colors[idx * 3] = 0.17 + t * 0.14;
          colors[idx * 3 + 1] = 0.25 + t * 0.19;
          colors[idx * 3 + 2] = 0.18 + t * 0.11;
        }
      }
    }

    const indices = [];
    for (let iz = 0; iz < nz - 1; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = iz * nx + ix;
        const b = a + 1;
        const c = (iz + 1) * nx + ix;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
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
  }

  _buildTrailLine() {
    disposeGroup(this._trailGroup);
    const pts = centreLine(this.z0, this.z1, 2);
    this._profilePts = pts;

    let minH = Infinity;
    let maxH = -Infinity;
    const centerVerts = [];
    const leftVerts = [];
    const rightVerts = [];

    for (const p of pts) {
      if (p.h < minH) minH = p.h;
      if (p.h > maxH) maxH = p.h;
      const sy = surfaceHeight(p.x, p.z) + 0.14;
      centerVerts.push(p.x, sy, p.z);

      const inv = 1 / Math.sqrt(1 + p.dx * p.dx);
      const lx = p.x + inv * TRAIL_HALF_WIDTH;
      const lz = p.z - p.dx * inv * TRAIL_HALF_WIDTH;
      const rx = p.x - inv * TRAIL_HALF_WIDTH;
      const rz = p.z + p.dx * inv * TRAIL_HALF_WIDTH;
      leftVerts.push(lx, surfaceHeight(lx, lz) + 0.09, lz);
      rightVerts.push(rx, surfaceHeight(rx, rz) + 0.09, rz);
    }
    this._profileBounds = { minH, maxH };

    const addLine = (verts, color, opacity = 1) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const m = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
      this._trailGroup.add(new THREE.Line(g, m));
    };

    addLine(centerVerts, 0xffe082, 0.95);
    addLine(leftVerts, 0xd8c3a5, 0.45);
    addLine(rightVerts, 0xd8c3a5, 0.45);
  }

  _buildZoneGates() {
    disposeGroup(this._zoneGroup);
    if (!this.zone) return;
    const drawGate = (s, color, tag) => {
      if (s < this.z0 - 50 || s > this.z1 + 50) return;
      const pL = trailPoint(s, 2.2);
      const pR = trailPoint(s, -2.2);
      const postGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8);
      const mat = new THREE.MeshLambertMaterial({ color });
      for (const p of [pL, pR]) {
        const post = new THREE.Mesh(postGeo, mat);
        post.position.set(p.x, p.y + 1.6, p.z);
        this._zoneGroup.add(post);
      }
      const mid = trailPoint(s, 0);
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
  }

  _buildRealMarkers() {
    disposeGroup(this._realGroup);
    this._realGroup.visible = this.showReal;
    if (!this.real.length) return;

    const smallGeo = new THREE.SphereGeometry(0.45, 8, 8);
    const dotGeo = new THREE.BoxGeometry(0.35, 0.25, 0.35);

    for (const f of this.real) {
      if (f.s < this.z0 || f.s > this.z1) continue;
      const color = REAL_COLORS[f.kind] ?? 0x9aa8b6;
      const lateral = f.side ? sideToSign(f.side) * 2.1 : 0;
      const p = trailPoint(f.s, lateral);

      if (f.kind === 'obstacle') {
        // Keep rocks/roots compact and unlabelled so they do not overwhelm the scene.
        const m = new THREE.Mesh(dotGeo, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.65 }));
        m.position.set(p.x, p.y + 0.18, p.z);
        this._realGroup.add(m);
        continue;
      }

      const mat = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.8 });
      const marker = new THREE.Mesh(smallGeo, mat);
      marker.position.set(p.x, p.y + 0.85, p.z);
      this._realGroup.add(marker);

      // Subtle vertical pin to the ground.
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

  _featureLateral(f) {
    if (typeof f.offset === 'number') return f.offset;
    if (f.side === 'left' || f.side === 'right') {
      const dist = f.kind === 'berm' ? 2.4 : f.kind === 'sign' ? 1.8 : 1.6;
      return sideToSign(f.side) * dist;
    }
    return 0;
  }

  _buildMineMarkers() {
    disposeGroup(this._mineGroup);
    this._mineMeshes.clear();

    for (const f of this.mine) {
      const color = SECTION_COLORS[f.kind] ?? 0xffffff;
      const lat = this._featureLateral(f);
      const p = trailPoint(f.s, lat);

      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = p.yaw;

      // Distinct shapes per feature category so section features pop immediately against real markers.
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
        geo = new THREE.BoxGeometry(0.65, 0.45, 5.5);
        yOff = 0.35;
      } else if (f.kind === 'sign') {
        geo = new THREE.CylinderGeometry(0.18, 0.18, 2.4, 8);
        yOff = 1.2;
      } else {
        // rock, root, kicker, boulder: bright faceted octahedron / cone beacon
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
      mesh.userData = { featureId: f.id };
      group.add(mesh);

      // Selection halo ring around the base.
      const ringGeo = new THREE.RingGeometry(1.15, 1.55, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      );
      ring.position.y = 0.22;
      ring.visible = f.id === this.selectedId;
      group.add(ring);

      if (f.id === this.selectedId) mesh.scale.setScalar(1.25);

      const tag = makeLabelSprite(`${f.id} · ${f.kind} (${f.s.toFixed(1)})`, 'rgba(15,23,42,0.92)', '#ffffff', 0.88);
      tag.position.set(0, Math.max(2.4, yOff + 1.5), 0);
      group.add(tag);

      this._mineGroup.add(group);
      this._mineMeshes.set(f.id, { group, mesh, ring });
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
    nearestTrail(pt.x, pt.z, nt);
    const snappedS = Math.round(nt.s / SNAP_STEP) * SNAP_STEP;
    return { point: pt, s: snappedS, rawS: nt.s, d: nt.d };
  }

  _raycastMine() {
    const targets = [];
    for (const entry of this._mineMeshes.values()) targets.push(entry.mesh);
    if (!targets.length) return null;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObjects(targets, false);
    if (!hits.length) return null;
    return hits[0].object.userData.featureId ?? null;
  }

  _handlePointerDown(ev) {
    if (ev.button !== 0) return;
    this._updatePointer(ev);
    this._pointerDownPos = { x: ev.clientX, y: ev.clientY };

    const hitId = this._raycastMine();
    if (hitId) {
      const feat = this.mine.find((f) => f.id === hitId);
      this.select(hitId);
      for (const cb of this._selectCbs) cb(hitId);
      if (feat) {
        this._dragging = { id: hitId, startS: feat.s, lastS: feat.s, moved: false };
        this.controls.enabled = false;
      }
    }
  }

  _handlePointerMove(ev) {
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
    const hit = this._raycastTerrain();

    if (this._dragging && hit) {
      const newS = hit.s;
      if (newS !== this._dragging.lastS) {
        this._dragging.lastS = newS;
        this._dragging.moved = true;
        // Live visual preview of the dragged marker snapped to 0.5 m on the centre line.
        const feat = this.mine.find((f) => f.id === this._dragging.id);
        const entry = this._mineMeshes.get(this._dragging.id);
        if (feat && entry) {
          const p = trailPoint(newS, this._featureLateral(feat));
          entry.group.position.set(p.x, p.y, p.z);
          entry.group.rotation.y = p.yaw;
        }
        for (const cb of this._dragCbs) cb(this._dragging.id, newS, false);
      }
    }

    if (hit) {
      const onTrail = Math.abs(hit.d) <= 6;
      const p = trailPoint(hit.s, 0);
      this._cursorMesh.position.set(p.x, p.y + 0.16, p.z);
      this._cursorMesh.visible = onTrail;
      for (const cb of this._hoverCbs) cb({ s: hit.s, d: hit.d, onTrail });
    } else {
      this._cursorMesh.visible = false;
      for (const cb of this._hoverCbs) cb(null);
    }
  }

  _handlePointerUp(ev) {
    if (this._dragging) {
      const { id, startS, lastS, moved } = this._dragging;
      this._dragging = null;
      this.controls.enabled = true;
      if (moved && lastS !== startS) {
        for (const cb of this._dragCbs) cb(id, lastS, true);
      }
      this._pointerDownPos = null;
      return;
    }

    if (!this._pointerDownPos || ev.button !== 0) return;
    const dist = Math.hypot(ev.clientX - this._pointerDownPos.x, ev.clientY - this._pointerDownPos.y);
    this._pointerDownPos = null;
    // Ignore orbit drags; only treat clean clicks (< 5 px movement) as trail picks.
    if (dist > 5) return;

    this._updatePointer(ev);
    if (this._raycastMine()) return;
    const hit = this._raycastTerrain();
    if (hit && Math.abs(hit.d) <= 6) {
      for (const cb of this._pickCbs) cb({ s: hit.s, d: hit.d });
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

    const padL = 44;
    const padR = 14;
    const padT = 18;
    const padB = 22;
    const plotW = Math.max(1, W - padL - padR);
    const plotH = Math.max(1, H - padT - padB);

    const spanZ = Math.max(1, this.z1 - this.z0);
    const { minH, maxH } = this._profileBounds;
    const hMargin = Math.max(1, (maxH - minH) * 0.12);
    const loH = minH - hMargin;
    const hiH = maxH + hMargin;
    const spanH = Math.max(1, hiH - loH);

    const toX = (s) => padL + ((s - this.z0) / spanZ) * plotW;
    const toY = (y) => padT + (1 - (y - loH) / spanH) * plotH;

    // Zone highlight band in the profile.
    if (this.zone) {
      const za = Math.max(this.z0, this.zone.a);
      const zb = Math.min(this.z1, this.zone.b);
      if (zb > za) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
        ctx.fillRect(toX(za), padT, toX(zb) - toX(za), plotH);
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

    // Fill under elevation curve.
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

    // Trail height line.
    ctx.strokeStyle = '#e8c484';
    ctx.lineWidth = 1.8;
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
        const py = toY(trailHeight(f.s));
        ctx.fillStyle = '#' + (REAL_COLORS[f.kind] ?? 0x9aa8b6).toString(16).padStart(6, '0');
        ctx.fillRect(px - 1.5, py - 5, 3, 5);
      }
    }

    // Authored section feature dots.
    for (const f of this.mine) {
      if (f.s < this.z0 || f.s > this.z1) continue;
      const px = toX(f.s);
      const py = toY(trailHeight(f.s));
      const sel = f.id === this.selectedId;
      ctx.fillStyle = '#' + (SECTION_COLORS[f.kind] ?? 0xffffff).toString(16).padStart(6, '0');
      ctx.beginPath();
      ctx.arc(px, py, sel ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Axis labels.
    ctx.fillStyle = '#9aa8b6';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`Elevation profile (click to focus) · z ${this.z0}..${this.z1} · ${minH.toFixed(1)}m to ${maxH.toFixed(1)}m`, padL, 12);
    ctx.fillText(`${this.z0}`, padL, H - 6);
    const midS = Math.round((this.z0 + this.z1) * 0.5);
    ctx.fillText(`${midS}`, toX(midS) - 12, H - 6);
    ctx.fillText(`${this.z1}`, W - padR - 28, H - 6);
  }

  _handleProfileClick(ev) {
    const rect = this._profileCanvas.getBoundingClientRect();
    const padL = 44;
    const padR = 14;
    const plotW = Math.max(1, rect.width - padL - padR);
    const t = Math.min(1, Math.max(0, (ev.clientX - rect.left - padL) / plotW));
    const s = this.z0 + t * (this.z1 - this.z0);
    this.focusS(s, 55);
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this._profileCanvas.removeEventListener('click', this._onProfileClick);
    disposeGroup(this._terrainGroup);
    disposeGroup(this._trailGroup);
    disposeGroup(this._zoneGroup);
    disposeGroup(this._realGroup);
    disposeGroup(this._mineGroup);
    disposeGroup(this._cursorGroup);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
