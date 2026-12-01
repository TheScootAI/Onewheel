// VR diorama (PROTOTYPE, branch claude/vr-diorama): the Quest shows the ride as a miniature on a
// table. The headset's camera hangs from a "dolly" scaled up SCALE times (three.js WebXR multiplies
// the eyes' poses by the parent's matrix, so the eye spacing grows too and the world reads as a
// model). The dolly follows the rider, so the rider stays at the table's centre and the world slides
// under them; it also turns slowly so the rider heads away from the viewer (?vrturn=0: it does not).
// Four global clipping planes cut the world to a square table (?vrclip=0: no cut).
// The Quest's controllers become one "standard" gamepad (pad()) so input.js's one stick mapping holds:
// left stick speed, right stick steer, right trigger or A jump. Squeeze: left zooms out, right in.
// ?vrsim draws the same view on a flat screen (head at a fixed spot) so it can be screenshot here.
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { shared } from './world/env.js';

const SCALE = 25; // 1 m of table is this many metres of world (?vrscale=)
const SPOT = new THREE.Vector3(0, 0.8, -1.0); // where the rider stands, in the room (m; floor at 0, viewer at the origin)
const HALF = 1.0; // half the table's width, in the room (m)
const SIM_HEAD = new THREE.Vector3(0, 1.6, 0); // ?vrsim: the head
const TURN_RATE = 0.6; // 1/s: how fast the table turns to keep the rider heading away
const UP = new THREE.Vector3(0, 1, 0);

const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NOBUTTON = { pressed: false, touched: false, value: 0 };

