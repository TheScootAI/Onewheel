// PURE: the section file format (v0) and its parse / serialize. See docs/handoff/editor-gemini.md section 4.
export const FORMAT = 'trailfloat-section';
export const FORMAT_VERSION = 0;

/**
 * One row per feature kind; the inspector UI is built from this table (adding a kind = adding a row).
 * params: name -> { min, max, def, step, unit }. `side` is 'left' | 'right' relative to travel (+z).
 * TODO(step 3): fill the ranges from the game's own numbers (docs/features/*.md, land.js); mark guesses.
 */
export const KINDS = {
  berm: { label: 'Berm', sides: true, params: { height: { min: 0.5, max: 1.4, def: 1.0, step: 0.05, unit: 'm' } } },
  rock: { label: 'Rock', sides: false, params: { offset: { min: -2, max: 2, def: 0, step: 0.1, unit: 'm' }, size: { min: 0.2, max: 0.6, def: 0.4, step: 0.05, unit: 'm' } } },
  root: { label: 'Root', sides: false, params: {} },
  drop: { label: 'Drop', sides: false, params: { height: { min: 0.3, max: 1.2, def: 0.8, step: 0.05, unit: 'm' } } },
  kicker: { label: 'Kicker', sides: false, params: {} },
  seesaw: { label: 'Seesaw', sides: false, params: {} },
  beam: { label: 'Balance beam', sides: false, params: {} },
  log: { label: 'Log', sides: false, params: {} },
  boulder: { label: 'Boulder', sides: true, params: {} },
  ruts: { label: 'Ruts', sides: false, params: { length: { min: 10, max: 40, def: 25, step: 1, unit: 'm' } } },
  sign: { label: 'Sign', sides: true, params: {} },
};

/** TODO(step 3): a new empty document { format, version, name, author, zone:{a,b}, features:[] }. */
export function emptyDocument(zone = { a: 0, b: 600 }) {
  throw new Error('emptyDocument not implemented yet (step 3)');
}

/** TODO(step 3): a feature of `kind` at trail position `s` with defaults filled in and a fresh id. */
export function defaults(kind, s) {
  throw new Error('defaults not implemented yet (step 3)');
}

/** TODO(step 3): parse(text) -> document, or throw an Error whose message lists every problem (readable). */
export function parse(text) {
  throw new Error('parse not implemented yet (step 3)');
}

/** TODO(step 3): serialize(doc) -> string: stable key order, 2-space indent, trailing newline. parse(serialize(d)) deep-equals d. */
export function serialize(doc) {
  throw new Error('serialize not implemented yet (step 3)');
}
