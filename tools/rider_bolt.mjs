// "Bolt": a friendly trail robot, from Mixamo's X Bot (examples/models/gltf/Xbot.glb in the
// three.js repository). Used by tools/build_riders.mjs.
//
// The source is two meshes with plain colour factors and no textures: the shell
// (Beta_Surface) and the joints between its plates (Beta_Joints), 49k triangles in all,
// more than any other rider. This cuts it to about 20k triangles (meshoptimizer), paints the shell glossy white,
// makes the joints glow electric blue and puts a glowing visor across the face, so it reads
// as a robot at a glance, even from behind and far down the trail.
import { MeshoptSimplifier } from 'meshoptimizer';
import { simplify, weld } from '@gltf-transform/functions';
import { kit, grid, merge, srgb } from './rider_kit.mjs';

export async function restyleAsBolt(doc) {
  const K = kit(doc);
  await MeshoptSimplifier.ready;
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.4, error: 0.0015 }));

  // white shell, a little sheen
  K.primOf('Beta_Surface').getMaterial().setBaseColorFactor([...srgb(0.9, 0.91, 0.93), 1]).setMetallicFactor(0).setRoughnessFactor(0.35);
  // glowing blue joints
  K.primOf('Beta_Joints').getMaterial().setBaseColorFactor([...srgb(0.1, 0.45, 0.95), 1]).setMetallicFactor(0).setRoughnessFactor(0.5).setEmissiveFactor(srgb(0.05, 0.35, 0.9));

  // a visor: a curved glowing band across the front of the head
  // It follows the shell: at each point, 6 mm out from the shell around it.
  const head = K.jointBox('Beta_Surface', 'Head');
  const [cx, cy, cz] = head.centre;
  const shell = [];
  {
    const prim = K.primOf('Beta_Surface');
    const P = prim.getAttribute('POSITION').getArray();
    for (let i = 0; i < P.length; i += 3) {
      if (P[i + 1] < head.min[1] || P[i + 1] > head.max[1]) continue;
      shell.push([Math.atan2(P[i] - cx, P[i + 2] - cz), P[i + 1], Math.hypot(P[i] - cx, P[i + 2] - cz)]);
    }
  }
  const radius = (phi, y) => {
    let sw = 0;
    let sr = 0;
    for (const [a, h, d] of shell) {
      if (Math.abs(a - phi) > 0.4 || Math.abs(h - y) > 0.04) continue;
      const w = Math.exp(-(((a - phi) / 0.12) ** 2) - ((h - y) / 0.012) ** 2);
      sw += w;
      sr += w * d;
    }
    return sr / sw + 0.006;
  };
  const vy = cy + (head.max[1] - head.min[1]) * 0.06; // eye height
  const half = 0.024;
  const visor = grid(3, 24, (u, v) => {
    const phi = (u - 0.5) * 2.4; // about 70 degrees either side of straight ahead
    const y = vy + half - v * 2 * half * (1 - 0.3 * Math.abs(u - 0.5));
    const r = radius(phi, y);
    return [cx + r * Math.sin(phi), y, cz + r * Math.cos(phi)];
  });
  K.addRigid('Visor', merge([visor]), K.material('visor', [0.05, 0.12, 0.2], { rough: 0.2, emissive: [0.2, 0.85, 1.0] }), 'Head', 'Beta_Surface');
}
