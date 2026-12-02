// PURE: rule checks over a section document. Imports ../src/world/land.js and ./world.js (read only).
// Returns [{ severity: 'error'|'warn', featureId, rule, message }].
// Every threshold is exported as a named constant citing its game source (or marked TODO verify against land.js).

import {
  FLOW_BERM,
  FLOW_RADIUS,
  HAIRPIN_RADIUS,
  LANDMARK_CLEAR,
  SIGN_LEAD,
  SIGN_RADIUS,
} from '../src/world/land.js';
import { JUMP_IN } from '../src/world/bermjumps.js';
import {
  realFeatures,
  trailLength,
} from './world.js';
import { createShaper } from './shaper.js';

// --- Exported thresholds -----------------------------------------------------------------

// Imported directly from src/world/land.js and src/world/bermjumps.js:
export { LANDMARK_CLEAR, FLOW_RADIUS, HAIRPIN_RADIUS, SIGN_RADIUS, SIGN_LEAD, FLOW_BERM, JUMP_IN };

// src/world/land.js:4565 (non-exported const BERM_RAMP_MIN = 9): minimum metres of trail over which a berm grows.
export const BERM_RAMP_MIN = 9;

// src/world/land.js:4566 (non-exported const BERM_RATE = 0.97 / 9): max berm rise per metre of trail.
export const BERM_RATE = 0.97 / 9;

// CLAUDE.md "Mountains": worst terraced mountain tread grade is 14.3% (nominal MTN_GRADE = 0.115 in src/world/land.js:66).
export const MTN_GRADE_MAX = 0.143;

// Minimum trail metres inside zone.a and zone.b so features ease cleanly before zone ends.
// TODO verify against land.js (FLOW_HOLD = 14 m in docs/features/flow-section.md, SLOW_TAIL = 12 m in slowplan.js:56).
export const ZONE_END_MARGIN = 15;

// Minimum trail metres between two authored features.
// TODO verify against land.js (game enforces per-kind spacing rather than one universal constant).
export const MIN_FEATURE_SPACING = 6;

// Z padding (m) around a real game feature's footprint when checking overlap.
// TODO verify against land.js
export const REAL_OVERLAP_PAD = 2;

// Skills features stand ON the centre line (CLAUDE.md "Trail skills features").
// TODO verify against land.js
export const SKILL_CENTER_MAX_OFFSET = 0.25;

// Drop height upper warning bound (src/world/land.js:3292 DROP_HEIGHT = 0.8 m; editor allows up to 1.2 m).
// TODO verify against land.js
export const DROP_HEIGHT_MAX = 1.2;

// Real feature kinds whose physical tread/earthwork footprint conflicts with authored features.
const BLOCKING_REAL_KINDS = new Set([
  'berm',
  'drop',
  'steep',
  'long',
  'hill',
  'ruts',
  'bridge',
  'longbridge',
  'skill',
  'beam',
  'pump',
  'flow',
  'bermjump',
  'boulders',
  'split',
  'ford',
  'cabin',
  'lake',
]);

const SKILL_KINDS = new Set(['seesaw', 'beam', 'log']);

function featureFootprint(f) {
  if (f.kind === 'berm') {
    const half = (typeof f.length === 'number' ? f.length : 28) * 0.5;
    return [f.s - half, f.s + half];
  }
  if (f.kind === 'ruts') {
    const half = (typeof f.length === 'number' ? f.length : 25) * 0.5;
    return [f.s - half, f.s + half];
  }
  if (SKILL_KINDS.has(f.kind)) {
    const half = (typeof f.length === 'number' ? f.length : 6) * 0.5;
    return [f.s - half, f.s + half];
  }
  return [f.s - 1, f.s + 1];
}

