// Art styles: the registry and the pick (src/styles.js), the launch page's tiles (index.html) and the entry tag
// the launch page loads the game by (tools/make-artifact.mjs deferEntry). docs/features/art-styles-plan.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ART_KEY, DEFAULT_STYLE, STYLES, STYLE_NAME, KIT, styleOf, styleReady, readyStyles, pickStyle, savedStyle, saveStyle } from '../src/styles.js';
import { STYLE_KEY } from '../src/boardstyle.js';
import { deferEntry, artifactHtml, ENTRY_CARRIER } from '../tools/make-artifact.mjs';

const P = (q) => new URLSearchParams(q);
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
const broken = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); } };

test('the registry is the owner’s, in his order, Original first and the default; no Journey, no Ink, no Storybook, no Watercolour', () => {
  assert.deepEqual(STYLES.map((s) => s.id), ['default', 'lowpoly', 'pixar', 'cartoon']);
  assert.deepEqual(STYLES.map((s) => s.label), ['Original', 'Low-poly', 'Pixar', 'Cartoon']);
  assert.equal(DEFAULT_STYLE, 'default');
  assert.equal(STYLES[0].status, 'ready', 'Original can always be had');
  for (const s of STYLES) {
    assert.ok(s.status === 'ready' || s.status === 'soon', s.id);
    assert.ok(s.kit === null || s.kit === s.id, `${s.id}: a kit is named after its style`);
    assert.ok(Object.isFrozen(s));
  }
  assert.equal(styleOf('default').kit, null, 'Original draws the scans and the grown trees');
  assert.deepEqual(STYLES.filter((s) => s.kit).map((s) => s.id), ['lowpoly', 'pixar'], 'the two that build their own objects');
  for (const not of ['journey', 'ink']) assert.equal(styleOf(not), null, not);
  assert.ok(Object.isFrozen(STYLES));
  assert.equal(ART_KEY, 'tf-style');
  assert.notEqual(ART_KEY, STYLE_KEY, 'the Workshop’s board colours have their own key');
});

test('in Node there is no page: the style is Original, whatever is asked or saved', () => {
  assert.equal(STYLE_NAME, 'default');
  assert.equal(KIT, null);
  assert.equal(pickStyle(null), 'default');
  assert.equal(pickStyle(null, 'default', 'default'), 'default');
});

test('pickStyle: the launch page’s pick, then ?style=, then the saved one, then Original; only what is ready', () => {
  const ready = readyStyles();
  assert.ok(ready.includes('default'));
  assert.equal(pickStyle(P('')), 'default');
  assert.equal(pickStyle(P('style=default')), 'default');
  for (const s of STYLES) {
    const want = s.status === 'ready' ? s.id : 'default';
    assert.equal(pickStyle(P('style=' + s.id)), want, `?style=${s.id}`);
    assert.equal(pickStyle(P(''), s.id), want, `saved ${s.id}`);
    assert.equal(pickStyle(P(''), null, s.id), want, `tapped ${s.id}`);
    assert.equal(styleReady(s.id), s.status === 'ready');
  }
  for (const bad of ['Default', 'classic', 'journey', 'ink', 'constructor', '__proto__', 'toString', 'hasOwnProperty', '', ' ', 'oil']) {
    assert.equal(pickStyle(P('style=' + encodeURIComponent(bad))), 'default', bad);
    assert.equal(pickStyle(P(''), bad), 'default', 'saved ' + bad);
    assert.equal(pickStyle(P(''), null, bad), 'default', 'tapped ' + bad);
    assert.equal(styleReady(bad), false);
  }
  for (const odd of [null, undefined, 0, 1, {}, [], ['default']]) assert.equal(styleReady(odd), false);
});

test('pickStyle’s order, with a second ready style (a registry of its own shape is not needed: the order is the loop)', () => {
  // With one ready style every answer is `default`, so the order is read off the source: hint, URL, saved.
  const src = readFileSync(new URL('../src/styles.js', import.meta.url), 'utf8');
  assert.ok(/for \(const id of \[hint, params\.get\('style'\), saved\]\) if \(styleReady\(id\)\) return id;/.test(src));
  if (readyStyles().length > 1) {
    const [a, b] = readyStyles();
    assert.equal(pickStyle(P('style=' + a), b), a, 'the URL beats the save');
    assert.equal(pickStyle(P('style=' + a), a, b), b, 'a tap on the launch page beats both');
    assert.equal(pickStyle(P('style=nonsense'), b), b, 'a bad URL falls to the save');
  }
});

