// Menu music: WHEN it plays and how it fades. Pure (no three.js, no DOM): tests/menumusic.test.mjs.
// The player itself (a media element on its own gain, into the riding bed's duck bus) is `Sound.music` in audio.js.
// Docs: docs/features/menu-music.md.

export const MUSIC_LEVEL = 0.25; // the track's gain before the duck bus and the master (the file is about -17 LUFS; voices are VOICE_RMS 0.11 ~ -19 dBFS: this puts it ~11 dB under them, and a spoken line ducks it another DUCK). Tune by feel with ?music=<n> (a multiplier of this), ?music=0 is off
export const MUSIC_FADE = 1.5; // seconds from silent to full (and back)
export const MUSIC_URL = 'assets/music/menu.mp3';

/** States whose screen has music: the title screen (all four steps) and the Workshop. Never riding, paused, over, the tutorial. */
const MUSIC_STATES = new Set(['menu', 'workshop']);

/** 1 when the screen has music, else 0. `tutorial`: Learn to ride (its cards and rides are never musical). */
export function musicTarget(state, { tutorial = false } = {}) {
  return !tutorial && MUSIC_STATES.has(state) ? 1 : 0;
}

/** One frame of the fade: `level` moves toward `target` at 1/MUSIC_FADE a second, never past it (monotonic, bounded 0..1). */
export function fadeStep(level, target, dt, seconds = MUSIC_FADE) {
  const step = Math.max(0, dt) / Math.max(seconds, 1e-3);
  const next = level < target ? Math.min(target, level + step) : Math.max(target, level - step);
  return Math.min(1, Math.max(0, next));
}

/** `?music=` in a query string: 0 off, a number multiplies MUSIC_LEVEL (0 to 4), anything else (or none) is 1. */
export function musicParam(search) {
  const m = /[?&]music=([^&#]*)/.exec(search || '');
  if (!m) return 1;
  const n = Number(m[1]);
  return Number.isFinite(n) && m[1] !== '' ? Math.min(4, Math.max(0, n)) : 1;
}
