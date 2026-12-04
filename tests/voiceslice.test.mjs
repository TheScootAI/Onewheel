// Voice lines decoded one at a time (src/voiceslice.js, audio.js say / prepare; the owner: "Can you load the lines while
// they are riding, play them when ready and then discard them?"). Pinned here: the frame table and the byte range of
// every line of every sprite; with ffmpeg, a line cut out decodes sample for sample as the same stretch of the whole
// file; the LRU; the loudness in voices.json; Chatter.upcoming() changes nothing chatter decides; and say() plays a
// line when its decode is back, skips it when that is too late, and a fall's cut stops one still decoding.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mp3Frames, lineSlice, sliceStart, VoiceCache, levelAt, planLines, lineKey, FRAME, PRE_FRAMES } from '../src/voiceslice.js';
import { Chatter } from '../src/chatter.js';

const ROOT = new URL('../public/assets/', import.meta.url);
const voices = JSON.parse(readFileSync(new URL('voices/voices.json', ROOT), 'utf8'));
const sprite = (id) => readFileSync(new URL(voices[id].file, ROOT));

test('every sprite has a frame table, and every line a small byte range that holds all of it', () => {
  for (const [id, e] of Object.entries(voices)) {
    const bytes = sprite(id);
    const tab = mp3Frames(bytes);
    assert.ok(tab, `${id}: mp3 frames`);
    assert.equal(tab.rate, 44100, id);
    assert.equal(tab.skip, 576 + 529, `${id}: LAME header's encoder delay + the decoder's`);
    assert.ok(tab.end > bytes.length - 2000 && tab.end <= bytes.length, `${id}: frames run to the end`);
    const seconds = (tab.offsets.length * FRAME - tab.skip) / tab.rate;
    for (const [ev, ls] of Object.entries(e.lines)) for (const l of ls) {
      assert.ok(l.t + l.d <= seconds + 0.05, `${id} ${l.t}: inside the sprite`);
      const s = lineSlice(tab, l.t, l.d);
      assert.ok(s.from >= tab.offsets[0] && s.to <= tab.end && s.to > s.from, `${id} ${l.t}: range`);
      assert.ok(s.at >= (PRE_FRAMES * FRAME) / tab.rate - 1e-9 || s.from === tab.offsets[0], `${id} ${l.t}: the reservoir's frames come first`);
      assert.ok(s.at + l.d <= (s.frames * FRAME) / tab.rate, `${id} ${l.t}: the whole line is in the slice`);
      // about 8 s of speech; the one longer line is Michelle's on the tutorial's finish card (both its parts, 11.9 s, 85 KB:
      // about 2.3 MB decoded against the 8 MB cache; docs/features/tutorial.md "Voices")
      const most = id === 'michelle' && ev === 'tutFinish' ? 90000 : 60000;
      assert.ok(s.to - s.from < most, `${id} ${l.t}: ${s.to - s.from} bytes`);
    }
  }
});

let ffmpeg = true;
try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  ffmpeg = false;
}

