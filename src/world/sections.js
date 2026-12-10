// Sections: stretches of trail authored in the trail editor (editor/, a prototype) and ridden in
// the game. The owner: "What about making a trail editor that i could actually make some of these
// sections myself?"
//
// This file is the format and its math, and nothing else: no three.js, no DOM, and NO import of
// land.js (land.js imports this; the editor imports this; the game never imports editor/). What a
// section does to the world is land.js "Sections" (an overlay over the untouched base world);
// whether one can be ridden is sectioncheck.js. Details: docs/features/editor.md,
// docs/handoff/editor-section-contract.md.
//
// A section is plain data ({ format, version, name, author, zone: { a, b }, features: [], and the
// optional sculpt lists curve, height, terrain }). `zone` is in the trail parameter (= world z).
// Every sculpt is a raised-cosine bell, 0 beyond its span, times the zone's own fade (zoneFade:
// exactly 0 for the first and last SECTION_EDGE metres of the zone and everywhere outside it), so
// outside [zone.a, zone.b] a section changes nothing at all.

export const SECTION_FORMAT = 'trailfloat-section';
export const SECTION_VERSION = 0;
/** localStorage key the editor autosaves its document under, and `?section=draft` reads. */
export const SECTION_DRAFT_KEY = 'tf-editor-draft';

export const SECTION_EDGE = 4; // m inside each end of the zone where every sculpt is exactly 0 (the profile is a curve through samples a metre apart, a bend is measured over 6 m)
export const SECTION_FADE = 16; // ...and eases in over this (or 15% of the zone, if less) after that
export const SECTION_MARGIN = 15; // m of the trail parameter a feature keeps from both ends of its zone
export const SECTION_ZONE = [40, 3000]; // the shortest and the longest zone (m of the trail parameter)
export const SECTION_START = 140; // no zone begins before this: the start of the trail stays as it is (the tutorial signs after it are things in the way: land.js sectionBlockers)
export const DEFAULT_CURVE_SPAN = 30; // m each side along z that one curve point bends
export const DEFAULT_HEIGHT_SPAN = 30; // m each side along the trail that one height point lifts
// A curve moves the trail sideways and the ground with it: all of it within SHIFT_IN m of the centre
// line, none beyond shiftOut(the largest shift), which is wide enough that the ground never folds.
export const SHIFT_IN = 10;
export const SHIFT_OUT = 28;
export const shiftOut = (cmax) => Math.max(SHIFT_OUT, SHIFT_IN + 2 * cmax);
// A height point lifts the tread and the land beside it: all of it within HEIGHT_IN m, none beyond HEIGHT_OUT.
export const HEIGHT_IN = 3;
export const HEIGHT_OUT = 22;

/**
 * One row per feature kind (the editor's inspector is built from this table). params: name ->
 * { type?, min?, max?, def, step?, unit?, maxLen? }. `side` is 'left' | 'right' of travel in +z
 * (+x is LEFT: src/rider/physics.js). Which kinds the game builds, and with which of the game's
 * own numbers, is land.js "Sections" (SECTION_BUILDS there).
 */
