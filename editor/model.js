// PURE: the working document with undo / redo. One command object per edit (execute + undo),
// the same idea as the three.js editor's History (read for the idea, copy no code).
// Every edit goes through a command so undo restores the document EXACTLY (deep-equal).

import { KINDS, defaults, emptyDocument, freshId } from './schema.js';
import { WORLD_KINDS, worldDefaults } from '../src/world/sections.js';
import { grandHillDefaults } from '../src/world/land.js';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

class AddFeatureCommand {
  constructor(feature) {
    this.type = 'add';
    this.feature = clone(feature);
  }

  execute(doc) {
    doc.features.push(clone(this.feature));
  }

  undo(doc) {
    const idx = doc.features.findIndex((f) => f.id === this.feature.id);
    if (idx !== -1) doc.features.splice(idx, 1);
  }
}

class MoveFeatureCommand {
  constructor(id, oldS, newS) {
    this.type = 'move';
    this.id = id;
    this.oldS = oldS;
    this.newS = newS;
  }

  execute(doc) {
    const f = doc.features.find((x) => x.id === this.id);
    if (f) f.s = this.newS;
  }

  undo(doc) {
    const f = doc.features.find((x) => x.id === this.id);
    if (f) f.s = this.oldS;
  }
}

class SetParamCommand {
  constructor(id, name, hadKey, oldValue, newValue) {
    this.type = 'setParam';
    this.id = id;
    this.name = name;
    this.hadKey = hadKey;
    this.oldValue = oldValue;
    this.newValue = newValue;
  }

  execute(doc) {
    const f = doc.features.find((x) => x.id === this.id);
    if (!f) return;
    if (this.newValue === undefined) delete f[this.name];
    else f[this.name] = this.newValue;
  }

  undo(doc) {
    const f = doc.features.find((x) => x.id === this.id);
    if (!f) return;
    if (!this.hadKey) delete f[this.name];
    else f[this.name] = this.oldValue;
  }
}

class RemoveFeatureCommand {
  constructor(index, snapshot) {
    this.type = 'remove';
    this.index = index;
    this.snapshot = clone(snapshot);
  }

  execute(doc) {
    doc.features.splice(this.index, 1);
  }

  undo(doc) {
    doc.features.splice(this.index, 0, clone(this.snapshot));
  }
}

class SetZoneCommand {
  constructor(oldZone, newZone) {
    this.type = 'setZone';
    this.oldZone = { a: oldZone.a, b: oldZone.b };
    this.newZone = { a: newZone.a, b: newZone.b };
  }

  execute(doc) {
    doc.zone.a = this.newZone.a;
    doc.zone.b = this.newZone.b;
  }

  undo(doc) {
    doc.zone.a = this.oldZone.a;
    doc.zone.b = this.oldZone.b;
  }
}

class SetMetaCommand {
  constructor(oldName, oldAuthor, newName, newAuthor) {
    this.type = 'setMeta';
    this.oldName = oldName;
    this.oldAuthor = oldAuthor;
    this.newName = newName;
    this.newAuthor = newAuthor;
  }

  execute(doc) {
    doc.name = this.newName;
    doc.author = this.newAuthor;
  }

  undo(doc) {
    doc.name = this.oldName;
    doc.author = this.oldAuthor;
  }
}

class AddShapePointCommand {
  constructor(key, point, createdArray) {
    this.type = `add:${key}`;
    this.key = key;
    this.point = clone(point);
    this.createdArray = createdArray;
  }

  execute(doc) {
    if (!Array.isArray(doc[this.key])) doc[this.key] = [];
    doc[this.key].push(clone(this.point));
  }

  undo(doc) {
    const arr = doc[this.key];
    if (!Array.isArray(arr)) return;
    const idx = arr.findIndex((p) => p.id === this.point.id);
    if (idx !== -1) arr.splice(idx, 1);
    if (this.createdArray && arr.length === 0) delete doc[this.key];
  }
}

class UpdateShapePointCommand {
  constructor(key, id, before, after) {
    this.type = `update:${key}`;
    this.key = key;
    this.id = id;
    this.before = clone(before);
    this.after = clone(after);
  }

  execute(doc) {
    const arr = doc[this.key];
    const idx = Array.isArray(arr) ? arr.findIndex((p) => p.id === this.id) : -1;
    if (idx !== -1) arr[idx] = clone(this.after);
  }

