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
