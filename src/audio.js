// Procedural audio (Web Audio, no samples): motor whine, tyre on dirt, wind in the
// ears, a breathing forest bed with birdsong, and thumps for landings and crashes.
// The one exception to "no samples" is the riders' voices (say(), chatter.js): recorded lines in
// one mp3 sprite per character, decoded into this same graph so pause, unlock() and the
// iPhone silent-switch handling apply to them too.

//
// Getting heard on a phone (the owner: "I am not hearing sound"), none of which can be
// checked in the cloud container:
//   * A browser only lets sound start inside a tap or key press. start() is called from the
//     Ride button's click, and unlock() from every later gesture, because iOS also parks the
//     context ("interrupted") whenever the page is hidden or a call comes in.
//   * Once running, the context is never suspended by the game (the owner: "when i start a ride
//     the sound is gone until i touch the screen again"). Pause and the menus mute a gain
//     (`mute`) instead: a suspended context may need a tap to resume, and a ride started or
//     resumed by a controller button is no tap. wake() retries resume() without a gesture on
//     statechange, visibilitychange, pageshow and focus; unlock() works even while paused.
//   * The one time it IS suspended: the page goes to the background (hide(): mute, suspend, drop the silent
//     <audio> and the 'playback' session, so another app or tab can have the speaker; show() and unlock() undo it).
//   * The iPhone ring/silent switch silences a web page unless the page declares itself
//     media playback (navigator.audioSession, iOS 16.4+; before that, a looping silent
//     <audio> element does the same).
//   * A phone speaker carries little below 500 Hz and the first mix sat at -28 dBFS riding and
//     -47 dBFS standing still. LEVEL lifts everything. Nobody can listen in the cloud
//     container: run tools/soundlevel.cjs when changing the mix.

import { clamp } from './util.js';
import { onDeck } from './world/land.js';
import { MUSIC_LEVEL, MUSIC_FADE, MUSIC_URL, fadeStep, musicParam } from './menumusic.js';
import { VOLUME_DEFAULT, clampVolume, volumeGain } from './volume.js';
import { mp3Frames, lineSlice, sliceStart, VoiceCache, bufferBytes, lineKey, levelAt, planLines } from './voiceslice.js';

const LEVEL = 2.4; // master gain
const VOICE_RMS = 0.11; // speech loudness before the master gain (the owner: "the voices need to be louder"; the riding bed also ducks under a line)
const VOICE_PEAK = 0.41; // ... and its loudest sample (x LEVEL: just under full scale, the same headroom as the grit)
const ROLL_LEVEL = 0; // the owner, after the wind was muted: "I am still hearing the constant wind noise": the tyre's rolling hush (a band of noise that grows with speed, `this.roll`) is the next suspect; 0 = off (was 1; the grit is the tyre sound and stays)
const MOTOR_LEVEL = 0.7; // (was 1; the owner: "reduce the sound of the motor down by a little as well", about 3 dB) // the motor's hum (a saw and a triangle through a low-pass, pitch and level with speed). The owner heard it as "the contant wind", then: "Oh the hum should stop when i step off the board.  That is what it is": it is silent while the rider stands beside the board (`sim.stoodOff`, main.js tick), 0 here would mute it everywhere
const WIND_LEVEL = 0; // the owner: "lets try muting the background \"Wind\" sound" (the speed-rush noise; was 0.11; the forest bed's gusts stay)
const GRIT_LEVEL = 0.12; // the owner: the gravel was "annoying, not ASMR" (10 dB down), "a smidge lower" (2 dB), then "still hard on the ears" (4 dB more, and rounder)
const SIREN_HZ = 1000; // the ambulance's siren (siren()): the middle of its sweep ...
const SIREN_WAIL = [0.24, 420]; // ... the wail: sweeps per second, Hz either side
const SIREN_HILO = [0.85, 130]; // ... stopped, hi-lo: changes per second (two notes a cycle), Hz either side
const SIREN_VOL = 0.065; // at the stop, before the master gain (the voices are VOICE_RMS 0.11)
const SIREN_DUCK = 0.6; // the riding bed under it
const MUSIC_MULT = typeof location !== 'undefined' ? musicParam(location.search) : 1; // ?music=0 off, ?music=<n> x MUSIC_LEVEL
const DUCK = 0.4; // the riding bed (tyre, grit, wind, motor, birds) under a spoken line
// Voice lines decoded on demand (voiceslice.js): the decoded lines kept, least recently used dropped (bytes of PCM:
// 8 MB is about 40 s of speech at 48 kHz); how many seconds of likely lines are decoded ahead (prepare); and how late
// a line may start after chatter picked it (s; under chatter's 0.25 s pad after a line, so lines never overlap).
const VOICE_CACHE = 8e6;
const VOICE_AHEAD = 20;
const VOICE_LATE = 0.2;
const VOICE_INFLIGHT = 3; // decodes ahead running at once (prepare)
const BRUSH_SOFT = 0.014; // leaves swishing past on the tread of a brush run (the roll's band is 0.03 to 0.09) ...
const BRUSH_LOUD = 0.07; // ... and with the wheel in the bushes
// The tail dragging down a steep face (physics.js "Tail drag"; docs/features/tail-drag.md): a harsh rasp, band-passed
// noise and a sawtooth's upper harmonics chattered by a stick-slip pulse, louder with the scrape and the speed, nothing
// standing still. Straight to the master (not the bed's bus: a friend's "lean forward!" must not duck it away), rounded
// off by the grit's cap. Unheard here: tools/soundlevel.cjs (`scrape`) measures it over the 7 m/s mix.
const SCRAPE_LEVEL = 0.16; // gain at a full scrape at speed (x LEVEL), before the cap
const SCRAPE_OFF = 0.06; // below this scrape the sound fades out (a decaying scrape never reaches 0)
const SCRAPE_MIN = 0.35; // share of it a light touch already has (a scrape is never a whisper)
const SCRAPE_V = 2.5; // m/s from which it is whole (fading in from a standstill)
const SCRAPE_BAND = [1500, 2800]; // Hz: the noise's band centre, light to dug in (a phone speaker carries 1 to 4 kHz)
const SCRAPE_CHATTER = [14, 26]; // Hz: the stick-slip pulse, slow to fast
const GRIT_CAP = 0.4; // the loudest a grain of grit may be before the master gain (0.4 x LEVEL is just under full scale)
let capCurve = null;
/** The rounding of the sharpest stones (grit and the tail's scrape share it): GRIT_CAP * tanh(x / GRIT_CAP), built once. */
function gritCapCurve() {
  if (!capCurve) {
    capCurve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) capCurve[i] = GRIT_CAP * Math.tanh((i / 512 - 1) / GRIT_CAP);
  }
  return capCurve;
}

/** The lines stopSong cuts off: the rut song, a conversation's turn, the tutorial's (main.js tutVoice: it moved on). */
const cuttable = (line) => line.event === 'rutsong' || line.event === 'convo' || !!line.tutorial;

/** Half a second of silence as a WAV file (see unlock). */
/**
 * A whole sprite's loudness as decoded: the RMS of its speech (samples over 0.01) and its peak. say() sets every speaker
 * to one loudness from these. voices.json carries them per rate (`level`, tools/voice_levels.mjs); this is the fallback.
 */
function spriteLevel(buf) {
  const d = buf.getChannelData(0);
  let sum = 0;
  let cnt = 0;
  let peak = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > peak) peak = a;
    if (a > 0.01) {
      sum += a * a;
      cnt++;
    }
  }
  return { rms: cnt ? Math.sqrt(sum / cnt) : 0, peak };
}

function silentWav() {
  const n = 4000;
  const b = new DataView(new ArrayBuffer(44 + n));
  const str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  b.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); // PCM
  b.setUint16(22, 1, true); // mono
  b.setUint32(24, 8000, true);
  b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  str(36, 'data');
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

/**
 * The tyre on packed dirt, close up: grit. Not a hiss but thousands of separate grains, each
 * a millisecond or a few of noise ringing at its own pitch somewhere between the ears, with
 * the odd pebble that pings. The owner asked for the sound a tyre makes on a trail, "VERY
 * ASMR": that is its texture - dry, crisp, detailed, never a wash.
 * The grains are written straight into a looping stereo buffer (they wrap, so the loop has no
 * seam). `perSecond` sets how dense the crunch is; `pebbles` how many of them are stones.
 */
