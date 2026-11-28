// Warning signs before the sharp bends: a yellow diamond on a timber post with an arrow the
// way the bend goes, and for a hairpin a U-turn arrow and a board of chevrons under it.
//
// land.js owns where they stand and what they say (trailSigns: one shape, one place; the
// physics runs into the same posts through signCollide). This only draws the ones near the
// camera. The faces are painted once on a canvas, so there is nothing to download, and
// each kind of sign is a few triangles with its own corner of that one picture: five
// instanced meshes share two materials, and a mesh with nothing to show is not drawn at all.

import * as THREE from 'three';
import { groundHeight, signCollide, trailSigns } from './land.js';

const AHEAD = 170; // m of world z either side of the camera that signs are drawn in
const REBUILD = 8; // m the camera travels between looks at the list
const CAPACITY = 16; // signs of one kind at once (a mountain has six in 300 m)

// The sign, in metres, standing on the origin and facing +z.
const DIAMOND = 0.6; // centre to corner: 1.2 m across, a road sign more than a trail sign, so that it is something at 30 m on a phone
const CENTRE = 1.8; // height of the diamond's centre
const PLAQUE_W = 0.84;
const PLAQUE_H = 0.3;
const PLAQUE_Y = CENTRE - DIAMOND - 0.08 - PLAQUE_H / 2;
const POST_TOP = CENTRE + 0.32;
const POST = 0.09;
const FACE_Z = POST / 2 + 0.012;

// The picture: four diamonds along the top (256 px tiles), two chevron boards under them,
// and a patch of bare metal for the backs.
const ATLAS_W = 1024;
const ATLAS_H = 512;
const TILE = 256;
const PLAQUE_PX = [240, 86];
const KINDS = ['sharp-right', 'sharp-left', 'hairpin-right', 'hairpin-left'];
const YELLOW = '#ffcf14';
const BLACK = '#16130f';

function paintAtlas() {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W;
  cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  g.fillStyle = '#8d9094'; // the backs
  g.fillRect(0, 0, ATLAS_W, ATLAS_H);
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  KINDS.forEach((kind, i) => {
    const [severity, dir] = kind.split('-');
    g.save();
    g.translate(i * TILE, 0);
    g.fillStyle = YELLOW; // the whole tile, so nothing but yellow bleeds in when it is drawn small
    g.fillRect(0, 0, TILE, TILE);
    g.translate(TILE / 2, TILE / 2);
    // black border just inside the edge of the diamond
    g.strokeStyle = BLACK;
    g.lineWidth = 9;
    g.beginPath();
    const r = TILE / 2 - 17;
    g.moveTo(0, -r);
    g.lineTo(r, 0);
    g.lineTo(0, r);
    g.lineTo(-r, 0);
    g.closePath();
    g.stroke();
    // everything below is drawn for a right-hander and mirrored for a left-hander
    if (dir === 'left') g.scale(-1, 1);
    g.fillStyle = BLACK;
    g.lineWidth = 24;
    const head = (x, y, ang, size) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(size, 0);
      g.lineTo(-size * 0.55, -size * 0.95);
      g.lineTo(-size * 0.55, size * 0.95);
      g.closePath();
      g.fill();
      g.restore();
    };
    if (severity === 'sharp') {
      // up from the bottom, then round to the right
      g.beginPath();
      g.moveTo(-26, 66);
      g.lineTo(-26, 8);
      g.arcTo(-26, -30, 12, -30, 34);
      g.lineTo(30, -30);
      g.stroke();
      head(52, -30, 0, 30);
    } else {
      // up, right round, and back down the way it came: a hairpin
      g.beginPath();
      g.moveTo(-34, 70);
      g.lineTo(-34, -14);
      g.arc(0, -14, 34, Math.PI, 0);
      g.lineTo(34, 12);
      g.stroke();
      head(34, 36, Math.PI / 2, 30);
    }
    g.restore();
  });
  ['right', 'left'].forEach((dir, i) => {
    const [w, h] = PLAQUE_PX;
    g.save();
    g.translate(i * TILE, TILE);
    g.fillStyle = BLACK;
    g.fillRect(0, 0, TILE, 128);
    g.translate(TILE / 2, 8 + h / 2);
    g.fillStyle = YELLOW;
    g.fillRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);
    if (dir === 'left') g.scale(-1, 1);
    g.strokeStyle = BLACK;
    g.lineWidth = 15;
    g.lineJoin = 'miter';
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(k * 62 - 15, -25);
      g.lineTo(k * 62 + 15, 0);
      g.lineTo(k * 62 - 15, 25);
      g.stroke();
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** The face of one kind of sign: the diamond, the chevron board for a hairpin, and their backs. */
function faceGeometry(kind) {
  const [severity, dir] = kind.split('-');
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
  const BACK = [[700, 400], [760, 400], [760, 460], [700, 460]];
  // diamond: left, bottom, right, top (anticlockwise from the front; the viewer's left is -x)
  const d = [[-DIAMOND, CENTRE], [0, CENTRE - DIAMOND], [DIAMOND, CENTRE], [0, CENTRE + DIAMOND]];
  const tx = KINDS.indexOf(kind) * TILE;
  quad(d, [[tx, TILE / 2], [tx + TILE / 2, TILE], [tx + TILE, TILE / 2], [tx + TILE / 2, 0]], false);
  quad(d, BACK, true);
  if (severity === 'hairpin') {
    const w = PLAQUE_W / 2;
    const h = PLAQUE_H / 2;
    const p = [[-w, PLAQUE_Y - h], [w, PLAQUE_Y - h], [w, PLAQUE_Y + h], [-w, PLAQUE_Y + h]];
    const px = (dir === 'left' ? TILE : 0) + (TILE - PLAQUE_PX[0]) / 2;
    const py = TILE + 8;
    quad(p, [[px, py + PLAQUE_PX[1]], [px + PLAQUE_PX[0], py + PLAQUE_PX[1]], [px + PLAQUE_PX[0], py], [px, py]], false);
    quad(p, BACK, true);
  }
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
    // The paint also glows a little by itself: a warning that goes dark under the canopy is no warning.
    this.faceMaterial = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.4 });
    this.postMaterial = new THREE.MeshLambertMaterial({ color: 0x74583c });
    const instanced = (geometry, material, castShadow) => {
      const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
      mesh.count = 0;
      mesh.frustumCulled = false; // (count is managed here: only the few signs about are in the buffer)
      mesh.castShadow = castShadow; // the post only: a shadow draw for each kind of face is not worth its diamond on the ground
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
