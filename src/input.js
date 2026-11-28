// Unified rider input: keyboard, gamepad and touch all resolve to
//   thr   -1..1  lean back .. lean forward
//   steer -1..1  carve left .. carve right
// plus camera orbit / zoom deltas and a few one-shot actions.

import { clamp } from './util.js';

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
    this.touch = { id: null, x0: 0, y0: 0, x: 0, y: 0, active: false };
    this.camTouch = { id: null, x: 0, y: 0 };
    this.onTouchStick = null;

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
    if (e.clientX < innerWidth * 0.5 && this.touch.id === null) {
      Object.assign(this.touch, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: true });
    } else if (this.camTouch.id === null) {
      Object.assign(this.camTouch, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
    if (this.onTouchStick) this.onTouchStick(this.touch);
  }
  _touchMove(e) {
    if (e.pointerId === this.touch.id) {
      this.touch.x = e.clientX;
      this.touch.y = e.clientY;
      if (this.onTouchStick) this.onTouchStick(this.touch);
    } else if (e.pointerId === this.camTouch.id) {
      this.orbitX -= (e.clientX - this.camTouch.x) * 0.006;
      this.orbitY += (e.clientY - this.camTouch.y) * 0.005;
      this.camTouch.x = e.clientX;
      this.camTouch.y = e.clientY;
    }
  }
  _touchEnd(e) {
    if (e.pointerId === this.touch.id) {
      this.touch.id = null;
      this.touch.active = false;
      if (this.onTouchStick) this.onTouchStick(this.touch);
    } else if (e.pointerId === this.camTouch.id) this.camTouch.id = null;
  }

  /** Call once per frame. */
  poll() {
    const k = this.keys;
    let thr = 0;
    let steer = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) thr += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) thr -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) steer += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) steer -= 1;
    // Shift = gentle lean for fine control
    if (k.has('ShiftLeft') || k.has('ShiftRight')) {
      thr *= 0.5;
      steer *= 0.5;
    }

    if (this.touch.active) {
      const R = 70;
      steer += clamp((this.touch.x - this.touch.x0) / R, -1, 1);
      thr += clamp(-(this.touch.y - this.touch.y0) / R, -1, 1);
    }

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
      // left stick: up / down = speed, left / right = look around
      // right stick: left / right = steer, up / down = camera height
      thr += -dz(gp.axes[1] || 0);
      steer += dz(gp.axes[2] || 0);
      // triggers as throttle / brake too
      const rt = gp.buttons[7] ? gp.buttons[7].value : 0;
      const lt = gp.buttons[6] ? gp.buttons[6].value : 0;
      thr += rt - lt;
      this.orbitX -= dz(gp.axes[0] || 0) * 0.04;
      this.orbitY += dz(gp.axes[3] || 0) * 0.03;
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
    this.thr = clamp(thr, -1, 1);
    this.steer = clamp(steer, -1, 1);
  }

  takeActions() {
    const a = this.actions;
    this.actions = [];
    return a;
  }
}
