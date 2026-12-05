// Camera views and zoom (camera.js CAM_VIEWS, input.js wheelZoom / padZoom). The owner: "Because I resized the
// screen and the camrea seems to have zoomed out quite a bit on me and I can't get it back...but it makes me want a
// button where I can change camera perspectives now!"; then, of the zoom, "NO WAY!  I did not know I could control
// camera zoom!  Ok, I want that on controller too!". Still third person only: a view is the arm's length and height.

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

let pads = [];
globalThis.addEventListener = () => {};
globalThis.innerWidth = 800;
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });

const { Input, wheelZoom, WHEEL_NOTCH } = await import('../src/input.js');
const { ChaseCamera, CAM_VIEWS, DEFAULT_VIEW, CAMVIEW_KEY, ZOOM_MIN, ZOOM_MAX, loadCamView, saveCamView, zoomed } = await import('../src/camera.js');
const { actionFor, BUTTONS } = await import('../src/padnav.js');
const { groundHeight } = await import('../src/world/land.js');

const dt = 1 / 60;
function rig() {
  const cam = new THREE.PerspectiveCamera(58, 2, 0.1, 1000);
  const chase = new ChaseCamera(cam, { segmentBlock: () => 1 });
  const sim = { x: 0, y: 0, z: 200, v: 0, yaw: 0, moveYaw: 0, travelSign: 1, crashed: false, rough: 0, lean: 0 };
  const input = { orbitX: 0, orbitY: 0, zoom: 0 };
  const at = new THREE.Vector3();
  const frame = () => {
    sim.y = groundHeight(sim.x, sim.z);
    at.set(sim.x, sim.y + 1.2, sim.z);
    chase.update(sim, at, input, dt);
  };
  return { cam, chase, sim, input, frame, at };
}

test('Normal is the camera as it always was, and the default view; Closest and Farthest bracket it', () => {
  assert.equal(CAM_VIEWS[DEFAULT_VIEW].id, 'normal');
  assert.equal(CAM_VIEWS[DEFAULT_VIEW].dist, 3.7);
  assert.equal(CAM_VIEWS[DEFAULT_VIEW].rise, 0);
  const { chase, frame } = rig();
  frame();
  assert.equal(chase.distBase, 3.7);
  assert.equal(chase.view, DEFAULT_VIEW);
  assert.deepEqual(CAM_VIEWS.map((v) => v.id), ['closest', 'normal', 'far', 'farthest']);
  for (const v of CAM_VIEWS) assert.ok(v.dist >= ZOOM_MIN && v.dist <= ZOOM_MAX, `${v.id} within the zoom range`);
});

test('a view press goes round the views both ways and always drops the zoom (the way back from any zoom)', () => {
  const { chase, input, frame } = rig();
  input.zoom = 40; // a runaway zoom
  frame();
  assert.equal(chase.distBase, ZOOM_MAX);
  assert.equal(chase.cycleView(1).id, 'far');
  frame();
  assert.equal(chase.distBase, 6, 'the view\'s own length, the zoom gone');
  assert.equal(chase.cycleView(1).id, 'farthest');
  assert.equal(chase.cycleView(1).id, 'closest');
  assert.equal(chase.cycleView(1).id, 'normal');
  assert.equal(chase.cycleView(-1).id, 'closest');
  frame();
  assert.equal(chase.distBase, 2.4);
});

test('the zoom keeps the arm within 2.2 .. 11 m in every view, and works on top of the view', () => {
  for (let i = 0; i < CAM_VIEWS.length; i++) {
    const v = CAM_VIEWS[i];
    assert.equal(v.dist + zoomed(v, 0, 99), ZOOM_MAX);
    assert.equal(v.dist + zoomed(v, 0, -99), ZOOM_MIN);
    const { chase, input, frame } = rig();
    chase.setView(i);
    input.zoom = 1;
    frame();
    assert.ok(Math.abs(chase.distBase - Math.min(ZOOM_MAX, v.dist + 1)) < 1e-9, v.id);
    assert.equal(input.zoom, 0, 'the zoom asked for is taken');
    input.zoom = -50;
    frame();
    assert.equal(chase.distBase, ZOOM_MIN, `${v.id} never closer than ${ZOOM_MIN}`);
  }
});

