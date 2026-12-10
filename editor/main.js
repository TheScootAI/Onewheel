// Boot: wires model, viewport, panels, live validator (with game's sectionRidable),
// sectionBlockers shading, Test ride launch, import/export, and autosave.
// DOM and three.js are allowed in this file. Every localStorage call is wrapped in try/catch. Never alert().
import { SECTION_DRAFT_KEY } from '../src/world/sections.js';
import { Model } from './model.js';
import { emptyDocument, parse, serialize } from './schema.js';
import { Viewport } from './viewport.js';
import { Panels } from './panels.js';
import { validateWithVerdict } from './validate.js';
import { realFeatures, sectionBlockers, layWorldEdits } from './world.js';

const VIEW_PAD = 60; // m padding around zone.a..zone.b in the 3D viewport
const DEFAULT_ZONE = { a: 3790, b: 3960 }; // buildable stretch matching editor/sample-section.json

// The editor keeps its whole document (items outside the zone included) under its own key;
// the game's draft key gets only the section inside the zone.
const EDITOR_DOC_KEY = 'tf-editor-doc';

function loadDraft() {
  try {
    const raw = window.localStorage.getItem(EDITOR_DOC_KEY) ?? window.localStorage.getItem(SECTION_DRAFT_KEY);
    if (!raw) return null;
    return parse(raw);
  } catch {
    return null;
  }
}

function saveDraft() {
  try {
    window.localStorage.setItem(SECTION_DRAFT_KEY, serialize(model.inZone()));
    window.localStorage.setItem(EDITOR_DOC_KEY, serialize(model.doc));
    return true;
  } catch {
    return false;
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
const model = new Model(initialDraft ?? emptyDocument(DEFAULT_ZONE, 'Sample section', ''));
const viewport = new Viewport(viewEl);

let lastZoneKey = '';
let lastWorldKey = '';
let worldReport = null; // land.js setSection's report.world for the document's world edits (null: none)
let cachedReal = [];
let cachedBlockers = [];

const panels = new Panels(model, viewport, {
  onTestRide(startZ = null, anyway = false) {
    // (the owner: "If there is an issue like this, I should not be able to do a test run": only Ride anyway rides a section the game would not lay whole)
    if (!anyway && panels.gate && !panels.gate.ok) {
      panels.showBanner(`Test ride is off: ${panels.gate.message}.`, false);
      return;
    }
    if (!saveDraft()) {
      panels.showBanner('Could not write draft to localStorage (storage blocked or full).', false);
      return;
    }
    const url = Number.isFinite(startZ) ? `/?section=draft&z=${Math.round(startZ)}` : '/?section=draft';
    const win = window.open(url, '_blank');
    if (win) {
      panels.showBanner(`Draft saved — opened test ride${Number.isFinite(startZ) ? ` at z=${Math.round(startZ)}` : ''}.`, true, url, `Open ${url}`);
    } else {
      panels.showBanner('Draft saved (popup blocked). Click to ride:', true, url, `Open ${url}`);
    }
  },
  onSave() {
    const section = model.inZone();
    const filename = downloadJson(section);
    saveDraft();
    panels.showBanner(`Saved ${filename} (${section.features.length} features).`, true);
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
      panels.showBanner('Loaded sample-section.json (3790..3960).', true);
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
    const previewDoc = model.inZone();
    const arr = previewDoc[kind];
    if (Array.isArray(arr)) {
      const pt = arr.find((p) => p.id === id);
      if (pt) Object.assign(pt, patch);
    }
    viewport.setDocument(previewDoc, cachedReal, false);
  },
  // Live preview of a world edit (a slider or a handle being dragged): the edited circuits laid and drawn, nothing
  // in the undo history; the commit (or the next sync) lays the document's own again.
  onPreviewWorld(kind, patch) {
    const world = (model.doc.world ?? []).filter((w) => w.kind !== kind);
    const params = { ...model.worldParams(kind), ...patch };
    world.push({ id: 'preview', kind, op: 'edit', scope: 'all', params });
    const rep = layWorldEdits(world);
    lastWorldKey = ''; // (the next sync lays the document's own)
    viewport.refreshWorld();
    return rep?.world?.find((w) => w.kind === kind) ?? null;
  },
  // Live preview of a grand hill's numbers (a slider being dragged): the ground and the profile with them, nothing in the
  // undo history (null: the document's own again).
  onPreviewHill(k, params) {
    const previewDoc = model.inZone();
    if (params) {
      const world = (previewDoc.world ?? []).filter((w) => !(w.kind === 'grandHill' && w.k === k));
      world.push({ id: 'preview', kind: 'grandHill', op: 'edit', scope: 'one', k, params });
      previewDoc.world = world;
    }
    viewport.setDocument(previewDoc, cachedReal, false);
  },
});

function syncAll(refitCamera = false) {
  const doc = model.inZone();
  const v0 = Math.max(0, doc.zone.a - VIEW_PAD);
  const v1 = doc.zone.b + VIEW_PAD;
  const zoneKey = `${doc.zone.a}:${doc.zone.b}`;
  const worldKey = JSON.stringify(doc.world ?? []);
  if (worldKey !== lastWorldKey) {
    // the world edits are laid first: everything below reads the world through land.js
    lastWorldKey = worldKey;
    worldReport = layWorldEdits(doc.world)?.world ?? null;
    lastZoneKey = ''; // (the circuits, the real features and the blockers are read again)
    viewport.refreshWorld();
  }
  if (zoneKey !== lastZoneKey) {
    lastZoneKey = zoneKey;
    cachedReal = realFeatures(v0, v1);
    cachedBlockers = sectionBlockers(doc.zone.a, doc.zone.b);
    viewport.setRange(v0, v1, refitCamera);
  }
  viewport.setDocument(doc, cachedReal, refitCamera);
  viewport.setBlockers(cachedBlockers);
  panels.setWorldReport(worldReport);
  panels.setRealFeatures(cachedReal);
  panels.setBlockers(cachedBlockers);
  const { issues, verdict } = validateWithVerdict(doc);
  panels.setIssues(issues, verdict);
  saveDraft();
}

model.onChange((doc, action) => {
  syncAll(action === 'setZone' || action === 'load');
});

syncAll(true);
window.__editor = { model, viewport, panels }; // (for headless checks: tools and Playwright scripts)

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
