// PURE: the section file format (v0) and its parse / serialize.
// See docs/handoff/editor-gemini.md section 4.

export const FORMAT = 'trailfloat-section';
export const FORMAT_VERSION = 0;

/**
 * One row per feature kind; the inspector UI is built from this table (adding a kind = adding a row).
 * params: name -> { type?, min?, max?, def, step?, unit?, maxLen? }.
 * `side` is 'left' | 'right' relative to travel (+z, where +x is left per src/rider/physics.js).
 *
 * Parameter ranges derived from game code where available:
 * - berm.height: src/world/land.js ordinary 0.75..1.21 m, FLOW_BERM = 1.4 m
 * - berm.length: docs/features/flow-section.md walls 27..33 m; min 18 m = 2 * BERM_RAMP_MIN (9 m)
 * - rock.offset/size: src/world/land.js makeObstacle (d in +-0.5 m, half-extents 0.22..0.38 m; wider editor range for placement)
 * - drop.height: src/world/land.js DROP_HEIGHT = 0.8 m (ledges 0.5..0.8 m)
 * - kicker.height: src/world/land.js rawProfile kicker peak 0.44 m
 * - seesaw/beam/log length: src/world/skillplan.js (seesaw L=6 m, skinny L=10 m; log guess 3..8 m)
 * - boulder.offset/size: src/world/slowplan.js BOULDER_R = [0.35, 0.7] m, land.js LANDMARK_CLEAR = 3 m
 * - ruts.length: src/world/land.js RUT_LEN = [25, 60] m
 * - sign.offset: src/world/land.js SIGN_OFFSET = 1.8 m
 */
export const KINDS = {
  berm: {
    label: 'Berm',
    sides: true,
    params: {
      height: { min: 0.5, max: 1.4, def: 1.0, step: 0.05, unit: 'm' },
      length: { min: 18, max: 50, def: 28, step: 1, unit: 'm' },
    },
  },
  rock: {
    label: 'Rock',
    sides: false,
    params: {
      offset: { min: -2, max: 2, def: 0, step: 0.1, unit: 'm' },
      size: { min: 0.2, max: 0.6, def: 0.4, step: 0.05, unit: 'm' },
    },
  },
  root: {
    label: 'Root',
    sides: false,
    params: {
      offset: { min: -1, max: 1, def: 0, step: 0.1, unit: 'm' },
    },
  },
  drop: {
    label: 'Drop',
    sides: false,
    params: {
      height: { min: 0.3, max: 1.2, def: 0.8, step: 0.05, unit: 'm' },
    },
  },
  kicker: {
    label: 'Kicker',
    sides: false,
    params: {
      height: { min: 0.2, max: 0.6, def: 0.44, step: 0.02, unit: 'm' },
    },
  },
  seesaw: {
    label: 'Seesaw',
    sides: false,
    params: {
      length: { min: 4, max: 8, def: 6, step: 0.5, unit: 'm' },
    },
  },
  beam: {
    label: 'Balance beam',
    sides: false,
    params: {
      length: { min: 4, max: 12, def: 8, step: 0.5, unit: 'm' },
    },
  },
  log: {
    label: 'Log',
    sides: false,
    params: {
      length: { min: 3, max: 8, def: 5, step: 0.5, unit: 'm' },
    },
  },
  boulder: {
    label: 'Boulder',
    sides: true,
    params: {
      offset: { min: 0.5, max: 5, def: 3.2, step: 0.1, unit: 'm' },
      size: { min: 0.35, max: 1.2, def: 0.7, step: 0.05, unit: 'm' },
    },
  },
  ruts: {
    label: 'Ruts',
    sides: false,
    params: {
      length: { min: 10, max: 60, def: 25, step: 1, unit: 'm' },
    },
  },
  sign: {
    label: 'Sign',
    sides: true,
    params: {
      text: { type: 'string', def: 'SLOW', maxLen: 24 },
      offset: { min: 1.2, max: 4, def: 1.8, step: 0.1, unit: 'm' },
    },
  },
};

export const KIND_KEYS = Object.keys(KINDS);

