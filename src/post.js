// Post-processing: multisampled HDR scene -> sun shafts -> gentle bloom -> grade
// (vignette, split tone) + tone mapping + sRGB.
//
// Only the scene itself is rendered into the multisampled target. It is resolved once
// and every later pass works on plain single-sample buffers, the light shafts at half
// resolution, so the effects cost a fraction of the scene rather than several times it.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { sunDir, NOISE_GLSL, glcs } from './world/env.js';
import { TIME } from './timeofday.js';
import { BLUR_CLEAR, BLUR_REACH } from './speedblur.js';

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Crepuscular rays: bright sky seen through the canopy is smeared away from the sun's
// screen position, so shafts of light appear between the trunks when riding sunward.
// At a sunset the whole low sky is bright enough to feed the shafts, which washed the picture
// out; there only the sky within TIME.raySun (screen heights) of the sun is a source, so the
// shafts stream from the sun between the trunks and nothing else glows. Nothing by day.
const RAY_SUN = TIME.raySun > 0 ? ` * (1.0 - smoothstep(0.0, ${TIME.raySun.toFixed(2)}, length((uv - uSun) * vec2(uAspect, 1.0))))` : '';

// The grade's split tone. By day the gentle one the game has always had; a sunset's (TIME.grade)
// is stronger: blue-teal shade, gold highlights, more colour, and darks pushed down a little.
const SPLIT_TONE = TIME.grade
  ? /* glsl */ `c = mix(c * ${glcs(TIME.grade[0])}, c * ${glcs(TIME.grade[1])}, smoothstep(0.02, 0.55, l));
      c = mix(vec3(l), c, ${TIME.grade[2].toFixed(2)});
      c *= mix(${(1 - TIME.grade[3]).toFixed(2)}, ${(1 + TIME.grade[3]).toFixed(2)}, smoothstep(0.0, 0.45, l));`
  : /* glsl */ `c = mix(c * vec3(0.96, 1.0, 1.05), c * vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.9, l));
      c = mix(vec3(l), c, 1.07);`;

const RAYS_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uSun;
  uniform float uAspect;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 delta = uSun - vUv;
    float dist = length(delta * vec2(uAspect, 1.0));
    delta *= min(1.0, 0.85 / max(dist, 1e-3)) / float(RAY_SAMPLES);
    vec2 uv = vUv + delta * owHash(gl_FragCoord.xy);
    vec3 acc = vec3(0.0);
    float w = 1.0;
    for (int i = 0; i < RAY_SAMPLES; i++) {
      vec3 s = texture2D(tScene, clamp(uv, 0.001, 0.999)).rgb;
      float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
      // only very bright pixels (sun glow / lit sky) feed the shafts
      acc += s * smoothstep(${TIME.rayLum[0].toFixed(2)}, ${TIME.rayLum[1].toFixed(1)}, l) * w * step(0.0, uv.y) * step(uv.y, 1.0) * step(0.0, uv.x) * step(uv.x, 1.0)${RAY_SUN};
      w *= 0.955;
      uv += delta;
    }
    gl_FragColor = vec4(acc / float(RAY_SAMPLES) * ${glcs(TIME.rayTint)}${TIME.rayFade ? ' * (1.0 - smoothstep(0.4, 0.85, dist))' : ''}, 1.0);
  }`;

const MIX_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tRays;
  uniform float uRays;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    if (uRays > 0.0) c += texture2D(tRays, vUv).rgb * uRays;
    gl_FragColor = vec4(c, 1.0);
  }`;

