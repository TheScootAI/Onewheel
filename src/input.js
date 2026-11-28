// Unified rider input: keyboard, gamepad and touch all resolve to
//   thr   -1..1  lean back .. lean forward
//   steer -1..1  carve left .. carve right
// plus camera orbit / zoom deltas and a few one-shot actions.
//
// Gamepad sticks and the two on-screen touch sticks share ONE mapping, in _sticks():
//   left stick    up / down    = speed (lean)     left / right = look around
//   right stick   left / right = steer            up / down    = camera height
// The owner asked for exactly this; tests/input.test.mjs pins it.

import { clamp } from './util.js';

const LOOK_RATE = 2.4; // rad/s of camera orbit at full stick
const PITCH_RATE = 1.8; // rad/s of camera height at full stick
const TOUCH_R = 70; // px of thumb travel for full deflection
const DEADZONE = 0.12;

const deadzone = (v) => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE));
const newTouchStick = () => ({ id: null, x0: 0, y0: 0, x: 0, y: 0, active: false });

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.thr = 0;
    this.steer = 0;
    this.orbitX = 0; // accumulated camera yaw offset request (rad)
    this.orbitY = 0;
    this.zoom = 0;
    this.actions = [];
    // on-screen sticks: [0] under the left thumb, [1] under the right
    this.touchSticks = [newTouchStick(), newTouchStick()];
    this.onTouchStick = null; // (index, stick) => void, for the HUD

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const map = { KeyR: 'respawn', KeyM: 'mute', KeyC: 'camera', KeyP: 'pause', Escape: 'pause', KeyU: 'units', KeyF: 'fps', Enter: 'start', Space: 'start' };
      if (map[e.code]) this.actions.push(map[e.code]);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    // mouse: drag to look around, wheel to zoom
    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return this._touchStart(e);
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return this._touchMove(e);
      if (!dragging) return;
      this.orbitX -= e.movementX * 0.005;
      this.orbitY += e.movementY * 0.004;
    });
    const up = (e) => {
      if (e.pointerType === 'touch') return this._touchEnd(e);
      dragging = false;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      this.zoom += Math.sign(e.deltaY) * 0.6;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _touchStart(e) {
    this.canvas.setPointerCapture(e.pointerId);
    const i = e.clientX < innerWidth * 0.5 ? 0 : 1;
    const t = this.touchSticks[i];
    if (t.id !== null) return;
    Object.assign(t, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: true });
    if (this.onTouchStick) this.onTouchStick(i, t);
  }
  _touchMove(e) {
    const i = this.touchSticks.findIndex((t) => t.id === e.pointerId);
    if (i < 0) return;
    const t = this.touchSticks[i];
    t.x = e.clientX;
    t.y = e.clientY;
    if (this.onTouchStick) this.onTouchStick(i, t);
  }
  _touchEnd(e) {
    const i = this.touchSticks.findIndex((t) => t.id === e.pointerId);
    if (i < 0) return;
    const t = this.touchSticks[i];
    t.id = null;
    t.active = false;
    if (this.onTouchStick) this.onTouchStick(i, t);
  }

  /**
   * The one stick mapping. All four values are -1..1 with right and UP positive.
   * Lean and steer are added to `out`; camera motion goes straight to orbitX / orbitY.
   */
  _sticks(lx, ly, rx, ry, dt, out) {
    out.thr += ly;
    out.steer += rx;
    this.orbitX -= lx * LOOK_RATE * dt; // stick right = look to the right
    this.orbitY += ry * PITCH_RATE * dt; // stick up = camera higher
  }

  /** Call once per frame with the frame time, so stick camera speed does not depend on frame rate. */
  poll(dt = 1 / 60) {
    const k = this.keys;
    const o = { thr: 0, steer: 0 };
    if (k.has('KeyW') || k.has('ArrowUp')) o.thr += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) o.thr -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) o.steer += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) o.steer -= 1;
    // Shift = gentle lean for fine control
    if (k.has('ShiftLeft') || k.has('ShiftRight')) {
      o.thr *= 0.5;
      o.steer *= 0.5;
    }

    // touch: screen y grows downward, so flip it to make up positive
    const [tl, tr] = this.touchSticks;
    const tx = (t) => (t.active ? clamp((t.x - t.x0) / TOUCH_R, -1, 1) : 0);
    const ty = (t) => (t.active ? clamp(-(t.y - t.y0) / TOUCH_R, -1, 1) : 0);
    this._sticks(tx(tl), ty(tl), tx(tr), ty(tr), dt, o);

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      // standard layout: axes 0,1 = left stick, 2,3 = right stick, y grows downward
      const ax = (i) => deadzone(gp.axes[i] || 0);
      this._sticks(ax(0), -ax(1), ax(2), -ax(3), dt, o);
      // triggers as throttle / brake too
      const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
      const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
      o.thr += rt - lt;
      const pressed = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      const edge = (i, name) => {
        const key = 'gp' + i;
        if (pressed(i) && !this[key]) this.actions.push(name);
        this[key] = pressed(i);
      };
      edge(0, 'start');
      edge(3, 'respawn');
      edge(9, 'pause');
      break;
    }
    this.thr = clamp(o.thr, -1, 1);
    this.steer = clamp(o.steer, -1, 1);
  }

  takeActions() {
    const a = this.actions;
    this.actions = [];
    return a;
  }
}
