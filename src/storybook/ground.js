// The storybook's ground (docs/features/style-storybook.md): the same land (world/terrain.js builds the
// tiles from land.js, as ever) painted in flat washes instead of photographs. Forest floor is a rust
// wash, leaf litter ochre, clearings two greens, and the tread a pale sand ribbon with a drawn line
// along each edge. Where two washes meet, pigment gathers in a darker rim, as wet paint dries.
// One small noise texture read three times; no ground photographs are downloaded at all.
//
// It reads the tiles' own attributes (aLand: tread distance, openness, biome, signed distance;
// aBerm: berm, burn, vista) exactly as world/terrain.js does, so everything the default ground says
// (where the tread is, a berm's wall and lip, a burn, a Sidewinder's granite, a vista's valley, a long
// view's far tread) is said here too.

import * as THREE from 'three';
import { TRAIL_HALF_WIDTH } from '../world/land.js';
import { makeNoiseTexture, DAPPLE_DEEPEN, LOW_SUN, shared, sunDir, glv } from '../world/env.js';
import { STYLE } from '../timeofday.js';
import { hex } from './paint.js';

const v3 = (c) => `vec3(${c[0].toFixed(4)}, ${c[1].toFixed(4)}, ${c[2].toFixed(4)})`;
// (display colours, as painted; the light multiplies them)
export const GROUND = {
  rust: hex('#b98263'),
  rustDark: hex('#9c6a5c'),
  ochre: hex('#cba861'),
  ochreDark: hex('#b08c58'),
  grass: hex('#8fbf55'),
  grassLight: hex('#b5cf63'),
  grassDark: hex('#6fa652'),
  sand: hex('#e6c996'),
  sandLight: hex('#f3dcae'),
  sandDark: hex('#b9925f'),
  granite: hex('#d2ccc6'),
  char: hex('#6a6070'),
  ash: hex('#c2bcc4'),
};

