// Boot: wires model, viewport, panels, live validator, trail/terrain shaping preview, import/export, and autosave.
// DOM and three.js are allowed in this file. Every localStorage call is wrapped in try/catch. Never alert().
import { Model } from './model.js';
import { emptyDocument, parse, serialize } from './schema.js';
import { Viewport } from './viewport.js';
import { Panels } from './panels.js';
import { validate } from './validate.js';
import { realFeatures } from './world.js';

const DRAFT_KEY = 'tf-editor-draft';
const VIEW_PAD = 60; // m padding around zone.a..zone.b in the 3D viewport

function loadDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return parse(raw);
  } catch {
    return null;
  }
}

function saveDraft(doc) {
  try {
    window.localStorage.setItem(DRAFT_KEY, serialize(doc));
  } catch {
    // Storage quota or private mode: ignore silently without breaking editing.
  }
}

function downloadJson(doc) {
  const text = serialize(doc);
  const slug = (doc.name || 'section')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `${slug}.json`;
}

const viewEl = document.getElementById('view');
const initialDraft = loadDraft();
const model = new Model(initialDraft ?? emptyDocument({ a: 5200, b: 5800 }, 'Sample section', ''));
const viewport = new Viewport(viewEl);

let lastZoneKey = '';
let cachedReal = [];

const panels = new Panels(model, viewport, {
  onSave() {
    const filename = downloadJson(model.doc);
    saveDraft(model.doc);
    panels.showBanner(`Saved ${filename} (${model.doc.features.length} features).`, true);
  },
  async onLoadFile(file) {
    try {
      const text = await file.text();
      const doc = parse(text);
      model.load(doc);
      panels.select(doc.features[0]?.id ?? null);
      panels.showBanner(`Loaded ${file.name} (${doc.features.length} features).`, true);
    } catch (err) {
      panels.showBanner(err.message || String(err), false);
    }
  },
  async onLoadSample() {
    try {
      const res = await fetch('./sample-section.json');
      if (!res.ok) throw new Error(`HTTP ${res.status} loading sample-section.json`);
      const text = await res.text();
      const doc = parse(text);
      model.load(doc);
      panels.select(doc.features[0]?.id ?? null);
      panels.showBanner('Loaded sample-section.json.', true);
    } catch (err) {
      panels.showBanner(err.message || String(err), false);
    }
  },
  onNew() {
    const { a, b } = model.doc.zone;
    model.load(emptyDocument({ a, b }, 'Untitled section', model.doc.author));
    panels.select(null);
    panels.showBanner('Started a new empty section.', true);
  },
  // Live 3D terrain & elevation profile preview while dragging handles or sliders without polluting undo history.
  onPreviewShape(kind, id, patch) {
    const previewDoc = JSON.parse(JSON.stringify(model.doc));
    const arr = previewDoc[kind];
    if (Array.isArray(arr)) {
      const pt = arr.find((p) => p.id === id);
      if (pt) Object.assign(pt, patch);
    }
    viewport.setDocument(previewDoc, cachedReal, false);
  },
});

function syncAll(refitCamera = false) {
  const doc = model.doc;
  const v0 = Math.max(0, doc.zone.a - VIEW_PAD);
  const v1 = doc.zone.b + VIEW_PAD;
  const zoneKey = `${v0}:${v1}`;
  if (zoneKey !== lastZoneKey) {
    lastZoneKey = zoneKey;
    cachedReal = realFeatures(v0, v1);
    viewport.setRange(v0, v1, refitCamera);
  }
  viewport.setDocument(doc, cachedReal, refitCamera);
  panels.setRealFeatures(cachedReal);
  panels.setIssues(validate(doc));
  saveDraft(doc);
}

model.onChange((doc, action) => {
  syncAll(action === 'setZone' || action === 'load');
});

syncAll(true);

// If no draft existed in localStorage, load the passing sample document automatically on first boot.
if (!initialDraft) {
  fetch('./sample-section.json')
    .then((r) => (r.ok ? r.text() : null))
    .then((text) => {
      if (!text) return;
      const doc = parse(text);
      model.load(doc);
      panels.select(doc.features[0]?.id ?? null);
    })
    .catch(() => {
      // Offline or missing sample: keep the empty document silently.
    });
}
