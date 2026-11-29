// Warning signs before the sharp bends: a park-service style trail sign, a chocolate-brown
// portrait panel with a white rounded border, a white rounded-square frame holding a bold white
// arrow the way the bend goes, and for a hairpin a U-turn arrow with a strip of three chevrons
// under it where a park sign would have its lettering. Brown and white only.
//
// land.js owns where they stand and what they say (trailSigns: one shape, one place; the
// physics runs into the same posts through signCollide). This only draws the ones near the
// camera. The faces are painted once on a canvas, so there is nothing to download, and
// each kind of sign is two triangles with its own cell of that one picture: five
// instanced meshes share two materials, and a mesh with nothing to show is not drawn at all.

import * as THREE from 'three';
import { groundHeight, showcaseSigns, signCollide, trailSigns } from './land.js';

const AHEAD = 170; // m of world z either side of the camera that signs are drawn in
const REBUILD = 8; // m the camera travels between looks at the list
const CAPACITY = 16; // signs of one kind at once (a mountain has six in 300 m)

// The sign, in metres, standing on the origin and facing +z.
const PANEL_W = 1.0; // a portrait panel, bigger than a real trail marker so that it is something at 30 m on a phone
const PANEL_H = 1.4; // (same 0.715 aspect as the atlas cell)
const CENTRE = 2.0; // height of the panel's centre: its top is at 2.7 m
const POST_TOP = 2.55;
const POST = 0.09;
const FACE_Z = POST / 2 + 0.012;

