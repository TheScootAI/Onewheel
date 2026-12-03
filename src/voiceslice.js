// Voice lines decoded one at a time (the owner: "Can you load the lines while they are riding, play them when ready
// and then discard them?"). A speaker's mp3 sprite (public/assets/voices/<id>.mp3, tools/voices.mjs) is kept as its
// compressed bytes only; a line is cut out of it by byte range, whole mp3 frames, decoded shortly before it plays and
// dropped after (audio.js keeps a small LRU of decoded lines: VoiceCache below).
//
// No three.js, no DOM, no Web Audio here (tests/voiceslice.test.mjs drives it headless):
//   * mp3Frames(bytes)    the sprite's frame table: byte offset of every audio frame, the LAME/Info header's encoder delay
//   * lineSlice(tab, t, d) which bytes hold the line at sprite time t..t+d, and where in their decode the line starts
//   * VoiceCache          decoded lines by key, an LRU capped in bytes, with the decodes in flight
//
// The timeline. voices.json's `t` is a time in the sprite as a browser decodes the WHOLE file: the decoder drops
// the encoder's delay plus its own (LAME header: encDelay + 529 samples, `skip`) at the start. A slice has no header,
// so its decode keeps them: sample j of a slice that starts at audio frame f0 is sample f0 * 1152 + j - skip of the
// whole. Concatenated sprites (tools/voice_add.mjs append, `-c copy`) carry a second Info frame mid-stream: it
// decodes as one frame of silence in both, so the arithmetic holds (and their `t` were measured on the decode).
// A slice starts PRE_FRAMES early: a layer III frame may borrow up to 511 bytes from the frames before it (the bit
// reservoir), so the first frame or two of a slice can decode wrong; the line itself sits well after them. Lines are
// 0.2 s apart in silence (tools/voices.mjs GAP) and fade in and out over 6 ms, so a few ms either way is unheard.

export const FRAME = 1152; // samples per MPEG-1 layer III frame
export const DECODER_DELAY = 529; // samples every mp3 decoder's synthesis lags by
export const PRE_FRAMES = 8; // frames read before the line: the bit reservoir (511 bytes back); 4 left a few lines a sample or two off at the onset, 8 decodes every line of every sprite bit for bit as the whole file does (ffmpeg)
export const POST_FRAMES = 2; // ... and after it

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]; // MPEG-1 layer III, kbps
const RATES = [44100, 48000, 32000];

/** The header at byte i, if it is an MPEG-1 layer III frame's: { size, rate } (bytes, Hz). */
function header(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xfa) return null; // sync, MPEG-1, layer III
  const br = BITRATES[b[i + 2] >> 4];
  const rate = RATES[(b[i + 2] >> 2) & 3];
  if (!br || !rate) return null;
  const pad = (b[i + 2] >> 1) & 1;
  return { size: Math.floor((144000 * br) / rate) + pad, rate, mono: (b[i + 3] >> 6) === 3 };
}

/**
 * The frame table of an mp3 sprite. `bytes` a Uint8Array (or ArrayBuffer).
 * @returns { offsets: byte offset of every audio frame (the leading Info frame left out), end: where the last ends,
 *   rate: Hz, skip: samples a whole-file decode drops at the start (encDelay + 529 with a LAME header, else 0) }
 *   or null when this is not an MPEG-1 layer III stream
 */
export function mp3Frames(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let i = 0;
  // an ID3v2 tag in front
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 && b.length > 10) i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) + (b[5] & 0x10 ? 10 : 0);
  // the first frame: sync where the next frame's header follows
  for (; i < b.length - 4; i++) {
    const h = header(b, i);
    if (h && header(b, i + h.size)) break;
  }
  const first = header(b, i);
  if (!first) return null;
  const offsets = [];
  let skip = 0;
  // the Xing / Info frame (no audio): after the side info, 17 bytes mono, 32 stereo
  const side = first.mono ? 17 : 32;
  const tag = String.fromCharCode(b[i + 4 + side], b[i + 5 + side], b[i + 6 + side], b[i + 7 + side]);
  let at = i;
  if (tag === 'Xing' || tag === 'Info') {
    // the LAME extension: encoder delay, 12 bits, at 0x8d from the tag in a LAME-written header
    const x = i + 4 + side;
    const flags = b[x + 7];
    let o = x + 8;
    if (flags & 1) o += 4; // frames
    if (flags & 2) o += 4; // bytes
    if (flags & 4) o += 100; // TOC
    if (flags & 8) o += 4; // quality
    const lame = String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
    if (lame === 'LAME' || lame === 'Lavc' || lame === 'Lavf') {
      const enc = (b[o + 21] << 4) | (b[o + 22] >> 4);
      skip = enc + DECODER_DELAY; // (FFmpeg: enc_delay + 528 + 1)
    }
    at += first.size;
  }
  for (;;) {
    const h = header(b, at);
    if (!h || at + h.size > b.length) break;
    offsets.push(at);
    at += h.size;
  }
  return { offsets, end: at, rate: first.rate, skip };
}

/**
 * The bytes for one line of the sprite: whole frames, PRE_FRAMES before and POST_FRAMES after.
 * @param tab mp3Frames()'s table; t, d the line's start and length in seconds (voices.json)
 * @returns { from, to: byte range [from, to), frames: how many, at: s into the slice's decode where the line starts }
 */
