// Look behind (camera.js): the owner, "i want to press a button to have a look behind me camera. r1 on
// the controller."; "R2 should be jump. R1 should be lookback. I am using a PS5 controller".
// Then: "for the reverse camera just have it swtich to reverse, not spin around, that was jarring".
// The pure pose both ways of travel, and the camera itself: a hard cut in and out, no glide after it.

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { groundHeight } from '../src/world/land.js';
import { lookBackPose, armClear, armBox, BOX_CLEAR, ChaseCamera, LOOK_CLEAR, LOOK_SHORT, LOOK_BEHIND, LOOK_RISE } from '../src/camera.js';

const dt = 1 / 60;

test('looking back puts the camera ahead of the rider, looking at a point behind, both ways of travel', () => {
  const dist = 4;
  const lead = 1.5;
  // travelYaw 0 is +z (heading = (sin yaw, 0, cos yaw)); riding switch the chase yaw is the nose + PI,
  // which camera.js already folds into travelYaw / armYaw, so test both headings and a few others
  for (const travelYaw of [0, Math.PI, 1.1, -2.3]) {
    const hx = Math.sin(travelYaw);
    const hz = Math.cos(travelYaw);
    const along = (x, z) => x * hx + z * hz; // metres along the way of travel from the rider at (0, 0)
    const ahead = lookBackPose(0, 0, travelYaw, travelYaw, false, dist, lead);
    assert.ok(Math.abs(along(ahead.px, ahead.pz) + dist) < 1e-9, 'normally: behind the rider, as always');
    assert.ok(Math.abs(along(ahead.tx, ahead.tz) - lead) < 1e-9, 'normally: looking a little ahead');
    assert.equal(ahead.rise, 0);
    const back = lookBackPose(0, 0, travelYaw, travelYaw, true, dist, lead);
    assert.ok(Math.abs(along(back.px, back.pz) - dist) < 1e-9, 'looking back: in front of the rider');
    assert.ok(Math.abs(along(back.tx, back.tz) + lead + LOOK_BEHIND) < 1e-9, 'looking back: looking at a point behind the rider');
    assert.equal(back.rise, LOOK_RISE);
  }
});

test('the swung arm stops short of a friend on its line, and ignores one off it or past its end', () => {
  // arm pointing out along +z from the rider at (0, 0): sn, cs are of a yaw of PI (the arm is -(sn, cs))
  const sn = Math.sin(Math.PI);
  const cs = Math.cos(Math.PI);
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, []) - 4) < 1e-9);
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0.3, z: 3.5 }]) - (3.5 - LOOK_SHORT)) < 1e-9, 'a friend 3.5 m out on the line');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 2, z: 3.5 }]) - 4) < 1e-9, 'one 2 m to the side does not count');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0, z: 9 }]) - 4) < 1e-9, 'one well past the end does not count');
  assert.ok(Math.abs(armClear(0, 0, sn, cs, 4, [{ x: 0, z: -3 }]) - 4) < 1e-9, 'one behind the rider does not count');
  assert.ok(LOOK_CLEAR > 0.5);
});

test('the riding-switch rider looks back opposite his way of travel, not opposite his nose', () => {
  // nose yaw 0.4, riding switch: travel is 0.4 + PI; behind is the nose's side
  const nose = 0.4;
  const travelYaw = nose + Math.PI;
  const back = lookBackPose(0, 0, travelYaw, travelYaw, true, 4, 1);
  const noseAlong = (x, z) => x * Math.sin(nose) + z * Math.cos(nose);
  assert.ok(noseAlong(back.px, back.pz) < -3.9, 'the camera is on the tail side, the way he is going');
  assert.ok(noseAlong(back.tx, back.tz) > 2, 'looking toward where he came from (the nose side)');
});

