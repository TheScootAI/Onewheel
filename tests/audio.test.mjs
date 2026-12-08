// src/audio.js against a fake AudioContext that behaves like the strictest phone browser: resume()
// only works inside a gesture. What must hold (the owner: "when i start a ride the sound is gone
// until i touch the screen again"): once sound runs, a pause and a Resume or Ride pressed on a
// controller (no gesture) leave it running; the pause is a muted gain, never ctx.suspend(); one
// context for the whole visit and its looping sources started once; a tap on the paused menu wakes a
// context iOS has parked ('interrupted'); and a parked context is asked again on its statechange.
// (This pins the code's behaviour under that assumption; how a real iPhone behaves is untestable here.)

import test from 'node:test';
import assert from 'node:assert/strict';

let gesture = false; // inside a tap?
const made = [];

function param(v = 0) {
  return {
    value: v,
    setTargetAtTime(x) {
      this.value = x; // (the target is what matters here)
    },
    setValueAtTime(x) {
      this.value = x;
    },
    linearRampToValueAtTime(x) {
      this.value = x;
    },
    cancelScheduledValues() {},
  };
}
function node(kind) {
  const n = {
    kind,
    started: 0,
    connect: (to) => to,
    start() {
      n.started++;
    },
    stop() {},
  };
  for (const p of ['gain', 'frequency', 'Q', 'detune', 'playbackRate', 'pan']) n[p] = param(1);
  return n;
}
class FakeContext {
  constructor() {
    this.state = 'suspended';
    this.sampleRate = 8000;
    this.currentTime = 0;
    this.destination = node('destination');
    this.nodes = [];
    this.suspends = 0;
    made.push(this);
  }
  _set(s) {
    if (this.state === s) return;
    this.state = s;
    if (this.onstatechange) this.onstatechange();
  }
  resume() {
    if (gesture) this._set('running');
    return Promise.resolve();
  }
  suspend() {
    this.suspends++;
    this._set('suspended');
    return Promise.resolve();
  }
  _n(kind) {
    const n = node(kind);
    this.nodes.push(n);
    return n;
  }
  createGain() {
    return this._n('gain');
  }
  createDynamicsCompressor() {
    return this._n('comp');
  }
  createBiquadFilter() {
    return this._n('filter');
  }
  createWaveShaper() {
    return this._n('shaper');
  }
  createOscillator() {
    return this._n('osc');
  }
  createBufferSource() {
    return this._n('source');
  }
  createStereoPanner() {
    return this._n('panner');
  }
  createBuffer(ch, len) {
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { duration: len / this.sampleRate, getChannelData: (i) => data[i] };
  }
  decodeAudioData() {}
}
globalThis.window = { AudioContext: FakeContext, addEventListener() {} };

const { Sound } = await import('../src/audio.js');

function tap(fn) {
  gesture = true;
  try {
    fn();
  } finally {
    gesture = false;
  }
}

test('a pause and a controller Resume keep sound running, muted in between', () => {
  const s = new Sound();
  tap(() => s.start()); // the launch tap
  const ctx = s.ctx;
  assert.equal(ctx.state, 'running');
  const loops = ctx.nodes.filter((n) => n.kind === 'source' || n.kind === 'osc').map((n) => n.started);
  assert.ok(loops.length > 0 && loops.every((k) => k === 1), 'every looping source started once');

  s.setPaused(true); // P, or the pad's Start
  assert.equal(ctx.suspends, 0, 'the pause never suspends the context');
  assert.equal(ctx.state, 'running');
  assert.equal(s.mute.gain.value, 0, 'the pause mutes');

  s.start(); // Resume or Ride by controller: no gesture
  assert.equal(s.ctx, ctx, 'one context for the visit');
  assert.equal(ctx.state, 'running', 'sound is still there after a controller start');
  assert.equal(s.mute.gain.value, 1, 'un-muted');
  assert.equal(s.paused, false);
});

test('the Ride over screen then the menu then Ride by controller: still running', () => {
  const s = new Sound();
  tap(() => s.start());
  s.setPaused(true); // freshRide(false): the title screen
  s.start();
  assert.equal(s.ctx.state, 'running');
  assert.equal(s.ctx.suspends, 0);
});