/** Renders the scene (MSAA, resolved once) and hands on scene + half-resolution sun shafts. */
class ScenePass extends Pass {
  constructor(scene, camera, quality, width, height) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.sceneRT = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: quality.msaa, resolveDepthBuffer: false });
    this.mix = new FullScreenQuad(
      new THREE.ShaderMaterial({ uniforms: { tScene: { value: this.sceneRT.texture }, tRays: { value: null }, uRays: { value: 0 } }, vertexShader: QUAD_VERT, fragmentShader: MIX_FRAG, depthTest: false, depthWrite: false }),
    );
    if (quality.rays) {
      this.raysRT = new THREE.WebGLRenderTarget(width >> 1, height >> 1, { type: THREE.HalfFloatType, depthBuffer: false });
      this.rays = new FullScreenQuad(
        new THREE.ShaderMaterial({
          defines: { RAY_SAMPLES: quality.rays },
          uniforms: { tScene: { value: this.sceneRT.texture }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
          vertexShader: QUAD_VERT,
          fragmentShader: RAYS_FRAG,
          depthTest: false,
          depthWrite: false,
        }),
      );
      this.mix.material.uniforms.tRays.value = this.raysRT.texture;
    }
    this.raysOn = true;
    this._v = new THREE.Vector3();
  }

  /** Change the scene target's multisampling at run time (0 = none). */
  setSamples(samples) {
    if (this.sceneRT.samples === samples) return;
    this.sceneRT.samples = samples;
    this.sceneRT.dispose(); // three rebuilds the framebuffer with the new sample count on next use
  }

  setSize(width, height) {
    this.sceneRT.setSize(width, height);
    if (this.raysRT) this.raysRT.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
  }

  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.sceneRT);
    renderer.render(this.scene, this.camera);

    let amount = 0;
    if (this.rays && this.raysOn) {
      const cam = this.camera;
      const facing = cam.getWorldDirection(this._v).dot(sunDir);
      amount = facing > 0.05 ? Math.min(1, (facing - 0.05) * 2.2) * TIME.rays : 0;
      if (amount > 0) {
        const u = this.rays.material.uniforms;
        this._v.copy(cam.position).addScaledVector(sunDir, 1000).project(cam); // the sun on screen
        u.uSun.value.set(this._v.x * 0.5 + 0.5, this._v.y * 0.5 + 0.5);
        u.uAspect.value = cam.aspect;
        renderer.setRenderTarget(this.raysRT);
        this.rays.render(renderer);
      }
    }
    this.mix.material.uniforms.uRays.value = amount;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mix.render(renderer);
  }
}

// Final pass, drawn to the screen: three applies the renderer's tone mapping and output
// colour space through the two chunks at the end.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.34 }, uSpeed: { value: 0 }, uSpeedBlur: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uSpeed;
    uniform float uSpeedBlur; // 0..1 (speedblur.js); exactly 0 skips every extra tap
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv - 0.5;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSpeedBlur > 0.0) {
        // zoom blur: taps along the line to the centre, jittered per pixel (no banding), none in the clear middle
        vec2 q = p * vec2(uAspect, 1.0);
        float r = length(q) / (0.5 * length(vec2(uAspect, 1.0))); // 0 centre .. 1 corner
        float m = smoothstep(${BLUR_CLEAR.toFixed(2)}, 1.0, r);
        if (m > 0.0) {
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 stp = -p * (${BLUR_REACH.toFixed(3)} * uSpeedBlur * m);
          vec3 acc = c;
          float wsum = 1.0;
          for (int i = 1; i <= 6; i++) {
            float t = (float(i) - j) / 6.0;
            float w = 1.0 - 0.7 * t;
            acc += texture2D(tDiffuse, vUv + stp * t).rgb * w;
            wsum += w;
          }
          c = acc / wsum;
        }
      }
      c *= 1.0 - (uVignette + uSpeed * 0.18) * smoothstep(0.12, 0.62, dot(p, p));
      // gentle split tone: cool shadows, warm highlights
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      ${SPLIT_TONE}
      gl_FragColor = vec4(max(c, 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.msaa = quality.msaa;
    this.scenePass = new ScenePass(scene, camera, quality, size.x, size.y);
    this.composer.addPass(this.scenePass);
    this.bloom = quality.bloom ? new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), TIME.bloom, 0.7, 0.92) : null;
    if (this.bloom) this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.blurOn = true;
    this.grade.uniforms.uAspect.value = size.x / Math.max(1, size.y);
  }
  setSize(w, h, pixelRatio) {
    this.grade.uniforms.uAspect.value = w / Math.max(1, h);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }
  /**
   * Give up effects to keep the frame rate (see adapt.js): `shed` counts how many of
   * speed edge blur, light shafts, bloom and anti-aliasing, in that order, are switched off. 0 restores all.
   */
  setShed(shed) {
    this.blurOn = shed < 1;
    this.scenePass.raysOn = shed < 2;
    if (this.bloom) this.bloom.enabled = shed < 3;
    this.scenePass.setSamples(shed < 4 ? this.msaa : 0);
  }
  /** @param speedFactor 0..1, tightens the vignette at speed   @param speedBlur 0..1, the edge blur (speedblur.js) */
  render(dt, speedFactor, speedBlur = 0) {
    this.grade.uniforms.uSpeed.value = speedFactor;
    this.grade.uniforms.uSpeedBlur.value = this.blurOn ? speedBlur : 0;
    this.composer.render(dt);
  }
}