// The camera itself, in Node: a real THREE camera, a forest that blocks nothing, a rider at about
// z 200 heading +z (travelYaw 0) at 6 m/s on the real ground.
function rig() {
  const cam = new THREE.PerspectiveCamera(60, 2, 0.1, 1000);
  const chase = new ChaseCamera(cam, { segmentBlock: () => 1 });
  const sim = { x: 0, y: 0, z: 200, v: 6, yaw: 0, moveYaw: 0, travelSign: 1, crashed: false, rough: 0, lean: 0 };
  const input = { orbitX: 0, orbitY: 0, zoom: 0 };
  const at = new THREE.Vector3();
  const frame = () => {
    sim.z += sim.v * dt;
    sim.y = groundHeight(sim.x, sim.z);
    at.set(sim.x, sim.y + 1.2, sim.z);
    chase.update(sim, at, input, dt);
    return { z: cam.position.z - sim.z, y: cam.position.y, fwd: cam.getWorldDirection(new THREE.Vector3()).z, rz: sim.z };
  };
  return { chase, sim, frame };
}

test('the look-back is a hard cut: in front on the frame it is held, behind on the frame it is let go', () => {
  const { chase, frame } = rig();
  let f;
  for (let i = 0; i < 120; i++) f = frame();
  assert.ok(f.z < -3 && f.fwd > 0.5, `riding: behind the rider looking ahead (${f.z.toFixed(2)}, ${f.fwd.toFixed(2)})`);
  chase.lookBack = true;
  const first = frame();
  assert.equal(chase.look, true);
  assert.ok(first.z > 3 && first.fwd < -0.5, `the first frame held: in front looking back (${first.z.toFixed(2)}, ${first.fwd.toFixed(2)})`);
  // no glide after the cut: the next frames sit where the first did, relative to the rider
  const next = frame();
  assert.ok(Math.abs(next.z - first.z) < 0.02 && Math.abs(next.y - first.y) < 0.02 && Math.abs(next.fwd - first.fwd) < 0.02, `steady after the cut (${(next.z - first.z).toFixed(3)}, ${(next.y - first.y).toFixed(3)})`);
  for (let i = 0; i < 60; i++) f = frame();
  assert.ok(Math.abs(f.z - first.z) < 0.05, 'and a second later');
  chase.lookBack = false;
  const out = frame();
  assert.equal(chase.look, false);
  assert.ok(out.z < -3 && out.fwd > 0.5, `the frame let go: behind looking ahead (${out.z.toFixed(2)}, ${out.fwd.toFixed(2)})`);
  const after = frame();
  assert.ok(Math.abs(after.z - out.z) < 0.02 && Math.abs(after.y - out.y) < 0.02 && Math.abs(after.fwd - out.fwd) < 0.02, 'steady after the cut back');
});

test('on the cut the arm takes its new length at once: short of a friend ahead looking back, full length again let go', () => {
  const { chase, sim, frame } = rig();
  for (let i = 0; i < 120; i++) frame();
  const full = chase.dist;
  // a friend 3 m ahead on the line: the reversed arm would end inside him
  const friend = { x: sim.x, z: sim.z + 3 };
  chase.others = [friend];
  chase.lookBack = true;
  friend.z = sim.z + sim.v * dt + 3; // (where he is when the next frame steps the rider)
  frame();
  assert.ok(Math.abs(chase.dist - Math.max(1.6, 3 - LOOK_SHORT)) < 0.05, `the hold frame: stopped short of him (${chase.dist.toFixed(2)})`);
  chase.lookBack = false;
  frame();
  assert.ok(Math.abs(chase.dist - full) < 0.05, `the frame let go: full length at once (${chase.dist.toFixed(2)} of ${full.toFixed(2)})`);
});

test('a crash cuts straight back, and snap() clears it', () => {
  const { chase, sim, frame } = rig();
  for (let i = 0; i < 60; i++) frame();
  chase.lookBack = true;
  assert.ok(frame().z > 3);
  sim.crashed = true; // (main.js lets go too; the camera alone also refuses)
  const f = frame();
  assert.equal(chase.look, false);
  assert.ok(f.z < -3, `crashed: behind at once (${f.z.toFixed(2)})`);
  sim.crashed = false;
  chase.lookBack = true;
  frame();
  assert.equal(chase.look, true);
  chase.snap(sim);
  assert.equal(chase.look, false, 'a respawn or a new ride never starts looking back');
});

