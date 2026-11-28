import test from 'node:test';
import assert from 'node:assert/strict';
import { Ragdoll, JOINTS } from '../src/rider/ragdoll.js';
import { groundHeight, trailX, trailHeading } from '../src/world/land.js';

// A standing rider in the board frame (+z nose, +x left), feet apart along the board.
const POSE = { pelvis: [0, 1.15, 0], chest: [-0.05, 1.45, 0.02], neck: [-0.08, 1.66, 0.03], head: [-0.09, 1.81, 0.04], shL: [-0.08, 1.58, 0.2], shR: [-0.08, 1.58, -0.15], elL: [-0.15, 1.32, 0.3], elR: [-0.15, 1.32, -0.25], haL: [-0.3, 1.12, 0.35], haR: [-0.3, 1.12, -0.3], hipL: [0, 1.12, 0.1], hipR: [0, 1.12, -0.1], kneeL: [-0.15, 0.72, 0.2], kneeR: [-0.15, 0.72, -0.2], ankL: [0, 0.3, 0.245], ankR: [0, 0.3, -0.245], toeL: [-0.2, 0.3, 0.3], toeR: [-0.2, 0.3, -0.27] };
const BONES = [['shL', 'elL'], ['elL', 'haL'], ['hipL', 'kneeL'], ['kneeL', 'ankL'], ['hipR', 'kneeR'], ['pelvis', 'chest'], ['neck', 'head']];
const FEET = new Set(['ankL', 'ankR', 'toeL', 'toeR']);

/** Throw a rider at `speed` m/s along the trail; the feet keep only `feetKeep` of it. */
function wipeOut(speed, feetKeep, colliders = null, s0 = 1650) {
  const yaw = trailHeading(s0);
  const sn = Math.sin(yaw);
  const cs = Math.cos(yaw);
  const ox = trailX(s0);
  const oy = groundHeight(ox, s0);
  const rag = new Ragdoll();
  rag.start(
    (n, o) => {
      const [x, y, z] = POSE[n];
      o.x = ox + x * cs + z * sn;
      o.y = oy + y;
      o.z = s0 - x * sn + z * cs;
    },
    (n, o) => {
      const k = (FEET.has(n) ? feetKeep : 1) * speed;
      o.x = sn * k;
      o.y = 0;
      o.z = cs * k;
    },
  );
  const dist = (a, b) => {
    const A = rag.get(a, {});
    const B = rag.get(b, {});
    return Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
  };
  const rest = BONES.map(([a, b]) => dist(a, b));
  const r = { rag, maxStretch: 0, minClearance: Infinity, settledAt: null, ox, oz: s0 };
  for (let t = 0; t < 7; t += 1 / 60) {
    rag.step(1 / 60, colliders);
    BONES.forEach(([a, b], i) => (r.maxStretch = Math.max(r.maxStretch, Math.abs(dist(a, b) / rest[i] - 1))));
    for (const n of JOINTS) {
      const p = rag.get(n, {});
      assert.ok(Number.isFinite(p.x + p.y + p.z), `${n} went non-finite at t=${t.toFixed(2)}`);
      r.minClearance = Math.min(r.minClearance, p.y - groundHeight(p.x, p.z));
    }
    if (r.settledAt === null && t > 0.3 && rag.energy < 0.06) r.settledAt = t;
  }
  return r;
}

for (const [label, speed, feetKeep] of [['nosedive at 23 mph', 10.3, 0.12], ['nosedive at 12 mph', 5.4, 0.12], ['falling over at a standstill', 0, 1]]) {
  test(`ragdoll: ${label} holds together and comes to rest on the ground`, () => {
    const r = wipeOut(speed, feetKeep);
    assert.ok(r.maxStretch < 0.05, `bones stretched ${(r.maxStretch * 100).toFixed(1)}%`);
    assert.ok(r.minClearance > -0.01, `sank ${(-r.minClearance * 100).toFixed(1)} cm into the ground`);
    assert.ok(r.settledAt !== null && r.settledAt < 6, `settled at ${r.settledAt}`);
    const pelvis = r.rag.get('pelvis', {});
    assert.ok(pelvis.y - groundHeight(pelvis.x, pelvis.z) < 0.4, 'ends up lying down');
    const slid = Math.hypot(pelvis.x - r.ox, pelvis.z - r.oz);
    assert.ok(slid < 4 + speed * 2.2, `slid ${slid.toFixed(1)} m`);
  });
}

test('ragdoll: a trunk stops the body', () => {
  const s0 = 1650;
  const yaw = trailHeading(s0);
  // a 0.4 m trunk 3 m down the trail
  const tx = trailX(s0) + Math.sin(yaw) * 3;
  const tz = s0 + Math.cos(yaw) * 3;
  const trunk = {
    collide(x, z, radius, out) {
      const dx = x - tx;
      const dz = z - tz;
      const d = Math.hypot(dx, dz) || 1e-4;
      if (d >= 0.4 + radius) return null;
      return Object.assign(out, { nx: dx / d, nz: dz / d, depth: 0.4 + radius - d });
    },
  };
  const free = wipeOut(8, 0.2);
  const blocked = wipeOut(8, 0.2, [trunk]);
  const travelled = (r) => {
    const p = r.rag.get('pelvis', {});
    return Math.hypot(p.x - r.ox, p.z - r.oz);
  };
  assert.ok(travelled(blocked) < travelled(free) - 1, `free ${travelled(free).toFixed(1)} m, blocked ${travelled(blocked).toFixed(1)} m`);
});
