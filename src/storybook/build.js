// The storybook's buildings (docs/features/style-storybook.md): the cabin as a cottage out of a picture
// book (a stone foot, plastered walls in a timber frame, a steep roof that sags along its ridge and
// flares at the eaves, a round lit window, an arched door, a leaning stone chimney with its smoke),
// and the timber everything else people built is made of (bridges, the lookout, skills features).
//
// world/structures.js still decides where a cabin stands and what a board runs into: the cottage is
// built on the same footprint (c.w by c.d about the pad's centre, the door on +z), so its walls are
// where the collider is. Bridges and the lookout keep their own builders: their decks, rails and
// posts are the lines physics.js rides and runs into, so only the shapes they are made of change
// (paint.js unitBox / unitLog) and the paint.

import * as THREE from 'three';
import { makeRng } from '../util.js';
import { INK, blob, tube, tint, merge, place, crate, mulc, mixc, paintMaterial, unitLog } from './paint.js';

/** The timber every instanced plank, post and log wears (tinted per instance by its builder). */
export function timberMaterial(vertexColors = false) {
  // (a mid brown: the builders' tints were made to multiply the timber photograph, about a third as bright as this)
  return paintMaterial({ color: 0xa87d58, vertexColors, edge: 0.4, dab: 0.16, dabScale: 2.6, key: 'timber' + vertexColors });
}

let cottageMat = null;
const GLOW = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.6) });

