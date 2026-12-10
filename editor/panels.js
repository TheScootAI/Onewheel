// DOM: feature list (left), inspector (right, built from schema.js KINDS + curve/height/terrain sculptors),
// toolbar (feature palette + Curve/Height/Terrain modes), and status bar.
// No UI framework. Wrap every localStorage access in try/catch. Never alert().

import { KINDS, KIND_KEYS, SHAPER_LIMITS, defaults } from './schema.js';
import { SECTION_COLORS } from './viewport.js';
import { SECTION_UNBUILT, SECTION_BUILDS, describeRange } from './world.js';
import { createShaper } from './shaper.js';
import { placementCheck, placementBand, nearestOk, zoneToInclude, rideGate, bandHint, itemOf, MARGIN_HELP } from './placement.js';
import { WORLD_KINDS } from '../src/world/sections.js';
import { CIRCUIT_LAP, grandHillPreview, grandHillSlots, hillParamCode } from '../src/world/land.js';

/** Whether hill k's number q is a constant every grand hill reads (none gives its row its own: land.js hillParamCode). */
const hillShared = (k, q) => !/^HILL_LIST/.test(hillParamCode(k, q)) && grandHillSlots().every((h) => !/^HILL_LIST/.test(hillParamCode(h.k, q)));

const UNBUILT_SET = new Set(SECTION_UNBUILT);

