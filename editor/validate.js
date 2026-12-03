// PURE: rule checks over a section document. Imports real game thresholds and sectionRidable()
// from ../src/world/sections.js, ../src/world/land.js, ../src/world/sectioncheck.js, and ../src/rider/physics.js.
// Returns [{ severity: 'error'|'warn', featureId, s?, rule, message, source? }].

import {
  SECTION_DRAFT_KEY,
  SECTION_MARGIN,
  SECTION_START,
  SECTION_ZONE,
} from '../src/world/sections.js';
import {
  FLOW_BERM,
  FLOW_RADIUS,
  HAIRPIN_RADIUS,
  LANDMARK_CLEAR,
  SECTION_BUILDS,
  SECTION_UNBUILT,
  SIGN_LEAD,
  SIGN_RADIUS,
} from '../src/world/land.js';
import { STEP_MAX } from '../src/rider/physics.js';
import {
  SECTION_GRADE_MAX,
  SECTION_GRADE_WARN,
  SECTION_NARROW_MIN,
  SECTION_RADIUS_MIN,
  SECTION_SLANT_MAX,
  SECTION_TILT_MAX,
  sectionRidable,
} from '../src/world/sectioncheck.js';
import { JUMP_IN } from '../src/world/bermjumps.js';
import {
  realFeatures,
  trailLength,
} from './world.js';
import { createShaper } from './shaper.js';

// --- Exported thresholds (all sourced directly from game modules) ------------------------

export {
  SECTION_DRAFT_KEY,
  SECTION_MARGIN,
  SECTION_START,
  SECTION_ZONE,
  SECTION_BUILDS,
  SECTION_UNBUILT,
  FLOW_BERM,
  FLOW_RADIUS,
  HAIRPIN_RADIUS,
  LANDMARK_CLEAR,
  SIGN_LEAD,
  SIGN_RADIUS,
  STEP_MAX,
  SECTION_RADIUS_MIN,
  SECTION_GRADE_MAX,
  SECTION_GRADE_WARN,
  SECTION_SLANT_MAX,
  SECTION_NARROW_MIN,
  SECTION_TILT_MAX,
  JUMP_IN,
};

// Derived directly from src/world/land.js SECTION_BUILDS:
export const BERM_RAMP_MIN = SECTION_BUILDS.berm.ramp; // 9 m
export const BERM_RATE = SECTION_BUILDS.berm.rate; // 0.97 / 9
export const DROP_HEIGHT = SECTION_BUILDS.drop.height[1]; // 0.8 m (game clamps drop.height here)
export const DROP_LIP = SECTION_BUILDS.drop.climb + SECTION_BUILDS.drop.level; // 33 m
export const KICKER_LENGTH = SECTION_BUILDS.kicker.length; // 4.6 m

// Compatibility aliases mapped to real game constants:
export const ZONE_END_MARGIN = SECTION_MARGIN; // 15 m (src/world/sections.js SECTION_MARGIN)
export const MTN_GRADE_MAX = SECTION_GRADE_WARN; // 0.143 (src/world/sectioncheck.js SECTION_GRADE_WARN)
export const DROP_HEIGHT_MAX = DROP_HEIGHT; // 0.8 m (src/world/land.js SECTION_BUILDS.drop.height[1])
export const MIN_FEATURE_SPACING = KICKER_LENGTH; // 4.6 m (src/world/land.js SECTION_BUILDS.kicker.length)

// Editor-side advisory constants (exact placement rules are enforced by sectionRidable / setSection):
export const REAL_OVERLAP_PAD = 2; // m advisory z padding around real game feature footprints
export const SKILL_CENTER_MAX_OFFSET = 0.25; // m tolerance for centre-line skills features (CLAUDE.md)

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
    const half = SECTION_BUILDS[f.kind].L * 0.5; // (the game's own length: land.js SECTION_BUILDS)
    return [f.s - half, f.s + half];
  }
  return [f.s - 1, f.s + 1];
}

