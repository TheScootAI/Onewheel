// PURE: the section file format (v0) and its parse / serialize.
// See docs/handoff/editor-gemini.md section 4.

// The format itself (its constants, the kinds table, the sculpt limits, parse and serialize) lives in the
// game, src/world/sections.js, so the editor and the game read ONE copy: the editor imports from src/,
// the game never imports from editor/. Re-exported here under the names the editor has always used.
import { SECTION_FORMAT, SECTION_VERSION, SECTION_KINDS, SECTION_KIND_KEYS, SECTION_LIMITS, parseSection, serializeSection } from '../src/world/sections.js';

export const FORMAT = SECTION_FORMAT;
export const FORMAT_VERSION = SECTION_VERSION;
/** One row per feature kind; the inspector UI is built from this table (src/world/sections.js SECTION_KINDS). */
export const KINDS = SECTION_KINDS;
export const KIND_KEYS = SECTION_KIND_KEYS;
/** Slider ranges and defaults for trail curve, trail height, and off-trail terrain hill sculpting. */
export const SHAPER_LIMITS = SECTION_LIMITS;

let _nextId = 1;

/** Generate a fresh id with prefix (default 'f') that does not collide with `existingIds`. */
export function freshId(existingIds = null, prefix = 'f') {
  let id;
  do {
    id = `${prefix}${_nextId++}`;
  } while (existingIds && existingIds.has(id));
  return id;
}

/** A new empty document { format, version, name, author, zone: { a, b }, features: [] }. */
export function emptyDocument(zone = { a: 0, b: 600 }, name = 'Untitled section', author = '') {
  const a = Number(zone?.a ?? 0);
  const b = Number(zone?.b ?? 600);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) {
    throw new Error(`emptyDocument: zone.a (${a}) must be < zone.b (${b})`);
  }
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    name: String(name),
    author: String(author),
    zone: { a, b },
    features: [],
  };
}

/** A feature of `kind` at trail position `s` with every param filled with its default and a fresh id. */
export function defaults(kind, s, existingIds = null) {
  const spec = KINDS[kind];
  if (!spec) throw new Error(`Unknown feature kind: "${kind}"`);
  if (typeof s !== 'number' || !Number.isFinite(s)) {
    throw new Error(`defaults: s must be a finite number (got ${s})`);
  }
  const feat = {
    id: freshId(existingIds),
    kind,
    s,
  };
  if (spec.sides) feat.side = 'left';
  for (const [k, def] of Object.entries(spec.params)) {
    feat[k] = def.def;
  }
  return feat;
}

/**
 * parse(text) -> document, or throw an Error whose message lists every problem (readable).
 * Structure only (src/world/sections.js parseSection); domain rules are validate.js's.
 */
export function parse(text) {
  if (typeof text !== 'string') throw new Error('Invalid section document:\n- Input must be a JSON string');
  return parseSection(text);
}

/** serialize(doc) -> string: stable key order, 2-space indent, trailing newline. parse(serialize(d)) deep-equals d. */
export const serialize = serializeSection;