function gritBuffer(ctx, seconds, perSecond, pebbles) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rnd = Math.random;
  for (let g = Math.floor(seconds * perSecond); g > 0; g--) {
    const at = Math.floor(rnd() * n);
    const big = rnd() < pebbles;
    // Sand, not gravel (the owner: "less gravel and more sandy"): very short, soft, closely
    // matched grains, so it hushes and shimmers instead of crackling
    const len = Math.floor(sr * (big ? 0.003 + 0.005 * rnd() : 0.0005 + 0.0025 * rnd()));
    const amp = big ? 0.3 + 0.3 * rnd() : 0.15 + 0.5 * rnd() ** 1.5;
    // each grain rings: a two-pole resonator, tight and low for a stone, loose and bright for grit
    const f = big ? 900 + 1800 * rnd() : 900 + 4200 * rnd();
    const r = big ? 0.9 : 0.3 + 0.3 * rnd(); // loose resonance: a soft rustle, no ping
    const c1 = 2 * r * Math.cos((2 * Math.PI * f) / sr);
    const c2 = r * r;
    const pan = (rnd() * 2 - 1) * 0.85;
    const gl = amp * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = amp * Math.sin(((pan + 1) * Math.PI) / 4);
    const fall = Math.exp(-4 / len);
    const ring = len + Math.floor(big ? sr * 0.02 : len);
    let env = 1;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < ring; i++) {
      const x = i < len ? (rnd() * 2 - 1) * env : 0;
      env *= fall;
      const y = x * (1 - r) + c1 * y1 - c2 * y2;
      y2 = y1;
      y1 = y;
      const k = (at + i) % n;
      L[k] += y * gl;
      R[k] += y * gr;
    }
  }
  // one loudness for every layer, with headroom for its sharpest grain
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    sum += L[i] * L[i] + R[i] * R[i];
  }
  const k = Math.min(0.1 / Math.sqrt(sum / (2 * n)), 0.7 / peak);
  for (let i = 0; i < n; i++) {
    L[i] *= k;
    R[i] *= k;
  }
  return buf;
}

// The wildlife's sounds (Sound.animal): how loud at the source, how far it carries (m), where
// its low-pass sits when it is near (Hz) and the least seconds between two of the same kind.
// Pitched like the ambient birds (_bird: 0.02 to 0.065 at the same bus), so an aside that never
// buries the tyre: measured with tools/soundlevel.cjs from 8 m, none lifts the mix at 7 m/s by more than 1.5 dB.
const ANIMAL_GAP = 3; // s between any two animal sounds
const ANIMAL_SOUNDS = {
  snort: { vol: 0.085, range: 45, top: 2600, gap: 8 },
  chatter: { vol: 0.07, range: 28, top: 2800, gap: 10 },
  huff: { vol: 0.22, range: 60, top: 1400, gap: 12 },
  cry: { vol: 0.05, range: 130, top: 3200, gap: 20 },
  gobble: { vol: 0.08, range: 40, top: 2400, gap: 10 },
  thump: { vol: 0.1, range: 25, top: 900, gap: 6 },
};

// The trail traffic's sounds (Sound.passer, world/passersby.js says when): a whoop or a yeehaw
// from a onewheeler sending it, a "hey" from a hiker or a biker, "on your left" from one coming
// past, a kid's high "hi!", and a bicycle bell. The voices are synthesised (no recordings): a
// buzzing source through two vowel formants, with a rise-fall contour, vibrato, and a pitch
// shifted by how fast the speaker is closing (Doppler). Levels beside the animals' cues.
const PASSER_GAP = 1.1; // s between any two
const PASSER_SOUNDS = {
  whoop: { vol: 0.075, range: 70, top: 3200, gap: 2.5 },
  yeehaw: { vol: 0.075, range: 70, top: 3200, gap: 2.5 },
  hey: { vol: 0.07, range: 40, top: 3000, gap: 3 },
  call: { vol: 0.07, range: 45, top: 3000, gap: 4 },
  kid: { vol: 0.06, range: 40, top: 4200, gap: 2 },
  bell: { vol: 0.045, range: 55, top: 6000, gap: 1.5 },
  // stand-ins while the strangers' recordings are not decoded (chatter.js 'shout': a ranger, a hiker telling you off)
  shout: { vol: 0.08, range: 50, top: 3000, gap: 3 },
  scold: { vol: 0.075, range: 45, top: 3400, gap: 3 },
};

const PLANK_PITCH = 0.42; // m between plank joints on a bridge deck (sound only)
// A near miss (physics.js onNearMiss: a trunk, boulder or post passing within 0.9 m above 12 mph): a
// short whoosh from that side: WHOOSH_VOL at 25 mph, 55% of it at 12; tuned with
// tools/soundlevel.cjs to sit a few dB over the riding mix, under the voices, never clipping.
const WHOOSH_VOL = 0.5;
const PICKUP_VOL = 0.14; // a find picked up (pickup()): a small chime, under the voices

export class Sound {
  constructor() {
    this.ctx = null;
    this.paused = false;
    this.volume = VOLUME_DEFAULT; // the Settings slider (volume.js); its gain sits after the compressor (start(), setVolume())
    this.calm = false; // Learn to ride: an empty field with no tread, so no forest bed (its gusts) and no tyre-on-grass hush (the owner: "i hear a wind noise in the tutorial.  Remove it."; "birds are fine.  Just the constant white noise needs to go"); the birds, motor and voices stay
    this.birdTimer = 2;
    // Voices (chatter.js decides who says what): voices.json lists, per character, a sprite file
    // and its lines. A character's lines appear in `voiceLines` once its sprite is in and one of its
    // lines has decoded (the probe: this browser can decode a cut of it).
    // The sprites stay compressed: a line is cut out by byte range and decoded shortly before it
    // plays, then dropped (voiceslice.js; the owner: "Can you load the lines while they are riding,
    // play them when ready and then discard them?"). Whole sprites decoded were about 140 MB of PCM
    // for the default ride's three friends.
    this.voiceIndex = null; // the parsed voices.json
    this.voiceLines = {}; // character -> { event: [{ t, d, text }] }, playable now (chatter.js holds this object)
    this.voiceWanted = new Set();
    this.voiceBytes = new Map(); // character -> Promise<ArrayBuffer>, each sprite downloaded once
    this.voiceBufs = new Map(); // character -> { bytes, tab, gain } (cut per line) or { buf, gain } (whole: the fallback); null while setting up
    this.voiceCache = new VoiceCache(VOICE_CACHE); // decoded lines, least recently used dropped first
    this.voicePlaying = new Set(); // decoded lines being played (held by their source until it ends)
    this.voiceWaits = new Set(); // lines chatter picked whose decode is not back yet: { line, cancelled }
    this.voiceStat = { decodes: 0, decodeMs: [], lateMs: [], hits: 0, misses: 0, skipped: 0, peak: 0, transient: 0 };
  }

  /**
   * Fetch voices.json (once). Call after the title screen is up: voices are never worth a delay.
   * A failure means a silent ride and a warning, never an error.
   */
  loadVoices(base) {
    if (this.voiceLoad) return this.voiceLoad;
    this.voiceBase = base;
    this.voiceLoad = fetch(base + 'voices/voices.json')
      .then((r) => {
        if (!r.ok) throw new Error('voices.json: HTTP ' + r.status);
        return r.json();
      })
      .then((index) => {
        this.voiceIndex = index && typeof index === 'object' ? index : {};
        this.useVoices([...this.voiceWanted]);
      })
      .catch((err) => console.warn('voices unavailable:', err));
    return this.voiceLoad;
  }

  /** The characters on this ride (the player's and the friends'): download their sprites if not yet. */
  useVoices(names) {
    for (const n of names) if (n) this.voiceWanted.add(n);
    const index = this.voiceIndex;
    if (!index) return;
    for (const n of this.voiceWanted) {
      const entry = index[n];
      if (!entry || !entry.file || this.voiceBytes.has(n)) continue;
      const bytes = fetch(this.voiceBase + entry.file).then((r) => {
        if (!r.ok) throw new Error(entry.file + ': HTTP ' + r.status);
        return r.arrayBuffer();
      });
      this.voiceBytes.set(n, bytes);
      bytes.then(() => this._decodeVoices()).catch((err) => console.warn(`voice for ${n} unavailable:`, err));
    }
  }

  /** decodeAudioData on a copy of `bytes` (it takes the buffer it is given away), callback form (older Safari has no promise). */
  _decode(bytes) {
    const ctx = this.ctx;
    const copy = bytes.slice().buffer;
    return new Promise((ok, fail) => ctx.decodeAudioData(copy, ok, fail));
  }

