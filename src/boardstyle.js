// The player's board style, chosen in the Workshop (the owner: "Add a workshop from main menu
// where you can customize your board by picking the color of your railguards and bumpers").
// Data only: no three.js, no DOM, so it is tested headless (tests/boardstyle.test.mjs).
//
// A style is { rail, bumper }: `rail` is 'character' (the rider's own colour, which follows a
// change of rider) or a palette hex; `bumper` is a palette hex. It is saved as JSON under
// STYLE_KEY; anything that does not parse or is not in the palette falls back to the default.

export const STYLE_KEY = 'tf-board';

/** Rail guard colour of each character (tuned to read from behind against the dirt, and apart from each other). */
export const GUARD_COLORS = {
  michelle: 0xd6336c, rootbeer: 0xc0392b, trooper: 0x3f6b3a, gent: 0x7a4b21, bolt: 0x1e90ff,
  ranger: 0xe0a100, pixie: 0x9b59ff, howlau: 0xf2f2f2, mannequin: 0x9aa0a6,
};
export const GUARD_FALLBACK = 0x9aa0a6;

/** The swatches offered for both parts (lower-case hex). */
export const PALETTE = [
  { name: 'Black', hex: '#141518' },
  { name: 'Graphite', hex: '#5b6068' },
  { name: 'White', hex: '#f2f2ee' },
  { name: 'Red', hex: '#d42a2a' },
  { name: 'Orange', hex: '#ff7a1a' },
  { name: 'Yellow', hex: '#ffd21f' },
  { name: 'Lime', hex: '#8fdc2a' },
  { name: 'Forest', hex: '#2f7a3c' },
  { name: 'Teal', hex: '#17b3a6' },
  { name: 'Blue', hex: '#2b6fe8' },
  { name: 'Purple', hex: '#8a4bea' },
  { name: 'Pink', hex: '#ff4fa3' },
  // found on the trail (docs/features/stoke.md "Finds"): six more, locked like the rest until found
  { name: 'Coral', hex: '#ff6f61' },
  { name: 'Mint', hex: '#7ce8c4' },
  { name: 'Sky', hex: '#6cc4ff' },
  { name: 'Copper', hex: '#b8693d' },
  { name: 'Sand', hex: '#d8c28f' },
  { name: 'Plum', hex: '#7a2f6e' },
];

// ---------------------------------------------------------------------------------- unlocks (finds)
// The owner: "I like the idea of having to find railguard and bumpers that are different colors to unlock those colors in
// the workshop though!  It gives a reason to go down the side trails.  Maybe behind a cabin and what not as well."; then
// "you can make 2 standard colors available to start for both rail guards and bumpers and then you find the rest.  have
// one guard and one bumper like 200m into the trail so people see you can find them."
// Two starters for each part; every other palette colour is locked per part until its find is picked up
// (world/finds.js). The rail guards' Rider swatch (the character's own colour, GUARD_COLORS) is always open: each
// character's default is never locked. Saved as JSON { rail: [hex], bumper: [hex] } under UNLOCK_KEY.
export const STARTERS = Object.freeze(['#141518', '#f2f2ee']); // Black, White: both parts
export const UNLOCK_KEY = 'tf-unlocks';
export const PARTS = Object.freeze(['rail', 'bumper']);
/** Every colour locked at the start, the same for both parts. */
export const LOCKABLE = Object.freeze(PALETTE.map((p) => p.hex).filter((h) => !STARTERS.includes(h)));
export const ALL_UNLOCKED = Object.freeze({ rail: LOCKABLE, bumper: LOCKABLE });

/** The saved text (or null) -> { rail: [hex], bumper: [hex] } (only real lockable colours). Never throws. */
export function parseUnlocks(text) {
  const out = { rail: [], bumper: [] };
  if (typeof text !== 'string' || !text) return out;
  try {
    const j = JSON.parse(text);
    if (j && typeof j === 'object') {
      for (const part of PARTS) {
        if (!Array.isArray(j[part])) continue;
        for (const h of j[part]) if (typeof h === 'string' && LOCKABLE.includes(h.toLowerCase()) && !out[part].includes(h.toLowerCase())) out[part].push(h.toLowerCase());
      }
    }
  } catch { /* none */ }
  return out;
}
export function serialiseUnlocks(u) {
  return JSON.stringify(parseUnlocks(JSON.stringify(u || {})));
}
/** May `part` take colour `v` with these unlocks? Starters always, the Rider colour on rail guards always; null unlocks = all. */
export function isUnlocked(part, v, unlocks) {
  if (part === 'rail' && v === CHARACTER) return true;
  if (typeof v !== 'string') return false;
  const h = v.toLowerCase();
  if (STARTERS.includes(h)) return true;
  if (!unlocks) return true;
  return !!(unlocks[part] && unlocks[part].includes(h));
}

