// src/hud.js, the pause menu's FPS readout (the owner asks for it when a ride stutters: CLAUDE.md "for performance ask
// for the pause menu's FPS readout"). Paused, game time stands still (main.js passes dt 0): those frames must not be
// counted, or the first readout after Resume divides a pile of frames by a few ms (a reviewer saw ~660 fps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/hud.js';
import { FpsMeter } from '../src/fpsmeter.js';

/** A Hud with only what the readout touches (no DOM). */
function readout() {
  const h = Object.create(Hud.prototype);
  h.el = { fps: { textContent: '', style: { display: 'none' } } };
  h.showFps = false;
  h.fpsMeter = new FpsMeter();
  return h;
}
const fpsOf = (h) => +h.el.fps.textContent.split(' ')[0];
/** rAF callbacks `n` frames at `ms` apart from `t0`; the hud shows after each, as present() does. Returns the next timestamp. */
function run(h, t0, n, ms) {
  let t = t0;
  for (let i = 0; i < n; i++) {
    t += ms;
    h.fpsMeter.frame(t);
    h._fps(() => 'high');
  }
  return t;
}

test('the FPS readout: raw rAF frames, honest at 60 and at 30; turning it on starts a fresh count', () => {
  const h = readout();
  h.toggleFps();
  assert.equal(h.showFps, true);
  let t = run(h, 1000, 60, 1000 / 60);
  assert.equal(fpsOf(h), 60);
  assert.match(h.el.fps.textContent, /\nhigh$/, 'the tail info is on its own line');
  t = run(h, t, 60, 1000 / 30);
  assert.equal(fpsOf(h), 30);
  assert.match(h.el.fps.textContent, /30 Hz pace/);
  t = run(h, t, 60, 1000 / 60);
  assert.equal(fpsOf(h), 60, 'a 30 earlier does not stick');
  // the game's dt is clamped at 0.1 s: raw timestamps still say 5 fps for 200 ms frames
  t = run(h, t, 12, 200);
  assert.equal(fpsOf(h), 5);
  h.toggleFps();
  h.toggleFps();
  assert.equal(h.fpsMeter.text, '');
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