// Styles the owner had removed (2026-12-05: "Remove storybook art style."; "Remove water color art style"). A returning player who saved one, or an
// old link that asks for one, gets Original, without an error; nothing of theirs is left in the code or the page.
const REMOVED = ['storybook', 'watercolor'];
test('a removed style, saved or asked for by address, falls back to Original', () => {
  for (const id of REMOVED) {
    assert.equal(styleOf(id), null, id);
    assert.equal(styleReady(id), false, id);
    assert.equal(pickStyle(P('style=' + id)), 'default', `?style=${id}`);
    assert.equal(pickStyle(P(''), id), 'default', `saved ${id}`);
    assert.equal(pickStyle(P(''), null, id), 'default', `tapped ${id}`);
    assert.equal(pickStyle(P('style=' + id), id, id), 'default', `${id} everywhere`);
    assert.equal(pickStyle(P(''), savedStyle(store({ 'tf-style': id }))), 'default', `a real save of ${id}`);
    const t = store();
    assert.equal(saveStyle(id, t), false, `${id} is never written`);
    assert.equal(t.m.size, 0);
    assert.ok(!html.includes(`data-style="${id}"`) && !html.includes(`data-style='${id}'`), `${id}: no tile, no strip, no menu skin`);
    assert.ok(!existsSync(new URL(`../public/assets/styles/${id}.webp`, import.meta.url)), `${id}.webp is gone`);
    assert.ok(!existsSync(new URL(`../src/${id}`, import.meta.url)), `src/${id}/ is gone`);
    assert.ok(!existsSync(new URL(`../docs/features/style-${id}.md`, import.meta.url)), `style-${id}.md is gone`);
  }
  // the launch page's own script: a saved id with no tile is not selected, so Original is
  const script = html.slice(html.lastIndexOf('<script>'));
  assert.ok(script.includes('if (!hit) return false;') && script.includes("if (!byAddress && !select(saved)) select('default');"));
});

test('the save: only a ready style is written, a broken storage is a quiet no', () => {
  const s = store();
  assert.equal(savedStyle(s), null);
  assert.equal(saveStyle('default', s), true);
  assert.equal(s.m.get('tf-style'), 'default');
  assert.equal(savedStyle(s), 'default');
  for (const bad of ['journey', 'constructor', '', null]) assert.equal(saveStyle(bad, store()), false, String(bad));
  for (const soon of STYLES.filter((x) => x.status === 'soon')) {
    const t = store();
    assert.equal(saveStyle(soon.id, t), false, soon.id);
    assert.equal(t.m.size, 0);
  }
  assert.equal(savedStyle(broken), null);
  assert.equal(savedStyle(null), null);
  assert.equal(saveStyle('default', broken), false);
  assert.equal(savedStyle(store({ 'tf-style': 'journey' })), 'journey', 'read as it is: pickStyle is the validator');
  assert.equal(pickStyle(P(''), 'journey'), 'default');
});

test('styles.js is headless: no three.js, no document, and timeofday.js / boardstyle.js are not its business', () => {
  const src = readFileSync(new URL('../src/styles.js', import.meta.url), 'utf8');
  assert.ok(!/^import /m.test(src), 'no imports at all');
  assert.ok(!/\bdocument\b/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'no DOM');
});

// --- the launch page's tiles mirror the registry ---
const launch = html.slice(html.indexOf('<div id="launch"'), html.indexOf('<div id="loading"'));
const tiles = [...launch.matchAll(/<button data-style="([^"]+)" role="radio" aria-checked="(true|false)"( class="sel")?( disabled)?><img src="assets\/styles\/([^"]+)\.webp" alt="" width="320" height="180" loading="eager" decoding="async" \/><b>([^<]+)<\/b>(<small>soon<\/small>)?<\/button>/g)].map((m) => ({ id: m[1], checked: m[2] === 'true', sel: !!m[3], disabled: !!m[4], img: m[5], label: m[6], soon: !!m[7] }));