test('a line cut out decodes sample for sample as the same stretch of the whole sprite (ffmpeg, as Chrome)', { skip: !ffmpeg && 'no ffmpeg' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'voiceslice-'));
  const dec = (f) => {
    const r = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
    return new Float32Array(r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength));
  };
  try {
    // rootbeer: a sprite with continuation takes joined on (tools/voice_add.mjs append); karen: one take
    for (const id of ['rootbeer', 'karen']) {
      const bytes = sprite(id);
      const tab = mp3Frames(bytes);
      const whole = dec(fileURLToPathSafe(new URL(voices[id].file, ROOT)));
      const lines = Object.values(voices[id].lines).flat();
      for (const l of [lines[0], lines[Math.floor(lines.length / 2)], lines[lines.length - 1]]) {
        const s = lineSlice(tab, l.t, l.d);
        const f = join(dir, 'cut.mp3');
        writeFileSync(f, bytes.subarray(s.from, s.to));
        const part = dec(f);
        assert.equal(part.length, s.frames * FRAME, `${id} ${l.t}: one frame of samples per frame`);
        const w0 = Math.round(l.t * 44100);
        const j0 = Math.round(sliceStart(s, 44100, part.length / 44100) * 44100);
        let worst = 0;
        for (let k = 0; k < Math.round(l.d * 44100); k++) worst = Math.max(worst, Math.abs(whole[w0 + k] - part[j0 + k]));
        assert.ok(worst < 1e-4, `${id} ${l.t}: worst sample off by ${worst}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
function fileURLToPathSafe(u) {
  return decodeURIComponent(u.pathname);
}

test('a decoder that trims the start of a headerless cut: the line is found that much earlier', () => {
  const s = { frames: 20, at: 0.3 };
  assert.equal(sliceStart(s, 44100, (20 * FRAME) / 44100), 0.3);
  assert.ok(Math.abs(sliceStart(s, 44100, (20 * FRAME - 1105) / 44100) - (0.3 - 1105 / 44100)) < 1e-9);
  // more than two frames short is not believed (a decoder that trims the end instead)
  assert.ok(Math.abs(sliceStart(s, 44100, (20 * FRAME - 5000) / 44100) - (0.3 - (2 * FRAME) / 44100)) < 1e-9);
});

test('the LRU: capped in bytes, least recently used out first, one decode per line however often it is asked', async () => {
  const c = new VoiceCache(100);
  let decodes = 0;
  const dec = (bytes) => () => {
    decodes++;
    return Promise.resolve({ buf: {}, bytes });
  };
  const [a, a2] = await Promise.all([c.get('a', dec(40)), c.get('a', dec(40))]);
  assert.equal(a, a2);
  assert.equal(decodes, 1);
  await c.get('b', dec(40));
  c.peek('a'); // a used: b is now the oldest
  await c.get('c', dec(40));
  assert.ok(c.has('a') && c.has('c') && !c.has('b'));
  assert.equal(c.bytes, 80);
  // one bigger than the cap stays (the newest is kept), alone
  await c.get('big', dec(500));
  assert.deepEqual([...c.map.keys()], ['big']);
  // a failed decode is not cached and can be asked again
  await assert.rejects(c.get('x', () => Promise.reject(new Error('no'))));
  assert.ok(!c.pending.has('x') && !c.has('x'));
});

test('voices.json carries every sprite\'s loudness at 44.1 and 48 kHz (no whole sprite decoded to level it)', () => {
  for (const [id, e] of Object.entries(voices)) {
    for (const r of ['44100', '48000']) assert.ok(e.level && e.level[r].rms > 0.1 && e.level[r].peak > 0.5 && e.level[r].peak <= 1, `${id} ${r}`);
    assert.equal(levelAt(e, 48000), e.level['48000']);
    assert.equal(levelAt(e, 44100), e.level['44100']);
    assert.equal(levelAt(e, 96000), e.level['48000'], 'the nearest rate');
  }
  assert.equal(levelAt({ file: 'x' }, 48000), null);
});

test('planLines: one variant, or all of an event; each line once; no more than the seconds asked', () => {
  const bank = { gent: { otherFall: [{ t: 1, d: 2 }, { t: 4, d: 2 }, { t: 7, d: 2 }], ouch: [{ t: 10, d: 0.5 }] }, karen: { karen: [{ t: 0.2, d: 3 }] } };
  assert.deepEqual(planLines(bank, [{ character: 'gent', event: 'otherFall', variant: 1 }]), [{ character: 'gent', t: 4, d: 2 }]);
  assert.equal(planLines(bank, [{ character: 'gent', event: 'otherFall' }, { character: 'gent', event: 'otherFall' }]).length, 3);
  assert.deepEqual(planLines(bank, [{ character: 'karen', event: 'karen', variant: 3 }]), [{ character: 'karen', t: 0.2, d: 3 }], 'a variant wraps, as chatter picks it');
  assert.equal(planLines(bank, [{ character: 'gent', event: 'otherFall' }], 4.5).length, 2);
  assert.deepEqual(planLines(bank, [{ character: 'nobody', event: 'x' }, null]), []);
  assert.equal(lineKey('gent', 4), 'gent@4');
});

/** A ride's worth of events, fed to a chatter; `look` true asks upcoming() every step as main.js does. */
function ride(look) {
  const bank = {};
  for (const c of ['rootbeer', 'howlau', 'gent']) {
    bank[c] = {};
    for (const [ev, list] of Object.entries(voices[c].lines)) bank[c][ev] = list;
  }
  for (const id of ['parkranger', 'karen']) bank[id] = voices[id].lines;
  const ch = new Chatter(bank, 0x7f1047);
  const said = [];
  const asked = [];
  const s = { riding: true, player: 'rootbeer', friends: ['howlau', 'gent'], dist: [8, 12], down: [false, false], ponder: [false, false], speed: 6, crashed: false, gap: [5, -3], inRut: false };
  ch.event({ type: 'start' });
  for (let i = 0; i < 60 * 400; i++) {
    const t = i / 60;
    if (i % 900 === 300) ch.event({ type: 'crash', who: 'player', cause: 'nosedive' });
    if (i % 700 === 100) ch.event({ type: 'bonk', who: 0 });
    if (i % 1300 === 50) ch.event({ type: 'air', who: 1, airTime: 1 });
    if (i % 2000 === 1000) ch.event({ type: 'shout', event: 'karen', variant: 2, text: 'x', label: 'Karen', dist: 10 });
    if (i % 500 === 200) ch.event({ type: 'passed', who: i % 1000 === 200 ? 0 : 1 });
    const line = ch.update(1 / 60, s);
    if (look) for (const w of ch.upcoming()) asked.push(w);
    if (line) said.push([+t.toFixed(3), line.character, line.event, line.variant, line.t]);
  }
  return { said, asked };
}

test('Chatter.upcoming() is read only: the same ride says the same lines at the same moments with or without it', () => {
  const plain = ride(false);
  const looked = ride(true);
  assert.deepEqual(looked.said, plain.said);
  assert.ok(plain.said.length > 20, `${plain.said.length} lines said`);
  // and what it named covers what was then said (conversations: their next turn; the rest: the queued events)
  const named = new Set(looked.asked.map((w) => w.character + ':' + w.event));
  const covered = plain.said.filter(([, c, ev]) => named.has(c + ':' + ev)).length;
  assert.ok(covered / plain.said.length > 0.8, `${covered} of ${plain.said.length} said lines were named ahead`);
});

// --- say() against a fake context: decode on demand, play when ready, skip when late, a cut stops one waiting
function fakeCtx(decodeMs) {
  const param = () => ({ value: 1, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), pan: param(), connect: (to) => to, start(...a) {
    this.started = a;
  }, stop() {} });
  const ctx = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    sources: [],
    createGain: node,
    createStereoPanner: node,
    createBufferSource() {
      const n = node();
      ctx.sources.push(n);
      return n;
    },
    decodeAudioData(ab, ok) {
      // a cut of n frames decodes to n * 1152 samples (at 44.1 kHz; resampled to the context's rate)
      const frames = Math.round(ab.byteLength / 182.86);
      const len = Math.round((frames * FRAME * 48000) / 44100);
      const buf = { length: len, numberOfChannels: 1, duration: len / 48000, bytes: ab.byteLength };
      setTimeout(() => ok(buf), decodeMs());
    },
  };
  return ctx;
}
async function voiced(decodeMs) {
  const { Sound } = await import('../src/audio.js');
  const s = new Sound();
  s.ctx = fakeCtx(decodeMs);
  s.master = { connect: (to) => to };
  s.duckBus = { gain: { cancelScheduledValues() {}, setTargetAtTime() {} } };
  s.voiceIndex = { karen: voices.karen, gent: voices.gent };
  s.voiceBytes.set('karen', Promise.resolve(sprite('karen').buffer.slice(0)));
  s.voiceBytes.set('gent', Promise.resolve(sprite('gent').buffer.slice(0)));
  s._decodeVoices();
  for (let i = 0; i < 50 && !(s.voiceLines.karen && s.voiceLines.gent); i++) await new Promise((r) => setTimeout(r, 5));
  return s;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('say(): a line not decoded yet plays as soon as it is; one decoded ahead plays at once; the sprite is never decoded whole', async () => {
  const s = await voiced(() => 5);
  assert.ok(s.voiceLines.karen && s.voiceLines.gent, 'probe decoded: playable');
  assert.ok(Math.abs(s.voiceBufs.get('karen').gain - Math.min(0.11 / voices.karen.level['48000'].rms, 0.41 / voices.karen.level['48000'].peak)) < 1e-12, 'the loudness from voices.json');
  assert.ok(!s.voiceBufs.get('gent').buf, 'gent is cut per line, not decoded whole');
  const line = { character: 'gent', event: 'otherFall', ...voices.gent.lines.otherFall[1] };
  const n0 = s.ctx.sources.length;
  assert.equal(s.say(line), true);
  assert.equal(s.ctx.sources.length, n0, 'not yet');
  await wait(30);
  assert.equal(s.ctx.sources.length, n0 + 1, 'played once decoded');
  const src = s.ctx.sources.at(-1);
  assert.ok(Math.abs(src.started[1] - (PRE_FRAMES * FRAME) / 44100) < 0.03, `starts ${src.started[1]} s into the cut, after the reservoir frames`);
  // decoded ahead: at once
  s.prepare([{ character: 'gent', event: 'otherFall', variant: 2 }]);
  await wait(30);
  const n1 = s.ctx.sources.length;
  s.say({ character: 'gent', event: 'otherFall', ...voices.gent.lines.otherFall[2] });
  assert.equal(s.ctx.sources.length, n1 + 1, 'played in the same call');
  const st = s.voiceStats();
  assert.ok(st.resident > 0 && st.resident < 3e6, `resident ${st.resident} bytes`);
  assert.equal(st.skipped, 0);
  assert.deepEqual(st.whole, []);
});

test('say(): later than VOICE_LATE it is skipped; a cut (stopSong) stops a conversation line still decoding', async () => {
  const s = await voiced(() => 5);
  s._decode = (bytes) => new Promise((ok) => setTimeout(() => ok({ length: 48000, numberOfChannels: 1, duration: 1 }), 350)); // a phone choking
  const n0 = s.ctx.sources.length;
  assert.equal(s.say({ character: 'gent', event: 'passed', ...voices.gent.lines.passed[0] }), true);
  await wait(420);
  assert.equal(s.ctx.sources.length, n0, 'too late: not played');
  assert.equal(s.voiceStats().skipped, 1);
  s._decode = (bytes) => new Promise((ok) => setTimeout(() => ok({ length: 48000 * 3, numberOfChannels: 1, duration: 3 }), 20));
  s.say({ character: 'gent', event: 'convo', ...voices.gent.lines.convo[0] });
  s.say({ character: 'gent', event: 'ouch', ...voices.gent.lines.ouch[0] }); // (what cut it off, asked for in the same step)
  s.stopSong();
  await wait(60);
  assert.equal(s.ctx.sources.length, n0 + 1, 'the conversation line cut before it started; the ouch played');
  assert.equal(s.voiceStats().skipped, 2);
});

/** A duck gain that records what is asked of it: [what, value, time]. */
function duckRecorder() {
  const log = [];
  return { log, gain: { cancelScheduledValues: (t) => log.push(['cancel', null, t]), setTargetAtTime: (v, t) => log.push(['target', v, t]) } };
}
test('the duck: back to the siren level (not full) under the siren; a cut song brings the bed back now, not at the line end', async () => {
  const s = await voiced(() => 1);
  const line = { character: 'gent', event: 'convo', ...voices.gent.lines.convo[0] };
  const ouch = { character: 'gent', event: 'ouch', ...voices.gent.lines.ouch[0] };
  s.prepare([{ character: 'gent', event: 'convo', variant: 0 }, { character: 'gent', event: 'ouch', variant: 0 }]);
  await wait(30);
  // under the siren (audio.js siren(): the bed already stepped back to SIREN_DUCK), the line's duck returns to it
  s.duckBus = duckRecorder();
  s.sir = { stand: 'in' };
  assert.equal(s.say(line), true);
  const back = s.duckBus.log.filter(([w]) => w === 'target').at(-1);
  assert.equal(back[1], 0.6, `the bed comes back to the siren's duck, not ${back[1]}`);
  s.sir = null;
  // a conversation line cut half way (a fall): the bed comes back now, and nothing later sends it anywhere
  s.duckBus = duckRecorder();
  s.ctx.currentTime = 10;
  s.say(line);
  s.ctx.currentTime = 10.5;
  s.stopSong();
  const log = s.duckBus.log;
  const cancel = log.findLastIndex(([w, , t]) => w === 'cancel' && t === 10.5);
  assert.ok(cancel > 0, 'the scheduled return at the line end is cancelled');
  const after = log.slice(cancel + 1);
  assert.deepEqual(after.map(([w, v]) => [w, v]), [['target', 1]], 'and the bed rises at once');
  assert.ok(after[0][2] <= 10.55, `at ${after[0][2]}`);
  // a newer line holds the duck: a stale stopSong leaves it alone
  s.duckBus = duckRecorder();
  s.say(line);
  s.say(ouch);
  const n = s.duckBus.log.length;
  s.stopSong();
  assert.equal(s.duckBus.log.length, n, 'the ouch keeps its duck');
  // a line started under the siren, and the siren gone before it ends: the bed comes back to full, not stuck at the siren's duck
  s.duckBus = duckRecorder();
  s.ctx.currentTime = 20;
  s.sir = { g: { gain: { setTargetAtTime() {} } }, osc: [] };
  s.say(ouch);
  s.ctx.currentTime = 20.1;
  s.siren(0);
  assert.equal(settled(s.duckBus.log), 1, 'full once the line is over');
  // and the siren coming in under a line: the bed stays down for the line, then settles at the siren's duck
  s.duckBus = duckRecorder();
  s.ctx.currentTime = 30;
  s.say(ouch);
  s.sir = { g: { gain: { setTargetAtTime() {} } }, osc: [] }; // (siren() builds its oscillators first; the duck is what is pinned here)
  s.ctx.currentTime = 30.1;
  s._duckBack(30.1, 0.3);
  assert.equal(settled(s.duckBus.log), 0.6);
  s.sir = null;
});
/** Where a recorded duck ends up: cancelScheduledValues(t) drops what was scheduled from t on; the latest target wins. */
function settled(log) {
  let ev = [];
  for (const [w, v, t] of log) {
    if (w === 'cancel') ev = ev.filter((e) => e.t < t);
    else ev.push({ v, t });
  }
  return ev.reduce((a, e) => (e.t >= a.t ? e : a), { v: null, t: -Infinity }).v;
}