export const RULES = [
  {
    id: 'game-verdict',
    severity: 'error',
    check(doc, ctx) {
      const verdict = ctx.verdict;
      if (!verdict || !Array.isArray(verdict.reasons)) return [];
      return verdict.reasons.map((r) => ({
        severity: r.severity,
        featureId: r.id ?? null,
        s: Number.isFinite(r.s) ? r.s : null,
        rule: r.rule,
        message: r.message,
        source: 'game',
      }));
    },
  },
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
            s: f.s,
            rule: 'outside-zone',
            message: `${f.id} (${f.kind}) at z=${f.s} lies outside the zone [${a}, ${b}]: the game never lays it. Drag it inside (at least ${SECTION_MARGIN} m from each end), or select it and click "Extend the zone to include it"`,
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
              s: p.s,
              rule: 'outside-zone',
              message: `${p.id} (${label}) at z=${p.s} lies outside the zone (${a}, ${b}): drag it inside, or select it and click "Extend the zone to include it"`,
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
        // SECTION_MARGIN is measured in trail parameter z (src/world/sections.js).
        const dStart = f.s - a;
        const dEnd = b - f.s;
        if (f.kind !== 'sign' && dStart < SECTION_MARGIN) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            s: f.s,
            rule: 'near-zone-end',
            message: `${f.id} (${f.kind}) is ${dStart.toFixed(1)} m from zone start (game requires >= ${SECTION_MARGIN} m)`,
          });
        }
        if (dEnd < SECTION_MARGIN) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            s: f.s,
            rule: 'near-zone-end',
            message: `${f.id} (${f.kind}) is ${dEnd.toFixed(1)} m from zone end (game requires >= ${SECTION_MARGIN} m)`,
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
            s: f2.s,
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
              s: f.s,
              rule: 'real-overlap',
              message: `${f.id} (${f.kind} @ z=${f.s}) overlaps real ${r.label} (z=${r.s0.toFixed(0)}..${r.s1.toFixed(0)})`,
            });
            break;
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
            s: f.s,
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
            s: f.s,
            rule: 'berm-limits',
            message: `${f.id} berm length ${len} m is too short for ${h.toFixed(2)} m height (needs >= ${minTotal.toFixed(1)} m for BERM_RATE & ${BERM_RAMP_MIN} m ramp)`,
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
          // (the game's own rule, land.js setSection: a boulder may stand in the tread if it leaves a line past it)
          const B = SECTION_BUILDS.boulder;
          const off = Math.max(B.offset[0], Math.min(B.offset[1], Math.abs(typeof f.offset === 'number' ? f.offset : 3.2)));
          const r = Math.max(B.size[0], Math.min(B.size[1], typeof f.size === 'number' ? f.size : 0.7));
          const free = Math.max(B.reach - (off + r), off - r + B.reach);
          if (off - r < B.reach && free < B.line) {
            issues.push({
              severity: 'error',
              featureId: f.id,
              s: f.s,
              rule: 'solid-clearance',
              message: `${f.id} boulder blocks the tread: it leaves a line ${Math.max(0, free).toFixed(1)} m wide (a board needs ${B.line} m) — make it smaller or move it out`,
            });
          } else if (off - r < B.reach) {
            issues.push({
              severity: 'warn',
              featureId: f.id,
              s: f.s,
              rule: 'solid-clearance',
              message: `${f.id} boulder stands ${off - r < 0.8 ? 'in the tread' : 'at the edge of the tread'}: it is solid, and hitting it over about 5 mph is a fall (friends ride round)`,
            });
          }
        } else if (f.kind === 'sign') {
          const off = Math.abs(typeof f.offset === 'number' ? f.offset : 1.8);
          if (off < JUMP_IN) {
            issues.push({
              severity: 'error',
              featureId: f.id,
              s: f.s,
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
            s: f.s,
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
        const h = typeof f.height === 'number' ? f.height : DROP_HEIGHT;
        if (h > DROP_HEIGHT) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            s: f.s,
            rule: 'drop-height',
            message: `${f.id} drop height ${h.toFixed(2)} m exceeds DROP_HEIGHT (${DROP_HEIGHT} m); the game clamps drops to ${DROP_HEIGHT} m`,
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
        if (grade > SECTION_GRADE_WARN) {
          issues.push({
            severity: 'warn',
            featureId: f.id,
            s: f.s,
            rule: 'steep-grade',
            message: `${f.id} (${f.kind}) sits on ${(grade * 100).toFixed(1)}% tread grade (exceeds MTN_GRADE ${(SECTION_GRADE_WARN * 100).toFixed(1)}%)`,
          });
        }
      }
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
          if (g > SECTION_GRADE_WARN && g > baseG + 0.005 && g > worstGrade) {
            worstGrade = g;
            worstS = s;
          }
        }
        if (worstGrade > SECTION_GRADE_WARN) {
          issues.push({
            severity: 'warn',
            featureId: null,
            s: worstS,
            rule: 'steep-grade',
            message: `Shaped trail reaches ${(worstGrade * 100).toFixed(1)}% grade near z=${worstS.toFixed(0)} (exceeds MTN_GRADE ${(SECTION_GRADE_WARN * 100).toFixed(1)}%)`,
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

      let inBend = false;
      let bendStart = 0;
      let tightestR = Infinity;
      const bends = [];
      for (let s = a; s <= b; s += 2) {
        const k = shaper.curvatureAt(s);
        const r = k > 1e-6 ? 1 / k : Infinity;
        if (r < SIGN_RADIUS) {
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
            s: bend.s0,
            rule: 'sharp-bend-unsigned',
            message: `Unsigned ${isHairpin ? 'hairpin' : 'bend'} at z=${bend.s0.toFixed(0)} (R=${bend.r.toFixed(1)} m < SIGN_RADIUS ${SIGN_RADIUS} m); consider placing a sign ~${SIGN_LEAD} m ahead`,
          });
        }
      }
      return issues;
    },
  },
];

/**
 * Run both the game's authoritative `sectionRidable(doc)` verdict and editor rules.
 * Returns `{ issues, verdict }`.
 */
export function validateWithVerdict(doc) {
  const { a, b } = doc.zone;
  const real = realFeatures(Math.max(0, a - 60), b + 60);
  const shaper = createShaper(doc);
  const verdict = sectionRidable(doc);
  const ctx = { real, shaper, verdict };
  const issues = [];
  for (const rule of RULES) {
    issues.push(...rule.check(doc, ctx));
  }
  return { issues, verdict };
}

/**
 * Validate a section document against the game's sectionRidable() verdict and editor rules.
 * Returns [{ severity: 'error'|'warn', featureId, s?, rule, message, source? }].
 */
export function validate(doc) {
  return validateWithVerdict(doc).issues;
}