test('a tap on the paused menu wakes a context iOS parked', () => {
  const s = new Sound();
  tap(() => s.start());
  s.setPaused(true);
  s.ctx._set('interrupted'); // a call, the page hidden: iOS parks it
  assert.equal(s.ctx.state, 'interrupted', 'no gesture: the retry is refused');
  tap(() => s.unlock()); // any tap on the pause menu (main.js's capture listener)
  assert.equal(s.ctx.state, 'running', 'unlock works while paused');
  s.start();
  assert.equal(s.ctx.state, 'running');
  assert.equal(s.mute.gain.value, 1);
});

test('a parked context is asked again on its statechange, and wake() alone never throws', () => {
  const s = new Sound();
  tap(() => s.start());
  let asked = 0;
  const resume = s.ctx.resume.bind(s.ctx);
  s.ctx.resume = () => {
    asked++;
    return resume();
  };
  s.ctx._set('interrupted');
  assert.ok(asked >= 1, 'statechange asks to resume');
  clearTimeout(s.wakeTimer);
  s.ctx.resume = () => {
    throw new Error('NotAllowedError');
  };
  assert.doesNotThrow(() => s.wake());
});

test('a context built outside a gesture (a controller dismissed the launch screen) runs on the first tap', () => {
  const s = new Sound();
  s.start(); // no gesture
  assert.equal(s.ctx.state, 'suspended');
  assert.equal(s.running, false);
  tap(() => s.unlock());
  assert.equal(s.running, true);
  assert.equal(made.filter((c) => c === s.ctx).length, 1);
});

test('the launch page’s tap made the context before this file was fetched: start() adopts it, running, and makes no second one', () => {
  // (index.html's inline script: `window.__tfAudio = new AC()` and resume() inside the tap; docs/features/art-styles-plan.md)
  let pre;
  tap(() => {
    pre = new window.AudioContext();
    pre.resume();
  });
  window.__tfAudio = pre;
  const before = made.length;
  const s = new Sound();
  s.start(); // at boot, outside any gesture
  clearTimeout(s.wakeTimer);
  assert.equal(s.ctx, pre, 'the same context');
  assert.equal(made.length, before, 'none made');
  assert.equal(s.running, true, 'sound runs with no further tap: a ride started by a controller button has it');
  assert.equal(window.__tfAudio, null, 'taken once');
  assert.ok(pre.nodes.some((n) => (n.kind === 'source' || n.kind === 'osc') && n.started === 1), 'the soundscape was built on it');

  // a closed one is not adopted; and with none there, start() makes its own as it always did
  const closed = Object.assign(new window.AudioContext(), { state: 'closed' });
  window.__tfAudio = closed;
  const s2 = new Sound();
  s2.start();
  clearTimeout(s2.wakeTimer);
  assert.notEqual(s2.ctx, closed);
  assert.equal(s2.ctx.state, 'suspended');
  window.__tfAudio = null;
});

test('the page in the background: sound muted, context parked, no re-wake until it is back', () => {
  const s = new Sound();
  tap(() => s.start());
  s.hide();
  assert.equal(s.ctx.state, 'suspended', 'the speaker is let go');
  let asked = 0;
  const resume = s.ctx.resume.bind(s.ctx);
  s.ctx.resume = () => {
    asked++;
    return resume();
  };
  s.wake();
  assert.equal(asked, 0, 'a hidden page does not ask for the speaker back');
  s.show();
  assert.ok(asked >= 1, 'back in front: ask again');
  assert.equal(s.mute.gain.value, 1);
});

test('back in front while paused stays muted', () => {
  const s = new Sound();
  tap(() => s.start());
  s.setPaused(true);
  s.hide();
  s.show();
  assert.equal(s.mute.gain.value, 0);
});

// The launch page's tap started the menu music (index.html, window.__tfMusic; the owner: "Music should start on the art
// style select screen"): Sound.music takes that element and gain as they play, never a second copy, and fades on from there.
function launchMusic(ctx, t0) {
  const plugs = [];
  const gain = Object.assign(node('gain'), { connect: (to) => (plugs.push(to), to), disconnect: () => plugs.splice(0) });
  const comp = Object.assign(node('comp'), { disconnect() {} });
  const el = { paused: false, error: null, play: () => ((el.paused = false), Promise.resolve()), pause: () => (el.paused = true) };
  gain.gain.value = 0.5;
  window.__tfMusic = { el, gain, comp, ctx, t0, taken: false };
  return { el, gain, plugs };
}

