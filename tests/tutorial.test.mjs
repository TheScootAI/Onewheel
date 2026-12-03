// Learn to ride (src/tutorial.js, docs/features/tutorial.md): the beats move on only when the player did the
// thing; a fall or a miss puts the board back; the pushback card comes once, at the first buzz of beat 6; a
// nosedive there brings the debrief, then the finish; skip; the names of the controls per device; the section.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tutorial, TUT, BEATS, HELP, LOOK_HOLD, STEER_SEEN, TUTORIAL_RIDER, controlNames, helperSpot, holdPoints, tutorialCard, tutorialFriends, tutorialSection, tutorialS } from '../src/tutorial.js';
import { controlsHelp } from '../src/padnav.js';
import { hitObstacle } from './helpers.mjs';
import { sectionRidable } from '../src/world/sectioncheck.js';
import { setSection, trailObstacles, baseTrailObstacles, trailLength, trailHeight, trailBends, trailSigns, trailDrops, baseTrailBerms } from '../src/world/land.js';

const DT = 1 / 60;
/** A frame of the ride: stood beside the board at the start unless told otherwise. */
const F = (o = {}) => ({ m: TUT.START, v: 0, steer: 0, crashed: false, cause: '', off: true, stops: 0, bonks: 0, look: false, mode: 'friendly', haptic: 0, ...o });
/** Feed the same frame for `s` seconds. */
const hold = (t, f, s = 0.5) => {
  for (let i = 0; i < s / DT; i++) t.step(DT, f);
};

test('every beat waits for its own condition, in order', () => {
  const t = new Tutorial();
  assert.equal(t.beat, 'on');
  hold(t, F({ off: true, v: 0 }), 3);
  assert.equal(t.beat, 'on', 'stood beside the board: still waiting');
  hold(t, F({ off: false, v: 1 }), 0.1);
  assert.equal(t.beat, 'go');
  // beat 2: the distance AND steering both ways
  hold(t, F({ off: false, v: 4, m: TUT.MARK + 5 }), 0.2);
  assert.equal(t.beat, 'go', 'there, but has not steered');
  hold(t, F({ off: false, v: 4, m: 20, steer: -0.6 }), STEER_SEEN + 0.05);
  hold(t, F({ off: false, v: 4, m: 30, steer: 0.6 }), STEER_SEEN + 0.05);
  assert.equal(t.beat, 'go', 'steered both ways, short of the mark');
  hold(t, F({ off: false, v: 4, m: TUT.MARK }), 0.05);
  assert.equal(t.beat, 'brake');
  hold(t, F({ off: false, v: 2, m: 50 }), 1);
  assert.equal(t.beat, 'brake', 'still rolling');
  hold(t, F({ off: false, v: 0.1, m: 52 }), 0.05);
  assert.equal(t.beat, 'quick');
  hold(t, F({ off: true, v: 0, m: 52, stops: 0 }), 1);
  assert.equal(t.beat, 'quick', 'stepping off at a stop is not the quick stop');
  hold(t, F({ off: false, v: 3, m: 55, stops: 1 }), 0.3);
  assert.equal(t.beat, 'quick', 'the quick stop is still braking');
  hold(t, F({ off: true, v: 0, m: 58, stops: 1 }), 0.05);
  assert.equal(t.beat, 'back');
  hold(t, F({ off: false, v: 1.5, m: 58, stops: 1 }), 0.05);
  assert.equal(t.beat, 'bonk1');
  assert.equal(t.take(), null, 'before the first rock: no reset');
  // beat 4: a bonk at the rock
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] - 2, bonks: 0 }), 0.2);
  assert.equal(t.beat, 'bonk1');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 1 }), 0.05);
  assert.equal(t.beat, 'bonk2');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] + 1, bonks: 2 }), 0.05);
  assert.equal(t.beat, 'bonk2', 'one of the pair is not both');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[2] + 1, bonks: 3 }), 0.05);
  assert.equal(t.beat, 'look');
  // beat 5
  hold(t, F({ m: 110, look: true }), LOOK_HOLD - 0.2);
  assert.equal(t.beat, 'look');
  hold(t, F({ m: 110, look: true }), 0.25);
  assert.equal(t.beat, 'taunt');
  hold(t, F({ m: 110, mode: 'friendly' }), 1);
  assert.equal(t.beat, 'taunt');
  hold(t, F({ m: 110, mode: 'race' }), 0.05);
  assert.equal(t.beat, 'friendly');
  hold(t, F({ m: 110, mode: 'race' }), 1);
  assert.equal(t.beat, 'friendly');
  hold(t, F({ m: 110, mode: 'friendly' }), 0.05);
  assert.equal(t.beat, 'push');
  assert.deepEqual(t.take(), { reset: TUT.PUSH_FROM }, 'the pushback run starts at PUSH_FROM');
});

