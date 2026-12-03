// Pins the validator (editor/validate.js): one failing and one passing document per rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BERM_RAMP_MIN,
  BERM_RATE,
  DROP_HEIGHT,
  DROP_LIP,
  FLOW_BERM,
  FLOW_RADIUS,
  JUMP_IN,
  KICKER_LENGTH,
  LANDMARK_CLEAR,
  MIN_FEATURE_SPACING,
  MTN_GRADE_MAX,
  RULES,
  SECTION_BUILDS,
  SECTION_GRADE_MAX,
  SECTION_MARGIN,
  SECTION_RADIUS_MIN,
  SECTION_START,
  SECTION_UNBUILT,
  SECTION_ZONE,
  STEP_MAX,
  ZONE_END_MARGIN,
  validate,
  validateWithVerdict,
} from '../editor/validate.js';
import { emptyDocument, parse } from '../editor/schema.js';
import { trailDrops } from '../src/world/land.js';

function makeDoc(zone, features) {
  const doc = emptyDocument(zone, 'Validate test', '');
  doc.features = features;
  return doc;
}

test('exported thresholds match game constants', () => {
  assert.equal(LANDMARK_CLEAR, 3);
  assert.equal(FLOW_RADIUS, 17.6);
  assert.equal(FLOW_BERM, 1.4);
  assert.equal(BERM_RAMP_MIN, SECTION_BUILDS.berm.ramp);
  assert.equal(BERM_RATE, SECTION_BUILDS.berm.rate);
  assert.equal(DROP_HEIGHT, 0.8);
  assert.equal(DROP_LIP, 33);
  assert.equal(KICKER_LENGTH, 4.6);
  assert.equal(SECTION_MARGIN, 15);
  assert.equal(ZONE_END_MARGIN, SECTION_MARGIN);
  assert.equal(SECTION_START, 140);
  assert.deepEqual(SECTION_ZONE, [40, 3000]);
  assert.equal(STEP_MAX, 0.3);
  assert.equal(SECTION_GRADE_MAX, 0.3);
  assert.ok(SECTION_RADIUS_MIN > 6.5 && SECTION_RADIUS_MIN < 7.5);
  assert.ok(SECTION_UNBUILT.includes('sign') && !SECTION_UNBUILT.includes('seesaw'));
  assert.equal(SECTION_BUILDS.seesaw.as, 'seesaw');
  assert.ok(Math.abs(JUMP_IN - 0.9) < 1e-9);
  assert.equal(MTN_GRADE_MAX, 0.143);
  assert.ok(RULES.length >= 6);
});

test('feature outside the zone is an error; inside passes', () => {
  const failing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5150, offset: 0, size: 0.4 },
    { id: 'f2', kind: 'rock', s: 5400, offset: 0, size: 0.4 },
  ]);
  const errs = validate(failing).filter((i) => i.rule === 'outside-zone');
  assert.equal(errs.length, 2);
  assert.equal(errs[0].severity, 'error');
  assert.equal(errs[0].featureId, 'f1');

  const passing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5280, offset: 0, size: 0.4 },
  ]);
  assert.equal(validate(passing).filter((i) => i.rule === 'outside-zone').length, 0);
});

test('feature too close to a zone end warns; well inside passes', () => {
  const failing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5202, offset: 0, size: 0.4 },
    { id: 'f2', kind: 'rock', s: 5358, offset: 0, size: 0.4 },
  ]);
  const warns = validate(failing).filter((i) => i.rule === 'near-zone-end');
  assert.equal(warns.length, 2);
  assert.equal(warns[0].severity, 'warn');

  const passing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5200 + ZONE_END_MARGIN + 20, offset: 0, size: 0.4 },
  ]);
  assert.equal(validate(passing).filter((i) => i.rule === 'near-zone-end').length, 0);
});

test('features closer than the minimum spacing warn; spaced apart pass', () => {
  const failing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5260, offset: 0, size: 0.4 },
    { id: 'f2', kind: 'rock', s: 5262, offset: 0, size: 0.4 },
  ]);
  const warns = validate(failing).filter((i) => i.rule === 'feature-spacing');
  assert.equal(warns.length, 1);
  assert.equal(warns[0].severity, 'warn');
  assert.equal(warns[0].featureId, 'f2');

  const passing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5260, offset: 0, size: 0.4 },
    { id: 'f2', kind: 'rock', s: 5260 + MIN_FEATURE_SPACING + 10, offset: 0, size: 0.4 },
  ]);
  assert.equal(validate(passing).filter((i) => i.rule === 'feature-spacing').length, 0);
});