  /**
   * Set up every downloaded sprite once there is a context to decode with (after the Ride tap): its frame table, its
   * loudness, and a probe (one line decoded). A sprite that cannot be cut (not mp3 frames, the probe fails) is decoded
   * whole, as it always was.
   */
  _decodeVoices() {
    const ctx = this.ctx;
    if (!ctx || !this.voiceIndex) return;
    for (const [n, bytesP] of this.voiceBytes) {
      if (this.voiceBufs.has(n)) continue;
      this.voiceBufs.set(n, null); // setting up
      const entry = this.voiceIndex[n] || {};
      const lines = entry.lines || {};
      bytesP
        .then(async (ab) => {
          const bytes = new Uint8Array(ab);
          const tab = mp3Frames(bytes);
          const first = Object.values(lines).flat().find((l) => l && l.d > 0);
          let level = levelAt(entry, ctx.sampleRate);
          let v = null;
          if (tab && tab.offsets.length && first) {
            v = { bytes, tab, gain: 0 };
            this.voiceBufs.set(n, v);
            try {
              await this._line(n, first);
            } catch (err) {
              console.warn(`voice for ${n}: lines cannot be cut, decoding it whole:`, err);
              v = null;
            }
          }
          if (!v || !level) {
            // the fallback, or no loudness in voices.json: the whole sprite, once (kept only for the fallback)
            const buf = await this._decode(bytes);
            const held = bufferBytes(buf);
            if (!level) level = spriteLevel(buf);
            if (!v) v = { buf, gain: 0 };
            else {
              this.voiceStat.transient += held; // (measured, then dropped)
              this._peak(held);
            }
          }
          v.gain = level.rms > 0 ? Math.min(VOICE_RMS / level.rms, VOICE_PEAK / level.peak) : 0;
          this.voiceBufs.set(n, v);
          this.voiceLines[n] = lines;
          this._peak();
        })
        .catch((err) => console.warn(`voice for ${n} could not be decoded:`, err));
    }
  }

  /** One line decoded: { buf, at } (at: s into buf where the line starts). From the LRU, or cut and decoded now. */
  _line(character, line) {
    const v = this.voiceBufs.get(character);
    if (!v) return Promise.reject(new Error('no voice for ' + character));
    if (v.buf) return Promise.resolve({ buf: v.buf, at: +line.t || 0 });
    const t = +line.t || 0;
    return this.voiceCache.get(lineKey(character, t), () => {
      const slice = lineSlice(v.tab, t, +line.d || 1);
      const t0 = performance.now();
      return this._decode(v.bytes.subarray(slice.from, slice.to)).then((buf) => {
        const st = this.voiceStat;
        st.decodes++;
        st.decodeMs.push(performance.now() - t0);
        if (st.decodeMs.length > 200) st.decodeMs.shift();
        const out = { buf, at: sliceStart(slice, v.tab.rate, buf.duration), bytes: bufferBytes(buf) };
        queueMicrotask(() => this._peak());
        return out;
      });
    });
  }

  /**
   * Decode ahead the lines that may be wanted soon (main.js: chatter.upcoming()), so say() finds them ready.
   * Never waits and never fails loudly.
   */
  prepare(wants) {
    if (!this.ctx || !wants || !wants.length) return;
    for (const l of planLines(this.voiceLines, wants, VOICE_AHEAD)) {
      // (a few at a time: a line asked for now must not queue behind a batch of maybes; the next step starts the rest)
      if (this.voiceCache.pending.size >= VOICE_INFLIGHT) return;
      const v = this.voiceBufs.get(l.character);
      const key = lineKey(l.character, l.t);
      if (!v || v.buf || this.voiceCache.peek(key) !== undefined || this.voiceCache.pending.has(key)) continue;
      this._line(l.character, l).catch(() => {});
    }
  }

  /** Is this line ({ character, t }) decoded, so say() plays it at once (no wait that may skip it)? */
  isReady(line) {
    const v = this.voiceBufs.get(line.character);
    return !!v && (!!v.buf || this.voiceCache.peek(lineKey(line.character, +line.t || 0)) !== undefined);
  }

  /** Resident decoded voice audio, in bytes, and the most there has been (window.__tf.voices). */
  voiceStats() {
    const held = new Set();
    let resident = 0;
    const add = (buf) => {
      if (buf && !held.has(buf)) {
        held.add(buf);
        resident += bufferBytes(buf);
      }
    };
    for (const v of this.voiceBufs.values()) if (v && v.buf) add(v.buf);
    for (const e of this.voiceCache.map.values()) add(e.value && e.value.buf);
    for (const b of this.voicePlaying) add(b);
    const st = this.voiceStat;
    const sorted = (a) => [...a].sort((x, y) => x - y);
    const q = (a, f) => (a.length ? +a[Math.min(a.length - 1, Math.floor(f * a.length))].toFixed(1) : 0);
    const dm = sorted(st.decodeMs);
    const lm = sorted(st.lateMs);
    return {
      resident,
      peak: Math.max(st.peak, resident),
      cached: this.voiceCache.bytes,
      lines: this.voiceCache.map.size,
      whole: [...this.voiceBufs].filter(([, v]) => v && v.buf).map(([n]) => n),
      compressed: [...this.voiceBufs.values()].reduce((s, v) => s + (v && v.bytes ? v.bytes.length : 0), 0),
      decodes: st.decodes,
      decodeMs: { median: q(dm, 0.5), p95: q(dm, 0.95), max: q(dm, 1) },
      lateMs: { n: lm.length, median: q(lm, 0.5), p95: q(lm, 0.95), max: q(lm, 1) }, // (lines not decoded when asked for)
      hits: st.hits,
      misses: st.misses,
      skipped: st.skipped,
      transient: st.transient,
    };
  }
  _peak(extra = 0) {
    const st = this.voiceStat;
    const r = this.voiceStats().resident + extra;
    if (r > st.peak) st.peak = r;
  }

  /**
   * Play one line from a character's sprite: `line` is { character, t, d } (chatter.js).
   * `pan` -1..1 is where the speaker is, left to right of the camera; `near` 0..1 how close.
   * A line not decoded yet plays when its decode is back, if that is within VOICE_LATE s; later than that it is
   * skipped (its moment has passed), as a character without a recording says nothing.
   * @returns whether it was scheduled (false while sound is held back, paused or not loaded)
   */
  say(line, pan = 0, near = 1) {
    const ctx = this.ctx;
    const v = this.voiceBufs.get(line.character);
    if (!ctx || ctx.state !== 'running' || (this.paused && !line.overPause) || !v) return false;
    if (!(Math.min(line.d, (v.buf ? v.buf.duration : Infinity) - line.t) > 0)) return false;
    const ready = v.buf ? { buf: v.buf, at: +line.t || 0 } : this.voiceCache.peek(lineKey(line.character, +line.t || 0));
    if (ready) {
      this._play(line, ready, pan, near);
      this.voiceStat.hits++;
      return true;
    }
    this.voiceStat.misses++;
    const asked = performance.now();
    const wait = { line, cancelled: false };
    this.voiceWaits.add(wait);
    this._line(line.character, line).then(
      (got) => {
        this.voiceWaits.delete(wait);
        const late = performance.now() - asked;
        if (wait.cancelled || (this.paused && !line.overPause) || !this.ctx || this.ctx.state !== 'running' || late > VOICE_LATE * 1000) {
          this.voiceStat.skipped++;
          return;
        }
        const st = this.voiceStat;
        st.lateMs.push(late);
        if (st.lateMs.length > 200) st.lateMs.shift();
        this._play(line, got, pan, near);
      },
      (err) => {
        this.voiceWaits.delete(wait);
        this.voiceStat.skipped++;
        console.warn(`voice line for ${line.character} could not be decoded:`, err);
      },
    );
    return true;
  }