export const SECTION_KINDS = {
  berm: { label: 'Berm', sides: true, params: { height: { min: 0.5, max: 1.4, def: 1.0, step: 0.05, unit: 'm' }, length: { min: 18, max: 50, def: 28, step: 1, unit: 'm' } } },
  rock: { label: 'Rock', sides: false, params: { offset: { min: -2, max: 2, def: 0, step: 0.1, unit: 'm' }, size: { min: 0.2, max: 0.6, def: 0.4, step: 0.05, unit: 'm' } } },
  root: { label: 'Root', sides: false, params: { offset: { min: -1, max: 1, def: 0, step: 0.1, unit: 'm' } } },
  drop: { label: 'Drop', sides: false, params: { height: { min: 0.3, max: 1.2, def: 0.8, step: 0.05, unit: 'm' } } },
  kicker: { label: 'Kicker', sides: false, params: { height: { min: 0.2, max: 0.6, def: 0.44, step: 0.02, unit: 'm' } } },
  // (timber: the game builds its own seesaw, skinny and log ride at their own size, land.js SECTION_BUILDS; a `length` in an older document is kept and ignored)
  seesaw: { label: 'Seesaw', sides: false, params: {} },
  beam: { label: 'Balance beam', sides: false, params: {} },
  log: { label: 'Log ride', sides: false, params: {} },
  boulder: { label: 'Boulder', sides: true, params: { offset: { min: 0.5, max: 5, def: 3.2, step: 0.1, unit: 'm' }, size: { min: 0.35, max: 1.2, def: 0.7, step: 0.05, unit: 'm' } } },
  ruts: { label: 'Ruts', sides: false, params: { length: { min: 10, max: 60, def: 25, step: 1, unit: 'm' } } },
  // a tree of the game's own (forest.js draws it with the forest, solid like the forest's trunks): species picks the
  // prototype family, offset is metres from the centre line to its trunk, size its scale, yaw its turn (degrees)
  tree: { label: 'Tree', sides: true, params: { species: { type: 'string', def: 'pine', options: ['pine', 'oak', 'ash', 'aspen', 'bush'], maxLen: 8 }, offset: { min: 1.5, max: 30, def: 4, step: 0.5, unit: 'm' }, size: { min: 0.6, max: 1.6, def: 1, step: 0.05 }, yaw: { min: 0, max: 360, def: 0, step: 5, unit: 'deg' } } },
  sign: { label: 'Sign', sides: true, params: { text: { type: 'string', def: 'SLOW', maxLen: 24 }, offset: { min: 1.2, max: 4, def: 1.8, step: 0.1, unit: 'm' } } },
};
export const SECTION_KIND_KEYS = Object.keys(SECTION_KINDS);

/**
 * Edits to things the world already has (`world` in a document: [{ id, kind, op: 'edit', scope: 'all', params }]).
 * One row per kind, shaped like SECTION_KINDS (the editor's inspector is built from it). `scope: 'all'` is the only
 * scope: one entry changes every one of the world's own of that kind along the whole trail, not only in the zone
 * (the owner: "all pump tracks should update when I change one"). Where it does not fit, that one keeps the world's
 * own (land.js setSection's report says which). `def` is the world's own number: an absent param is the world's.
 * docs/handoff/editor-world-edits.md.
 */
export const WORLD_KINDS = {
  pumpCircuit: {
    label: 'Pump circuit',
    scopes: ['all'],
    params: {
      radius: { label: 'Turn radius', min: 5, max: 14, def: 14, step: 0.5, unit: 'm' },
      taper: { label: 'Second turn smaller by', min: -7, max: 7, def: 0, step: 0.5, unit: 'm' },
      straight: { label: 'Straights', min: 12, max: 44, def: 36, step: 1, unit: 'm' },
      rollers: { label: 'Rollers per straight', min: 1, max: 6, def: 3, step: 1, integer: true },
      rollerHeight: { label: 'Roller height', min: 0.2, max: 0.6, def: 0.52, step: 0.02, unit: 'm' },
      berm: { label: 'Wall height (turns)', min: 0.6, max: 1.4, def: 1.3, step: 0.05, unit: 'm' },
    },
  },
  // One grand hill reshaped (the owner: "I want to be able to make the adjustments in the editor, test ride it and then give you
  // the new values though.  That is what the editor is for"): `scope: 'one'` and `k`, the hill's slot (13 or 61). Each param is
  // land.js's own number of that name (`code`); `def` is null because the world's own differs by hill (land.js grandHillDefaults(k)).
  // Laid when a ride loads, not over a sampled world (land.js setGrandHillEdits); everything beyond the hill lies as much lower as
  // the hill falls further. docs/features/editor.md "Reshaping a grand hill".
  grandHill: {
    label: 'Grand hill',
    scopes: ['one'],
    target: 'k',
    params: {
      grade: { label: 'Face grade', code: 'HILL_LIST[k].grade', min: 0.1, max: 1.5, def: null, step: 0.01 },
      face: { label: 'Face length (lip to foot, m of z)', code: 'HILL_LIST[k].face', min: 100, max: 260, def: null, step: 1, unit: 'm' },
      plunge: { label: 'Plunge grade', code: 'HILL_PLUNGE', min: 0.2, max: 1.5, def: null, step: 0.01 },
      plungeHold: { label: 'Plunge held for', code: 'HILL_PLUNGE_HOLD', min: 0, max: 80, def: null, step: 1, unit: 'm' },
      lipR: { label: 'Lip radius (roll-over)', code: 'HILL_LIP_R', min: 5, max: 80, def: null, step: 1, unit: 'm' },
      midR: { label: 'Plunge-to-face radius', code: 'HILL_MID_R', min: 5, max: 150, def: null, step: 1, unit: 'm' },
      outR: { label: 'Foot radius', code: 'HILL_OUT_R', min: 10, max: 200, def: null, step: 1, unit: 'm' },
    },
  },
};
export const WORLD_KIND_KEYS = Object.keys(WORLD_KINDS);
/** The world's own params of a kind ({ radius: 7, ... }). */
export const worldDefaults = (kind) => Object.fromEntries(Object.entries(WORLD_KINDS[kind].params).map(([k, p]) => [k, p.def]));

