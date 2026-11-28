// The stick layout the owner asked for, pinned for gamepad and touch alike:
//   left stick    up / down    = speed            left / right = look around
//   right stick   left / right = steer            up / down    = camera height
// input.js only needs a few browser globals, faked here.

import test from 'node:test';
import assert from 'node:assert/strict';

let pads = [];
globalThis.addEventListener = () => {};
globalThis.innerWidth = 800;
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });

const { Input } = await import('../src/input.js');

function makeInput() {
  const handlers = {};
  const canvas = { addEventListener: (type, fn) => (handlers[type] = fn), setPointerCapture() {} };
  const input = new Input(canvas);
  const touch = (type, pointerId, clientX, clientY) => handlers[type]({ pointerType: 'touch', pointerId, clientX, clientY });
  return { input, touch };
}

const pad = (axes, buttons = []) => ({ axes, buttons });
const DT = 1 / 60;

test('gamepad: left stick up/down is speed, left/right looks around', () => {
  const { input } = makeInput();
  pads = [pad([0, -1, 0, 0])]; // left stick pushed up
  input.poll(DT);
  assert.equal(input.thr, 1);
  assert.equal(input.steer, 0);
  assert.equal(input.orbitX, 0);

  pads = [pad([1, 0, 0, 0])]; // left stick pushed right
  input.poll(DT);
  assert.equal(input.thr, 0);
  assert.equal(input.steer, 0, 'the left stick must not steer');
  assert.ok(input.orbitX < 0, 'negative orbit looks to the right (see camera.js)');
  assert.equal(input.orbitY, 0);
});

test('gamepad: right stick left/right steers, up/down moves the camera', () => {
  const { input } = makeInput();
  pads = [pad([0, 0, 1, 0])]; // right stick pushed right
  input.poll(DT);
  assert.equal(input.steer, 1);
  assert.equal(input.thr, 0, 'the right stick must not change speed');
  assert.equal(input.orbitX, 0);

  pads = [pad([0, 0, 0, -1])]; // right stick pushed up
  input.poll(DT);
  assert.equal(input.steer, 0);
  assert.equal(input.thr, 0);
  assert.ok(input.orbitY > 0, 'stick up raises the camera');
});

test('touch: the two thumbs behave exactly like the two gamepad sticks', () => {
  const { input, touch } = makeInput();
  pads = [];
  touch('pointerdown', 1, 100, 300); // left half of an 800 px wide screen
  touch('pointerdown', 2, 700, 300); // right half
  touch('pointermove', 1, 100, 200); // left thumb up
  touch('pointermove', 2, 800, 300); // right thumb right
  input.poll(DT);
  assert.equal(input.thr, 1);
  assert.equal(input.steer, 1);
  assert.equal(input.orbitX, 0);
  assert.equal(input.orbitY, 0);

  touch('pointermove', 1, 200, 300); // left thumb right
  touch('pointermove', 2, 700, 200); // right thumb up
  input.poll(DT);
  assert.equal(input.thr, 0);
  assert.equal(input.steer, 0);
  assert.ok(input.orbitX < 0);
  assert.ok(input.orbitY > 0);

  touch('pointerup', 1, 200, 300);
  touch('pointerup', 2, 700, 200);
  input.orbitX = input.orbitY = 0;
  input.poll(DT);
  assert.deepEqual([input.thr, input.steer, input.orbitX, input.orbitY], [0, 0, 0, 0]);
});

test('stick camera speed does not depend on frame rate', () => {
  const a = makeInput().input;
  const b = makeInput().input;
  pads = [pad([1, 0, 0, 0])];
  for (let i = 0; i < 60; i++) a.poll(1 / 60);
  for (let i = 0; i < 120; i++) b.poll(1 / 120);
  assert.ok(Math.abs(a.orbitX - b.orbitX) < 1e-9);
});
