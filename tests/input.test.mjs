// The stick layout the owner asked for, pinned for gamepad and touch alike:
//   left stick    up / down    = speed
//   right stick   left / right = steer
// and nothing else: sticks must never move the camera (tried once, rejected as "nuts").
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
const state = (input) => [input.thr, input.steer, input.orbitX, input.orbitY];

test('gamepad: left stick up/down is speed, right stick left/right steers', () => {
  const { input } = makeInput();
  pads = [pad([0, -1, 0, 0])]; // left stick up
  input.poll();
  assert.deepEqual(state(input), [1, 0, 0, 0]);

  pads = [pad([0, 1, 0, 0])]; // left stick down
  input.poll();
  assert.deepEqual(state(input), [-1, 0, 0, 0]);

  pads = [pad([0, 0, 1, 0])]; // right stick right
  input.poll();
  assert.deepEqual(state(input), [0, 1, 0, 0]);

  pads = [pad([0, 0, -1, 0])]; // right stick left
  input.poll();
  assert.deepEqual(state(input), [0, -1, 0, 0]);
});

test('gamepad: the other two stick directions do nothing, and never move the camera', () => {
  const { input } = makeInput();
  pads = [pad([1, 0, 0, 0])]; // left stick sideways
  input.poll();
  assert.deepEqual(state(input), [0, 0, 0, 0]);

  pads = [pad([0, 0, 0, -1])]; // right stick up
  input.poll();
  assert.deepEqual(state(input), [0, 0, 0, 0]);

  pads = [pad([1, -1, 1, 1])]; // everything at once
  for (let i = 0; i < 60; i++) input.poll();
  assert.deepEqual(state(input), [1, 1, 0, 0]);
});

test('steering is gentle near the centre of the stick and still reaches full lock', () => {
  const { input, touch } = makeInput();
  pads = [pad([0, 0, 0.56, 0])]; // half of the travel left after the dead zone
  input.poll();
  assert.ok(input.steer > 0.25 && input.steer < 0.4, `half stick steers ${input.steer.toFixed(2)}, well under half`);
  pads = [pad([0, 0, -0.56, 0])];
  input.poll();
  assert.ok(input.steer < -0.25 && input.steer > -0.4, 'the curve is the same to the left');
  pads = [];
  touch('pointerdown', 2, 700, 300);
  touch('pointermove', 2, 745, 300); // half of the 90 px throw
  input.poll();
  assert.ok(input.steer > 0.25 && input.steer < 0.4, `half throw steers ${input.steer.toFixed(2)}`);
  touch('pointermove', 2, 790, 300); // the full throw
  input.poll();
  assert.equal(input.steer, 1);
  touch('pointerup', 2, 790, 300);
});

test('touch: left thumb is speed, right thumb steers, nothing moves the camera', () => {
  const { input, touch } = makeInput();
  pads = [];
  touch('pointerdown', 1, 100, 300); // left half of an 800 px wide screen
  touch('pointerdown', 2, 700, 300); // right half
  touch('pointermove', 1, 100, 200); // left thumb up
  touch('pointermove', 2, 800, 300); // right thumb right
  input.poll();
  assert.deepEqual(state(input), [1, 1, 0, 0]);

  touch('pointermove', 1, 200, 300); // left thumb sideways only
  touch('pointermove', 2, 700, 200); // right thumb up only
  for (let i = 0; i < 60; i++) input.poll();
  assert.deepEqual(state(input), [0, 0, 0, 0]);

  touch('pointermove', 1, 100, 400); // left thumb down
  touch('pointermove', 2, 600, 300); // right thumb left
  input.poll();
  assert.deepEqual(state(input), [-1, -1, 0, 0]);

  touch('pointerup', 1, 100, 400);
  touch('pointerup', 2, 600, 300);
  input.poll();
  assert.deepEqual(state(input), [0, 0, 0, 0]);
});

test('Redwood: a touch anywhere, left half included, is the steering stick', () => {
  const { input, touch } = makeInput();
  input.steerOnly = true;
  touch('pointerdown', 1, 100, 200); // left half
  touch('pointermove', 1, 100 + 60, 200);
  input.poll();
  assert.ok(input.steer > 0.3, `steer ${input.steer}`);
  assert.equal(input.thr, 0);
  touch('pointerup', 1, 160, 200);
  // and in Skyline the left half is still the speed stick
  const b = makeInput();
  b.touch('pointerdown', 2, 100, 200);
  b.touch('pointermove', 2, 100, 140);
  b.input.poll();
  assert.ok(b.input.thr > 0.3 && b.input.steer === 0);
});