/** Slider ranges and defaults of the sculpt points. */
export const SECTION_LIMITS = {
  curve: { dx: { min: -30, max: 30, def: 0, step: 0.5, unit: 'm' }, span: { min: 10, max: 120, def: 30, step: 2, unit: 'm' } },
  height: { dy: { min: -20, max: 25, def: 0, step: 0.25, unit: 'm' }, span: { min: 8, max: 120, def: 30, step: 2, unit: 'm' } },
  terrain: { offset: { min: -28, max: 28, def: 10, step: 0.5, unit: 'm' }, dy: { min: -20, max: 30, def: 4, step: 0.25, unit: 'm' }, radius: { min: 3, max: 35, def: 10, step: 0.5, unit: 'm' } },
};

// --- parse / serialize ----------------------------------------------------------------------

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** One feature in stable key order (omitted optional keys are not invented, unknown ones are kept, sorted). */
function normalizeFeature(f) {
  const spec = SECTION_KINDS[f.kind];
  const out = { id: f.id, kind: f.kind, s: f.s };
  if ('side' in f) out.side = f.side;
  const known = spec ? Object.keys(spec.params) : [];
  for (const k of known) if (k in f) out[k] = f[k];
  for (const k of Object.keys(f).filter((q) => q !== 'id' && q !== 'kind' && q !== 's' && q !== 'side' && !known.includes(q)).sort()) out[k] = f[k];
  return out;
}
const normalizeCurve = (p) => ('span' in p ? { id: p.id, s: p.s, dx: p.dx, span: p.span } : { id: p.id, s: p.s, dx: p.dx });
const normalizeHeight = (p) => ('span' in p ? { id: p.id, s: p.s, dy: p.dy, span: p.span } : { id: p.id, s: p.s, dy: p.dy });
const normalizeTerrain = (p) => ({ id: p.id, s: p.s, offset: p.offset, dy: p.dy, radius: p.radius });
/** A world edit in stable key order; its params in the table's order (only those given). */
function normalizeWorld(w) {
  const spec = WORLD_KINDS[w.kind];
  const params = {};
  if (spec && w.params) for (const k of Object.keys(spec.params)) if (k in w.params) params[k] = w.params[k];
  return spec?.target ? { id: w.id, kind: w.kind, op: w.op, scope: w.scope, [spec.target]: w[spec.target], params } : { id: w.id, kind: w.kind, op: w.op, scope: w.scope, params };
}
/** A document's grand hill edits as land.js setGrandHillEdits takes them: [{ k, params }]. */
export const hillEditsOf = (doc) => (doc?.world ?? []).filter((w) => w.kind === 'grandHill').map((w) => ({ k: w.k, params: { ...w.params } }));
function checkWorld(arr, errors) {
  if (!Array.isArray(arr)) {
    errors.push('world must be an array');
    return;
  }
  const seen = new Set();
  const targets = new Set();
  arr.forEach((w, i) => {
    const at = `world[${i}]`;
    if (!isPlainObject(w)) {
      errors.push(`${at} must be an object`);
      return;
    }
    if (typeof w.id !== 'string' || w.id.trim() === '') errors.push(`${at}.id must be a non-empty string`);
    else if (seen.has(w.id)) errors.push(`${at}.id "${w.id}" is duplicated`);
    else seen.add(w.id);
    const spec = typeof w.kind === 'string' ? WORLD_KINDS[w.kind] : null;
    if (!spec) {
      errors.push(`${at}.kind "${w.kind}" is not a kind of the world's that can be edited (${WORLD_KIND_KEYS.join(', ')})`);
      return;
    }
    if (w.op !== 'edit') errors.push(`${at}.op must be "edit" (got ${JSON.stringify(w.op)})`);
    if (!spec.scopes.includes(w.scope)) errors.push(`${at}.scope must be ${spec.scopes.map((q) => JSON.stringify(q)).join(' or ')} (got ${JSON.stringify(w.scope)})`);
    if (spec.target && !Number.isInteger(w[spec.target])) errors.push(`${at}.${spec.target} must be a whole number (which ${spec.label.toLowerCase()}: its slot)`);
    const target = spec.target ? `${w.kind}/${w.scope}/${w[spec.target]}` : `${w.kind}/${w.scope}`;
    if (targets.has(target)) errors.push(spec.target ? `${at}: a second edit of the ${spec.label.toLowerCase()} at ${spec.target} ${w[spec.target]} (one entry each)` : `${at}: a second edit of every ${spec.label.toLowerCase()} (one entry each)`);
    targets.add(target);
    if (!isPlainObject(w.params)) {
      errors.push(`${at}.params must be an object`);
      return;
    }
    for (const [k, v] of Object.entries(w.params)) {
      const ps = spec.params[k];
      if (!ps) errors.push(`${at}.params.${k} is not a parameter of a ${spec.label.toLowerCase()} (${Object.keys(spec.params).join(', ')})`);
      else if (typeof v !== 'number' || !Number.isFinite(v)) errors.push(`${at}.params.${k} must be a finite number`);
      else if (v < ps.min || v > ps.max) errors.push(`${at}.params.${k} (${v}) must be ${ps.min} to ${ps.max}`);
      else if (ps.integer && !Number.isInteger(v)) errors.push(`${at}.params.${k} (${v}) must be a whole number`);
    }
  });
}

