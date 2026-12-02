// three.js: scene, camera, OrbitControls, drawing the trail and the features. DOM allowed.
// Imports: 'three' and 'three/addons/controls/OrbitControls.js' (already installed, no new dependency).
// Ground comes from the REAL world: sample groundHeight() on a coarse 2 to 4 m grid in a ~60 m wide strip
// around the centre line and rebuild when the z window moves. Never invent ground.
// TODO(step 2): class Viewport { constructor(container), setRange(z0, z1), setFeatures(real, mine),
//   select(id), onPick(fn), onDrag(fn), dispose() } with a top-down toggle (key T) and frame selection (F).
// TODO(step 4): picking by raycast; dragging a marker moves its `s` along the centre line (snap 0.5 m).
export class Viewport {
  constructor(container) {
    throw new Error('Viewport not implemented yet (step 2)');
  }
}
