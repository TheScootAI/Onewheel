// Collapse a rigid sub-assembly built from many small meshes into one mesh per material.
// The board and rider are modelled from dozens of primitives; drawn separately they would
// be most of the frame's draw calls (twice over, since each also renders into the shadow map).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Replace every mesh under `group` with one merged mesh per material, baking each
 * mesh's transform relative to `group`. Children listed in `keep` (and their subtrees)
 * are left alone so they can still move independently. With `colors`, a vertex `color` attribute is
 * kept for the materials whose meshes all carry one (the Workshop's hero board: dirt on the tyre).
 */
export function mergeStatic(group, keep = [], { colors = false } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const buckets = new Map(); // material -> geometries
  const merged = [];
  const visit = (o) => {
    if (keep.includes(o)) return;
    if (o.isMesh) {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(colors ? ['color'] : [])].includes(name)) g.deleteAttribute(name);
      if (!buckets.has(o.material)) buckets.set(o.material, []);
      buckets.get(o.material).push(g);
      merged.push(o);
    }
    for (const c of o.children) visit(c);
  };
  for (const c of group.children) visit(c);
  for (const o of merged) {
    o.removeFromParent();
    o.geometry.dispose();
  }
  // drop wrapper groups that are now empty
  for (const c of [...group.children]) if (!keep.includes(c) && !c.isMesh && c.children.length === 0) group.remove(c);
  for (const [material, geos] of buckets) {
    if (colors && !geos.every((g) => g.attributes.color)) for (const g of geos) if (g.attributes.color) g.deleteAttribute('color');
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    for (const g of geos) g.dispose();
  }
  return group;
}