// Slider ranges and defaults for trail curve, trail height, and off-trail terrain hill sculpting.
export const SHAPER_LIMITS = {
  curve: {
    dx: { min: -30, max: 30, def: 0, step: 0.5, unit: 'm' },
    span: { min: 10, max: 120, def: 30, step: 2, unit: 'm' },
  },
  height: {
    dy: { min: -20, max: 25, def: 0, step: 0.25, unit: 'm' },
    span: { min: 8, max: 120, def: 30, step: 2, unit: 'm' },
  },
  terrain: {
    offset: { min: -28, max: 28, def: 10, step: 0.5, unit: 'm' },
    dy: { min: -20, max: 30, def: 4, step: 0.25, unit: 'm' },
    radius: { min: 3, max: 35, def: 10, step: 0.5, unit: 'm' },
  },
};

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

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Normalize one feature into stable key order (without inventing omitted optional keys,
 * so parse(serialize(doc)) deep-equals doc).
 */
function normalizeFeature(f) {
  const spec = KINDS[f.kind];
  const out = {
    id: f.id,
    kind: f.kind,
    s: f.s,
  };
  if ('side' in f) out.side = f.side;
  const knownParams = spec ? Object.keys(spec.params) : [];
  for (const k of knownParams) {
    if (k in f) out[k] = f[k];
  }
  // Preserve any extra keys in sorted order for forward compatibility.
  const extras = Object.keys(f)
    .filter((k) => k !== 'id' && k !== 'kind' && k !== 's' && k !== 'side' && !knownParams.includes(k))
    .sort();
  for (const k of extras) out[k] = f[k];
  return out;
}

function normalizeCurvePoint(p) {
  const out = { id: p.id, s: p.s, dx: p.dx };
  if ('span' in p) out.span = p.span;
  return out;
}

function normalizeHeightPoint(p) {
  const out = { id: p.id, s: p.s, dy: p.dy };
  if ('span' in p) out.span = p.span;
  return out;
}

function normalizeTerrainPoint(p) {
  return { id: p.id, s: p.s, offset: p.offset, dy: p.dy, radius: p.radius };
}

function validatePointArray(arr, key, fields, errors, optionalPositive = []) {
  if (!Array.isArray(arr)) {
    errors.push(`${key} must be an array`);
    return;
  }
  const seen = new Set();
  arr.forEach((p, i) => {
    const prefix = `${key}[${i}]`;
    if (!isPlainObject(p)) {
      errors.push(`${prefix} must be an object`);
      return;
    }
    if (typeof p.id !== 'string' || p.id.trim() === '') {
      errors.push(`${prefix}.id must be a non-empty string`);
    } else if (seen.has(p.id)) {
      errors.push(`${prefix}.id "${p.id}" is duplicated`);
    } else {
      seen.add(p.id);
    }
    for (const f of fields) {
      if (typeof p[f] !== 'number' || !Number.isFinite(p[f])) {
        errors.push(`${prefix}.${f} must be a finite number`);
      }
    }
    if (fields.includes('radius') && typeof p.radius === 'number' && p.radius <= 0) {
      errors.push(`${prefix}.radius must be > 0`);
    }
    for (const f of optionalPositive) {
      if (f in p && (typeof p[f] !== 'number' || !Number.isFinite(p[f]) || p[f] <= 0)) {
        errors.push(`${prefix}.${f} must be a positive finite number`);
      }
    }
  });
}

/**
 * parse(text) -> document, or throw an Error whose message lists every problem (readable).
 * Checks format, version, zone structure, feature ids/kinds/positions, param types, and optional curve/height/terrain arrays.
 * Domain rules (zone bounds, overlap, clearances, berm limits, bend radius, grade) are checked by validate.js.
 */