// The picture: four panels side by side (a cell is 256 x 358 design units, painted at SCALE),
// and a patch of weathered wood for the backs. A cell's aspect equals the panel's (0.715).
const SCALE = 2;
const CELL_W = 256 * SCALE;
const CELL_H = 358 * SCALE;
const ATLAS_W = 4 * CELL_W;
const ATLAS_H = 1024;
const KINDS = ['sharp-right', 'sharp-left', 'hairpin-right', 'hairpin-left'];
const BROWN = '#633f20';
const WHITE = '#f4f1e8';
const WOOD = '#4a3019';

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function paintAtlas() {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W;
  cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  g.fillStyle = WOOD; // the backs
  g.fillRect(0, 0, ATLAS_W, ATLAS_H);
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  KINDS.forEach((kind, i) => {
    const [severity, dir] = kind.split('-');
    g.save();
    g.translate(i * CELL_W, 0);
    g.scale(SCALE, SCALE);
    g.fillStyle = BROWN; // the whole cell, so nothing else bleeds in when it is drawn small
    g.fillRect(0, 0, 256, 358);
    // everything below is drawn for a right-hander and mirrored for a left-hander
    if (dir === 'left') {
      g.translate(256, 0);
      g.scale(-1, 1);
    }
    // the bold border, inset from the edge
    g.strokeStyle = WHITE;
    g.lineWidth = 10;
    roundRect(g, 13, 13, 230, 332, 24);
    g.stroke();
    // the frame, and the arrow in it
    g.fillStyle = WHITE;
    g.lineWidth = 8;
    const hairpin = severity === 'hairpin';
    const size = hairpin ? 156 : 184;
    const cy = hairpin ? 46 + size / 2 : 179;
    roundRect(g, 128 - size / 2, cy - size / 2, size, size, 26);
    g.stroke();
    g.save();
    g.translate(128, cy);
    g.strokeStyle = WHITE;
    g.lineWidth = hairpin ? 28 : 32;
    const head = (x, y, ang, sz) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(sz, 0);
      g.lineTo(-sz * 0.55, -sz * 0.95);
      g.lineTo(-sz * 0.55, sz * 0.95);
      g.closePath();
      g.fill();
      g.restore();
    };
    if (!hairpin) {
      // up from the bottom, then round to the right
      g.translate(-8, 2);
      g.beginPath();
      g.moveTo(-26, 62);
      g.lineTo(-26, 12);
      g.arcTo(-26, -30, 14, -30, 40);
      g.lineTo(26, -30);
      g.stroke();
      head(48, -30, 0, 34);
    } else {
      // up, right round, and back down the way it came: a hairpin
      g.translate(0, -2);
      g.beginPath();
      g.moveTo(-36, 50);
      g.lineTo(-36, -12);
      g.arc(0, -12, 36, Math.PI, 0);
      g.lineTo(36, 14);
      g.stroke();
      head(36, 34, Math.PI / 2, 32);
    }
    g.restore();
    if (hairpin) {
      // three chevrons where the lettering would be
      g.strokeStyle = WHITE;
      g.lineWidth = 17;
      g.lineJoin = 'miter';
      g.lineCap = 'butt';
      for (let k = -1; k <= 1; k++) {
        const x = 128 + k * 54;
        g.beginPath();
        g.moveTo(x - 17, 252);
        g.lineTo(x + 17, 288);
        g.lineTo(x - 17, 324);
        g.stroke();
      }
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** The face of one kind of sign: the panel and its back. */
function faceGeometry(kind) {
  const pos = [];
  const nrm = [];
  const uv = [];
  const idx = [];
  const U = (px) => px / ATLAS_W;
  const V = (py) => 1 - py / ATLAS_H; // (the canvas is flipped on upload: its top row is v = 1)
  /** Four corners (anticlockwise seen from +z) with their pixels in the picture; `back` turns the quad to face -z. */
  const quad = (corners, pixels, back) => {
    const base = pos.length / 3;
    corners.forEach(([x, y], i) => {
      pos.push(x, y, back ? FACE_Z - 0.012 : FACE_Z);
      nrm.push(0, 0, back ? -1 : 1);
      uv.push(U(pixels[i][0]), V(pixels[i][1]));
    });
    idx.push(...(back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((k) => base + k));
  };
  const BACK = [[700, 800], [760, 800], [760, 860], [700, 860]];
  // bottom left, bottom right, top right, top left (the viewer's left is -x)
  const w = PANEL_W / 2;
  const h = PANEL_H / 2;
  const d = [[-w, CENTRE - h], [w, CENTRE - h], [w, CENTRE + h], [-w, CENTRE + h]];
  const tx = KINDS.indexOf(kind) * CELL_W;
  quad(d, [[tx, CELL_H], [tx + CELL_W, CELL_H], [tx + CELL_W, 0], [tx, 0]], false);
  quad(d, BACK, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export class Signs {
  constructor(scene) {
    this.kind = 'sign'; // crash cause reported by the physics for a post
    this.group = new THREE.Group();
    this.group.name = 'signs';
    scene.add(this.group);
    const map = paintAtlas();
    // The paint also glows a little by itself: a sign that goes dark under the canopy cannot be read.
    this.faceMaterial = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.45 });
    this.postMaterial = new THREE.MeshLambertMaterial({ color: 0x5e4527 });
    const instanced = (geometry, material, castShadow) => {
      const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
      mesh.count = 0;
      mesh.frustumCulled = false; // (count is managed here: only the few signs about are in the buffer)
      mesh.castShadow = castShadow; // the post only: a shadow draw for each kind of face is not worth its panel on the ground
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.posts = instanced(new THREE.BoxGeometry(POST, POST_TOP + 0.5, POST).translate(0, (POST_TOP - 0.5) / 2, 0), this.postMaterial, true);
    this.faces = {};
    for (const kind of KINDS) this.faces[kind] = instanced(faceGeometry(kind), this.faceMaterial, false);
    this.near = []; // the signs being drawn
    this.at = null; // camera z of the last look
  }

  update(camera) {
    const z = camera.position.z;
    if (this.at !== null && Math.abs(z - this.at) < REBUILD) return;
    this.at = z;
    this.near.length = 0;
    trailSigns(z - AHEAD, z + AHEAD, this.near);
    for (const g of showcaseSigns()) if (g.s >= z - AHEAD && g.s < z + AHEAD) this.near.push(g); // the ones by the start line
    const meshes = [this.posts, ...Object.values(this.faces)];
    for (const mesh of meshes) mesh.count = 0;
    for (const g of this.near) {
      const face = this.faces[g.severity + '-' + g.dir];
      if (this.posts.count >= CAPACITY || face.count >= CAPACITY) break;
      _m.compose(_p.set(g.x, groundHeight(g.x, g.z), g.z), _q.setFromAxisAngle(UP, g.yaw), _s);
      this.posts.setMatrixAt(this.posts.count++, _m);
      face.setMatrixAt(face.count++, _m);
    }
    for (const mesh of meshes) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** The posts; same contract as Forest.collide. */
  collide(x, z, radius, out) {
    return signCollide(x, z, radius, out);
  }
}