/** A grid of points (rows of [x, y, z]) as a slab `thick` deep: top, underside and rim. `color(i, j)` per point. */
function slab(grid, thick, color, under) {
  const R = grid.length, C = grid[0].length;
  const pos = [], col = [], idx = [];
  for (const side of [0, 1]) {
    for (let i = 0; i < R; i++) {
      for (let j = 0; j < C; j++) {
        const p = grid[i][j];
        pos.push(p[0], p[1] - side * thick, p[2]);
        const c = side ? under : color(i, j);
        col.push(c[0], c[1], c[2]);
      }
    }
  }
  const N = R * C;
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < C - 1; j++) {
      const a = i * C + j, b = a + 1, c = a + C, d = c + 1;
      idx.push(a, c, b, b, c, d, N + a, N + b, N + c, N + b, N + d, N + c);
    }
  }
  const rim = (a, b) => idx.push(a, b, N + a, b, N + b, N + a);
  for (let j = 0; j < C - 1; j++) {
    rim(j + 1, j);
    rim((R - 1) * C + j, (R - 1) * C + j + 1);
  }
  for (let i = 0; i < R - 1; i++) {
    rim(i * C, (i + 1) * C);
    rim((i + 1) * C + C - 1, i * C + C - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A flat shape in the x-y plane from an outline, fanned from its first point, facing +z. */
function fan(pts, color) {
  const pos = [], idx = [];
  for (const p of pts) pos.push(p[0], p[1], p[2] || 0);
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tint(g, color);
}

/** The cottage for a cabin record of land.js trailCabins ({ cx, cz, level, yaw, w, d, s0 }). */
export function storybookCabin(c) {
  const rng = makeRng(Math.round(c.s0) + 7);
  const W = c.w, D = c.d;
  const wallH = 2.3;
  const parts = [];
  const plaster = mixc(INK.cream, INK.yellow, 0.12 + rng() * 0.12);
  const roofA = rng() < 0.5 ? INK.roof : mixc(INK.roof, INK.blue, 0.55);
  const roofB = mulc(roofA, 0.72);
  // a stone foot, plastered walls leaning in a touch
  parts.push(place(crate(W + 0.2, 0.6, D + 0.2, (x, y, z) => mulc(mixc(INK.stoneWarm, INK.stone, 0.5 + 0.5 * Math.sin(x * 5 + z * 3)), 0.75), { pinch: 0.02, seed: 2, wob: 0.006, seg: 3 }), 0, 0.3, 0));
  parts.push(place(crate(W, wallH - 0.5, D, (x, y) => mulc(plaster, 0.78 + 0.16 * (y / wallH + 0.5)), { pinch: 0.05, seed: 4, wob: 0.006, seg: 2 }), 0, 0.5 + (wallH - 0.5) / 2, 0));
  // the frame: corner posts, a beam under the eaves, a brace or two
  const beam = mulc(INK.timberDark, 0.9);
  for (const xs of [-1, 1]) for (const zs of [-1, 1]) parts.push(tube([[xs * (W / 2 + 0.03), 0.4, zs * (D / 2 + 0.03)], [xs * (W / 2 - 0.04), wallH + 0.1, zs * (D / 2 - 0.04)]], [0.12, 0.1], 5, { color: beam, open: true }));
  for (const zs of [-1, 1]) {
    parts.push(tube([[-W / 2, wallH, zs * (D / 2 + 0.02)], [W / 2, wallH, zs * (D / 2 + 0.02)]], 0.09, 5, { color: beam, open: true }));
    parts.push(tube([[-W / 2, 1.1, zs * (D / 2 + 0.04)], [W / 2, 1.1, zs * (D / 2 + 0.04)]], 0.05, 4, { color: beam, open: true }));
  }
  parts.push(tube([[W / 2 - 0.15, 1.1, D / 2 + 0.05], [W / 2 - 1.0, wallH, D / 2 + 0.05]], 0.05, 4, { color: beam, open: true }));
  parts.push(tube([[0.3, 1.1, D / 2 + 0.05], [0.3, wallH, D / 2 + 0.05]], 0.05, 4, { color: beam, open: true }));

  // the roof: steep, sagging along the ridge, flaring out at the eaves; bands of tile
  const E = 0.8, RH = D * 0.62, OX = 0.75;
  const yRoof = (t, u) => wallH - 0.28 + RH * (1 - Math.abs(t)) ** 1.45 - 0.26 * (1 - u * u) * (1 - Math.abs(t)) ** 2;
  const rows = [-1, -0.82, -0.62, -0.4, -0.18, 0, 0.18, 0.4, 0.62, 0.82, 1];
  const colsX = [-1, -0.6, -0.2, 0.2, 0.6, 1];
  const grid = rows.map((t) => colsX.map((u) => [u * (W / 2 + OX) + (rng() - 0.5) * 0.04, yRoof(t, u), t * (D / 2 + E)]));
  parts.push(slab(grid, 0.16, (i, j) => (i === 5 ? mulc(roofA, 1.25) : mulc(i % 2 ? roofA : roofB, 0.9 + 0.2 * ((j * 3 + i) % 4) / 3)), mulc(INK.timberDark, 0.7)));
  // gables under it at each end
  for (const xs of [-1, 1]) {
    const pts = [[0, wallH - 0.05]];
    for (const t of [-0.78, -0.55, -0.3, 0, 0.3, 0.55, 0.78]) pts.push([t * (D / 2 + E), yRoof(t, 1) - 0.14]);
    const g = fan(xs > 0 ? pts : pts.map((p) => [-p[0], p[1]]), (x, y) => mulc(plaster, 0.72 + 0.1 * Math.sin(y * 3)));
    parts.push(place(g, xs * (W / 2 - 0.02), 0, 0, 0, xs * Math.PI / 2, 0));
    // a small dark attic window
    parts.push(place(tint(new THREE.CircleGeometry(0.24, 8), mulc(INK.ink, 0.6)), xs * (W / 2 + 0.01), wallH + RH * 0.38, 0, 0, xs * Math.PI / 2, 0));
  }

  // the door: arched, in a painted colour, a pale frame round it, a stone step
  const front = D / 2 + 0.03;
  const doorC = [INK.blue, INK.red, mixc(INK.bushBlue, INK.blue, 0.4)][Math.floor(rng() * 3)];
  const arch = (w, h, r, zc, color) => {
    const pts = [[0, h * 0.5]];
    pts.push([-w / 2, 0], [w / 2, 0], [w / 2, h]);
    for (let k = 1; k < 6; k++) pts.push([Math.cos((k / 6) * Math.PI) * (w / 2), h + Math.sin((k / 6) * Math.PI) * r]);
    pts.push([-w / 2, h], [-w / 2, 0]);
    return place(fan(pts, color), -0.9, 0.5, zc);
  };
  parts.push(arch(1.16, 1.4, 0.58, front + 0.02, mulc(INK.timberPale, 0.95)));
  parts.push(arch(0.94, 1.36, 0.47, front + 0.045, (x, y) => mulc(doorC, 0.8 + 0.25 * Math.abs(Math.sin(x * 9)))));
  parts.push(place(blob(0.05, 0.05, 0.04, 0, 3), -0.6, 1.25, front + 0.07));
  parts.push(place(tint(blob(0.75, 0.16, 0.5, 1, 21, { lump: 0.15, flatBottom: -0.3 }), mulc(INK.stoneWarm, 0.9)), -0.9, 0.42, front + 0.5));
  parts.push(place(tint(blob(0.6, 0.14, 0.42, 1, 22, { lump: 0.15, flatBottom: -0.3 }), mulc(INK.stone, 0.85)), -0.9, 0.16, front + 1.05));
  // the round window's frame and bars (the light behind it is its own mesh), and a box of flowers under it
  parts.push(place(tint(new THREE.RingGeometry(0.4, 0.54, 12), mulc(INK.timberPale, 0.95)), 1.55, 1.42, front + 0.03));
  parts.push(place(crate(0.86, 0.05, 0.05, beam, { wob: 0 }), 1.55, 1.42, front + 0.05));
  parts.push(place(crate(0.05, 0.86, 0.05, beam, { wob: 0 }), 1.55, 1.42, front + 0.05));
  parts.push(place(crate(1.2, 0.2, 0.26, mulc(INK.timber, 0.85), { seed: 8 }), 1.55, 0.8, front + 0.14));
  for (let i = 0; i < 5; i++) parts.push(place(tint(blob(0.13, 0.12, 0.12, 0, 30 + i), [INK.red, INK.yellow, INK.pink, INK.white, INK.violet][i]), 1.55 + (i - 2) * 0.24, 0.98 + 0.04 * (i % 2), front + 0.16));
  for (let i = 0; i < 3; i++) parts.push(place(tint(blob(0.3, 0.1, 0.14, 0, 40 + i), mulc(INK.bush, 0.85)), 1.55 + (i - 1) * 0.36, 0.92, front + 0.14));

  // the chimney: field stones leaning a little, and its smoke
  const cx0 = -W / 2 - 0.35;
  const top = wallH + RH * 0.86;
  let y = 0;
  let k = 0;
  while (y < top) {
    const h = 0.42 + 0.16 * rng();
    const w = 0.5 - 0.1 * (y / top);
    const lean = 0.18 * (y / top) ** 2;
    parts.push(place(tint(blob(w, h * 0.62, w, 1, 50 + k, { lump: 0.2, rough: 0.1, flatBottom: -0.75 }), mulc(mixc(INK.stone, INK.stoneWarm, rng()), 0.7 + 0.3 * rng())), cx0 + lean + (rng() - 0.5) * 0.06, y + h * 0.5, -0.5 + (rng() - 0.5) * 0.06, 0, rng() * 6));
    y += h * 0.8;
    k++;
  }
  for (let i = 0; i < 3; i++) parts.push(place(tint(blob(0.3 + i * 0.14, 0.26 + i * 0.1, 0.3 + i * 0.12, 1, 70 + i, { lump: 0.3 }), mulc(INK.white, 0.95 - i * 0.03)), cx0 + 0.25 + i * 0.4, top + 0.5 + i * 0.6, -0.5 + i * 0.12));

  // firewood against the right end wall, and a bush either side of the step
  const fire = unitLog(6, 4);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) parts.push(place(tint(fire.clone(), mulc(INK.timber, 0.75 + 0.4 * rng())), W / 2 + 0.5, 0.14 + row * 0.22, -1.1 + (i + row * 0.5) * 0.26, 0, 0, 0, [0.5, 0.24, 0.24]));
  for (const xs of [-1, 1]) parts.push(place(tint(blob(0.42, 0.36, 0.4, 1, 90 + xs, { lump: 0.3, flatBottom: -0.7 }), (x, y2, z, nx, ny) => mulc(INK.bush, 0.6 + 0.4 * Math.max(0, ny))), -0.9 + xs * 1.25, 0.28, front + 0.4));

  cottageMat = cottageMat || paintMaterial({ flat: true, edge: 0.34, dab: 0.14, dabScale: 2.2, key: 'cottage', side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(merge(parts), cottageMat);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.position.set(c.cx, c.level, c.cz);
  group.rotation.y = c.yaw;
  group.add(mesh);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), GLOW);
  glass.position.set(1.55, 1.42, front + 0.02);
  group.add(glass);
  group.userData.own = [mesh.geometry, glass.geometry]; // (structures.js frees them when the cabin goes)
  return group;
}