export const CHARACTER = 'character';
export const DEFAULT_STYLE = Object.freeze({ rail: CHARACTER, bumper: '#141518' });

const inPalette = (v) => typeof v === 'string' && PALETTE.some((p) => p.hex === v.toLowerCase());

/**
 * A clean style from anything: unknown or missing parts take their default. With `unlocks` (parseUnlocks), a colour
 * not yet found also takes the default (a tampered save, or a pick made with ?unlockall=1); without, any palette colour.
 */
export function normaliseStyle(obj, unlocks = null) {
  const o = obj && typeof obj === 'object' ? obj : {};
  const rail = o.rail === CHARACTER ? CHARACTER : inPalette(o.rail) ? o.rail.toLowerCase() : DEFAULT_STYLE.rail;
  const bumper = inPalette(o.bumper) ? o.bumper.toLowerCase() : DEFAULT_STYLE.bumper;
  return {
    rail: isUnlocked('rail', rail, unlocks) ? rail : DEFAULT_STYLE.rail,
    bumper: isUnlocked('bumper', bumper, unlocks) ? bumper : DEFAULT_STYLE.bumper,
  };
}

/** The saved text (or null) -> a style (see normaliseStyle for `unlocks`). Never throws. */
export function parseStyle(text, unlocks = null) {
  if (typeof text !== 'string' || !text) return { ...DEFAULT_STYLE };
  try {
    return normaliseStyle(JSON.parse(text), unlocks);
  } catch {
    return { ...DEFAULT_STYLE };
  }
}

export function serialiseStyle(style) {
  return JSON.stringify(normaliseStyle(style));
}

const toInt = (hex) => parseInt(hex.slice(1), 16);

/** The rail guards' colour (0xRRGGBB) for this style on this rider. */
export function railColor(style, rider) {
  const s = normaliseStyle(style);
  if (s.rail === CHARACTER) return GUARD_COLORS[rider] ?? GUARD_FALLBACK;
  return toInt(s.rail);
}

/** The bumpers' colour (0xRRGGBB). */
export function bumperColor(style) {
  return toInt(normaliseStyle(style).bumper);
}

/** A swatch's display name, for a hex or 'character'. */
export function colorName(v) {
  if (v === CHARACTER) return 'Character';
  const p = PALETTE.find((q) => q.hex === String(v).toLowerCase());
  return p ? p.name : '';
}

// ---------------------------------------------------------------------------------- board tuning
// The Workshop's "Board tuning" (the owner: "I think in workshop we could have some board tuning settings and
// turning off pushback warning could be one of them."). One JSON object under TUNE_KEY, extensible (unknown keys are
// dropped, missing ones take their default). pushbackWarning: a sound / rumble only, the sim never reads it.
// ridersCollide (the owner: "Then have a setting to make it so riders can collide with other riders to make passing
// harder."): riders who are up are solid to each other (pileup.js collide); off by default, only an explicit true.

export const TUNE_KEY = 'tf-board-tune';
export const DEFAULT_TUNE = Object.freeze({ pushbackWarning: true, ridersCollide: false });

/** A clean tuning from anything. */
export function normaliseTune(obj) {
  const o = obj && typeof obj === 'object' ? obj : {};
  return { pushbackWarning: o.pushbackWarning === false ? false : DEFAULT_TUNE.pushbackWarning, ridersCollide: o.ridersCollide === true };
}

/** The saved text (or null) -> a tuning. Never throws. */
export function parseTune(text) {
  if (typeof text !== 'string' || !text) return { ...DEFAULT_TUNE };
  try {
    return normaliseTune(JSON.parse(text));
  } catch {
    return { ...DEFAULT_TUNE };
  }
}

export function serialiseTune(tune) {
  return JSON.stringify(normaliseTune(tune));
}
