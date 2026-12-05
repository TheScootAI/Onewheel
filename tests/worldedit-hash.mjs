// The pump circuits' world, as hashes (tests/worldedit.test.mjs pins the un-edited world with these):
//   node tests/worldedit-hash.mjs [section.json] [--late] [--json]
// groundHeight (and its out record), surfaceHeight, treeDensity, openness, dirtDistance and pumpCircuitAt on a
// 0.5 m grid over each of the seven circuits' reach (z 0 to 31200), and every circuit record's own numbers.
// With a section it is laid first; --late samples once before laying it (the order must not matter).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as L from '../src/world/land.js';

export const Z_END = 31200;
const RECORD = ['x', 'z', 'tx', 'tz', 'nx', 'nz', 'sJ', 'xJ', 'zJ', 'side', 'level', 'cut', 'qx', 'qz', 'reach', 'lap', 'wait'];

/** { ground, records, circuits }: hex digests over the base pump tracks' circuits (as the world reads them now). */
export function pumpHashes({ base = false, step = 0.5 } = {}) {
  const f = new Float64Array(1);
  const g = createHash('sha256');
  const put = (v) => {
    f[0] = v;
    g.update(new Uint8Array(f.buffer));
  };
  const name = (k) => (base ? 'base' + k[0].toUpperCase() + k.slice(1) : k);
  const pumps = (base ? L.baseTrailPumps : L.trailPumps)(0, Z_END);
  const recs = createHash('sha256');
  const o = {};
  const so = {};
  const nt = {};
  for (const p of pumps) {
    const c = p.circuit;
    if (!c) continue;
    recs.update(JSON.stringify(RECORD.map((k) => c[k])));
    for (let t = 0; t < c.lap; t += 0.7) {
      L.circuitPoint(c, t, so);
      L.circuitNearest(c, so.x + 0.3, so.z - 0.2, nt);
      recs.update(JSON.stringify([so.x, so.z, so.yaw, nt.t, nt.d]));
    }
    const R = c.reach;
    for (let x = c.x - R; x <= c.x + R; x += step) {
      for (let z = c.z - R; z <= c.z + R; z += step) {
        put(L[name('groundHeight')](x, z, o));
        put(o.d);
        put(o.t);
        put(o.q);
        put(o.b);
        put(L[name('surfaceHeight')](x, z, so));
        put(L[name('treeDensity')](x, z));
        put(L[name('openness')](x, z));
        L[name('nearestTrail')](x, z, nt);
        put(L[name('dirtDistance')](x, z, nt));
        put((base ? L.basePumpCircuitAt : L.pumpCircuitAt)(x, z, 4) ? 1 : 0);
      }
    }
  }
  return { ground: g.digest('hex'), records: recs.digest('hex'), circuits: pumps.filter((p) => p.circuit).length };
}

if (process.argv[1] && process.argv[1].endsWith('worldedit-hash.mjs')) {
  const file = process.argv.slice(2).find((q) => !q.startsWith('--'));
  if (file && process.argv.includes('--late')) pumpHashes({ step: 2 });
  if (file) L.setSection(fs.readFileSync(file, 'utf8'));
  const out = { edited: pumpHashes(), base: file ? pumpHashes({ base: true }) : null };
  console.log(JSON.stringify(out));
}