  undo(doc) {
    const arr = doc[this.key];
    const idx = Array.isArray(arr) ? arr.findIndex((p) => p.id === this.id) : -1;
    if (idx !== -1) arr[idx] = clone(this.before);
  }
}

class RemoveShapePointCommand {
  constructor(key, index, snapshot) {
    this.type = `remove:${key}`;
    this.key = key;
    this.index = index;
    this.snapshot = clone(snapshot);
  }

  execute(doc) {
    if (Array.isArray(doc[this.key])) doc[this.key].splice(this.index, 1);
  }

  undo(doc) {
    if (!Array.isArray(doc[this.key])) doc[this.key] = [];
    doc[this.key].splice(this.index, 0, clone(this.snapshot));
  }
}

/** doc.world as a whole, before and after (absent when empty): edits to the world's own things. */
class SetWorldCommand {
  constructor(before, after, type) {
    this.type = type;
    this.before = before === undefined ? undefined : clone(before);
    this.after = after === undefined ? undefined : clone(after);
  }

  _put(doc, v) {
    if (v === undefined) delete doc.world;
    else doc.world = clone(v);
  }

  execute(doc) {
    this._put(doc, this.after);
  }

  undo(doc) {
    this._put(doc, this.before);
  }
}

export class Model {
  constructor(doc = emptyDocument()) {
    this.doc = clone(doc);
    this._undoStack = [];
    this._redoStack = [];
    this._listeners = [];
  }

  get canUndo() {
    return this._undoStack.length > 0;
  }

  get canRedo() {
    return this._redoStack.length > 0;
  }

  /** Subscribe to document changes; returns an unsubscribe function. */
  onChange(fn) {
    this._listeners.push(fn);
    return () => {
      this._listeners = this._listeners.filter((cb) => cb !== fn);
    };
  }

  _emit(action) {
    for (const fn of this._listeners) fn(this.doc, action);
  }

  _exec(cmd) {
    cmd.execute(this.doc);
    this._undoStack.push(cmd);
    this._redoStack.length = 0;
    this._emit(cmd.type);
  }

  _existingIds() {
    return new Set(this.doc.features.map((f) => f.id));
  }

  /** Add a new feature of `kind` at trail position `s`. Returns its id. */
  add(kind, s, extras = {}) {
    const feat = { ...defaults(kind, s, this._existingIds()), ...extras };
    this._exec(new AddFeatureCommand(feat));
    return feat.id;
  }

  /** Move feature `id` to trail position `s`. */
  move(id, s) {
    if (typeof s !== 'number' || !Number.isFinite(s)) {
      throw new Error(`move: s must be a finite number (got ${s})`);
    }
    const f = this.doc.features.find((x) => x.id === id);
    if (!f) throw new Error(`move: feature "${id}" not found`);
    if (f.s === s) return;
    this._exec(new MoveFeatureCommand(id, f.s, s));
  }

