// Can a section be ridden? (sections.js: the trail editor's documents; land.js "Sections": what one
// does to the world.) sectionRidable(doc) lays the document over the world, measures the line and the
// riding surface it makes, and says what is wrong with it: for the editor to show, and for the game to
// say on screen. No three.js, no DOM. It measures; it does not ride (a ride needs a world nobody has
// sampled with another section: tools/section_check.mjs --ride does that in a process of its own, and
// tests/sections.test.mjs holds these limits to real rides).
import {
  setSection, getSection, trailX, baseTrailX, trailDX, baseTrailDX, trailCurvature, trailHeight, baseTrailHeight, trailAhead, trailPoint, surfaceHeight, baseSurfaceHeight, sectionCurved,
  SIGN_RADIUS, TRAIL_HALF_WIDTH,
} from './land.js';
import { A_LAT_TRAIL, STEP_MAX } from '../rider/physics.js';
import { STEADY_SPEED } from '../controls.js';

/** m: the tightest bend a rider holding a steady 13 mph (the old Redwood's) can hold on the tread (v^2 / grip), and a quarter more. */
export const SECTION_RADIUS_MIN = (1.25 * STEADY_SPEED * STEADY_SPEED) / A_LAT_TRAIL;
/** dx/dz: the trail may not run more than this far off the way of the route (56 degrees): beyond it a metre of z is two of trail and the sheared tread is a sliver. */
export const SECTION_SLANT_MAX = 1.5;
/** A curve shears the tread with the line: across the ground it may narrow to this much of its width, no less. */
export const SECTION_NARROW_MIN = 0.75;
/** Rise per metre of trail (over 4 m): the steepest a section may be (a guard, not a measured limit; the owner rode a +16.8 m hill over a 30 m reach, a 99% grade, with slow side-to-side turns: "I think you are underestimating how steep a hill a onewheel can climb. I just got up this steep!"). */
export const SECTION_GRADE_MAX = 1.5;
/** ...and from this on it is said, not refused: 1.07 is what an 18 m hill over the editor's 30 m reach makes (the owner: "Make 16 the max height before giving a warning", then "Check that, make it 18! I just got up an 18 with enough speed!"; 16.75 m made 99%). */
export const SECTION_GRADE_WARN = 1.07;
/** m the tread may differ edge to edge (1.6 m) before a rider is tipped off it. */
export const SECTION_TILT_MAX = 0.5;


/**
 * What riding `doc` (a section document: text or object) would be like, measured on the world with it
 * laid over: { ok, reasons: [{ severity: 'error' | 'warn', rule, s, id?, message }], report (land.js
 * setSection's: what was built and what was dropped, with why), stats: { tightest (m), steepest (rise per m),
 * step (m in 0.25 m), slant, narrow, tilt } }. `ok` is false when a rider could not get through: a
 * bend tighter than SECTION_RADIUS_MIN ('bend'), a line too far across the route ('slant') or a tread
 * sheared too thin ('narrow'), a grade over SECTION_GRADE_MAX ('grade'), a step in the surface over the
 * wheel's STEP_MAX ('step'), a tread tipped sideways ('tilt'); or when the document is not a section or
 * its zone cannot be used ('invalid'). Warnings: a bend under SIGN_RADIUS with no sign ('sharp-bend'),
 * a grade steeper than a mountain's ('steep'), and each thing the game dropped ('dropped').
 * The section this process had laid before the call is put back unless `keep` is true.
 */