// Knocked out (the owner: "When you are out of health and laying on the ground, you should be able to rotate the camera
// around."): the orbit input (input.js lookAround: drag, right stick) swings the arm round the fallen rider and it stays
// there while they lie still; riding, an orbit eases back behind once let go; snap() (a new ride) clears it.
test('knocked out, the orbit swings the camera round the fallen rider and holds; riding it eases back; snap() clears it', () => {
  const { chase, sim, frame } = rig();
  const input = { orbitX: 0, orbitY: 0, zoom: 0 };
  for (let i = 0; i < 120; i++) frame();
  sim.crashed = true;
  sim.v = 0;
  for (let i = 0; i < 120; i++) frame();
  const behind = frame();
  assert.ok(behind.z < -3, `lying still: behind (${behind.z.toFixed(2)})`);
  // half a turn of drag, over half a second
  const repeat = (n, fn) => { for (let i = 0; i < n; i++) fn(); };
  const at = new THREE.Vector3(sim.x, groundHeight(sim.x, sim.z) + 1.2, sim.z);
  repeat(30, () => {
    input.orbitX += Math.PI / 30;
    chase.update(sim, at, input, dt);
  });
  const dz = chase.camera.position.z - sim.z;
  assert.ok(dz > 3, `swung round to the other side (${dz.toFixed(2)})`);
  const dir = chase.camera.getWorldDirection(new THREE.Vector3());
  assert.ok(dir.z < -0.5, 'and still looking at the rider');
  repeat(180, () => chase.update(sim, at, input, dt));
  assert.ok(Math.abs(chase.camera.position.z - sim.z - dz) < 0.3, `it stays where it was turned to (${(chase.camera.position.z - sim.z).toFixed(2)})`);
  // up and over: the pitch raises it, never through the ground
  input.orbitY += 0.8;
  repeat(30, () => chase.update(sim, at, input, dt));
  assert.ok(chase.camera.position.y > at.y + 1, 'looking down from higher up');
  chase.snap(sim);
  assert.equal(chase.orbit, 0);
  assert.equal(chase.orbitPitch, 0);
  // riding: an orbit eases back behind once let go
  sim.crashed = false;
  sim.v = 6;
  for (let i = 0; i < 60; i++) frame();
  chase.orbit = Math.PI / 2;
  for (let i = 0; i < 240; i++) frame();
  assert.ok(Math.abs(chase.orbit) < 0.05, `riding, it comes back behind (${chase.orbit.toFixed(3)})`);
});

test('looking round a knockout, the arm stops short of the ambulance on its line, and ignores it off the line', () => {
  // a van facing +x, its middle 6 m along -z from the rider at the origin: footprint half width 1.2, front 2.7, back 2.5
  const van = { x: 0, z: -6, yaw: Math.PI / 2, w: 1.2, f: 2.7, b: 2.5 };
  // the arm hangs along -(sn, cs): yaw 0 puts it out along -z, through the van's side
  const a = armBox(0, 0, 0, 1, 11, van);
  assert.ok(Math.abs(a - (6 - 1.2 - BOX_CLEAR)) < 1e-6, `stops at the van's near side (${a.toFixed(2)})`);
  assert.equal(armBox(0, 0, 0, 1, 3.7, van), 3.7, 'a short arm short of it is left alone');
  assert.equal(armBox(0, 0, 0, -1, 11, van), 11, 'the other way: nothing in the way');
  assert.equal(armBox(5, 0, 0, 1, 11, van), 11, 'a line past its end');
  assert.equal(armBox(0, 0, 0, 1, 11, null), 11, 'no van');
});