export function storybookTerrainMaterial(quality) {
  const noiseTex = makeNoiseTexture(256);
  const mat = new THREE.MeshLambertMaterial();
  const G = GROUND;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tNoise = { value: noiseTex };
    shader.uniforms.uFar = shared.uFar;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aLand;\nattribute vec4 aBerm;\nvarying vec4 vLand;\nvarying vec4 vBerm;\nvarying vec3 vOwN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLand = aLand;\nvBerm = aBerm;\nvOwN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
uniform sampler2D tNoise;
uniform float uFar;
varying vec4 vLand; // x: how far from the tread; y: openness; z: biome; w: x signed across the plain trail
varying vec4 vBerm; // x, y: a berm; z: how burnt; w: a vista's open valley
varying vec3 vOwN;
// the rim of a wash: 1 where a mask crosses its threshold, falling off either side
float owRimOf(float m, float at, float w) { return 1.0 - smoothstep(0.0, w, abs(m - at)); }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
  {
    vec2 wxz = vWPos.xz;
    vec4 nzL = texture2D(tNoise, wxz * 0.012);
    vec4 nzM = texture2D(tNoise, wxz * 0.07);
    vec4 nzS = texture2D(tNoise, wxz * 0.61);
    float owFar = distance(vWPos, cameraPosition);
    float owNear = 1.0 - smoothstep(35.0, 80.0, owFar); // drawn lines and rims are for near ground: far off they would shimmer

    // --- where the tread is (as world/terrain.js): a hand-drawn edge, wandering a little
    float td = mix(abs(vLand.w), abs(vLand.x), smoothstep(4.5, 6.5, abs(vLand.x)));
    float edge = ${TRAIL_HALF_WIDTH.toFixed(2)} + (nzM.g - 0.5) * 0.34 + (nzS.r - 0.5) * 0.12;
    float owVista = vBerm.w;
    float owLong = uFar * smoothstep(300.0, 450.0, owFar);
    owVista = max(owVista, owLong);
    if (owVista > 0.0) edge += owVista * (0.9 * smoothstep(150.0, 450.0, owFar) + uFar * min(2.2, 0.0026 * max(owFar - 400.0, 0.0)));
    float soft = 0.04 + 0.3 * (1.0 - owNear);
    float tread = 1.0 - smoothstep(edge - soft, edge + soft, td);
    float wall = smoothstep(0.03, 0.13, vBerm.y + (nzS.r - 0.5) * 0.04);
    float lip = wall * (1.0 - smoothstep(0.04, 0.2, abs(vBerm.x - 1.0)));
    float ribbon = tread;
    tread = max(tread, wall);

    // --- the washes off the tread: rust forest floor, ochre litter, green clearings
    float verge = (1.0 - smoothstep(1.0, 4.0, td)) * 0.22;
    float gv = nzM.g * 0.5 + nzL.r * 0.4 + nzS.g * 0.06 + vLand.y * 0.55 - 0.06 + verge;
    float grassy = max(smoothstep(0.5, 0.53, gv), owLong);
    float lv = vLand.z + (nzM.b - 0.5) * 0.5 + (nzS.b - 0.5) * 0.06;
    float leafy = smoothstep(0.2, 0.24, lv);
    float pm = nzM.r * 0.7 + nzL.b * 0.3; // patches inside a wash
    vec3 cFloor = mix(mix(${v3(G.rust)}, ${v3(G.rustDark)}, smoothstep(0.5, 0.53, pm)), mix(${v3(G.ochre)}, ${v3(G.ochreDark)}, smoothstep(0.47, 0.5, pm)), leafy);
    float gm = nzM.a * 0.6 + nzL.g * 0.4;
    vec3 cGrass = mix(${v3(G.grassDark)}, mix(${v3(G.grass)}, ${v3(G.grassLight)}, smoothstep(0.56, 0.59, gm)), smoothstep(0.4, 0.43, gm));
    vec3 col = mix(cFloor, cGrass, grassy);
    // pigment gathers in the rims where washes meet
    float rim = max(owRimOf(gv, 0.515, 0.03) * (1.0 - owLong), max(owRimOf(lv, 0.22, 0.03) * (1.0 - grassy), max(owRimOf(pm, 0.5, 0.02) * (1.0 - grassy), owRimOf(gm, 0.415, 0.02) * grassy) * 0.6));
    col *= 1.0 - 0.2 * rim * owNear;
    // strokes of grass drawn on the green: short dashes, fixed in the world
    float tick = step(0.78, texture2D(tNoise, wxz * vec2(1.9, 0.33)).g) * grassy * owNear * (1.0 - tread);
    col = mix(col, ${v3(G.grassDark)} * 0.82, tick * 0.5);

    // a Sidewinder's hillside: pale decomposed granite
    float granite = smoothstep(-1.3, -2.6, vLand.z);
    col = mix(col, mix(${v3(G.granite)}, ${v3(G.granite)} * 0.84, smoothstep(0.5, 0.53, pm)), granite * 0.8);
    // a burnt forest: char, with drifts of pale ash, a ragged edge
    float owBurn = smoothstep(0.45, 0.5, vBerm.z * 1.4 - 0.25 + (nzM.g - 0.5) * 0.5);
    col = mix(col, mix(${v3(G.char)}, ${v3(G.ash)}, smoothstep(0.66, 0.7, nzM.b * 0.65 + nzS.r * 0.3 + nzL.g * 0.2)), owBurn);
    // a vista's valley: an evener, fresher green
    owNoCanopy = owVista;
    if (owVista > 0.0) {
      col = mix(col, mix(${v3(G.grass)}, ${v3(G.grassLight)}, smoothstep(0.5, 0.53, gm)), owVista * grassy * 0.85);
      if (uFar > 0.0) {
        float owLean = clamp(dot(normalize(vOwN), ${glv(sunDir)}) - ${sunDir.y.toFixed(5)}, -0.15, 0.15);
        col *= 1.0 + uFar * owVista * 2.2 * owLean;
      }
    }

    // --- the tread: pale sand, paler where it is worn, a berm's wall a shade darker with a pale lip,
    // and a drawn line along each edge
    float worn = ribbon * (1.0 - smoothstep(0.0, 0.5, td));
    vec3 cTread = mix(${v3(G.sand)}, ${v3(G.sandLight)}, max(smoothstep(0.3, 0.33, worn + (nzM.a - 0.5) * 0.5), lip));
    cTread = mix(cTread, ${v3(G.sandDark)}, wall * (1.0 - ribbon) * (1.0 - lip) * 0.28);
    cTread = mix(cTread, cTread * 0.9, smoothstep(0.6, 0.63, nzM.b) * (1.0 - lip)); // a patch of damp here and there
    cTread *= 1.0 + 0.1 * vBerm.z + 0.14 * owVista + 0.3 * uFar * owVista * smoothstep(200.0, 600.0, owFar);
    col = mix(col, cTread, tread);
    float line = owRimOf(td, edge, 0.085) * (1.0 - wall) * owNear;
    col = mix(col, ${v3(G.sandDark)} * 0.62, line * 0.75);
    // the shoulder beside it: a little shade of the wash, so the ribbon stands out
    col *= 1.0 - 0.1 * smoothstep(edge, edge + 0.3, td) * (1.0 - smoothstep(edge + 0.5, edge + 1.6, td)) * (1.0 - wall);

    // paper tooth in the pigment
    col *= 1.0 + ${(STYLE.mottle[1] * 1.6).toFixed(3)} * (nzM.a * 0.6 + nzS.b * 0.4 - 0.5);
    diffuseColor.rgb *= col * 0.62; // (the washes are named as they should look lit; this is the paint's own albedo)
    owWash = 0.0; // plain Lambert on the ground (env.js owBandNL)${DAPPLE_DEEPEN > 0 ? '\n    owOpen = vLand.y;' : ''}${LOW_SUN ? '\n    owGround = 1.0;\n    owRim = 0.0;' : ''}
  }
`,
      );
  };
  mat.defines = { OW_NO_MOTTLE: '' };
  mat.customProgramCacheKey = () => 'sb-terrain';
  return mat;
}