function checkPoints(arr, key, fields, errors, optionalPositive = []) {
  if (!Array.isArray(arr)) {
    errors.push(`${key} must be an array`);
    return;
  }
  const seen = new Set();
  arr.forEach((p, i) => {
    const at = `${key}[${i}]`;
    if (!isPlainObject(p)) {
      errors.push(`${at} must be an object`);
      return;
    }
    if (typeof p.id !== 'string' || p.id.trim() === '') errors.push(`${at}.id must be a non-empty string`);
    else if (seen.has(p.id)) errors.push(`${at}.id "${p.id}" is duplicated`);
    else seen.add(p.id);
    for (const f of fields) if (typeof p[f] !== 'number' || !Number.isFinite(p[f])) errors.push(`${at}.${f} must be a finite number`);
    if (fields.includes('radius') && typeof p.radius === 'number' && p.radius <= 0) errors.push(`${at}.radius must be > 0`);
    for (const f of optionalPositive) if (f in p && (typeof p[f] !== 'number' || !Number.isFinite(p[f]) || p[f] <= 0)) errors.push(`${at}.${f} must be a positive finite number`);
  });
}

/**
 * A section document from its JSON text (or from an object already parsed), or an Error whose message
 * lists every problem. Structure only: the format, the version, the zone, ids, kinds, positions and
 * the types of the parameters. Where things may stand is land.js setSection's to say (it drops what may
 * not, with a reason each), and whether the result can be ridden is sectioncheck.js.
 */