export const RULES = [
  {
    id: 'outside-zone',
    severity: 'error',
    check(doc) {
      const issues = [];
      const { a, b } = doc.zone;
      for (const f of doc.features) {
        if (f.s < a || f.s > b) {
          issues.push({
            severity: 'error',
            featureId: f.id,
            rule: 'outside-zone',
            message: `${f.id} (${f.kind}) at z=${f.s} lies outside zone [${a}, ${b}]`,
          });
        }
      }
      for (const [key, label] of [
        ['curve', 'curve point'],
        ['height', 'height point'],
        ['terrain', 'terrain hill'],
      ]) {
        for (const p of doc[key] ?? []) {
          if (p.s <= a || p.s >= b) {
            issues.push({
              severity: 'error',
              featureId: p.id,
              rule: 'outside-zone',
              message: `${p.id} (${label}) at z=${p.s} must lie strictly inside zone (${a}, ${b})`,
            });
          }
        }
      }
      return issues;
    },
  },
  {
    id: 'near-zone-end',
    severity: 'warn',
    check(doc) {
      const issues = [];
      const { a, b } = doc.zone;
      for (const f of doc.features) {
        if (f.s < a || f.s > b) continue;
        const dStart = trailLength(a, f.s);
        const dEnd = trailLength(f.s, b);
        // Entry signs stand just inside zone.a (e.g. FLOW_SIGN_IN = 4 m), so only check zone end for signs.
        if (f.kind !== 'sign' && dStart < ZONE_END_MARGIN) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            rule: 'near-zone-end',
            message: `${f.id} (${f.kind}) is ${dStart.toFixed(1)} m of trail from zone start (recommend >= ${ZONE_END_MARGIN} m)`,
          });
        }
        if (dEnd < ZONE_END_MARGIN) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            rule: 'near-zone-end',
            message: `${f.id} (${f.kind}) is ${dEnd.toFixed(1)} m of trail from zone end (recommend >= ${ZONE_END_MARGIN} m)`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'feature-spacing',
    severity: 'warn',
    check(doc) {
      const issues = [];
      const sorted = [...doc.features].sort((p, q) => p.s - q.s);
      for (let i = 0; i < sorted.length - 1; i++) {
        const f1 = sorted[i];
        const f2 = sorted[i + 1];
        const dist = trailLength(f1.s, f2.s);
        if (dist < MIN_FEATURE_SPACING) {
          issues.push({
            severity: 'warn',
            featureId: f2.id,
            rule: 'feature-spacing',
            message: `${f2.id} (${f2.kind}) is only ${dist.toFixed(1)} m of trail after ${f1.id} (${f1.kind}) (min ${MIN_FEATURE_SPACING} m)`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'real-overlap',
    severity: 'warn',
    check(doc, ctx) {
      const issues = [];
      const blocking = ctx.real.filter((r) => BLOCKING_REAL_KINDS.has(r.kind));
      for (const f of doc.features) {
        const [f0, f1] = featureFootprint(f);
        for (const r of blocking) {
          if (f1 >= r.s0 - REAL_OVERLAP_PAD && f0 <= r.s1 + REAL_OVERLAP_PAD) {
            issues.push({
              severity: 'warn',
              featureId: f.id,
              rule: 'real-overlap',
              message: `${f.id} (${f.kind} @ z=${f.s}) overlaps real ${r.label} (z=${r.s0.toFixed(0)}..${r.s1.toFixed(0)})`,
            });
            break; // one real-overlap warning per feature keeps the list readable
          }
        }
      }
      return issues;
    },
  },
  {
    id: 'berm-limits',
    severity: 'error',
    check(doc) {
      const issues = [];
      for (const f of doc.features) {
        if (f.kind !== 'berm') continue;
        const h = typeof f.height === 'number' ? f.height : 1.0;
        const len = typeof f.length === 'number' ? f.length : 28;
        if (h > FLOW_BERM) {
          issues.push({
            severity: 'error',
            featureId: f.id,
            rule: 'berm-limits',
            message: `${f.id} berm height ${h.toFixed(2)} m exceeds FLOW_BERM (${FLOW_BERM} m)`,
          });
        }
        const minRamp = Math.max(BERM_RAMP_MIN, h / BERM_RATE);
        const minTotal = minRamp * 2;
        if (len < minTotal - 1e-6) {
          issues.push({
            severity: 'error',
            featureId: f.id,
            rule: 'berm-limits',
            message: `${f.id} berm length ${len} m is too short for ${h.toFixed(2)} m height (needs >= ${minTotal.toFixed(1)} m for BERM_RATE & 9 m ramp)`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'solid-clearance',
    severity: 'error',
    check(doc) {
      const issues = [];
      for (const f of doc.features) {
        if (f.kind === 'boulder') {
          const off = Math.abs(typeof f.offset === 'number' ? f.offset : 3.2);
          if (off < JUMP_IN) {
            issues.push({
              severity: 'error',
              featureId: f.id,
              rule: 'solid-clearance',
              message: `${f.id} boulder offset ${off.toFixed(2)} m is inside JUMP_IN (${JUMP_IN} m) — blocks the tread`,
            });
          } else if (off < LANDMARK_CLEAR) {
            issues.push({
              severity: 'warn',
              featureId: f.id,
              rule: 'solid-clearance',
              message: `${f.id} boulder offset ${off.toFixed(2)} m is inside LANDMARK_CLEAR (${LANDMARK_CLEAR} m); only safe as a berm jump`,
            });
          }
        } else if (f.kind === 'sign') {
          const off = Math.abs(typeof f.offset === 'number' ? f.offset : 1.8);
          if (off < JUMP_IN) {
            issues.push({
              severity: 'error',
              featureId: f.id,
              rule: 'solid-clearance',
              message: `${f.id} sign post offset ${off.toFixed(2)} m is inside tread clearance (${JUMP_IN} m)`,
            });
          }
        }
      }
      return issues;
    },
  },
  {
    id: 'skill-centerline',
    severity: 'error',
    check(doc) {
      const issues = [];
      for (const f of doc.features) {
        if (!SKILL_KINDS.has(f.kind)) continue;
        if (typeof f.offset === 'number' && Math.abs(f.offset) > SKILL_CENTER_MAX_OFFSET) {
          issues.push({
            severity: 'error',
            featureId: f.id,
            rule: 'skill-centerline',
            message: `${f.id} (${f.kind}) has offset ${f.offset} m; skills features must stand on the centre line`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'drop-height',
    severity: 'warn',
    check(doc) {
      const issues = [];
      for (const f of doc.features) {
        if (f.kind !== 'drop') continue;
        const h = typeof f.height === 'number' ? f.height : 0.8;
        if (h > DROP_HEIGHT_MAX) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            rule: 'drop-height',
            message: `${f.id} drop height ${h.toFixed(2)} m exceeds recommended ${DROP_HEIGHT_MAX} m`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'steep-grade',
    severity: 'warn',
    check(doc, ctx) {
      const issues = [];
      const shaper = ctx.shaper;
      for (const f of doc.features) {
        if (f.kind === 'sign') continue;
        const ds = 2;
        const run = shaper.lengthBetween(f.s - ds, f.s + ds);
        if (run <= 0) continue;
        const grade = Math.abs((shaper.heightAt(f.s + ds) - shaper.heightAt(f.s - ds)) / run);
        if (grade > MTN_GRADE_MAX) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            rule: 'steep-grade',
            message: `${f.id} (${f.kind}) sits on ${(grade * 100).toFixed(1)}% tread grade (exceeds MTN_GRADE ${(MTN_GRADE_MAX * 100).toFixed(1)}%)`,
          });
        }
      }
      // If the user shaped the trail height (or placed a mound on the tread), check shaped tread grade across the zone.
      if (shaper.hasHeight || shaper.hasMounds) {
        const { a, b } = doc.zone;
        let worstGrade = 0;
        let worstS = a;
        for (let s = a + 2; s <= b - 2; s += 2) {
          const run = shaper.lengthBetween(s - 2, s + 2);
          if (run <= 0) continue;
          const g = Math.abs((shaper.heightAt(s + 2) - shaper.heightAt(s - 2)) / run);
          const baseRun = trailLength(s - 2, s + 2);
          const baseG = baseRun > 0 ? Math.abs((shaper.centreLineAt(s - 2, s + 2, 4)[1].baseH - shaper.centreLineAt(s - 2, s + 2, 4)[0].baseH) / baseRun) : 0;
          // Only warn when shaping increased the grade past MTN_GRADE_MAX.
          if (g > MTN_GRADE_MAX && g > baseG + 0.005 && g > worstGrade) {
            worstGrade = g;
            worstS = s;
          }
        }
        if (worstGrade > MTN_GRADE_MAX) {
          issues.push({
            severity: 'warn',
            featureId: null,
            rule: 'steep-grade',
            message: `Shaped trail reaches ${(worstGrade * 100).toFixed(1)}% grade near z=${worstS.toFixed(0)} (exceeds MTN_GRADE ${(MTN_GRADE_MAX * 100).toFixed(1)}%)`,
          });
        }
      }
      return issues;
    },
  },
  {
    id: 'sharp-bend-unsigned',
    severity: 'warn',
    check(doc, ctx) {
      const issues = [];
      const { a, b } = doc.zone;
      const shaper = ctx.shaper;
      const realSigns = ctx.real.filter((r) => r.kind === 'sign').map((r) => r.s);
      const mySigns = doc.features.filter((f) => f.kind === 'sign').map((f) => f.s);
      const allSigns = [...realSigns, ...mySigns];

      // Group contiguous tight-bend samples (R < FLOW_RADIUS = 17.6 m) into distinct corners.
      let inBend = false;
      let bendStart = 0;
      let tightestR = Infinity;
      const bends = [];
      for (let s = a; s <= b; s += 2) {
        const k = shaper.curvatureAt(s);
        const r = k > 1e-6 ? 1 / k : Infinity;
        if (r < FLOW_RADIUS) {
          if (!inBend) {
            inBend = true;
            bendStart = s;
            tightestR = r;
          } else if (r < tightestR) {
            tightestR = r;
          }
        } else if (inBend) {
          bends.push({ s0: bendStart, r: tightestR });
          inBend = false;
        }
      }
      if (inBend) bends.push({ s0: bendStart, r: tightestR });

      for (const bend of bends) {
        const signed = allSigns.some((gs) => gs < bend.s0 && shaper.lengthBetween(gs, bend.s0) <= SIGN_LEAD + 25);
        if (!signed) {
          const isHairpin = bend.r < HAIRPIN_RADIUS;
          issues.push({
            severity: 'warn',
            featureId: null,
            rule: 'sharp-bend-unsigned',
            message: `Unsigned ${isHairpin ? 'hairpin' : 'bend'} at z=${bend.s0.toFixed(0)} (R=${bend.r.toFixed(1)} m < FLOW_RADIUS ${FLOW_RADIUS} m); consider placing a sign ~${SIGN_LEAD} m ahead`,
          });
        }
      }
      return issues;
    },
  },
];

/**
 * Validate a section document against all rules.
 * Returns [{ severity: 'error'|'warn', featureId, rule, message }].
 */
export function validate(doc) {
  const { a, b } = doc.zone;
  // Query a modest margin beyond the zone so real signs/features near the ends are included.
  const real = realFeatures(Math.max(0, a - 60), b + 60);
  const shaper = createShaper(doc);
  const ctx = { real, shaper };
  const issues = [];
  for (const rule of RULES) {
    issues.push(...rule.check(doc, ctx));
  }
  return issues;
}