/** A tutorial on beat `beat` (entered as a skip would), its wants drained. */
function at(beat, f = {}) {
  const t = new Tutorial();
  const to = beat === 'bail' ? 'push' : beat;
  for (let i = 0; t.beat !== to && i < BEATS.length; i++) t.skip(F(f));
  assert.equal(t.beat, to);
  if (beat === 'bail') t.step(DT, F({ off: false, v: 11.2, m: TUT.PUSH_FROM + 30, haptic: 0.05 })); // (the first buzz: the card, then 'bail')
  while (t.take());
  return t;
}

test('the pushback card comes once, at the first buzz of beat 6 only', () => {
  // a buzz before beat 6 (flat out from the start) asks for nothing
  for (const beat of ['go', 'bonk1', 'look', 'taunt']) {
    const t = at(beat, { m: 10 });
    hold(t, F({ off: false, v: 12, m: 30, haptic: 0.4 }), 0.2);
    assert.ok(!t.wants.some((w) => w.card), `${beat}: no card`);
  }
  const t = at('push');
  hold(t, F({ off: false, v: 10, m: TUT.PUSH_FROM + 20, haptic: 0 }), 1);
  assert.equal(t.take(), null);
  hold(t, F({ off: false, v: 11.2, m: TUT.PUSH_FROM + 30, haptic: 0.01 }), 0.05);
  assert.deepEqual(t.take(), { card: 'pushback' });
  assert.equal(t.beat, 'bail');
  t.closeCard('pushback');
  hold(t, F({ off: false, v: 12, m: TUT.PUSH_FROM + 40, haptic: 0.5 }), 1);
  assert.equal(t.take(), null, 'buzzing on: no second card');
  // a fall that is not a nosedive (or before it): back to the start of the run, still waiting for the bail, no new card
  hold(t, F({ crashed: true, cause: 'wobble', m: TUT.PUSH_FROM + 60 }), 0.5);
  assert.equal(t.onRespawn(), TUT.PUSH_FROM);
  assert.equal(t.beat, 'bail');
  hold(t, F({ off: false, v: 12.5, m: TUT.PUSH_FROM + 50, haptic: 0.6 }), 1);
  assert.equal(t.take(), null);
});

test('the bail in beat 6: the debrief card after the reset, then the finish card', () => {
  const t = at('push');
  hold(t, F({ off: false, v: 11.3, m: TUT.PUSH_FROM + 30, haptic: 0.1 }), 0.05);
  assert.deepEqual(t.take(), { card: 'pushback' });
  hold(t, F({ off: false, v: 13.4, m: TUT.PUSH_FROM + 100, haptic: 1 }), 0.5);
  hold(t, F({ crashed: true, cause: 'nosedive', v: 5, m: TUT.PUSH_FROM + 105 }), 2);
  assert.equal(t.take(), null, 'nothing while the rider is down');
  assert.equal(t.onRespawn(), TUT.PUSH_FROM);
  assert.equal(t.beat, 'debrief');
  assert.deepEqual(t.take(), { card: 'debrief' });
  t.closeCard('debrief');
  assert.equal(t.beat, 'finish');
  assert.deepEqual(t.take(), { card: 'finish' });
});

test('a fall puts the board back at the start of the beat', () => {
  for (const [beat, from] of [['go', TUT.START], ['quick', TUT.START], ['bonk1', TUT.BONK_FROM], ['bonk2', TUT.PAIR_FROM], ['bail', TUT.PUSH_FROM]]) {
    const t = at(beat, { m: 60 });
    hold(t, F({ crashed: true, cause: 'rock', m: 70 }), 1);
    const was = t.beat;
    assert.equal(t.onRespawn(), from, beat);
    assert.equal(t.beat, was, `${beat}: the same beat again`);
  }
  // look / taunt: where the beat began
  const t = at('look', { m: 112 });
  hold(t, F({ crashed: true, cause: 'tree', m: 130 }), 1);
  assert.equal(t.onRespawn(), 112);
});