export function parseSection(text) {
  let raw = text;
  if (typeof text === 'string') {
    try {
      raw = JSON.parse(text);
    } catch (e) {
      throw new Error(`Invalid JSON: ${e.message}`);
    }
  } else if (text === null || text === undefined) throw new Error('Invalid section document:\n- Input must be a JSON string');
  if (!isPlainObject(raw)) throw new Error('Invalid section document:\n- Root value must be a JSON object');
  const errors = [];
  if (raw.format !== SECTION_FORMAT) errors.push(`format must be "${SECTION_FORMAT}" (got ${JSON.stringify(raw.format)})`);
  if (raw.version !== SECTION_VERSION) errors.push(`version must be ${SECTION_VERSION} (got ${JSON.stringify(raw.version)})`);
  if (typeof raw.name !== 'string') errors.push('name must be a string');
  if (raw.author !== undefined && typeof raw.author !== 'string') errors.push('author must be a string');
  if (!isPlainObject(raw.zone)) errors.push('zone must be an object { a, b }');
  else {
    const okA = typeof raw.zone.a === 'number' && Number.isFinite(raw.zone.a);
    const okB = typeof raw.zone.b === 'number' && Number.isFinite(raw.zone.b);
    if (!okA) errors.push('zone.a must be a finite number');
    if (!okB) errors.push('zone.b must be a finite number');
    if (okA && okB && raw.zone.a >= raw.zone.b) errors.push(`zone.a (${raw.zone.a}) must be strictly less than zone.b (${raw.zone.b})`);
  }
  if (!Array.isArray(raw.features)) errors.push('features must be an array');
  else {
    const seen = new Set();
    raw.features.forEach((f, i) => {
      const at = `features[${i}]`;
      if (!isPlainObject(f)) {
        errors.push(`${at} must be an object`);
        return;
      }
      if (typeof f.id !== 'string' || f.id.trim() === '') errors.push(`${at}.id must be a non-empty string`);
      else if (seen.has(f.id)) errors.push(`${at}.id "${f.id}" is duplicated`);
      else seen.add(f.id);
      const spec = typeof f.kind === 'string' ? SECTION_KINDS[f.kind] : null;
      if (!spec) errors.push(`${at}.kind "${f.kind}" is not a known kind (${SECTION_KIND_KEYS.join(', ')})`);
      if (typeof f.s !== 'number' || !Number.isFinite(f.s)) errors.push(`${at}.s must be a finite number`);
      if ('side' in f && f.side !== 'left' && f.side !== 'right') errors.push(`${at}.side must be "left" or "right" (got ${JSON.stringify(f.side)})`);
      if (!spec) return;
      for (const [name, ps] of Object.entries(spec.params)) {
        if (!(name in f)) continue;
        const v = f[name];
        if (ps.type === 'string') {
          if (typeof v !== 'string') errors.push(`${at}.${name} must be a string`);
          else if (ps.maxLen && v.length > ps.maxLen) errors.push(`${at}.${name} exceeds max length ${ps.maxLen}`);
          else if (ps.options && !ps.options.includes(v)) errors.push(`${at}.${name} must be one of ${ps.options.join(', ')} (got ${JSON.stringify(v)})`);
        } else if (typeof v !== 'number' || !Number.isFinite(v)) errors.push(`${at}.${name} must be a finite number`);
      }
    });
  }
  if ('curve' in raw && raw.curve !== undefined) checkPoints(raw.curve, 'curve', ['s', 'dx'], errors, ['span']);
  if ('height' in raw && raw.height !== undefined) checkPoints(raw.height, 'height', ['s', 'dy'], errors, ['span']);
  if ('terrain' in raw && raw.terrain !== undefined) checkPoints(raw.terrain, 'terrain', ['s', 'offset', 'dy', 'radius'], errors);
  if ('world' in raw && raw.world !== undefined) checkWorld(raw.world, errors);
  if (errors.length) throw new Error('Invalid section document:\n- ' + errors.join('\n- '));
  const out = { format: raw.format, version: raw.version, name: raw.name, author: raw.author ?? '', zone: { a: raw.zone.a, b: raw.zone.b }, features: raw.features.map(normalizeFeature) };
  if (Array.isArray(raw.curve)) out.curve = raw.curve.map(normalizeCurve);
  if (Array.isArray(raw.height)) out.height = raw.height.map(normalizeHeight);
  if (Array.isArray(raw.terrain)) out.terrain = raw.terrain.map(normalizeTerrain);
  if (Array.isArray(raw.world)) out.world = raw.world.map(normalizeWorld);
  return out;
}