  /** Set a parameter (or `side`) on feature `id`. */
  setParam(id, name, value) {
    const f = this.doc.features.find((x) => x.id === id);
    if (!f) throw new Error(`setParam: feature "${id}" not found`);
    if (name === 'id' || name === 'kind' || name === 's') {
      throw new Error(`setParam: cannot edit "${name}" directly; use move() for s`);
    }
    if (name === 'side' && value !== 'left' && value !== 'right') {
      throw new Error(`setParam: side must be "left" or "right" (got ${JSON.stringify(value)})`);
    }
    const spec = KINDS[f.kind];
    if (spec && name !== 'side' && spec.params[name]) {
      const p = spec.params[name];
      if (p.type === 'string') {
        if (typeof value !== 'string') throw new Error(`setParam: ${name} must be a string`);
      } else if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`setParam: ${name} must be a finite number`);
      }
    }
    const hadKey = Object.prototype.hasOwnProperty.call(f, name);
    if (hadKey && f[name] === value) return;
    this._exec(new SetParamCommand(id, name, hadKey, f[name], value));
  }

  /** Remove feature `id`. */
  remove(id) {
    const idx = this.doc.features.findIndex((x) => x.id === id);
    if (idx === -1) throw new Error(`remove: feature "${id}" not found`);
    this._exec(new RemoveFeatureCommand(idx, this.doc.features[idx]));
  }

  /** Duplicate feature `id` (shifted by `offsetS` m along z, default +5 m). Returns the new id. */
  duplicate(id, offsetS = 5) {
    const src = this.doc.features.find((x) => x.id === id);
    if (!src) throw new Error(`duplicate: feature "${id}" not found`);
    const copy = clone(src);
    copy.id = freshId(this._existingIds());
    copy.s = Math.round((src.s + offsetS) * 2) / 2;
    this._exec(new AddFeatureCommand(copy));
    return copy.id;
  }

  /** Update the section zone bounds [a, b]. */
  setZone(a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) {
      throw new Error(`setZone: a (${a}) must be strictly less than b (${b})`);
    }
    if (this.doc.zone.a === a && this.doc.zone.b === b) return;
    this._exec(new SetZoneCommand(this.doc.zone, { a, b }));
  }

  /** Every feature and sculpt point (curve, height, terrain) as { kind, id, s }. */
  items() {
    const out = this.doc.features.map((f) => ({ kind: 'feature', id: f.id, s: f.s }));
    for (const key of ['curve', 'height', 'terrain']) for (const p of this.doc[key] ?? []) out.push({ kind: key, id: p.id, s: p.s });
    return out;
  }

  /** The items that lie outside zone (a, b): the game never lays them. */
  outside(a = this.doc.zone.a, b = this.doc.zone.b) {
    return this.items().filter((it) => (it.kind === 'feature' ? it.s < a || it.s > b : it.s <= a || it.s >= b));
  }

  /**
   * The section as the game and the editor's views see it: only what lies inside the zone.
   * Items outside stay in the document, kept for when the zone covers them again
   * (the owner: "Why doesn't it just remove these for this section and reload it if I go back to the other section?").
   */
  inZone() {
    const doc = clone(this.doc);
    const { a, b } = doc.zone;
    doc.features = doc.features.filter((f) => f.s >= a && f.s <= b);
    for (const key of ['curve', 'height', 'terrain']) {
      if (!Array.isArray(doc[key])) continue;
      doc[key] = doc[key].filter((p) => p.s > a && p.s < b);
      if (!doc[key].length) delete doc[key];
    }
    return doc;
  }

  /** Delete every item kept outside the zone. Returns how many went. */
  removeOutside() {
    const gone = this.outside();
    for (const it of gone) {
      if (it.kind === 'feature') this.remove(it.id);
      else this._removePoint(it.kind, it.id);
    }
    return gone.length;
  }

  /** Update section name and author. */
  setMeta(name, author) {
    const n = String(name);
    const au = String(author);
    if (this.doc.name === n && this.doc.author === au) return;
    this._exec(new SetMetaCommand(this.doc.name, this.doc.author, n, au));
  }

  _existingPointIds(key) {
    return new Set((this.doc[key] ?? []).map((p) => p.id));
  }

  _addPoint(key, prefix, point) {
    const id = freshId(this._existingPointIds(key), prefix);
    const createdArray = !Array.isArray(this.doc[key]);
    this._exec(new AddShapePointCommand(key, { id, ...point }, createdArray));
    return id;
  }

  _updatePoint(key, id, patch) {
    const arr = this.doc[key];
    const cur = Array.isArray(arr) ? arr.find((p) => p.id === id) : null;
    if (!cur) throw new Error(`update ${key}: point "${id}" not found`);
    const next = { ...cur, ...patch, id: cur.id };
    if (JSON.stringify(cur) === JSON.stringify(next)) return;
    this._exec(new UpdateShapePointCommand(key, id, cur, next));
  }

  _removePoint(key, id) {
    const arr = this.doc[key];
    const idx = Array.isArray(arr) ? arr.findIndex((p) => p.id === id) : -1;
    if (idx === -1) throw new Error(`remove ${key}: point "${id}" not found`);
    this._exec(new RemoveShapePointCommand(key, idx, arr[idx]));
  }

  /** Add a local trail curve control point at `s` with lateral offset `dx` (+ = left / +x) and reach `span` (m). */
  addCurvePoint(s, dx = 0, span = 30) {
    if (!Number.isFinite(s) || !Number.isFinite(dx) || !(span > 0)) {
      throw new Error('addCurvePoint: s, dx must be finite and span > 0');
    }
    return this._addPoint('curve', 'c', { s, dx, span });
  }

  updateCurvePoint(id, patch) {
    const clean = {};
    if ('s' in patch) {
      if (!Number.isFinite(patch.s)) throw new Error('updateCurvePoint: s must be finite');
      clean.s = patch.s;
    }
    if ('dx' in patch) {
      if (!Number.isFinite(patch.dx)) throw new Error('updateCurvePoint: dx must be finite');
      clean.dx = patch.dx;
    }
    if ('span' in patch) {
      if (!Number.isFinite(patch.span) || patch.span <= 0) throw new Error('updateCurvePoint: span must be > 0');
      clean.span = patch.span;
    }
    this._updatePoint('curve', id, clean);
  }

  removeCurvePoint(id) {
    this._removePoint('curve', id);
  }

  /** Add a local trail elevation control point at `s` with height offset `dy` (m) and reach `span` (m). */
  addHeightPoint(s, dy = 0, span = 30) {
    if (!Number.isFinite(s) || !Number.isFinite(dy) || !(span > 0)) {
      throw new Error('addHeightPoint: s, dy must be finite and span > 0');
    }
    return this._addPoint('height', 'h', { s, dy, span });
  }

  updateHeightPoint(id, patch) {
    const clean = {};
    if ('s' in patch) {
      if (!Number.isFinite(patch.s)) throw new Error('updateHeightPoint: s must be finite');
      clean.s = patch.s;
    }
    if ('dy' in patch) {
      if (!Number.isFinite(patch.dy)) throw new Error('updateHeightPoint: dy must be finite');
      clean.dy = patch.dy;
    }
    if ('span' in patch) {
      if (!Number.isFinite(patch.span) || patch.span <= 0) throw new Error('updateHeightPoint: span must be > 0');
      clean.span = patch.span;
    }
    this._updatePoint('height', id, clean);
  }

  removeHeightPoint(id) {
    this._removePoint('height', id);
  }

  /** Add an off-trail or on-trail terrain hill/hollow at (s, offset) with height `dy` and falloff `radius`. */
  addTerrainPoint(s, offset = 10, dy = 4, radius = 10) {
    if (!Number.isFinite(s) || !Number.isFinite(offset) || !Number.isFinite(dy) || !(radius > 0)) {
      throw new Error('addTerrainPoint: s, offset, dy must be finite and radius > 0');
    }
    return this._addPoint('terrain', 't', { s, offset, dy, radius });
  }

  updateTerrainPoint(id, patch) {
    const clean = {};
    for (const k of ['s', 'offset', 'dy', 'radius']) {
      if (!(k in patch)) continue;
      if (!Number.isFinite(patch[k])) throw new Error(`updateTerrainPoint: ${k} must be finite`);
      if (k === 'radius' && patch[k] <= 0) throw new Error('updateTerrainPoint: radius must be > 0');
      clean[k] = patch[k];
    }
    this._updatePoint('terrain', id, clean);
  }

  removeTerrainPoint(id) {
    this._removePoint('terrain', id);
  }

  // --- world edits (doc.world: one entry per kind, scope 'all'; not tied to the zone) ---

  /** The world edit of `kind` (e.g. 'pumpCircuit'), or null when the world's own is kept. */
  worldEdit(kind) {
    return (this.doc.world ?? []).find((w) => w.kind === kind) ?? null;
  }

  /** Every param of `kind` as the game would lay it: the edit's, else the world's own. */
  worldParams(kind) {
    return { ...worldDefaults(kind), ...(this.worldEdit(kind)?.params ?? {}) };
  }

  /**
   * Change params of every one of the world's `kind` (patch { name: value }), clamped to the table's ranges and
   * steps. Params equal to the world's own are left out; an edit left with none is removed (the world's own).
   * Returns whether the document changed.
   */
  setWorldParams(kind, patch) {
    const spec = WORLD_KINDS[kind];
    if (!spec) throw new Error(`setWorldParams: "${kind}" is not a kind of the world's that can be edited`);
    const next = this.worldParams(kind);
    for (const [k, v] of Object.entries(patch)) {
      const ps = spec.params[k];
      if (!ps) throw new Error(`setWorldParams: ${k} is not a parameter of a ${spec.label.toLowerCase()}`);
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`setWorldParams: ${k} must be a finite number`);
      let q = Math.min(ps.max, Math.max(ps.min, v));
      if (ps.integer) q = Math.round(q);
      else if (ps.step) q = Math.round(q / ps.step) * ps.step;
      next[k] = Number(q.toFixed(4));
    }
    const params = {};
    for (const [k, ps] of Object.entries(spec.params)) if (next[k] !== ps.def) params[k] = next[k];
    const list = clone(this.doc.world ?? []);
    const i = list.findIndex((w) => w.kind === kind);
    if (!Object.keys(params).length) {
      if (i !== -1) list.splice(i, 1);
    } else if (i !== -1) {
      list[i].params = params;
    } else {
      const ids = new Set(list.map((w) => w.id));
      list.push({ id: freshId(ids, 'w'), kind, op: 'edit', scope: spec.scopes[0], params });
    }
    const after = list.length ? list : undefined;
    if (JSON.stringify(after) === JSON.stringify(this.doc.world)) return false;
    this._exec(new SetWorldCommand(this.doc.world, after, 'setWorld'));
    return true;
  }

  /** Put every one of the world's `kind` back to the world's own (the edit removed). */
  resetWorld(kind) {
    if (!this.worldEdit(kind)) return;
    const list = (this.doc.world ?? []).filter((w) => w.kind !== kind);
    this._exec(new SetWorldCommand(this.doc.world, list.length ? list : undefined, 'resetWorld'));
  }

  // --- a grand hill reshaped (doc.world: { kind: 'grandHill', scope: 'one', k, params }; one entry per hill, not tied to the zone) ---

  /** The edit of the grand hill at slot k (13 or 61), or null when the world's own is kept. */
  hillEdit(k) {
    return (this.doc.world ?? []).find((w) => w.kind === 'grandHill' && w.k === k) ?? null;
  }

  /** Every number of grand hill k as the game would lay it: the edit's, else the world's own (land.js grandHillDefaults). */
  hillParams(k) {
    return { ...grandHillDefaults(k), ...(this.hillEdit(k)?.params ?? {}) };
  }

  /**
   * Change numbers of grand hill k (patch { name: value }), clamped to WORLD_KINDS.grandHill's ranges and steps. Numbers equal to
   * the world's own are left out; an edit left with none is removed. Returns whether the document changed.
   */
  setHillParams(k, patch) {
    const own = grandHillDefaults(k);
    if (!own) throw new Error(`setHillParams: there is no grand hill at slot ${k}`);
    const spec = WORLD_KINDS.grandHill;
    const next = this.hillParams(k);
    for (const [q, v] of Object.entries(patch)) {
      const ps = spec.params[q];
      if (!ps) throw new Error(`setHillParams: ${q} is not a number of a grand hill`);
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`setHillParams: ${q} must be a finite number`);
      const c = Math.round(Math.min(ps.max, Math.max(ps.min, v)) / ps.step) * ps.step;
      next[q] = Number(c.toFixed(4));
    }
    const params = {};
    for (const q of Object.keys(spec.params)) if (next[q] !== own[q]) params[q] = next[q];
    const list = clone(this.doc.world ?? []);
    const i = list.findIndex((w) => w.kind === 'grandHill' && w.k === k);
    if (!Object.keys(params).length) {
      if (i !== -1) list.splice(i, 1);
    } else if (i !== -1) {
      list[i].params = params;
    } else {
      const ids = new Set(list.map((w) => w.id));
      list.push({ id: freshId(ids, 'w'), kind: 'grandHill', op: 'edit', scope: 'one', k, params });
    }
    const after = list.length ? list : undefined;
    if (JSON.stringify(after) === JSON.stringify(this.doc.world)) return false;
    this._exec(new SetWorldCommand(this.doc.world, after, 'setWorld'));
    return true;
  }

  /** Put grand hill k back to the world's own (its edit removed). */
  resetHill(k) {
    if (!this.hillEdit(k)) return;
    const list = (this.doc.world ?? []).filter((w) => !(w.kind === 'grandHill' && w.k === k));
    this._exec(new SetWorldCommand(this.doc.world, list.length ? list : undefined, 'resetWorld'));
  }

  /** Replace the working document (e.g. after loading a JSON file) and clear history. */
  load(doc) {
    this.doc = clone(doc);
    this._undoStack.length = 0;
    this._redoStack.length = 0;
    this._emit('load');
  }

  /** Undo the last command. Returns true if a command was undone. */
  undo() {
    if (!this._undoStack.length) return false;
    const cmd = this._undoStack.pop();
    cmd.undo(this.doc);
    this._redoStack.push(cmd);
    this._emit('undo');
    return true;
  }

  /** Redo the last undone command. Returns true if a command was redone. */
  redo() {
    if (!this._redoStack.length) return false;
    const cmd = this._redoStack.pop();
    cmd.execute(this.doc);
    this._undoStack.push(cmd);
    this._emit('redo');
    return true;
  }
}
