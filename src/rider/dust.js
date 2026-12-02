// Dust kicked up by the tyre: a small pool of soft point sprites that puff out behind
// the contact patch when accelerating, carving, landing or ploughing through duff.

import * as THREE from 'three';
import { OBJECTS } from '../timeofday.js';

const MAX = 90;

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (OBJECTS) {
    // the storybook style: a puff is a dab of pale paint with an edge, not a soft glow
    grad.addColorStop(0, 'rgba(255,255,255,0.78)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.7)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Dust {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX).fill(1);
    this.next = 0;
    this.emit = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.42, map: puffTexture(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, tone) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = this.maxLife[i] = 0.5 + Math.random() * 0.6;
    this.col[i * 4] = (OBJECTS ? 0.86 : 0.5) * tone; // (the storybook's dust is the tread's pale sand)
    this.col[i * 4 + 1] = (OBJECTS ? 0.72 : 0.42) * tone;
    this.col[i * 4 + 2] = (OBJECTS ? 0.5 : 0.3) * tone;
  }

  update(sim, dt) {
    const speed = Math.abs(sim.v);
    if (sim.grounded && !sim.crashed && speed > 1.5) {
      const effort = Math.abs(sim.accel) * 0.5 + Math.abs(sim.latAccel) * 0.6 + (1 - sim.onTrail) * 4 + sim.landing * 30;
      this.emit += dt * Math.min(60, effort * speed * 0.6);
      const sn = Math.sin(sim.yaw);
      const cs = Math.cos(sim.yaw);
      const dir = Math.sign(sim.v);
      while (this.emit >= 1) {
        this.emit -= 1;
        const side = (Math.random() - 0.5) * 0.18;
        this.spawn(
          sim.x - sn * 0.12 * dir + cs * side,
          sim.y + 0.04,
          sim.z - cs * 0.12 * dir - sn * side,
          -sn * dir * speed * 0.12 + (Math.random() - 0.5) * 0.6 - cs * sim.latAccel * 0.05,
          0.35 + Math.random() * 0.5,
          -cs * dir * speed * 0.12 + (Math.random() - 0.5) * 0.6 + sn * sim.latAccel * 0.05,
          0.75 + Math.random() * 0.5,
        );
      }
    }
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.col[i * 4 + 3] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const drag = Math.exp(-2.5 * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + 0.15 * dt;
      this.vel[i * 3 + 2] *= drag;
      this.col[i * 4 + 3] = 0.34 * k * Math.min(1, (1 - k) * 6);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