test('the launch page has one tile per style, in order, with the registry’s labels; a style not ready is disabled', () => {
  assert.equal((launch.match(/<button data-style=/g) || []).length, STYLES.length, 'every tile is written the one way the test reads');
  assert.deepEqual(tiles.map((t) => t.id), STYLES.map((s) => s.id));
  assert.deepEqual(tiles.map((t) => t.label), STYLES.map((s) => s.label));
  for (const [i, s] of STYLES.entries()) {
    assert.equal(tiles[i].disabled, s.status !== 'ready', `${s.id}: disabled exactly when not ready (flip both: src/styles.js and index.html)`);
    assert.equal(tiles[i].soon, s.status !== 'ready', `${s.id}: "soon" exactly when not ready`);
    assert.equal(tiles[i].sel, s.id === DEFAULT_STYLE, `${s.id}: Original is the one picked in the markup`);
    assert.equal(tiles[i].checked, s.id === DEFAULT_STYLE);
  }
  assert.ok(/<div id="stylePick" role="radiogroup" aria-labelledby="styleLabel">/.test(launch));
  for (const s of STYLES) assert.ok(html.includes(`#stylePick [data-style='${s.id}'] { --sw:`), `${s.id} has its colour strip`);
});

test('every tile shows a screenshot of its style, ready or not: public/assets/styles/<id>.webp, small, sized in the markup', () => {
  // (the owner: "should show a screenshot of each art style"; "Fine to show them": the ones not ready keep their picture)
  for (const [i, s] of STYLES.entries()) {
    assert.equal(tiles[i].img, s.id, `${s.id}: its own picture`);
    const file = new URL(`../public/assets/styles/${s.id}.webp`, import.meta.url);
    assert.ok(existsSync(file), `${s.id}.webp exists`);
    const buf = readFileSync(file);
    assert.equal(buf.toString('ascii', 0, 4) + buf.toString('ascii', 8, 12), 'RIFFWEBP', `${s.id}.webp is a WebP`);
    assert.ok(buf.length <= 16 * 1024, `${s.id}.webp is ${buf.length} bytes: keep the launch page light (<= 16 KB each)`);
  }
});

test('the launch page is static and shown from the first paint; the loading screen waits behind html.tf-go', () => {
  assert.ok(/<div id="launch" class="overlay">/.test(html), 'not hidden in the markup: no script has to show it');
  assert.ok(html.includes('html.tf-go #launch { display: none; }'));
  assert.ok(html.includes('html:not(.tf-go) #loading { display: none; }'));
  assert.ok(html.includes('<style id="launch-style">'), 'its own style block (the artifact page keeps every one)');
  // the skip rule is decided before #launch is parsed, and is the only copy
  const decide = html.indexOf('window.__tfLaunch = { skip: skip');
  assert.ok(decide > 0 && decide < html.indexOf('<div id="launch"'), 'decided before the launch page is parsed (no flash on a skipped load)');
  assert.ok(/skip = p\.has\('play'\) \|\| p\.has\('nolaunch'\) \|\| \+\(p\.get\('frames'\) \|\| 0\) > 0;/.test(html));
  assert.ok(html.includes("sessionStorage.getItem('tf-launched') === '1'"));
  assert.ok(html.includes("if (p.has('launch')) skip = false;"));
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const gone of ['tf-launched\')', "params.has('nolaunch')", 'dismissLaunch', "getElementById('launchBtn')"]) assert.ok(!main.includes(gone), `main.js no longer has ${gone}: the page owns the launch screen`);
  assert.ok(main.includes('window.__tfLaunch'));
});

test('the launch script: the tap makes the sound context, saves the pick, and asks for the game once', () => {
  const script = html.slice(html.lastIndexOf('<script>'));
  assert.ok(script.includes("if (!byAddress) try { localStorage.setItem('tf-style', L.style); }"), 'a pick made here is remembered under ART_KEY; a style asked for by address (?style=) is used, never saved');
  assert.ok(script.includes('var byAddress = select(asked);') && /L\.style = id;\s*byAddress = false;/.test(script), 'any pick after that is the player’s own');
  assert.ok(script.includes("'Could not load the game'") && script.includes('padRetry()'), 'a page that lost its carrier says so');
  assert.ok(script.includes(`'${ART_KEY}'`));
  assert.ok(script.includes("sessionStorage.setItem('tf-launched', '1')"));
  assert.ok(script.includes('window.__tfAudio = new AC()'), 'the context is made inside the gesture');
  assert.equal((script.match(/audio\(\);/g) || []).length, 5, 'a tile tap, the Float tap, the Learn to ride tap, Enter / Space and any tap or key on the page (it starts the menu music) are gestures; a controller press is not');
  assert.ok(/addEventListener\(t, function \(\) \{ if \(!started\) audio\(\); \}, true\)/.test(script), 'the page-wide gesture stops once the game is asked for (Sound.start owns the context then)');
  assert.equal((script.match(/createElement\('script'\)/g) || []).length, 1, 'one place asks for the game');
  assert.ok(script.includes("getElementById('tfApp')"));
  assert.ok(script.includes("l.rel = 'modulepreload'") && script.includes('l.href = src'), 'the bytes are fetched ahead from the same URL');
  const audio = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  assert.ok(audio.includes('window.__tfAudio'), 'audio.js adopts it');
});

