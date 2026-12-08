// Menu music (the owner: "Add some menu music"): when it plays and how it fades (menumusic.js, pure); the file is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { MUSIC_LEVEL, MUSIC_FADE, MUSIC_URL, musicTarget, fadeStep, musicParam } from '../src/menumusic.js';

test('plays on the title screen and in the Workshop, silent everywhere else', () => {
  assert.equal(musicTarget('menu'), 1);
  assert.equal(musicTarget('workshop'), 1);
  for (const s of ['riding', 'paused', 'over', 'times', undefined]) assert.equal(musicTarget(s), 0, String(s));
  assert.equal(musicTarget('menu', { tutorial: true }), 0, 'Learn to ride is never musical');
});

test('the fade is monotonic, bounded and takes MUSIC_FADE seconds', () => {
  let l = 0;
  let t = 0;
  let prev = 0;
  while (l < 1 && t < 10) {
    l = fadeStep(l, 1, 1 / 60);
    t += 1 / 60;
    assert.ok(l >= prev && l <= 1 && l >= 0);
    prev = l;
  }
  assert.ok(Math.abs(t - MUSIC_FADE) < 0.05, `up in ${t} s`);
  for (let i = 0; i < 200; i++) {
    const n = fadeStep(l, 0, 1 / 30);
    assert.ok(n <= l && n >= 0);
    l = n;
  }
  assert.equal(l, 0);
  assert.equal(fadeStep(0.5, 0.5, 0.1), 0.5, 'at the target: stays');
  assert.equal(fadeStep(0, 1, 100), 1, 'a long frame never overshoots');
  assert.equal(fadeStep(0.3, 1, -1), 0.3, 'a negative dt never moves it');
});

test('?music= : off, a multiplier, or the default', () => {
  assert.equal(musicParam(''), 1);
  assert.equal(musicParam('?x=1'), 1);
  assert.equal(musicParam('?music=0'), 0);
  assert.equal(musicParam('?a=1&music=0.5'), 0.5);
  assert.equal(musicParam('?music=abc'), 1);
  assert.equal(musicParam('?music=99'), 4);
  assert.ok(MUSIC_LEVEL > 0 && MUSIC_LEVEL < 0.5, 'well under the voices');
});

test('the track is shipped, small, an mp3', () => {
  const f = new URL('../public/' + MUSIC_URL, import.meta.url);
  assert.ok(existsSync(f));
  assert.ok(statSync(f).size < 1.5e6);
  const b = readFileSync(f);
  assert.ok((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || b[0] === 0xff, 'ID3 or an mp3 frame');
});

// The launch page starts the track on its first tap (the owner: "Music should start on the art style select screen"):
// index.html's inline script has its own copy of the numbers (the game's code is not loaded there yet). They must match.
test('the launch page plays the same track, at the same level and fade, with the same ?music= rule', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const audio = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  const m = /var MUSIC = \{ url: '([^']+)', level: ([\d.]+), fade: ([\d.]+), master: ([\d.]+) \};/.exec(html);
  assert.ok(m, 'index.html: var MUSIC = { url, level, fade, master }');
  assert.equal(m[1], MUSIC_URL);
  assert.equal(Number(m[2]), MUSIC_LEVEL);
  assert.equal(Number(m[3]), MUSIC_FADE);
  const level = /^const LEVEL = ([\d.]+);/m.exec(audio);
  assert.ok(level, 'audio.js: const LEVEL');
  assert.equal(Number(m[4]), Number(level[1]), "master: audio.js LEVEL (the game's music route is gain x LEVEL into a compressor)");
  assert.match(html, /createMediaElementSource\(a\)\.connect\(g\)\.connect\(k\)\.connect\(v\)\.connect\(c\.destination\)/, 'a compressor like the game route, then the master volume (volume.js)');
  const fn = /function musicMult\(s\) \{[^\n]*\}\n/.exec(html);
  assert.ok(fn, 'index.html: function musicMult(s) on one line');
  const musicMult = new Function(fn[0] + 'return musicMult;')();
  for (const q of ['', '?x=1', '?music=0', '?a=1&music=0.5', '?music=', '?music=abc', '?music=9', '?music=-2', '?music=2#x'])
    assert.equal(musicMult(q), musicParam(q), q);
  // after the skip line: ?play / ?nolaunch / ?frames / tf-launched never start it
  assert.ok(html.indexOf('var MUSIC = ') > html.indexOf('if (L.skip || !src || !el) return load();'));
});
