// The board's headlight (docs/features/headlight.md): the beam points the way the board travels,
// forward and riding switch, at any heading, and off is intensity 0 with the light still there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addHeadlight, aimHeadlight } from '../src/rider/board.js';
import { TIME_PRESETS } from '../src/timeofday.js';

function rig() {
  const board = new THREE.Group();
  const tilt = new THREE.Group();
  board.add(tilt);
  board.userData.tilt = tilt;
  return { board, h: addHeadlight(board, TIME_PRESETS.sunset.headlight) };
}

test('the beam points the way of travel (yaw as poseBoard sets it; switch points it back)', () => {
  const { board, h } = rig();
  for (const yaw of [0, 0.3, -1.2, 2.8]) {
    for (const sign of [1, -1]) {
      board.rotation.y = yaw;
      aimHeadlight(h, sign, 1);
      board.updateMatrixWorld(true);
      const p = h.light.getWorldPosition(new THREE.Vector3());
      const d = h.light.target.getWorldPosition(new THREE.Vector3()).sub(p);
      const n = Math.hypot(d.x, d.z);
      // travel: (sin yaw, cos yaw) times travelSign, as main.js gives the ambulance and the foliage push
      assert.ok(Math.abs(d.x / n - Math.sin(yaw) * sign) < 1e-6 && Math.abs(d.z / n - Math.cos(yaw) * sign) < 1e-6, `yaw ${yaw} sign ${sign}`);
      assert.ok(d.y < 0, 'aimed down at the ground ahead');
      // the lamp is at the leading end of the board
      const lamp = p.sub(board.position);
      assert.ok(lamp.x * Math.sin(yaw) * sign + lamp.z * Math.cos(yaw) * sign > 0.3, 'at the leading end');
    }
  }
});

test('off is intensity 0, never removed (a light is baked into every program)', () => {
  const { board, h } = rig();
  aimHeadlight(h, 1, 0);
  assert.equal(h.light.intensity, 0);
  assert.equal(h.light.parent, board.userData.tilt);
  assert.equal(h.light.visible, true);
  assert.equal(h.light.castShadow, false);
  aimHeadlight(h, 1, 1);
  assert.equal(h.light.intensity, TIME_PRESETS.sunset.headlight.intensity);
});
