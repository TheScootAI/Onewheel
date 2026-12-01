// The development scripts' pure parts: tools/testsum.mjs, shotset.cjs, ship.mjs, merge_branch.mjs,
// voicelib.mjs (voice_add.mjs), make-artifact.mjs (the page transform). Nothing here runs git, ffmpeg, a browser or a build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseTap } from '../tools/testsum.mjs';
import { filesMap, warnings, MAX_BYTES } from '../tools/ship.mjs';
import { conflictHunks, blocking } from '../tools/merge_branch.mjs';
import { parseVoice, defaultTag, buildPrompt, takeName, changedOthers, lineDiff, eventCounts } from '../tools/voicelib.mjs';
import { SCRIPTS, EL_VOICES } from '../tools/voices.mjs';
import { artifactHtml } from '../tools/make-artifact.mjs';
import { readFileSync } from 'node:fs';

const { viewUrl, viewScript } = createRequire(import.meta.url)('../tools/shotset.cjs');

test('testsum: TAP failures, innermost only, with the first error line', () => {
  const tap = [
    'TAP version 13',
    '# Subtest: outer',
    '    not ok 1 - inner fails',
    '      ---',
    '      error: |-',
    '        Expected values to be strictly equal:',
    '      ...',
    'not ok 2 - outer',
    '  ---',
    "  error: '1 subtest failed'",
    '  ...',
    'not ok 3 - plain fail',
    '  ---',
    "  error: 'boom here'",
    '  ...',
    'ok 4 - good',
    '# pass 1',
    '# fail 3',
  ].join('\n');
  const r = parseTap(tap);
  assert.equal(r.pass, 1);
  assert.equal(r.fail, 2);
  assert.deepEqual(r.failures, [
    { name: 'inner fails', error: 'Expected values to be strictly equal:' },
    { name: 'plain fail', error: 'boom here' },
  ]);
  assert.deepEqual(parseTap('ok 1 - a\n# pass 1\n# fail 0\n'), { pass: 1, fail: 0, failures: [] });
});

test('shotset: url and page script of a view', () => {
  assert.equal(viewUrl('http://h:1', { name: 'a', q: { z: 300, rider: 'bolt' } }), 'http://h:1/?z=300&rider=bolt&play&frames=3');
  assert.equal(viewUrl('http://h:1/', { name: 't', title: true, q: 'q=low' }), 'http://h:1/?q=low&frames=3');
  assert.equal(viewUrl('http://h:1/', { name: 'f', q: { auto: true }, frames: 5 }), 'http://h:1/?auto&play&frames=5');
  const s = viewScript({ name: 'w', js: 'return 1', workshop: true, orbit: [0.5, 0.1], view: { from: [1, 2, 3], to: [4, 5, 6] } });
  assert.match(s, /return 1/);
  assert.match(s, /t\.workshop\.open\(\);t\.workshop\.orbit\(0\.5, 0\.1\)/);
  assert.match(s, /t\.view\(\[1,2,3\], \[4,5,6\]\)/);
  assert.doesNotThrow(() => new Function(`return ${s}`)); // valid JavaScript
});

test('ship: files map of what changed since the last publish', () => {
  const paths = ['assets/app.js', 'assets/a.webp', 'assets/new.mp3', 'sw.js', 'sw-manifest.json'];
  const cur = { files: { 'assets/app.js': ['h2', 10], 'assets/a.webp': ['a1', 5], 'assets/new.mp3': ['n1', 3] }, sw: 's1' };
  const prev = { files: { 'assets/app.js': ['h1', 10], 'assets/a.webp': ['a1', 5], 'assets/gone.png': ['g', 1], 'index.html': ['i', 1] }, sw: 's1' };
  assert.deepEqual(filesMap(paths, cur, prev), {
    'assets/app.js': 'assets/app.js',
    'assets/new.mp3': 'assets/new.mp3',
    'assets/gone.png': null,
    'sw-manifest.json': 'sw-manifest.json',
  });
  // no baseline: everything; a live manifest (no sw hash): sw.js too
  assert.equal(Object.keys(filesMap(paths, cur, null)).length, 5);
  assert.equal(filesMap(paths, cur, { files: cur.files }).sw, undefined);
  assert.equal(filesMap(paths, cur, { files: cur.files })['sw.js'], 'sw.js');
  assert.deepEqual(Object.keys(filesMap(paths, cur, { files: cur.files, sw: 's1' })), ['sw-manifest.json']);
  assert.equal(warnings(['assets/rider/x.glb', 'assets/big.webp', 'assets/rider/y.glb.wasm'], { 'assets/big.webp': MAX_BYTES + 1 }).length, 2);
});

