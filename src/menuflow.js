// The title screen's steps (the owner: "We need to rethink the selection process here. I am fine
// with it being the rider selection step, the friends selection step, the ride settings step and
// then Let's Ride!"). Pure logic, no three.js and no DOM (tests/menuflow.test.mjs); main.js wires
// the buttons and index.html lays the steps out. Details: docs/features/menu.md.

export const STEPS = ['rider', 'friends', 'settings', 'ride'];
// Any number of friends (the owner, 2026-12-05: "can you make it so I can select as many friends as I want to ride with me.  I want
// to see how it performs."): every character but the player's own, 8 of the 9. It was 2.
export const MAX_FRIENDS = 8;

const clampStep = (i) => Math.max(0, Math.min(STEPS.length - 1, i | 0));

/** The step after `i` (it stays on the last). */
export const nextStep = (i) => clampStep(i + 1);
/** The step before `i` (it stays on the first). */
export const backStep = (i) => clampStep(i - 1);

/**
 * A step from `?step=` (1 to 4, or a step's name) or a saved index; anything else is null.
 * @param {string|number|null|undefined} v
 */
export function parseStep(v) {
  if (v == null || v === '') return null;
  const s = String(v).trim().toLowerCase();
  const byName = STEPS.indexOf(s);
  if (byName >= 0) return byName;
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= STEPS.length ? n - 1 : null;
}

/**
 * Where the title screen opens: a `?step=` wins, then the step a reload came back to (a change of
 * detail, time or ride reloads the page), then the last step for anyone who has ridden or picked
 * before (one tap to ride), the first for a new player.
 */
export function firstStep({ param = null, back = null, returning = false } = {}) {
  const p = parseStep(param);
  if (p != null) return p;
  const b = parseStep(back);
  if (b != null) return b;
  return returning ? STEPS.length - 1 : 0;
}

/**
 * Tap a friend: drop them if they were coming, add them if not; one more than `max` replaces the one
 * chosen first. `null` is the Solo chip: nobody.
 * @param {string[]} names
 * @param {string|null} name
 */
export function toggleFriend(names, name, max = MAX_FRIENDS) {
  if (name == null) return [];
  return names.includes(name) ? names.filter((x) => x !== name) : [...names, name].slice(-max);
}

/**
 * Saved or `?friends=` picks ("a,b,c"): the known ones, each once, at most `max` (an old two-friend pick loads as it was).
 * @param {string} saved  @param {(n: string) => boolean} known
 */
export function parseFriends(saved, known, max = MAX_FRIENDS) {
  const out = [];
  for (const n of String(saved).split(',')) if (known(n) && !out.includes(n)) out.push(n);
  return out.slice(0, max);
}

/** "Solo ride", "With Gent", "With Trooper and Gent", "With Trooper, Gent and Bolt", "With Trooper, Gent and 5 more" (it fits the 292 px title screen). */
export function friendsText(names, label = (n) => n) {
  if (!names.length) return 'Solo ride';
  if (names.length <= 2) return 'With ' + names.map(label).join(' and ');
  if (names.length === 3) return `With ${label(names[0])}, ${label(names[1])} and ${label(names[2])}`;
  return `With ${label(names[0])}, ${label(names[1])} and ${names.length - 2} more`;
}

/** The Ride button's words: downloads first, then whether this starts a ride or continues one. */
export function startLabel({ pending = 0, paused = false } = {}) {
  if (pending > 0) return 'Loading riders';
  return paused ? 'Resume' : "Let's ride!";
}

/**
 * Which navigation shows on step `i`: Back except on the first, Next except on the last, and the
 * Ride button on the last (and on every step while paused, so a ride can always be resumed).
 */
export function navFor(i, paused = false) {
  const s = clampStep(i);
  return { back: s > 0, next: s < STEPS.length - 1, ride: paused || s === STEPS.length - 1 };
}

/** The rider before or after `name` in `list` (wraps round), for the arrows beside the name. */
export function cycle(list, name, dir) {
  const i = list.indexOf(name);
  const n = list.length;
  if (!n) return name;
  return list[(((i < 0 ? 0 : i) + dir) % n + n) % n];
}
