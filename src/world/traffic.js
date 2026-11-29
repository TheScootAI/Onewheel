// Drawing the trail traffic. world/passersby.js decides who is where and what they are doing
// (pure logic, tested headless); world/folk.js is the hikers' and bikers' models and poses; this
// file puts them on screen:
//   * one InstancedMesh for hikers and one for bikes (adults and kids: a kid is the same mesh at
//     0.6 to 0.7 the size), `count` managed here (frustum test per person); skinned by a bone
//     texture like world/wildlife.js (the same SKIN_GLSL), plus four clothes colours per person
//     in the same row (folk.js aPart);
//   * other onewheelers are the friends' kind of rider: a board (board.js) and a mannequin
//     (rider.js) in a jacket of their own, posed from a stand-in for a BoardSim. Two of them.
// Nothing is downloaded. Nobody here is a collider.

import * as THREE from 'three';
import { Passersby } from './passersby.js';
import { buildFolk } from './folk.js';
import { SKIN_GLSL } from './wildlife.js';
import { makeBoard, poseBoard } from '../rider/board.js';
import { Rider } from '../rider/rider.js';
import { WHEEL_R } from '../rider/dims.js';

const MAX_BONES = 16;
const ROW = MAX_BONES * 4 + 4; // texels in a person's row: bone matrices, then four colours
const MAX_SLOTS = 24;
const CAP = { hiker: 8, biker: 16 };
const BOARDS = 2;
const SHADE_GLOW = 0.14; // of its own colour, unlit (as the wildlife: people in deep shade still read)

const PALETTE_GLSL = /* glsl */ `
attribute float aPart;
vec3 owPalette() {
  int k = int(aPart + 0.5);
  if (k == 0) return vec3(1.0);
  return texelFetch(uBones, ivec2(${MAX_BONES * 4} + k - 1, int(aSlot + 0.5)), 0).rgb;
}
`;

function skinned(material, bones, depth) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBones = bones;
    let v = shader.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_GLSL + (depth ? '' : PALETTE_GLSL)).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (owSkinMat() * vec4(transformed, 1.0)).xyz;');
    if (!depth) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(owSkinMat()) * objectNormal;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= owPalette();');
    if (v === shader.vertexShader || !v.includes('owSkinMat() * vec4') || (!depth && !v.includes('owPalette();'))) console.warn('trail traffic skinning patch did not apply (three.js chunk changed?)');
    shader.vertexShader = v;
    if (!depth) {
      const f = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ' + SHADE_GLOW.toFixed(2) + ';');
      if (f === shader.fragmentShader) console.warn('trail traffic shade patch did not apply (three.js chunk changed?)');
      shader.fragmentShader = f;
    }
  };
  material.customProgramCacheKey = () => 'ow-folk-' + (depth ? 'depth' : 'colour');
  return material;
}

// Clothes: [shirt, trousers, hat, pack] per hiker; [jersey, shorts, helmet, frame] per biker.
const HIKER_SHIRTS = [0x2f6d8c, 0xb5452e, 0x6f8a3a, 0xd9b34a, 0x7b4f8e, 0xe2ddd0, 0x34505e, 0xc86f4a];
const HIKER_PANTS = [0x5b5446, 0x3b4250, 0x7a6a52, 0x2f3a33, 0x8a7d66];
const HIKER_HATS = [0xcdbb8e, 0x9a3a2e, 0x2c5a7a, 0x4f6a3a, 0xe8e2d2];
const PACKS = [0xc2502c, 0x2b5f8a, 0x3e6b36, 0x6b2f4f, 0x2e2e33, 0xd3a12e];
const JERSEYS = [0x1f7ec2, 0xd8442b, 0x2fa36b, 0xf2c230, 0x8b3fb8, 0x202326, 0xe86a1c];
const SHORTS = [0x232629, 0x3a3f46, 0x4b4033, 0x2a3442];
const HELMETS = [0xf4f4f0, 0x1e1f22, 0xd23b2b, 0x2b78c8, 0x6fa83a];
const FRAMES = [0x1d77d1, 0xc72c2c, 0x2f8f5a, 0xe2e2df, 0xf0a020, 0x252629, 0x7d3fb0];
const KID_JERSEYS = [0xff4f9a, 0x26c6da, 0xffd31a, 0x7cdb2e, 0xff7a1a, 0x9b5cff];
const KID_HELMETS = [0xff2d55, 0x00b2ff, 0xffe600, 0x39e639, 0xff8c00, 0xc04dff];
const KID_FRAMES = [0xff3b30, 0x007aff, 0x34c759, 0xaf52de, 0xff9500, 0x5ac8fa];
const JACKETS = [0xd8a419, 0xc2376e]; // the onewheelers: mustard and magenta, never the friends' teal and moss or the player's orange

