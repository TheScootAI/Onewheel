// Master volume: the Settings step's slider (the owner, 2026-12-08: "Need a volume slider in settings.").
// Pure (no three.js, no DOM): tests/volume.test.mjs. The gain node itself is `Sound.setVolume` in audio.js (after the
// compressor, so every route to the speaker goes through it); index.html's launch-page music reads the same saved value
// with its own one-line copy of `parseVolume` (the test holds the two equal). Docs: docs/features/sound.md, "Master volume".

export const VOLUME_KEY = 'tf-volume'; // localStorage: the slider's position, 0 to 1 ("0.85")
export const VOLUME_DEFAULT = 1; // 100%: today's levels, bit for bit (a gain of exactly 1)
export const VOLUME_STEP = 0.05; // one press of left / right (D-pad, stick, arrow key) on the slider: 5%

/** 0..1; anything not a finite number is the default (a fresh install must never boot silent). */
export function clampVolume(v) {
  const n = typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : VOLUME_DEFAULT;
}

/** A saved value (a string, or null when nothing is saved) to 0..1. Null, '', junk: the default. */
export function parseVolume(s) {
  if (s == null) return VOLUME_DEFAULT;
  const t = String(s).trim();
  if (t === '') return VOLUME_DEFAULT;
  return clampVolume(Number(t));
}

/** `?volume=<0..1>` in a query string: the value, or null when absent or junk (then the saved one stands). */
export function volumeParam(search) {
  const m = /[?&]volume=([^&#]*)/.exec(search || '');
  if (!m || m[1].trim() === '') return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? clampVolume(n) : null;
}

/** The volume this page starts at: the URL's, else the saved one, else 100%. */
export function startVolume(search, saved) {
  const u = volumeParam(search);
  return u != null ? u : parseVolume(saved);
}

/** The gain for slider position `v`: v squared (perceptual: the lower half is still useful), 0 = 0 and 1 = exactly 1. */
export function volumeGain(v) {
  const c = clampVolume(v);
  return c * c;
}

/** One step from `v` (`dir` +1 / -1), on the 5% grid in whole percents so 100% lands on exactly 1. */
export function stepVolume(v, dir) {
  const pct = Math.round(clampVolume(v) * 100);
  const stepPct = Math.round(VOLUME_STEP * 100);
  const grid = dir > 0 ? Math.floor(pct / stepPct) * stepPct + stepPct : Math.ceil(pct / stepPct) * stepPct - stepPct;
  return Math.min(100, Math.max(0, grid)) / 100;
}

/** The label beside the slider: "85%". */
export const volumeLabel = (v) => `${Math.round(clampVolume(v) * 100)}%`;