export function sectionRidable(doc, { keep = false } = {}) {
  const before = getSection() ? getSection().doc : null;
  const reasons = [];
  let report = null;
  try {
    report = setSection(doc);
  } catch (e) {
    setSection(before);
    return { ok: false, reasons: [{ severity: 'error', rule: 'invalid', s: null, message: e.message }], report: null, stats: null };
  }
  const stats = { tightest: Infinity, steepest: 0, step: 0, slant: 0, narrow: 1, tilt: 0 };
  const worst = {};
  const note = (rule, severity, s, size, message) => {
    if (!worst[rule] || size > worst[rule].size) worst[rule] = { severity, rule, s: Math.round(s * 10) / 10, size, message };
  };
  try {
    const { a, b } = report.zone;
    const _p = [0, 0];
    const _q = [0, 0];
    let prev = null;
    let prevBase = null;
    for (let s = a; s <= b; s += 0.25) {
      const dx = trailDX(s);
      const curved = sectionCurved(s);
      if (curved) {
        const b0 = baseTrailDX(s);
        const narrow = Math.sqrt((1 + b0 * b0) / (1 + dx * dx));
        const r = 1 / Math.max(1e-9, trailCurvature(s));
        stats.tightest = Math.min(stats.tightest, r);
        stats.slant = Math.max(stats.slant, Math.abs(dx));
        stats.narrow = Math.min(stats.narrow, narrow);
        if (Math.abs(dx) > SECTION_SLANT_MAX) note('slant', 'error', s, Math.abs(dx), `the trail runs ${Math.round(Math.atan(Math.abs(dx)) * 57.3)} degrees across the route at ${Math.round(s)}: the curve there is too abrupt (a smaller shift, or a longer span)`);
        if (narrow < SECTION_NARROW_MIN) note('narrow', 'error', s, 1 / narrow, `the tread is sheared to ${Math.round(narrow * 100)}% of its width at ${Math.round(s)}: the curve there is too abrupt (a smaller shift, or a longer span)`);
        if (r < SECTION_RADIUS_MIN) note('bend', 'error', s, 1 / r, `a bend of ${r.toFixed(1)} m at ${Math.round(s)}: a rider at 13 mph cannot hold a bend under ${SECTION_RADIUS_MIN.toFixed(1)} m`);
        else if (r < SIGN_RADIUS) note('sharp-bend', 'warn', s, 1 / r, `a sharp bend of ${r.toFixed(1)} m at ${Math.round(s)} (under ${SIGN_RADIUS} m): it has no warning sign, and a rider over ${Math.round(Math.sqrt(A_LAT_TRAIL * r) * 2.23694)} mph runs wide`);
      }
      const x = trailX(s);
      const h = surfaceHeight(x, s);
      const hb = baseSurfaceHeight(baseTrailX(s), s);
      const changed = prev !== null && (Math.abs(h - hb) > 1e-6 || Math.abs(prev - prevBase) > 1e-6);
      if (changed) {
        const step = Math.abs(h - prev);
        stats.step = Math.max(stats.step, step);
        if (step > STEP_MAX) note('step', 'error', s, step, `the riding surface steps ${step.toFixed(2)} m in a quarter of a metre at ${Math.round(s)} (the wheel climbs ${STEP_MAX} m): a hill or a hollow there is too abrupt`);
        const s4 = trailAhead(s, 4);
        const g = (trailHeight(s4) - trailHeight(s)) / 4;
        const g0 = (baseTrailHeight(s4) - baseTrailHeight(s)) / 4;
        if (Math.abs(g) > Math.abs(g0) + 0.01) {
          stats.steepest = Math.max(stats.steepest, Math.abs(g));
          if (Math.abs(g) > SECTION_GRADE_MAX) note('grade', 'error', s, Math.abs(g), `a grade of ${Math.round(Math.abs(g) * 100)}% at ${Math.round(s)}: a section may be no steeper than ${Math.round(SECTION_GRADE_MAX * 100)}% (lower the hill, or give it a longer span)`);
          else if (Math.abs(g) > SECTION_GRADE_WARN) note('steep', 'warn', s, Math.abs(g), `a grade of ${Math.round(Math.abs(g) * 100)}% at ${Math.round(s)}: a very steep face (an 18 m hill over a 30 m reach is the most that goes unsaid)`);
        }
        trailPoint(s, TRAIL_HALF_WIDTH, _p);
        trailPoint(s, -TRAIL_HALF_WIDTH, _q);
        const tilt = Math.abs(surfaceHeight(_p[0], _p[1]) - surfaceHeight(_q[0], _q[1]));
        stats.tilt = Math.max(stats.tilt, tilt);
        if (tilt > SECTION_TILT_MAX) note('tilt', 'error', s, tilt, `the tread is tipped ${tilt.toFixed(2)} m from edge to edge at ${Math.round(s)}: a hill or a hollow beside it reaches too far onto it`);
      }
      prev = h;
      prevBase = hb;
    }
    for (const r of Object.values(worst)) reasons.push({ severity: r.severity, rule: r.rule, s: r.s, message: r.message });
    for (const d of report.dropped) reasons.push({ severity: 'warn', rule: 'dropped', s: d.s, id: d.id, message: `${d.kind} ${d.id} at ${Math.round(d.s)} was left out: ${d.reason}` });
  } finally {
    if (!keep) setSection(before);
  }
  return { ok: !reasons.some((r) => r.severity === 'error'), reasons, report, stats };
}