const _m = new THREE.Matrix4();
const _pm = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _sphere = new THREE.Sphere();
const pickOf = (list, h, k) => list[Math.floor(h / k) % list.length];

export class Traffic {
  /** @param forest the Forest (trunks the passers-by keep off). */
  constructor(scene, forest, quality) {
    this.passersby = new Passersby({ trees: forest ? { collide: (x, z, r, out) => forest.collide(x, z, r, out) } : null });
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    scene.add(this.group);
    this.frustum = new THREE.Frustum();
    this.time = 0;
    this.stats = { shown: 0, alive: 0 };
    this.boneData = new Float32Array(ROW * 4 * MAX_SLOTS);
    this.boneTex = new THREE.DataTexture(this.boneData, ROW, MAX_SLOTS, THREE.RGBAFormat, THREE.FloatType);
    this.boneTex.minFilter = this.boneTex.magFilter = THREE.NearestFilter;
    this.boneTex.needsUpdate = true;
    const bones = { value: this.boneTex };
    this.material = skinned(new THREE.MeshLambertMaterial({ vertexColors: true }), bones, false);
    this.depthMaterial = skinned(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), bones, true);
    this.models = buildFolk();
    this.meshes = {};
    for (const [name, model] of Object.entries(this.models)) {
      if (model.bones > MAX_BONES) throw new Error(name + ': too many bones');
      const cap = CAP[name];
      const mesh = new THREE.InstancedMesh(model.geometry, this.material, cap);
      mesh.name = 'traffic-' + name;
      mesh.count = 0;
      mesh.frustumCulled = false; // (count is managed here)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      model.geometry.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = this.depthMaterial;
      this.group.add(mesh);
      this.meshes[name] = mesh;
    }
    // the onewheelers: two boards with riders, like the friends' (no board shadows, see friends.js)
    this.boards = [];
    for (let i = 0; i < BOARDS; i++) {
      const board = makeBoard();
      board.traverse((o) => (o.castShadow = false));
      const rider = new Rider({ jacket: JACKETS[i] });
      board.visible = rider.root.visible = false;
      this.group.add(board, rider.root);
      // what Rider.update and poseBoard read from a BoardSim, written from the agent each frame
      const sim = { x: 0, y: 0, z: 0, yaw: 0, v: 0, vy: 0, lean: 0, pitch: 0, wheelAngle: 0, grounded: true, landing: 0, pushback: 0, rough: 0.15, steer: 0, thr: 0.7, travelSign: 1, tuck: 0, yawRate: 0, crashed: false };
      this.boards.push({ board, rider, sim, agent: null });
    }
  }

  /** Advance the traffic (game time). riders: [{ x, z, vx, vz }], the player first. riding: the director runs. */
  step(dt, riders, riding) {
    this.time += dt;
    this.passersby.step(dt, riders, riding);
    return this.passersby.events;
  }

  /** Put the passers-by the camera can see into the buffers, posed; pose the onewheelers. */
  update(camera, dt = 0) {
    const agents = this.passersby.agents;
    for (const mesh of Object.values(this.meshes)) mesh.count = 0;
    this.stats.alive = agents.length;
    this.stats.shown = 0;
    this._boards(agents, dt);
    if (!agents.length) return;
    camera.updateMatrixWorld(); // (the chase camera may have moved since it was last drawn)
    this.frustum.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, _m.copy(camera.matrixWorld).invert()));
    let slot = 0;
    for (const a of agents) {
      if (a.kind === 'onewheel') continue;
      const name = a.kind === 'hiker' ? 'hiker' : 'biker';
      const model = this.models[name];
      const mesh = this.meshes[name];
      if (slot >= MAX_SLOTS || mesh.count >= mesh.instanceMatrix.count) continue;
      _sphere.center.set(a.x, a.y + model.tall * a.size * 0.5, a.z);
      _sphere.radius = model.tall * a.size * 0.75 + 0.4;
      if (!this.frustum.intersectsSphere(_sphere)) continue;
      // a bike pitches with the ground and leans into a bend; a walker stays upright
      _q.setFromEuler(_e.set(name === 'biker' ? -a.pitch : 0, a.yaw, name === 'biker' ? -a.lean : 0, 'YXZ'));
      _m.compose(_p.set(a.x, a.y, a.z), _q, _s.setScalar(a.size));
      const i = mesh.count++;
      mesh.setMatrixAt(i, _m);
      mesh.geometry.attributes.aSlot.array[i] = slot;
      const at = slot * ROW * 4;
      model.apply(a, this.time, this.boneData, at);
      this._palette(a, at + MAX_BONES * 16);
      slot++;
    }
    this.stats.shown = slot;
    if (!slot) return;
    this.boneTex.needsUpdate = true;
    for (const mesh of Object.values(this.meshes)) {
      if (!mesh.count) continue;
      for (const attr of [mesh.instanceMatrix, mesh.geometry.attributes.aSlot]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }

  _palette(a, at) {
    const h = a.look0;
    const kid = a.kind === 'kids';
    const cols = a.kind === 'hiker' ? [pickOf(HIKER_SHIRTS, h, 1), pickOf(HIKER_PANTS, h, 7), pickOf(HIKER_HATS, h, 41), pickOf(PACKS, h, 233)] : kid ? [pickOf(KID_JERSEYS, h, 1), pickOf(SHORTS, h, 7), pickOf(KID_HELMETS, h, 41), pickOf(KID_FRAMES, h, 233)] : [pickOf(JERSEYS, h, 1), pickOf(SHORTS, h, 7), pickOf(HELMETS, h, 41), pickOf(FRAMES, h, 233)];
    for (let k = 0; k < 4; k++) {
      _c.setHex(cols[k]); // (into the working, linear space, as the vertex colours)
      this.boneData[at + k * 4] = _c.r;
      this.boneData[at + k * 4 + 1] = _c.g;
      this.boneData[at + k * 4 + 2] = _c.b;
      this.boneData[at + k * 4 + 3] = 1;
    }
  }

  _boards(agents, dt) {
    // keep each onewheeler on the board it had
    for (const b of this.boards) if (b.agent && !agents.includes(b.agent)) b.agent = null;
    for (const a of agents) {
      if (a.kind !== 'onewheel' || this.boards.some((b) => b.agent === a)) continue;
      const free = this.boards.find((b) => !b.agent);
      if (free) {
        free.agent = a;
        free.rider.endFall();
      }
    }
    for (const b of this.boards) {
      const a = b.agent;
      b.board.visible = b.rider.root.visible = !!a;
      if (!a) continue;
      const sim = b.sim;
      sim.x = a.x;
      sim.y = a.y;
      sim.z = a.z;
      sim.yaw = a.yaw;
      sim.v = a.v;
      sim.lean = a.lean;
      sim.pitch = a.pitch;
      sim.wheelAngle = a.dist / WHEEL_R;
      sim.yawRate = a.yawRate;
      sim.steer = Math.max(-1, Math.min(1, -a.yawRate / 1.2));
      sim.thr = a.v > 10 ? 0.8 : 0.4; // sending it: leaning hard into the nose
      poseBoard(b.board, sim);
      b.rider.update(sim, b.board, Math.max(dt, 1 / 120), []);
    }
  }

  // --- debug hooks (window.__tf.passersby; see the playtest skill) --------------------
  /** Start an encounter now: kind 'hiker' | 'biker' | 'onewheel' | 'kids', mode 'oncoming' | 'ahead' | 'overtake', dist metres of trail. */
  force(kind, mode = 'oncoming', dist = 60, opts = {}) {
    return this.passersby.force(kind, mode, dist, opts);
  }
  clear() {
    this.passersby.clear();
  }
}