export function lineSlice(tab, t, d) {
  const n = tab.offsets.length;
  const s0 = Math.round(t * tab.rate) + tab.skip; // the line's first sample, counted from the first audio frame
  const s1 = Math.round((t + d) * tab.rate) + tab.skip;
  const f0 = Math.max(0, Math.min(n - 1, Math.floor(s0 / FRAME) - PRE_FRAMES));
  const f1 = Math.max(f0 + 1, Math.min(n, Math.ceil(s1 / FRAME) + POST_FRAMES));
  const from = tab.offsets[f0];
  const to = f1 < n ? tab.offsets[f1] : tab.end;
  // (a slice's decode drops nothing: its sample j is the decoder's raw output sample f0 * FRAME + j)
  return { from, to, frames: f1 - f0, at: (s0 - f0 * FRAME) / tab.rate };
}

/**
 * Where the line starts in a slice's decode, given what the decoder actually returned: a decoder that trims its own
 * delay (or the encoder's) at the start of a headerless stream returns fewer samples than frames * FRAME, and the line
 * sits that much earlier. `got` the decoded length in seconds. Trimming of more than two frames is not believed.
 */
export function sliceStart(slice, rate, got) {
  const want = (slice.frames * FRAME) / rate;
  const trimmed = Math.max(0, Math.min((2 * FRAME) / rate, want - got));
  return Math.max(0, slice.at - trimmed);
}

/**
 * Decoded lines by key ('character@t'), least recently used dropped first once over `cap` bytes. A line being played
 * is held by its player, not here: dropping it from the cache does not cut it off (the AudioBufferSourceNode keeps it).
 * `decode(key)` returns a Promise of { buf, bytes, ... }; get() starts it once and shares it.
 */
export class VoiceCache {
  constructor(cap = 6e6) {
    this.cap = cap;
    this.map = new Map(); // key -> { value, bytes } (insertion order = use order)
    this.pending = new Map(); // key -> Promise
    this.bytes = 0;
  }
  /** The decoded line, or undefined (and the cache's use order is refreshed). */
  peek(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    this.map.delete(key);
    this.map.set(key, e);
    return e.value;
  }
  has(key) {
    return this.map.has(key);
  }
  /** The line, decoded now or when `decode` resolves; one decode per key at a time. */
  get(key, decode) {
    const hit = this.peek(key);
    if (hit !== undefined) return Promise.resolve(hit);
    let p = this.pending.get(key);
    if (!p) {
      p = Promise.resolve()
        .then(() => decode(key))
        .then(
          (value) => {
            this.pending.delete(key);
            if (value) this.put(key, value, value.bytes || 0);
            return value;
          },
          (err) => {
            this.pending.delete(key);
            throw err;
          },
        );
      this.pending.set(key, p);
    }
    return p;
  }
  put(key, value, bytes) {
    const old = this.map.get(key);
    if (old) {
      this.bytes -= old.bytes;
      this.map.delete(key);
    }
    this.map.set(key, { value, bytes });
    this.bytes += bytes;
    this.trim();
  }
  /** Drop the least recently used until under the cap (the newest is always kept). */
  trim(cap = this.cap) {
    for (const [key, e] of this.map) {
      if (this.bytes <= cap || this.map.size <= 1) break;
      this.map.delete(key);
      this.bytes -= e.bytes;
    }
  }
  clear() {
    this.map.clear();
    this.bytes = 0;
  }
}

/** A decoded line's bytes of PCM (an AudioBuffer: Float32, per channel). */
export function bufferBytes(buf) {
  return buf ? (buf.length || 0) * (buf.numberOfChannels || 1) * 4 : 0;
}

/** The key a decoded line is cached under. */
export function lineKey(character, t) {
  return character + '@' + t;
}

/**
 * A sprite's loudness as the browser will decode it: voices.json `level` ({ "44100": { rms, peak }, "48000": ... },
 * tools/voice_levels.mjs) at the rate nearest the context's (resampling moves the peak a little: 0.4 dB for HowLau).
 * @returns { rms, peak } or null (no `level`: audio.js measures a whole decode once, as before)
 */
export function levelAt(entry, rate) {
  const lv = entry && entry.level;
  if (!lv || typeof lv !== 'object') return null;
  let best = null;
  let gap = Infinity;
  for (const [r, v] of Object.entries(lv)) {
    const g = Math.abs(+r - rate);
    if (v && v.rms > 0 && v.peak > 0 && g < gap) {
      gap = g;
      best = v;
    }
  }
  return best;
}

/**
 * The lines to decode ahead (Chatter.upcoming(): who may speak which event soon) as { character, t, d }, in order,
 * each once, at most `maxSeconds` of them (more would push the lines about to be wanted out of the cache).
 * A want with a `variant` is that one line; without, every variant of the event (chatter draws which at the moment).
 */
export function planLines(bank, wants, maxSeconds = 20) {
  const out = [];
  const seen = new Set();
  let total = 0;
  for (const w of wants) {
    const list = w && bank[w.character] && bank[w.character][w.event];
    if (!Array.isArray(list)) continue;
    const pick = w.variant != null ? [list[(w.variant | 0) % list.length]] : list;
    for (const l of pick) {
      if (!l) continue;
      const key = lineKey(w.character, +l.t || 0);
      if (seen.has(key)) continue;
      const d = +l.d || 1;
      if (total + d > maxSeconds) return out;
      seen.add(key);
      total += d;
      out.push({ character: w.character, t: +l.t || 0, d });
    }
  }
  return out;
}