test('the views reach their length and height: each preset is further out than the last', () => {
  const settle = (i) => {
    const { cam, chase, sim, frame } = rig();
    chase.setView(i);
    for (let k = 0; k < 600; k++) frame();
    return { back: sim.z - cam.position.z, up: cam.position.y - sim.y };
  };
  const [c, n, f, h] = [0, 1, 2, 3].map(settle);
  assert.ok(Math.abs(n.back - 3.7) < 0.05, `Normal ${n.back.toFixed(2)} m behind`);
  assert.ok(c.back < n.back - 0.8, 'Closest is nearer');
  assert.ok(f.back > n.back + 1.5, 'Far is further back');
  assert.ok(h.back > f.back + 2, 'Farthest is furthest back');
  assert.ok(h.up > f.up && f.up > n.up, 'and each is higher');
});

test('plain (the title screen) frames as Normal whatever the view or zoom, and keeps the view for the ride', () => {
  const { chase, input, frame } = rig();
  chase.setView(3);
  chase.plain = true;
  input.zoom = 3;
  frame();
  assert.equal(chase.distBase, 3.7);
  assert.equal(chase.zoom, 0, 'no zoom piles up on the title screen');
  chase.plain = false;
  frame();
  assert.equal(chase.distBase, CAM_VIEWS[3].dist);
});

test('the view picked is kept (tf-camview), the zoom never is; storage that throws or is missing is Normal', () => {
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  assert.equal(loadCamView(storage), DEFAULT_VIEW);
  saveCamView(2, storage);
  assert.equal(store.get(CAMVIEW_KEY), 'far');
  assert.equal(loadCamView(storage), 2);
  store.set(CAMVIEW_KEY, 'first-person');
  assert.equal(loadCamView(storage), DEFAULT_VIEW, 'an unknown view (never first person): Normal');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(loadCamView(broken), DEFAULT_VIEW);
  assert.doesNotThrow(() => saveCamView(1, broken));
  assert.equal(loadCamView(undefined), DEFAULT_VIEW);
  assert.doesNotThrow(() => saveCamView(1, undefined));
});

test('the wheel follows how far it turned: a mouse notch is 0.6 m, a whole trackpad flick under a metre', () => {
  // the bug: each wheel event was a whole 0.6 m, so a trackpad's dozens of tiny events (or a pinch) threw the camera
  // from 3.7 m to the 11 m limit in one small gesture, and the way back overshot to 2.2 m
  assert.ok(Math.abs(wheelZoom({ deltaY: 100, deltaMode: 0 }) - WHEEL_NOTCH) < 1e-9, 'a notch (100 px)');
  assert.ok(Math.abs(wheelZoom({ deltaY: -3, deltaMode: 1 }) + 0.594) < 1e-9, 'a notch in lines (Firefox)');
  let flick = 0;
  for (let i = 0; i < 40; i++) flick += wheelZoom({ deltaY: 4, deltaMode: 0 });
  assert.ok(flick > 0 && flick < 1, `40 trackpad events of 4 px: ${flick.toFixed(2)} m`);
  let pinch = 0;
  for (let i = 0; i < 30; i++) pinch += wheelZoom({ deltaY: 2, deltaMode: 0, ctrlKey: true });
  assert.ok(pinch > 0 && pinch < 1.5, `a pinch (ctrl + wheel): ${pinch.toFixed(2)} m`);
  assert.ok(wheelZoom({ deltaY: 5000, deltaMode: 0 }) <= 1, 'one huge event is capped');
  assert.equal(wheelZoom({ deltaY: 0 }), 0);
  // the same flick through the real camera: from Normal it ends well short of the limit
  const { chase, input, frame } = rig();
  input.zoom = flick;
  frame();
  assert.ok(chase.distBase < 4.7, `after a flick ${chase.distBase.toFixed(2)} m`);
});