  _play(line, got, pan, near) {
    const ctx = this.ctx;
    const v = this.voiceBufs.get(line.character);
    const buf = got.buf;
    const t0 = ctx.currentTime + 0.02;
    const d = Math.min(line.d, Math.max(0, buf.duration - got.at));
    if (!(d > 0)) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const level = v.gain * (0.35 + 0.65 * clamp(near, 0, 1));
    const ramp = 0.008; // no click at either end of a segment
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(level, t0 + ramp);
    g.gain.setValueAtTime(level, t0 + Math.max(ramp, d - ramp));
    g.gain.linearRampToValueAtTime(0, t0 + d);
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1) * 0.7; // never hard in one ear
      src.connect(g).connect(panner).connect(this._voiceOut(line));
    } else src.connect(g).connect(this._voiceOut(line));
    src.start(t0, got.at, d + 0.01);
    if (!v.buf) {
      // (held while it plays, whatever the cache drops meanwhile)
      this.voicePlaying.add(buf);
      src.onended = () => this.voicePlaying.delete(buf);
      this._peak();
    }
    if (cuttable(line)) this.song = { src, g }; // (the lines a fall cuts off: stopSong; the tutorial's, as it moves on)
    // the bed steps back while someone talks, and comes back to where it was: full, or the siren's duck
    this.duckBy = src; // (the line holding the duck: a cut lets the bed back up only while it is this one, stopSong)
    this.duckEnd = t0 + d;
    this._duckBack(t0, 0.25);
  }

  /**
   * The riding bed's level from time t: down (DUCK) while the line holding the duck is spoken, then back to full, or
   * to the siren's duck while the siren sounds. Every change to the duck (a line, a cut, the siren coming or going)
   * schedules it afresh, so none leaves a stale return behind for another (the siren gone and the bed stuck low).
   */
  _duckBack(t, tau) {
    const duck = this.duckBus.gain;
    const base = this.sir ? SIREN_DUCK : 1;
    const ducks = this.mus && this.mus.duck ? [duck, this.mus.duck.gain] : [duck]; // (the music's duck follows the bed's)
    for (const d of ducks) {
      d.cancelScheduledValues(t);
      if (this.duckEnd > t) {
        d.setTargetAtTime(DUCK, t, 0.04);
        d.setTargetAtTime(base, this.duckEnd, 0.25);
      } else d.setTargetAtTime(base, t, tau);
    }
  }

  /** Cut the rut song, or a conversation's line, off with a short fade (a fall). */
  stopSong() {
    for (const w of this.voiceWaits) if (cuttable(w.line)) w.cancelled = true; // (one still decoding never starts: what cut it off is said now)
    const s = this.song;
    this.song = null;
    if (!s || !this.ctx) return;
    const t = this.ctx.currentTime;
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, 0.03);
    try {
      s.src.stop(t + 0.2);
    } catch (e) {}
    // the bed comes back now, not at the end the cut line would have had (unless a newer line holds the duck)
    if (this.duckBy === s.src && this.duckBus) {
      this.duckBy = null;
      this.duckEnd = t;
      this._duckBack(t, 0.25);
    }
  }

  /**
   * Call from inside every tap, click and key press: (re)starts sound that the browser is
   * holding back. Does nothing until start() has built the context. Works while paused too (the
   * pause is a muted gain, so a tap on the pause menu wakes the context for a Resume by controller).
   */
  unlock() {
    this.away = false; // a tap means the page is in front
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    try {
      const session = navigator.audioSession;
      if (session) {
        if (session.type !== 'playback') session.type = 'playback';
      } else if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
        if (!this.keepAlive) {
          this.keepAlive = new Audio(silentWav());
          this.keepAlive.loop = true;
          this.keepAlive.setAttribute('playsinline', '');
        }
        if (this.keepAlive.paused) this.keepAlive.play().catch(() => {});
      }
    } catch {
      /* best effort */
    }
    if (ctx.state !== 'running') {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
      // older iOS only wakes the context once a source has been started inside the gesture
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start();
    }
  }

  /**
   * Outside a gesture: ask a held-back context ('suspended', or iOS's 'interrupted') to run again.
   * Harmless when the browser refuses; the next tap (unlock) does it for sure.
   */
  wake() {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed' || this.away) return;
    try {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* refused */
    }
  }

  /**
   * The page went to the background (the owner: "When the game goes to the background it does not stop the sound.  So non
   * other browser game can use the sound."): silence, park the context and let go of the audio session (the silent
   * <audio> loop and the 'playback' type are what hold the speaker). show() takes it all back.
   */
  hide() {
    this.away = true;
    const ctx = this.ctx;
    if (!ctx) return;
    this._setMute(true);
    try {
      if (this.keepAlive && !this.keepAlive.paused) this.keepAlive.pause();
      const session = navigator.audioSession;
      if (session && session.type !== 'auto') session.type = 'auto';
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    } catch {
      /* best effort */
    }
  }

  /** The page is back: run again (a tap, unlock(), is the sure way on iOS; this tries without one). */
  show() {
    this.away = false;
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.paused) this._setMute(false);
    this.unlock();
  }

  /** Whether the browser lets sound play now (the context runs; the pause mute aside). */
  get running() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /**
   * Where a line goes: the master (muted with the pause), or for a line said over a stopped game (`line.overPause`: a
   * tutorial card, tutorial.js TUTORIAL_VOICE) a path round the mute at the master's level, so the card is heard.
   */
  _voiceOut(line) {
    if (!line.overPause) return this.master;
    if (!this.overOut) {
      this.overOut = this.ctx.createGain();
      this.overOut.gain.value = LEVEL;
      this.overOut.connect(this.out);
    }
    return this.overOut;
  }

  /** The master volume, 0..1 (the Settings slider, volume.js): eased (setTargetAtTime) so a drag never clicks. Before start(), kept for it. */
  setVolume(v) {
    this.volume = clampVolume(v);
    if (!this.vol) return;
    const g = this.vol.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(volumeGain(this.volume), t, 0.03);
    g.setValueAtTime(volumeGain(this.volume), t + 0.3); // (then exactly there: 100% is a gain of 1 again, not 0.99999)
  }

  /** The pause / menu mute: a quick fade, so nothing clicks. */
  _setMute(on) {
    if (!this.mute) return;
    const g = this.mute.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(on ? 0 : 1, t, 0.03);
  }

  /** Begin (or resume) the soundscape. Must be called from a user gesture the first time. */
  start() {
    this.paused = false;
    if (this.ctx) {
      this._setMute(false);
      this.unlock();
      return;
    }
    // The launch page (index.html) is tapped before this file is fetched: its inline script makes the context inside
    // that tap and leaves it here to be adopted, already running (one context a page: never a second one).
    const made = window.__tfAudio && window.__tfAudio.state !== 'closed' ? window.__tfAudio : null;
    if (made) window.__tfAudio = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!made && !AC) return;
    const ctx = (this.ctx = made || new AC());
    const master = (this.master = ctx.createGain());
    master.gain.value = LEVEL;
    const comp = (this.out = ctx.createDynamicsCompressor()); // what reaches the speaker: measure here
    // the pause: a gain to 0, never ctx.suspend() (see the header)
    const mute = (this.mute = ctx.createGain());
    mute.gain.value = 1;
    // the master volume (the owner: "Need a volume slider in settings."): last, after the compressor, so the music's and a
    // card's routes round the mute (both into `this.out`) go through it too; at 100% a gain of exactly 1 (volume.js)
    const vol = (this.vol = ctx.createGain());
    vol.gain.value = volumeGain(this.volume);
    master.connect(mute).connect(comp).connect(vol).connect(ctx.destination);
    // iOS parks the context ('interrupted') when the page is hidden, a call comes in or another app
    // takes the speaker: try again whenever it says so and whenever the page comes back
    const retry = () => {
      this.wake();
      clearTimeout(this.wakeTimer);
      if (ctx.state !== 'running' && ctx.state !== 'closed') this.wakeTimer = setTimeout(() => this.wake(), 400);
    };
    ctx.onstatechange = retry;
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.hide();
        else {
          this.show();
          retry();
        }
      });
      window.addEventListener('pagehide', () => this.hide());
      window.addEventListener('pageshow', () => {
        if (!document.hidden) this.show();
        retry();
      });
      window.addEventListener('focus', retry);
    }
    // the riding bed goes through its own bus, so a spoken line can duck it (say())
    const bus = (this.duckBus = ctx.createGain());
    bus.connect(master);

    // shared noise
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04; // brownish
      d[i] = w * 0.5 + last * 6;
    }
    this.noiseBuf = buf;
    const noise = (filterType, freq, q = 0.8) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(bus);
      src.start();
      return { f, g };
    };
    this.roll = noise('bandpass', 420, 0.7);
    // grit under the tyre (see gritBuffer): single grains at walking pace, a dense crunch at
    // speed. Loops of different lengths, so the pattern never comes round the same way twice.
    const tone = (this.gritTone = ctx.createBiquadFilter());
    tone.type = 'lowpass';
    tone.frequency.value = 11000;
    tone.Q.value = 0.3;
    const out = (this.gritOut = ctx.createGain());
    out.gain.value = 0;
    // the sharpest stones are rounded off just below full scale; everything else passes untouched
    const cap = ctx.createWaveShaper();
    cap.curve = gritCapCurve();
    tone.connect(out).connect(cap).connect(bus);
    const grit = (seconds, perSecond, pebbles) => {
      const src = ctx.createBufferSource();
      src.buffer = gritBuffer(ctx, seconds, perSecond, pebbles);
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(g).connect(tone);
      src.start(0, Math.random() * seconds);
      return { src, g };
    };
    this.grains = grit(5.3, 150, 0.01);
    this.crunch = grit(3.7, 2600, 0.003);
    this.wind = noise('lowpass', 500, 0.4);
    // the forest breathing: a low, soft rush that swells and falls away. It was a 2.4 kHz band of
    // noise, always on, which the owner heard as "a constant hissing sound"
    this.bed = noise('lowpass', 520, 0.5);
    this.bed.g.gain.value = 0;
    // leaves swishing past in a brush run (world/brushplan.js; see _brush)
    this.leaves = noise('bandpass', 2600, 0.7);

    // motor: two detuned oscillators through a resonant low-pass
    const mg = (this.motorGain = ctx.createGain());
    mg.gain.value = 0;
    const mf = (this.motorFilter = ctx.createBiquadFilter());
    mf.type = 'lowpass';
    mf.frequency.value = 600;
    mf.Q.value = 3;
    this.osc = ['sawtooth', 'triangle'].map((type, i) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 80;
      o.detune.value = i * 9;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.35 : 0.9;
      o.connect(g).connect(mf);
      o.start();
      return o;
    });
    mf.connect(mg).connect(bus);
    this.unlock();
    this._decodeVoices();
  }

  /**
   * Menu music (menumusic.js, docs/features/menu-music.md). `target` 0 or 1 (menumusic.js `musicTarget`), called every frame
   * with the real dt. Adopted from the launch page if it started the track (_musicAdopt), else fetched on the first call after start(), played from a
   * blob through a media element on its own gain, ducked by a spoken line like the bed, round the pause mute, paused once faded out. A failed
   * download or a refused element is silence, never an error.
   */
  music(target, dt) {
    const ctx = this.ctx;
    if (!ctx || !this.duckBus || MUSIC_MULT <= 0) return;
    if (!this.mus && !this._musicAdopt()) {
      if (target <= 0) return;
      this._musicLoad();
    }
    const m = this.mus;
    if (!m || !m.ready) return;
    m.level = fadeStep(m.level, target, dt);
    m.gain.gain.value = m.level * MUSIC_LEVEL * MUSIC_MULT;
    if (m.level > 0 && m.el.paused && ctx.state === 'running') m.el.play().catch(() => {});
    else if (m.level <= 0 && !m.el.paused) m.el.pause();
  }

  /**
   * The launch page (index.html) may have started the track already, on its first tap (the owner: "Music should start on
   * the art style select screen"): take its element and gain as they play (same position, no second copy), re-plug the
   * gain into this route (its compressor is dropped: this one's `this.out` takes over) and carry on the fade from where it
   * is. Before the target check, so Learn to ride (target 0) fades it out. False: nothing to adopt (then as before).
   */
  _musicAdopt() {
    const L = typeof window !== 'undefined' ? window.__tfMusic : null;
    if (!L || L.taken) return false;
    L.taken = true;
    window.__tfMusic = null;
    const ctx = this.ctx;
    try {
      L.gain.gain.cancelScheduledValues(0);
      L.gain.disconnect();
      L.comp.disconnect();
      if (L.vol) L.vol.disconnect(); // (the launch page's own volume gain: this route's `this.vol` takes over)
      if (L.ctx !== ctx || L.el.error) {
        L.el.pause();
        return false;
      }
      const level = L.t0 < 0 ? 0 : Math.min(1, Math.max(0, (ctx.currentTime - L.t0) / MUSIC_FADE));
      L.gain.gain.value = level * MUSIC_LEVEL * MUSIC_MULT;
      const duck = ctx.createGain();
      const out = ctx.createGain();
      out.gain.value = LEVEL;
      L.gain.connect(duck).connect(out).connect(this.out);
      this.mus = { ready: true, level, el: L.el, gain: L.gain, duck };
      this._duckBack(ctx.currentTime, 0.05);
      return true;
    } catch {
      return false;
    }
  }

  _musicLoad() {
    const ctx = this.ctx;
    const m = (this.mus = { ready: false, level: 0, el: null, gain: null });
    fetch(MUSIC_URL)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('music ' + r.status))))
      .then((blob) => {
        const el = new Audio(URL.createObjectURL(blob));
        el.loop = true;
        el.preload = 'auto';
        el.setAttribute('playsinline', '');
        const g = ctx.createGain();
        g.gain.value = 0;
        // round the pause mute (the title screen is "paused" after a ride), at the master's level, ducked like the bed
        const duck = ctx.createGain();
        const out = ctx.createGain();
        out.gain.value = LEVEL;
        ctx.createMediaElementSource(el).connect(g).connect(duck).connect(out).connect(this.out);
        m.duck = duck;
        this._duckBack(ctx.currentTime, 0.05);
        m.el = el;
        m.gain = g;
        m.ready = true;
      })
      .catch(() => {}); // silence
  }

  setPaused(p) {
    this.paused = p;
    if (!this.ctx) return;
    // muted, never suspended, and the silent keep-alive keeps playing: resuming either may need a
    // tap on iOS, and a Resume or a Ride pressed on a controller is not one
    this._setMute(p);
    if (!p) this.unlock();
  }

  update(sim, dt) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.paused) return;
    const t = ctx.currentTime;
    const sp = Math.abs(sim.v);
    const set = (param, v, tc = 0.06) => param.setTargetAtTime(v, t, tc);
    const moving = sim.grounded && !sim.crashed ? 1 : 0;
    // tyre: louder and lower in the rough
    set(this.roll.g.gain, moving * clamp(sp / 9, 0, 1) * (0.03 + 0.06 * (1 - sim.onTrail)) * ROLL_LEVEL);
    set(this.roll.f.frequency, 260 + sp * 70 - 120 * (1 - sim.onTrail));
    // grit: the first grains as the wheel starts to turn, thinning into the crunch as it speeds
    // up; louder leant into a carve, dull and quiet on needles and moss off the tread
    const ramp = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
    const wobble = 0.8 + 0.2 * Math.sin(t * 1.7) * Math.sin(t * 0.53 + 1); // the ground is never even
    const dirt = moving * (0.3 + 0.7 * sim.onTrail) * (1 + 0.5 * Math.min(1, Math.abs(sim.steer)) * ramp(1, 5, sp)) * wobble;
    set(this.grains.g.gain, ramp(0.15, 1.2, sp) * (1 - 0.65 * ramp(2.5, 8, sp)) * 1.5, 0.08);
    set(this.crunch.g.gain, ramp(0.8, 7, sp) * 1.7, 0.08);
    set(this.gritOut.gain, this.calm ? 0 : dirt * GRIT_LEVEL, 0.05);
    set(this.gritTone.frequency, 800 + 1900 * sim.onTrail, 0.2); // nothing sharp: a soft hush
    const rate = clamp(0.82 + sp * 0.035, 0.8, 1.25); // the grains come quicker, and a little brighter
    set(this.grains.src.playbackRate, rate, 0.2);
    set(this.crunch.src.playbackRate, rate, 0.2);
    set(this.wind.g.gain, clamp((sp * sp) / 110, 0, 1) * WIND_LEVEL);
    set(this.wind.f.frequency, 300 + sp * 85);
    // motor pitch tracks wheel speed, loudness tracks torque
    const f = 55 + sp * 34;
    for (const o of this.osc) set(o.frequency, f, 0.04);
    set(this.motorFilter.frequency, 350 + sp * 110 + Math.abs(sim.accel) * 90);
    set(this.motorGain.gain, sim.crashed ? 0 : clamp(0.012 + sp * 0.004 + Math.abs(sim.accel) * 0.012, 0, 0.09) * (sp > 0.2 || Math.abs(sim.thr) > 0.1 ? 1 : 0.2) * (sim.stoodOff ? 0 : MOTOR_LEVEL));
    // forest bed swells slowly like wind through the canopy
    // mostly near silence, with a gust now and then (never constant)
    const gust = Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.077 + 1.3));
    set(this.bed.g.gain, this.calm ? 0 : 0.03 * gust * gust, 0.8); // (no 0.004 floor: the owner still heard a constant wind)

    this._warn(sim, t);
    this._scrape(sim, t, sp);
    this._planks(sim, dt, t);
    this._brush(sim, t, sp, moving);

    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 1.2 + Math.random() * 5;
      this._bird();
    }
  }

  /**
   * The board's own warnings, as a real Onewheel gives them: a short beep as pushback begins,
   * then the "haptic buzz" - the motor buzzing in pulses under your feet - from 28 mph on,
   * quicker and stronger over the next 3 mph (sim.haptic, physics.js BUZZ_RAMP). rumble.js (main.js feel()) vibrates the device at the same level.
   */
  _warn(sim, t) {
    const ctx = this.ctx;
    if (!this.buzz) {
      // a square wave rasped through a band-pass: the motor's buzz, not a tone
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 280;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100; // a phone speaker carries little under 500 Hz: the buzz lives in its harmonics
      bp.Q.value = 0.7;
      const g = ctx.createGain(); // gain = base + lfo: pulses between silence and full
      g.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 5;
      const depth = ctx.createGain();
      depth.gain.value = 0;
      lfo.connect(depth).connect(g.gain);
      o.connect(bp).connect(g).connect(this.master);
      o.start();
      lfo.start();
      this.buzz = { o, g, lfo, depth };
    }
    // (the owner: "remove the first pushback beep": no sound at 22 mph, sim.beep; it still drives the rumble pulse and the HUD.)
    // sim.haptic is the buzz, 0 below 25 mph (V_BUZZ), rising to 1 at the nosedive speed (physics.js noseSpeed) or as overload builds.
    const level = sim.crashed ? 0 : clamp(Math.max(this.pushbackWarning === false ? 0 : sim.haptic || 0, sim.speedWobble || 0), 0, 1); // (the Workshop's "Pushback warning" off silences the pushback buzz only: boardstyle.js tune) // (a speed wobble buzzes too: physics.js "Consequence")
    const v = level > 0 ? 0.25 * (0.03 + 0.11 * level) : 0; // (2026-12-04 "lower the volume down some more": 0.0075 at the first moment, 0.035 at full; was 0.0275 to 0.07) // (0.65 until "lower the volume of it a bit", 2026-12-04; was 0.5 when the owner said "lower the volume of the pushback haptics", then "make pushback haptic sound a SMIDGE louder": 0.65)
    const b = this.buzz;
    b.g.gain.setTargetAtTime(v / 2, t, 0.03);
    b.depth.gain.setTargetAtTime(v / 2, t, 0.03);
    b.lfo.frequency.setTargetAtTime(5 + 9 * level, t, 0.1); // pulses quicken towards the nosedive
    b.o.frequency.setTargetAtTime(260 + 80 * level, t, 0.1);
  }

  /** The tail on the dirt (sim.tailScrape 0..1, physics.js "Tail drag"): see SCRAPE_LEVEL. Built on first use. */
  _scrape(sim, t, sp) {
    const ctx = this.ctx;
    const scrape = sim.crashed || !sim.grounded ? 0 : sim.tailScrape || 0;
    if (!this.rasp) {
      if (scrape <= 0) return;
      const out = ctx.createGain();
      out.gain.value = 0;
      const cap = ctx.createWaveShaper();
      cap.curve = gritCapCurve();
      // the chatter: a gain whose level a sawtooth pulses between about a third and all
      const chat = ctx.createGain();
      chat.gain.value = 0.65;
      const lfo = ctx.createOscillator();
      lfo.type = 'sawtooth';
      lfo.frequency.value = SCRAPE_CHATTER[0];
      const depth = ctx.createGain();
      depth.gain.value = 0.35;
      lfo.connect(depth).connect(chat.gain);
      // band-passed noise (the dirt) ...
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.playbackRate.value = 1.6;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 700;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = SCRAPE_BAND[0];
      bp.Q.value = 1.1;
      src.connect(hp).connect(bp).connect(chat);
      // ... and a grind: a low sawtooth heard only in its harmonics
      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = 90;
      const sbp = ctx.createBiquadFilter();
      sbp.type = 'bandpass';
      sbp.frequency.value = 1300;
      sbp.Q.value = 2;
      const sg = ctx.createGain();
      sg.gain.value = 0.25;
      saw.connect(sbp).connect(sg).connect(chat);
      chat.connect(out).connect(cap).connect(this.master);
      src.start();
      saw.start();
      lfo.start();
      this.rasp = { out, bp, lfo, saw };
    }
    const r = this.rasp;
    // (tailScrape only decays towards 0 and never gets there, and SCRAPE_MIN is a floor: without the fade-out by `scrape / SCRAPE_OFF` a scrape that has died away kept its 35% for ever. The owner: "the sound happened, but then it never stops when the tail comes back up")
    const g = scrape > 0 ? SCRAPE_LEVEL * (SCRAPE_MIN + (1 - SCRAPE_MIN) * scrape) * clamp(sp / SCRAPE_V, 0, 1) * clamp(scrape / SCRAPE_OFF, 0, 1) : 0;
    r.out.gain.setTargetAtTime(g, t, g > 0 ? 0.03 : 0.08);
    r.bp.frequency.setTargetAtTime(SCRAPE_BAND[0] + (SCRAPE_BAND[1] - SCRAPE_BAND[0]) * scrape, t, 0.1);
    r.lfo.frequency.setTargetAtTime(SCRAPE_CHATTER[0] + (SCRAPE_CHATTER[1] - SCRAPE_CHATTER[0]) * clamp(sp / 8, 0, 1), t, 0.1);
    r.saw.frequency.setTargetAtTime(70 + 8 * sp, t, 0.1);
  }

  _bird() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain();
    const far = 0.25 + Math.random() * 0.75;
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500 + far * 5000; // distant birds lose their highs
    if (pan) {
      pan.pan.value = Math.random() * 2 - 1;
      g.connect(lp).connect(pan).connect(this.duckBus);
    } else g.connect(lp).connect(this.duckBus);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.connect(g);
    const kind = Math.floor(Math.random() * 4);
    const base = 2200 + Math.random() * 2600;
    const vol = 0.02 + far * 0.045;
    let t = t0;
    const note = (f0, f1, dur, gap = 0.03) => {
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      t += dur + gap;
    };
    if (kind === 0) for (let i = 0; i < 3 + Math.floor(Math.random() * 4); i++) note(base, base * 1.35, 0.07, 0.05);
    else if (kind === 1) {
      note(base * 1.3, base, 0.16, 0.06);
      note(base, base * 1.5, 0.1, 0.04);
      note(base * 1.5, base * 0.9, 0.2);
    } else if (kind === 2) for (let i = 0; i < 6 + Math.floor(Math.random() * 6); i++) note(base * (1 + 0.04 * i), base * 0.82, 0.045, 0.035);
    else {
      note(base * 0.7, base * 0.72, 0.28, 0.12);
      note(base * 0.56, base * 0.55, 0.36);
    }
    o.start(t0);
    o.stop(t + 0.1);
  }

  /**
   * An animal, heard from where it is (world/fauna.js says when): a deer's snort and stamp as it
   * bolts ('snort'), a squirrel scolding from its tree ('chatter'), a bear's huff ('huff'), a
   * hawk's cry overhead ('cry'), a turkey's gobble ('gobble'), a rabbit's thump ('thump').
   * `pan` -1..1 left to right of the camera, `far` metres away. All of them are soft, low-passed
   * and go through the bed's bus (so a spoken line ducks them, and pause and unlock apply), and
   * they are sparse: never two within ANIMAL_GAP seconds, never the same kind twice in a row
   * within its own gap. The tyre on the dirt is the sound that matters; these are an aside.
   * @returns whether it was played
   */
  animal(type, pan = 0, far = 0) {
    const ctx = this.ctx;
    const def = ANIMAL_SOUNDS[type];
    if (!def || !ctx || ctx.state !== 'running' || this.paused || far > def.range) return false;
    const now = ctx.currentTime;
    if (!this.animalAt) this.animalAt = {};
    if (now < (this.animalAt.any || 0) + ANIMAL_GAP || now < (this.animalAt[type] || -1e9) + def.gap) return false;
    this.animalAt.any = this.animalAt[type] = now;
    const near = clamp(1 - far / def.range, 0, 1);
    const vol = def.vol * (0.25 + 0.75 * near);
    const out = ctx.createGain();
    out.gain.value = 1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = def.top * (0.55 + 0.45 * near); // far off, the edge goes first
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1) * 0.8;
      out.connect(lp).connect(panner).connect(this.duckBus);
    } else out.connect(lp).connect(this.duckBus);
    const t0 = now + 0.02;
    /** a puff of filtered noise: [start, length, band centre from -> to, level, attack] */
    const puff = (at, dur, f0, f1, level, attack = 0.01, q = 1.2) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t0 + at);
      f.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(level * vol, t0 + at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      src.connect(f).connect(g).connect(out);
      src.start(t0 + at, Math.random() * 2, dur + 0.05);
    };
    /** a note that slides: [start, length, pitch from -> to, level, wave] */
    const tone = (at, dur, f0, f1, level, wave = 'sine', attack = 0.2) => {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(f0, t0 + at);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(level * vol, t0 + at + dur * attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(out);
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.05);
      return o;
    };
    if (type === 'snort') {
      // a sharp blow through the nose, then a hoof stamped
      puff(0, 0.17, 1500, 650, 2.4, 0.012, 1.4);
      tone(0.21, 0.11, 150, 60, 0.7, 'sine', 0.08);
      puff(0.21, 0.06, 420, 260, 1.2, 0.004, 0.8);
    } else if (type === 'chatter') {
      // a run of quick dry notes, falling away
      const n = 7 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        const f = 1750 + Math.random() * 350 - i * 25;
        tone(i * 0.075 + Math.random() * 0.012, 0.045, f, f * 0.62, 1 - i * 0.06, 'triangle', 0.15);
      }
    } else if (type === 'huff') {
      // two breaths blown out through loose lips
      puff(0, 0.34, 520, 300, 1, 0.07, 0.7);
      puff(0.5, 0.42, 480, 260, 0.8, 0.09, 0.7);
      tone(0, 0.3, 95, 70, 0.5, 'sine', 0.3);
    } else if (type === 'cry') {
      // the red-tail's long hoarse scream, sliding down
      const o = tone(0, 0.95, 2500, 1650, 1, 'sawtooth', 0.12);
      const rasp = ctx.createOscillator();
      rasp.frequency.value = 62;
      const depth = ctx.createGain();
      depth.gain.value = 55;
      rasp.connect(depth).connect(o.frequency);
      rasp.start(t0);
      rasp.stop(t0 + 1.05);
      puff(0, 0.9, 2300, 1700, 0.35, 0.1, 2.5);
    } else if (type === 'gobble') {
      // a quick descending warble
      for (let i = 0; i < 9; i++) tone(i * 0.062, 0.05, 1150 - i * 55, 820 - i * 40, 1 - i * 0.07, 'triangle', 0.3);
    } else if (type === 'thump') {
      tone(0, 0.09, 170, 70, 1.5, 'sine', 0.06);
      tone(0.16, 0.09, 160, 65, 1.2, 'sine', 0.06);
      puff(0, 0.05, 380, 240, 0.5, 0.004, 0.8);
    }
    return true;
  }

  /**
   * Someone on the trail, heard from where they are: `type` one of PASSER_SOUNDS, `pan` -1..1
   * left to right of the camera, `far` metres away, `closing` m/s toward the listener (the pitch
   * rises coming, falls going), `kid` a child's voice (higher) and a little bell.
   * Through the bed's bus like the animals, sparse (PASSER_GAP), never loud. @returns whether it played
   */
  passer(type, pan = 0, far = 0, closing = 0, kid = false) {
    const ctx = this.ctx;
    const def = PASSER_SOUNDS[type];
    if (!def || !ctx || ctx.state !== 'running' || this.paused || far > def.range) return false;
    const now = ctx.currentTime;
    if (!this.passerAt) this.passerAt = {};
    if (now < (this.passerAt.any || 0) + PASSER_GAP || now < (this.passerAt[type] || -1e9) + def.gap) return false;
    this.passerAt.any = this.passerAt[type] = now;
    const near = clamp(1 - far / def.range, 0, 1);
    const vol = def.vol * (0.25 + 0.75 * near);
    const dop = clamp(343 / (343 - clamp(closing, -40, 40)), 0.88, 1.13); // a simple Doppler ratio
    const out = ctx.createGain();
    out.gain.value = 1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = def.top * (0.5 + 0.5 * near);
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1) * 0.8;
      out.connect(lp).connect(panner).connect(this.duckBus);
    } else out.connect(lp).connect(this.duckBus);
    const t0 = now + 0.02;
    /**
     * A voiced syllable: pitch contour f0 [start, peak, end] (Hz), formants [F1, F2] from -> to,
     * starting `at` s for `dur` s, with vibrato. A sawtooth through two band-passes is a vowel.
     */
    const voice = (at, dur, f0, fa, fb, level = 1) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const k = kid ? 1.75 : 1;
      const f = o.frequency;
      f.setValueAtTime(f0[0] * k * dop, t0 + at);
      f.linearRampToValueAtTime(f0[1] * k * dop, t0 + at + dur * 0.35);
      f.linearRampToValueAtTime(f0[2] * k * dop, t0 + at + dur);
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5 + Math.random();
      const depth = ctx.createGain();
      depth.gain.value = f0[1] * k * 0.025;
      vib.connect(depth).connect(f);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0 + at);
      env.gain.exponentialRampToValueAtTime(level * vol, t0 + at + Math.min(0.05, dur * 0.2));
      env.gain.setValueAtTime(level * vol, t0 + at + dur * 0.7);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      const fk = kid ? 1.2 : 1;
      for (let i = 0; i < 2; i++) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = i ? 9 : 6;
        bp.frequency.setValueAtTime(fa[i] * fk * dop, t0 + at);
        bp.frequency.linearRampToValueAtTime(fb[i] * fk * dop, t0 + at + dur);
        const g = ctx.createGain();
        g.gain.value = i ? 0.5 : 1;
        o.connect(bp).connect(g).connect(env);
      }
      env.connect(out);
      o.start(t0 + at);
      vib.start(t0 + at);
      o.stop(t0 + at + dur + 0.05);
      vib.stop(t0 + at + dur + 0.05);
    };
    /** breath before a vowel ("h"), or a consonant's hiss */
    const breath = (at, dur, freq, level) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * dop;
      bp.Q.value = 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(level * vol, t0 + at + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      src.connect(bp).connect(g).connect(out);
      src.start(t0 + at, Math.random() * 2, dur + 0.05);
    };
    /** a bell: inharmonic partials ringing down. */
    const ding = (at, f, level) => {
      for (const [m, l, d] of [[1, 1, 0.9], [2.76, 0.45, 0.5], [5.4, 0.2, 0.25]]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * m * dop;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.exponentialRampToValueAtTime(level * l * vol, t0 + at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
        o.connect(g).connect(out);
        o.start(t0 + at);
        o.stop(t0 + at + d + 0.05);
      }
    };
    if (type === 'whoop') {
      // "whooo!": an "oo" opening to "oh" as the pitch climbs and falls away
      breath(0, 0.1, 900, 0.4);
      voice(0.04, 0.75, [230, 430, 300], [330, 750], [620, 1050], 1);
    } else if (type === 'yeehaw') {
      voice(0, 0.26, [290, 380, 360], [300, 2300], [320, 2200], 0.9); // "yee"
      breath(0.25, 0.08, 1400, 0.5);
      voice(0.3, 0.55, [380, 360, 230], [750, 1150], [700, 1100], 1); // "haw"
    } else if (type === 'hey') {
      breath(0, 0.07, 1500, 0.4);
      voice(0.04, 0.32, [170, 215, 165], [580, 1850], [420, 2200], 1); // "hey"
    } else if (type === 'call') {
      // "on your left!": four quick syllables
      voice(0, 0.14, [180, 190, 185], [600, 950], [550, 900], 0.9);
      voice(0.15, 0.12, [190, 200, 195], [350, 1800], [400, 1100], 0.8);
      voice(0.28, 0.24, [220, 245, 200], [500, 1800], [550, 1700], 1);
      breath(0.48, 0.05, 3500, 0.25);
    } else if (type === 'kid') {
      // "hiii!" / "wheee!": high, sliding up and down
      voice(0, 0.5, [260, 330, 280], [700, 1800], [320, 2500], 1);
    } else if (type === 'shout') {
      // "Hey! You can't...": a barked syllable, then a run of clipped, falling ones
      breath(0, 0.08, 1300, 0.6);
      voice(0.05, 0.3, [150, 205, 170], [600, 1800], [650, 1700], 1);
      for (let i = 0; i < 4; i++) voice(0.45 + i * 0.16, 0.13, [175 - i * 6, 185 - i * 6, 160 - i * 8], [500 + (i % 2) * 200, 1500 + (i % 3) * 300], [550, 1400], 0.75);
    } else if (type === 'scold') {
      // "This is a HIKING trail!": a rising, nagging run with one stressed word near the end
      for (let i = 0; i < 5; i++) {
        const stress = i === 3 ? 1.25 : 1;
        voice(i * 0.17, i === 3 ? 0.26 : 0.14, [240 * stress, 265 * stress, 235 * stress], [450 + (i % 2) * 250, 2000 - (i % 2) * 600], [500, 1800], i === 3 ? 1 : 0.7);
      }
    } else if (type === 'bell') {
      const f = kid ? 3300 : 2500;
      ding(0, f, 1);
      ding(0.16, f, 0.8);
    }
    return true;
  }

  /**
   * A brush run (world/brushplan.js): leaves brushing the rider's legs and arms, a soft band of
   * noise that swishes in and out with speed. Faint on the tread (the bushes lean in either side,
   * sim.brushRun), up to BRUSH_LOUD with the wheel in them (sim.brush, metres in); well under the
   * grit, which stays the sound of the ride. Nobody has heard it.
   */
  _brush(sim, t, sp, moving) {
    const into = clamp((sim.brush || 0) / 0.4, 0, 1);
    const swish = 0.5 + 0.5 * Math.abs(Math.sin(t * (1.7 + sp * 0.8)) * Math.sin(t * 0.63 + 2.1));
    const g = moving * (sim.brushRun || 0) * clamp(sp / 6, 0, 1) * (BRUSH_SOFT + (BRUSH_LOUD - BRUSH_SOFT) * into) * swish;
    this.leaves.g.gain.setTargetAtTime(g, t, 0.05);
    this.leaves.f.frequency.setTargetAtTime(2200 + sp * 110 + 1200 * into, t, 0.1);
  }

  /**
   * Going over a wooden bridge (the owner: "Thump Thump Thump Thump Thump real fast"): one hollow
   * thump each time the wheel crosses a plank, so the rate follows the speed (a plank every 0.42 m:
   * about 14 a second at 13 mph). Short lowpassed noise knock plus a quick falling sine for the
   * hollow body, each a little different. Quiet under a grit that cuts out on the deck.
   */
  _planks(sim, dt, t) {
    const sp = Math.abs(sim.v);
    if (!sim.grounded || sim.crashed || sp < 0.8 || !onDeck(sim.x, sim.z)) {
      this.plankPhase = 0;
      return;
    }
    this.plankPhase = (this.plankPhase || 0) + (sp * (this.speedScale || 1) * dt) / PLANK_PITCH; // (planks crossed per wall second: main.js SCALE)
    let n = Math.floor(this.plankPhase);
    this.plankPhase -= n;
    n = Math.min(n, 3); // a long frame must not burst
    const ctx = this.ctx;
    for (let i = 0; i < n; i++) {
      const at = t + ((i + 1) / (n + 1)) * Math.min(dt, 0.05);
      const vol = clamp(0.28 + sp * 0.028, 0.28, 0.6) * (0.8 + Math.random() * 0.4); // (the owner: 'hardly heard it over the motor' (9 dB up), then 'double the loudness': x2 again)
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 520 + Math.random() * 260;
      f.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
      src.connect(f).connect(g).connect(this.master);
      src.start(at, Math.random() * 2, 0.08);
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.setValueAtTime(150 + Math.random() * 40, at);
      o.frequency.exponentialRampToValueAtTime(70, at + 0.07);
      og.gain.setValueAtTime(vol * 0.9, at);
      og.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      o.connect(og).connect(this.master);
      o.start(at);
      o.stop(at + 0.1);
    }
  }

  _burst(freq, dur, vol, type = 'lowpass') {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, dur + 0.05);
    // body thud
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(38, t + dur * 0.8);
    og.gain.setValueAtTime(vol * 1.4, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  /**
   * A near miss: band-passed noise swept down (the solid going by, a touch of Doppler), panned to its
   * side (`pan` -1 left .. 1 right of the camera), louder and quicker the faster (`speed` m/s).
   * Through the bed's bus, so it ducks under a spoken line. @returns whether it played
   */
  whoosh(speed, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.paused || !this.noiseBuf) return false;
    const fast = clamp((speed - 5.4) / (11.2 - 5.4), 0, 1);
    const vol = WHOOSH_VOL * (0.55 + 0.45 * fast);
    const dur = 0.42 - 0.14 * fast;
    const t = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(2400 + 1200 * fast, t);
    bp.frequency.exponentialRampToValueAtTime(700, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(pan, -1, 1) * 0.85;
      src.connect(bp).connect(g).connect(panner).connect(this.duckBus);
    } else src.connect(bp).connect(g).connect(this.duckBus);
    src.start(t, Math.random() * 2, dur + 0.05);
    return true;
  }
  /**
   * The ambulance's siren (src/ambulance.js; docs/features/ambulance.md), synthesised: a wail sweeping
   * up and down while it drives in, the two-tone hi-lo once it has stopped. Call every frame: `level`
   * 0..1 (0 lets it die away), `pan` -1..1 and `far` metres from the camera, `closing` m/s toward it
   * (Doppler), `hilo` stopped. Straight to the master (not the bed's bus); the bed steps back under it
   * once as it starts and comes back once as it ends, scheduled with a spoken line's duck (_duckBack).
   */
  siren(level, pan = 0, far = 0, closing = 0, hilo = false) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const s = this.sir;
    if (!(level > 0.001)) {
      if (!s) return;
      s.g.gain.setTargetAtTime(0, t, 0.15);
      for (const o of s.osc) o.stop(t + 1);
      this.sir = null;
      this._duckBack(t, 0.4); // (full again, or after the line being spoken)
      return;
    }
    if (!s) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = SIREN_HZ;
      const o2 = ctx.createOscillator(); // a softer tone an octave down gives it body
      o2.type = 'triangle';
      o2.frequency.value = SIREN_HZ / 2;
      const lfo = ctx.createOscillator();
      lfo.type = 'triangle';
      lfo.frequency.value = SIREN_WAIL[0];
      const depth = ctx.createGain();
      depth.gain.value = SIREN_WAIL[1];
      const depth2 = ctx.createGain();
      depth2.gain.value = SIREN_WAIL[1] / 2;
      lfo.connect(depth).connect(o.frequency);
      lfo.connect(depth2).connect(o2.frequency);
      const mix = ctx.createGain();
      mix.gain.value = 0.55;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      lp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.value = 0;
      const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.connect(lp);
      o2.connect(mix).connect(lp);
      lp.connect(g);
      if (pn) g.connect(pn).connect(this.master);
      else g.connect(this.master);
      for (const x of [o, o2, lfo]) x.start(t);
      this.sir = { o, o2, lfo, depth, depth2, lp, g, pn, hilo: false, osc: [o, o2, lfo] };
      this._duckBack(t, 0.3); // (down to SIREN_DUCK now, or as the line being spoken ends)
    }
    const r = this.sir;
    if (hilo !== r.hilo) {
      // stopped: hi-lo, two notes in turn, rather than the sweep
      r.hilo = hilo;
      r.lfo.type = hilo ? 'square' : 'triangle';
      const [hz, depth] = hilo ? SIREN_HILO : SIREN_WAIL;
      r.lfo.frequency.setValueAtTime(hz, t);
      r.depth.gain.setTargetAtTime(depth, t, 0.05);
      r.depth2.gain.setTargetAtTime(depth / 2, t, 0.05);
    }
    const near = clamp(1 - far / 160, 0, 1);
    r.g.gain.setTargetAtTime(SIREN_VOL * level * (0.08 + 0.92 * near * near), t, 0.12);
    r.lp.frequency.setTargetAtTime(900 + 2600 * near, t, 0.2); // far off it is muffled by the trees
    const dop = clamp(343 / (343 - clamp(closing, -40, 40)), 0.9, 1.1);
    const cents = 1200 * Math.log2(dop);
    r.o.detune.setTargetAtTime(cents, t, 0.1);
    r.o2.detune.setTargetAtTime(cents, t, 0.1);
    if (r.pn) r.pn.pan.setTargetAtTime(clamp(pan, -1, 1) * 0.7, t, 0.1);
  }
  /**
   * A find picked up (world/finds.js; docs/features/stoke.md): three quick rising sine notes with a soft click on the
   * first, synthesised (no recording). Through the bed's bus, so a spoken line ducks it. @returns whether it played
   */
  pickup() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.paused) return false;
    const t0 = ctx.currentTime + 0.01;
    [880, 1175, 1568].forEach((f, i) => {
      const t = t0 + i * 0.075;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(PICKUP_VOL * (i === 2 ? 1 : 0.75), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 2 ? 0.42 : 0.16));
      o.connect(g).connect(this.duckBus);
      o.start(t);
      o.stop(t + 0.45);
    });
    return true;
  }
  thump(impact) {
    if (impact > 0.8) this._burst(500, 0.18, clamp(impact * 0.02, 0.012, 0.15));
  }
  crash(speed) {
    this._burst(1400, 0.5, clamp(0.12 + speed * 0.018, 0.12, 0.3));
    setTimeout(() => this._burst(700, 0.35, 0.11), 260);
  }
}