test('a missed rock offers another try; the first rock already passed starts the beat over', () => {
  const t = at('back', { m: 60 });
  hold(t, F({ off: false, v: 2, m: TUT.ROCKS[0] - 2 }), 0.05); // past ROCKS[0] - 10 as beat 4 begins
  assert.equal(t.beat, 'bonk1');
  assert.deepEqual(t.take(), { reset: TUT.BONK_FROM });
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 9, bonks: 0 }), 0.05); // rode over it: a knock, no bonk
  assert.deepEqual(t.take(), { reset: TUT.BONK_FROM });
  assert.equal(t.beat, 'bonk1');
  assert.match(t.prompt(controlNames()).text, /^Missed it/);
  // a bonk somewhere else (the friends' line, a hop off a root) does not count
  hold(t, F({ off: false, v: 4, m: 60, bonks: 1 }), 0.05);
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0], bonks: 1 }), 0.05);
  assert.equal(t.beat, 'bonk1');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 2 }), 0.05);
  assert.equal(t.beat, 'bonk2');
});

test('out of shore without bailing: the run again', () => {
  const t = at('bail');
  hold(t, F({ off: false, v: 12, m: TUT.PUSH_END + 1, haptic: 0.4 }), 0.05);
  assert.deepEqual(t.take(), { reset: TUT.PUSH_FROM });
  assert.match(t.prompt(controlNames()).text, /^Out of shore/);
});

test('skip moves on one beat (beat 6 to the finish), and restart is the very start', () => {
  const t = new Tutorial();
  const seen = [t.beat];
  while (t.beat !== 'finish') {
    t.skip(F({ m: 10 }));
    seen.push(t.beat);
  }
  assert.deepEqual(seen, BEATS.filter((b) => b !== 'bail' && b !== 'debrief'));
  t.restart();
  assert.equal(t.beat, 'on');
  assert.equal(t.explained, false, 'the pushback card comes again on a new run');
});

test('the strip names the controls of the device in use; the Controls screen agrees', () => {
  for (const [device, group] of [['pad', 'pad'], ['keys', 'keys'], ['touch', 'touch']]) {
    for (const fam of ['xbox', 'ps', 'nintendo']) {
      const n = controlNames(device, fam);
      const help = controlsHelp(fam, group).find((g) => g.id === group);
      const words = help.rows.map((r) => r[0]).join(' | ');
      if (device === 'pad') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(n[k].split(/[ ()]+/).filter(Boolean).some((w) => words.includes(w)), `${fam} ${k}: ${n[k]} in ${words}`);
      if (device === 'keys') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(words.includes(n[k].replace(/ .*/, '')), `keys ${k}`);
      if (device === 'touch') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(words.toLowerCase().includes(n[k].replace(/^the | button$/g, '').toLowerCase()), `touch ${k}: ${n[k]}`);
    }
  }
  assert.equal(controlNames('pad', 'ps').look, 'R1');
  assert.equal(controlNames('pad', 'ps').taunt, 'L1');
  assert.equal(controlNames('pad', 'xbox').stop, 'X');
  const t = new Tutorial();
  for (const beat of BEATS) {
    t.beat = beat;
    const p = t.prompt(controlNames('touch'), ['Michelle', 'Pixie'], { m: 10 });
    assert.match(p.step, /^Step [1-6] of 6 · /);
    assert.ok(['Michelle', 'Pixie'].includes(p.who), beat);
    assert.ok(p.who && !/undefined/.test(p.line + p.text), beat);
    if (!['bail'].includes(beat)) assert.equal(p.who, 'Michelle', `${beat}: Michelle teaches (Pixie is the player)`);
  }
});

