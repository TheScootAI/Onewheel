// Boot: wires model, viewport and panels together. DOM and three.js are allowed in this file.
// STATUS: scaffold. Implement per docs/handoff/editor-gemini.md section 5 (steps 1 to 6).
//
// TODO(step 1): read the real world (world.js), draw the top-down trail strip, print z range and counts.
// TODO(step 2): create the Viewport (viewport.js) in #view.
// TODO(step 3/4): create the Model (model.js), the Panels (panels.js), keyboard shortcuts.
// TODO(step 6): autosave to localStorage 'tf-editor-draft' (try/catch around every storage call).
import { describeRange } from './world.js';

const status = document.getElementById('status');
try {
  status.textContent = describeRange(0, 600);
} catch (e) {
  status.textContent = 'scaffold: ' + e.message;
}