export function parse(text) {
  if (typeof text !== 'string') {
    throw new Error('Invalid section document:\n- Input must be a JSON string');
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`Invalid JSON: ${e.message}`);
  }

  const errors = [];
  if (!isPlainObject(raw)) {
    throw new Error('Invalid section document:\n- Root value must be a JSON object');
  }

  if (raw.format !== FORMAT) {
    errors.push(`format must be "${FORMAT}" (got ${JSON.stringify(raw.format)})`);
  }
  if (raw.version !== FORMAT_VERSION) {
    errors.push(`version must be ${FORMAT_VERSION} (got ${JSON.stringify(raw.version)})`);
  }
  if (typeof raw.name !== 'string') {
    errors.push('name must be a string');
  }
  if (raw.author !== undefined && typeof raw.author !== 'string') {
    errors.push('author must be a string');
  }

  if (!isPlainObject(raw.zone)) {
    errors.push('zone must be an object { a, b }');
  } else {
    if (typeof raw.zone.a !== 'number' || !Number.isFinite(raw.zone.a)) {
      errors.push('zone.a must be a finite number');
    }
    if (typeof raw.zone.b !== 'number' || !Number.isFinite(raw.zone.b)) {
      errors.push('zone.b must be a finite number');
    }
    if (
      typeof raw.zone.a === 'number' &&
      typeof raw.zone.b === 'number' &&
      Number.isFinite(raw.zone.a) &&
      Number.isFinite(raw.zone.b) &&
      raw.zone.a >= raw.zone.b
    ) {
      errors.push(`zone.a (${raw.zone.a}) must be strictly less than zone.b (${raw.zone.b})`);
    }
  }

  if (!Array.isArray(raw.features)) {
    errors.push('features must be an array');
  } else {
    const seenIds = new Set();
    raw.features.forEach((f, i) => {
      const prefix = `features[${i}]`;
      if (!isPlainObject(f)) {
        errors.push(`${prefix} must be an object`);
        return;
      }
      if (typeof f.id !== 'string' || f.id.trim() === '') {
        errors.push(`${prefix}.id must be a non-empty string`);
      } else if (seenIds.has(f.id)) {
        errors.push(`${prefix}.id "${f.id}" is duplicated`);
      } else {
        seenIds.add(f.id);
      }

      const spec = typeof f.kind === 'string' ? KINDS[f.kind] : null;
      if (!spec) {
        errors.push(`${prefix}.kind "${f.kind}" is not a known kind (${KIND_KEYS.join(', ')})`);
      }

      if (typeof f.s !== 'number' || !Number.isFinite(f.s)) {
        errors.push(`${prefix}.s must be a finite number`);
      }

      if ('side' in f && f.side !== 'left' && f.side !== 'right') {
        errors.push(`${prefix}.side must be "left" or "right" (got ${JSON.stringify(f.side)})`);
      }

      if (spec) {
        for (const [pname, pspec] of Object.entries(spec.params)) {
          if (!(pname in f)) continue;
          const val = f[pname];
          if (pspec.type === 'string') {
            if (typeof val !== 'string') {
              errors.push(`${prefix}.${pname} must be a string`);
            } else if (pspec.maxLen && val.length > pspec.maxLen) {
              errors.push(`${prefix}.${pname} exceeds max length ${pspec.maxLen}`);
            }
          } else if (typeof val !== 'number' || !Number.isFinite(val)) {
            errors.push(`${prefix}.${pname} must be a finite number`);
          }
        }
      }
    });
  }

  if ('curve' in raw && raw.curve !== undefined) {
    validatePointArray(raw.curve, 'curve', ['s', 'dx'], errors, ['span']);
  }
  if ('height' in raw && raw.height !== undefined) {
    validatePointArray(raw.height, 'height', ['s', 'dy'], errors, ['span']);
  }
  if ('terrain' in raw && raw.terrain !== undefined) {
    validatePointArray(raw.terrain, 'terrain', ['s', 'offset', 'dy', 'radius'], errors);
  }

  if (errors.length > 0) {
    throw new Error('Invalid section document:\n- ' + errors.join('\n- '));
  }

  const out = {
    format: raw.format,
    version: raw.version,
    name: raw.name,
    author: raw.author ?? '',
    zone: { a: raw.zone.a, b: raw.zone.b },
    features: raw.features.map(normalizeFeature),
  };
  if (Array.isArray(raw.curve)) out.curve = raw.curve.map(normalizeCurvePoint);
  if (Array.isArray(raw.height)) out.height = raw.height.map(normalizeHeightPoint);
  if (Array.isArray(raw.terrain)) out.terrain = raw.terrain.map(normalizeTerrainPoint);
  return out;
}

/**
 * serialize(doc) -> string: stable key order, 2-space indent, trailing newline.
 * parse(serialize(d)) deep-equals d.
 */
export function serialize(doc) {
  const ordered = {
    format: doc.format,
    version: doc.version,
    name: doc.name,
    author: doc.author ?? '',
    zone: { a: doc.zone.a, b: doc.zone.b },
    features: (doc.features ?? []).map(normalizeFeature),
  };
  if (Array.isArray(doc.curve)) ordered.curve = doc.curve.map(normalizeCurvePoint);
  if (Array.isArray(doc.height)) ordered.height = doc.height.map(normalizeHeightPoint);
  if (Array.isArray(doc.terrain)) ordered.terrain = doc.terrain.map(normalizeTerrainPoint);
  return JSON.stringify(ordered, null, 2) + '\n';
}