test('a feature on a real game feature footprint warns; clear ground passes', () => {
  const drops = trailDrops(0, 6000, []);
  assert.ok(drops.length > 0, 'expected at least one real drop in 0..6000');
  const d = drops[0];
  const zone = { a: Math.floor(d.s - 100), b: Math.ceil(d.s + 100) };

  const failing = makeDoc(zone, [
    { id: 'f1', kind: 'berm', s: d.s, side: 'left', height: 1.0, length: 28 },
  ]);
  const warns = validate(failing).filter((i) => i.rule === 'real-overlap');
  assert.equal(warns.length, 1);
  assert.equal(warns[0].severity, 'warn');
  assert.equal(warns[0].featureId, 'f1');

  // Clear stretch in 5200..5360 (real ruts begin at 5371)
  const passing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'rock', s: 5280, offset: 0, size: 0.4 },
  ]);
  assert.equal(validate(passing).filter((i) => i.rule === 'real-overlap').length, 0);
});

test('berm height and BERM_RATE / 9 m ramp length limits', () => {
  const tooTall = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'berm', s: 5280, side: 'left', height: 1.6, length: 34 },
  ]);
  const tallIssues = validate(tooTall).filter((i) => i.rule === 'berm-limits');
  assert.ok(tallIssues.some((i) => i.severity === 'error' && i.message.includes('FLOW_BERM')));

  const tooShort = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'berm', s: 5280, side: 'left', height: 1.4, length: 20 },
  ]);
  const shortIssues = validate(tooShort).filter((i) => i.rule === 'berm-limits');
  assert.ok(shortIssues.some((i) => i.severity === 'error' && i.message.includes('BERM_RATE')));

  const passing = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'berm', s: 5280, side: 'left', height: 1.2, length: 26 },
  ]);
  assert.equal(validate(passing).filter((i) => i.rule === 'berm-limits').length, 0);
});

test('solid clearance: a boulder may stand in the tread if it leaves a line (the game\'s rule), and says it is solid within LANDMARK_CLEAR (3 m)', () => {
  const onTread = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'boulder', s: 5280, side: 'left', offset: 0.5, size: 1.2 },
  ]);
  const err = validate(onTread).filter((i) => i.rule === 'solid-clearance');
  assert.equal(err.length, 1);
  assert.equal(err[0].severity, 'error');

  const nearTread = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'boulder', s: 5280, side: 'left', offset: 1.8, size: 0.6 },
  ]);
  const warn = validate(nearTread).filter((i) => i.rule === 'solid-clearance');
  assert.equal(warn.length, 1);
  assert.equal(warn[0].severity, 'warn');

  const clear = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'boulder', s: 5280, side: 'left', offset: 3.2, size: 0.6 },
  ]);
  assert.equal(validate(clear).filter((i) => i.rule === 'solid-clearance').length, 0);
});

test('skills features must stand on the centre line', () => {
  const offCenter = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'seesaw', s: 5280, offset: 1.5, length: 6 },
  ]);
  const errs = validate(offCenter).filter((i) => i.rule === 'skill-centerline');
  assert.equal(errs.length, 1);
  assert.equal(errs[0].severity, 'error');

  const centered = makeDoc({ a: 5200, b: 5360 }, [
    { id: 'f1', kind: 'seesaw', s: 5280, length: 6 },
  ]);
  assert.equal(validate(centered).filter((i) => i.rule === 'skill-centerline').length, 0);
});

test('editor/sample-section.json parses, builds all 5 features in the game, and passes validation with zero issues', () => {
  const text = fs.readFileSync(new URL('../editor/sample-section.json', import.meta.url), 'utf8');
  const doc = parse(text);
  const { issues, verdict } = validateWithVerdict(doc);
  assert.equal(verdict.ok, true);
  assert.equal(verdict.report.built.length, 5);
  assert.equal(verdict.report.dropped.length, 0);
  assert.deepEqual(issues, []);
});

test('game verdict surfaces invalid zone, dropped unbuilt kinds, and drop clamping over 0.8 m', () => {
  // Zone starting before SECTION_START (140) is refused by the game.
  const earlyZone = makeDoc({ a: 50, b: 250 }, []);
  const early = validateWithVerdict(earlyZone);
  assert.equal(early.verdict.ok, false);
  assert.ok(early.issues.some((i) => i.source === 'game' && i.rule === 'invalid' && i.severity === 'error'));

  // Unbuilt kind (sign) is dropped by the game with a reason carrying id and s.
  const unbuiltDoc = makeDoc({ a: 3790, b: 3960 }, [
    { id: 's1', kind: 'sign', s: 3860, side: 'left', text: 'SLOW', offset: 1.8 },
  ]);
  const unbuilt = validateWithVerdict(unbuiltDoc);
  assert.equal(unbuilt.verdict.report.dropped.length, 1);
  assert.ok(unbuilt.issues.some((i) => i.source === 'game' && i.rule === 'dropped' && i.featureId === 's1' && i.s === 3860));

  // Drop taller than DROP_HEIGHT (0.8 m) warns that the game clamps it.
  const tallDrop = makeDoc({ a: 3790, b: 3960 }, [
    { id: 'd1', kind: 'drop', s: 3900, height: 1.0 },
  ]);
  const dropWarns = validate(tallDrop).filter((i) => i.rule === 'drop-height');
  assert.equal(dropWarns.length, 1);
  assert.match(dropWarns[0].message, /0\.8 m/);
});
