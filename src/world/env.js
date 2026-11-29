// Atmosphere: sun, sky dome, fog, shadow rig, and a handful of global shader-chunk
// patches that give every built-in material (terrain, bark, leaves, board, rider):
//   * sun-tinted distance fog that melts seamlessly into the sky,
//   * a soft fade from real shadow-mapped shade to a cheap procedural "canopy dapple"
//     beyond the shadow map's reach, so the distant forest floor doesn't glow.

import * as THREE from 'three';
import { lakeOpen, relief } from './land.js';
import { damp, smoothstep } from '../util.js';
import { TIME } from '../timeofday.js';

const HAZE_LIFT = 0.42; // how much of the haze is left behind at the top of a mountain
const LAKE_LIFT = 0.36; // ... and beside a great lake: open water is what there is to see there, 150 m and more of it

export const glv = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;
/** A plain [r, g, b] array as written by hand: vec3(1.0, 0.9, 0.72). */
export const glcs = (c) => `vec3(${c.map((n) => (Number.isInteger(n) ? n.toFixed(1) : String(n))).join(', ')})`;
export const glc = (c) => `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;

// The light comes from the time of day (timeofday.js: day, or a sunset), decided at boot.
const SUN_ELEVATION = THREE.MathUtils.degToRad(TIME.sunElevation);
const SUN_AZIMUTH = THREE.MathUtils.degToRad(TIME.sunAzimuth); // measured from +z toward +x
export const sunDir = new THREE.Vector3(
  Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  Math.sin(SUN_ELEVATION),
  Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
).normalize();

// All colours are linear-sRGB working-space values.
const col = (c) => new THREE.Color(c[0], c[1], c[2]);
export const COLORS = {
  sun: col(TIME.sun),
  fog: col(TIME.fog),
  fogSun: col(TIME.fogSun),
  ranges: col(TIME.ranges), // distant hills, before the haze pales them
  zenith: col(TIME.zenith),
  hemiSky: col(TIME.hemiSky),
  hemiGround: col(TIME.hemiGround),
};

export const SUN_INTENSITY = TIME.sunIntensity;
export const HEMI_INTENSITY = TIME.hemiIntensity;

/**
 * The sky's colour for a direction above the horizon, before clouds, hills and the sun's disc:
 * the sky dome and the water's reflection of it both use this. `h` is the height (0 at the
 * horizon), `col` the fog-to-zenith blend so far. A sunset adds a rose band just above the
 * horizon; it is nothing at the horizon itself, where the sky must equal the fog that hides
 * where the forest stops.
 */
export const skyBandGlsl = (c, h) =>
  TIME.band ? /* glsl */ `\n  ${c} = mix(${c}, ${glc(col(TIME.band))}, smoothstep(0.0, 0.035, ${h}) * exp(-${h} * 9.0) * 0.9);` : '';

export const shared = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector4(1, 0.35, 0.6, 1.1) }, // dir.x, dir.z, strength, speed
  // The rider pushing through foliage (PUSH_GLSL in trees.js). xyz = where the board is,
  // w = how hard (0 nobody there .. 1 at speed); uWake trails a moment behind so plants
  // stay bent after the rider has passed; uRiderDir is the direction of travel.
  uRider: { value: new THREE.Vector4(0, -1e4, 0, 0) },
  uWake: { value: new THREE.Vector4(0, -1e4, 0, 0) },
  uRiderDir: { value: new THREE.Vector3(0, 0, 1) },
  // where the main camera is, for shaders that run in the shadow pass (where cameraPosition is the light's)
  uEye: { value: new THREE.Vector3() },
};

export const NOISE_GLSL = /* glsl */ `
float owHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float owNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(owHash(i), owHash(i + vec2(1.0, 0.0)), f.x),
             mix(owHash(i + vec2(0.0, 1.0)), owHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/**
 * The atmosphere every shader shares: noise, the sun, how strongly the low sun lights
 * the haze, and the canopy dapple that stands in for shadows beyond the shadow map.
 * Built-in materials get it through the patched fog chunk; the sky, the tree impostors
 * and anything else hand-written interpolate it (or include that chunk) so that all of
 * them agree to the last constant.
 */
/**
 * How much less sunlit patch the canopy dapple leaves on forest ground: 0 by day (35 degrees,
 * unchanged), up to 0.2 at a sunset. With the casters picked by where their shadow falls
 * (forest.js, "Pop-in"), real sunset shade covers nearly all of the forest floor round the
 * camera; a dapple as sunny as the day's then showed as a lit ring where real shadows end.
 * Only the terrain says how open it is (owOpen), so meadows keep the day's dapple.
 */
export const DAPPLE_DEEPEN = 0.2 * Math.min(1, Math.max(0, (35 - TIME.sunElevation) / 26.5));

export const ATMOSPHERE_GLSL =
  NOISE_GLSL +
  /* glsl */ `
const vec3 OW_SUN = ${glv(sunDir)};
const vec3 OW_FOG_SUN = ${glc(COLORS.fogSun)};
float owSunScatter(vec3 dir) {
  return pow(max(dot(dir, OW_SUN), 0.0), ${TIME.scatter[0].toFixed(1)}) * ${TIME.scatter[1].toFixed(2)};
}
${DAPPLE_DEEPEN > 0 ? 'float owOpen = 1.0; // how open the ground being lit is (the terrain sets it; anything else counts as open)\n' : ''}float owCanopyShade(vec3 p) {
  vec2 q = (p.xz - OW_SUN.xz / OW_SUN.y * p.y) * 0.13; // slide along the sun ray to the ground
  float n = owNoise(q) * 0.62 + owNoise(q * 2.9 + 7.3) * 0.38;
  return ${DAPPLE_DEEPEN > 0 ? `smoothstep(0.5 + ${DAPPLE_DEEPEN.toFixed(3)} * (1.0 - owOpen), 0.74 + ${(DAPPLE_DEEPEN * 0.7).toFixed(3)} * (1.0 - owOpen), n)` : 'smoothstep(0.5, 0.74, n)'};
}
`;

// The shadow box is centred SHADOW_LEAD radii ahead of the camera (see Environment.update)
// and real shadows hand over to the canopy dapple across SHADOW_FADE (in radii from the
// camera), which must stay inside that box for everything in view.
const SHADOW_LEAD = 0.5;
const SHADOW_FADE = [0.7, 0.95];

/**
 * How shadows are drawn round the camera, for whoever picks shadow casters (forest.js):
 * real shadows fade into the dapple between `fade[0]` and `fade[1]` metres from the camera, so a
 * caster whose shadow cannot reach `fade[1]` changes nothing on screen and may come and go
 * freely; `cap` is how far up-sun casters are kept at all (the forest's casters thin away over the
 * last 30% of that, see trees.js); `down` is the way shadows fall on the ground (unit
 * x, z) and `tanElev` the sun's slope, so a top h metres above the ground throws h / tanElev.
 */
export function shadowPlan(quality) {
  const h = Math.hypot(sunDir.x, sunDir.z) || 1e-6;
  return {
    fade: SHADOW_FADE.map((f) => quality.shadowRadius * f),
    cap: quality.shadowCap,
    down: [-sunDir.x / h, -sunDir.z / h],
    tanElev: sunDir.y / h,
  };
}

let patched = false;
/** Must run once, before any material is compiled. */
export function installShaderPatches(quality) {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;

  // World position varying + the shared atmosphere for every built-in material.
  C.fog_pars_vertex = `varying vec3 vWPos;\n` + C.fog_pars_vertex;
  C.fog_vertex = `vWPos = (mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix);\n` + C.fog_vertex;
  C.fog_pars_fragment = `varying vec3 vWPos;\n` + ATMOSPHERE_GLSL + C.fog_pars_fragment;

  // Exponential fog tinted toward the sun, matching the sky dome at the horizon.
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  {
    float owFog = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    vec3 owFogCol = mix(fogColor, OW_FOG_SUN, owSunScatter(normalize(vWPos - cameraPosition)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, owFogCol, owFog);
  }
#endif
`;

  const fadeStart = (quality.shadowRadius * SHADOW_FADE[0]).toFixed(1);
  const fadeEnd = (quality.shadowRadius * SHADOW_FADE[1]).toFixed(1);
  const before = C.lights_fragment_begin;
  C.lights_fragment_begin = before.replace(
    /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \],([^;]*?)\) : 1\.0;/,
    (m, args) => /* glsl */ `{
      float owReal = getShadow( directionalShadowMap[ i ],${args});
      float owFade = smoothstep(${fadeStart}, ${fadeEnd}, distance(vWPos, cameraPosition));
      float owSh = owFade > 0.0 ? mix(owReal, owCanopyShade(vWPos), owFade) : owReal;
      directLight.color *= ( directLight.visible && receiveShadow ) ? owSh : 1.0;
    }`,
  );
  if (before === C.lights_fragment_begin) console.warn('shadow fade patch did not apply (three.js chunk changed?)');
}

// ---------------------------------------------------------------------------------

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const DISC = TIME.disc;
const SUN_DISC = `  col += ${glc(COLORS.sun)} * smoothstep(0.9993, 0.9997, sd) * ${DISC[0].toFixed(1)}; // the disc, behind the far hills`;
const SUN_GLOW = `col += ${glc(COLORS.sun)} * (pow(sd, 180.0) * ${DISC[1].toFixed(1)} + pow(sd, 24.0) * ${DISC[2].toFixed(2)}); // its glow, in front of them`;
const SUN_DISC_AND_GLOW = `  col += ${glc(COLORS.sun)} * (smoothstep(0.9993, 0.9997, sd) * ${DISC[0].toFixed(1)} + pow(sd, 180.0) * ${DISC[1].toFixed(1)} + pow(sd, 24.0) * ${DISC[2].toFixed(2)});`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
${ATMOSPHERE_GLSL}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * owNoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 sun = OW_SUN;
  float h = max(d.y, 0.0);
  vec3 fogC = ${glc(COLORS.fog)};
  vec3 zen = ${glc(COLORS.zenith)};
  vec3 col = mix(fogC, zen, pow(h, 0.55));${skyBandGlsl('col', 'h')}
  float sd = max(dot(d, sun), 0.0);
  // same inscatter term as the fog so horizon and fogged geometry match
  col = mix(col, OW_FOG_SUN, owSunScatter(d) * (1.0 - pow(h, 0.7) * 0.6));
  // clouds
  if (d.y > 0.02) {
    vec2 cp = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.006, uTime * 0.002);
    float c = fbm(cp);
    float cov = smoothstep(0.5, 0.78, c) * smoothstep(0.02, 0.22, d.y);
    vec3 cc = mix(${glcs(TIME.clouds[0])}, ${glcs(TIME.clouds[1])}, smoothstep(0.5, 0.9, c) * (0.5 + 0.5 * sd));
    col = mix(col, cc, cov * 0.85);
  }
  // Far ranges: three lines of hills beyond anything that is drawn, each paler than the one
  // in front of it. They are what there is to look at from a mountain top, and they give
  // every open horizon (meadow, lake shore) some depth. Whole-number frequencies, so the
  // outline joins up where the bearing wraps round.
  float az = atan(d.x, d.z);
  vec3 haze = mix(fogC, OW_FOG_SUN, owSunScatter(d));
  float rise = smoothstep(-0.004, 0.03, d.y); // the ranges stand in the haze: nothing shows at their feet
${TIME.discBehindHills ? SUN_DISC + '\n' : ''}  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float line = (0.125 - fi * 0.036) + (0.042 - fi * 0.009) * (0.5 * sin(az * (3.0 + fi) + 1.3 + fi * 2.1) + 0.3 * sin(az * (7.0 + fi * 2.0) + 4.0 + fi) + 0.2 * sin(az * (13.0 + fi * 5.0) + 0.7 * fi));
    float under = smoothstep(line + 0.0035, line - 0.0035, d.y);
    col = mix(col, mix(haze, ${glc(COLORS.ranges)}, (0.3 + fi * 0.17) * rise), under);
  }
  ${TIME.discBehindHills ? SUN_GLOW : '// sun disc + glow\n' + SUN_DISC_AND_GLOW}
  gl_FragColor = vec4(col, 1.0);
}`;

export class Environment {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.quality = quality;

    this.fogDensity = quality.fogDensity * TIME.fogScale;
    scene.fog = new THREE.FogExp2(COLORS.fog, this.fogDensity);
    scene.background = COLORS.fog;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: { uTime: shared.uTime },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: true,
        fog: false,
      }),
    );
    this.sky.frustumCulled = false;
    // drawn after everything opaque so its cloud noise only runs on pixels of open sky
    this.sky.renderOrder = 1000;
    scene.add(this.sky);

    // Image based ambient from the sky itself.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(this.sky.geometry, this.sky.material));
    scene.environment = pmrem.fromScene(envScene, 0.04, 0.1, 10).texture;
    pmrem.dispose();
    scene.environmentIntensity = TIME.envIntensity;

    scene.add(new THREE.HemisphereLight(COLORS.hemiSky, COLORS.hemiGround, HEMI_INTENSITY));

    this.sun = new THREE.DirectionalLight(COLORS.sun, SUN_INTENSITY);
    this.sun.castShadow = true;
    const R = quality.shadowRadius;
    const sh = this.sun.shadow;
    sh.mapSize.set(quality.shadowSize, quality.shadowSize);
    sh.camera.left = -R;
    sh.camera.right = R;
    sh.camera.top = R;
    sh.camera.bottom = -R;
    // The light stands far enough up-sun that no caster in the forest's set (out to shadowCap
    // up-sun, see shadowPlan) is behind its near plane, and sees down-sun past the shadow box.
    // The bias is a fraction of that depth range: scaled to keep it the same in metres as when
    // the range was 419 m, which is what it was tuned for.
    this.sunDistance = quality.shadowCap + R + 40;
    sh.camera.near = 1;
    sh.camera.far = this.sunDistance + 2 * R + 20;
    sh.bias = (TIME.shadowBias * 419) / (sh.camera.far - sh.camera.near);
    sh.normalBias = TIME.shadowNormalBias;
    sh.radius = 2.2;
    sh.camera.updateProjectionMatrix();
    scene.add(this.sun);
    scene.add(this.sun.target);

    this._m = new THREE.Matrix4();
    this._mi = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this._f = new THREE.Vector3();
    this._m.lookAt(sunDir, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
    this._mi.copy(this._m).invert();
  }

  /** Keep the shadow frustum centred just ahead of the camera, snapped to texels. */
  /** @param dt seconds since the last call  @param snap true to skip the easing (a cut, or a test view) */
  update(camera, dt = 1 / 60, snap = false) {
    const q = this.quality;
    // The haze lies in the valleys: it thins as the camera climbs a mountain, so there is
    // something to see from the top. Not by much: trees are only drawn out to q.treeRange,
    // and haze is what hides where they stop.
    const high = smoothstep(4, 40, relief(camera.position.x, camera.position.z));
    const haze = this.fogDensity * (1 - Math.max(HAZE_LIFT * high, LAKE_LIFT * lakeOpen(camera.position.x, camera.position.z)));
    this.scene.fog.density = snap ? haze : damp(this.scene.fog.density, haze, 1.5, dt);
    camera.getWorldDirection(this._f);
    this._f.y = 0;
    this._f.normalize();
    const R = q.shadowRadius;
    const v = this._v.copy(camera.position).addScaledVector(this._f, R * SHADOW_LEAD);
    // snap in light space
    const texel = (2 * R) / q.shadowSize;
    v.applyMatrix4(this._mi);
    v.x = Math.round(v.x / texel) * texel;
    v.y = Math.round(v.y / texel) * texel;
    v.applyMatrix4(this._m);
    this.sun.target.position.copy(v);
    this.sun.position.copy(v).addScaledVector(sunDir, this.sunDistance);
    shared.uEye.value.copy(camera.position);
    this.sun.target.updateMatrixWorld();
  }
}

/** Tileable RGBA noise texture (each channel an independent fbm) for the terrain splat. */
export function makeNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const rand = (ix, iy, period, salt) => {
    ix = ((ix % period) + period) % period;
    iy = ((iy % period) + period) % period;
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(salt, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vnoise = (x, y, period, salt) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = rand(ix, iy, period, salt);
    const b = rand(ix + 1, iy, period, salt);
    const c = rand(ix, iy + 1, period, salt);
    const d = rand(ix + 1, iy + 1, period, salt);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  for (let ch = 0; ch < 4; ch++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let amp = 0.5;
        let sum = 0;
        let period = 4;
        for (let o = 0; o < 6; o++) {
          sum += amp * vnoise((x / size) * period, (y / size) * period, period, ch * 17 + o);
          amp *= 0.5;
          period *= 2;
        }
        data[(y * size + x) * 4 + ch] = Math.max(0, Math.min(255, (sum / 0.984) * 255));
      }
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
