// Post-processing: multisampled HDR scene -> gentle bloom -> filmic grade (vignette,
// slight lift in the shadows) -> tone mapping + sRGB.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { sunDir } from './world/env.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.34 }, uSpeed: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uSpeed;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv - 0.5;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float r2 = dot(p, p);
      c *= 1.0 - (uVignette + uSpeed * 0.18) * smoothstep(0.12, 0.62, r2);
      // gentle split tone: cool shadows, warm highlights
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c * vec3(0.96, 1.0, 1.05), c * vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.9, l));
      c = mix(vec3(l), c, 1.07);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

// Crepuscular rays: bright sky seen through the canopy is smeared away from the sun's
// screen position, so shafts of light appear between the trunks when riding sunward.
const RaysShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAmount: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: GradeShader.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSun;
    uniform float uAmount;
    uniform float uAspect;
    varying vec2 vUv;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      if (uAmount <= 0.001) { gl_FragColor = vec4(base, 1.0); return; }
      vec2 delta = (uSun - vUv);
      float dist = length(delta * vec2(uAspect, 1.0));
      delta *= min(1.0, 0.85 / max(dist, 1e-3)) / float(RAY_SAMPLES);
      vec2 uv = vUv + delta * hash(gl_FragCoord.xy);
      vec3 acc = vec3(0.0);
      float w = 1.0;
      for (int i = 0; i < RAY_SAMPLES; i++) {
        vec3 s = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
        float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
        // only very bright pixels (sun glow / lit sky) feed the shafts
        acc += s * smoothstep(1.15, 2.6, l) * w * step(0.0, uv.y) * step(uv.y, 1.0) * step(0.0, uv.x) * step(uv.x, 1.0);
        w *= 0.955;
        uv += delta;
      }
      acc /= float(RAY_SAMPLES);
      gl_FragColor = vec4(base + acc * uAmount * vec3(1.0, 0.9, 0.72), 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.msaa });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality.rays) {
      const shader = { ...RaysShader, defines: { RAY_SAMPLES: quality.rays } };
      this.rays = new ShaderPass(shader);
      this.composer.addPass(this.rays);
      this.camera = camera;
      this._v = new THREE.Vector3();
      this._f = new THREE.Vector3();
    }
    if (quality.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.7, 0.92);
      this.composer.addPass(this.bloom);
    }
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }
  setSize(w, h, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }
  render(dt, speedFactor) {
    this.grade.uniforms.uSpeed.value = speedFactor;
    if (this.rays) {
      const cam = this.camera;
      const u = this.rays.uniforms;
      cam.getWorldDirection(this._f);
      const facing = this._f.dot(sunDir);
      // project a point far along the sun direction
      this._v.copy(cam.position).addScaledVector(sunDir, 1000).project(cam);
      u.uSun.value.set(this._v.x * 0.5 + 0.5, this._v.y * 0.5 + 0.5);
      u.uAspect.value = cam.aspect;
      u.uAmount.value = facing > 0.05 ? Math.min(1, (facing - 0.05) * 2.2) * 1.5 : 0;
    }
    this.composer.render(dt);
  }
}
