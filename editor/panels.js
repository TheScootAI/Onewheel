// DOM: feature list (left), inspector (right, built from schema.js KINDS), toolbar and status bar.
// No UI framework. Wrap every localStorage access in try/catch. Never alert().

import { KINDS, KIND_KEYS } from './schema.js';
import { SECTION_COLORS } from './viewport.js';
import { describeRange, trailLength } from './world.js';

const NUDGE_STEP = 0.5; // m along z per arrow key press (matches viewport drag snap)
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

export class Panels {
  constructor(model, viewport, options = {}) {
    this.model = model;
    this.viewport = viewport;
    this.options = options; // { onSave, onLoadFile, onNew, onLoadSample, getRealFeatures, getIssues }

    this.toolbarEl = document.getElementById('toolbar');
    this.listEl = document.getElementById('list');
    this.inspectorEl = document.getElementById('inspector');
    this.statusEl = document.getElementById('status');

    this.activeKind = KIND_KEYS[0]; // default 'berm'
    this.selectedId = null;
    this.cursorInfo = null;
    this.issues = [];
    this.banner = null; // { text, ok }
    this.realFeatures = [];

    this._onKeyDown = this._handleKeyDown.bind(this);
    window.addEventListener('keydown', this._onKeyDown);

    // Viewport interactions: click on trail adds active kind, select picks feature, drag moves s.
    this.viewport.onPick(({ s }) => {
      const id = this.model.add(this.activeKind, s);
      this.select(id);
    });
    this.viewport.onSelect((id) => {
      this.select(id);
    });
    this.viewport.onDrag((id, newS, committed) => {
      if (committed) {
        this.model.move(id, newS);
      } else {
        this._updateStatusBar(`dragging ${id} -> z=${newS.toFixed(1)}`);
      }
    });
    this.viewport.onHover((info) => {
      this.cursorInfo = info;
      this._updateStatusBar();
    });
  }

  setRealFeatures(real) {
    this.realFeatures = real || [];
    this.render();
  }

  setIssues(issues) {
    this.issues = issues || [];
    this.render();
  }

  showBanner(text, ok = false) {
    this.banner = text ? { text, ok } : null;
    this.renderInspector();
  }

  select(id) {
    const exists = id && this.model.doc.features.some((f) => f.id === id);
    this.selectedId = exists ? id : null;
    this.viewport.select(this.selectedId);
    this.renderList();
    this.renderInspector();
    this._updateStatusBar();
  }

  setActiveKind(kind) {
    if (!KINDS[kind]) return;
    this.activeKind = kind;
    this.renderToolbar();
    this._updateStatusBar();
  }

  render() {
    // Keep selection valid if the selected feature was deleted or undone.
    if (this.selectedId && !this.model.doc.features.some((f) => f.id === this.selectedId)) {
      this.selectedId = null;
      this.viewport.select(null);
    }
    this.renderToolbar();
    this.renderList();
    this.renderInspector();
    this._updateStatusBar();
  }

