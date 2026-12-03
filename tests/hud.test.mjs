// src/hud.js, the pause menu's FPS readout (the owner asks for it when a ride stutters: CLAUDE.md "for performance ask
// for the pause menu's FPS readout"). Paused, game time stands still (main.js passes dt 0): those frames must not be
// counted, or the first readout after Resume divides a pile of frames by a few ms (a reviewer saw ~660 fps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/hud.js';

/** A Hud with only what the readout touches (no DOM). */
function readout() {
  const h = Object.create(Hud.prototype);
  h.el = { fps: { textContent: '', style: { display: 'none' } } };
  h.showFps = false;
  h.fpsAcc = 0;
  h.fpsN = 0;
  return h;
}
const fpsOf = (h) => +h.el.fps.textContent.split(' ')[0];

test('the FPS readout: paused frames (dt 0) are not counted; turning it on starts a fresh count', () => {
  const h = readout();
  h.toggleFps();
  assert.equal(h.showFps, true);
  for (let i = 0; i < 40; i++) h._fps(1 / 60, () => '');
  assert.equal(fpsOf(h), 60);
  // paused for ten seconds at 60 Hz: dt 0 every frame
  for (let i = 0; i < 600; i++) h._fps(0, () => '');
  for (let i = 0; i < 40; i++) h._fps(1 / 60, () => '');
  assert.equal(fpsOf(h), 60, 'after Resume, not a spike');
  // half a count left over when it is turned off is not added to the next one
  for (let i = 0; i < 20; i++) h._fps(1 / 30, () => '');
  h.toggleFps();
  h.toggleFps();
  for (let i = 0; i < 40; i++) h._fps(1 / 60, () => '');
  assert.equal(fpsOf(h), 60);
});

// The owner (2026-12-03): "You can remove the -20 for the health in the top message when you crash.  Just put the text
// message.  However how about we make the health meter show much bigger and the health meter goes down and then it
// returns to the normal size and position so they know it hurt?"
function meter() {
  const h = Object.create(Hud.prototype);
  const cls = new Set();
  const classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) };
  h.el = { hp: { classList, style: {} }, hpFill: { style: { width: '100%' } }, hpPct: { textContent: '100%' } };
  h.last = {};
  h.hitTimers = [0, 0];
  h.hpHoldUntil = 0;
  return h;
}

test('a fall: the meter grows (.hpHit) and still shows the old value, then drops while big, then shrinks back; no damage, no hit', async () => {
  const h = meter();
  h.health({ shown: 100 });
  h.hurt(0);
  assert.equal(h.el.hp.classList.contains('hpHit'), false, 'nothing lost (healing never calls it): no hit');
  h.hurt(20);
  assert.equal(h.el.hp.classList.contains('hpHit'), true, 'big');
  h.health({ shown: 80 });
  assert.equal(h.el.hpPct.textContent, '100%', 'the old value while it grows');
  await new Promise((r) => setTimeout(r, 300));
  h.health({ shown: 80 });
  assert.equal(h.el.hpPct.textContent, '80%', 'drops while big');
  assert.equal(h.el.hp.classList.contains('hpHit'), true, 'still big');
  await new Promise((r) => setTimeout(r, 2400));
  assert.equal(h.el.hp.classList.contains('hpHit'), false, 'back to its size');
});