/** The document as text: stable key order, two spaces, a trailing newline. parseSection(serializeSection(d)) deep-equals d. */
export function serializeSection(doc) {
  const o = { format: doc.format, version: doc.version, name: doc.name, author: doc.author ?? '', zone: { a: doc.zone.a, b: doc.zone.b }, features: (doc.features ?? []).map(normalizeFeature) };
  if (Array.isArray(doc.curve)) o.curve = doc.curve.map(normalizeCurve);
  if (Array.isArray(doc.height)) o.height = doc.height.map(normalizeHeight);
  if (Array.isArray(doc.terrain)) o.terrain = doc.terrain.map(normalizeTerrain);
  if (Array.isArray(doc.world)) o.world = doc.world.map(normalizeWorld);
  return JSON.stringify(o, null, 2) + '\n';
}

// --- the math -------------------------------------------------------------------------------

const S0 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const S1 = (t) => (t <= 0 || t >= 1 ? 0 : 6 * t * (1 - t));
const S2 = (t) => (t <= 0 || t >= 1 ? 0 : 6 - 12 * t);
const fadeWidth = (a, b) => Math.max(0, Math.min(SECTION_FADE, (b - a) * 0.15, (b - a) / 2 - SECTION_EDGE));

/**
 * The zone's own fade at z: 0 outside [a, b] and for SECTION_EDGE m inside each end, 1 in the
 * middle, eased (smoothstep) between. Every sculpt is multiplied by it. `out` (optional) gets
 * { v, dv, ddv }: the fade and its first two derivatives.
 */
export function zoneFade(a, b, z, out) {
  const w = fadeWidth(a, b);
  let v = 0;
  let dv = 0;
  let ddv = 0;
  if (w > 0 && z > a + SECTION_EDGE && z < b - SECTION_EDGE) {
    const ta = (z - a - SECTION_EDGE) / w;
    const tb = (b - SECTION_EDGE - z) / w;
    const fa = S0(ta);
    const fb = S0(tb);
    v = fa * fb;
    if (out) {
      const da = S1(ta) / w;
      const db = -S1(tb) / w;
      dv = da * fb + fa * db;
      ddv = (S2(ta) / (w * w)) * fb + 2 * da * db + fa * (S2(tb) / (w * w));
    }
  }
  if (out) {
    out.v = v;
    out.dv = dv;
    out.ddv = ddv;
  }
  return v;
}

const _f = { v: 0, dv: 0, ddv: 0 };
/**
 * The sum of the bells `points` ([{ s, v, span }]: v * (1 + cos(pi (z - s) / span)) / 2 within span of
 * s, 0 beyond) at z, times the zone's fade: { v, dv, ddv }, the value and its exact first and second
 * derivatives along z. Identically 0 outside the zone and outside every point's span.
 */
export function evalLocalBells(a, b, points, z, defaultSpan = DEFAULT_CURVE_SPAN, out = { v: 0, dv: 0, ddv: 0 }) {
  out.v = out.dv = out.ddv = 0;
  if (!points || points.length === 0 || z <= a || z >= b) return out;
  let v = 0;
  let dv = 0;
  let ddv = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const span = p.span > 0 ? p.span : defaultSpan;
    const dz = z - p.s;
    if (dz <= -span || dz >= span) continue;
    const k = Math.PI / span;
    const c = Math.cos(k * dz);
    const sn = Math.sin(k * dz);
    v += p.v * 0.5 * (1 + c);
    dv -= p.v * 0.5 * k * sn;
    ddv -= p.v * 0.5 * k * k * c;
  }
  if (v === 0 && dv === 0 && ddv === 0) return out;
  zoneFade(a, b, z, _f);
  out.v = v * _f.v;
  out.dv = dv * _f.v + v * _f.dv;
  out.ddv = ddv * _f.v + 2 * dv * _f.dv + v * _f.ddv;
  return out;
}

