import * as THREE from 'three';
import { pickQuality, saveQuality } from './quality.js';
import { Environment, installShaderPatches, shared } from './world/env.js';
import { Terrain, makeTerrainMaterial } from './world/terrain.js';
import { trailX, nearestTrail } from './world/land.js';
import { buildPrototypes, texturesReady } from './world/trees.js';
import { Forest } from './world/forest.js';
import { GroundCover } from './world/groundcover.js';
import { BoardSim } from './rider/physics.js';
import { makeBoard } from './rider/board.js';
import { Rider } from './rider/rider.js';
import { Dust } from './rider/dust.js';
import { ChaseCamera } from './camera.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Post } from './post.js';
import { Sound } from './audio.js';
import { clamp, wrapAngle } from './util.js';

const params = new URLSearchParams(location.search);
const quality = pickQuality(params);
const hud = new Hud();
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function boot() {
  // Shader patches bake in the shadow range, so they go first.
  installShaderPatches({ shadowFadeStart: quality.shadowRadius * 0.7, shadowFadeEnd: quality.shadowRadius * 0.95 });

  const canvas = document.getElementById('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  let pixelRatio = Math.min(devicePixelRatio || 1, quality.maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = quality.shadowSize > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 1600);
  const env = new Environment(scene, renderer, quality);

  hud.progress(0.08, 'Laying the trail');
  await nextFrame();
  const loader = new THREE.TextureLoader();
  const A = import.meta.env.BASE_URL + 'assets/';
  const [dirt, dirtNormal, grass, grassCard] = await Promise.all(['dirt_color.jpg', 'dirt_normal.jpg', 'grass.jpg', 'grass_card.webp'].map((f) => loader.loadAsync(A + f)));
  const terrain = new Terrain(scene, makeTerrainMaterial({ dirt, dirtNormal, grass }, renderer));

  const startS = +(params.get('z') || 0);
  terrain.update(trailX(startS), startS, true);

  hud.progress(0.3, 'Growing the forest');
  await nextFrame();
  const protos = buildPrototypes();
  hud.progress(0.62, 'Growing the forest');
  await nextFrame();
  await texturesReady(protos);
  const forest = new Forest(scene, renderer, protos, quality);

  hud.progress(0.8, 'Scattering ferns and stones');
  await nextFrame();
  const cover = new GroundCover(scene, { grassCard }, quality, A, protos[0].barkMat);
  await cover.ready;

  // --- rider + board
  const sim = new BoardSim(forest);
  cover.attachColliders(sim);
  sim.reset(startS);
  const board = makeBoard();
  scene.add(board);
  const rider = new Rider();
  scene.add(rider.root);
  const dust = new Dust(scene);
  const chase = new ChaseCamera(camera, forest);
  chase.snap(sim);
  const input = new Input(canvas);
  input.onTouchStick = (t) => hud.stick(t);
  const sound = new Sound();
  const post = params.has('nopost') ? null : new Post(renderer, scene, camera, quality);

  const auto = { on: params.has('auto') };
  let state = 'menu';
  let paused = false;
  let respawnTimer = -1;
  const focus = new THREE.Vector3();

  sim.onCrash = (cause, v) => {
    rider.startFall(sim, cause);
    chase.shake = 0.12;
    sound.crash(Math.abs(v));
    respawnTimer = 6; // upper bound; shortened once the rider has come to rest
  };
  sim.onLand = (impact) => {
    chase.shake = Math.max(chase.shake, Math.min(0.08, impact * 0.012));
    sound.thump(impact);
  };

  function respawn() {
    hud.fade(true);
    setTimeout(() => {
      sim.respawn();
      rider.endFall();
      chase.snap(sim);
      hud.fade(false);
    }, 380);
    respawnTimer = -1;
  }

  function start() {
    if (state !== 'menu') return;
    state = 'riding';
    paused = false;
    hud.showMenu(false);
    sound.start();
    sound.setPaused(false);
    canvas.focus();
  }
  document.getElementById('start').addEventListener('click', start);
  for (const b of document.querySelectorAll('#quality button')) {
    b.classList.toggle('sel', b.dataset.q === quality.name);
    b.addEventListener('click', () => {
      // presets are baked into shaders at start-up, so switching reloads the page
      const stored = saveQuality(b.dataset.q);
      const u = new URL(location.href);
      if (stored && !u.searchParams.has('q')) location.reload();
      else {
        u.searchParams.set('q', b.dataset.q);
        location.href = u.toString();
      }
    });
  }

  function resize() {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    if (post) post.setSize(innerWidth, innerHeight, pixelRatio);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // Follow the trail: used for the menu backdrop and for automated test rides.
  const _nt = { s: 0, d: 0 };
  const autoInput = { thr: 0, steer: 0 };
  function autopilot(target = 6.2) {
    nearestTrail(sim.x, sim.z, _nt);
    const look = 3.5 + Math.abs(sim.v) * 0.75;
    const tz = _nt.s + look;
    const want = Math.atan2(trailX(tz) - sim.x, tz - sim.z);
    autoInput.steer = clamp(-wrapAngle(want - sim.yaw) * 2.6, -1, 1);
    autoInput.thr = clamp((target - sim.v) * 0.7, -1, 0.85);
    return autoInput;
  }

  const FIXED = 1 / 120;
  let acc = 0;
  function simulate(dt, inp) {
    acc += dt;
    while (acc >= FIXED) {
      sim.step(FIXED, inp);
      acc -= FIXED;
    }
  }

  // dynamic resolution keeps the frame rate up on weaker GPUs
  let slow = 0;
  let fast = 0;
  function adaptResolution(dt) {
    if (dt > 1 / 42) slow += dt;
    else slow = Math.max(0, slow - dt * 0.5);
    if (dt < 1 / 57) fast += dt;
    else fast = 0;
    const max = Math.min(devicePixelRatio || 1, quality.maxPixelRatio);
    if (slow > 1.5 && pixelRatio > 0.6) {
      pixelRatio = Math.max(0.6, pixelRatio * 0.87);
      slow = 0;
      resize();
    } else if (fast > 6 && pixelRatio < max) {
      pixelRatio = Math.min(max, pixelRatio * 1.1);
      fast = 0;
      resize();
    }
  }

  const timer = new THREE.Timer();
  let frames = 0;
  const maxFrames = +(params.get('frames') || 0);

  function update(dt) {
    input.poll();
    for (const a of input.takeActions()) {
      if (a === 'start' && state === 'menu') start();
      else if (a === 'respawn' && state === 'riding') respawn();
      else if (a === 'mute') sound.toggleMute();
      else if (a === 'camera') chase.cycleDistance();
      else if (a === 'units') hud.toggleUnits();
      else if (a === 'fps') hud.toggleFps();
      else if (a === 'pause') {
        if (paused) start();
        else if (state === 'riding') {
          paused = true;
          state = 'menu';
          hud.showMenu(true, 'Paused — press P or Ride to continue.');
          sound.setPaused(true);
        }
      }
    }

    if (state === 'riding') {
      simulate(dt, auto.on ? autopilot() : input);
      if (respawnTimer > 0) {
        if (rider.settled) respawnTimer = Math.min(respawnTimer, 0.9);
        respawnTimer -= dt;
        if (respawnTimer <= 0) respawn();
      }
    } else if (!paused) {
      // menu backdrop: the board idles while the camera drifts around it
      simulate(dt, autopilot(0));
      chase.orbit += dt * 0.07;
      chase.orbitHold = 1;
    }

    board.position.set(sim.x, sim.y, sim.z);
    board.rotation.y = sim.yaw;
    rider.update(sim, board, paused ? 0 : dt, sim.colliders);
    if (!paused) dust.update(sim, dt);
    rider.focusPoint(sim, focus);
    chase.update(sim, focus, input, dt);

    shared.uTime.value += paused ? 0 : dt;
    terrain.update(camera.position.x, camera.position.z);
    forest.update(camera);
    cover.update(camera, sim);
    env.update(camera);
    sound.update(sim, dt);
    hud.update(sim, dt, () => `${forest.stats.lod0}/${forest.stats.lod1}/${forest.stats.imp} trees  ${(renderer.info.render.triangles / 1e6).toFixed(2)}M tris  ${renderer.info.render.calls} calls  pr ${pixelRatio.toFixed(2)}`);
  }

  function render(dt) {
    if (post) post.render(dt, clamp((Math.abs(sim.v) - 5) / 6, 0, 1));
    else renderer.render(scene, camera);
  }

  function frame(time) {
    timer.update(time);
    const dt = Math.min(0.1, timer.getDelta());
    update(dt);
    render(dt);
    if (!maxFrames && frames > 30 && state === 'riding') adaptResolution(dt);
    frames++;
    if (frames === 2) {
      hud.doneLoading();
      hud.showMenu(state === 'menu');
    }
    if (maxFrames && frames >= maxFrames) {
      window.__ready = true;
      return;
    }
    if (!maxFrames) window.__ready = true;
    requestAnimationFrame(frame);
  }

  // test / debug hooks
  window.__tf = {
    sim, rider, board, chase, forest, terrain, cover, renderer, scene, camera, auto, input,
    start,
    /** advance the simulation without rendering, then draw one frame */
    run(seconds, opts = {}) {
      const step = 1 / 60;
      for (let t = 0; t < seconds; t += step) {
        const inp = opts.input || autopilot(opts.speed ?? 6.2);
        if (opts.thr != null) inp.thr = opts.thr;
        simulate(step, inp);
        board.position.set(sim.x, sim.y, sim.z);
        board.rotation.y = sim.yaw;
        rider.update(sim, board, step, sim.colliders);
        rider.focusPoint(sim, focus);
        chase.update(sim, focus, input, step);
      }
      shared.uTime.value += seconds;
      const state = { x: sim.x, y: sim.y, z: sim.z, v: sim.v, crashed: sim.crashed, cause: sim.crashCause, onTrail: sim.onTrail, air: sim.airTime };
      if (opts.render === false) return state;
      terrain.update(camera.position.x, camera.position.z, true);
      forest.update(camera);
      cover.update(camera, sim, true);
      env.update(camera);
      hud.update(sim, step, () => '');
      render(step);
      return state;
    },
  };

  if (params.has('play')) start();
  hud.progress(1, 'Ready');
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  hud.progress(0, 'Could not start: ' + (err && err.message ? err.message : err));
});