test('deferEntry: the entry tag becomes an inert carrier, once; the dev client is left alone', () => {
  const built = '<head><script type="module" crossorigin src="./assets/app.js?v=0123456789"></script></head><body><p>x</p></body>';
  const d = deferEntry(built);
  assert.equal(d, '<head><script type="text/plain" id="tfApp" data-src="./assets/app.js?v=0123456789"></script></head><body><p>x</p></body>');
  assert.equal(deferEntry(d), d, 'idempotent');
  assert.equal(d.match(ENTRY_CARRIER)[1], './assets/app.js?v=0123456789');
  const dev = '<script type="module" src="/@vite/client"></script><body><script type="module" src="/src/main.js"></script></body>';
  assert.equal(deferEntry(dev), '<script type="module" src="/@vite/client"></script><body><script type="text/plain" id="tfApp" data-src="/src/main.js"></script></body>');
  // the real page: exactly one module script in the source, and none after
  assert.equal((html.match(/<script type="module"/g) || []).length, 1);
  const out = deferEntry(html);
  assert.equal((out.match(/<script type="module"/g) || []).length, 0);
  assert.equal(out.match(ENTRY_CARRIER)[1], '/src/main.js');
  assert.ok(out.indexOf('id="tfApp"') < out.lastIndexOf('<script>'), 'the carrier is parsed before the script that reads it');
});

test('the artifact page: the carrier comes first (the head is not kept), with no ?v=, and the app is named once', () => {
  const built = deferEntry(html).replace(/<script type="text\/plain" id="tfApp"[^>]*><\/script>/, '').replace('</head>', '<script type="text/plain" id="tfApp" data-src="./assets/app.js?v=0123456789"></script></head>');
  const out = artifactHtml(built);
  assert.equal((out.match(/id="tfApp"/g) || []).length, 1);
  assert.ok(out.includes('<script type="text/plain" id="tfApp" data-src="./assets/app.js"></script>'));
  assert.ok(out.indexOf('id="tfApp"') < out.indexOf('<div id="launch"'), 'before the body');
  assert.ok(!/<script type="module"/.test(out), 'nothing loads the game but the launch script');
  assert.ok(out.includes('<style id="launch-style">') && out.includes('<div id="stylePick"'));
  assert.ok(!/<\/?(html|head|body)[ >]/.test(out), 'no document skeleton');
});

test('Learn to ride on the launch page is always the Original look, and saves no pick', () => {
  const script = html.slice(html.lastIndexOf('<script>'));
  assert.ok(script.includes("float('tap', true)") && /if \(learn\) \{\s*[^]*select\('default'\);\s*byAddress = true;/.test(script), 'the tutorial button picks Original and never saves it');
  assert.equal(pickStyle(new URLSearchParams('tutorial=1&style=pixar'), 'cartoon', 'lowpoly'), 'default', 'a tutorial address is Original whatever was tapped or saved');
});

test('the launch page tells iPhone Safari to Add to Home Screen (landscape in the browser has bars)', () => {
  assert.ok(html.includes('id="launchA2hs" type="button" hidden') && html.includes('id="a2hsCard" hidden') && html.includes('Add to Home Screen') && html.includes('Play full screen') && html.includes('href="icons/icon-192.png"'), 'a phone with the game\'s own icon, and this phone\'s steps');
  assert.ok(html.slice(html.lastIndexOf('<script>')).includes("navigator.standalone === false && window.self === window.top"), 'only iPhone Safari itself, not an installed app or an embedded page');
});