/** The bells alone (no fade) at z. */
function bells(points, z) {
  let v = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const dz = z - p.s;
    if (dz > -p.span && dz < p.span) v += p.v * 0.5 * (1 + Math.cos((Math.PI * dz) / p.span));
  }
  return v;
}
/** The stretches of z that `points` reach, merged and clipped to [a, b]: [[lo, hi], ...] in order. */
function spansOf(points, a, b) {
  const all = points.map((p) => [Math.max(a, p.s - p.span), Math.min(b, p.s + p.span)]).filter((q) => q[1] > q[0]).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const q of all) {
    if (out.length && q[0] <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], q[1]);
    else out.push(q);
  }
  return out;
}
const _b = { v: 0, dv: 0, ddv: 0 };

/**
 * A document made ready to sample: { doc, name, a, b, curve, height (the points that do something:
 * [{ id, s, v, span }]), hasCurve, hasHeight, cmax (the largest sideways shift, m), shiftOut,
 * curveSpans, heightSpans, and the functions
 *   shift(z)       the trail's sideways shift at z (m toward +x), shiftD(z) its slope dx/dz;
 *   lift(s)        the tread's lift at trail parameter s (m);
 *   liftRaw(s)     ...without the zone's fade (land.js fades the land beside the trail by world z);
 *   fade(z)        zoneFade for this zone;
 *   inCurve(z, m)  whether z is within m metres of a stretch the curve moves.
 * `curve` / `height` may be given to replace the document's (land.js drops the points that may not stand).
 */
export function compileSection(doc, curve = doc.curve, height = doc.height) {
  const a = doc.zone.a;
  const b = doc.zone.b;
  const pts = (list, key, span) =>
    (list ?? []).filter((p) => Number.isFinite(p.s) && Number.isFinite(p[key]) && p[key] !== 0).map((p) => ({ id: p.id, s: p.s, v: p[key], span: p.span > 0 ? p.span : span }));
  const C = pts(curve, 'dx', DEFAULT_CURVE_SPAN);
  const H = pts(height, 'dy', DEFAULT_HEIGHT_SPAN);
  const curveSpans = spansOf(C, a, b);
  const heightSpans = spansOf(H, a, b);
  const cLo = curveSpans.length ? curveSpans[0][0] : Infinity;
  const cHi = curveSpans.length ? curveSpans[curveSpans.length - 1][1] : -Infinity;
  const hLo = heightSpans.length ? heightSpans[0][0] : Infinity;
  const hHi = heightSpans.length ? heightSpans[heightSpans.length - 1][1] : -Infinity;
  const fade = (z) => zoneFade(a, b, z);
  const shift = (z) => (z <= cLo || z >= cHi ? 0 : evalLocalBells(a, b, C, z, DEFAULT_CURVE_SPAN, _b).v);
  const shiftD = (z) => (z <= cLo || z >= cHi ? 0 : evalLocalBells(a, b, C, z, DEFAULT_CURVE_SPAN, _b).dv);
  const liftRaw = (s) => (s <= hLo || s >= hHi ? 0 : bells(H, s));
  const lift = (s) => (s <= hLo || s >= hHi ? 0 : bells(H, s) * zoneFade(a, b, s));
  let cmax = 0;
  for (let z = cLo; z < cHi; z += 0.5) cmax = Math.max(cmax, Math.abs(shift(z)));
  const inCurve = (z, m = 0) => {
    if (z <= cLo - m || z >= cHi + m) return false;
    for (let i = 0; i < curveSpans.length; i++) if (z > curveSpans[i][0] - m && z < curveSpans[i][1] + m) return true;
    return false;
  };
  return { doc, name: doc.name, a, b, curve: C, height: H, hasCurve: C.length > 0 && cmax > 0, hasHeight: H.length > 0, cmax, shiftOut: shiftOut(cmax), curveSpans, heightSpans, shift, shiftD, lift, liftRaw, fade, inCurve };
}
