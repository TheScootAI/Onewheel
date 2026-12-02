// Boot: wires model, viewport, panels, and live validator together. DOM and three.js are allowed in this file.
// Step 5: live validation results wired into panels and status bar.
import { Model } from './model.js';
import { emptyDocument } from './schema.js';
import { Viewport } from './viewport.js';
import { Panels } from './panels.js';
import { validate } from './validate.js';
import { realFeatures } from './world.js';

// Padding around the section zone so the trail approach and exit are visible in the viewport.
const VIEW_PAD = 60;

const viewEl = document.getElementById('view');

const model = new Model(emptyDocument({ a: 5200, b: 5800 }, 'My first section', ''));
const viewport = new Viewport(viewEl);
const panels = new Panels(model, viewport);

let lastZoneKey = '';
let cachedReal = [];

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
  viewport.setZone(doc.zone);
  viewport.setFeatures(cachedReal, doc.features);
  panels.setRealFeatures(cachedReal);
  panels.setIssues(validate(doc));
}

model.onChange((doc, action) => {
  syncAll(action === 'setZone' || action === 'load');
});

syncAll(true);