test('merge_branch: conflict hunks by line, what blocks a merge', () => {
  const text = 'a\n<<<<<<< HEAD\nb\n=======\nc\n>>>>>>> x\nd\n<<<<<<< HEAD\n=======\n>>>>>>> x\n';
  assert.deepEqual(conflictHunks(text), [
    { start: 2, mid: 4, end: 6 },
    { start: 8, mid: 9, end: 10 },
  ]);
  assert.deepEqual(conflictHunks('no markers\n'), []);
  assert.deepEqual(blocking(' M src/main.js\n?? scratch.txt\n?? .claude/worktrees/agent-x/\nUU README.md\n'), [' M src/main.js', 'UU README.md']);
});

test('voices: prompt text, take names, merge checks', () => {
  assert.deepEqual(parseVoice('Lana - Young & Lively (0zj1iWvloMkAXydIFsJR)'), { name: 'Lana - Young & Lively', id: '0zj1iWvloMkAXydIFsJR' });
  assert.equal(parseVoice('nothing').id, null);
  assert.equal(defaultTag('stern ranger, firm (ElevenLabs "Declan Sage", eleven_v4)'), 'stern ranger, firm');
  assert.equal(buildPrompt(['Hi!', 'Bye.'], { tag: 'calm', tags: { 1: 'shouting' } }), '[calm] Hi! [long pause]\n\n[shouting] Bye. [long pause]');
  assert.equal(buildPrompt(['Hi!'], { pause: '' }), 'Hi!');
  assert.equal(takeName('mannequin', 1), 'mannequin');
  assert.equal(takeName('mannequin', 3), 'mannequin.3');

  const before = { a: { file: 'voices/a.mp3', lines: { hup: [{ t: 0.2, d: 1, text: 'Hup!' }] } }, b: { file: 'voices/b.mp3', lines: {} } };
  const after = structuredClone(before);
  after.a.lines.whoo = [{ t: 1.4, d: 0.8, text: 'Whoo!' }];
  assert.deepEqual(changedOthers(before, after, ['a']), []);
  after.b.lines.x = [];
  assert.deepEqual(changedOthers(before, after, ['a']), ['b']);
  assert.deepEqual(lineDiff(before.a, after.a), { moved: [], added: 1, gone: [] });
  const moved = structuredClone(after.a);
  moved.lines.hup[0].t = 0.3;
  assert.equal(lineDiff(before.a, moved).moved.length, 1);
  assert.deepEqual(eventCounts(after.a), { hup: 1, whoo: 1 });
});

test('voices: every speaker in the table has an ElevenLabs voice the tools can parse', () => {
  for (const id of Object.keys(EL_VOICES)) assert.ok(parseVoice(EL_VOICES[id]).id, id);
  for (const id of Object.keys(SCRIPTS)) assert.ok(SCRIPTS[id].lines.length > 0, id);
});

test('make-artifact: the artifact page keeps every <style> of index.html (not just the first)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const out = artifactHtml(html.replace('src="/src/main.js"', 'src="/assets/index-abc.js?v=0123456789"'));
  const want = html.match(/<head>([\s\S]*?)<\/head>/)[1].match(/<style[^>]*>/g);
  assert.ok(want.length >= 3, 'index.html has its three style blocks');
  assert.equal((out.match(/<style[^>]*>/g) || []).length, want.length);
  for (const rule of ['body.navring .nf', '.padhints', '.chips button.loading']) assert.ok(out.includes(rule), rule);
  assert.ok(out.includes('color-scheme: dark'));
  assert.ok(!/<\/?(html|head|body)[ >]/.test(out), 'no document skeleton');
  assert.ok(out.includes('src="/assets/index-abc.js"'), 'the ?v= is dropped');
});