test('just Michelle and Pixie: the player rides Pixie, Michelle is the one friend', () => {
  // (the owner: "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.")
  assert.equal(TUTORIAL_RIDER, 'pixie');
  assert.deepEqual(tutorialFriends(), ['michelle']);
  for (const id of ['pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id, { friends: ['Michelle', 'Pixie'] });
    assert.ok(!/undefined|\$\{| and  |^ | ,/.test(c.body.join(' ')), id);
  }
  assert.match(tutorialCard('finish').body[0], /Michelle will see you on the trail/);
  assert.match(tutorialCard('pushback').body.join(' '), /Michelle says keep it pinned/);
});

test('step 1: Michelle at the right of the board, facing the player; the hands meet between them', () => {
  for (const yaw of [0, 0.7, -2.4]) {
    const p = { x: 3, y: -0.15, z: 100, yaw };
    const m = helperSpot(p);
    // board +X (the heel side, the left of the board seen from behind) is (cos, -sin) in world x, z
    const across = (q) => (q.x - p.x) * Math.cos(yaw) - (q.z - p.z) * Math.sin(yaw);
    const along = (q) => (q.x - p.x) * Math.sin(yaw) + (q.z - p.z) * Math.cos(yaw);
    assert.ok(across(m) < -0.5, `${yaw}: Michelle to the right (-X)`);
    assert.ok(Math.abs(along(m)) < 0.15, 'level with the board');
    assert.ok(Math.abs(Math.cos(m.yaw - yaw) + 1) < 1e-9, 'turned round: she faces the player');
    const { L, R } = holdPoints(p);
    for (const h of [L, R]) {
      assert.ok(across(h) < 0 && across(h) > across(m), 'the hands between the two');
      assert.ok(Math.abs(h.y - p.y - HELP.hy) < 1e-9);
    }
    assert.ok(along(L) > 0 && along(R) < 0, "the player's left hand toward the nose");
  }
});

test('the cards: words, buttons, units', () => {
  for (const id of ['pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id);
    assert.ok(c.title && c.body.length && c.buttons.length, id);
    assert.equal(c.buttons.filter((b) => b.primary).length, 1, id);
    assert.ok(c.buttons[0].primary, `${id}: the primary first`);
  }
  assert.deepEqual(tutorialCard('finish').buttons.map((b) => b.id), ['ride', 'again', 'menu']);
  assert.match(tutorialCard('debrief').body[0], /That is what pushback is for: ease off when you feel it\./);
  assert.match(tutorialCard('pushback').body.join(' '), /25 mph/);
  assert.match(tutorialCard('pushback', { metric: true }).body.join(' '), /40 km\/h/);
});

test('the place: level shore, nothing of the world\'s own on it; the section lays three rocks and nothing else', () => {
  const lo = tutorialS(0);
  const hi = tutorialS(TUT.LEVEL_END);
  assert.ok(Math.abs(trailLength(lo, hi) - TUT.LEVEL_END) < 0.02 * TUT.LEVEL_END); // (trailAhead and trailLength measure the line a little differently: about 1%)
  for (let m = 0; m <= TUT.LEVEL_END; m += 5) assert.ok(Math.abs(trailHeight(tutorialS(m)) - trailHeight(lo)) < 0.02, `level at ${m} m`);
  assert.equal(baseTrailObstacles(tutorialS(-10), hi).length, 0, 'no rock or root of the world\'s own');
  assert.equal(trailBends(lo, hi).length + trailSigns(lo, hi).length + trailDrops(lo, hi).length + baseTrailBerms(lo, hi).length, 0);
  const r = sectionRidable(tutorialSection());
  assert.ok(r.ok, JSON.stringify(r.reasons));
  assert.deepEqual(r.report.dropped, []);
  assert.deepEqual(r.report.built, ['tut-rock1', 'tut-rock2', 'tut-rock3']);
  try {
    setSection(tutorialSection());
    const rocks = trailObstacles(lo, hi);
    assert.equal(rocks.length, 3);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(trailLength(lo, rocks[i].s) - TUT.ROCKS[i]) < 2, `rock ${i + 1} at ${TUT.ROCKS[i]} m`);
    assert.ok(TUT.BONK_FROM < TUT.ROCKS[0] - 10 && TUT.ROCKS[0] < TUT.PAIR_FROM && TUT.PAIR_FROM < TUT.ROCKS[1] - 10 && TUT.ROCKS[2] < TUT.PUSH_FROM, 'each beat starts clear of its rocks');
    assert.ok(TUT.PUSH_END < TUT.LEVEL_END);
  } finally {
    setSection(null);
  }
});

test('the rocks bonk at the speed the strip asks for (about 10 mph), and not at a crawl', () => {
  // A bonk counts as the HUD's "Bonk" toast counts it (main.js: onPop bonk > 0.3), and its quality grows with speed.
  try {
    setSection(tutorialSection());
    const rocks = trailObstacles(tutorialS(TUT.ROCKS[0] - 5), tutorialS(TUT.ROCKS[1] + 1));
    for (const rock of rocks) {
      assert.ok(hitObstacle(rock, 4.5, 0).bonk > 0.3, `rock at ${rock.s.toFixed(0)}: a bonk at 10 mph`);
      assert.ok(hitObstacle(rock, 2.5, 0).bonk < 0.3, 'at 5.6 mph only a knock');
    }
  } finally {
    setSection(null);
  }
  const t = new Tutorial();
  t.beat = 'bonk1';
  assert.match(t.prompt(controlNames('keys')).text, /about 10 mph/);
  assert.match(t.prompt(controlNames('keys'), undefined, { metric: true }).text, /about 16 km\/h/);
});

test('tutorial.js stays headless: no three.js, no DOM', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/tutorial.js', import.meta.url), 'utf8');
  assert.ok(!/from 'three'|document\.|window\.|localStorage/.test(src));
});