  renderToolbar() {
    const kindButtons = KIND_KEYS.map((k, idx) => {
      const shortcut = idx < 9 ? `${idx + 1}:` : '';
      const active = k === this.activeKind ? 'active' : '';
      return `<button class="kind-pill ${active}" data-kind="${k}" title="Click trail to place ${KINDS[k].label}">${shortcut}${escapeHtml(KINDS[k].label)}</button>`;
    }).join('');

    const hasIO = Boolean(this.options.onSave && this.options.onLoadFile);

    this.toolbarEl.innerHTML = `
      <strong style="white-space:nowrap">Trail Float</strong>
      <span class="sep"></span>
      <button id="btnUndo" ${this.model.canUndo ? '' : 'disabled'} title="Undo (Ctrl+Z)">Undo</button>
      <button id="btnRedo" ${this.model.canRedo ? '' : 'disabled'} title="Redo (Ctrl+Y)">Redo</button>
      <span class="sep"></span>
      ${kindButtons}
      <span class="sep"></span>
      <button id="btnTopDown" class="${this.viewport.isTopDown ? 'active' : ''}" title="Toggle Top-Down (T)">Top-down (T)</button>
      <button id="btnFrame" title="Frame selection or zone (F)">Frame (F)</button>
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
    document.getElementById('btnUndo').onclick = () => this.model.undo();
    document.getElementById('btnRedo').onclick = () => this.model.redo();
    document.getElementById('btnTopDown').onclick = () => {
      this.viewport.toggleTopDown();
      this.renderToolbar();
    };
    document.getElementById('btnFrame').onclick = () => this.viewport.frameSelection();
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
    const feats = [...this.model.doc.features].sort((a, b) => a.s - b.s);
    const issueByFeat = new Map();
    for (const iss of this.issues) {
      if (!iss.featureId) continue;
      const cur = issueByFeat.get(iss.featureId);
      if (cur !== 'error') issueByFeat.set(iss.featureId, iss.severity);
    }

    const mineHtml = feats.length
      ? feats
          .map((f) => {
            const sel = f.id === this.selectedId ? 'selected' : '';
            const sev = issueByFeat.get(f.id);
            const badge = sev === 'error' ? ' [E]' : sev === 'warn' ? ' [W]' : '';
            const dotColor = hexColor(SECTION_COLORS[f.kind]);
            const sideTxt = f.side ? ` ${f.side[0].toUpperCase()}` : '';
            return `<div class="feat-item ${sel}" data-id="${escapeHtml(f.id)}">
              <div class="feat-main">
                <span class="feat-dot" style="background:${dotColor}"></span>
                <span class="feat-name">${escapeHtml(f.id)} · ${escapeHtml(KINDS[f.kind]?.label ?? f.kind)}${sideTxt}${badge}</span>
              </div>
              <span class="feat-s">${f.s.toFixed(1)}</span>
            </div>`;
          })
          .join('')
      : '<div class="muted">Click the trail to place a feature.</div>';

    // Validation panel (populated when issues or validator is active).
    const errCount = this.issues.filter((i) => i.severity === 'error').length;
    const warnCount = this.issues.filter((i) => i.severity === 'warn').length;
    const valHtml = this.issues.length
      ? this.issues
          .map(
            (iss) => `<div class="val-item ${iss.severity}" data-fid="${escapeHtml(iss.featureId ?? '')}">
              <strong>${iss.severity.toUpperCase()}</strong> [${escapeHtml(iss.rule)}] ${escapeHtml(iss.message)}
            </div>`,
          )
          .join('')
      : '<div class="muted">No validation issues.</div>';

    // Compact real features list so user can jump to nearby real features.
    const realMajor = this.realFeatures.filter((f) => f.kind !== 'obstacle');
    const realHtml = realMajor.length
      ? realMajor
          .slice(0, 40)
          .map(
            (f) => `<div class="feat-item" data-real-s="${f.s}">
              <span class="feat-name muted">${escapeHtml(f.label)}</span>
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
        <h3>Validation (${errCount} err · ${warnCount} warn)</h3>
        ${valHtml}
      </div>
      <div>
        <h3>Real trail (${realMajor.length})</h3>
        ${realHtml}
      </div>
    `;

    this.listEl.querySelectorAll('[data-id]').forEach((el) => {
      el.onclick = () => this.select(el.dataset.id);
      el.ondblclick = () => {
        this.select(el.dataset.id);
        this.viewport.frameSelection();
      };
    });
    this.listEl.querySelectorAll('[data-fid]').forEach((el) => {
      el.onclick = () => {
        const fid = el.dataset.fid;
        if (fid) {
          this.select(fid);
          this.viewport.frameSelection();
        }
      };
    });
    this.listEl.querySelectorAll('[data-real-s]').forEach((el) => {
      el.onclick = () => this.viewport.focusS(Number(el.dataset.realS), 42);
    });
  }

  renderInspector() {
    const doc = this.model.doc;
    const feat = doc.features.find((f) => f.id === this.selectedId);
    const trailM = Math.round(trailLength(doc.zone.a, doc.zone.b));

    let bannerHtml = '';
    if (this.banner) {
      bannerHtml = `<div class="msg-banner ${this.banner.ok ? 'ok' : ''}">${escapeHtml(this.banner.text)}</div>`;
    }

    let featHtml = '<div class="muted">Select a feature to inspect or click the trail to place one.</div>';
    if (feat) {
      const spec = KINDS[feat.kind];
      const rows = [];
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
          if (pspec.type === 'string') {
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

      featHtml = `
        ${rows.join('')}
        <div class="row" style="margin-top:10px">
          <button id="btnDup">Duplicate</button>
          <button id="btnFocusFeat">Frame (F)</button>
          <button id="btnDel" class="danger">Delete</button>
        </div>
      `;
    }

    this.inspectorEl.innerHTML = `
      ${bannerHtml}
      <div class="section-box">
        <h3>Feature inspector</h3>
        ${featHtml}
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
        Click trail: place · Drag: move (0.5m snap)<br>
        1–9: kind · Arrows: nudge (Shift: 5m)<br>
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
    };

    // Bind selected feature controls.
    if (feat) {
      document.getElementById('inpS').onchange = (ev) => {
        const val = Number(ev.target.value);
        if (Number.isFinite(val)) this.model.move(feat.id, Math.round(val * 2) / 2);
      };
      const sideEl = document.getElementById('inpSide');
      if (sideEl) {
        sideEl.onchange = () => this.model.setParam(feat.id, 'side', sideEl.value);
      }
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
        this.select(newId);
      };
      document.getElementById('btnFocusFeat').onclick = () => this.viewport.frameSelection();
      document.getElementById('btnDel').onclick = () => {
        this.model.remove(feat.id);
        this.select(null);
      };
    }
  }

  _updateStatusBar(overrideMsg = null) {
    const doc = this.model.doc;
    const errCount = this.issues.filter((i) => i.severity === 'error').length;
    const warnCount = this.issues.filter((i) => i.severity === 'warn').length;
    const sel = doc.features.find((f) => f.id === this.selectedId);

    const parts = [
      `zone ${doc.zone.a}..${doc.zone.b}`,
      `place: ${KINDS[this.activeKind]?.label ?? this.activeKind}`,
    ];
    if (overrideMsg) {
      parts.push(overrideMsg);
    } else if (this.cursorInfo) {
      parts.push(`cursor z=${this.cursorInfo.s.toFixed(1)} d=${this.cursorInfo.d.toFixed(1)}m`);
    }
    if (sel) {
      parts.push(`selected: ${sel.id} (${sel.kind} @ ${sel.s.toFixed(1)})`);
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
      if (this.selectedId) {
        ev.preventDefault();
        this.model.remove(this.selectedId);
        this.select(null);
      }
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

    // 1..9 pick a feature kind from KINDS.
    if (!mod && ev.key >= '1' && ev.key <= '9') {
      const idx = Number(ev.key) - 1;
      if (idx < KIND_KEYS.length) {
        ev.preventDefault();
        this.setActiveKind(KIND_KEYS[idx]);
      }
      return;
    }

    // Arrow keys nudge selected feature along trail s.
    if (this.selectedId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
      const feat = this.model.doc.features.find((f) => f.id === this.selectedId);
      if (!feat) return;
      const delta = (ev.shiftKey ? NUDGE_BIG : NUDGE_STEP) * (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 1 : -1);
      const nextS = Math.round((feat.s + delta) * 2) / 2;
      this.model.move(feat.id, nextS);
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
