// DOM: feature list (left), inspector (right, built from schema.js KINDS), toolbar and status bar.
// No UI framework. Wrap every localStorage access in try/catch. Never alert().
// TODO(step 4): class Panels { constructor(model, viewport), render() }; keys: Delete, Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y,
//   Ctrl+S save, 1..9 pick a kind, T top-down, F frame selection.
// TODO(step 5): validation panel; clicking an item selects the feature.
// TODO(step 6): Save (download .json), Load (file picker, readable errors), autosave 'tf-editor-draft'.
export class Panels {
  constructor(model, viewport) {
    throw new Error('Panels not implemented yet (step 4)');
  }
}
