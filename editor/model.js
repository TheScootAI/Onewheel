// PURE: the working document with undo / redo. One command object per edit (execute + undo),
// the same idea as the three.js editor's History (read for the idea, copy no code).
// TODO(step 3): implement. Required API (tests/editor-model.test.mjs pins it):
//   const m = new Model(doc);        m.doc  (current document)
//   m.add(kind, s) -> id             m.move(id, s)        m.setParam(id, name, value)
//   m.remove(id)                     m.duplicate(id) -> id    m.setZone(a, b)
//   m.undo()  m.redo()  m.canUndo  m.canRedo     m.onChange(fn) subscribe
// Every edit goes through a command so undo restores the document EXACTLY (deep-equal).
export class Model {
  constructor(doc) {
    throw new Error('Model not implemented yet (step 3)');
  }
}