test('menu music started on the launch page is adopted as it plays, at its point in the fade, and no second copy is fetched', async () => {
  const { MUSIC_LEVEL, MUSIC_FADE } = await import('../src/menumusic.js');
  let fetched = 0;
  globalThis.fetch = () => (fetched++, new Promise(() => {}));
  const pre = new FakeContext();
  tap(() => pre.resume());
  window.__tfAudio = pre;
  pre.currentTime = 10 + MUSIC_FADE / 2; // half way up its fade
  const { el, gain, plugs } = launchMusic(pre, 10);
  const s = new Sound();
  s.start();
  clearTimeout(s.wakeTimer);
  s.music(1, 1 / 60);
  assert.equal(window.__tfMusic, null, 'taken once');
  assert.equal(s.mus.el, el, 'the same element: same position, no restart');
  assert.equal(s.mus.gain, gain, 'the same gain node, re-plugged');
  assert.equal(plugs.length, 1, 'into this route only (off the launch compressor)');
  assert.ok(Math.abs(s.mus.level - (0.5 + 1 / 60 / MUSIC_FADE)) < 1e-6, `carries on the fade (${s.mus.level})`);
  assert.ok(Math.abs(gain.gain.value - s.mus.level * MUSIC_LEVEL) < 1e-9, 'its gain is the game level, without the master (that is after it now)');
  for (let i = 0; i < 400; i++) s.music(1, 1 / 60);
  assert.equal(s.mus.level, 1);
  assert.equal(el.paused, false);
  assert.equal(fetched, 0, 'nothing fetched: the launch copy is the one');
  window.__tfAudio = null;
});

test('Learn to ride (target 0) still adopts the launch music, and fades it out', () => {
  const pre = new FakeContext();
  tap(() => pre.resume());
  window.__tfAudio = pre;
  pre.currentTime = 50;
  const { el } = launchMusic(pre, 0); // full
  const s = new Sound();
  s.start();
  clearTimeout(s.wakeTimer);
  s.music(0, 1 / 60);
  assert.equal(s.mus.el, el);
  for (let i = 0; i < 200; i++) s.music(0, 1 / 60);
  assert.equal(s.mus.level, 0);
  assert.equal(el.paused, true, 'paused once faded out');
  window.__tfAudio = null;
});

test('launch music on another context is stopped, never adopted', () => {
  const other = new FakeContext();
  const { el } = launchMusic(other, 0);
  const s = new Sound();
  tap(() => s.start());
  globalThis.fetch = () => new Promise(() => {});
  s.music(1, 1 / 60);
  assert.equal(el.paused, true);
  assert.equal(window.__tfMusic, null);
  assert.notEqual(s.mus && s.mus.el, el);
});

// The master volume (the owner, 2026-12-08: "Need a volume slider in settings."; volume.js): one gain after the
// compressor, so the mix, the music's and a card's routes (all into `out`) go through it; at 100% exactly 1.
test('the master volume is one gain between the compressor and the speaker: 1 at 100%, v * v, kept from before start()', () => {
  const s = new Sound();
  tap(() => s.start());
  clearTimeout(s.wakeTimer);
  assert.equal(s.vol.gain.value, 1, 'default: a gain of exactly 1 (today’s levels, bit for bit)');
  assert.equal(s.master.gain.value, 2.4, 'LEVEL untouched');
  s.setVolume(0.5);
  assert.equal(s.vol.gain.value, 0.25, 'v squared');
  s.setVolume(0);
  assert.equal(s.vol.gain.value, 0);
  s.setVolume(7);
  assert.equal(s.volume, 1, 'clamped');
  assert.equal(s.vol.gain.value, 1);
  s.setPaused(true);
  s.setPaused(false);
  assert.equal(s.vol.gain.value, 1, 'the pause mutes its own gain, never this one');
  assert.notEqual(s.vol, s.mute);
  const pre = new Sound();
  pre.setVolume(0.6);
  tap(() => pre.start());
  clearTimeout(pre.wakeTimer);
  assert.ok(Math.abs(pre.vol.gain.value - 0.36) < 1e-12, 'a volume set before the context exists is applied when it is built');
});