test('a resize changes only the aspect: the rider takes the same share of the screen\'s height at any shape', () => {
  // (the vertical field of view is fixed: three.js widens or narrows the picture sideways only)
  const { cam, chase, frame, at } = rig();
  for (let k = 0; k < 120; k++) frame();
  const head = at.clone();
  const feet = at.clone().setY(at.y - 1.2);
  const share = (aspect) => {
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    return head.clone().project(cam).y - feet.clone().project(cam).y;
  };
  const ref = share(844 / 390);
  for (const a of [1280 / 720, 390 / 844, 2.9, 1194 / 834]) assert.ok(Math.abs(share(a) - ref) < 1e-9, `aspect ${a.toFixed(2)}`);
  assert.equal(chase.distBase, 3.7, 'and the arm never moves for it');
});

test('gamepad: D-pad up / down press one camera step (closer / farther), left / right the views, no held zoom; the sticks stay speed and steer', () => {
  const NB = 17;
  const full = (axes = [0, 0, 0, 0], down = []) => ({
    id: 'DualSense Wireless Controller',
    mapping: 'standard',
    connected: true,
    axes,
    buttons: Array.from({ length: NB }, (_, j) => ({ pressed: down.includes(j), value: down.includes(j) ? 1 : 0 })),
  });
  const input = new Input({ addEventListener() {}, setPointerCapture() {} });
  pads = [full()];
  input.poll();
  input.takeActions();
  pads = [full([0, 0, 0, 0], [12])]; // D-pad up
  input.poll();
  assert.equal(input.padZoom, 0, 'up is a step press now, not a held zoom');
  assert.ok(input.takeActions().includes('pad:up'));
  pads = [full([0, 0, 0, 0], [13])]; // D-pad down
  input.poll();
  assert.equal(input.padZoom, 0, 'down likewise');
  assert.ok(input.takeActions().includes('pad:down'));
  assert.deepEqual([input.thr, input.steer, input.orbitX, input.orbitY, input.zoom], [0, 0, 0, 0, 0], 'the D-pad is no stick and adds no wheel zoom');
  pads = [full([0, -1, 1, 0])]; // left stick forward, right stick right
  input.poll();
  assert.equal(input.padZoom, 0, 'let go: no zoom');
  assert.deepEqual([input.thr, input.steer, input.orbitX, input.orbitY], [1, 1, 0, 0], 'the sticks: speed and steer only');
  pads = [];
  input.poll();
  assert.equal(input.padZoom, 0, 'no pad: no zoom');
  assert.equal(actionFor('riding', 'right'), 'camview');
  assert.equal(actionFor('riding', 'left'), 'camprev');
  assert.equal(actionFor('riding', 'up'), 'camnear', 'up / down: one step closer / farther');
  assert.equal(actionFor('riding', 'down'), 'camfar');
  for (const b of ['rb', 'rt', 'a']) assert.notEqual(actionFor('riding', b), 'camview', `${b} keeps its job`);
  assert.equal(actionFor('menu', 'right'), null, 'the menus keep the D-pad for moving the ring');
  assert.ok(BUTTONS.includes('left') && BUTTONS.includes('right'));
});

test('the Cam touch button is one press of the camera action, never a jump or a stick', () => {
  const handlers = {};
  const els = { camBtn: { classList: { toggle() {}, remove() {} }, addEventListener: (t, f) => (handlers[t] = f) } };
  globalThis.document = { addEventListener() {}, getElementById: (id) => els[id] || null };
  try {
    const input = new Input({ addEventListener() {}, setPointerCapture() {} });
    handlers.pointerdown({ preventDefault() {} });
    pads = [];
    input.poll();
    assert.deepEqual(input.takeActions(), ['camera'], 'the same action as C');
    assert.deepEqual([input.jump, input.thr, input.steer], [false, 0, 0]);
  } finally {
    delete globalThis.document;
  }
});