const NUDGE_STEP = 0.5; // m along z per arrow key press
const NUDGE_BIG = 5.0; // m along z with Shift + arrow key

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hexColor(num) {
  return '#' + (num ?? 0xffffff).toString(16).padStart(6, '0');
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class Panels {
  constructor(model, viewport, options = {}) {
    this.model = model;
    this.viewport = viewport;
    this.options = options; // { onSave, onLoadFile, onNew, onLoadSample, onPreviewShape }

    this.toolbarEl = document.getElementById('toolbar');
    this.listEl = document.getElementById('list');
    this.inspectorEl = document.getElementById('inspector');
    this.statusEl = document.getElementById('status');

    this.mode = 'select'; // 'select' | 'feature' | 'curve' | 'height' | 'terrain'
    this.activeKind = KIND_KEYS[0];
    this.selected = null; // { kind: 'feature'|'curve'|'height'|'terrain', id }
    this.selectedId = null;
    this.startZ = null; // optional custom test-ride spawn z (null = game default 80 m before zone.a)
    this.cursorInfo = null;
    this.issues = [];
    this.verdict = null;
    this.blockers = [];
    this.banner = null;
    this.realFeatures = [];
    this.worldReport = null; // land.js setSection's report.world for the document's world edits (main.js)
    this._worldPending = null; // a world edit's live preview, waiting for the next frame
    this._hillPending = null; // a grand hill's live preview, waiting for the next frame
    this.gate = null; // placement.js rideGate: may Test ride run (and if not, why)
    this.hints = new Map(); // id -> "move it to a..b" for what the game would leave out
    this.hoverCheck = null; // placementCheck at the cursor for the active tool
    this._helpShown = false; // the 15 m margin's help line, the first time a placement is refused
    this._bandKey = '';
    this._bandTimer = 0;

    this._onKeyDown = this._handleKeyDown.bind(this);
    window.addEventListener('keydown', this._onKeyDown);

    // Viewport click-to-place for features, curve points, trail height points, and terrain hills/hollows.
    this.viewport.onPick((ev) => {
      const m = ev.mode || 'feature';
      // guided placing: ask the game first; a spot where it would be left out is refused, with the reason
      const cand = this._candidate(ev);
      const chk = cand ? placementCheck(this.model.doc, cand) : { ok: true };
      if (!chk.ok) {
        this._refuse(chk, cand);
        return;
      }
      if (m === 'feature') {
        const id = this.model.add(this.activeKind, ev.s, cand ? this._extras(cand) : {});
        this.select({ kind: 'feature', id });
      } else if (m === 'curve') {
        const id = this.model.addCurvePoint(ev.s, ev.dx ?? 0);
        this.select({ kind: 'curve', id });
      } else if (m === 'height') {
        const id = this.model.addHeightPoint(ev.s, ev.dy ?? 2);
        this.select({ kind: 'height', id });
      } else if (m === 'terrain') {
        const id = this.model.addTerrainPoint(ev.s, ev.offset ?? 10, ev.dy ?? 4, ev.radius ?? 10);
        this.select({ kind: 'terrain', id });
      }
    });

    this.viewport.onSelect((sel) => {
      this.select(sel);
    });

    this.viewport.onDrag((kind, id, patch, committed) => {
      if (kind === 'world') {
        // a pump circuit's handle (id 'straight' or 'radius'): every circuit along the trail changes with it
        if (committed) {
          this._commitWorld('pumpCircuit', patch);
        } else {
          this._previewWorld('pumpCircuit', patch);
          const [name, v] = Object.entries(patch)[0];
          const label = WORLD_KINDS.pumpCircuit.params[name]?.label ?? name;
          this._updateStatusBar(`every pump circuit: ${label.toLowerCase()} ${v} m (let go to keep it; Ctrl+Z undoes)`);
        }
        return;
      }
      const doc = this.model.doc;
      const cur = itemOf(doc, id);
      const moved = cur ? { ...cur, ...patch } : null;
      if (committed) {
        // a drag lands where the game lays it: on a red spot it snaps to the nearest green one, or goes back
        if (moved) {
          const chk = placementCheck(doc, moved, id);
          if (!chk.ok) {
            const band = placementBand(doc, moved, id);
            const q = 's' in patch ? nearestOk(band, patch.s) : null;
            if (q !== null && Math.abs(q - patch.s) <= 25) {
              patch = { ...patch, s: Math.round(q * 2) / 2 };
              this._updateStatusBar(`${id} snapped to z=${patch.s} (where the game lays it)`);
            } else {
              this._refuse(chk, moved, bandHint(band, moved.s));
              this.viewport.setDocument(doc, this.realFeatures);
              return;
            }
          }
        }
        if (kind === 'feature') this.model.move(id, patch.s);
        else if (kind === 'curve') this.model.updateCurvePoint(id, patch);
        else if (kind === 'height') this.model.updateHeightPoint(id, patch);
        else if (kind === 'terrain') this.model.updateTerrainPoint(id, patch);
      } else {
        if (moved) {
          const chk = placementCheck(doc, moved, id);
          this.viewport.setGhost(chk.ok);
          if (!chk.ok) {
            this._updateStatusBar(`here: left out (${chk.reason})`);
            if (kind !== 'feature' && this.options.onPreviewShape) this.options.onPreviewShape(kind, id, patch);
            return;
          }
        }
        if (kind !== 'feature' && this.options.onPreviewShape) {
          this.options.onPreviewShape(kind, id, patch);
        }
        const summary = Object.entries(patch)
          .map(([k, v]) => `${k}=${Number(v).toFixed(1)}`)
          .join(' ');
        this._updateStatusBar(`dragging ${id} (${kind}) -> ${summary}`);
      }
    });

    this.viewport.onHover((info) => {
      this.cursorInfo = info;
      // the ghost under the cursor: green where the active tool would be laid, red (and why) where not
      const cand = info && this.mode !== 'select' ? this._candidate({ mode: this.mode, s: info.s, d: info.d, dx: 3 }) : null;
      this.hoverCheck = cand ? placementCheck(this.model.doc, cand) : null;
      this.viewport.setGhost(this.hoverCheck ? this.hoverCheck.ok : null);
      this._updateStatusBar();
    });
  }

  /** What the active tool would put at a pick or hover event { mode, s, d, dx, dy, offset, radius }: a placement.js item, or null. */
  _candidate(ev) {
    const m = ev.mode || 'feature';
    if (m === 'feature') {
      const f = defaults(this.activeKind, ev.s);
      delete f.id;
      if (KINDS[this.activeKind]?.params?.offset && this.activeKind === 'tree' && Number.isFinite(ev.d)) {
        // (a tree goes where the pointer is across the trail: its side and offset)
        f.side = ev.d >= 0 ? 'left' : 'right';
        f.offset = clamp(Math.round(Math.abs(ev.d) * 2) / 2, KINDS.tree.params.offset.min, KINDS.tree.params.offset.max);
      }
      return f;
    }
    if (m === 'curve') return { list: 'curve', s: ev.s, dx: Number.isFinite(ev.dx) && ev.dx !== 0 ? ev.dx : 3, span: SHAPER_LIMITS.curve.span.def };
    if (m === 'height') return { list: 'height', s: ev.s, dy: ev.dy ?? 2, span: SHAPER_LIMITS.height.span.def };
    if (m === 'terrain') return { list: 'terrain', s: ev.s, offset: ev.offset ?? (Number.isFinite(ev.d) ? clamp(Math.round(ev.d * 2) / 2, -28, 28) : 10), dy: ev.dy ?? 4, radius: ev.radius ?? 10 };
    return null;
  }

  /** A candidate feature's values beyond its kind's defaults (a tree's side and offset). */
  _extras(cand) {
    const out = {};
    if (cand.side) out.side = cand.side;
    if (cand.offset !== undefined) out.offset = cand.offset;
    return out;
  }

  /** A placement the game would leave out: say why in the status line and a banner, with the 15 m margin's help the first time. */
  _refuse(chk, cand = null, hint = '') {
    let h = hint;
    // (a tree too near the tread wants to go further out, not along: say that instead of a band along the trail)
    if (!h && cand && cand.kind === 'tree' && /the tread/.test(chk.reason)) h = 'click further from the trail, or make it smaller';
    else if (!h && cand) h = bandHint(placementBand(this.model.doc, cand), cand.s);
    // (a sculpt over a grand hill: the hill has its own numbers to change instead; the owner: "I want to be able to make the adjustments in the editor, test ride it and then give you the new values though")
    const hillNote = /grand hill/.test(chk.reason ?? '') ? ' To make the grand hill itself higher, steeper or longer, click "Grand hill" under Real trail.' : '';
    const msg = `Not placed: ${chk.reason}${h ? `; ${h}` : ''}.${hillNote}`;
    const marginy = chk.rule === 'margin' || chk.rule === 'outside-zone';
    const help = marginy && !this._helpShown ? ` ${MARGIN_HELP}` : '';
    if (marginy) this._helpShown = true;
    this.showBanner(msg + help, false);
    this._updateStatusBar(msg);
  }

  /** The placement band for the active tool (green / red strip in the viewport), recomputed after a short pause when the document or the tool changes. */
  _refreshBand() {
    const doc = this.model.doc;
    const key = this.mode === 'select' ? '' : `${this.mode}|${this.activeKind}|${JSON.stringify(doc)}`;
    if (key === this._bandKey) return;
    this._bandKey = key;
    clearTimeout(this._bandTimer);
    if (!key) {
      this.viewport.setPlacementBand(null);
      return;
    }
    this._bandTimer = setTimeout(() => {
      const cand = this._candidate({ mode: this.mode, s: doc.zone.a, d: this.activeKind === 'tree' ? KINDS.tree.params.offset.def : 2, dx: 3 });
      if (cand) this.viewport.setPlacementBand(placementBand(doc, cand));
    }, 60);
  }

  /** Delete everything the game would leave out (the gate's list). */
  deleteDropped() {
    const ids = (this.gate?.dropped ?? []).map((d) => d.id);
    const doc = this.model.doc;
    for (const id of ids) {
      if (doc.features.some((f) => f.id === id)) this.model.remove(id);
      else if ((doc.curve ?? []).some((p) => p.id === id)) this.model.removeCurvePoint(id);
      else if ((doc.height ?? []).some((p) => p.id === id)) this.model.removeHeightPoint(id);
      else if ((doc.terrain ?? []).some((p) => p.id === id)) this.model.removeTerrainPoint(id);
    }
    this.select(null);
    this.showBanner(`Deleted ${ids.length} item${ids.length === 1 ? '' : 's'} the game would have left out.`, true);
  }

  /** Grow the zone so that `id` fits inside it with the game's margin. */
  extendZoneFor(id) {
    const item = itemOf(this.model.doc, id);
    if (!item) return;
    const z = zoneToInclude(this.model.doc.zone, item);
    if (!z) {
      this.showBanner(`The zone cannot grow to hold ${id} (no zone may start before the trail's first 140 m or be longer than 3000 m): move it instead.`, false);
      return;
    }
    this.model.setZone(z.a, z.b);
    this.showBanner(`Zone is now ${z.a} to ${z.b}.`, true);
  }

  _selectedS() {
    if (!this.selected) return null;
    const { kind, id } = this.selected;
    const doc = this.model.doc;
    if (kind === 'feature') return doc.features.find((f) => f.id === id)?.s ?? null;
    if (kind === 'curve') return (doc.curve ?? []).find((p) => p.id === id)?.s ?? null;
    if (kind === 'height') return (doc.height ?? []).find((p) => p.id === id)?.s ?? null;
    if (kind === 'terrain') return (doc.terrain ?? []).find((p) => p.id === id)?.s ?? null;
    return null;
  }

  setStartZ(z) {
    this.startZ = Number.isFinite(z) ? z : null;
    if (this.viewport.setStartZ) this.viewport.setStartZ(this.startZ);
    this.renderToolbar();
    this._updateStatusBar();
  }

  setMode(mode) {
    this.mode = mode;
    this.viewport.setMode(mode);
    this.renderToolbar();
    this._updateStatusBar();
    this._refreshBand();
  }

  /** The document's world edits as the game laid them (land.js setSection's report.world), or null. */
  setWorldReport(report) {
    this.worldReport = report;
  }

  /** Lay a world edit's params for a look (no undo step), at most once a frame; shows the fit it gets. */
  _previewWorld(kind, patch) {
    const first = !this._worldPending;
    this._worldPending = { kind, patch: { ...(this._worldPending?.kind === kind ? this._worldPending.patch : {}), ...patch } };
    // (the inputs show the value at once; the circuits are laid and drawn on the next frame)
    for (const [k, v] of Object.entries(patch)) {
      const num = document.getElementById(`wp_${k}`);
      const rng = document.getElementById(`wp_${k}_rng`);
      if (num && document.activeElement !== num) num.value = String(v);
      if (rng && document.activeElement !== rng) rng.value = String(v);
    }
    if (!first || !this.options.onPreviewWorld) return;
    const run = () => {
      const job = this._worldPending;
      this._worldPending = null;
      if (!job) return;
      const r = this.options.onPreviewWorld(job.kind, job.patch);
      const el = document.getElementById('worldFit');
      if (el) el.innerHTML = this._worldFitHtml(r);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  }

  /** Keep a world edit (one undo step). A preview that ends where it began changes nothing: the document's own is laid again. */
  _commitWorld(kind, patch) {
    this._worldPending = null;
    if (!this.model.setWorldParams(kind, patch) && this.options.onPreviewWorld) this.options.onPreviewWorld(kind, {});
  }

  /** Show grand hill k with params patched in, for a look (no undo step), at most once a frame. */
  _previewHill(k, patch) {
    const first = !this._hillPending;
    this._hillPending = { k, patch: { ...(this._hillPending?.k === k ? this._hillPending.patch : {}), ...patch } };
    for (const [q, v] of Object.entries(patch)) {
      const num = document.getElementById(`hp_${q}`);
      const rng = document.getElementById(`hp_${q}_rng`);
      if (num && document.activeElement !== num) num.value = String(v);
      if (rng && document.activeElement !== rng) rng.value = String(v);
    }
    if (!first) return;
    const run = () => {
      const job = this._hillPending;
      this._hillPending = null;
      if (!job) return;
      const params = { ...this.model.hillParams(job.k), ...job.patch };
      if (this.options.onPreviewHill) this.options.onPreviewHill(job.k, params);
      const el = document.getElementById('hillSummary');
      if (el) el.innerHTML = this._hillSummaryHtml(grandHillPreview(job.k, params));
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  }

  /** Keep a grand hill's numbers (one undo step). */
  _commitHill(k, patch) {
    this._hillPending = null;
    if (!this.model.setHillParams(k, patch) && this.options.onPreviewHill) this.options.onPreviewHill(k, null);
  }

  /** What grand hill preview p comes to, against the world's own. */
  _hillSummaryHtml(p) {
    if (!p) return '<div class="muted">No grand hill here.</div>';
    const st = p.stats;
    const own = p.ownStats;
    const same = Object.keys(p.own).every((q) => p.params[q] === p.own[q]);
    const d = (v, o, f = 1, u = ' m') => `<b>${v.toFixed(f)}${u}</b>${same || Math.abs(v - o) < 0.05 ? '' : ` <span class="muted">(was ${o.toFixed(f)}${u})</span>`}`;
    const lower = own.fall - st.fall;
    const errors = p.problems.filter((r) => r.severity === 'error').length;
    return `<div class="val-item ${errors ? 'error' : 'ok'}" style="margin:6px 0;line-height:1.5">
      Drop ${d(st.h, own.h)} from the lip to the foot, over ${d(st.len, own.len, 0)} of trail<br>
      Steepest ${d(st.steepest * 100, own.steepest * 100, 0, '%')} · plunge ${d(st.plungeLen, own.plungeLen)} falling ${d(st.plungeFall, own.plungeFall)}<br>
      The lip throws a wheel off from <b>${st.airMph.toFixed(0)} mph</b> · run-out ${d(st.runout, own.runout, 0)}<br>
      ${same ? "The world's own hill (nothing changed)." : `The land past the hill lies <b>${Math.abs(lower).toFixed(1)} m ${lower >= 0 ? 'lower' : 'higher'}</b> than now (the whole trail after it)`}
    </div>`;
  }

  /** The text for "Copy values for Claude": the hill, its numbers before and after (land.js's names), what they come to, the verdict and the entry. */
  hillCopyText(k) {
    const params = this.model.hillParams(k);
    const p = grandHillPreview(k, params);
    if (!p) return '';
    const st = p.stats;
    const own = p.ownStats;
    const lines = [`Grand hill at slot k ${k} (HILL_LIST row k: ${k}, lip z ${Math.round(st.lip)}), from section "${this.model.doc.name}":`];
    for (const q of Object.keys(WORLD_KINDS.grandHill.params)) {
      const code = hillParamCode(k, q).replace('[k]', `[k ${k}]`);
      const shared = hillShared(k, q);
      lines.push(p.params[q] === p.own[q] ? `  ${code}: ${p.own[q]} (unchanged)` : `  ${code}: ${p.own[q]} -> ${p.params[q]}${shared ? ` (shared by both hills today: for hill ${k} only, give its row its own)` : ''}`);
    }
    lines.push(`Comes to: drop ${own.h.toFixed(1)} -> ${st.h.toFixed(1)} m over ${own.len.toFixed(0)} -> ${st.len.toFixed(0)} m of trail; steepest ${Math.round(own.steepest * 100)}% -> ${Math.round(st.steepest * 100)}%; plunge ${own.plungeLen.toFixed(1)} m falling ${own.plungeFall.toFixed(1)} -> ${st.plungeLen.toFixed(1)} m falling ${st.plungeFall.toFixed(1)}; land beyond ${(own.fall - st.fall).toFixed(1)} m lower; ruts ${own.grooves} -> ${st.grooves} grooves (laid again from the new numbers).`);
    const why = this.issues.filter((i) => /^hill-/.test(i.rule ?? ''));
    lines.push(`Editor verdict: ${why.length ? why.map((i) => `${i.severity} [${i.rule}] ${i.message}`).join('; ') : 'no hill problems'}.`);
    const entry = this.model.hillEdit(k);
    if (entry) lines.push(`Section entry: ${JSON.stringify(entry)}`);
    return lines.join('\n');
  }

  /** The fit line of a world edit's report entry (null: the world's own everywhere). */
  _worldFitHtml(r) {
    const own = 'The world\'s own loop at every pump track (nothing edited).';
    if (!r || r.same) return `<div class="muted">${own}</div>`;
    const lap = r.sites.find((q) => q.fits)?.lap;
    const bad = r.sites.filter((q) => !q.fits);
    const cls = r.fit === r.of ? 'ok' : r.fit === 0 ? 'error' : 'warn';
    return `<div class="val-item ${cls}" style="margin:6px 0"><strong>Fits at ${r.fit} of ${r.of} pump tracks</strong>${Number.isFinite(lap) ? ` · lap ${Math.round(lap)} m (the world's own: ${Math.round(CIRCUIT_LAP)} m)` : ''}${
      bad.length ? `<br>${bad.map((q) => `z ${Math.round(q.a)}: keeps the world's own (${escapeHtml(q.why || 'no room')})`).join('<br>')}` : ''
    }</div>`;
  }

  setRealFeatures(real) {
    this.realFeatures = real || [];
    this.render();
  }

  setIssues(issues, verdict = null) {
    this.issues = issues || [];
    this.verdict = verdict;
    this.gate = rideGate(verdict, this.issues);
    // for each thing the game would leave out: where in the zone it WOULD be laid ("move it to a..b")
    this.hints = new Map();
    for (const d of this.gate.dropped) {
      const item = itemOf(this.model.doc, d.id);
      if (item) this.hints.set(d.id, bandHint(placementBand(this.model.doc, item, d.id), item.s));
    }
    this.render();
  }

  setBlockers(blockers = []) {
    this.blockers = blockers || [];
    this.renderList();
    this._updateStatusBar();
  }

  showBanner(text, ok = false, linkHref = null, linkLabel = null) {
    this.banner = text ? { text, ok, linkHref, linkLabel } : null;
    this.renderInspector();
  }

  _existsSelection(sel) {
    if (!sel || !sel.id) return false;
    if (sel.kind === 'world') return !!WORLD_KINDS[sel.id];
    if (sel.kind === 'hill') return this.realFeatures.some((f) => f.kind === 'hill' && f.data.k === sel.id);
    const doc = this.model.inZone();
    if (sel.kind === 'feature') return doc.features.some((f) => f.id === sel.id);
    if (sel.kind === 'curve') return (doc.curve ?? []).some((p) => p.id === sel.id);
    if (sel.kind === 'height') return (doc.height ?? []).some((p) => p.id === sel.id);
    if (sel.kind === 'terrain') return (doc.terrain ?? []).some((p) => p.id === sel.id);
    return false;
  }

  _findSelectionById(id) {
    if (!id) return null;
    const doc = this.model.inZone();
    if (doc.features.some((f) => f.id === id)) return { kind: 'feature', id };
    if ((doc.curve ?? []).some((p) => p.id === id)) return { kind: 'curve', id };
    if ((doc.height ?? []).some((p) => p.id === id)) return { kind: 'height', id };
    if ((doc.terrain ?? []).some((p) => p.id === id)) return { kind: 'terrain', id };
    return null;
  }

  select(sel) {
    const normalized = typeof sel === 'string' ? this._findSelectionById(sel) : sel;
    this.selected = this._existsSelection(normalized) ? { kind: normalized.kind, id: normalized.id } : null;
    this.selectedId = this.selected?.kind === 'feature' ? this.selected.id : null;
    this.viewport.select(this.selected);
    this.renderList();
    this.renderInspector();
    this._updateStatusBar();
  }

  setActiveKind(kind) {
    if (!KINDS[kind]) return;
    if (this.mode === 'feature' && this.activeKind === kind) {
      this.setMode('select');
      return;
    }
    this.activeKind = kind;
    this.mode = 'feature';
    this.viewport.featureReach = kind === 'tree' ? KINDS.tree.params.offset.max + 1 : 6; // (a tree is put where the pointer is, off the trail)
    this.viewport.setMode('feature');
    this.renderToolbar();
    this._updateStatusBar();
    this._refreshBand();
  }

  render() {
    if (this.selected && !this._existsSelection(this.selected)) {
      this.selected = null;
      this.selectedId = null;
      this.viewport.select(null);
    }
    this.renderToolbar();
    this.renderList();
    this.renderInspector();
    this._updateStatusBar();
    this._refreshBand();
  }

  renderToolbar() {
    const kindButtons = KIND_KEYS.map((k, idx) => {
      const shortcut = idx < 9 ? `${idx + 1}:` : '';
      const active = this.mode === 'feature' && k === this.activeKind ? 'active' : '';
      const unbuilt = UNBUILT_SET.has(k);
      const shortLabel = k === 'beam' ? 'Beam' : KINDS[k].label;
      const suffix = unbuilt ? '°' : '';
      const title = unbuilt
        ? `${KINDS[k].label} — not built in the game yet (dropped on Test ride)`
        : `Click trail to place ${KINDS[k].label} (built in game)`;
      return `<button class="kind-pill ${active} ${unbuilt ? 'unbuilt' : ''}" data-kind="${k}" title="${escapeHtml(title)}">${shortcut}${escapeHtml(shortLabel)}${suffix}</button>`;
    }).join('');

    const hasIO = Boolean(this.options.onSave && this.options.onLoadFile);
    const hasRide = Boolean(this.options.onTestRide);
    const startVal = Number.isFinite(this.startZ) ? String(this.startZ) : '';
    const gateOk = !this.gate || this.gate.ok;

    this.toolbarEl.innerHTML = `
      <strong style="white-space:nowrap">Trail Float</strong>
      <span class="sep"></span>
      ${
        hasRide
          ? `<button id="btnTestRide" class="test-ride" ${gateOk ? '' : 'disabled'} title="${escapeHtml(gateOk ? `Save draft and open /?section=draft${startVal ? '&z=' + startVal : ''}` : `Fix first: ${this.gate.message}`)}">Test ride</button>
             ${gateOk ? '' : `<button id="btnRideAnyway" title="${escapeHtml(`Ride it knowing that: ${this.gate.message}`)}" style="font-size:11px;opacity:0.8">Ride anyway</button>`}
             <input id="inpStartZ" type="number" step="5" value="${startVal}" placeholder="start z" title="Optional spawn z for Test ride (blank = 80m before zone start)" style="width:68px;padding:3px 5px;font-size:12px">
             <button id="btnStartHere" title="Set Test ride start 25m before selected item (or camera center)">Set start</button>
             <span class="sep"></span>`
          : ''
      }
      <button id="btnUndo" ${this.model.canUndo ? '' : 'disabled'} title="Undo (Ctrl+Z)">Undo</button>
      <button id="btnRedo" ${this.model.canRedo ? '' : 'disabled'} title="Redo (Ctrl+Y)">Redo</button>
      <span class="sep"></span>
      <button id="btnModeSelect" class="${this.mode === 'select' ? 'active' : ''}" title="Select & drag items without adding new ones (Esc or V)">Select</button>
      <button id="btnModeCurve" class="${this.mode === 'curve' ? 'active-curve' : ''}" title="Bend trail curves (C): click terrain to pull curve, drag cyan handles">Curve (C)</button>
      <button id="btnModeHeight" class="${this.mode === 'height' ? 'active-height' : ''}" title="Shape trail elevation (H): click trail or drag pink dots in elevation profile">Height (H)</button>
      <button id="btnModeTerrain" class="${this.mode === 'terrain' ? 'active-terrain' : ''}" title="Sculpt hills/hollows anywhere on terrain (G): click for hill, Shift+click for hollow">Terrain (G)</button>
      <span class="sep"></span>
      ${kindButtons}
      <span class="sep"></span>
      <button id="btnTopDown" class="${this.viewport.isTopDown ? 'active' : ''}" title="Toggle Top-Down (T)">Top (T)</button>
      <button id="btnFrame" title="Frame selection or zone (F)">Frame (F)</button>
      <button id="btnBlockers" class="${this.viewport.showBlockers ? 'active' : ''}" title="Shade sectionBlockers(zone.a, zone.b) where features/sculpts cannot go">Blockers</button>
      <button id="btnReal" class="${this.viewport.showReal ? 'active' : ''}" title="Show or hide real game features">Real</button>
      ${
        hasIO
          ? `<span class="sep"></span>
             <button id="btnSave" title="Download JSON (Ctrl+S)">Save</button>
             <button id="btnLoad" title="Load JSON file">Load</button>
             <button id="btnSample" title="Load sample-section.json">Sample</button>
             <button id="btnNew" title="Start an empty section">New</button>
             <input id="fileInput" type="file" accept=".json,application/json" style="display:none">`
          : ''
      }
    `;

    this.toolbarEl.querySelectorAll('[data-kind]').forEach((btn) => {
      btn.onclick = () => this.setActiveKind(btn.dataset.kind);
    });
    if (hasRide) {
      document.getElementById('btnTestRide').onclick = () => this.options.onTestRide(this.startZ);
      const anyway = document.getElementById('btnRideAnyway');
      if (anyway) anyway.onclick = () => this.options.onTestRide(this.startZ, true);
      const startInp = document.getElementById('inpStartZ');
      startInp.onchange = () => {
        const raw = startInp.value.trim();
        if (raw === '') {
          this.setStartZ(null);
        } else {
          const v = Number(raw);
          if (Number.isFinite(v)) this.setStartZ(Math.round(v));
        }
      };
      document.getElementById('btnStartHere').onclick = () => {
        const selS = this._selectedS();
        const targetS = Number.isFinite(selS) ? selS : this.viewport.focusTargetS();
        const spawn = Math.max(0, Math.round(targetS - 25));
        this.setStartZ(spawn);
      };
    }
    document.getElementById('btnUndo').onclick = () => this.model.undo();
    document.getElementById('btnRedo').onclick = () => this.model.redo();
    document.getElementById('btnModeSelect').onclick = () => this.setMode('select');
    document.getElementById('btnModeCurve').onclick = () => this.setMode(this.mode === 'curve' ? 'select' : 'curve');
    document.getElementById('btnModeHeight').onclick = () => this.setMode(this.mode === 'height' ? 'select' : 'height');
    document.getElementById('btnModeTerrain').onclick = () => this.setMode(this.mode === 'terrain' ? 'select' : 'terrain');
    document.getElementById('btnTopDown').onclick = () => {
      this.viewport.toggleTopDown();
      this.renderToolbar();
    };
    document.getElementById('btnFrame').onclick = () => this.viewport.frameSelection();
    document.getElementById('btnBlockers').onclick = () => {
      this.viewport.setShowBlockers(!this.viewport.showBlockers);
      this.renderToolbar();
    };
    document.getElementById('btnReal').onclick = () => {
      this.viewport.setShowReal(!this.viewport.showReal);
      this.renderToolbar();
    };

    if (hasIO) {
      document.getElementById('btnSave').onclick = () => this.options.onSave();
      const fileInput = document.getElementById('fileInput');
      document.getElementById('btnLoad').onclick = () => fileInput.click();
      fileInput.onchange = (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (file) this.options.onLoadFile(file);
        fileInput.value = '';
      };
      document.getElementById('btnSample').onclick = () => this.options.onLoadSample && this.options.onLoadSample();
      document.getElementById('btnNew').onclick = () => this.options.onNew && this.options.onNew();
    }
  }

  renderList() {
    const doc = this.model.inZone();
    const feats = [...doc.features].sort((a, b) => a.s - b.s);
    const issueByFeat = new Map();
    for (const iss of this.issues) {
      if (!iss.featureId) continue;
      const cur = issueByFeat.get(iss.featureId);
      if (cur !== 'error') issueByFeat.set(iss.featureId, iss.severity);
    }

    const mineHtml = feats.length
      ? feats
          .map((f) => {
            const sel = this.selected?.kind === 'feature' && this.selected.id === f.id ? 'selected' : '';
            const sev = issueByFeat.get(f.id);
            const badge = sev === 'error' ? ' [E]' : sev === 'warn' ? ' [W]' : '';
            const dotColor = hexColor(SECTION_COLORS[f.kind]);
            const sideTxt = f.side ? ` ${f.side[0].toUpperCase()}` : '';
            return `<div class="feat-item ${sel}" data-sel-kind="feature" data-id="${escapeHtml(f.id)}">
              <div class="feat-main">
                <span class="feat-dot" style="background:${dotColor}"></span>
                <span class="feat-name">${escapeHtml(f.id)} · ${escapeHtml(KINDS[f.kind]?.label ?? f.kind)}${sideTxt}${badge}</span>
              </div>
              <span class="feat-s">${f.s.toFixed(1)}</span>
            </div>`;
          })
          .join('')
      : '<div class="muted">Click the trail to place a feature.</div>';

    // Trail Curve, Trail Height, and Terrain Hills list.
    const shapeItems = [
      ...(doc.curve ?? []).map((p) => ({
        kind: 'curve',
        id: p.id,
        s: p.s,
        color: '#22d3ee',
        label: `${p.id} · Curve ${p.dx >= 0 ? '+' : ''}${p.dx.toFixed(1)}m`,
      })),
      ...(doc.height ?? []).map((p) => ({
        kind: 'height',
        id: p.id,
        s: p.s,
        color: '#f472b6',
        label: `${p.id} · Height ${p.dy >= 0 ? '+' : ''}${p.dy.toFixed(1)}m`,
      })),
      ...(doc.terrain ?? []).map((p) => ({
        kind: 'terrain',
        id: p.id,
        s: p.s,
        color: p.dy >= 0 ? '#34d399' : '#a78bfa',
        label: `${p.id} · ${p.dy >= 0 ? 'Hill' : 'Hollow'} ${p.dy >= 0 ? '+' : ''}${p.dy.toFixed(1)}m (${p.offset >= 0 ? 'L' : 'R'}${Math.abs(p.offset).toFixed(0)})`,
      })),
    ].sort((a, b) => a.s - b.s);

    const shapeHtml = shapeItems.length
      ? shapeItems
          .map((item) => {
            const sel = this.selected?.kind === item.kind && this.selected.id === item.id ? 'selected' : '';
            return `<div class="feat-item ${sel}" data-sel-kind="${item.kind}" data-id="${escapeHtml(item.id)}">
              <div class="feat-main">
                <span class="feat-dot" style="background:${item.color}"></span>
                <span class="feat-name">${escapeHtml(item.label)}</span>
              </div>
              <span class="feat-s">${item.s.toFixed(1)}</span>
            </div>`;
          })
          .join('')
      : '<div class="muted">Use Curve (C), Height (H), or Terrain (G) to sculpt.</div>';

    const errCount = this.issues.filter((i) => i.severity === 'error').length;
    const warnCount = this.issues.filter((i) => i.severity === 'warn').length;

    let verdictHtml = '';
    if (this.verdict) {
      const builtN = this.verdict.report?.built?.length ?? 0;
      const droppedN = this.verdict.report?.dropped?.length ?? 0;
      const cls = !this.verdict.ok ? 'bad' : droppedN > 0 ? 'warn' : 'ok';
      const stateTxt = this.verdict.ok ? 'RIDABLE' : 'NOT RIDABLE';
      verdictHtml = `<div class="verdict-pill ${cls}">Game verdict: ${stateTxt} · ${builtN} laid, ${droppedN} dropped</div>`;
    }
    if (this.gate && !this.gate.ok) {
      verdictHtml += `<div class="val-item error" id="gateLine"><strong>Test ride is off</strong>: ${escapeHtml(this.gate.message)}.
        ${this.gate.dropped.length ? '<div style="margin-top:4px"><button id="btnDeleteDropped" class="danger">Delete the dropped items</button></div>' : ''}</div>`;
    }

    const kept = this.model.outside();
    if (kept.length) {
      const lo = Math.min(...kept.map((k) => k.s));
      const hi = Math.max(...kept.map((k) => k.s));
      verdictHtml += `<div class="muted" style="margin:4px 0">${kept.length} item${kept.length === 1 ? '' : 's'} kept outside this zone (z ${Math.round(lo)} to ${Math.round(hi)}), hidden until the zone covers ${kept.length === 1 ? 'it' : 'them'}. <button id="btnDeleteOutside" class="danger">Forget ${kept.length === 1 ? 'it' : 'them'}</button></div>`;
    }

    const valHtml = this.issues.length
      ? this.issues
          .map((iss) => {
            const sAttr = Number.isFinite(iss.s) ? String(iss.s) : '';
            const srcTag = iss.source === 'game' ? 'GAME ' : '';
            return `<div class="val-item ${iss.severity}" data-fid="${escapeHtml(iss.featureId ?? '')}" data-s="${sAttr}">
              <strong>${srcTag}${iss.severity.toUpperCase()}</strong> [${escapeHtml(iss.rule)}] ${escapeHtml(iss.message)}${iss.featureId && this.hints.has(iss.featureId) && (iss.rule === 'dropped' || iss.rule === 'outside-zone') ? `<br><em>${escapeHtml(this.hints.get(iss.featureId))}</em>` : ''}
            </div>`;
          })
          .join('')
      : '<div class="muted">No validation issues.</div>';

    const blockerLegendHtml = `<div class="blocker-legend">
      <span><span class="blocker-swatch" style="background:#f43f5e"></span>tread</span>
      <span><span class="blocker-swatch" style="background:#f97316"></span>sculpt</span>
      <span><span class="blocker-swatch" style="background:#fbbf24"></span>curve</span>
    </div>`;

    const realMajor = this.realFeatures.filter((f) => f.kind !== 'obstacle');
    const realHtml = realMajor.length
      ? realMajor
          .slice(0, 40)
          .map(
            (f) => `<div class="feat-item" data-real-s="${f.s}"${f.kind === 'circuit' ? ` data-real-circuit="${f.data.k}" title="Select it to edit every pump circuit, and frame it"` : ''}${f.kind === 'hill' ? ` data-real-hill="${f.data.k}" title="Select it to reshape this grand hill (height, steepness, length)"` : ''}>
              <span class="feat-name muted">${escapeHtml(f.label)}${f.kind === 'circuit' ? `${f.data.edited ? ' · edited' : ''}<br><em style="color:#fde047">Click the loop to edit it</em>` : ''}${f.kind === 'hill' ? `${this.model.hillEdit(f.data.k) ? ' · reshaped' : ''}<br><em style="color:#fde047">Click to reshape it</em>` : ''}</span>
              <span class="feat-s">${f.s.toFixed(0)}</span>
            </div>`,
          )
          .join('')
      : '<div class="muted">None in range.</div>';

    this.listEl.innerHTML = `
      <div class="section-box">
        <h3>Section features (${feats.length})</h3>
        ${mineHtml}
      </div>
      <div class="section-box">
        <h3>Trail & terrain sculpt (${shapeItems.length})</h3>
        ${shapeHtml}
      </div>
      <div class="section-box">
        <h3>Validation (${errCount} err · ${warnCount} warn)</h3>
        ${verdictHtml}
        ${valHtml}
      </div>
      <div class="section-box">
        <h3>Blockers in zone (${this.blockers.length})</h3>
        ${blockerLegendHtml}
        <div class="muted" style="margin-top:4px">${this.blockers.length ? this.blockers.slice(0, 8).map((b) => escapeHtml(b.what)).join('<br>') : 'Clear zone — sculpt & features open.'}</div>
      </div>
      <div>
        <h3>Real trail (${realMajor.length})</h3>
        ${realHtml}
      </div>
    `;

    const delDropped = document.getElementById('btnDeleteDropped');
    if (delDropped) delDropped.onclick = () => this.deleteDropped();
    const delOutside = document.getElementById('btnDeleteOutside');
    if (delOutside) {
      delOutside.onclick = () => {
        const n = this.model.removeOutside();
        this.select(null);
        this.showBanner(`Forgot ${n} item${n === 1 ? '' : 's'} kept outside the zone (Ctrl+Z undoes).`, true);
      };
    }
    this.listEl.querySelectorAll('[data-sel-kind]').forEach((el) => {
      const sel = { kind: el.dataset.selKind, id: el.dataset.id };
      el.onclick = () => this.select(sel);
      el.ondblclick = () => {
        this.select(sel);
        this.viewport.frameSelection();
      };
    });
    this.listEl.querySelectorAll('[data-fid]').forEach((el) => {
      el.onclick = () => {
        const fid = el.dataset.fid;
        const sVal = el.dataset.s !== '' ? Number(el.dataset.s) : NaN;
        if (fid) {
          this.select(fid);
          this.viewport.frameSelection();
        } else if (Number.isFinite(sVal)) {
          this.viewport.focusS(sVal, 45);
        }
      };
    });
    this.listEl.querySelectorAll('[data-real-s]').forEach((el) => {
      el.onclick = () => {
        // a pump track's circuit: select it (every circuit is edited at once) and frame the whole loop
        if (el.dataset.realCircuit) {
          this.viewport._worldK = Number(el.dataset.realCircuit);
          this.select({ kind: 'world', id: 'pumpCircuit' });
          this.viewport.focusCircuit(Number(el.dataset.realCircuit));
        } else if (el.dataset.realHill) {
          // a grand hill: select it (its own numbers) and frame its face from the side
          this.select({ kind: 'hill', id: Number(el.dataset.realHill) });
          this.viewport.frameSelection();
        } else this.viewport.focusS(Number(el.dataset.realS), 42);
      };
    });
  }

  _sliderRow(id, label, val, min, max, step, unit = 'm') {
    return `<div class="slider-row">
      <div class="row">
        <label for="${id}">${escapeHtml(label)}${unit ? ` (${unit})` : ''}</label>
        <input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${val}">
      </div>
      <input id="${id}_rng" type="range" min="${min}" max="${max}" step="${step}" value="${val}">
    </div>`;
  }

  renderInspector() {
    const doc = this.model.inZone();
    const shaper = createShaper(doc);
    const trailM = Math.round(shaper.lengthBetween(doc.zone.a, doc.zone.b));

    let bannerHtml = '';
    if (this.banner) {
      const linkHtml = this.banner.linkHref
        ? ` <a href="${escapeHtml(this.banner.linkHref)}" target="_blank" rel="noopener" style="color:#86efac;text-decoration:underline">${escapeHtml(this.banner.linkLabel || this.banner.linkHref)}</a>`
        : '';
      bannerHtml = `<div class="msg-banner ${this.banner.ok ? 'ok' : ''}">${escapeHtml(this.banner.text)}${linkHtml}</div>`;
    }

    const gateOk = !this.gate || this.gate.ok;
    const selId = this.selected?.id ?? null;
    const selItem = selId ? itemOf(doc, selId) : null;
    const outside = selItem && (selItem.s <= doc.zone.a || selItem.s >= doc.zone.b || (this.gate?.dropped ?? []).some((d) => d.id === selId && /zone's end/.test(d.reason)));
    const extendHtml = outside ? '<div class="row"><button id="btnExtendZone" style="width:100%">Extend the zone to include it</button></div>' : '';
    const hintHtml = selId && this.hints.has(selId) ? `<div class="val-item warn" style="margin:6px 0">The game would leave it out: ${escapeHtml(this.hints.get(selId))}.</div>` : '';
    const rideHereHtml = extendHtml + hintHtml + (gateOk
      ? '<div class="row"><button id="btnRideHere" class="test-ride" style="width:100%">Ride from here (-25m)</button></div>'
      : `<div class="row"><button id="btnRideHere" class="test-ride" style="width:100%" disabled title="${escapeHtml(`Fix first: ${this.gate.message}`)}">Ride from here (-25m)</button></div><div class="muted">Test ride is off until nothing is left out (see Validation; or Ride anyway in the toolbar).</div>`);
    let selHtml = '<div class="muted">Select a feature or sculpt handle, or click the viewport to add one. A pump circuit: click the loop to edit it.</div>';
    let title = 'Inspector';

    if (this.selected?.kind === 'feature') {
      const feat = doc.features.find((f) => f.id === this.selected.id);
      if (feat) {
        title = 'Feature inspector';
        const spec = KINDS[feat.kind];
        const rows = [];
        if (UNBUILT_SET.has(feat.kind)) {
          rows.push(`<div class="unbuilt-note">Not built in game yet: <b>${escapeHtml(feat.kind)}</b> is preview-only and will be dropped on Test ride.</div>`);
        }
        const tb = SECTION_BUILDS[feat.kind];
        if (tb && tb.L) {
          rows.push(`<div class="muted" style="margin:4px 0 8px">Built as the game's own ${escapeHtml(tb.as)}: ${tb.L} m long, ${(tb.plank * 2).toFixed(2)} m wide, ${tb.top} m high, on the centre line. Leave ${tb.gap} m between the end of one and the start of the next; it needs fairly straight, level tread.</div>`);
        } else if (feat.kind === 'boulder') {
          rows.push(`<div class="muted" style="margin:4px 0 8px">Solid: hitting it over about 5 mph is a fall. With a small offset it stands in the tread (friends ride round); it must leave a ${SECTION_BUILDS.boulder.line} m line past it.</div>`);
        } else if (feat.kind === 'tree') {
          rows.push(`<div class="muted" style="margin:4px 0 8px">One of the forest's own trees (the species picks the family; which one is picked by the spot). Solid like the forest's trunks (a bush is soft). Its trunk must stand clear of the tread: a bigger tree further out. At most ${SECTION_BUILDS.tree.cap} a section.</div>`);
        } else if (feat.kind === 'ruts') {
          rows.push(`<div class="muted" style="margin:4px 0 8px">Two or three grooves worn into the tread (the pattern is picked by the spot). Riding in one over 15 mph, or across them over 10 mph, is a fall.</div>`);
        }
        rows.push(`<div class="row"><label>ID / Kind</label><span><b>${escapeHtml(feat.id)}</b> · ${escapeHtml(spec?.label ?? feat.kind)}</span></div>`);
        rows.push(`<div class="row"><label for="inpS">Position s (m)</label><input id="inpS" type="number" step="0.5" value="${feat.s}"></div>`);

        if (spec?.sides) {
          const curSide = feat.side ?? 'left';
          rows.push(`<div class="row"><label for="inpSide">Side (+x = left)</label>
            <select id="inpSide">
              <option value="left" ${curSide === 'left' ? 'selected' : ''}>left</option>
              <option value="right" ${curSide === 'right' ? 'selected' : ''}>right</option>
            </select>
          </div>`);
        }

        if (spec) {
          for (const [pname, pspec] of Object.entries(spec.params)) {
            const val = pname in feat ? feat[pname] : pspec.def;
            const unit = pspec.unit ? ` (${pspec.unit})` : '';
            if (pspec.type === 'string' && pspec.options) {
              rows.push(`<div class="row"><label for="p_${pname}">${escapeHtml(pname)}</label>
                <select id="p_${pname}" data-param="${pname}" data-ptype="string">${pspec.options.map((o) => `<option value="${escapeHtml(o)}" ${o === val ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>
              </div>`);
            } else if (pspec.type === 'string') {
              rows.push(`<div class="row"><label for="p_${pname}">${escapeHtml(pname)}</label>
                <input id="p_${pname}" data-param="${pname}" data-ptype="string" type="text" maxlength="${pspec.maxLen ?? 32}" value="${escapeHtml(val)}">
              </div>`);
            } else {
              rows.push(`<div class="row"><label for="p_${pname}">${escapeHtml(pname)}${unit}</label>
                <input id="p_${pname}" data-param="${pname}" data-ptype="number" type="number" min="${pspec.min}" max="${pspec.max}" step="${pspec.step}" value="${val}">
              </div>`);
            }
          }
        }

        selHtml = `
          ${rows.join('')}
          <div class="row" style="margin-top:10px">
            <button id="btnDup">Duplicate</button>
            <button id="btnFocusSel">Frame (F)</button>
            <button id="btnDel" class="danger">Delete</button>
          </div>
          ${this.options.onTestRide ? rideHereHtml : ''}
        `;
      }
    } else if (this.selected?.kind === 'curve') {
      const pt = (doc.curve ?? []).find((p) => p.id === this.selected.id);
      if (pt) {
        title = 'Trail curve point';
        const lim = SHAPER_LIMITS.curve.dx;
        const limSpan = SHAPER_LIMITS.curve.span;
        const span = pt.span > 0 ? pt.span : limSpan.def;
        selHtml = `
          <div class="row"><label>ID</label><span><b>${escapeHtml(pt.id)}</b> · Local curve bend</span></div>
          <div class="row"><label for="shpS">Position s (m)</label><input id="shpS" type="number" step="0.5" value="${pt.s}"></div>
          ${this._sliderRow('shpDx', 'Pull left / right (+left)', pt.dx, lim.min, lim.max, lim.step)}
          ${this._sliderRow('shpSpan', 'Reach along trail (±)', span, limSpan.min, limSpan.max, limSpan.step)}
          <div class="muted" style="margin:6px 0">Drag cyan diamond left/right in 3D or Top-down (Shift+drag moves along trail) · [ / ]: reach.</div>
          <div class="row" style="margin-top:8px">
            <button id="btnFocusSel">Frame (F)</button>
            <button id="btnDel" class="danger">Delete</button>
          </div>
          ${this.options.onTestRide ? rideHereHtml : ''}
        `;
      }
    } else if (this.selected?.kind === 'height') {
      const pt = (doc.height ?? []).find((p) => p.id === this.selected.id);
      if (pt) {
        title = 'Trail height point';
        const lim = SHAPER_LIMITS.height.dy;
        const limSpan = SHAPER_LIMITS.height.span;
        const span = pt.span > 0 ? pt.span : limSpan.def;
        selHtml = `
          <div class="row"><label>ID</label><span><b>${escapeHtml(pt.id)}</b> · Local hill / dip</span></div>
          <div class="row"><label for="shpS">Position s (m)</label><input id="shpS" type="number" step="0.5" value="${pt.s}"></div>
          ${this._sliderRow('shpDy', 'Height (+up / -down)', pt.dy, lim.min, lim.max, lim.step)}
          ${this._sliderRow('shpSpan', 'Reach along trail (±)', span, limSpan.min, limSpan.max, limSpan.step)}
          <div class="muted" style="margin:6px 0">Drag the pink sphere UP/DOWN right in 3D (or in the bottom profile) · [ / ]: reach.</div>
          <div class="row" style="margin-top:8px">
            <button id="btnFocusSel">Frame (F)</button>
            <button id="btnDel" class="danger">Delete</button>
          </div>
          ${this.options.onTestRide ? rideHereHtml : ''}
        `;
      }
    } else if (this.selected?.kind === 'world') {
      const kind = this.selected.id;
      const spec = WORLD_KINDS[kind];
      const vals = this.model.worldParams(kind);
      const r = (this.worldReport ?? []).find((w) => w.kind === kind) ?? null;
      const edited = !!this.model.worldEdit(kind);
      const why = this.issues.filter((i) => /^world-/.test(i.rule ?? ''));
      title = `Every ${spec.label.toLowerCase()}`;
      selHtml = `
        <div class="muted" style="margin:4px 0 8px">Changes every pump track's circuit along the whole trail, not only in this zone: in test rides now, and in the section's file when saved. Where the new loop does not fit, that one keeps the world's own.</div>
        <div id="worldFit">${this._worldFitHtml(r)}</div>
        ${Object.entries(spec.params).map(([name, ps]) => this._sliderRow(`wp_${name}`, ps.label, vals[name], ps.min, ps.max, ps.step, ps.unit ?? '')).join('')}
        <div class="muted" style="margin:6px 0">Drag the white handles on the loop: the end of a turn (longer straights), the side (wider). Second turn smaller by more than 0: an egg.</div>
        ${why.map((i) => `<div class="val-item ${i.severity}"><strong>${i.severity.toUpperCase()}</strong> [${escapeHtml(i.rule)}] ${escapeHtml(i.message)}</div>`).join('')}
        <div class="row" style="margin-top:8px">
          <button id="btnFocusSel">Frame (F)</button>
          <button id="btnWorldReset" class="danger" ${edited ? '' : 'disabled'}>Reset to the world's own</button>
        </div>
      `;
    } else if (this.selected?.kind === 'hill') {
      const k = this.selected.id;
      const spec = WORLD_KINDS.grandHill;
      const vals = this.model.hillParams(k);
      const p = grandHillPreview(k, vals);
      const edited = !!this.model.hillEdit(k);
      const why = this.issues.filter((i) => /^hill-/.test(i.rule ?? ''));
      const shared = (q) => (hillShared(k, q) ? ' · both hills today' : '');
      title = `Grand hill at ${p ? Math.round(p.stats.lip) : '?'} (slot ${k})`;
      selHtml = `
        <div class="muted" style="margin:4px 0 8px">Reshape this hill with land.js's own numbers. A test ride lays it for real when the game loads; here the ground and the profile show a preview. The whole trail past the hill moves down (or up) with it.</div>
        <div id="hillSummary">${this._hillSummaryHtml(p)}</div>
        ${Object.entries(spec.params).map(([q, ps]) => `<div title="${escapeHtml(`${hillParamCode(k, q)}${shared(q)}`)}">${this._sliderRow(`hp_${q}`, `${ps.label}`, vals[q], ps.min, ps.max, ps.step, ps.unit ?? '')}<div class="muted" style="font-size:10px;margin:-2px 0 4px">${escapeHtml(hillParamCode(k, q).replace('[k]', `[k ${k}]`))}${shared(q)}</div></div>`).join('')}
        ${why.map((i) => `<div class="val-item ${i.severity}"><strong>${i.severity.toUpperCase()}</strong> [${escapeHtml(i.rule)}] ${escapeHtml(i.message)}</div>`).join('')}
        <div class="row" style="margin-top:8px">
          <button id="btnFocusSel">Frame (F)</button>
          <button id="btnHillReset" class="danger" ${edited ? '' : 'disabled'}>Reset to the world's own</button>
        </div>
        ${this.options.onTestRide ? `<div class="row"><button id="btnRideHill" class="test-ride" style="width:100%" ${gateOk ? '' : `disabled title="${escapeHtml(`Fix first: ${this.gate.message}`)}"`}>Ride this hill (from 80 m before its crest)</button></div>` : ''}
        <div style="margin-top:10px"><strong>Copy values for Claude</strong></div>
        <textarea id="hillCopy" readonly rows="9" style="width:100%;font:11px monospace;background:#0f1419;color:#d7dee6;border:1px solid #2a3340;border-radius:4px;padding:6px;box-sizing:border-box">${escapeHtml(this.hillCopyText(k))}</textarea>
        <div class="row"><button id="btnHillCopy" style="width:100%">Copy values for Claude</button></div>
      `;
    } else if (this.selected?.kind === 'terrain') {
      const pt = (doc.terrain ?? []).find((p) => p.id === this.selected.id);
      if (pt) {
        title = pt.dy >= 0 ? 'Terrain hill' : 'Terrain hollow';
        const lOff = SHAPER_LIMITS.terrain.offset;
        const lDy = SHAPER_LIMITS.terrain.dy;
        const lRad = SHAPER_LIMITS.terrain.radius;
        selHtml = `
          <div class="row"><label>ID</label><span><b>${escapeHtml(pt.id)}</b> · ${pt.dy >= 0 ? 'Hill (+)' : 'Hollow (-)'}</span></div>
          <div class="row"><label for="shpS">Position s (m)</label><input id="shpS" type="number" step="0.5" value="${pt.s}"></div>
          ${this._sliderRow('shpOffset', 'Side offset (+left)', pt.offset, lOff.min, lOff.max, lOff.step)}
          ${this._sliderRow('shpDy', 'Height (+hill / -dip)', pt.dy, lDy.min, lDy.max, lDy.step)}
          ${this._sliderRow('shpRadius', 'Radius', pt.radius, lRad.min, lRad.max, lRad.step)}
          <div class="muted" style="margin:6px 0">Drag cone anywhere on terrain · Up/Down: height · [ / ]: radius.</div>
          <div class="row" style="margin-top:8px">
            <button id="btnFocusSel">Frame (F)</button>
            <button id="btnDel" class="danger">Delete</button>
          </div>
          ${this.options.onTestRide ? rideHereHtml : ''}
        `;
      }
    }

    this.inspectorEl.innerHTML = `
      ${bannerHtml}
      <div class="section-box">
        <h3>${title}</h3>
        ${selHtml}
      </div>
      <div class="section-box">
        <h3>Section & Zone</h3>
        <div class="row"><label for="docName">Name</label><input id="docName" type="text" value="${escapeHtml(doc.name)}"></div>
        <div class="row"><label for="docAuthor">Author</label><input id="docAuthor" type="text" value="${escapeHtml(doc.author)}"></div>
        <div class="row"><label for="zoneA">Zone a (z)</label><input id="zoneA" type="number" step="50" value="${doc.zone.a}"></div>
        <div class="row"><label for="zoneB">Zone b (z)</label><input id="zoneB" type="number" step="50" value="${doc.zone.b}"></div>
        <div class="row">
          <span class="muted">Trail len: ${trailM} m</span>
          <button id="btnApplyZone">Apply zone</button>
        </div>
      </div>
      <div class="muted" style="line-height:1.5">
        <strong>Keys</strong><br>
        C: curve · H: trail height · G: terrain hills<br>
        1–9: features · Click: place · Drag: move<br>
        Arrows: nudge/sculpt · [ / ]: hill radius<br>
        Delete: remove · Ctrl+Z / Ctrl+Y: undo/redo<br>
        T: top-down · F: frame · Ctrl+S: save
      </div>
    `;

    // Bind section meta & zone controls.
    const commitMeta = () => {
      const name = document.getElementById('docName').value;
      const author = document.getElementById('docAuthor').value;
      this.model.setMeta(name, author);
    };
    document.getElementById('docName').onchange = commitMeta;
    document.getElementById('docAuthor').onchange = commitMeta;
    document.getElementById('btnApplyZone').onclick = () => {
      const a = Number(document.getElementById('zoneA').value);
      const b = Number(document.getElementById('zoneB').value);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) {
        this.showBanner('Zone start (a) must be less than zone end (b).');
        return;
      }
      this.banner = null;
      this.model.setZone(a, b);
      const kept = this.model.outside().length;
      if (kept) this.showBanner(`${kept} item${kept === 1 ? '' : 's'} outside this zone ${kept === 1 ? 'is' : 'are'} hidden and kept: ${kept === 1 ? 'it comes' : 'they come'} back when the zone covers ${kept === 1 ? 'it' : 'them'} again.`, true);
    };

    const extBtn = document.getElementById('btnExtendZone');
    if (extBtn) extBtn.onclick = () => this.extendZoneFor(selId);
    const focusBtn = document.getElementById('btnFocusSel');
    if (focusBtn) focusBtn.onclick = () => this.viewport.frameSelection();
    const rideHereBtn = document.getElementById('btnRideHere');
    if (rideHereBtn && this.options.onTestRide) {
      rideHereBtn.onclick = () => {
        const s = this._selectedS();
        const spawn = Number.isFinite(s) ? Math.max(0, Math.round(s - 25)) : this.startZ;
        this.setStartZ(spawn);
        this.options.onTestRide(spawn);
      };
    }

    const bindSlider = (id, kind, targetId, prop) => {
      const numEl = document.getElementById(id);
      const rngEl = document.getElementById(`${id}_rng`);
      if (!numEl || !rngEl) return;
      const commit = (val) => {
        if (!Number.isFinite(val)) return;
        if (kind === 'curve') this.model.updateCurvePoint(targetId, { [prop]: val });
        else if (kind === 'height') this.model.updateHeightPoint(targetId, { [prop]: val });
        else if (kind === 'terrain') this.model.updateTerrainPoint(targetId, { [prop]: val });
      };
      rngEl.oninput = () => {
        const val = Number(rngEl.value);
        numEl.value = String(val);
        if (this.options.onPreviewShape) this.options.onPreviewShape(kind, targetId, { [prop]: val });
      };
      rngEl.onchange = () => commit(Number(rngEl.value));
      numEl.onchange = () => commit(Number(numEl.value));
    };

    if (this.selected?.kind === 'feature') {
      const feat = doc.features.find((f) => f.id === this.selected.id);
      if (feat) {
        document.getElementById('inpS').onchange = (ev) => {
          const val = Number(ev.target.value);
          if (Number.isFinite(val)) this.model.move(feat.id, Math.round(val * 2) / 2);
        };
        const sideEl = document.getElementById('inpSide');
        if (sideEl) sideEl.onchange = () => this.model.setParam(feat.id, 'side', sideEl.value);
        this.inspectorEl.querySelectorAll('[data-param]').forEach((inp) => {
          inp.onchange = () => {
            const pname = inp.dataset.param;
            if (inp.dataset.ptype === 'string') {
              this.model.setParam(feat.id, pname, inp.value);
            } else {
              const val = Number(inp.value);
              if (Number.isFinite(val)) this.model.setParam(feat.id, pname, val);
            }
          };
        });
        document.getElementById('btnDup').onclick = () => {
          const newId = this.model.duplicate(feat.id);
          this.select({ kind: 'feature', id: newId });
        };
        document.getElementById('btnDel').onclick = () => {
          this.model.remove(feat.id);
          this.select(null);
        };
      }
    } else if (this.selected?.kind === 'curve') {
      const id = this.selected.id;
      document.getElementById('shpS').onchange = (ev) => {
        const val = Number(ev.target.value);
        if (Number.isFinite(val)) this.model.updateCurvePoint(id, { s: Math.round(val * 2) / 2 });
      };
      bindSlider('shpDx', 'curve', id, 'dx');
      bindSlider('shpSpan', 'curve', id, 'span');
      document.getElementById('btnDel').onclick = () => {
        this.model.removeCurvePoint(id);
        this.select(null);
      };
    } else if (this.selected?.kind === 'height') {
      const id = this.selected.id;
      document.getElementById('shpS').onchange = (ev) => {
        const val = Number(ev.target.value);
        if (Number.isFinite(val)) this.model.updateHeightPoint(id, { s: Math.round(val * 2) / 2 });
      };
      bindSlider('shpDy', 'height', id, 'dy');
      bindSlider('shpSpan', 'height', id, 'span');
      document.getElementById('btnDel').onclick = () => {
        this.model.removeHeightPoint(id);
        this.select(null);
      };
    } else if (this.selected?.kind === 'world') {
      const kind = this.selected.id;
      for (const name of Object.keys(WORLD_KINDS[kind].params)) {
        const numEl = document.getElementById(`wp_${name}`);
        const rngEl = document.getElementById(`wp_${name}_rng`);
        if (!numEl || !rngEl) continue;
        const commit = (val) => {
          if (!Number.isFinite(val)) return;
          this._commitWorld(kind, { [name]: val });
        };
        rngEl.oninput = () => {
          numEl.value = rngEl.value;
          this._previewWorld(kind, { [name]: Number(rngEl.value) });
        };
        rngEl.onchange = () => commit(Number(rngEl.value));
        numEl.onchange = () => commit(Number(numEl.value));
      }
      const resetBtn = document.getElementById('btnWorldReset');
      if (resetBtn) resetBtn.onclick = () => this.model.resetWorld(kind);
    } else if (this.selected?.kind === 'hill') {
      const k = this.selected.id;
      for (const q of Object.keys(WORLD_KINDS.grandHill.params)) {
        const numEl = document.getElementById(`hp_${q}`);
        const rngEl = document.getElementById(`hp_${q}_rng`);
        if (!numEl || !rngEl) continue;
        const commit = (val) => {
          if (Number.isFinite(val)) this._commitHill(k, { [q]: val });
        };
        rngEl.oninput = () => {
          numEl.value = rngEl.value;
          this._previewHill(k, { [q]: Number(rngEl.value) });
        };
        rngEl.onchange = () => commit(Number(rngEl.value));
        numEl.onchange = () => commit(Number(numEl.value));
      }
      const resetBtn = document.getElementById('btnHillReset');
      if (resetBtn) resetBtn.onclick = () => this.model.resetHill(k);
      const rideBtn = document.getElementById('btnRideHill');
      if (rideBtn) {
        rideBtn.onclick = () => {
          const h = this.realFeatures.find((f) => f.kind === 'hill' && f.data.k === k);
          const spawn = h ? Math.round(h.data.a - 80) : this.startZ;
          this.setStartZ(spawn);
          this.options.onTestRide(spawn);
        };
      }
      const copyBtn = document.getElementById('btnHillCopy');
      const copyEl = document.getElementById('hillCopy');
      if (copyBtn && copyEl) {
        copyBtn.onclick = async () => {
          const text = this.hillCopyText(k);
          copyEl.value = text;
          let ok = false;
          try {
            await navigator.clipboard.writeText(text);
            ok = true;
          } catch {
            try {
              copyEl.select();
              ok = document.execCommand('copy');
            } catch {
              ok = false;
            }
          }
          this._updateStatusBar(ok ? 'Copied: paste it to Claude' : 'Could not copy: select the text above and copy it');
        };
      }
    } else if (this.selected?.kind === 'terrain') {
      const id = this.selected.id;
      document.getElementById('shpS').onchange = (ev) => {
        const val = Number(ev.target.value);
        if (Number.isFinite(val)) this.model.updateTerrainPoint(id, { s: Math.round(val * 2) / 2 });
      };
      bindSlider('shpOffset', 'terrain', id, 'offset');
      bindSlider('shpDy', 'terrain', id, 'dy');
      bindSlider('shpRadius', 'terrain', id, 'radius');
      document.getElementById('btnDel').onclick = () => {
        this.model.removeTerrainPoint(id);
        this.select(null);
      };
    }
  }

  _updateStatusBar(overrideMsg = null) {
    const doc = this.model.inZone();
    const errCount = this.issues.filter((i) => i.severity === 'error').length;
    const warnCount = this.issues.filter((i) => i.severity === 'warn').length;

    const modeTxt =
      this.mode === 'select'
        ? 'mode: Select'
        : this.mode === 'curve'
          ? 'mode: Curve'
          : this.mode === 'height'
            ? 'mode: Height'
            : this.mode === 'terrain'
              ? 'mode: Terrain Hills'
              : `place: ${KINDS[this.activeKind]?.label ?? this.activeKind}`;

    const parts = [`zone ${doc.zone.a}..${doc.zone.b}`, modeTxt];
    if (overrideMsg) {
      parts.push(overrideMsg);
    } else if (this.cursorInfo) {
      parts.push(`cursor z=${this.cursorInfo.s.toFixed(1)} d=${this.cursorInfo.d.toFixed(1)}m`);
      const hitBlocker = this.blockers.find((b) => this.cursorInfo.s >= b.a && this.cursorInfo.s <= b.b);
      if (hitBlocker) parts.push(`blocked: ${hitBlocker.what}`);
      if (this.hoverCheck) parts.push(this.hoverCheck.ok ? 'here: OK, the game lays it' : `here: left out (${this.hoverCheck.reason})`);
    }
    if (this.selected?.kind === 'world') {
      parts.push(`selected: every pump circuit (the whole trail)`);
    } else if (this.selected?.kind === 'hill') {
      parts.push(`selected: the grand hill at slot ${this.selected.id} (its own numbers; laid when a ride loads)`);
    } else if (this.selected) {
      parts.push(`selected: ${this.selected.id} (${this.selected.kind})`);
    } else if (this.realFeatures.some((f) => f.kind === 'circuit')) {
      parts.push('pump circuit: click the loop to edit it');
    }
    if (this.verdict?.report) {
      parts.push(`game: ${this.verdict.ok ? 'ridable' : 'blocked'} (${this.verdict.report.built.length} laid, ${this.verdict.report.dropped.length} dropped)`);
    }
    parts.push(`validation: ${errCount} errors, ${warnCount} warnings`);
    parts.push(describeRange(doc.zone.a, doc.zone.b));
    this.statusEl.textContent = parts.join('  |  ');
  }

  _handleKeyDown(ev) {
    const tag = ev.target && ev.target.tagName;
    const editingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const mod = ev.ctrlKey || ev.metaKey;

    if (mod && ev.key.toLowerCase() === 's') {
      ev.preventDefault();
      if (this.options.onSave) this.options.onSave();
      return;
    }

    if (editingText) return;

    if (mod && ev.key.toLowerCase() === 'z') {
      ev.preventDefault();
      if (ev.shiftKey) this.model.redo();
      else this.model.undo();
      return;
    }
    if (mod && ev.key.toLowerCase() === 'y') {
      ev.preventDefault();
      this.model.redo();
      return;
    }

    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      if (this.selected) {
        ev.preventDefault();
        const { kind, id } = this.selected;
        if (kind === 'world' || kind === 'hill') return; // (the world's own things are not deleted: Reset puts them back)
        if (kind === 'feature') this.model.remove(id);
        else if (kind === 'curve') this.model.removeCurvePoint(id);
        else if (kind === 'height') this.model.removeHeightPoint(id);
        else if (kind === 'terrain') this.model.removeTerrainPoint(id);
        this.select(null);
      }
      return;
    }

    if (!mod && (ev.key === 'Escape' || ev.key === 'v' || ev.key === 'V')) {
      ev.preventDefault();
      this.setMode('select');
      return;
    }
    if (!mod && (ev.key === 'c' || ev.key === 'C')) {
      ev.preventDefault();
      this.setMode(this.mode === 'curve' ? 'select' : 'curve');
      return;
    }
    if (!mod && (ev.key === 'h' || ev.key === 'H')) {
      ev.preventDefault();
      this.setMode(this.mode === 'height' ? 'select' : 'height');
      return;
    }
    if (!mod && (ev.key === 'g' || ev.key === 'G')) {
      ev.preventDefault();
      this.setMode(this.mode === 'terrain' ? 'select' : 'terrain');
      return;
    }

    if (ev.key === 't' || ev.key === 'T') {
      ev.preventDefault();
      this.viewport.toggleTopDown();
      this.renderToolbar();
      return;
    }

    if (ev.key === 'f' || ev.key === 'F') {
      ev.preventDefault();
      this.viewport.frameSelection();
      return;
    }

    // 1..9 pick a feature kind from KINDS and enter Features mode.
    if (!mod && ev.key >= '1' && ev.key <= '9') {
      const idx = Number(ev.key) - 1;
      if (idx < KIND_KEYS.length) {
        ev.preventDefault();
        this.setActiveKind(KIND_KEYS[idx]);
      }
      return;
    }

    // [ and ] resize reach/span (for curve/height) or radius (for terrain hills).
    if (this.selected && (ev.key === '[' || ev.key === ']')) {
      const { kind, id } = this.selected;
      const dir = ev.key === ']' ? 1 : -1;
      if (kind === 'terrain') {
        ev.preventDefault();
        const pt = (this.model.doc.terrain ?? []).find((p) => p.id === id);
        if (!pt) return;
        const step = ev.shiftKey ? 3 : 1;
        const nextR = clamp(pt.radius + dir * step, SHAPER_LIMITS.terrain.radius.min, SHAPER_LIMITS.terrain.radius.max);
        this.model.updateTerrainPoint(pt.id, { radius: nextR });
        return;
      }
      if (kind === 'curve' || kind === 'height') {
        ev.preventDefault();
        const pt = (this.model.doc[kind] ?? []).find((p) => p.id === id);
        if (!pt) return;
        const lim = SHAPER_LIMITS[kind].span;
        const cur = pt.span > 0 ? pt.span : lim.def;
        const step = ev.shiftKey ? 10 : 4;
        const nextSpan = clamp(cur + dir * step, lim.min, lim.max);
        if (kind === 'curve') this.model.updateCurvePoint(pt.id, { span: nextSpan });
        else this.model.updateHeightPoint(pt.id, { span: nextSpan });
        return;
      }
    }

    // Arrow keys nudge selected feature or sculpt selected curve/height/terrain handle.
    if (this.selected && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
      const { kind, id } = this.selected;
      const doc = this.model.doc;
      if (kind === 'feature') {
        const feat = doc.features.find((f) => f.id === id);
        if (!feat) return;
        const delta = (ev.shiftKey ? NUDGE_BIG : NUDGE_STEP) * (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 1 : -1);
        this.model.move(feat.id, Math.round((feat.s + delta) * 2) / 2);
      } else if (kind === 'curve') {
        const pt = (doc.curve ?? []).find((p) => p.id === id);
        if (!pt) return;
        const step = ev.shiftKey ? 2 : 0.5;
        if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
          // +x is LEFT relative to +z travel.
          const nextDx = clamp(pt.dx + (ev.key === 'ArrowLeft' ? step : -step), SHAPER_LIMITS.curve.dx.min, SHAPER_LIMITS.curve.dx.max);
          this.model.updateCurvePoint(pt.id, { dx: nextDx });
        } else {
          const nextS = clamp(pt.s + (ev.key === 'ArrowUp' ? step : -step), doc.zone.a + 2, doc.zone.b - 2);
          this.model.updateCurvePoint(pt.id, { s: nextS });
        }
      } else if (kind === 'height') {
        const pt = (doc.height ?? []).find((p) => p.id === id);
        if (!pt) return;
        const step = ev.shiftKey ? 2 : 0.5;
        if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
          const nextDy = clamp(pt.dy + (ev.key === 'ArrowUp' ? step : -step), SHAPER_LIMITS.height.dy.min, SHAPER_LIMITS.height.dy.max);
          this.model.updateHeightPoint(pt.id, { dy: nextDy });
        } else {
          const nextS = clamp(pt.s + (ev.key === 'ArrowRight' ? step : -step), doc.zone.a + 2, doc.zone.b - 2);
          this.model.updateHeightPoint(pt.id, { s: nextS });
        }
      } else if (kind === 'terrain') {
        const pt = (doc.terrain ?? []).find((p) => p.id === id);
        if (!pt) return;
        const step = ev.shiftKey ? 2 : 0.5;
        if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
          const nextDy = clamp(pt.dy + (ev.key === 'ArrowUp' ? step : -step), SHAPER_LIMITS.terrain.dy.min, SHAPER_LIMITS.terrain.dy.max);
          this.model.updateTerrainPoint(pt.id, { dy: nextDy });
        } else {
          const nextOff = clamp(pt.offset + (ev.key === 'ArrowLeft' ? step : -step), SHAPER_LIMITS.terrain.offset.min, SHAPER_LIMITS.terrain.offset.max);
          this.model.updateTerrainPoint(pt.id, { offset: nextOff });
        }
      }
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