export class VrDiorama {
  constructor(renderer, scene, params) {
    this.renderer = renderer;
    this.sim = params.has('vrsim');
    this.scale = +params.get('vrscale') || SCALE;
    this.turn = params.get('vrturn') !== '0';
    this.clip = params.get('vrclip') !== '0';
    this.cut = params.get('vrcut') !== '0';
    renderer.xr.enabled = true;
    renderer.xr.setFramebufferScaleFactor(+params.get('vrres') || 0.85);
    renderer.xr.setFoveation(1);
    this.dolly = new THREE.Group();
    this.dolly.name = 'vr-dolly';
    scene.add(this.dolly);
    this.cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 200);
    this.dolly.add(this.cam);
    this.planes = [0, 1, 2, 3].map(() => new THREE.Plane());
    this.yaw = null;
    this.y = null;
    this.zoomIn = 0;
    this.zoomOut = 0;
    this._head = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._panel();
    if (navigator.xr) {
      const btn = VRButton.createButton(renderer, { optionalFeatures: ['local-floor'] });
      btn.style.zIndex = '60';
      document.body.appendChild(btn);
    }
  }

  get on() {
    return this.renderer.xr.isPresenting;
  }
  get active() {
    return this.on || this.sim;
  }

  /** The Quest controllers as one standard-layout gamepad (null outside VR). */
  pad() {
    const s = this.renderer.xr.getSession();
    if (!s) return null;
    let L = null;
    let R = null;
    for (const src of s.inputSources) {
      if (!src.gamepad) continue;
      if (src.handedness === 'left') L = src.gamepad;
      else R = src.gamepad;
    }
    if (!L && !R) return null;
    // xr-standard: buttons 0 trigger, 1 squeeze, 3 stick press, 4 A / X, 5 B / Y; axes 2, 3 the stick
    const b = (g, i) => (g && g.buttons[i]) || NOBUTTON;
    const ax = (g, i) => (g && g.axes[i]) || 0;
    const buttons = Array.from({ length: 17 }, () => NOBUTTON);
    buttons[0] = b(R, 4); // A: jump
    buttons[1] = b(R, 5); // B
    buttons[2] = b(L, 4); // X
    buttons[3] = b(L, 5); // Y
    buttons[6] = b(L, 0); // left trigger
    buttons[7] = b(R, 0); // right trigger: jump
    this.zoomOut = b(L, 1).value;
    this.zoomIn = b(R, 1).value;
    return {
      id: 'Meta Quest Touch (xr-standard)',
      connected: true,
      mapping: 'standard',
      axes: [ax(L, 2), ax(L, 3), ax(R, 2), ax(R, 3)],
      buttons,
      hapticActuators: R && R.hapticActuators,
      vibrationActuator: null,
    };
  }

  /** Place the table round the rider; aim `camera` (the one the world streams and culls for) at what the viewer sees. */
  update(sim, health, dt, camera) {
    const r = this.renderer;
    if (!this.active) {
      if (r.clippingPlanes.length) r.clippingPlanes = [];
      shared.uCutSize.value.set(0, 0);
      this.yaw = null;
      return;
    }
    const S = (this.scale *= Math.exp((this.zoomOut - this.zoomIn) * 0.8 * dt));
    this.scale = Math.min(200, Math.max(8, this.scale));
    // the way of travel; the table turns slowly so it points away from the viewer
    const travel = sim.yaw + (sim.travelSign < 0 ? Math.PI : 0);
    if (this.yaw === null) this.yaw = travel;
    else if (this.turn && Math.abs(sim.v) > 0.5) this.yaw = wrap(this.yaw + wrap(travel - this.yaw) * (1 - Math.exp(-TURN_RATE * dt)));
    this.y = this.y === null ? sim.y : damp(this.y, sim.y, 2, dt); // bumps do not shake the table
    const theta = this.yaw + Math.PI; // the room's -z (ahead of the viewer) is the world's way of travel
    const d = this.dolly;
    d.quaternion.setFromAxisAngle(UP, theta);
    d.scale.setScalar(S);
    const R = new THREE.Vector3(sim.x, this.y, sim.z);
    d.position.copy(R).sub(SPOT.clone().multiplyScalar(S).applyQuaternion(d.quaternion));
    d.updateMatrixWorld(true);

    // trees between the viewer and the rider shrink away (trees.js CUT_GLSL); ?vrcut=0 keeps them
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(d.quaternion);
    shared.uCut.value.set(R.x, R.z, back.x, back.z);
    if (this.cut) shared.uCutSize.value.set(1.3 * S, 0.45 * S);
    // the table's edges: keep what is within HALF (room metres) of the rider along the table's two axes
    if (this.clip) {
      const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(d.quaternion);
      const az = new THREE.Vector3(0, 0, 1).applyQuaternion(d.quaternion);
      const h = HALF * S;
      [ax, ax.clone().negate(), az, az.clone().negate()].forEach((n, i) => {
        this.planes[i].setFromNormalAndCoplanarPoint(n, R.clone().addScaledVector(n, -h));
      });
      r.clippingPlanes = this.planes;
    } else if (r.clippingPlanes.length) r.clippingPlanes = [];

    // the head in the world: last frame's headset pose, or ?vrsim's fixed one
    let src;
    if (this.on) src = r.xr.getCamera();
    else {
      this.cam.aspect = innerWidth / innerHeight;
      this.cam.updateProjectionMatrix();
      this.cam.position.copy(SIM_HEAD);
      this.cam.updateMatrixWorld(true);
      this.cam.lookAt(R);
      this.cam.updateMatrixWorld(true);
      src = this.cam;
    }
    src.matrixWorld.decompose(this._head, this._q, this._s);
    camera.position.copy(this._head);
    camera.quaternion.copy(this._q);
    camera.fov = 110; // (wide: the world culls for everything the two eyes and a turned head may see)
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    this._text(sim, health, dt);
  }

  render(scene) {
    this.renderer.render(scene, this.cam);
  }

  // a small readout floating over the near edge of the table (the DOM HUD does not show in a headset)
  _panel() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    this.ctx = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, fog: false, toneMapped: false });
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.075), m);
    this.panel.renderOrder = 999;
    this.panel.frustumCulled = false;
    this.panel.position.set(0, 0.98, -0.32);
    this.panel.rotation.x = -0.6;
    this.dolly.add(this.panel);
    this.textWait = 0;
  }
  _text(sim, health, dt) {
    // (a child of the dolly: its size is in room metres; undo the scale for nothing, the dolly's scale is the point)
    if ((this.textWait -= dt) > 0) return;
    this.textWait = 0.2;
    const g = this.ctx;
    g.clearRect(0, 0, 512, 96);
    g.fillStyle = 'rgba(10,14,12,0.6)';
    g.beginPath();
    g.roundRect(0, 0, 512, 96, 24);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 54px system-ui, sans-serif';
    g.textBaseline = 'middle';
    const mph = (Math.abs(sim.v) / 0.44704).toFixed(1);
    const hp = health && typeof health.value === 'number' ? `   ♥ ${Math.round(health.value)}` : '';
    g.fillText(`${mph} mph   ⚡${Math.round(sim.battery * 100)}%${hp}`, 26, 50);
    this.tex.needsUpdate = true;
  }
}
