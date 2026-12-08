// The master volume (the owner, 2026-12-08: "Need a volume slider in settings."): src/volume.js, the slider's maths, and
// the wiring that has to hold for it (audio.js's chain, index.html's launch copy, the Settings markup, padui's ring).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOLUME_KEY, VOLUME_DEFAULT, VOLUME_STEP, clampVolume, parseVolume, volumeParam, startVolume, volumeGain, stepVolume, volumeLabel } from '../src/volume.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the curve: v * v, 0 and 100% exact, monotone', () => {
  assert.equal(volumeGain(1), 1);
  assert.equal(volumeGain(VOLUME_DEFAULT), 1, 'the default leaves the master exactly as it was');
  assert.equal(volumeGain(0), 0);
  assert.equal(volumeGain(0.5), 0.25);
  let last = -1;
  for (let i = 0; i <= 100; i++) {
    const g = volumeGain(i / 100);
    assert.ok(g > last || (i === 0 && g === 0), `monotone at ${i}%`);
    last = g;
  }
  assert.equal(volumeGain(5), 1, 'clamped');
  assert.equal(volumeGain(-1), 0);
});

test('saved values and junk: a fresh install is 100%, never silent', () => {
  assert.equal(VOLUME_KEY, 'tf-volume');
  assert.equal(parseVolume(null), 1, 'nothing saved');
  assert.equal(parseVolume(''), 1);
  assert.equal(parseVolume('  '), 1);
  assert.equal(parseVolume('abc'), 1);
  assert.equal(parseVolume('NaN'), 1);
  assert.equal(parseVolume('Infinity'), 1);
  assert.equal(parseVolume('0'), 0, 'a saved 0 is kept: the player chose it');
  assert.equal(parseVolume('0.35'), 0.35);
  assert.equal(parseVolume('3'), 1);
  assert.equal(parseVolume('-0.2'), 0);
  assert.equal(clampVolume('0.5'), 1, 'a string is not a number here');
  assert.equal(clampVolume(undefined), 1);
});

test('?volume= wins over the saved one; junk in it is ignored', () => {
  assert.equal(volumeParam(''), null);
  assert.equal(volumeParam('?volume='), null);
  assert.equal(volumeParam('?volume=abc'), null);
  assert.equal(volumeParam('?volume=0.4'), 0.4);
  assert.equal(volumeParam('?a=1&volume=0#x'), 0);
  assert.equal(volumeParam('?volume=9'), 1);
  assert.equal(startVolume('?volume=0.3', '0.8'), 0.3);
  assert.equal(startVolume('?volume=x', '0.8'), 0.8);
  assert.equal(startVolume('', null), 1);
});

test('a controller / arrow step: 5% on the grid, whole percents, stops at the ends', () => {
  assert.equal(VOLUME_STEP, 0.05);
  assert.equal(stepVolume(1, 1), 1);
  assert.equal(stepVolume(1, -1), 0.95);
  assert.equal(stepVolume(0.95, 1), 1, 'back to exactly 1');
  assert.equal(stepVolume(0, -1), 0);
  assert.equal(stepVolume(0, 1), 0.05);
  assert.equal(stepVolume(0.37, 1), 0.4, 'off the grid: onto it');
  assert.equal(stepVolume(0.37, -1), 0.35);
  let v = 0;
  for (let i = 0; i < 20; i++) v = stepVolume(v, 1);
  assert.equal(v, 1, 'twenty steps up from 0 land on exactly 1');
  for (let i = 0; i < 20; i++) v = stepVolume(v, -1);
  assert.equal(v, 0);
  assert.equal(volumeLabel(0.85), '85%');
  assert.equal(volumeLabel(1), '100%');
});

test('the launch page reads the same volume the same way (its own one-line copy)', () => {
  const html = read('index.html');
  const fn = /function volumeOf\(s, saved\) \{[^\n]*\}\n/.exec(html);
  assert.ok(fn, 'index.html: function volumeOf(s, saved) on one line');
  const volumeOf = new Function(fn[0] + 'return volumeOf;')();
  for (const q of ['', '?volume=0.4', '?volume=', '?volume=abc', '?volume=7', '?x=1&volume=0#y'])
    for (const saved of [null, '', '0', '0.5', 'junk', '2'])
      assert.equal(volumeOf(q, saved), startVolume(q, saved), `${q} / ${saved}`);
  assert.match(html, /localStorage\.getItem\('tf-volume'\)/);
  assert.match(html, /v\.gain\.value = vol \* vol;/, 'the same curve');
});

test('wiring: one gain after the compressor in audio.js; the slider in Settings; the ring reaches it', () => {
  const audio = read('src/audio.js');
  assert.match(audio, /master\.connect\(mute\)\.connect\(comp\)\.connect\(vol\)\.connect\(ctx\.destination\);/);
  assert.match(audio, /vol\.gain\.value = volumeGain\(this\.volume\);/);
  const html = read('index.html');
  const settings = html.slice(html.indexOf('id="stepSettings"'), html.indexOf('id="stepRide"'));
  assert.match(settings, /<input type="range" id="volume" min="0" max="100"[^>]*aria-label="Volume"/);
  assert.match(settings, /<output id="volOut"/);
  assert.match(read('src/padui.js'), /querySelectorAll\('button, input\[type=range\]'\)/);
  const main = read('src/main.js');
  assert.match(main, /stepVolume\(volumeNow, dir === 'right' \? 1 : -1\)/, 'left / right on the slider step it');
  assert.match(main, /localStorage\.setItem\(VOLUME_KEY/);
});
